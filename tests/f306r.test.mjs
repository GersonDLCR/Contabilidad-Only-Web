import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {forecast27,refreshReplenishment27} from '../lib/inventory27.mjs';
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
   return ok?(cmd?.op==="forecast27"?result.body.forecast:state.db):result.body;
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


test('F3-06-R · partida reservada no se vende a otro cliente; división, reasignación y venta parcial',t=>{
 const {send,d,prod,adjust,reserve,sell,verify}=fixture(t),p=prod(),w=d().principal;
 adjust(p,w,5,{LotePartida:'A',VencePartida:day(10)});adjust(p,w,5,{LotePartida:'B',VencePartida:day(20)});
 const hold=reserve(p,w,4,{LoteReserva:'A'}).reserve[0];assert.equal(hold.Partidas27[0].code,'A');
 // FEFO does not take reserved quantities; sells 1 A + 2 B.
 const sold=sell(p,w,3);const m=sold.move[0];assert.deepEqual(m.Partidas.map(l=>[l.code,l.q]),[['A',1],['B',2]]);
 const split=send({k:'reserve',op:'splitReserve27',id:hold.id,data:{Cantidad:2,Motivo:'Entrega parcial'}}).reserve[0];
 assert.equal(split.Cantidad,2);assert.equal(d().reserve.find(r=>r.id===hold.id).Cantidad,2);
 sell(p,w,2,{Reserva:split.id});assert.equal(d().reserve.find(r=>r.id===split.id).Estado,'Vendida');
 send({k:'reserve',op:'reassignReserve27',id:hold.id,data:{LoteReserva:'B',Motivo:'Cambio de partida'}});
 assert.equal(d().reserve.find(r=>r.id===hold.id).Partidas27[0].code,'B');verify();
});
test('F3-06-R · series unitarias, duplicado y salida explícita',t=>{
 const {send,d,prod,adjust,sell,verify}=fixture(t),p=prod(),w=d().principal;
 send({k:'stock',op:'serialPolicy27',data:{Producto:p.id,Motivo:'Equipo individual'}});
 adjust(p,w,2,{Series27:'M001;M002'});
 adjust(p,w,1,{Series27:'M001'},false);
 sell(p,w,1,{},false);
 const result=sell(p,w,1,{Series27:'M002'});assert.equal(result.move[0].Partidas[0].code,'SER:M002');
 assert.equal(d().prod.find(x=>x.id===p.id).Partidas[0].Lote,'SER:M001');verify();
});
test('F3-06-R · doble conteo privado por lote, aprobación independiente',t=>{
 const {send,d,prod,adjust,verify,login}=fixture(t),p=prod(),w=d().principal;
 adjust(p,w,4,{LotePartida:'L1',VencePartida:day(20)});
 for(const Usuario of ['contador1','contador2'])send({k:'user',data:{Nombre:Usuario,Usuario,Rol:'Contador físico',Clave:'Temporal.306.Mena',sites:[1],deny:[]}});
 const h=send({k:'stock',op:'openBlind27',data:{Producto:p.id,Almacén:w,Primero:'contador1',Segundo:'contador2',Motivo:'Conteo doble'}}).Controles27[0];
 for(const user of ['contador1','contador2']){
  const c=login(user,'Temporal.306.Mena','Nueva.306.Mena'),db=c(null);
  assert.equal(db.prod.find(x=>x.id===p.id).Stock,undefined);assert.equal(db.Controles27[0].expected,undefined);assert.equal(db.Controles27[0].first_count,undefined);assert.equal(db.move.length,0);
  c({k:'stock',op:'captureBlind27',id:h.id,data:{Partidas:'L1|'+day(20)+'|3'}});c({k:'stock',op:'captureBlind27',id:h.id,data:{Partidas:'L1|'+day(20)+'|3'}},false);
 }
 send(null);send({k:'stock',op:'reviewBlind27',id:h.id,data:{Decisión:'Aprobada',Motivo:'Recuentos iguales'}});
 assert.equal(d().prod.find(x=>x.id===p.id).Stock,3);verify();
});
test('F3-06-R · tránsito, recepción parcial y devolución del saldo',t=>{
 const {send,d,prod,pData,adjust,verify,login}=fixture(t),p=prod(),w=d().principal;
 adjust(p,w,6,{LotePartida:'TR',VencePartida:day(20)});
 send({k:'branch',data:{Nombre:send.state().me.places[0].Nombre,Sede:'Nueva sede 27'}});
 send({k:'user',data:{Nombre:'Auditor',Usuario:'auditor27',Rol:'Administrador',Clave:'Temporal.306.Mena',sites:[1,2],deny:[]}});
 send({op:'switch',data:{site:2}});const dest=d().principal,q=prod({...pData,Stock:0});
 send({op:'switch',data:{site:1}});const r=send({k:'transfer',op:'requestTransit27',data:{Producto:p.id,Origen:w,SedeDestino:2,Destino:dest,Cantidad:5,Motivo:'Redistribución'}}).Transitos27[0];
 send({k:'transfer',op:'dispatchTransit27',id:r.id,data:{Documento:'GUIA-1',Motivo:'Sin autorización'}},false);
 const other=login('auditor27','Temporal.306.Mena','Nueva.306.Mena');other({op:'switch',data:{site:2}});
 other({k:'transfer',op:'authorizeTransit27',id:r.id,data:{Decisión:'Autorizar',Motivo:'Revisado destino'}});
 send(null);send({k:'transfer',op:'dispatchTransit27',id:r.id,data:{Documento:'GUIA-1',Motivo:'Despacho físico'}});
 assert.equal(d().prod.find(x=>x.id===p.id).Stock,1);
 other(null);let x=other({k:'transfer',op:'receiveTransit27',id:r.id,data:{Cantidad:3,Motivo:'Recepción parcial'}});assert.equal(x.prod.find(p=>p.id===q.id).Stock,3);assert.equal(x.Transitos27[0].pending,2);
 other({k:'transfer',op:'receiveTransit27',id:r.id,data:{Cantidad:3,Motivo:'Exceso recepción'}},false);
 send(null);send({k:'transfer',op:'returnTransit27',id:r.id,data:{Cantidad:2,Motivo:'Retorno no recibido'}});
 assert.equal(d().prod.find(x=>x.id===p.id).Stock,3);verify();
});
test('F3-06-R · capas PEPS, compra a costo distinto y propuestas no duplicadas',t=>{
 const {send,d,prod,adjust,purchase,sell,dir,verify}=fixture(t),p=prod(),w=d().principal;
 adjust(p,w,5);purchase(p,w,5,{Total:236});sell(p,w,5);
 const db=openDB(dir),local=scope(db,1);let f=forecast27(local,load(local),w,today()).find(x=>x.id===p.id);
 assert.equal(f.fifo,20000);assert.equal(f.average,15000);assert.equal(f.localAverage,15000);
 assert.equal(send({op:"forecast27",data:{Almacén:w}}).find(x=>x.id===p.id).fifo,20000);
 db.close();
 send({k:'stock',op:'reorder26',data:{Producto:p.id,Almacén:w,Mínimo:7,Máximo:10,Plazo:1,Seguridad:1,Desde:today(),Hasta:day(10),Motivo:'Stock temporada'}});
 const sql=openDB(dir),s=scope(sql,1);sql.exec('BEGIN IMMEDIATE');assert.equal(refreshReplenishment27(s,load(s)),1);assert.equal(refreshReplenishment27(s,load(s)),0);sql.exec('COMMIT');sql.close();send(null);
 const r=d().Propuestas27[0];send({k:'stock',op:'replenish27',id:r.id,data:{Motivo:'Reposición revisada'}});assert.equal(d().Propuestas27[0].state,'Solicitada');verify();
});
test('F3-06-R · duplicado de serie en otra sede se rechaza sin afectar ambos inventarios',t=>{
 const {send,d,prod,pData,adjust,verify}=fixture(t),p=prod(),w=d().principal;
 send({k:'stock',op:'serialPolicy27',data:{Producto:p.id,Motivo:'Equipo individual'}});
 adjust(p,w,1,{Series27:'INTRA001'});
 send({k:'branch',data:{Nombre:send.state().me.places[0].Nombre,Sede:'Destino serie'}});
 send({op:'switch',data:{site:2}});const q=prod({...pData,Stock:0}),dest=d().principal;
 send({k:'stock',op:'serialPolicy27',data:{Producto:q.id,Motivo:'Equipo individual'}});
 adjust(q,dest,1,{Series27:'INTRA001'},false);assert.equal(d().prod.find(x=>x.id===q.id).Stock,0);verify();
});
