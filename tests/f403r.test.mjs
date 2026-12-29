import test from "node:test";
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execute} from "../lib/security.mjs";
import {permissions,roles} from "../lib/policy.mjs";
import {additionalRolesFor} from "../lib/role-combinations-f403r.mjs";
import {openDB,verifyAll} from "../lib/sites.mjs";
import {sessionStatus} from "../lib/session-status.mjs";
const pass=()=>"Test.F403R-"+randomBytes(16).toString("hex");

test("F4-03-R · perfiles adicionales exclusivamente compatibles",()=>{
 for(const role of roles)for(const other of roles){
  const allowed=additionalRolesFor(role).includes(other);
  if(role===other||["Administrador","Cajero","Auditor","Contador físico","Gerente general","Tesorero","Encargado de compras"].includes(role)||["Administrador","Cajero","Auditor","Contador físico","Gerente general","Tesorero","Encargado de compras"].includes(other))assert(!allowed);
 }
});
test("F4-03-R · sesión, denegaciones, favoritos por sede y rol, revocación",t=>{
 const dir=mkdtempSync(join(tmpdir(),"mena-f403r-"));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const adminPass=pass(),temp=pass(),password=pass();
 const call=(cmd,token="")=>execute(cmd,token,dir);
 assert(call({op:"setup",Clave:adminPass}).body.login);
 const admin=call({op:"login",Usuario:"admin",Clave:adminPass});assert(admin.body.me,admin.body.error);
 let a=admin.body;
 const asAdmin=cmd=>{const r=call({site:a.me.site,sid:a.me.sid,version:a.db.version,...cmd},admin.cookie);if(r.body.me)a=r.body;return r;};
 const b=asAdmin({k:"branch",data:{Nombre:"Óptica Mena",Sede:"Ficticia adicional"}});assert.equal(b.status,200,b.body.error);
 const data={Nombre:"Personal ficticio",Usuario:"f403r-prueba",Rol:"Vendedor",Clave:temp,sites:[1,2],deny:[],additionalRole:"Recepcionista",additionalDeny:["pac.create"]};
 assert.equal(asAdmin({k:"user",data:{...data,additionalRole:"Cajero"}}).status,400);
 assert.equal(asAdmin({k:"user",data:{...data,additionalDeny:["rx.create"]}}).status,400);
 const created=asAdmin({k:"user",data});assert.equal(created.status,200,created.body.error);
 const user=created.body.db.user.find(u=>u.Usuario===data.Usuario);assert.deepEqual(user.additional,{role:"Recepcionista",deny:["pac.create"]});
 const auth=call({op:"login",Usuario:data.Usuario,Clave:temp,nueva:password});assert(auth.body.me,auth.body.error);
 let body=auth.body;
 const send=cmd=>{const r=call({site:body.me.site,sid:body.me.sid,version:body.db.version,...cmd},auth.cookie);if(r.body.me)body=r.body;return r;};
 const save=fav=>send({op:"workspacePrefs42",data:{fav}});
 assert.deepEqual(body.me.roles,["Vendedor","Recepcionista"]);
 assert.deepEqual(body.me.rights,permissions("Vendedor"));
 assert.equal(save(["quote"]).status,200);
 assert.equal(save(["quote","quote"]).status,400);
 assert.equal(save(["user"]).status,400);
 const old=body.me.sid;
 assert.equal(send({op:"switchRole42",data:{role:"Administrador"}}).status,400);
 const changed=send({op:"switchRole42",data:{role:"Recepcionista"}});assert.equal(changed.status,200,changed.body.error);
 assert.notEqual(body.me.sid,old);assert.equal(body.me.baseRole,"Vendedor");
 assert.deepEqual(body.me.rights,permissions("Recepcionista",["pac.create"]));
 assert.deepEqual(body.me.workspace.fav,[]);assert.deepEqual(body.db.sale,[]);
 assert.equal(send({sid:old,op:"workspacePrefs42",data:{fav:["agenda"]}}).status,400);
 assert.equal(save(["agenda"]).status,200);
 assert.equal(save(["quote"]).status,400);
 assert.equal(send({k:"pac",data:{Nombre:"No permitido"}}).status,400);
 assert.equal(send({op:"switch",data:{site:2}}).status,200);
 assert.deepEqual(body.me.workspace.fav,[]);assert.equal(body.me.Rol,"Recepcionista");
 assert.equal(save(["pac"]).status,200);
 assert.equal(send({op:"switch",data:{site:1}}).status,200);
 assert.deepEqual(body.me.workspace.fav,["agenda"]);
 assert.equal(send({op:"switchRole42",data:{role:"Vendedor"}}).status,200);
 assert.deepEqual(body.me.workspace.fav,["quote"]);
 assert.deepEqual(body.me.rights,permissions("Vendedor"));
 const other=call({op:"login",Usuario:data.Usuario,Clave:password});assert(other.body.me,other.body.error);
 assert.deepEqual(other.body.me.workspace.fav,["quote"]);
 assert.equal(asAdmin({k:"user",id:user.id,op:"grant",data:{Rol:"Vendedor",sites:[1],deny:[]}}).status,200);
 assert(call(null,auth.cookie).body.login);
 assert(call(null,other.cookie).body.login);
 const restored=call({op:"login",Usuario:data.Usuario,Clave:password});assert.deepEqual(restored.body.me.roles,["Vendedor"]);
 const db=openDB(dir);try{verifyAll(db);assert.equal(db.prepare("SELECT COUNT(*) n FROM active_role42").get().n,0);assert.equal(db.prepare("SELECT COUNT(*) n FROM workspace_pref42 WHERE role='Recepcionista'").get().n,0);}finally{db.close();}
});
test("F4-03-R · migración v41 conserva cuentas, sedes y sesiones existentes",async t=>{
 const dir=mkdtempSync(join(tmpdir(),"mena-v42-"));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const password=pass();execute({op:"setup",Clave:password},"",dir);
 const auth=execute({op:"login",Usuario:"admin",Clave:password},"",dir);assert(auth.body.me);
 const db=openDB(dir);
 const snapshot=sql=>Object.fromEntries(["user","sites","sessions","access","restrictions"].map(name=>[name,sql.prepare("SELECT * FROM "+name).all()]));
 const before=snapshot(db);db.exec("DROP TABLE active_role42; DROP TABLE additional_role42; DROP TABLE workspace_pref42; PRAGMA user_version=41");db.close();
 const migrated=openDB(dir);try{assert.equal(migrated.prepare("PRAGMA user_version").get().user_version,44);assert.deepEqual(snapshot(migrated),before);verifyAll(migrated);}finally{migrated.close();}
 const session=await sessionStatus({cookies:{get:()=>({value:auth.cookie})}},dir).json();assert.equal(session.sid,auth.body.me.sid);
});
