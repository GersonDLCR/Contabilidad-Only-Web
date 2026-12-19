import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execute} from '../lib/security.mjs';
import {openDB,verifyAll} from '../lib/sites.mjs';
import {today} from '../lib/catalog.mjs';
const day=n=>new Date(Date.parse(today())+n*86400000).toISOString().slice(0,10);
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'mena-f216-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const Clave='Mena-F216-Pruebas';
 execute({op:'setup',Clave},'',dir);
 function login(Usuario='admin',password=Clave,nueva){
  const init=execute({op:'login',Usuario,Clave:password,nueva},'',dir);assert(init.cookie,init.body.error);
  let state=init.body;
  function send(cmd,ok=true){
   const result=execute(cmd?{site:state.me.site,sid:state.me.sid,version:state.db.version,...cmd}:null,init.cookie,dir);
   assert.equal(result.status,ok?200:400,result.body.error);
   if(result.body.me)state=result.body;
   return ok?state.db:result.body;
  }
  send.state=()=>state;return send;
 }
 const send=login();
 const d=()=>send.state().db;
 const pData={Nombre:'Producto ficticio F209',SKU:'F209-P',Categoría:'Contacto',Precio:100,Costo:20,Stock:0,Mínimo:1,Máximo:15,Imagen:'Sin foto',Unidad:'Unidad',Activo:'Sí'};
 const prod=(data={})=>send({k:'prod',data:{...pData,...data}}).prod[0];
 const adjust=(p,w,n,extra={},ok=true)=>send({k:'adjust',data:{Fecha:today(),Producto:p.id,Tipo:n>0?'Entrada':'Salida',Cantidad:Math.abs(n),Motivo:'Prueba física',Almacén:w,...extra}},ok);
 const purchase=(p,w,n,extra={},ok=true)=>send({k:'purchase',data:{Fecha:today(),Proveedor:d().vendor[0].id,Factura:'F209-'+Math.random().toString(36).slice(2),Producto:p.id,Cantidad:n,Total:n*23.6,Vence:today(),Almacén:w,...extra}},ok);
 const sell=(p,w,n,extra={},ok=true)=>send({k:'pos',data:{Fecha:today(),Paciente:d().pac[0].id,Vendedor:d().staff[0].id,Documento:'Ticket',Detalle:[{product:p.id,q:n}],Almacén:w,...extra}},ok);
 const reserve=(p,w,n,extra={},ok=true)=>send({k:'reserve',data:{Paciente:d().pac[0].id,Producto:p.id,Cantidad:n,Vence:day(1),Almacén:w,...extra}},ok);
 const verify=()=>{const sql=openDB(dir);verifyAll(sql);sql.close();};
 return {send,d,dir,prod,adjust,purchase,sell,reserve,verify,login,pData};
}
const act=(send,k,op,data={},id,ok=true)=>send({k,op,id,data},ok);
const last=new Date(Date.UTC(+today().slice(0,4),+today().slice(5,7)-1,0)).toISOString().slice(0,10);
const prior=last.slice(0,7);
const current=today().slice(0,7);
function setup(send,d){
 const e=d().staff[0].id,area=act(send,'staff','area21',{Nombre:'Óptica y atención'}).Areas21[0];
 act(send,'staff','contract21',{Empleado:e,Area:area.id,Cargo:'Asesor',Inicio:prior+'-01',Fin:day(90),Sueldo:1800,Minutos:480,Pension:'ONP'});
 act(send,'commission','policy21',{Periodo:prior,AFP:10,ONP:10,Salud:9,CTS:8,Gratificacion:15,Sobretiempo:25,Divisor:30,Fuente:'Parámetros ficticios de ensayo'});
 return e;
}
test('F2-16 · sueldo, sobretiempo nocturno, deducciones, devengo, pagos parciales e inmutabilidad',t=>{
 const {send,d,verify}=fixture(t),e=setup(send,d);
 const f=prior+'-04';
 const shift={Empleado:e,Fecha:f,Estado:'Trabajado',Inicio:'20:00',Fin:'04:00',Entrada:'20:10',Salida:'06:10',Descanso:30,Extra:90};
 let s=act(send,'attendance','shift21',shift).Turnos21[0];
 assert.equal(s.worked,570);assert.equal(s.late,10);assert.equal(s.extra,90);
 act(send,'attendance','shift21',shift,undefined,false);
 act(send,'attendance','save',{Empleado:e,Fecha:f,Entrada:'09:00',Salida:'17:00'},undefined,false);
 act(send,'attendance','vacation21',{Empleado:e,Inicio:prior+'-10',Fin:prior+'-12',Motivo:'Vacaciones aprobadas'});
 act(send,'attendance','shift21',{Empleado:e,Fecha:prior+'-10',Estado:'Ausencia',Inicio:'09:00',Fin:'17:00'},undefined,false);
 act(send,'attendance','shift21',{Empleado:e,Fecha:prior+'-10',Estado:'Vacaciones'});
 act(send,'commission','variable21',{Empleado:e,Periodo:prior,Tipo:'Bono',Importe:100,Motivo:'Bono prueba'});
 const p=act(send,'commission','draft21',{Empleado:e,Periodo:prior}).Planillas21[0];
 act(send,'commission','variable21',{Empleado:e,Periodo:prior,Tipo:'Descuento',Importe:20,Motivo:'Descuento autorizado'});
 act(send,'commission','approve21',{},p.id,false);
 s=act(send,'commission','refresh21',{},p.id).Planillas21[0];assert.equal(s.detail.salary,180000);assert.equal(s.detail.extra,1406);assert.equal(s.detail.gross,191406);assert.equal(s.detail.pension,19141);assert.equal(s.detail.net,170265);
 s=act(send,'commission','approve21',{},p.id).Planillas21[0];assert.equal(s.state,'Aprobada');assert.equal(s.remaining,170265);assert(d().NominaLiquidez31.some(r=>r.amount===-170265));
 act(send,'commission','approve21',{},p.id,false);act(send,'commission','variable21',{Empleado:e,Periodo:prior,Tipo:'Bono',Importe:1,Motivo:'Posterior al cierre'},undefined,false);
 const j=d().journal.find(x=>x.Debe==='62121'&&x.Haber==='41121');assert.equal(j.Total,191406);
 act(send,'journal','toggle',{},j.id,false);
 s=act(send,'commission','payrollPay21',{Importe:1000,Referencia:'Banco-001'},p.id).Planillas21[0];assert.equal(s.remaining,70265);assert(d().NominaLiquidez31.some(r=>r.amount===-70265));
 act(send,'commission','payrollPay21',{Importe:1,Referencia:'Banco-001'},p.id,false);
 act(send,'commission','payrollPay21',{Importe:800,Referencia:'Banco-002'},p.id,false);
 s=act(send,'commission','payrollPay21',{Importe:702.65,Referencia:'Banco-003'},p.id).Planillas21[0];assert.equal(s.state,'Pagada');assert.equal(s.remaining,0);
 verify();
});
test('F2-16 · comisión congelada, ajuste por devolución, meta, adelanto y permisos',t=>{
 const {send,d,prod,adjust,sell,verify,login}=fixture(t),e=setup(send,d);
 act(send,'commission','rate21',{Empleado:e,Fecha:today(),Tasa:5,Motivo:'Primera tarifa'});
 const p=prod(),w=d().warehouse[0].id;adjust(p,w,4);
 const sale=sell(p,w,2,{Vendedor:e}).sale[0];
 assert.equal(d().Comisiones21[0].amount,1000);
 act(send,'commission','rate21',{Empleado:e,Fecha:today(),Tasa:9,Motivo:'Segunda tarifa'});
 assert.equal(d().Comisiones21[0].rate,500);
 act(send,'sale','return17',{Linea:0,Cantidad:1,Motivo:'Devolución prueba'},sale.id);
 assert.equal(d().AjustesComision21[0].amount,500);
 const g=act(send,'commission','goal21',{Empleado:e,Periodo:current,Importe:1000}).Metas21[0];assert.equal(g.commission,500);
 act(send,'commission','advance21',{Empleado:e,Importe:50,Referencia:'Adelanto banco demo'});
 assert.equal(d().Adelantos21[0].remaining,5000);
 const draft=act(send,'commission','draft21',{Empleado:e,Periodo:current}).Planillas21[0];assert.equal(draft.detail.advances[0].amount,5000);
 act(send,'commission','approve21',{},draft.id,false);
 send({k:'user',data:{Nombre:'Ventas prueba',Usuario:'ventaf216',Rol:'Ventas',Clave:'Temporal.216.Mena',sites:[1],deny:[]}});
 const v=login('ventaf216','Temporal.216.Mena','Renovada.216.Mena');assert.equal(v.state().db.Planillas21,undefined);assert.equal(v.state().db.Contratos21,undefined);assert.equal(v.state().db.Comisiones21,undefined);
 act(v,'commission','draft21',{Empleado:e,Periodo:current},undefined,false);
 verify();
});
test('F2-16 · asignación multisede autorizada, aislamiento, permiso contable selectivo y cierre',t=>{
 const {send,d,verify,login}=fixture(t),e=setup(send,d);
 send({k:'branch',data:{Nombre:send.state().me.places[0].Nombre,Sede:'Sucursal planillas'}});
 const site=send.state().me.places.find(x=>x.Sede==='Sucursal planillas').id;
 const a={Empleado:e,Sede:site,Inicio:today(),Fin:day(2),Motivo:'Apoyo temporal'};
 assert.equal(act(send,'staff','assign21',a).Asignaciones21[0].destination,site);
 act(send,'staff','assign21',a,undefined,false);
 act(send,'staff','assign21',{...a,Sede:999},undefined,false);
 send({op:'switch',data:{site}});assert.equal(d().Contratos21.length,0);assert.equal(d().Planillas21.length,0);
 send({op:'switch',data:{site:1}});
 send({k:'user',data:{Nombre:'Contador prueba',Usuario:'contaf216',Rol:'Contabilidad',Clave:'Temporal.216.Mena',sites:[1],deny:['commission.settlePayroll']}});
 const c=login('contaf216','Temporal.216.Mena','Renovada.216.Mena');assert.equal(c.state().db.Contratos21.length,1);
 act(c,'staff','area21',{Nombre:'Sin autorización'},undefined,false);
 act(c,'commission','advance21',{Empleado:e,Importe:10,Referencia:'Sin autorización'},undefined,false);
 const p=act(c,'commission','draft21',{Empleado:e,Periodo:prior}).Planillas21[0];
 act(c,'journal','save',{Fecha:today(),Concepto:'Cuenta controlada',Debe:'62121',Haber:'41121',Total:100},undefined,false);
 verify();assert.equal(p.state,'Borrador');
});
