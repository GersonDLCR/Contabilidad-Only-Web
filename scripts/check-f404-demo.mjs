import assert from "node:assert/strict";
import {copyFileSync,mkdtempSync,rmSync,readFileSync} from "node:fs";
import {createHash,randomBytes,scryptSync} from "node:crypto";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {openDB,verifyAll} from "../lib/sites.mjs";
import {execute} from "../lib/security.mjs";
import {today} from "../lib/catalog.mjs";
const template="demo/mena.sqlite",digest=()=>createHash("sha256").update(readFileSync(template)).digest("hex"),hash=digest(),dir=mkdtempSync(join(tmpdir(),"mena-f404-demo-"));
try{
 copyFileSync(template,join(dir,"mena.sqlite"));
 const password="Test.F404-"+randomBytes(16).toString("hex"),salt=randomBytes(16).toString("hex"),db=openDB(dir);
 try{db.prepare("UPDATE user SET hash=?,salt=? WHERE Usuario='admin'").run(scryptSync(password,salt,32).toString("hex"),salt);db.exec("DELETE FROM sessions");verifyAll(db);}finally{db.close();}
 const login=execute({op:"login",Usuario:"admin",Clave:password},"",dir);assert(login.body.me,login.body.error);
 let state=login.body;const call=(op,data)=>{const r=execute({op,site:state.me.site,sid:state.me.sid,version:state.db.version,data},login.cookie,dir);assert.equal(r.status,200,r.body.error);if(r.body.me)state=r.body;return r.body;};
 const month=today().slice(0,7);
 const all=call("executive44",{month,scope:"company"}).board;assert.equal(all.rows.length,4);
 for(const row of all.rows){
  call("switch",{site:row.site});const b=call("executive44",{month}).board;
  assert.deepEqual(b.current,row.current);assert.deepEqual(b.rows[0].operations,row.operations);assert.deepEqual(b.rows[0].budget,row.budget);
  const seeded=call("exampleGoals44",{site:row.site,month}).board;
  assert(Object.values(seeded.rows[0].goals).every(g=>g.target>0));
  console.log("Sede",row.site,"resultado PEN céntimos",row.current.result,"metas",Object.keys(seeded.rows[0].goals).length);
 }
 const final=openDB(dir);try{assert.equal(final.prepare("SELECT count(*) n FROM executive_goal44").get().n,12);verifyAll(final);}finally{final.close();}
 assert.equal(digest(),hash);console.log("4 sedes, 12 metas de prueba, plantilla original intacta.");
}finally{rmSync(dir,{recursive:true,force:true});}
