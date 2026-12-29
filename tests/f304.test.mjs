import test from "node:test";
import {randomBytes} from "node:crypto";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync,readFileSync,copyFileSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {execute} from "../lib/security.mjs";
import {openDB,scope,verifyAll} from "../lib/sites.mjs";
import {restorePlain,inspectDatabase,rehearseMigration} from "../lib/db-maintenance.mjs";
import {today} from "../lib/catalog.mjs";
import {savePreview,readPreview} from "../lib/bcrp-preview.mjs";
import {parseOfficial,queryOfficial} from "../lib/bcrp.mjs";
const day=today(),old=new Date(Date.parse(day)-86400000).toISOString().slice(0,10),pw="Test.F304-"+randomBytes(16).toString("hex");
const fixture=t=>{
 const dir=mkdtempSync(join(tmpdir(),"mena-f304-"));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 execute({op:"setup",Clave:pw},"",dir);
 const auth=execute({op:"login",Usuario:"admin",Clave:pw},"",dir);assert(auth.cookie);
 let state=auth.body;
 const send=(cmd,status=200)=>{const r=execute({site:state.me.site,sid:state.me.sid,version:state.db.version,...cmd},auth.cookie,dir);assert.equal(r.status,status,r.body.error);if(r.body.me)state=r.body;return r.body;};
 return {dir,send,state:()=>state.db};
};
test("F3-04: misma solicitud de venta no duplica asiento, stock ni cobro; otro contenido rechazado",t=>{
 const {send,state,dir}=fixture(t);
 const p=state().prod.find(x=>x.Stock>1&&x.Categoría!=="Servicio"),n=state().sale.length;
 const cmd={k:"pos",requestId:"prueba-f304-venta-0001",version:state().version,data:{Fecha:day,Paciente:state().pac[0].id,Vendedor:state().staff[0].id,Documento:"Ticket",Detalle:[{product:p.id,q:1}],Almacén:state().principal,Transferencia:(p.Precio/100).toFixed(2)}};
 const first=send(cmd);assert.equal(first.db.sale.length,n+1);
 const second=send(cmd);assert(second.duplicate);assert.equal(second.db.sale.length,n+1);
 for(const k of ["journal","pay","prod","sale","move"])assert.deepEqual(second.db[k],first.db[k]);
 send({...cmd,data:{...cmd.data,Detalle:[{product:p.id,q:2}]}},400);
 const sql=openDB(dir);assert.equal(sql.prepare("SELECT count(*) n FROM request23").get().n,1);verifyAll(sql);sql.close();
});
test("F3-04: fallo revierte también recibo de idempotencia; reintento corregido permitido",t=>{
 const {send,state,dir}=fixture(t);
 const cmd={k:"journal",requestId:"prueba-f304-asiento-001",data:{Fecha:day,Concepto:"Prueba idempotencia",Debe:"101",Haber:"INVALID",Total:50}};
 send(cmd,400);let sql=openDB(dir);assert.equal(sql.prepare("SELECT count(*) n FROM request23").get().n,0);sql.close();
 const count=state().journal.length;
 const good={...cmd,data:{...cmd.data,Haber:"501"}};
 send(good);assert.equal(state().journal.length,count+1);
 send(good);assert.equal(state().journal.length,count+1);
 sql=openDB(dir);verifyAll(sql);sql.close();
});
test("F3-04: BCRP valida series, fecha, ausencia de cotización y fallo de red",async()=>{
 const date="2026-12-16",payload={config:{series:[{name:"Tipo de cambio - TC Sistema bancario SBS (S/ por US$) - Compra"},{name:"Tipo de cambio - TC Sistema bancario SBS (S/ por US$) - Venta"}]},periods:[{name:"16.Dic.26",values:["3.473","3.48"]}]};
 const rows=parseOfficial(payload,date);assert.deepEqual(rows.map(r=>[r.Tipo,r.Cambio]),[["Compra","3.4730"],["Venta","3.4800"]]);
 assert.throws(()=>parseOfficial({...payload,periods:[]},date),/No hay/);
 assert.throws(()=>parseOfficial({...payload,periods:[{name:"16.Dic.26",values:["n.d.","3.48"]}]},date),/no disponible/);
 assert.throws(()=>parseOfficial(payload,"2026-12-15"),/No hay/);
 assert.deepEqual(await queryOfficial(date,async()=>new Response(JSON.stringify(payload))),rows);
 await assert.rejects(queryOfficial(date,async()=>{throw Error("fallo");}),/no disponible/);
 await assert.rejects(queryOfficial(date,async()=>new Response(JSON.stringify(payload)+"<html>")),/inválida/);
});
test("F3-04: importación atómica por sede preserva tasas pactadas y no duplica cotizaciones oficiales",t=>{
 const {send,state}=fixture(t);
 send({k:"rates",data:{Fecha:day,Cambio:"3.55",Fuente:"Pactada"}});
 const rows=["Compra","Venta"].map((Tipo,i)=>({Fecha:day,Cambio:i?"3.6000":"3.5900",Fuente:"BCRPData · SBS "+i,Evidencia:"https://estadisticas.bcrp.gob.pe/",Tipo}));
 send({k:"rates",op:"bcrpImport23",data:{rows}});const count=state().rates.length;
 send({k:"rates",op:"bcrpImport23",data:{rows}});assert.equal(state().rates.length,count);
 assert(state().rates.some(r=>r.Fuente==="Pactada"));
 send({k:"branch",data:{Nombre:"Óptica Mena",Sede:"Segunda prueba F304"}});
 const result=send({op:"switch",data:{site:2}});assert.equal(result.me.site,2);
 send({k:"rates",op:"bcrpImport23",data:{rows}});assert.equal(state().rates.filter(r=>r.Fuente.startsWith("BCRPData")).length,2);
});
test("F3-04: revaluación bancaria 10412 y reversión conservan unidades USD",t=>{
 const {send,state,dir}=fixture(t);
 const rate=send({k:"rates",data:{Fecha:day,Cambio:3.6,Fuente:"Original"}}).db.rates[0].rateId;
 send({k:"journal",data:{Fecha:day,Concepto:"Aporte USD",Debe:"10412",Haber:"501",Total:100,Moneda:"USD",TasaId:rate}});
 assert.equal(state().bankUSD.amount,10000);assert.equal(state().bankUSD.book,36000);
 const newRate=send({k:"rates",data:{Fecha:day,Cambio:3.8,Fuente:"Revaluación"}}).db.rates[0].rateId;
 const fx=send({k:"rates",op:"revalue20",data:{Tasa:newRate,IncluirBanco:"Sí"}}).db.Revaluaciones20[0];
 assert.equal(fx.detail.find(x=>x.kind==="bank").difference,2000);assert.deepEqual(state().bankUSD,{amount:10000,book:38000,unclassified:0});
 send({k:"rates",op:"reverseFx20",id:fx.id});
 assert.deepEqual(state().bankUSD,{amount:10000,book:36000,unclassified:0});
 const sql=openDB(dir);verifyAll(sql);sql.close();
});
test("F3-04: auxiliar histórico USD antes y después de pago parcial, con tasa pactada",t=>{
 const {send,state}=fixture(t);
 const r=send({k:"rates",data:{Fecha:old,Cambio:3.6,Fuente:"Tasa inicial"}}).db.rates[0].rateId;
 const p=state().prod.find(x=>x.Categoría!=="Servicio");
 const purchase=send({k:"purchase",data:{Fecha:old,Proveedor:state().vendor[0].id,Factura:"F304-USD",Producto:p.id,Cantidad:1,Total:100,Vence:day,Almacén:state().principal,Moneda:"USD",TasaId:r}}).db.purchase[0];
 const r2=send({k:"rates",data:{Fecha:day,Cambio:3.8,Fuente:"Tasa liquidación"}}).db.rates[0].rateId;
 send({k:"purchase",op:"pay",id:purchase.id,data:{TasaId:r2,Transferencia:33.33}});
 const before=send({op:"auditFx23",data:{Fecha:old}}).audit.rows.find(x=>x.id===purchase.id);
 const after=send({op:"auditFx23",data:{Fecha:day}}).audit.rows.find(x=>x.id===purchase.id);
 assert.deepEqual([before.usd,before.pen,before.alert],[10000,36000,""]);
 assert.deepEqual([after.usd,after.pen,after.alert],[6667,24001,""]);
});
test("F3-04: migrar plantilla v22 a v23 no toca original ni operaciones en las cuatro sedes",t=>{
 const dir=mkdtempSync(join(tmpdir(),"mena-migrate-f304-"));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const src=join(dir,"v22.sqlite");copyFileSync("demo/mena.sqlite",src);
 const legacy=new DatabaseSync(src);legacy.exec("DROP TABLE request23;PRAGMA user_version=22");legacy.close();
 const bytes=readFileSync(src);
 assert.equal(inspectDatabase(src).version,22);
 const result=rehearseMigration(src);assert(result.aggregatesMatch);assert.equal(result.after.version,42);
 restorePlain(src,join(dir,"data"));const db=openDB(join(dir,"data"));assert.equal(db.prepare("PRAGMA user_version").get().user_version,42);
 for(const {id} of db.prepare("SELECT id FROM sites").all())assert(scope(db,id).prepare("SELECT count(*) n FROM sale").get().n>=72);
 verifyAll(db);db.close();assert.deepEqual(readFileSync(src),bytes);
});

test("F3-04: vista previa oficial vinculada a sesión, sede, fecha, valores y vencimiento",()=>{
 const rows=[{Cambio:"3.4700"},{Cambio:"3.4800"}],expected=rows.map(x=>x.Cambio),id=savePreview("sid",1,day,rows,1000);
 assert.deepEqual(readPreview(id,"sid",1,day,expected,1001),rows);
 assert.equal(readPreview(id,"otro",1,day,expected,1001),null);
 assert.equal(readPreview(id,"sid",2,day,expected,1001),null);
 assert.equal(readPreview(id,"sid",1,old,expected,1001),null);
 assert.equal(readPreview(id,"sid",1,day,["9","9"],1001),null);
 assert.equal(readPreview(id,"sid",1,day,expected,301000),null);
});
