import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {inventoryReport26} from '../lib/inventory26.mjs';
import {load} from '../lib/store.mjs';
import {execute} from '../lib/security.mjs';
import {openDB,scope,verifyAll} from '../lib/sites.mjs';
import {today} from '../lib/catalog.mjs';
const day=n=>new Date(Date.parse(today())+n*86400000).toISOString().slice(0,10);
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'mena-f306-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const Clave='Mena-F306-Pruebas';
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
 const pData={Nombre:'Producto ficticio F306',SKU:'F306-P',Categoría:'Contacto',Precio:100,Costo:20,Stock:0,Mínimo:1,Máximo:15,Imagen:'Sin foto',Unidad:'Unidad',Activo:'Sí'};
 const prod=(data={})=>send({k:'prod',data:{...pData,...data}}).prod[0];
 const adjust=(p,w,n,extra={},ok=true)=>send({k:'adjust',data:{Fecha:today(),Producto:p.id,Tipo:n>0?'Entrada':'Salida',Cantidad:Math.abs(n),Motivo:'Prueba física',Almacén:w,...extra}},ok);
 const purchase=(p,w,n,extra={},ok=true)=>send({k:'purchase',data:{Fecha:today(),Proveedor:d().vendor[0].id,Factura:'F306-'+Math.random().toString(36).slice(2),Producto:p.id,Cantidad:n,Total:n*23.6,Vence:today(),Almacén:w,...extra}},ok);
 const sell=(p,w,n,extra={},ok=true)=>send({k:'pos',data:{Fecha:today(),Paciente:d().pac[0].id,Vendedor:d().staff[0].id,Documento:'Ticket',Detalle:[{product:p.id,q:n}],Almacén:w,...extra}},ok);
 const reserve=(p,w,n,extra={},ok=true)=>send({k:'reserve',data:{Paciente:d().pac[0].id,Producto:p.id,Cantidad:n,Vence:day(1),Almacén:w,...extra}},ok);
 const verify=()=>{const sql=openDB(dir);verifyAll(sql);sql.close();};
 return {send,d,dir,prod,adjust,purchase,sell,reserve,verify,login,pData};
}

