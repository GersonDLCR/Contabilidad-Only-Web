import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {cpSync,existsSync,mkdtempSync,rmSync,symlinkSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {setTimeout as sleep} from "node:timers/promises";
import {randomBytes} from "node:crypto";
import {restorePlain} from "../lib/db-maintenance.mjs";
import {otp} from "../lib/factors.mjs";
assert(existsSync(".next/BUILD_ID"),"Ejecuta npm run build");
const dir=mkdtempSync(join(tmpdir(),"mena-security-http-"));
let server,closed;
try{
 for(const item of ["package.json","public",".next"])cpSync(item,join(dir,item),{recursive:true,filter:p=>!["cache","dev"].includes(p.split(/[\\/]/).pop())});
 symlinkSync(resolve("node_modules"),join(dir,"node_modules"),"junction");
 writeFileSync(join(dir,"key"),randomBytes(32),{mode:0o600});
 restorePlain("demo/mena.sqlite",join(dir,"data"));
 server=spawn(process.execPath,[resolve("node_modules/next/dist/bin/next"),"start","-H","127.0.0.1","-p","0"],{cwd:dir,stdio:["ignore","pipe","inherit"],env:{...process.env,NO_COLOR:"1",MENA_MODE:"demo",MENA_MFA_ROLES:"Administrador",MENA_KEY_FILE:join(dir,"key")}});
 closed=once(server,"close");let out="";server.stdout.on("data",c=>out+=c);
 for(let i=0;i<300&&!out.includes("Ready")&&server.exitCode===null;i++)await sleep(100);
 const url=out.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];assert(url&&out.includes("Ready"),out);
 const get=async(path,cookie="")=>{const r=await fetch(url+path,{headers:{cookie}});assert.match(r.headers.get("cache-control"),/no-store/);return r.json();};
 async function post(cmd,cookie="",status=200){
  const r=await fetch(url+"/api",{method:"POST",headers:{"content-type":"application/json",origin:url,cookie},body:JSON.stringify(cmd)});
  assert.match(r.headers.get("cache-control"),/no-store/);
  const body=await r.json();assert.equal(r.status,status,body.error);return {body,cookie:r.headers.get("set-cookie")?.split(";")[0]};
 }
 const login={op:"login",Usuario:"admin",Clave:"Mena-Demo-2026!"},seed=Array.from(randomBytes(32),b=>"ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"[b&31]).join(""),rescue=randomBytes(24).toString("hex");
 const pending=await post(login);assert(pending.body.enroll&&!pending.body.db);assert.deepEqual(await get("/api/status",pending.cookie),{});
 if(Date.now()%30000>25000)await sleep(30000-Date.now()%30000+200);
 const step=Math.floor(Date.now()/30000);
 assert((await post({...login,enrollment:{seed,rescue,code:otp(seed,step)}})).body.login);
 const a=await post({...login,code:otp(seed,step+1)});assert(a.body.me.mfa&&a.body.me.mfaRequired);
 assert.deepEqual(await get("/api/status",a.cookie),{sid:a.body.me.sid,site:a.body.me.site});
 await post({...login,code:otp(seed,step+1)},"",401);
 const sales=await post({op:"login",Usuario:"demo2-1",Clave:"Mena-Temporal-2026!",nueva:"Cambio-HTTP-2026!"});
 assert.equal(sales.body.me.site,2);assert.equal(a.body.me.site,1);
 await post({op:"switch",sid:sales.body.me.sid,site:2,data:{site:1}},sales.cookie,400);
 assert.deepEqual((await get("/api",sales.cookie)).db.user,[]);
 // Revoke through administrator and check status API.
 const target=a.body.db.user.find(u=>u.Usuario==="demo2-1");
 await post({op:"grant",id:target.id,sid:a.body.me.sid,site:1,data:{Rol:"Ventas",sites:[2],deny:["prod.export"]}},a.cookie);
 assert.deepEqual(await get("/api/status",sales.cookie),{});
 console.log("HTTP compilado: MFA obligatorio sin datos antes de inscribir, cookie y no-store, TOTP reutilizado rechazado, aislamiento de sedes, revocación comprobada en status.");
}finally{if(server){server.kill();await closed;}rmSync(dir,{recursive:true,force:true,maxRetries:5});}
