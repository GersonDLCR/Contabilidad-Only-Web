import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execute} from "../lib/security.mjs";
import {otp} from "../lib/factors.mjs";
import {seal} from "../lib/seal.mjs";
import {openDB,log} from "../lib/sites.mjs";
import {readCommand} from "../lib/http-limit.mjs";
const seed="GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",rescue="a".repeat(48),Clave="Clave.Pruebas123";
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),"mena3-"));
 process.env.MENA_KEY_FILE=join(dir,"key");
 writeFileSync(process.env.MENA_KEY_FILE,Buffer.alloc(32,3));
 t.after(()=>{delete process.env.MENA_KEY_FILE;rmSync(dir,{recursive:true,force:true});});
 const call=(cmd,step=100,token="")=>execute(cmd,token,dir,step*30000);
 call({op:"setup",Clave});
 const login={op:"login",Usuario:"admin",Clave};
 const {cookie,body:{me}}=call(login);
 const result=call({op:"factor",sid:me.sid,site:me.site,data:{actual:Clave,seed,rescue,code:otp(seed,100)}},100,cookie);
 assert.equal(result.body.login,true,result.body.error);
 assert(call(null,100,cookie).body.login);
 return {dir,call,login};
}
test("F2-03 · TOTP estándar, revocación y rechazo de reutilización",t=>{
 assert.equal(otp(seed,1),"287082");
 const {call,login}=fixture(t);
 assert.equal(call(login).status,401);
 const cmd={...login,code:otp(seed,101)};
 const result=call(cmd,101);
 assert(result.body.me.mfa);
 assert(!JSON.stringify(result.body).includes(seed));
 assert.equal(call(cmd,101).status,401);
});
test("F2-03 · recuperación de contraseña exige dos códigos y consume la reserva",t=>{
 const {call,login}=fixture(t);
 const cmd={...login,op:"recover",Clave:"Otra.clave.123",rescue};
 assert.equal(call(cmd,102).status,401);
 assert(call({...cmd,code:otp(seed,102)},102).body.notice);
 assert.equal(call({...cmd,code:otp(seed,103)},103).status,401);
 assert(call({...login,Clave:cmd.Clave,code:otp(seed,104)},104).cookie);
});
test("F2-03 · pérdida del dispositivo y sello de auditoría",t=>{
 const {dir,call,login}=fixture(t);
 assert.equal(call({...login,rescue,Clave:"incorrecta"}).status,401);
 assert(call({...login,rescue}).body.notice);
 assert.equal(call(login).body.me.mfa,false);
 const db=openDB(dir);
 try {
   const saved=seal(db);
   log(db,"prueba","evento");
   assert.deepEqual(seal(db,saved.end),saved);
   db.exec("DROP TRIGGER no_edit_events; UPDATE events SET ref='alterado'");
   assert.notDeepEqual(seal(db,saved.end),saved);
 } finally {db.close();}
});
test("F2-03 · límite de cuerpo y tráfico",async()=>{
 const req=body=>new Request("http://localhost/api",{method:"POST",body});
 assert.equal(await readCommand(req("x".repeat(1048577))),413);
 for(let i=1;i<300;i++)assert.deepEqual(await readCommand(req("{}")),{});
 assert.equal(await readCommand(req("{}")),429);
});
