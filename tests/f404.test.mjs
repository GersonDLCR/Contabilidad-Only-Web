import test from "node:test";
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execute} from "../lib/security.mjs";
import {openDB,scope,verifyAll} from "../lib/sites.mjs";
import {today} from "../lib/catalog.mjs";
import {executive44} from "../lib/executive44.mjs";
import {permissions} from "../lib/policy.mjs";
import {pnl} from "../lib/reports22.mjs";
const password=()=>"Test.F404-"+randomBytes(16).toString("hex");
const month=today().slice(0,7);
test("F4-04: panel, objetivos auditados, alcance y permiso por puesto",t=>{
 const dir=mkdtempSync(join(tmpdir(),"mena-f404-"));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const call=(cmd,token="")=>execute(cmd,token,dir);
 const key=password();assert(call({op:"setup",Clave:key}).body.login);
 const login=call({op:"login",Usuario:"admin",Clave:key});assert(login.body.me);
 let admin=login.body;
 const send=cmd=>{const r=call({site:admin.me.site,sid:admin.me.sid,version:admin.db.version,...cmd},login.cookie);if(r.body.me)admin=r.body;return r;};
 const board=(data={})=>send({op:"executive44",data:{month,...data}});
 const a=board();assert.equal(a.status,200,a.body.error);assert.equal(a.body.board.rows.length,1);
 const source=openDB(dir);try{
  const dates=a.body.board.dates;
  const known=pnl(scope(source,1).prepare("SELECT id,Fecha,Debe,Haber,Total FROM journal WHERE Fecha>=? AND Fecha<=?").all(dates.from,dates.to));
  assert.equal(a.body.board.current.revenue,known[0]);assert.equal(a.body.board.current.gross,known[2]);
  assert.equal(a.body.board.current.result,known[6]);verifyAll(source);
 }finally{source.close();}
 const target={site:1,month,metric:"revenue",target:250000,reason:"Meta comercial ficticia mensual",revision:null};
 const record=data=>send({op:"saveGoal44",data});
 assert.equal(record({...target,site:2}).status,400);
 assert.equal(record({...target,target:-1}).status,400);
 assert.equal(record({...target,month:"2026-99"}).status,400);
 const saved=record(target);assert.equal(saved.status,200,saved.body.error);
 const g=saved.body.board.rows[0].goals.revenue;assert.equal(g.target,target.target);assert(g.revision);
 assert.equal(record(target).status,400);
 const second=record({...target,target:350000,revision:g.revision});assert.equal(second.status,200,second.body.error);assert.equal(second.body.board.rows[0].goals.revenue.target,350000);
 assert.equal(send({k:"branch",data:{Nombre:"Óptica Mena",Sede:"Sucursal ficticia"}}).status,200);
 const company=board({scope:"company"});assert.equal(company.status,200,company.body.error);assert.equal(company.body.board.rows.length,2);
 assert.equal(company.body.board.rows[1].goals.revenue.target,null);
 assert.equal(company.body.board.current.result,company.body.board.rows.reduce((n,r)=>n+r.current.result,0));
 const create=(role,sites,deny=[])=>{
  const Usuario="f404-"+randomBytes(6).toString("hex"),temp=password(),next=password();
  const created=send({k:"user",data:{Nombre:"Persona ficticia",Usuario,Rol:role,Clave:temp,sites,deny}});
  assert.equal(created.status,200,created.body.error);
  const auth=call({op:"login",Usuario,Clave:temp,nueva:next});assert(auth.body.me,auth.body.error);
  return cmd=>call({site:auth.body.me.site,sid:auth.body.me.sid,version:auth.body.db.version,...cmd},auth.cookie);
 };
 const manager=create("Gerente general",[1]);
 assert.equal(manager({op:"executive44",data:{month,scope:"company"}}).body.board.rows.length,1);
 assert.equal(manager({op:"saveGoal44",data:{...target,revision:second.body.board.rows[0].goals.revenue.revision}}).status,400);
 assert.equal(manager({op:"executive44",site:2,data:{month}}).status,400);
 assert.equal(manager({op:"executive44",data:{month:"2099-01"}}).status,400);
 const branch=create("Administrador de sucursal",[2],["report.manageGoals44","purchase.read","budget.read","order.read"]);
 const restricted=branch({op:"executive44",data:{month}});assert.equal(restricted.status,200,restricted.body.error);
 assert.equal(restricted.body.board.site,2);assert.equal(restricted.body.board.canManage,false);
 assert.equal(restricted.body.board.rows[0].budget,null);assert(!Object.hasOwn(restricted.body.board.rows[0].operations,"payable"));assert(!Object.hasOwn(restricted.body.board.rows[0].operations,"delayed"));
 assert.equal(branch({op:"saveGoal44",data:{...target,site:2}}).status,400);
 const cashier=create("Cajero",[1]);assert.equal(cashier({op:"executive44",data:{month}}).status,400);
 const blind=create("Contador físico",[1]);assert.equal(blind({op:"executive44",data:{month}}).status,400);
 const branchManager=create("Administrador de sucursal",[2]);
 assert.equal(branchManager({op:"saveGoal44",data:{...target,site:2}}).status,200);
 const db=openDB(dir);try{
  assert.equal(db.prepare("SELECT count(*) n FROM executive_goal44 WHERE site=1").get().n,2);
  assert.equal(db.prepare("SELECT count(*) n FROM executive_goal44 WHERE site=2").get().n,1);
  assert.equal(db.prepare("SELECT count(*) n FROM events WHERE action='Meta gerencial · nueva revisión'").get().n,3);
  assert.throws(()=>db.exec("UPDATE executive_goal44 SET target=1"),/protegido/);assert.throws(()=>db.exec("DELETE FROM executive_goal44"),/protegido/);
  verifyAll(db);
 }finally{db.close();}
 const presets=send({op:"exampleGoals44",data:{site:1,month}});assert.equal(presets.status,200,presets.body.error);assert.equal(presets.body.board.rows[0].goals.revenue.target,350000);assert.equal(presets.body.board.rows[0].goals.gross.target,2000000);assert.equal(manager({op:"exampleGoals44",data:{site:1,month}}).status,400);assert.equal(send({op:"exampleGoals44",data:{site:1,month}}).body.board.rows[0].goals.gross.history.length,1);
});
test("F4-04: calendario, cierre anual excluido, empresa y permisos",t=>{
 const dir=mkdtempSync(join(tmpdir(),"mena-f404-month-"));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const db=openDB(dir);try{
  const places=[{id:1,company:1,Nombre:"Prueba",Sede:"Principal"},{id:99,company:2,Nombre:"Otra",Sede:"Ajena"}];
  const user={id:"ficticio",Usuario:"ficticio",Rol:"Gerente general"};
  const b=executive44(db,scope,places,1,user,permissions(user.Rol),{month:"2024-03",scope:"company"},"2024-03-31");
  assert.deepEqual([b.dates.previousFrom,b.dates.previousTo],["2024-02-01","2024-02-29"]);
  assert.equal(b.rows.length,1);
  assert.throws(()=>executive44(db,scope,places,1,user,permissions(user.Rol,["report.consolidate20"]),{month:"2024-03",scope:"company"},"2024-03-31"),/permiso/);
  const historic=executive44(db,scope,places,1,user,permissions(user.Rol),{month:"2024-02"},"2024-03-15");
  assert.equal(historic.dates.to,"2024-02-29");assert.equal(historic.dates.previousTo,"2024-01-31");
 }finally{db.close();}
});
