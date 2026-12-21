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
 const dir=mkdtempSync(join(tmpdir(),'mena-f315-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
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
function setup(send,d){
 const e=d().staff[0].id,area=act(send,'staff','area21',{Nombre:'Óptica y atención'}).Areas21[0];
 act(send,'staff','contract21',{Empleado:e,Area:area.id,Cargo:'Asesor',Inicio:prior+'-01',Fin:day(90),Sueldo:1800,Minutos:480,Pension:'ONP'});
 act(send,'commission','policy21',{Periodo:prior,AFP:10,ONP:10,Salud:9,CTS:8,Gratificacion:15,Sobretiempo:25,Divisor:30,Fuente:'Parámetros ficticios de ensayo'});
 return e;
}

test('F3-15 · contratos sucesivos, corrección auditada, borrador, remisión parcial y saldo',t=>{
 const {send,d,verify}=fixture(t),e=d().staff[0].id;
 const area=act(send,'staff','area21',{Nombre:'Laboratorio y ventas'}).Areas21[0];
 const c={Empleado:e,Area:area.id,Cargo:'Técnico',Sueldo:1800,Minutos:480,Pension:'ONP',Modalidad:'Plazo fijo',HorasSemanales:40,Documento:'DEMO-CT-1'};
 act(send,'staff','contract21',{...c,Inicio:prior+'-01',Fin:prior+'-15'});
 act(send,'staff','contract21',{...c,Sueldo:2400,Inicio:prior+'-16',Fin:day(90)});
 assert.equal(d().FichasContrato40.length,2);
 act(send,'commission','policy21',{Periodo:prior,AFP:10,ONP:10,Salud:9,CTS:8,Gratificacion:15,Sobretiempo:25,Divisor:30,Fuente:'Parámetros ficticios de ensayo'});
 act(send,'attendance','shift21',{Empleado:e,Fecha:prior+'-04',Estado:'Ausencia',Inicio:'09:00',Fin:'17:00'});
 const shift=d().Turnos21[0];act(send,'attendance','correct40',{Tipo:'Turno',Motivo:'Corrección de fichaje'},shift.id);
 assert.equal(d().CorreccionesAsistencia40[0].target,shift.id);
 act(send,'attendance','shift21',{Empleado:e,Fecha:prior+'-04',Estado:'Descanso'});
 const variable=act(send,'commission','variable21',{Empleado:e,Periodo:prior,Tipo:'Bono',Importe:100,Motivo:'Bono ficticio'}).Variables21[0];
 const p=act(send,'commission','draft21',{Empleado:e,Periodo:prior}).Planillas21[0];
 assert.equal(p.detail.segments.length,2);assert.equal(p.detail.active,+last.slice(-2));
 assert.equal(p.detail.salary,Math.round(180000*15/p.detail.active)+Math.round(240000*(p.detail.active-15)/p.detail.active));
 act(send,'commission','correct40',{Tipo:'Variable',Motivo:'Importe registrado por error'},variable.id);
 assert.equal(d().CorreccionesVariable40[0].target,variable.id);
 act(send,'commission','approve21',{},p.id,false);
 act(send,'commission','refresh21',{},p.id);act(send,'commission','approve21',{},p.id);
 act(send,'attendance','correct40',{Tipo:'Turno',Motivo:'Periodo aprobado'},d().Turnos21[0].id,false);
 const o=d().ObligacionesLaborales40.find(x=>x.payroll===p.id&&x.account==='40322');assert(o.remaining>100);
 act(send,'commission','remit40',{Cuenta:'40322',Importe:1,Referencia:'DEMO-REM-1'},p.id);
 assert.equal(d().ObligacionesLaborales40.find(x=>x.account==='40322').remaining,o.remaining-100);
 act(send,'commission','remit40',{Cuenta:'40322',Importe:1,Referencia:'DEMO-REM-1'},p.id,false);
 act(send,'commission','remit40',{Cuenta:'40322',Importe:o.amount/100,Referencia:'DEMO-REM-2'},p.id,false);
 act(send,'commission','remit40',{Cuenta:'40322',Importe:(o.remaining-100)/100,Referencia:'DEMO-REM-3'},p.id);
 assert.equal(d().ObligacionesLaborales40.find(x=>x.account==='40322').remaining,0);
 const j=d().journal.find(x=>x.Debe==='40322'&&x.Haber==='104');assert(j);
 act(send,'journal','toggle',{},j.id,false);verify();
});
test('F3-15 · separación de sedes y permisos de remisión',t=>{
 const {send,d,verify,login}=fixture(t),e=setup(send,d);
 const p=act(send,'commission','draft21',{Empleado:e,Periodo:prior}).Planillas21[0];
 act(send,'commission','remit40',{Cuenta:'40322',Importe:1,Referencia:'NO-REM-1'},p.id,false);
 act(send,'commission','approve21',{},p.id);
 send({k:'user',data:{Nombre:'Contador prueba',Usuario:'contaf315',Rol:'Contabilidad',Clave:'Temporal.315.Mena',sites:[1],deny:['commission.settlePayroll']}});
 const c=login('contaf315','Temporal.315.Mena','Renovada.315.Mena');
 act(c,'commission','remit40',{Cuenta:'40322',Importe:1,Referencia:'NO-REM-2'},p.id,false);
 send({k:'branch',data:{Nombre:send.state().me.places[0].Nombre,Sede:'Sucursal RRHH'}});
 const site=send.state().me.places.find(x=>x.Sede==='Sucursal RRHH').id;
 send({op:'switch',data:{site}});assert.equal(d().ObligacionesLaborales40.length,0);assert.equal(d().FichasContrato40.length,0);verify();
});
