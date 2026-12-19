import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execute} from "../lib/security.mjs";
import {openDB,verifyAll} from "../lib/sites.mjs";
import {today} from "../lib/catalog.mjs";
import {effectivePrice,displayTier} from "../lib/catalog-pricing.mjs";
const day=today(),future=new Date(Date.parse(day)+86400000*30).toISOString().slice(0,10),pw="Prueba-Mena-305!";
const base={Nombre:"Montura prueba 305",SKU:"F305-P",Código:"F305-C",Categoría:"Montura",Precio:100,Costo:20,Stock:0,Imagen:"Sin foto",Unidad:"Unidad",UnidadesCaja:6,UnidadesPar:2,Calibre:"52",Puente:"18",Varilla:"140"};
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),"mena-f305-"));t.after(()=>rmSync(dir,{recursive:true,force:true}));execute({op:"setup",Clave:pw},"",dir);
 function login(Usuario="admin",Clave=pw,nueva){const a=execute({op:"login",Usuario,Clave,nueva},"",dir);assert(a.cookie,a.body.error);let state=a.body;const send=(cmd,status=200)=>{const r=execute(cmd?{site:state.me.site,sid:state.me.sid,version:state.db.version,...cmd}:null,a.cookie,dir);assert.equal(r.status,status,r.body.error);if(r.body.me)state=r.body;return r.body.db;};send.db=()=>state.db;return send;}
 const send=login(),p=send({k:"prod",data:base}).prod[0];return {dir,send,p,login};
}
const quote=(send,p,data={},status=200)=>send({k:"quote",data:{Fecha:day,Vigencia:future,Paciente:send.db().pac[0].id,Detalle:[{product:p.id,q:1}],...data}},status);
test("F3-05: contratos por fecha y prioridad, precios programados, promoción y evidencia congelada",t=>{
 const {send,p,dir}=fixture(t),person=send.db().pac[0].id;
 send({k:"prod",op:"contract25",data:{Cliente:person,Lista:"Mayorista",Prioridad:10,Desde:day,Hasta:future,Motivo:"Prueba convenio 1"}});
 send({k:"prod",op:"contract25",data:{Cliente:person,Lista:"Convenio",Prioridad:20,Desde:day,Hasta:future,Motivo:"Prueba convenio 2"}});
 send({k:"prod",op:"contract25",data:{Cliente:person,Lista:"Público",Prioridad:20,Desde:day,Hasta:future,Motivo:"Duplicado"}},400);
 const rule={Producto:p.id,Tipo:"Lista",Lista:"Convenio",Precio:85,Desde:day,Hasta:future,Motivo:"Precio pactado"};
 send({k:"prod",op:"price25",data:rule});
 send({k:"prod",op:"price25",data:{...rule,Precio:82}},400);
 send({k:"prod",op:"price25",data:{...rule,Tipo:"Promoción",Lista:"Todas",Precio:75}});
 const state=send.db();assert.equal(displayTier(state,person,day),"Convenio");assert.equal(effectivePrice(state.prod.find(x=>x.id===p.id),"Convenio",day),7500);
 const q=quote(send,p,{ListaPrecio:"Automática"}).quote[0];assert.equal(q.Total,7500);assert.equal(q.Catalogo25.lines[0].promotion,2);assert.equal(q.Catalogo25.contract.priority,20);
 send({k:"prod",op:"revokePrice25",id:2,data:{Motivo:"Fin de la promoción"}});
 assert.equal(quote(send,p,{ListaPrecio:"Automática"}).quote[0].Total,8500);
 assert.equal(send.db().quote.find(x=>x.id===q.id).Catalogo25.lines[0].price,7500);
 const sql=openDB(dir);verifyAll(sql);sql.close();
});
test("F3-05: equivalencias en venta, cotización, reserva y transferencia; cambios históricos bloqueados",t=>{
 const {send,p,dir}=fixture(t),d=send.db(),w=d.principal;
 send({k:"adjust",data:{Fecha:day,Producto:p.id,Tipo:"Entrada",Cantidad:30,Motivo:"Stock para prueba",Almacén:w}});
 const q=quote(send,p,{Detalle:[{product:p.id,q:2,unit:"Caja"}]}).quote[0];assert.equal(q.Detalle[0].q,12);assert.equal(q.Catalogo25.units[0].factor,6);
 const sale=send({k:"pos",source:q.id,data:{Fecha:day,Paciente:q.Paciente,Documento:"Ticket",Detalle:q.Detalle.map(l=>({product:l.product,q:l.q})),Almacén:w}}).sale[0];assert.equal(sale.Total,q.Total);assert.equal(sale.Catalogo25.original.units[0].factor,6);
 const r=send({k:"reserve",data:{Paciente:d.pac[0].id,Producto:p.id,Cantidad:2,UnidadOperacion:"Par",Vence:future,Almacén:w}}).reserve[0];assert.equal(r.Cantidad,4);assert.equal(r.Catalogo25.units[0].quantity,2);
 send({k:"warehouse",data:{Nombre:"Almacén adicional",Dirección:"Demo"}});
 const dest=send.db().warehouse[0].id;
 const tr=send({k:"transfer",data:{Fecha:day,Producto:p.id,Origen:w,Destino:dest,Cantidad:1,UnidadOperacion:"Caja"}}).transfer[0];assert.equal(tr.Cantidad,6);
 send({k:"prod",id:p.id,data:{...base,Unidad:"Par",UnidadesPar:0,UnidadesCaja:0}},400);
 const sql=openDB(dir);verifyAll(sql);sql.close();
});
test("F3-05: validación física, consolidación supervisada sin mover historial, control de permiso",t=>{
 const {send,p,login,dir}=fixture(t);
 send({k:"prod",data:{...base,SKU:"BAD",Código:"BAD",Calibre:"999"}},400);
 const other=send({k:"prod",data:{...base,SKU:"F305-P2",Código:"F305-C2"}}).prod[0];assert(send.db().prod.find(x=>x.id===p.id).Similares25.includes(other.id));
 send({k:"prod",op:"alias25",id:other.id,data:{Destino:p.id,Motivo:"Coincidencia revisada",Confirmar:false}},400);
 send({k:"prod",op:"alias25",id:other.id,data:{Destino:p.id,Motivo:"Coincidencia revisada",Confirmar:true}});
 assert.equal(send.db().prod.find(x=>x.id===other.id).Activo,"No");
 assert.equal(send.db().prod.find(x=>x.id===other.id).Consolidado25,p.id);
 send({k:"prod",id:other.id,data:{...base,SKU:other.SKU,Código:other.Código}},400);
 send({k:"user",data:{Nombre:"Vendedor prueba",Usuario:"ventas305",Rol:"Ventas",Clave:"Temporal-305-1234",sites:[1],deny:[]}});
 const sales=login("ventas305","Temporal-305-1234","Definitiva-305-1234");
 sales({k:"prod",op:"price25",data:{Producto:p.id,Tipo:"Lista",Lista:"Público",Precio:1,Desde:day,Hasta:future,Motivo:"Sin permiso"}},400);
 const sql=openDB(dir);verifyAll(sql);sql.close();
});
test("F3-05: catálogos aislados por sede y periodos consecutivos, nuevo establecimiento",t=>{
 const {send,p,dir}=fixture(t);
 const next=new Date(Date.parse(future)+86400000).toISOString().slice(0,10),end=new Date(Date.parse(next)+86400000*7).toISOString().slice(0,10);
 const rule={Producto:p.id,Tipo:"Lista",Lista:"Público",Precio:80,Desde:day,Hasta:future,Motivo:"Tramo diciembre"};
 send({k:"prod",op:"price25",data:rule});send({k:"prod",op:"price25",data:{...rule,Desde:next,Hasta:end,Precio:90}});
 const row=send.db().prod.find(x=>x.id===p.id);assert.equal(effectivePrice(row,"Público",future),8000);assert.equal(effectivePrice(row,"Público",next),9000);
 send({k:"branch",data:{Nombre:"Óptica Mena",Sede:"Nueva filial F305"}});
 send({op:"switch",data:{site:2}});
 assert(!send.db().prod.some(x=>x.Reglas25?.length));const sql=openDB(dir);verifyAll(sql);sql.close();
});
