import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execute} from '../lib/security.mjs';
import {openDB,scope,verifyAll} from '../lib/sites.mjs';
import {today} from '../lib/catalog.mjs';
import {derive,rotation} from '../lib/views.mjs';
const day=n=>new Date(Date.parse(today())+n*86400000).toISOString().slice(0,10);
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'mena-f209-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const Clave='Mena-F209-Pruebas';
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
test('F2-09 · conteo pendiente, aprobación contabilizada y bloqueo de conteo desactualizado',t=>{
 const {send,d,prod,adjust,verify}=fixture(t),p=prod(),w=d().principal;
 adjust(p,w,5);
 const count=n=>send({k:'stock',op:'count',data:{Producto:p.id,Almacén:w,Contado:n,Motivo:'Conteo de prueba'}});
 let r=count(7);const c=r.Conteos[0];assert.equal(r.prod.find(x=>x.id===p.id).Stock,5);
 r=send({k:'stock',op:'approveCount',id:String(c.id),data:{Motivo:'Ajuste autorizado'}});
 assert.equal(r.Conteos[0].decision,'Aprobado');assert.equal(r.prod.find(x=>x.id===p.id).Stock,7);assert.equal(r.journal[0].Total,4000);assert.equal(r.journal[0].Debe,'201');
 send({k:'stock',op:'approveCount',id:String(c.id),data:{Motivo:'Duplicación'}},false);
 const stale=count(3).Conteos[0];adjust(p,w,1);
 send({k:'stock',op:'approveCount',id:String(stale.id),data:{Motivo:'Conteo desactualizado'}},false);
 r=send({k:'stock',op:'rejectCount',id:String(stale.id),data:{Motivo:'Existencias cambiaron'}});
 assert.equal(r.Conteos[0].decision,'Rechazado');assert.equal(r.prod.find(x=>x.id===p.id).Stock,8);verify();
});
test('F2-09 · lotes reales, FEFO, vencidos excluidos, devolución conserva partida y costo conciliado',t=>{
 const {send,d,prod,adjust,purchase,sell,verify}=fixture(t),p=prod(),w=d().principal;
 purchase(p,w,3,{LotePartida:'L-VENC',VencePartida:day(-1)});
 purchase(p,w,5,{LotePartida:'L-2',VencePartida:day(10)});
 purchase(p,w,4,{LotePartida:'L-1',VencePartida:day(5)});
 purchase(p,w,1,{LotePartida:'L-1',VencePartida:day(6)},false);
 sell(p,w,10,{},false);
 let r=sell(p,w,6),sale=r.sale[0];assert.equal(r.move[0].SaldoLocal,6);
 assert.deepEqual(r.move[0].Partidas.map(l=>[l.code,l.q]),[['L-1',4],['L-2',2]]);
 purchase(p,w,2,{Total:200,LotePartida:'L-3',VencePartida:day(20)});
 r=send({k:'sale',id:sale.id,op:'refund',data:{Medio:'Transferencia'}});
 assert.equal(r.prod.find(x=>x.id===p.id).Partidas.find(l=>l.Lote==='L-1').Cantidad,4);
 assert.equal(derive(r).review.find(x=>x.id==='Inventario · 201').Diferencia,0);
 adjust(p,w,-3,{LotePartida:'L-VENC'});assert(!d().prod.find(x=>x.id===p.id).Partidas.some(l=>l.Lote==='L-VENC'));verify();
});
test('F2-09 · reservas en depósito, venta vinculada y liberación automática',t=>{
 const {send,d,dir,prod,adjust,reserve,sell,verify}=fixture(t),p=prod(),w=d().principal,dep=d().warehouse.find(x=>x.id!==w).id;
 adjust(p,dep,5,{LotePartida:'DEP',VencePartida:day(5)});adjust(p,w,2);
 const hold=reserve(p,dep,4).reserve[0];assert.equal(hold.Almacén,dep);
 assert.equal(d().prod.find(x=>x.id===p.id).ExistenciasLocales.find(l=>l.Almacén===dep).Disponible,1);
 sell(p,dep,2,{},false);sell(p,w,4,{Reserva:hold.id},false);
 sell(p,dep,4,{Reserva:hold.id});assert.equal(d().reserve.find(r=>r.id===hold.id).Estado,'Vendida');
 const h=reserve(p,w,2).reserve[0];
 const sql=openDB(dir);sql.prepare('UPDATE reserve SET Vence=? WHERE id=?').run(day(-1),h.id);sql.close();
 const r=send(null);assert.equal(r.reserve.find(r=>r.id===h.id).Estado,'Liberada');assert.equal(r.reserve.find(r=>r.id===h.id).Liberación,today());
 assert.equal(r.prod.find(x=>x.id===p.id).Reserva,0);verify();
});
test('F2-09 · stock máximo, revalorización de almacenes y rotación',t=>{
 const {send,d,prod,adjust,purchase,sell,verify}=fixture(t),p=prod({Máximo:4}),w=d().principal,dep=d().warehouse.find(x=>x.id!==w).id;
 adjust(p,dep,2);purchase(p,w,6,{Total:300});const r=d().prod.find(x=>x.id===p.id);
 assert(r.Valorizaciones.some(v=>v.Almacén===dep&&v.Tipo==='Revalorización promedio sede'));
 assert(derive(d()).alerts.find(x=>x.id===p.id).Estado.includes('Exceso'));
 sell(p,w,2);
 const v=derive(d(),today(),today()).stock.find(x=>x.id===p.id);assert.equal(v.SalidasNetas,2);assert.equal(v.PromedioUnidades,'6.00');assert.equal(v.Rotación,'0.33');
 assert.equal(rotation({id:'x',Stock:6},[{Producto:'x',Fecha:today(),Cambio:-4,Concepto:'Venta · x'}],today(),today(),today()).Rotación,'0.67');
 send({k:'prod',id:p.id,data:{...p,Precio:100,Mínimo:8,Máximo:4}},false);verify();
});
test('F2-09 · traslado intersede atómico, lotes y cuenta puente',t=>{
 const {send,d,prod,pData,adjust,dir,verify}=fixture(t),p=prod(),w=d().principal;
 adjust(p,w,5,{LotePartida:'TS-LOTE',VencePartida:day(30)});
 const name=send.state().me.places[0].Nombre;
 send({k:'branch',data:{Nombre:name,Sede:'Destino F209'}});
 send({op:'switch',data:{site:2}});
 const target=prod({...pData,Costo:30,Stock:1}),dest=d().principal;
 send({op:'switch',data:{site:1}});
 const data={Producto:p.id,Origen:w,SedeDestino:2,Destino:dest,Cantidad:3,Motivo:'Reposición misma empresa'};
 const r=send({k:'transfer',op:'interbranch',data});
 assert.equal(r.TrasladosSedes[0].quantity,3);assert.equal(r.prod.find(x=>x.id===p.id).Stock,2);
 send({k:'transfer',op:'interbranch',data:{...data,Cantidad:3}},false);assert.equal(d().prod.find(x=>x.id===p.id).Stock,2);
 const sql=openDB(dir);assert.equal(scope(sql,2).prepare('SELECT Stock FROM prod WHERE id=?').get(target.id).Stock,4);
 assert.equal(scope(sql,2).prepare('SELECT quantity FROM lot14 WHERE code=?','TS-LOTE').get('TS-LOTE').quantity,3);
 sql.close();verify();
 send({op:'switch',data:{site:2}});assert.equal(derive(d()).review.find(x=>x.id==='Inventario · 201').Diferencia,0);
});
test('F2-09 · rol de contabilidad cuenta pero no aprueba, ventas no recibe costos',t=>{
 const {send,d,login,prod,adjust}=fixture(t),p=prod(),w=d().principal;adjust(p,w,2);
 for(const [Usuario,Rol] of [['conta209','Contabilidad'],['ventas209','Ventas']])send({k:'user',data:{Nombre:Usuario,Usuario,Rol,Clave:'Temporal.209.Mena',sites:[1],deny:[]}});
 const accounting=login('conta209','Temporal.209.Mena','Nueva.209.Mena');
 const r=accounting({k:'stock',op:'count',data:{Producto:p.id,Almacén:w,Contado:1,Motivo:'Revisión contable'}});
 accounting({k:'stock',op:'approveCount',id:String(r.Conteos[0].id),data:{Motivo:'No autorizado'}},false);
 const sales=login('ventas209','Temporal.209.Mena','Nueva.209.Mena');
 assert.equal(sales.state().db.prod.find(x=>x.id===p.id).Valorizaciones,undefined);
 sales({k:'stock',op:'count',data:{Producto:p.id,Almacén:w,Contado:1,Motivo:'No autorizado'}},false);
});
test('F2-09 · transferencia local conserva partida y no afecta contabilidad',t=>{
 const {send,d,prod,adjust,verify}=fixture(t),p=prod(),w=d().principal,dep=d().warehouse.find(x=>x.id!==w).id;
 adjust(p,w,5,{LotePartida:'TR-LOCAL',VencePartida:day(9)});
 const count=d().journal.length;
 const r=send({k:'transfer',data:{Fecha:today(),Producto:p.id,Origen:w,Destino:dep,Cantidad:2}});
 assert.equal(r.journal.length,count);
 assert.equal(r.prod.find(x=>x.id===p.id).Partidas.find(l=>l.Almacén===dep).Lote,'TR-LOCAL');
 assert.equal(r.move[0].ValorLocal,4000);assert.equal(r.move[1].ValorLocal,6000);verify();
});
test('F2-09 · traslado revertido en ambas sedes si el lote de destino es incompatible',t=>{
 const {send,d,prod,adjust,verify}=fixture(t),p=prod(),w=d().principal;
 adjust(p,w,4,{LotePartida:'LOTE-CONFLICTO',VencePartida:day(9)});
 send({k:'branch',data:{Nombre:send.state().me.places[0].Nombre,Sede:'Destino conflictivo'}});
 send({op:'switch',data:{site:2}});const target=prod(),dest=d().principal;
 adjust(target,dest,1,{LotePartida:'LOTE-CONFLICTO',VencePartida:day(10)});
 send({op:'switch',data:{site:1}});
 const journal=d().journal.length,move=d().move.length;
 send({k:'transfer',op:'interbranch',data:{Producto:p.id,Origen:w,SedeDestino:2,Destino:dest,Cantidad:2,Motivo:'Prueba rollback destino'}},false);
 assert.equal(send(null).prod.find(x=>x.id===p.id).Stock,4);
 assert.equal(d().journal.length,journal);assert.equal(d().move.length,move);assert.equal(d().TrasladosSedes.length,0);
 send({op:'switch',data:{site:2}});assert.equal(d().prod.find(x=>x.id===target.id).Stock,1);verify();
});
test('F2-09 · stock inicial nuevo identifica solo el lote explícitamente registrado',t=>{
 const {prod,verify}=fixture(t);
 const p=prod({Stock:2,Lote:'APERTURA-NUEVA',Vencimiento:day(20)});
 assert.equal(p.Partidas[0].Lote,'APERTURA-NUEVA');assert.equal(p.Partidas[0].Cantidad,2);
 assert.equal(p.Partidas[0].Vencimiento,day(20));verify();
});
