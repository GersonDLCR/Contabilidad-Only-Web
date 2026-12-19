import assert from 'node:assert/strict';
import {execute} from '../lib/security.mjs';
import {today} from '../lib/catalog.mjs';
import {openDB,verifyAll} from '../lib/sites.mjs';
// These operations are only called against a freshly generated fictional demo.
export function enrichDemo(dir){
 const auth=execute({op:'login',Usuario:'admin',Clave:'Mena-Demo-2026!'},'',dir);assert(auth.cookie,auth.body.error);
 let state=auth.body,actions=0;
 function send(cmd){const r=execute({site:state.me.site,sid:state.me.sid,version:state.db.version,...cmd},auth.cookie,dir);assert.equal(r.status,200,JSON.stringify(cmd)+': '+r.body.error);state=r.body;actions++;return state.db;}
 const month=new Date(Date.UTC(+today().slice(0,4),+today().slice(5,7)-5,1)).toISOString().slice(0,7);
 for(const {id:site} of state.me.places){
  if(state.me.site!==site)send({op:'switch',data:{site}});
  const p=state.db.prod.find(x=>x.SKU.startsWith('DEMO-'));
  send({k:'adjust',data:{Fecha:today(),Producto:p.id,Tipo:'Entrada',Cantidad:2,Motivo:'Ajuste de inventario de demostración',Almacén:state.db.principal}});
  send({k:'fund',data:{Fecha:today(),Concepto:'Traslado ficticio de billetera a banco',Origen:'Yape',Destino:'Transferencia',Importe:10}});
  if(!state.db.cash.some(x=>x.Estado==='Abierto')){
   const balance=state.db.journal.reduce((n,j)=>n+(j.Debe==='101'?j.Total:0)-(j.Haber==='101'?j.Total:0),0);
   send({k:'cash',op:'open16',data:{Fondo:state.db.cash.length?balance/100:100}});
  }
  send({k:'period',data:{Periodo:month,Responsable:'Administración Demo'}});
 }
 const db=openDB(dir);try{verifyAll(db);db.exec('DELETE FROM sessions');}finally{db.close();}
 return actions;
}
