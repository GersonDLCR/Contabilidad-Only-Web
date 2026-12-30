import {randomBytes} from "node:crypto";
import {request} from "node:http";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { cpSync, existsSync, mkdtempSync, rmSync, symlinkSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

assert(existsSync(".next/BUILD_ID"), "Ejecuta npm run build primero");
for(const trace of [".next/server/app/api/route.js.nft.json",".next/server/app/api/status/route.js.nft.json",".next/next-server.js.nft.json"]){
 const files=JSON.parse(readFileSync(trace,"utf8")).files;
 assert(!files.some(f=>/(^|\/)(data|data-demo|demo-generada|demo-profesional-generada|evidencia-ui)\//.test(f)&&!f.includes("node_modules/")||/\.(key|mena|pem)$/.test(f)&&!f.includes("node_modules/")), "Archivos privados en traza: "+trace);
 if(trace.endsWith("/api/route.js.nft.json")){assert(files.some(f=>f.endsWith("/demo/professional/manifest.json")),"Manifiesto ficticio ausente");assert(files.some(f=>f.endsWith("/demo/professional/part-00.bin")),"Plantilla ficticia ausente");}
}
const dir = mkdtempSync(join(tmpdir(), "mena-"));
let server, closed;
try {
  for (const item of ["package.json", "public", ".next"]) {
    cpSync(item, join(dir, item), {
      recursive: true,
      filter: path => !["cache", "dev"].includes(path.split(/[\\/]/).pop()),
    });
  }
  symlinkSync(resolve("node_modules"), join(dir,"node_modules"), "junction");
  writeFileSync(join(dir,"test.key"),randomBytes(32),{mode:0o600});
  server = spawn(process.execPath,
    [resolve("node_modules/next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", "0"],
    { cwd: dir, stdio: ["ignore","pipe","inherit"], env: {...process.env, NO_COLOR:"1", MENA_KEY_FILE:join(dir,"test.key")} });
  closed = once(server,"close");
  let output = "";
  server.stdout.on("data", chunk => { output += chunk; });
  for (let i=0; i<300 && !output.includes("Ready") && server.exitCode === null; i++)
    await sleep(100);
  const url = output.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
  assert(url && output.includes("Ready"), output || "El servidor no inició");
  const get = (path, options) => fetch(url+path, { signal: AbortSignal.timeout(10000), ...options });
  const page=await get("/");assert.equal(page.status,200);assert.equal(page.headers.get("x-frame-options"),"DENY");assert.match(page.headers.get("content-security-policy"),/frame-ancestors/);
  const api = await get("/api");
  assert.equal(api.status, 200);
  assert.match(api.headers.get("cache-control"), /no-store/);
  assert.equal((await api.json()).setup, true);
  assert(existsSync(join(dir,"data","mena.sqlite")));
  assert.deepEqual(await (await get("/api/status")).json(), {});
  const rejected = await get("/api", {method:"POST", headers:{
    "content-type":"application/json", origin:"https://example.invalid"
  }, body:"{}"});
  assert.equal(rejected.status,403);
  assert.equal((await get("/api",{headers:{"sec-fetch-site":"cross-site"}})).status,403);
  assert.equal((await get("/api/status",{headers:{"sec-fetch-site":"cross-site"}})).status,403);
  assert.equal((await get("/api",{method:"POST",headers:{"content-type":"application/jsonx",origin:url},body:"{}"})).status,403);
  const same=await get("/api",{method:"POST",headers:{"content-type":"application/json",origin:url},body:"{}"});
  assert.equal(same.status,200);
  const foreignHost=await new Promise((ok,fail)=>{const r=request(url+"/api",{headers:{host:"untrusted.invalid"}},res=>{res.resume();ok(res.statusCode);});r.on("error",fail);r.end();});
  assert.equal(foreignHost,403);
  async function post(command,cookie="") {
    const res=await get("/api",{method:"POST",headers:{"content-type":"application/json",cookie},body:JSON.stringify(command)});
    const data=await res.json();
    assert.equal(res.status,200,data.error);
    return {data,cookie:res.headers.get("set-cookie")?.split(";")[0]};
  }
  const Clave="Prueba-temporal-123";
  await post({op:"setup",Clave});
  const admin=await post({op:"login",Usuario:"admin",Clave});
  const {me,db}=admin.data;
  await post({k:"user",sid:me.sid,site:me.site,version:db.version,
    data:{Nombre:"Usuario local",Usuario:"prueba",Rol:"Ventas",Clave,deny:["prod.export"],sites:[1]}},admin.cookie);
  const sales=await post({op:"login",Usuario:"prueba",Clave,nueva:"Cambio-temporal-123"});
  assert(sales.data.me.rights.prod.includes("read"));
  assert(!sales.data.me.rights.prod.includes("export"));
  assert.deepEqual(sales.data.me.events,[]);
  assert.deepEqual(sales.data.db.user,[]);
  const date=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Lima"}).format(new Date());
  const audit=await post({op:"audit54",sid:me.sid,site:me.site,data:{from:date,to:date,scope:"site"}},admin.cookie);assert(audit.data.audit.rows.length>0);
  const denied=await get("/api",{method:"POST",headers:{"content-type":"application/json",cookie:sales.cookie},body:JSON.stringify({op:"audit54",sid:sales.data.me.sid,site:sales.data.me.site,data:{from:date,to:date}})});assert.equal(denied.status,400);
  const status=await get("/api/status",{headers:{cookie:sales.cookie}});
  assert.equal((await status.json()).sid,sales.data.me.sid);
  console.log("HTTP: Ventas con lectura de productos, sin permiso de exportación ni historial administrativo.");
  for (const [body,status] of [["{",400],["x".repeat(1048577),413]]) {
    const res=await get("/api",{method:"POST",headers:{"content-type":"application/json"},body});
    assert.equal(res.status,status);
  }
  console.log("Inicio correcto, SQLite temporal, sesión anónima y rechazo de origen externo.");
} finally {
  if (server) {
    server.kill();
    await closed;
  }
  rmSync(dir,{recursive:true,force:true,maxRetries:5});
}
