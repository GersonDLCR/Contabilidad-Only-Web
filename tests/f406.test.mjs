import test from "node:test";
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execute} from "../lib/security.mjs";
import {openDB,verifyAll} from "../lib/sites.mjs";
import {today} from "../lib/catalog.mjs";
import {quoteRows46,collectionRows46,cashSummary46,paymentSummary46,change46} from "../lib/commercial46.mjs";
test("F4-06: importes exactos, cohortes comerciales y caja sin mezclar medios",()=>{
 const d={quote:[{id:"Q1",Estado:"Vigente",Vigencia:"2026-12-30",Total:200},{id:"Q2",Estado:"Vigente",Vigencia:"2026-12-01",Total:100},{id:"Q3",Estado:"Rechazada",Vigencia:"2026-12-31"}],SeguimientoCotizaciones46:[{id:3,quote:"Q1",next:"2026-12-29"},{id:2,quote:"Q1",next:"2027-01-01"}],RevisionesCotizacion32:[{old_quote:"Q3",new_quote:"Q1"}],sale:[{id:"V1",Saldo:100,Vencido:50},{id:"V2",Saldo:30,Cobrado:10},{id:"V3",Saldo:0},{id:"V4",Saldo:20,Estado:"Devuelta"}],pay:[{id:"P1",Medio:"Efectivo",Importe:1000,Turno:"T"},{id:"P2",Medio:"Efectivo",Importe:-250,Turno:"T"},{id:"P3",Medio:"Transferencia",Importe:3000,Turno:"",Estado:"Pendiente"},{id:"P4",Medio:"Efectivo",Importe:200,Turno:"OTRO"}]};
 const board=quoteRows46(d,"2026-12-29");
 assert.equal(board[0].record.id,"Q1");assert(board[0].due&&board[0].expiring);assert.equal(board.find(x=>x.record.id==="Q2").state,"Vencida");assert.equal(board.find(x=>x.record.id==="Q3").state,"Revisada");
 assert.deepEqual(collectionRows46(d).map(x=>[x.record.id,x.state]),[["V1","Vencida"],["V2","Parcial"]]);
 const t={id:"T",Fondo:1000,Esperado:1600,Conteo:1590,Estado:"Cerrado"},summary=cashSummary46(d,t,true);
 assert.deepEqual([summary.income,summary.outflow,summary.other,summary.difference],[1000,250,-150,-10]);assert.equal(summary.rows.length,2);assert(!Object.hasOwn(cashSummary46(d,t,false),"rows"));
 const byMethod=paymentSummary46(d.pay);assert.equal(byMethod.find(x=>x.method==="Transferencia").pending,1);assert.equal(byMethod.find(x=>x.method==="Efectivo").net,950);
 assert.deepEqual(change46("100.00",7599),{valid:true,received:10000,change:2401,missing:0});assert.equal(change46("70",7599).missing,599);assert.equal(change46("10.001",999).valid,false);assert.equal(change46("",99),null);
});
test("F4-06: seguimiento de cotización auditado, segregación, cobro parcial y rechazo",t=>{
 const dir=mkdtempSync(join(tmpdir(),"mena-f406-"));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const password=()=>"Test.F406-"+randomBytes(16).toString("hex"),call=(cmd,token="")=>execute(cmd,token,dir),key=password();
 call({op:"setup",Clave:key});
 function login(Usuario,Clave,nueva){
  const auth=call({op:"login",Usuario,Clave,nueva});assert(auth.body.me,auth.body.error);let s=auth.body;
  const send=(cmd,ok=true)=>{const r=call(cmd?{site:s.me.site,sid:s.me.sid,version:s.db.version,...cmd}:null,auth.cookie);assert.equal(r.status,ok?200:400,r.body.error);if(r.body.me)s=r.body;return s.db;};
  send.state=()=>s;return send;
 }
 const admin=login("admin",key),d=()=>admin.state().db;
 const product=admin({k:"prod",data:{Nombre:"Montura ficticia F406",SKU:"F406-M",Categoría:"Montura",Precio:100,Costo:30,Stock:0,Mínimo:1,Imagen:"Sin foto",Unidad:"Unidad",Activo:"Sí"}}).prod[0],w=d().principal;
 admin({k:"adjust",data:{Fecha:today(),Producto:product.id,Tipo:"Entrada",Cantidad:3,Motivo:"Prueba física",Almacén:w}});
 const create=(Rol)=>{const Usuario="f406-"+randomBytes(5).toString("hex"),temp=password(),next=password();admin(null);admin({k:"user",data:{Nombre:"Persona ficticia "+Rol,Usuario,Rol,Clave:temp,sites:[1]}});return login(Usuario,temp,next);};
 const seller=create("Vendedor"),cashier=create("Cajero");seller(null);
 const data={Fecha:today(),Paciente:d().pac[0].id,Vendedor:d().staff[0].id,Vigencia:today(),Detalle:[{product:product.id,q:1}],Descuento:0};
 const quote=seller({k:"quote",data}).quote[0],follow=(extra,ok=true,send=seller)=>send({op:"quoteFollowup46",data:{quote:quote.id,kind:"Contactado",reason:"Seguimiento ficticio de prueba",revision:null,next:today(),...extra}},ok);
 follow({kind:"Otro"},false);follow({next:"2000-01-01"},false);
 const record=follow({}).SeguimientoCotizaciones46.find(x=>x.quote===quote.id);
 assert(record);follow({},false);follow({revision:record.id,kind:"En negociación"});assert.equal(quoteRows46(seller.state().db,today()).find(x=>x.record.id===quote.id).event.kind,"En negociación");
 assert(!cashier.state().db.SeguimientoCotizaciones46);follow({revision:record.id},false,cashier);
 const sale=seller({k:"pos",source:quote.id,data:{...data,Documento:"Ticket",Almacén:w}}).sale[0];assert.equal(sale.Saldo,sale.Total);assert.equal(sale.CotizaciónOrigen,quote.id);follow({revision:record.id},false);
 seller({k:"sale",op:"pay",id:sale.id,data:{Transferencia:1}},false);
 cashier(null);const paid=cashier({k:"sale",op:"pay",id:sale.id,data:{Transferencia:25}}).sale.find(s=>s.id===sale.id);
 assert.equal(paid.Saldo,7500);assert.equal(collectionRows46(cashier.state().db).find(x=>x.record.id===sale.id).state,"Parcial");
 admin(null);const old=admin.state().db.cash.find(c=>c.Estado==="Abierto");
 if(old)admin({k:"cash",op:"toggle",id:old.id,data:{Conteo:old.Esperado/100}});
 const book=admin.state().db.journal.reduce((n,j)=>n+(j.Debe==="101"?j.Total:0)-(j.Haber==="101"?j.Total:0),0);
 cashier(null);const turn=cashier({k:"cash",op:"open16",data:{Fondo:book/100}}).cash[0];
 cashier({k:"sale",op:"pay",id:sale.id,data:{Efectivo:25}});
 const opened=cashier.state().db.cash.find(x=>x.id===turn.id),summary=cashSummary46(cashier.state().db,opened,true);
 assert.equal(summary.income,2500);assert.equal(summary.outflow,0);assert.equal(summary.other,0);assert.equal(summary.expected,book+2500);
 const den=[20000,10000,5000,2000,1000,500,200,100,50,20,10];let remaining=opened.Esperado;const counts=den.map(n=>{const q=Math.floor(remaining/n);remaining-=q*n;return q;});
 // Exact denominations when the balance permits it; record the actual difference otherwise.
 cashier({k:"cash",op:"count16",id:turn.id,data:{Conteo:counts,Motivo:remaining?"Redondeo ficticio de prueba":""}});
 const closed=cashSummary46(cashier.state().db,cashier.state().db.cash.find(x=>x.id===turn.id),true);
 assert.equal(closed.difference,-remaining||0);assert.equal(closed.rows.length,1);
 seller(null);const lost=seller({k:"quote",data}).quote[0];
 seller({k:"quote",op:"state",id:lost.id,data:{Estado:"Rechazada",Motivo46:"Inválido"}},false);
 assert.equal(seller(null).quote.find(q=>q.id===lost.id).Estado,"Vigente");
 seller({k:"quote",op:"state",id:lost.id,data:{Estado:"Rechazada",Motivo46:"Precio"}});
 assert.equal(seller.state().db.SeguimientoCotizaciones46.find(x=>x.quote===lost.id).reason,"Precio");
 admin(null);admin({k:"branch",data:{Nombre:admin.state().me.places[0].Nombre,Sede:"Ficticia F406"}});
 const branch=admin.state().me.places.find(p=>p.Sede==="Ficticia F406");const second=admin({op:"switch",data:{site:branch.id}});assert.deepEqual(second.SeguimientoCotizaciones46,[]);
 admin({op:"quoteFollowup46",data:{quote:lost.id,kind:"Contactado",reason:"Intento en otra sede",revision:null}},false);
 const db=openDB(dir);try{verifyAll(db);assert.equal(db.prepare("PRAGMA user_version").get().user_version,45);assert.equal(db.prepare("SELECT count(*) n FROM quote_followup46").get().n,3);assert.throws(()=>db.exec("DELETE FROM quote_followup46"),/protegido/);}finally{db.close();}
});
