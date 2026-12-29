import test from "node:test";
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execute} from "../lib/security.mjs";
import {openDB,verifyAll} from "../lib/sites.mjs";
import {today} from "../lib/catalog.mjs";
import {purchaseQueue47,supplierMetrics47,stockFlags47,incoming47,transitQueue47} from "../lib/logistics47.mjs";
import {rotation} from "../lib/views.mjs";
const day=n=>new Date(Date.parse(today())+n*86400000).toISOString().slice(0,10);
test("F4-07: cohortes, fechas originales, unidades devueltas, stock y tránsito sin doble conteo",()=>{
 const d={vendor:[{id:"a",Nombre:"Proveedor ficticio"}],OrdenesCompra:[
 {id:1,request:1,vendor:"a",day:"2026-12-01",status:"Recibida",detail:[{product:"p",quantity:5,received:5,pending:0,price:200}],receipts:["c"]},
 {id:2,request:2,vendor:"a",day:"2026-12-01",status:"Parcial",detail:[{product:"p",quantity:7,received:2,pending:5,price:200}],receipts:[]},
 {id:3,request:3,vendor:"a",day:"2026-12-01",status:"Cerrada parcial",detail:[{product:"p",quantity:4,received:1,pending:3,price:200}],receipts:[]}],
 EntregasCompra47:[{id:1,order_id:1,promise:"2026-12-05",day:"2026-12-01"},{id:2,order_id:1,promise:"2026-12-10"},{id:3,order_id:2,promise:"2026-12-05"}],SolicitudesCompra:[{id:4,status:"Aprobada",offers:[]}],
 purchase:[{id:"c",Proveedor:"a",Fecha:"2026-12-09",Recepción:{lines:[{quantity:5,returned:1}]}}]};
 const q=purchaseQueue47(d,"2026-12-11");
 assert.equal(q.rows[1].delivery,"Atrasada");assert.equal(q.rows[1].pendingValue,1000);assert.equal(q.rows[2].pending,0);assert.equal(q.requestRows[0].status,"Por cotizar");
 const m=supplierMetrics47(d,"2026-12-11")[0];assert.deepEqual([m.evaluated,m.onTime,m.rate,m.units,m.returned,m.late],[1,0,0,5,1,1]);assert.equal(incoming47(d).get("p"),5);assert.equal(incoming47({}),null);
 assert.deepEqual(stockFlags47({physical:5,available:1,maximum:4,proposal:3,metrics:{SalidasNetas:0}}),["Reponer","Sobre máximo","Sin salida neta (30d)"]);
 assert(!stockFlags47({active:false,physical:3,available:3,maximum:5,proposal:10,metrics:{}}).includes("Reponer"));
 const tt=transitQueue47({Transitos27:[{id:"t",origin:1,destination:2,status:"Solicitado",pending:5},{id:"x",origin:2,destination:1,status:"Parcial",pending:3},{id:"y",origin:1,destination:2,status:"Recibido",pending:0}]},1);
 assert.deepEqual(tt.map(x=>[x.direction,x.inTransit]),[["Salida",0],["Entrada",3]]);
 const rot=rotation({id:"p",Stock:9},[{Producto:"p",Fecha:"2026-12-10",Cambio:-3,Concepto:"Venta · V1"},{Producto:"p",Fecha:"2026-12-11",Cambio:2,Concepto:"NCC17-1"}],"2026-12-01","2026-12-11","2026-12-11");assert.equal(rot.SalidasNetas,1);
});
test("F4-07: compromiso auditable por sede, comprador, recepciones parciales y supervisor sin escritura",t=>{
 const dir=mkdtempSync(join(tmpdir(),"mena-f407-"));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const pass=()=>"F407-Test-"+randomBytes(12).toString("hex"),key=pass(),call=(cmd,token="")=>execute(cmd,token,dir);
 call({op:"setup",Clave:key});
 function login(Usuario,Clave,nueva){
  const auth=call({op:"login",Usuario,Clave,nueva});assert(auth.cookie,auth.body.error);let s=auth.body;
  const send=(cmd,ok=true)=>{const r=call(cmd?{site:s.me.site,sid:s.me.sid,version:s.db.version,...cmd}:null,auth.cookie);assert.equal(r.status,ok?200:400,r.body.error);if(r.body.me)s=r.body;return s.db;};send.state=()=>s;return send;
 }
 const a=login("admin",key),d=()=>a.state().db;
 const p=a({k:"prod",data:{Nombre:"Montura ficticia F407",SKU:"F407-P",Categoría:"Montura",Precio:100,Costo:20,Stock:0,Mínimo:1,Imagen:"Sin foto",Unidad:"Unidad",Activo:"Sí"}}).prod[0],w=d().principal,vendor=d().vendor[0].id;
 const user=Rol=>{const Usuario="f407-"+randomBytes(4).toString("hex"),temp=pass();a(null);a({k:"user",data:{Nombre:"Persona ficticia "+Rol,Usuario,Rol,Clave:temp,sites:[1]}});return login(Usuario,temp,pass());};
 const buyer=user("Encargado de compras"),warehouse=user("Encargado de almacén"),blind=user("Contador físico");
 buyer(null);const line={Producto:p.id,Cantidad:4,Precio:10,Almacén:w};
 const req=buyer({k:"purchase",op:"request15",data:{Motivo:"Reponer monturas",Lineas:[line]}}).SolicitudesCompra[0];
 buyer({k:"purchase",op:"approveRequest15",id:req.id,data:{Motivo:"No autorizado"}},false);
 a(null);a({k:"purchase",op:"approveRequest15",id:req.id,data:{Motivo:"Demanda confirmada"}});
 buyer(null);const offer=buyer({k:"purchase",op:"offer15",id:req.id,data:{Proveedor:vendor,Vence:day(5),Plazo:30,Referencia:"F407-COT",Lineas:[line]}}).SolicitudesCompra.find(x=>x.id===req.id).offers[0];
 a(null);const order=a({k:"purchase",op:"order15",id:offer.id,data:{Motivo:"Oferta seleccionada"}}).OrdenesCompra[0];
 buyer(null);const promise=(sender,extra={},ok=true)=>sender({op:"saveDelivery47",data:{order:order.id,promise:day(2),revision:null,reason:"Proveedor confirmó plazo",...extra}},ok);
 promise(warehouse,{},false);promise(blind,{},false);assert.equal(blind.state().db.EntregasCompra47,undefined);promise(buyer,{promise:day(-1)},false);
 const first=promise(buyer).EntregasCompra47[0];assert.equal(first.promise,day(2));promise(buyer,{promise:day(3)},false);
 const rec=(n,reference)=>buyer({k:"purchase",op:"receive15",data:{Orden:order.id,TipoDocumento:"Referencia interna",Factura:reference,Fecha:today(),Lineas:[{...line,Cantidad:n}]}});
 const partial=rec(2,"F407-A");assert.equal(partial.OrdenesCompra[0].status,"Parcial");assert.equal(incoming47(partial).get(p.id),2);
 const second=promise(buyer,{promise:day(3),revision:first.id}).EntregasCompra47[0];assert(second.id>first.id);
 const complete=rec(2,"F407-B");assert.equal(complete.OrdenesCompra[0].status,"Recibida");assert.equal(incoming47(complete).get(p.id),undefined);promise(buyer,{revision:second.id},false);
 const score=supplierMetrics47(complete,today()).find(x=>x.vendor.id===vendor);assert.equal(score.rate,1);assert.equal(score.evaluated,1);
 a(null);a({k:"branch",data:{Nombre:a.state().me.places[0].Nombre,Sede:"Sucursal ficticia F407"}});const branch=a.state().me.places.find(x=>x.Sede==="Sucursal ficticia F407");
 a({op:"switch",data:{site:branch.id}});assert.deepEqual(a.state().db.EntregasCompra47,[]);promise(a,{},false);
 const db=openDB(dir);try{verifyAll(db);assert.equal(db.prepare("PRAGMA user_version").get().user_version,46);assert.equal(db.prepare("SELECT count(*) n FROM delivery_order47").get().n,2);assert.throws(()=>db.exec("DELETE FROM delivery_order47"),/protegido/);}finally{db.close();}
});
