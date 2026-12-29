import test from "node:test";
import assert from "node:assert/strict";
import {permissions,roles} from "../lib/policy.mjs";
import {modules as M,today} from "../lib/catalog.mjs";
import {buildWorkspace,queueFor,queueMatches,initialWorkspace,canNavigate,canCreateFromHome,cleanNavigation,roleNavigationKey} from "../lib/role-workspace-f403.mjs";
import {derive} from "../lib/views.mjs";
import {execute} from "../lib/security.mjs";
import {randomBytes} from "node:crypto";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";

const day="2026-12-29";
const actor=(role,deny=[],id="TEST-1",site=1)=>({id,Rol:role,site,rights:permissions(role,deny),events:[]});
const scenario=()=>({...Object.fromEntries(Object.keys(M).map(k=>[k,[]])),
 agenda:[{id:"A-1",Fecha:day,Estado:"Programada"},{id:"A-2",Fecha:day,Estado:"Atendida"},{id:"A-3",Fecha:"2026-12-30",Estado:"Programada"}],
 order:[{id:"O-1",Entrega:"2026-12-28",Estado:"Confirmada"},{id:"O-2",Entrega:"2026-12-28",Estado:"Entregada"},{id:"O-3",Entrega:day,Estado:"Lista"}],
 delivery:[{id:"O-3",Estado:"Lista"},{id:"O-2",Estado:"Entregada"}],
 sale:[{id:"S-1",Fecha:day,Total:12000,Saldo:12000,Estado:"Vigente"},{id:"S-2",Fecha:day,Total:4000,Saldo:0,Estado:"Devuelta"}],
 stock:[{id:"P-1",DisponibleTotal:1,Mínimo:2},{id:"P-2",DisponibleTotal:9,Mínimo:2}],
 quote:[{id:"Q-1",Vigencia:day,Estado:"Vigente"},{id:"Q-2",Vigencia:"2026-12-28",Estado:"Vigente"}],
 purchase:[{id:"C-1",Saldo:500}],due:[{id:"S-1",Saldo:12000}],cash:[{id:"T-1",Estado:"Abierto"}],
 SolicitudesCompra:[{status:"Pendiente"},{status:"Aprobada"}],OrdenesCompra:[{detail:[{pending:2}]},{closure:{id:1},detail:[{pending:5}]},{cancelled:1,detail:[{pending:5}]}],
 Planillas21:[{state:"Aprobada",remaining:10},{state:"Borrador",remaining:0}],Aprobaciones24:[{state:"Pendiente"}],
 SolicitudesTraslado26:[{state:"Pendiente"}]});