test('F3-06 · sesión de conteo, captura ciega en sesión, revisión independiente y bloqueo de cambios',t=>{
 const {send,d,prod,adjust,verify,login}=fixture(t),p=prod(),w=d().principal;
 send({k:'user',data:{Nombre:'Auditor',Usuario:'auditor306',Rol:'Administrador',Clave:'Temporal.306.Mena',sites:[1],deny:[]}});
 adjust(p,w,5);
 const open=()=>send({k:'stock',op:'openCount26',data:{Almacén:w,Productos:[p.id],Motivo:'Conteo físico'}}).SesionesConteo26.find(s=>s.state==='Captura');
 const h=open();assert.equal(h.lines[0].expected,undefined);
 send({k:'stock',op:'submitCount26',id:h.id},false);
 send({k:'stock',op:'recordCount26',id:h.id,data:{Producto:p.id,Contado:7}});
 send({k:'stock',op:'submitCount26',id:h.id});
 const approve={k:'stock',op:'reviewCount26',id:h.id,data:{Decisión:'Aprobada',Motivo:'Conteo verificado'}};
 send(approve,false);
 const other=login('auditor306','Temporal.306.Mena','Nueva.306.Mena');other(approve);
 send(null);assert.equal(d().prod.find(x=>x.id===p.id).Stock,7);
 assert.equal(d().SesionesConteo26.find(s=>s.id===h.id).state,'Aprobada');
 const next=open();send({k:'stock',op:'recordCount26',id:next.id,data:{Producto:p.id,Contado:6}});send({k:'stock',op:'submitCount26',id:next.id});adjust(p,w,1);
 other(null);other({...approve,id:next.id},false);other({...approve,id:next.id,data:{Decisión:'Rechazada',Motivo:'Movimiento posterior'}});
 verify();
});
test('F3-06 · cuarentena, lote obligatorio, disponibilidad, reservas y reporte',t=>{
 const {send,d,prod,adjust,reserve,sell,verify,dir}=fixture(t),p=prod(),w=d().principal;
 send({k:'stock',op:'lotPolicy26',data:{Producto:p.id,Obligatorio:'Sí',Motivo:'Control de lotes'}});
 adjust(p,w,5,{},false);
 adjust(p,w,5,{LotePartida:'L-CONTROL',VencePartida:day(20)});
 reserve(p,w,2);
 send({k:'stock',op:'holdLot26',data:{Producto:p.id,Almacén:w,Lote:'L-CONTROL',Vence:day(20),Motivo:'Calidad pendiente'}});
 assert.equal(d().prod.find(x=>x.id===p.id).Stock,5);
 assert.equal(d().prod.find(x=>x.id===p.id).Partidas[0].Cuarentena,true);
 sell(p,w,1,{},false);reserve(p,w,1,{},false);adjust(p,w,-1,{},false);
 const rule={Producto:p.id,Almacén:w,Desde:today(),Hasta:day(20),Mínimo:3,Máximo:12,Plazo:7,Seguridad:2,Motivo:'Temporada'};
 send({k:'stock',op:'reorder26',data:rule});send({k:'stock',op:'reorder26',data:rule},false);
 let sql=openDB(dir),local=scope(sql,1);let r=inventoryReport26(local,load(local),today(),w,true).rows.find(r=>r.id===p.id);assert.equal(r.available,0);assert.equal(r.physical,5);assert.equal(r.reservationShortfall,2);assert.equal(r.proposal,12);assert.equal(r.value,10000);assert.equal(inventoryReport26(local,load(local),today(),w,false).rows.find(r=>r.id===p.id).value,null);sql.close();
 send({k:'stock',op:'releaseLot26',id:d().Cuarentenas26[0].id,data:{Motivo:'Control de calidad confirmado'}});
 sell(p,w,1);verify();
});
test('F3-06 · traslado solicitado y autorizado por segundo usuario en destino',t=>{
 const {send,d,prod,pData,adjust,verify,login}=fixture(t),p=prod(),w=d().principal;
 adjust(p,w,5,{LotePartida:'TS-306',VencePartida:day(30)});
 send({k:'branch',data:{Nombre:send.state().me.places[0].Nombre,Sede:'Destino F306'}});
 send({k:'user',data:{Nombre:'Auditor',Usuario:'auditor306',Rol:'Administrador',Clave:'Temporal.306.Mena',sites:[1,2],deny:[]}});
 send({op:'switch',data:{site:2}});const q=prod({...pData,Stock:1}),dest=d().principal;
 send({op:'switch',data:{site:1}});
 const data={Producto:p.id,Origen:w,SedeDestino:2,Destino:dest,Cantidad:3,Motivo:'Reposición autorizada'};
 const h=send({k:'transfer',op:'requestTransfer26',data}).SolicitudesTraslado26[0];assert.equal(d().prod.find(x=>x.id===p.id).Stock,5);
 send({op:'switch',data:{site:2}});
 const approve={k:'transfer',op:'reviewTransfer26',id:h.id,data:{Decisión:'Aprobada',Motivo:'Recepción autorizada'}};
 send(approve,false);
 const other=login('auditor306','Temporal.306.Mena','Nueva.306.Mena');other({op:'switch',data:{site:2}});
 const done=other(approve);assert.equal(done.prod.find(x=>x.id===q.id).Stock,4);assert.equal(done.SolicitudesTraslado26[0].state,'Aprobada');other(approve,false);
 send({op:'switch',data:{site:1}});assert.equal(d().prod.find(x=>x.id===p.id).Stock,2);verify();
});
test('F3-06 · tarea externa libera reservas vencidas sin sesión y es idempotente',t=>{
 const {d,dir,prod,adjust,reserve,verify}=fixture(t),p=prod(),w=d().principal;
 adjust(p,w,5);const h=reserve(p,w,2).reserve[0];const sql=openDB(dir);sql.prepare('UPDATE reserve SET Vence=? WHERE id=?').run(day(-1),h.id);sql.close();
 for(const n of [1,0]){const r=spawnSync(process.execPath,['scripts/inventory-expire.mjs',dir],{encoding:'utf8'});assert.equal(r.status,0,r.stderr);assert.equal(JSON.parse(r.stdout).released,n);}
 const after=openDB(dir);assert.equal(after.prepare('SELECT Estado FROM reserve WHERE id=?').get(h.id).Estado,'Liberada');after.close();verify();
});
