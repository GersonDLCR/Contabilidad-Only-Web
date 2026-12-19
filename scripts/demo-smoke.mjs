import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {cpSync,existsSync,mkdtempSync,rmSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {restorePlain} from '../lib/db-maintenance.mjs';
assert(existsSync('.next/BUILD_ID'),'Ejecuta npm run build primero');
const dir=mkdtempSync(join(tmpdir(),'mena-demo-http-'));let server,closed;
try{
 for(const item of ['package.json','public','.next'])cpSync(item,join(dir,item),{recursive:true,filter:path=>!['cache','dev'].includes(path.split(/[\\/]/).pop())});
 symlinkSync(resolve('node_modules'),join(dir,'node_modules'),'junction');
 restorePlain('demo/mena.sqlite',join(dir,'data'));
 server=spawn(process.execPath,[resolve('node_modules/next/dist/bin/next'),'start','-H','127.0.0.1','-p','0'],{cwd:dir,stdio:['ignore','pipe','inherit'],env:{...process.env,NO_COLOR:'1'}});
 closed=once(server,'close');let output='';server.stdout.on('data',chunk=>output+=chunk);
 for(let i=0;i<300&&!output.includes('Ready')&&server.exitCode===null;i++)await sleep(100);
 const url=output.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];assert(url&&output.includes('Ready'),output);
 const response=await fetch(url+'/');assert.equal(response.status,200);
 const login=await fetch(url+'/api',{method:'POST',headers:{'content-type':'application/json',origin:url},body:JSON.stringify({op:'login',Usuario:'admin',Clave:'Mena-Demo-2026!'})});
 assert.equal(login.status,200);const auth=await login.json();assert.equal(auth.me.places.length,4);
 const cookie=login.headers.get('set-cookie')?.split(';')[0];assert(cookie);
 const found=[];
 for(const place of auth.me.places){
  const r=await fetch(url+'/api',{method:'POST',headers:{'content-type':'application/json',origin:url,cookie},body:JSON.stringify({op:'switch',site:auth.me.site,sid:auth.me.sid,version:auth.db.version,data:{site:place.id}})});
  assert.equal(r.status,200);const state=await r.json();assert.equal(state.me.site,place.id);assert(state.db.pac.length>=48);assert(state.db.sale.length>=72);found.push({site:place.id,pac:state.db.pac.length,sale:state.db.sale.length});auth.me=state.me;auth.db=state.db;
 }
 console.log('HTTP demo ampliada, 4 sedes:',JSON.stringify(found));
}finally{if(server){server.kill();await closed;}rmSync(dir,{recursive:true,force:true,maxRetries:5});}
