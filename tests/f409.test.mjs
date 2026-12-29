import test from "node:test";
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execute} from "../lib/security.mjs";
import {openDB,verifyAll} from "../lib/sites.mjs";
import {today} from "../lib/catalog.mjs";
import {obligations49,aging49,position49,project49,reconciliation49} from "../lib/treasury49.mjs";
const day=n=>new Date(Date.parse(today())+n*86400000).toISOString().slice(0,10);
test("F4-09: cuotas netas, moneda original, omisiones y escenarios de caja",()=>{
 const now="2026-12-29",d={sale:[{id:"V1",Saldo:8000,Cronograma:[{seq:1,day:"2026-12-28",remaining:3000},{seq:2,day:"2027-01-05",remaining:5000}]},{id:"V2",Saldo:35000,Moneda:"USD",saldoUSD:10000},{id:"V3",Saldo:1000,Cronograma:[]},{id:"R",Estado:"Devuelta",Saldo:5000},{id:"REVISAR",Saldo:500,Cronograma:[{day:now,remaining:100}]}],purchase:[{id:"C",Saldo:5000,Cuotas28:[{seq:1,day:now,balance:2000},{seq:2,day:"2027-01-05",balance:3000}]},{id:"USD",Saldo:35000,Moneda:"USD",saldoUSD:10000,Vence:now}],FacturasLab18:[{id:3,remaining:1000,due:now}],ActivosAlta35:[{asset:"AC",remaining:1000,due:"2027-01-01"}],NominaLiquidez31:[{day:"2026-12-31",amount:-1000}],journal:[{Debe:"101",Haber:"501",Total:2000},{Debe:"10411",Haber:"501",Total:3000},{Debe:"105",Haber:"501",Total:2000},{Debe:"10412",Haber:"501",Total:35000},{Debe:"168",Haber:"501",Total:5000}],Bancos16:[{currency:"USD",balance:10000}]};
 const rows=obligations49(d),g=aging49(rows,now);
 assert.deepEqual([g.PENCobrar.total,g.PENCobrar.overdue,g.PENCobrar.next7,g.PENCobrar.unknown],[9500,3000,5000,1500]);
 assert.equal(g.USDCobrar.total,10000);assert.equal(g.USDPagar.today,10000);assert.equal(g.PENPagar.total,8000);assert.equal(rows.find(x=>x.id==="REVISAR").review,true);
 assert.equal(rows.find(x=>x.kind==="payroll").estimated,true);
 const p=position49(d);assert.deepEqual([p.start,p.usdBook,p.usdAssigned,p.cardsBook],[7000,35000,10000,5000]);
 const plans=[{day:now,kind:"Ingreso",amount:2000,probable:50},{day:now,kind:"Egreso",amount:10000,probable:100,cancelled:"yes"}];
 const q=project49(rows,plans,p.start,now,7,0,true);assert.equal(q.receipts,8000);assert.equal(q.payments,8000);assert.equal(q.end.base,8000);assert.equal(q.end.stress,0);assert.equal(q.manualNet,1000);
 const no=project49(rows,plans,p.start,now,7,0);assert.equal(no.end.stress,-1000);assert.equal(no.firstStress,"2027-01-05");assert.equal(project49(rows,plans,0,now,6,50),null);
});
test("F4-09: conciliación sugerida exige unicidad recíproca, signo y cuenta",()=>{
 const d={Bancos16:[{id:1},{id:2}],MovimientosBanco16:[{jid:"A",account:1,day:"2026-12-28",amount:100},{jid:"B",account:1,day:"2026-12-29",amount:-100},{jid:"C",account:2,day:"2026-12-29",amount:100},{jid:"G",account:1,day:"2026-12-29",amount:100,group:7}],Extractos16:[{id:1,account:1,day:"2026-12-29",amount:100},{id:2,account:1,day:"2026-12-30",amount:100},{id:3,account:1,day:"2026-12-29",amount:-100},{id:4,account:2,day:"2026-12-29",amount:100},{id:5,account:2,day:"2026-12-20",amount:100}],SinAsignar16:[{currency:"PEN",amount:100},{currency:"PEN",amount:-100}]};
 const r=reconciliation49(d);assert.deepEqual(r.candidates.map(x=>x.unique),[null,null,"B","C",null]);assert.equal(r.groups[0].bookAbsolute,200);assert.equal(r.unassigned.PEN.absolute,200);
});
test("F4-09: saldos actuales, pago parcial, conciliación real y permisos en SQLite",t=>{
 const dir=mkdtempSync(join(tmpdir(),"mena-f409-"));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const password=()=>"Test.F409-"+randomBytes(16).toString("hex"),call=(cmd,token="")=>execute(cmd,token,dir),key=password();
 assert.equal(call({op:"setup",Clave:key}).status,200);
 function login(Usuario,Clave,nueva){
  const auth=call({op:"login",Usuario,Clave,nueva});assert(auth.body.me,auth.body.error);let s=auth.body;
  const send=(cmd,ok=true)=>{const r=call(cmd?{site:s.me.site,sid:s.me.sid,version:s.db.version,...cmd}:null,auth.cookie);assert.equal(r.status,ok?200:400,r.body.error);if(r.body.me)s=r.body;return ok?s.db:r.body;};
  send.state=()=>s;return send;
 }
 const a=login("admin",key),d=()=>a.state().db,act=(op,data,id,ok=true,send=a)=>send({k:"treasury",op,data,id},ok);
 const bank=act("account16",{Nombre:"Banco ficticio F409",Cuenta:"DEMO-F409",Moneda:"PEN"}).Bancos16[0];
 const j=a({k:"journal",data:{Fecha:today(),Concepto:"Aporte ficticio",Debe:"10411",Haber:"501",Total:350}}).journal[0];
 act("assign16",{Cuenta:bank.id},j.id);
 const st=act("statement16",{Cuenta:bank.id,Fecha:today(),Referencia:"EX-F409",Tipo:"Abono",Importe:350}).Extractos16[0];
 assert.equal(reconciliation49(d()).candidates.find(x=>x.statement===st.id).unique,j.id);
 const p=a({k:"prod",data:{Nombre:"Montura ficticia F409",SKU:"F409-M",Categoría:"Montura",Precio:100,Costo:20,Stock:0,Mínimo:1,Imagen:"Sin foto",Unidad:"Unidad",Activo:"Sí"}}).prod[0],w=d().principal;
 a({k:"adjust",data:{Fecha:today(),Producto:p.id,Tipo:"Entrada",Cantidad:5,Motivo:"Prueba física",Almacén:w}});
 const sale=a({k:"pos",data:{Fecha:today(),Paciente:d().pac[0].id,Vendedor:d().staff[0].id,Documento:"Ticket",Detalle:[{product:p.id,q:1}],Almacén:w,Cuotas:2,PrimerVencimiento:day(5)}}).sale[0];
 const total=()=>d().Tesoreria49.rows.filter(r=>r.kind==="sale"&&r.id===sale.id).reduce((n,r)=>n+r.amount,0);
 assert.equal(total(),10000);
 a({k:"sale",op:"pay",id:sale.id,data:{Transferencia:25}});assert.equal(total(),7500);
 function create(Rol,deny=[]){const Usuario="f409-"+randomBytes(5).toString("hex"),temp=password();a(null);a({k:"user",data:{Nombre:"Perfil ficticio",Usuario,Rol,Clave:temp,sites:[1],deny}});return login(Usuario,temp,password());}
 const manager=create("Gerente general"),cashier=create("Cajero"),treasurer=create("Tesorero"),limited=create("Tesorero",["journal.read"]);
 assert(manager.state().db.Tesoreria49.projection);assert(!cashier.state().db.Tesoreria49);
 assert(!limited.state().db.Tesoreria49||limited.state().db.Tesoreria49.position===null&&!limited.state().db.Tesoreria49.projection);
 act("match16",{Movimiento:j.id},st.id,false,manager);treasurer(null);act("match16",{Movimiento:j.id},st.id,true,treasurer);
 assert(!reconciliation49(treasurer.state().db).candidates.some(x=>x.statement===st.id));
 a(null);assert.equal(total(),7500);assert.equal(d().Tesoreria49.position.penAssigned,35000);
 const db=openDB(dir);try{verifyAll(db);}finally{db.close();}
});
