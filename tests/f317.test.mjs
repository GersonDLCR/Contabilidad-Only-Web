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
 const dir=mkdtempSync(join(tmpdir(),'mena-f317-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const Clave='Mena-F217-Pruebas';
 execute({op:'setup',Clave},'',dir);
 function login(Usuario='admin',password=Clave,nueva){
  const init=execute({op:'login',Usuario,Clave:password,nueva},'',dir);assert(init.cookie,init.body.error);
  let state=init.body;
  function send(cmd,ok=true){
   const result=execute(cmd?{site:state.me.site,sid:state.me.sid,version:state.db.version,...cmd}:null,init.cookie,dir);
   assert.equal(result.status,ok?200:400,result.body.error);
   if(result.body.me)state=result.body;
   return result.body.notifications||result.body.report||result.body.download|| (ok?state.db:result.body);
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

const inbox=(send,data={},ok=true)=>send({op:'notifications41',data:{filter:'all',...data}},ok);
const action=(send,a,action,extra={},ok=true)=>inbox(send,{action,id:a.id,fingerprint:a.fingerprint,...extra},ok);
const by=(r,kind,ref)=>r.rows.find(a=>a.kind===kind&&(ref===undefined||a.ref===ref));
test('F3-17 · estado por usuario, prioridad, configuración, borrador y obsolescencia',t=>{
 const {send,d,prod,adjust,verify,login}=fixture(t);
 const p=prod({Nombre:'Montura alerta F317',Mínimo:1}),w=d().warehouse[0].id;
 let a=by(inbox(send,{categoryFilter:'inventory'}),'minimum',p.id);assert(a);assert.equal(a.priority,'Alta');
 action(send,a,'read');assert(by(inbox(send,{categoryFilter:'inventory'}),'minimum',p.id).read);
 action(send,a,'snooze',{days:3},false);
 inbox(send,{action:'preference',category:'inventory',muted:true});assert(!by(inbox(send,{filter:'active',categoryFilter:'inventory'}),'minimum',p.id).muted);
 adjust(p,w,1);
 assert(!by(inbox(send,{categoryFilter:'inventory'}),'minimum',p.id).read);
 action(send,a,'read',{},false);
 a=by(inbox(send,{categoryFilter:'inventory'}),'minimum',p.id);assert.equal(a.priority,'Media');assert(a.muted);
 inbox(send,{action:'preference',category:'inventory',muted:false});
 action(send,a,'snooze',{days:3});assert(by(inbox(send,{filter:'snoozed',categoryFilter:'inventory'}),'minimum',p.id).snooze);
 action(send,a,'resume');assert(!by(inbox(send,{filter:'active',categoryFilter:'inventory'}),'minimum',p.id).snooze);
 const agenda=send({k:'agenda',data:{Paciente:d().pac[0].id,Fecha:day(5),Hora:'09:00',Servicio:'Consulta ficticia',Profesional:'Profesional demo',Notas:'DATOS PRIVADOS F317'}}).agenda[0];
 const ap=by(inbox(send,{categoryFilter:'appointment'}),'appointment',agenda.id);assert(ap);assert(!JSON.stringify(ap).includes('DATOS PRIVADOS F317'));assert(!JSON.stringify(ap).includes(d().pac[0].Nombre));
 action(send,ap,'draft');assert(by(inbox(send,{categoryFilter:'appointment'}),'appointment',agenda.id).draft);
 action(send,ap,'readMany',{items:[{id:ap.id,fingerprint:ap.fingerprint}]});
 assert(by(inbox(send,{categoryFilter:'appointment'}),'appointment',agenda.id).read);
 inbox(send,{action:'config',window:2,stock_days:30,review_days:7});
 assert(!by(inbox(send,{categoryFilter:'appointment'}),'appointment',agenda.id));
 inbox(send,{action:'config',window:0,stock_days:30,review_days:7},false);
 send({k:'user',data:{Nombre:'Ventas demo',Usuario:'ventaf317',Rol:'Ventas',Clave:'Temporal.317.Mena',sites:[1],deny:[]}});
 const v=login('ventaf317','Temporal.317.Mena','Renovada.317.Mena');
 assert(!by(inbox(v,{categoryFilter:'inventory'}),'minimum',p.id).read);
 inbox(v,{action:'config',window:10,stock_days:30,review_days:7},false);
 send(null);assert(send.state().me.events.some(x=>x.action==='Notificación · draft'));
 verify();
});
test('F3-17 · gestión de responsables, aislamiento por sede y permisos de fuentes',t=>{
 const {send,prod,verify,login}=fixture(t),p=prod({Nombre:'Montura responsabilidad',Mínimo:1});
 const a=by(inbox(send,{categoryFilter:'inventory'}),'minimum',p.id);action(send,a,'claim');
 send({k:'user',data:{Nombre:'Vendedor ficticio',Usuario:'v317claim',Rol:'Ventas',Clave:'Temporal.317.Mena',sites:[1],deny:[]}});
 const v=login('v317claim','Temporal.317.Mena','Renovada.317.Mena');
 const mine=by(inbox(v,{categoryFilter:'inventory'}),'minimum',p.id);assert(mine.claimed&&!mine.claimed.mine);
 action(v,mine,'claim',{},false);action(v,mine,'release',{},false);
 action(send,a,'release');action(v,mine,'claim');assert(by(inbox(v,{categoryFilter:'inventory'}),'minimum',p.id).claimed.mine);
 inbox(v,{categoryFilter:'payroll'},false);assert(!inbox(v).categories.some(x=>x.key==='payroll'||x.key==='fiscal'));
 send({k:'branch',data:{Nombre:send.state().me.places[0].Nombre,Sede:'Sucursal F317'}});
 const site=send.state().me.places.find(x=>x.Sede==='Sucursal F317').id;
 send({op:'switch',data:{site}});assert(!inbox(send).rows.some(x=>x.id===a.id));action(send,a,'read',{},false);assert.equal(inbox(send).rule.window,7);
 send({op:'switch',data:{site:1}});assert(by(inbox(send,{categoryFilter:'inventory'}),'minimum',p.id).claimed);
 verify();
});
test('F3-17 · alertas por cuota, lotes, obligación fiscal y fuentes sin modificación',t=>{
 const {send,d,prod,sell,purchase,verify}=fixture(t),p=prod({Nombre:'Lentes alerta',Mínimo:1}),w=d().warehouse[0].id;
 purchase(p,w,5,{LotePartida:'F317-LOTE',VencePartida:day(3),Vence:day(2)});
 const s=sell(p,w,1,{Cuotas:2,PrimerVencimiento:day(2)}).sale[0];
 const lot=by(inbox(send,{categoryFilter:'inventory'}),'lot-expiry');assert(lot&&lot.title.includes('F317-LOTE'));
 const ar=inbox(send,{categoryFilter:'receivable'});const q=ar.rows.find(x=>x.ref===s.id+'/1');assert(q&&q.amount===5000);
 const purchaseAlert=inbox(send,{categoryFilter:'payable'}).rows.find(x=>x.ref===d().purchase[0].id);assert(purchaseAlert&&purchaseAlert.amount===11800);
 const before=d().version;action(send,q,'read');action(send,q,'claim');send(null);assert.equal(d().version,before);assert.equal(d().sale.find(x=>x.id===s.id).Saldo,10000);
 send({k:'doc',op:'profile19',data:{RUC:'20999999990',RazonSocial:'Óptica demo',Direccion:'Dirección ficticia',Establecimiento:'0000',Regimen:'RMT',Fuente:'Ficticio',Revisado:today()}});
 send({k:'sire',op:'obligation19',data:{Periodo:today().slice(0,7),Obligacion:'Revisión fiscal de prueba',Vence:day(3),Fuente:'Calendario ficticio'}});
 const fiscal=inbox(send,{categoryFilter:'fiscal'}).rows.find(x=>x.title.includes('Revisión fiscal de prueba'));assert(fiscal);
 verify();assert(d().journal.length>0);
});