test("F4-03 · 18 perfiles: inicio, tareas, métricas, navegación y filtros respetan los permisos",()=>{
 const d=scenario();
 for(const role of roles){
  const me=actor(role),model=buildWorkspace(me,d,day,{fav:Object.keys(M),recent:Object.keys(M)});
  const first=initialWorkspace(me);assert(canNavigate(me,first));
  if(role==="Contador físico"){
   assert.equal(first,"stock");assert.deepEqual(model,{tasks:[],queues:[],metrics:[],groups:[],fav:[],recent:[]});continue;
  }
  assert.equal(first,"home");
  assert(model.tasks.length,role);
  for(const t of model.tasks){assert(canNavigate(me,t.k));if(t.action==="create")assert(canCreateFromHome(me,t.k));}
  for(const m of model.metrics)assert(canNavigate(me,m.k));
  for(const g of model.groups)for(const k of g.links)assert(canNavigate(me,k));
  for(const q of model.queues){
   const def=queueFor(me,q.id,q.k);assert(def);assert(canNavigate(me,q.k));
   if(q.mode==="records")assert.equal(d[q.k].filter(r=>queueMatches(me,q.id,q.k,r,day)).length,q.count);
  }
  assert(model.fav.every(k=>canNavigate(me,k)));
 }
});
test("F4-03 · pendientes exactos excluyen cerrados, cancelados, devueltos y vencidos",()=>{
 const d=scenario(),recep=actor("Recepcionista"),buyer=actor("Encargado de compras"),sales=actor("Vendedor");
 const id=(me,k)=>buildWorkspace(me,d,day).queues.find(q=>q.id===k)?.count;
 assert.equal(id(recep,"appointments"),1);assert.equal(id(recep,"ready"),1);assert.equal(id(recep,"delayed"),1);
 assert.equal(id(buyer,"receipts"),1);assert.equal(id(buyer,"requests"),1);
 assert.equal(id(sales,"quotes"),1);assert.equal(id(sales,"credit"),1);
 assert(!queueMatches(recep,"delayed","order",d.order[1],day));assert(!queueMatches(sales,"delayed","order",d.order[0],day));
 assert(!queueMatches(sales,"credit","purchase",d.purchase[0],day));
 assert.equal(queueFor(recep,"payables","purchase"),null);
});
test("F4-03 · denegación individual, favoritos por usuario y sede sin secretos ni datos reales",()=>{
 const d=scenario(),me=actor("Vendedor",["pos.create","quote.create","sale.read"]);
 const model=buildWorkspace(me,d,day,{fav:["sale","quote","quote","pos","home","user"],recent:["home","pac","user"]});
 assert(!model.tasks.some(t=>t.action==="create"&&["pos","quote"].includes(t.k)));
 assert(!model.queues.some(q=>q.k==="sale"));
 assert(!model.metrics.some(q=>q.k==="sale"));assert.deepEqual(model.fav,["quote"]);assert.deepEqual(model.recent,["pac"]);
 assert(!canNavigate(me,"user"));assert(!canCreateFromHome(me,"quote"));
 assert.notEqual(roleNavigationKey(me),roleNavigationKey(actor("Vendedor",[],"TEST-2")));
 assert.notEqual(roleNavigationKey(me),roleNavigationKey(actor("Vendedor",[],"TEST-1",2)));
 assert.notEqual(roleNavigationKey(me),roleNavigationKey(actor("Cajero")));
 assert(!roleNavigationKey({...me,sid:"not-a-preference"}).includes("not-a-preference"));
 assert.deepEqual(cleanNavigation({fav:"not-an-array",recent:[null,"__proto__"]},me),{fav:[],recent:[]});
 assert.equal(initialWorkspace(actor("Recepcionista",["home.read"])),"agenda");
});
test("F4-03 · snapshots reales de SQLite: inicio de los 18 perfiles, conteos y métricas sin errores",t=>{
 const dir=mkdtempSync(join(tmpdir(),"mena-f403-"));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const password="Test.F403-"+randomBytes(16).toString("hex");
 const setup=execute({op:"setup",Clave:password},"",dir);assert(setup.body.login);
 const res=execute({op:"login",Usuario:"admin",Clave:password},"",dir);assert(res.body.me,res.body.error);
 const checkWorkspace=body=>{
  const {me,db}=body,d=derive(db),now=today(),model=buildWorkspace(me,d,now);
  if(me.Rol==="Contador físico"){assert.equal(initialWorkspace(me),"stock");assert.equal(model.metrics.length,0);assert.equal(model.queues.length,0);return;}
  assert(model.tasks.length,me.Rol);assert(model.groups.length,me.Rol);
  for(const q of model.queues)if(q.mode==="records")assert.equal(d[q.k].filter(r=>queueMatches(me,q.id,q.k,r,now)).length,q.count,me.Rol+" "+q.id);
 };
 checkWorkspace(res.body);
 let admin=res.body;
 for(const [i,role] of roles.filter(r=>r!=="Administrador").entries()){
  const Usuario="f403-prueba-"+i,temporary="Test.F403-"+randomBytes(16).toString("hex"),next="Test.F403-"+randomBytes(16).toString("hex");
  const created=execute({k:"user",site:admin.me.site,sid:admin.me.sid,version:admin.db.version,data:{Nombre:"Perfil ficticio "+i,Usuario,Rol:role,Clave:temporary,sites:[1],deny:[]}},res.cookie,dir);
  assert.equal(created.status,200,role+" "+created.body.error);admin=created.body;
  const auth=execute({op:"login",Usuario,Clave:temporary,nueva:next},"",dir);
  assert(auth.body.me,role+" "+auth.body.error);
  checkWorkspace(auth.body);
 }
});
