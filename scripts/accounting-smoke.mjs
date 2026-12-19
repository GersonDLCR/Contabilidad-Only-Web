import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {cpSync,existsSync,mkdtempSync,rmSync,symlinkSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {setTimeout as sleep} from "node:timers/promises";
import {restorePlain} from "../lib/db-maintenance.mjs";
import {today} from "../lib/catalog.mjs";
assert(existsSync(".next/BUILD_ID"),"Ejecuta npm run build");
const dir=mkdtempSync(join(tmpdir(),"mena-f304-http-"));let server,closed;
try{
 for(const name of ["package.json","public",".next"])cpSync(name,join(dir,name),{recursive:true,filter:p=>!["cache","dev"].includes(p.split(/[\\/]/).pop())});
 symlinkSync(resolve("node_modules"),join(dir,"node_modules"),"junction");restorePlain("demo/mena.sqlite",join(dir,"data"));
 server=spawn(process.execPath,[resolve("node_modules/next/dist/bin/next"),"start","-H","127.0.0.1","-p","0"],{cwd:dir,stdio:["ignore","pipe","inherit"],env:{...process.env,MENA_MODE:"demo",NO_COLOR:"1"}});
 closed=once(server,"close");let out="";server.stdout.on("data",c=>out+=c);
 for(let i=0;i<300&&!out.includes("Ready")&&server.exitCode===null;i++)await sleep(100);
 const url=out.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];assert(url&&out.includes("Ready"),out);
 async function post(cmd,cookie="",status=200){
  const r=await fetch(url+"/api",{method:"POST",headers:{"content-type":"application/json",origin:url,cookie},body:JSON.stringify(cmd)});
  const body=await r.json();assert.equal(r.status,status,body.error);assert.match(r.headers.get("cache-control"),/no-store/);
  return {body,cookie:r.headers.get("set-cookie")?.split(";")[0]};
 }
 const admin=await post({op:"login",Usuario:"admin",Clave:"Mena-Demo-2026!"});
 const sale=await post({op:"login",Usuario:"demo1-1",Clave:"Mena-Temporal-2026!",nueva:"Prueba-HTTP-F304!"});
 const proof={k:"rates",op:"bcrpPreview23",data:{Fecha:process.argv[2]||"2026-12-16"}};
 await post({...proof,sid:sale.body.me.sid,site:sale.body.me.site},sale.cookie,403);
 const base={sid:admin.body.me.sid,site:admin.body.me.site,version:admin.body.db.version};
 const audit=await post({...base,op:"auditFx23",data:{Fecha:today()}},admin.cookie);
 assert(audit.body.audit.rows.length>=2);
 const preview=await post({...base,...proof},admin.cookie);
 const expected=preview.body.rows.map(x=>x.Cambio);assert(expected.length===2);
 const imp={...base,k:"rates",op:"bcrpImport23",requestId:"smoke-f304-bcrp-0001",data:{Fecha:proof.data.Fecha,previewId:preview.body.previewId,expected}};
 await post({...imp,data:{...imp.data,expected:["9","9"]}},admin.cookie,409);
 const done=await post(imp,admin.cookie);
 assert(done.body.db.rates.filter(r=>r.Fecha===proof.data.Fecha&&r.Fuente.startsWith("BCRPData")).length===2);
 const replay=await post(imp,admin.cookie);assert(replay.body.duplicate);assert.equal(replay.body.db.rates.length,done.body.db.rates.length);
 console.log("HTTP: permiso de ventas rechazado, auxiliar USD",audit.body.audit.rows.length,"documentos, BCRPData",JSON.stringify(preview.body.rows),"; confirmación divergente rechazada, registro y repetición con misma clave sin duplicación.");
}finally{if(server){server.kill();await closed;}rmSync(dir,{recursive:true,force:true,maxRetries:5});}
