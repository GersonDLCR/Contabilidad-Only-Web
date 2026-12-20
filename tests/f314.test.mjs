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

test('F3-14 norma exacta, aprobación, no extrapolación, registro y retiro sin asiento',t=>{
 const {send,d,verify,login}=fixture(t);setupFiscal(send);
 const period='2026-01',ledger=JSON.stringify(d().journal),ref={Regimen:'RMT',Periodo:period,Obligacion:'Obligación ficticia de ensayo',UIT:5000,Vence:'2026-02-15',Fuente:'https://www.sunat.gob.pe/',Referencia:'Norma ficticia sólo prueba'};
 const action=(op,data={},id,ok=true)=>send({k:'sire',op,id,data},ok);
 action('normDraft39',{...ref,Fuente:'https://sunat.gob.pe.evil.example'},undefined,false);
 const n=action('normDraft39',ref).Normas39[0];
 action('normObligation39',{Periodo:period},n.id,false);
 action('normApprove39',{Confirmar:true,Referencia:'Revisión ficticia'},n.id);
 action('normObligation39',{Periodo:'2026-02'},n.id,false);
 action('normObligation39',{Periodo:period},n.id);
 assert.equal(d().Obligaciones19[0].source,ref.Fuente);assert.equal(d().Obligaciones19[0].due,ref.Vence);
 assert.equal(d().NormObligaciones39[0].norm,n.id);
 action('normObligation39',{Periodo:period},n.id,false);
 const n2=action('normDraft39',ref).Normas39[0];action('normApprove39',{Confirmar:true,Referencia:'Revisión ficticia'},n2.id,false);
 action('normRetire39',{Referencia:'Sustituida en revisión'},n.id);action('normApprove39',{Confirmar:true,Referencia:'Revisión ficticia'},n2.id);
 assert.equal(JSON.stringify(d().journal),ledger);
 send({k:'user',data:{Nombre:'Ventas demo',Usuario:'ventas',Rol:'Ventas',Clave:'Temporal-123456',sites:[1]}});
 const sales=login('ventas','Temporal-123456','Cambio-123456');
 assert.equal(sales.state().db.Normas39,undefined);
 sales({k:'sire',op:'normDraft39',data:ref},false);
 verify();
});
test('F3-14 revisión documental fiscal es versionada, manual y no altera perfil',t=>{
 const {send,d,verify}=fixture(t);const {act,profile}=setupFiscal(send);
 const id=d().PerfilesFiscales19[0].id,entry={Estado:'Activo',Condicion:'Habido',RazonSocial:'Razón ficticia revisada',Direccion:'Domicilio ficticio revisado',Fuente:'https://www.sunat.gob.pe/',Referencia:'Folio ficticio'};
 act('profileReview39',entry,id);
 assert.equal(d().RevisionFiscal39[0].name,entry.RazonSocial);assert.equal(d().PerfilesFiscales19[0].name,profile.RazonSocial);
 act('profile19',{...profile,RazonSocial:'Versión de prueba 2'});
 act('profileReview39',entry,id,false);verify();
});
