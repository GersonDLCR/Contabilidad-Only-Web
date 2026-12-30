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
 const dir=mkdtempSync(join(tmpdir(),'mena-f217-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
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
test('F2-17 · comparativo contable, costes indirectos y sedes autorizadas',t=>{
 const {send,d,verify,login}=fixture(t);
 const prior=rep(send,'financial').sections[0].rows;
 post(send,day(-1),'121','701',100);
 post(send,today(),'121','701',250);post(send,today(),'691','201',50);post(send,today(),'639','104',30);
 let r=rep(send,'financial');
 assert.equal(r.sections[0].rows[0][1]-prior[0][1],25000);assert.equal(r.sections[0].rows[0][2]-prior[0][2],10000);
 assert.equal(r.sections[0].rows[1][1]-prior[1][1],5000);assert.equal(r.sections[0].rows[3][1]-prior[3][1],3000);assert.equal(r.sections[0].rows[6][1]-prior[6][1],17000);
 send({k:'branch',data:{Nombre:send.state().me.places[0].Nombre,Sede:'Sucursal reporte'}});
 const site=send.state().me.places.find(x=>x.Sede==='Sucursal reporte').id;
 send({op:'switch',data:{site}});post(send,today(),'121','701',460);send({op:'switch',data:{site:1}});
 r=rep(send,'financial',{scope:'company'});assert.equal(r.sections[1].rows.length,3);assert.equal(r.sections[1].rows[1][1],46000);
 send({k:'branch',data:{Nombre:'Empresa separada',Sede:'Sucursal ajena'}});
 const other=send.state().me.places.find(x=>x.Sede==='Sucursal ajena').id;send({op:'switch',data:{site:other}});post(send,today(),'121','701',990);send({op:'switch',data:{site:1}});
 r=rep(send,'financial',{scope:'company'});assert.equal(r.sections[1].rows.length,3);
 send({k:'user',data:{Nombre:'Contador prueba',Usuario:'contaf217',Rol:'Contabilidad',Clave:'Temporal.217.Mena',sites:[1],deny:['journal.export']}});
 const c=login('contaf217','Temporal.217.Mena','Renovada.217.Mena');assert.equal(rep(c,'financial',{scope:'company'}).sections[1].rows.length,2);assert.equal(rep(c,'financial').canExport,false);
 rep(c,'financial',{format:'xlsx'},false);
 rep(send,'financial',{from:day(-400)},false);rep(send,'financial',{to:'2026-02-30'},false);rep(send,'financial',{to:day(1)},false);
 verify();assert(d().journal.length);
});
test('F2-17 · margen exacto por fecha de venta y nota, cuotas y morosidad',t=>{
 const {send,d,prod,adjust,sell,purchase,verify}=fixture(t);
 const base=rep(send,'receivable').sections[0].rows,basePay=rep(send,'payable').sections[0].rows;
 const p=prod({Nombre:'Montura =sin fórmula'}),w=d().warehouse[0].id;adjust(p,w,5);
 const sale=sell(p,w,2,{Fecha:day(-60),MotivoRetroactivo:'Venta histórica de ensayo',Cuotas:2,PrimerVencimiento:day(-45)}).sale[0];
 const aging=rep(send,'receivable');assert.equal(aging.sections[0].rows.at(-1)[2]-base.at(-1)[2],20000);assert.equal(aging.sections[0].rows[3][2]-base[3][2],10000);assert.equal(aging.sections[0].rows[2][2]-base[2][2],10000);
 let r=rep(send,'products',{from:day(-60),to:day(-60)});const original=r.sections[0].rows.at(-1);assert.equal(original[1],2);assert.equal(original[2],16949);assert.equal(original[3],4000);
 send({k:'sale',op:'return17',id:sale.id,data:{Linea:0,Cantidad:1,Motivo:'Devolución prueba'}});
 r=rep(send,'products',{from:day(-60),to:day(-60)});assert.deepEqual(r.sections[0].rows.at(-1),original);
 r=rep(send,'products');assert.equal(r.sections[0].rows.at(-1)[1],-1);
 assert.equal(rep(send,'receivable').sections[0].rows.at(-1)[2]-base.at(-1)[2],10000);
 purchase(p,w,1,{Vence:today()});assert.equal(rep(send,'payable').sections[0].rows[1][2]-basePay[1][2],2360);
 verify();
});
test('F2-17 · reportes clínicos y laboratorio agregados; denegación y formatos nativos',t=>{
 const {send,d,login,verify}=fixture(t);
 send({k:'clinical',data:{Paciente:d().pac[0].id,Fecha:today(),Profesional:'Profesional ficticio',Motivo:'INFORMACIÓN PRIVADA',Hallazgos:'INFORMACIÓN PRIVADA',Plan:'Control de prueba'}});
 const c=rep(send,'clinical');assert.equal(c.sections[0].rows.at(-1)[1],1);assert(!JSON.stringify(c).includes('INFORMACIÓN PRIVADA'));
 const lab=rep(send,'laboratory');assert.deepEqual(lab.sections.slice(0,2).map(s=>s.title),['Estado de trabajos','Seguimiento']);assert(lab.sections.some(s=>s.title==='Carga y vencimientos por laboratorio'));
 const x=rep(send,'financial',{format:'xlsx'}),pdf=rep(send,'financial',{format:'pdf'});
 const xb=Buffer.from(x.content,'base64'),pb=Buffer.from(pdf.content,'base64');assert.equal(xb.subarray(0,2).toString(),'PK');assert(pb.toString('latin1').startsWith('%PDF-1.4'));assert(pb.toString('latin1').includes('xref'));
 assert.equal(x.mime,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');assert.equal(pdf.mime,'application/pdf');
 send({k:'user',data:{Nombre:'Ventas prueba',Usuario:'ventaf217',Rol:'Ventas',Clave:'Temporal.217.Mena',sites:[1],deny:[]}});
 const v=login('ventaf217','Temporal.217.Mena','Renovada.217.Mena');
 for(const kind of ['clinical','financial','products','payable'])rep(v,kind,{},false);
 rep(v,'receivable',{scope:'company'},false);assert.equal(rep(v,'receivable').kind,'receivable');
 verify();
});
test('F2-17 · devolución total histórica por documento, exportación auditada y referencia sin acceso',t=>{
 const {send,d,prod,adjust,sell,verify}=fixture(t);
 const p=prod(),w=d().warehouse[0].id;adjust(p,w,2);
 const sale=sell(p,w,1,{Fecha:day(-2),MotivoRetroactivo:'Venta histórica prueba'}).sale[0];
 const was=rep(send,'products',{from:day(-2),to:day(-2)}).sections[0].rows.at(-1);
 send({k:'sale',op:'refund',id:sale.id,data:{}});
 assert.deepEqual(rep(send,'products',{from:day(-2),to:day(-2)}).sections[0].rows.at(-1),was);
 const refunded=rep(send,'products').sections[0].rows.at(-1);
 assert.deepEqual(refunded.slice(1),was.slice(1).map(n=>-n));
 const requested=rep(send,'products',{format:'xlsx'});assert(requested.content);
 send(null);assert(send.state().me.events.some(e=>e.action==='Exportación reporte XLSX'&&e.ref.includes('products')));
 rep(send,'financial',{scope:'unrelated'},false);
 rep(send,'financial',{format:'html'},false);
 verify();
});
