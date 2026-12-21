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
 const dir=mkdtempSync(join(tmpdir(),'mena-f316-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const Clave='Mena-F217-Pruebas';
 execute({op:'setup',Clave},'',dir);
 function login(Usuario='admin',password=Clave,nueva){
  const init=execute({op:'login',Usuario,Clave:password,nueva},'',dir);assert(init.cookie,init.body.error);
  let state=init.body;
  function send(cmd,ok=true){
   const result=execute(cmd?{site:state.me.site,sid:state.me.sid,version:state.db.version,...cmd}:null,init.cookie,dir);
   assert.equal(result.status,ok?200:400,result.body.error);
   if(result.body.me)state=result.body;
   return result.body.report||result.body.download|| (ok?state.db:result.body);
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
const rep=(send,kind,extra={},ok=true)=>send({op:'report22',data:{kind,from:today(),to:today(),...extra}},ok);
const post=(send,Fecha,Debe,Haber,Total)=>send({k:'journal',data:{Fecha,Debe,Haber,Total,Concepto:'Prueba reporte'}});

const kpi=(r,label)=>r.kpis.find(k=>k.label===label)?.value;
test('F3-16 · ventas, notas históricas, compras y cobertura por SKU',t=>{
 const {send,d,prod,adjust,sell,purchase,verify}=fixture(t);
 const before=rep(send,'sales'),p=prod({Nombre:'Montura analítica ficticia'}),w=d().warehouse[0].id;adjust(p,w,10);
 const sale=sell(p,w,2).sale[0];const b=rep(send,'sales');
 assert.equal(kpi(b,'Ventas netas operativas')-kpi(before,'Ventas netas operativas'),20000);
 assert.equal(kpi(b,'Comprobantes de venta')-kpi(before,'Comprobantes de venta'),1);
 send({k:'sale',op:'return17',id:sale.id,data:{Linea:0,Cantidad:1,Motivo:'Nota de prueba'}});
 const after=rep(send,'sales');assert.equal(kpi(after,'Notas de crédito')-kpi(before,'Notas de crédito'),10000);assert.equal(kpi(after,'Ventas netas operativas')-kpi(before,'Ventas netas operativas'),10000);
 const purchaseBefore=rep(send,'buying');purchase(p,w,3);
 const purchases=rep(send,'buying');assert.equal(kpi(purchases,'Compras netas operativas')-kpi(purchaseBefore,'Compras netas operativas'),7080);
 assert.equal(kpi(purchases,'Saldo por pagar hoy')-kpi(purchaseBefore,'Saldo por pagar hoy'),7080);
 const stock=rep(send,'inventory');const row=stock.sections[1].rows.find(x=>x[1]===p.SKU);assert(row);assert.equal(row[4],12);assert.equal(row[8],1);assert.equal(row[9],12);
 assert(!JSON.stringify(after).includes(d().pac[0].Nombre));verify();
});
test('F3-16 · centro de costos, presupuesto, movimiento monetario e interanual',t=>{
 const {send,d,verify}=fixture(t);
 const c=send({k:'budget',op:'center20',data:{Codigo:'F316',Nombre:'Laboratorio de prueba'}}).Centros20[0];
 const before=rep(send,'cashflow');
 post(send,today(),'634','104',10);
 const book=d().books[0];send({k:'budget',op:'assignCenter20',data:{Centro:c.id,Asiento:book.id,Motivo:'Asignación de prueba'}});
 send({k:'budget',op:'budget20',data:{Centro:c.id,Periodo:today().slice(0,7),Importe:50,Motivo:'Presupuesto de prueba'}});
 const r=rep(send,'centers');assert.equal(kpi(r,'Presupuesto configurado'),5000);assert.equal(kpi(r,'Gasto en centros presupuestados'),1000);
 const cash=rep(send,'cashflow');assert.equal(kpi(cash,'Abonos a cuentas monetarias')-kpi(before,'Abonos a cuentas monetarias'),1000);
 const fin=rep(send,'financial');assert(fin.sections.some(s=>s.title==='Comparativo interanual'));
 verify();
});
test('F3-16 · panel gerencial, aislamiento, tipos y exportación autenticada',t=>{
 const {send,d,login,verify}=fixture(t);
 const types=['overview','sales','buying','inventory','workforce','cashflow','centers','service'];
 for(const kind of types){const r=rep(send,kind);assert.equal(r.kind,kind);assert(r.kpis.length);assert(r.sections.length);}
 const a=rep(send,'overview');assert.equal(a.sections.find(x=>x.title==='Operación y saldos por sede').rows.length,1);
 send({k:'branch',data:{Nombre:send.state().me.places[0].Nombre,Sede:'Sucursal F316'}});const branch=send.state().me.places.find(x=>x.Sede==='Sucursal F316');
 send({op:'switch',data:{site:branch.id}});post(send,today(),'121','701',460);send({op:'switch',data:{site:1}});
 const b=rep(send,'overview',{scope:'company'});assert.equal(b.sections.find(x=>x.title==='Operación y saldos por sede').rows.length,2);assert.equal(kpi(b,'Ventas netas contables')-kpi(a,'Ventas netas contables'),46000);
 rep(send,'sales',{scope:'company'},false);
 const x=rep(send,'overview',{format:'xlsx'}),pdf=rep(send,'overview',{format:'pdf'});assert(Buffer.from(x.content,'base64').subarray(0,2).toString()==='PK');assert(Buffer.from(pdf.content,'base64').toString('latin1').includes('Indicadores clave'));
 send({k:'user',data:{Nombre:'Ventas prueba',Usuario:'ventaf316',Rol:'Ventas',Clave:'Temporal.316.Mena',sites:[1],deny:['doc.export']}});
 const v=login('ventaf316','Temporal.316.Mena','Renovada.316.Mena');assert.equal(rep(v,'sales').canExport,false);rep(v,'sales',{format:'xlsx'},false);
 for(const kind of ['overview','buying','workforce','cashflow','centers','service'])rep(v,kind,{},false);
 assert(!JSON.stringify(rep(v,'sales')).includes(d().pac[0].Nombre));verify();
});
test('F3-16 · nómina aprobada, actividad óptica y antigüedad por cuotas',t=>{
 const {send,d,prod,verify}=fixture(t);const e=d().staff[0].id,last=new Date(Date.UTC(+today().slice(0,4),+today().slice(5,7)-1,0)).toISOString().slice(0,10),prior=last.slice(0,7);
 const act=(k,op,data,id)=>send({k,op,data,id});
 const area=act('staff','area21',{Nombre:'Atención de prueba'}).Areas21[0];
 act('staff','contract21',{Empleado:e,Area:area.id,Cargo:'Asesor demo',Inicio:prior+'-01',Fin:day(10),Sueldo:1800,Minutos:480,Pension:'ONP'});
 act('commission','policy21',{Periodo:prior,AFP:10,ONP:10,Salud:9,CTS:8,Gratificacion:15,Sobretiempo:25,Divisor:30,Fuente:'Tasas ficticias'});
 act('attendance','shift21',{Empleado:e,Fecha:prior+'-04',Estado:'Trabajado',Inicio:'09:00',Fin:'17:00',Entrada:'09:00',Salida:'17:00',Descanso:0,Extra:0});
 const p=act('commission','draft21',{Empleado:e,Periodo:prior}).Planillas21[0];act('commission','approve21',{},p.id);
 const staff=rep(send,'workforce',{from:prior+'-01',to:last});assert.equal(kpi(staff,'Bruto aprobado'),180000);assert.equal(kpi(staff,'Horas trabajadas registradas'),8);assert.equal(kpi(staff,'Costo laboral provisionado (demo)'),237600);
 const baseline=rep(send,'service');send({k:'agenda',data:{Paciente:d().pac[0].id,Fecha:today(),Hora:'09:00',Servicio:'Evaluación óptica',Profesional:'Profesional demo',Notas:'Dato privado de prueba'}});
 const service=rep(send,'service');assert.equal(kpi(service,'Citas registradas')-kpi(baseline,'Citas registradas'),1);assert(!JSON.stringify(service).includes('Dato privado de prueba'));
 const item=prod(),w=d().warehouse[0].id;const old=rep(send,'payable');send({k:'purchase',op:'receive15',data:{Proveedor:d().vendor[0].id,TipoDocumento:'Referencia interna',Factura:'F316-CUOTAS',Fecha:day(-60),Vence:day(-40),Lineas:[{Producto:item.id,Cantidad:2,Precio:23.6,Almacén:w}],Cuotas:2,IntervaloCuotas:30}});
 const aged=rep(send,'payable');assert.equal(aged.sections[0].rows.at(-1)[2]-old.sections[0].rows.at(-1)[2],4720);assert(aged.sections[1].rows.some(x=>String(x[1]).includes('/ cuota')));
 verify();
});
