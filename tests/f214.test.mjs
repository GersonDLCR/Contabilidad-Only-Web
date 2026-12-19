import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execute} from '../lib/security.mjs';
import {openDB,verifyAll} from '../lib/sites.mjs';
import {today} from '../lib/catalog.mjs';
import {derive} from '../lib/views.mjs';
const day=n=>new Date(Date.parse(today())+n*86400000).toISOString().slice(0,10);
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'mena-f214-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const Clave='Mena-F214-Pruebas';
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
const setupFiscal=(send,extra={})=>{
 const profile={RUC:'20999999990',RazonSocial:'Óptica ficticia & compañía',Direccion:'Domicilio de ensayo',Establecimiento:'0000',Regimen:'RMT',Fuente:'Registro de prueba no verificado',Revisado:today(),...extra};
 const act=(op,data={},id,ok=true,k='doc')=>send({k,op,id,data},ok);
 act('profile19',profile);
 const series=act('series19',{Tipo:'Factura',Serie:'FT01'}).SeriesFiscales19[0];
 const nc=act('series19',{Tipo:'NC factura',Serie:'FC01'}).SeriesFiscales19[0];
 return {act,profile,series,nc};
};
const customer=(send)=>send({k:'pac',data:{Nombre:'Empresa ficticia <ensayo>',Tipo:'Empresa',Identificación:'RUC',Documento:'20987654326',Consentimiento:'Pendiente'}}).pac[0];
test('F2-14 · perfil fiscal, XML sin firma, rechazo y aceptación local sin asientos',t=>{
 const {send,d,prod,adjust,sell,verify}=fixture(t),p=prod({Precio:118}),w=d().principal;adjust(p,w,5);
 const {act,profile,series}=setupFiscal(send),c=customer(send);
 act('profile19',{...profile,RUC:'20999999991'},undefined,false);
 const s=sell(p,w,1,{Paciente:c.id,Documento:'Factura'}).sale[0],doc=d().doc.find(x=>x.Venta===s.id);
 const x=d().SnapshotsFiscales19.find(x=>x.doc===doc.id);assert.equal(x.base,10000);assert.equal(x.tax,1800);assert.equal(x.identity_number,c.Documento);assert.equal(x.currency,'PEN');
 act('profile19',{...profile,RazonSocial:'Otra razón social de ensayo'});
 const ledger=JSON.stringify(d().journal),sale=JSON.stringify(d().sale);
 act('toggle',{},doc.id,false);
 const e=act('prepare19',{Serie:series.id},doc.id).SobresFiscales19[0];
 assert.match(e.xml,/BORRADOR DIDÁCTICO SIN FIRMA/);assert.match(e.xml,/Óptica ficticia &amp; compañía/);assert.match(e.xml,/Empresa ficticia &lt;ensayo&gt;/);
 assert.equal(e.label,'FT01-00000001');
 act('prepare19',{Serie:series.id},doc.id,false);
 act('simulate19',{Resultado:'Rechazar'},doc.id);
 act('contingency19',{Motivo:'Ensayo sin conectividad'},doc.id);
 act('simulate19',{Resultado:'Aceptar'},doc.id);
 assert.equal(d().SobresFiscales19[0].state,'Aceptación simulada');
 assert.equal(d().EventosFiscales19[0].response.environment,'LOCAL_TEST');
 act('simulate19',{Resultado:'Aceptar'},doc.id,false);
 const draft=act('debit19',{Importe:12,Motivo:'Ensayo de débito'},doc.id).BorradoresDebito19[0];
 act('discardDebit19',{},draft.id);
 assert.equal(JSON.stringify(d().sale),sale);assert.equal(JSON.stringify(d().journal),ledger);
 act('void19',{Motivo:'Baja de ensayo sin efecto contable'},doc.id);
 assert.equal(d().doc.find(x=>x.id===doc.id).EstadoFiscal,'Baja simulada');assert.equal(JSON.stringify(d().journal),ledger);verify();
});
test('F2-14 · nota parcial conserva original, céntimos y serie de referencia',t=>{
 const {send,d,prod,adjust,sell,verify}=fixture(t),p=prod({Precio:118}),w=d().principal;adjust(p,w,5);
 const {act,series,nc}=setupFiscal(send),c=customer(send);
 const s=sell(p,w,2,{Paciente:c.id,Documento:'Factura'}).sale[0],doc=d().doc.find(x=>x.Venta===s.id);
 act('prepare19',{Serie:series.id},doc.id);
 const r=send({k:'sale',op:'return17',id:s.id,data:{Linea:0,Cantidad:1,Motivo:'Devolución parcial de ensayo'}}),note=r.doc.find(x=>x.Venta===s.id&&x.Documento==='Nota de crédito');
 const snap=d().SnapshotsFiscales19.find(x=>x.doc===note.id);assert.equal(snap.reference,doc.id);assert.equal(snap.base,-10000);assert.equal(snap.tax,-1800);assert.equal(snap.total,-11800);
 act('prepare19',{Serie:nc.id},note.id,false);act('simulate19',{Resultado:'Aceptar'},doc.id);
 act('prepare19',{Serie:nc.id},note.id);const e=d().SobresFiscales19.find(x=>x.doc===note.id);assert.match(e.xml,/CreditNote/);assert.match(e.xml,/FT01-00000001/);assert.match(e.xml,/ResponseCode>07/);
 act('simulate19',{Resultado:'Aceptar'},note.id);act('void19',{Motivo:'No debe invalidar referencia'},doc.id,false);
 const rev=derive(d()).sire.find(r=>r.id===note.id);assert.equal(rev.IGV,-1800);verify();
});
test('F2-14 · sin perfil, identidad inválida y series incompatibles no generan XML',t=>{
 const {send,d,prod,adjust,sell,verify}=fixture(t),p=prod(),w=d().principal;adjust(p,w,6);
 const sale=sell(p,w,1,{Documento:'Boleta'}).sale[0],doc=d().doc.find(x=>x.Venta===sale.id);
 const {act,series}=setupFiscal(send);
 act('prepare19',{Serie:series.id},doc.id,false);
 const other=sell(p,w,1,{Documento:'Factura'}).sale[0],x=d().doc.find(r=>r.Venta===other.id);
 act('prepare19',{Serie:series.id},x.id,false);
 assert.equal(d().SobresFiscales19.length,0);
 act('series19',{Tipo:'Boleta',Serie:'FT02'},undefined,false);
 act('obligation19',{Periodo:today().slice(0,7),Obligacion:'Revisión mensual',Vence:day(5),Fuente:'Calendario de prueba'},undefined,true,'sire');
 const o=d().Obligaciones19[0];act('reviewObligation19',{Evidencia:'Revisión local de prueba'},o.id,true,'sire');assert.equal(d().Obligaciones19[0].state,'Revisada');verify();
});
test('F2-14 · permisos fiscales separados, series únicas multisede',t=>{
 const {send,d,prod,adjust,sell,verify,login}=fixture(t),p=prod(),w=d().principal;adjust(p,w,3);
 const {act,profile,series}=setupFiscal(send),c=customer(send);
 const s=sell(p,w,1,{Paciente:c.id,Documento:'Factura'}).sale[0],doc=d().doc.find(x=>x.Venta===s.id);
 act('prepare19',{Serie:series.id},doc.id);
 send({k:'user',data:{Nombre:'Vendedor fiscal',Usuario:'ventaf214',Rol:'Ventas',Clave:'Temporal.214.Mena',sites:[1],deny:[]}});
 const v=login('ventaf214','Temporal.214.Mena','Nueva.214.Mena');assert.equal(v.state().db.SobresFiscales19[0].xml,undefined);assert.equal(v.state().db.SnapshotsFiscales19.find(x=>x.doc===doc.id).identity_number,undefined);
 v({k:'doc',op:'simulate19',id:doc.id,data:{Resultado:'Aceptar'}},false);
 send({k:'user',data:{Nombre:'Contador fiscal',Usuario:'contaf214',Rol:'Contabilidad',Clave:'Temporal.214.Mena',sites:[1],deny:[]}});
 const cf=login('contaf214','Temporal.214.Mena','Nueva.214.Mena');assert.equal(cf.state().db.pac.length,0);assert.match(cf.state().db.SobresFiscales19[0].xml,/BORRADOR/);
 cf({k:'doc',op:'simulate19',id:doc.id,data:{Resultado:'Aceptar'}});
 send(null);
 send({k:'branch',data:{Nombre:send.state().me.places[0].Nombre,Sede:'Sede fiscal de prueba'}});
 send({op:'switch',data:{site:2}});
 act('profile19',{...profile,Establecimiento:'0001'});
 act('series19',{Tipo:'Factura',Serie:'FT01'},undefined,false);act('series19',{Tipo:'Factura',Serie:'FT02'});
 assert.equal(d().SnapshotsFiscales19.length,0);verify();
});
test('F2-14 · moneda original USD preservada, XML restringido y conciliación de tickets',t=>{
 const {send,d,prod,adjust,sell,verify}=fixture(t),p=prod({Precio:118}),w=d().principal;adjust(p,w,6);
 const {act,series}=setupFiscal(send),c=customer(send),period=today().slice(0,7);
 const summary=()=>derive(d()).ConciliacionFiscal19.find(x=>x.period===period);
 const prior=summary();
 const ticket=sell(p,w,1).sale[0];const after=summary();
 assert.equal(after.accounting-prior.accounting,1800);assert.equal(after.output,prior.output);assert.equal(after.excluded-prior.excluded,1800);assert.equal(after.unexplained,prior.unexplained);
 send({k:'sale',op:'return17',id:ticket.id,data:{Linea:0,Cantidad:1,Motivo:'Nota sobre ticket excluido'}});
 assert.equal(summary().excluded,prior.excluded);assert.equal(summary().unexplained,prior.unexplained);
 const tc=send({k:'rates',data:{Fecha:today(),Cambio:'3.60',Fuente:'Ensayo fiscal'}}).rates[0];
 const usd=sell(p,w,1,{Paciente:c.id,Documento:'Factura',Moneda:'USD',TasaId:tc.rateId}).sale[0];
 const doc=d().doc.find(x=>x.Venta===usd.id),snap=d().SnapshotsFiscales19.find(x=>x.doc===doc.id);
 assert.equal(snap.currency,'USD');assert.equal(snap.rate,36000);assert.equal(snap.original_total,3278);assert.equal(snap.total,11801);
 act('prepare19',{Serie:series.id},doc.id,false);verify();
});
