import {restorePlain,inspectDatabase,snapshot} from "../lib/db-maintenance.mjs";
import {execute} from "../lib/security.mjs";
import {openDB,scope,verifyAll} from "../lib/sites.mjs";
import {today} from "../lib/catalog.mjs";
import {reconstructFx} from "../lib/fx-audit.mjs";
import {load} from "../lib/store.mjs";
import {join} from "node:path";
import {existsSync} from "node:fs";
import assert from "node:assert/strict";
const [source="demo/mena.sqlite",dir="demo-f304-generada",output="demo-f304.sqlite"]=process.argv.slice(2);
assert(!existsSync(dir)&&!existsSync(output),"Usa destinos nuevos");
restorePlain(source,dir);
const auth=execute({op:"login",Usuario:"admin",Clave:"Mena-Demo-2026!"},"",dir);assert(auth.cookie,auth.body.error);
let state=auth.body;
const send=cmd=>{const r=execute({sid:state.me.sid,site:state.me.site,version:state.db.version,...cmd},auth.cookie,dir);assert.equal(r.status,200,r.body.error);state=r.body;return state.db;};
const day=today();
for(const {id} of state.me.places){
 send({op:"switch",data:{site:id}});
 const original=send({k:"rates",data:{Fecha:day,Cambio:"3.6000",Fuente:"Ficción F3-04 · tasa pactada"}}).rates[0].rateId;
 const changed=send({k:"rates",data:{Fecha:day,Cambio:"3.7500",Fuente:"Ficción F3-04 · tasa liquidación"}}).rates[0].rateId;
 const d=state.db,p=d.prod.find(x=>x.Stock>5&&x.Categoría!=="Servicio"&&x.ubicación?.[d.principal]>5)||d.prod.find(x=>x.Categoría!=="Servicio"&&x.Precio>100);
 assert(p);
 const supplier=send({k:"purchase",data:{Fecha:day,Proveedor:d.vendor[0].id,Factura:"F304-DEMO-"+id,Producto:p.id,Cantidad:3,Total:100,Vence:day,Almacén:d.principal,Moneda:"USD",TasaId:original}}).purchase[0];
 send({k:"purchase",op:"pay",id:supplier.id,data:{TasaId:changed,Transferencia:"33.33"}});
 const sale=send({k:"pos",data:{Fecha:day,Paciente:d.pac[0].id,Vendedor:d.staff[0].id,Documento:"Ticket",Detalle:[{product:p.id,q:1}],Almacén:d.principal,Moneda:"USD",TasaId:original}}).sale[0];
 send({k:"sale",op:"pay",id:sale.id,data:{TasaId:changed,Transferencia:"0.50"}});
 send({k:"journal",data:{Fecha:day,Concepto:"Aporte USD ficticio F3-04",Debe:"10412",Haber:"501",Total:100+id*10,Moneda:"USD",TasaId:original}});
 console.log("Sede",id,"venta",sale.id,"compra",supplier.id);
}
const db=openDB(dir);
try{
 verifyAll(db);
 for(const {id} of db.prepare("SELECT id FROM sites").all()){
  const s=scope(db,id),report=reconstructFx(s,load(s),day);
  assert(report.rows.length>=2&&report.rows.every(r=>!r.alert));
  assert(report.bank.amount>0);
  console.log(JSON.stringify({site:id,...report}));
 }
}finally{db.close();}
snapshot(join(dir,"mena.sqlite"),output);
console.log(JSON.stringify(inspectDatabase(output)));
