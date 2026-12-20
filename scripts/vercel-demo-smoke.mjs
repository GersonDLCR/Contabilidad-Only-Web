import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {request} from 'node:http';
import {mkdtempSync,rmSync,cpSync,symlinkSync,existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as sleep} from 'node:timers/promises';
import {randomBytes} from 'node:crypto';
const dir=mkdtempSync(join(tmpdir(),'mena-hosted-test-'));
const optIn=process.env.MENA_TEST_SIRE_OPTIN==='1',testRuc='20987654326';
const key=randomBytes(32).toString('hex'),domain='demo.example.test',origin='https://'+domain;
let server,closed;
try{
 for(const item of ['package.json','public','.next','demo'])cpSync(item,join(dir,item),{recursive:true,filter:p=>!['cache','dev'].includes(p.split(/[\\/]/).pop())});
 symlinkSync(resolve('node_modules'),join(dir,'node_modules'),'junction');
 server=spawn(process.execPath,[resolve('node_modules/next/dist/bin/next'),'start','-H','127.0.0.1','-p','0'],{cwd:dir,env:{...process.env,VERCEL:'1',MENA_MODE:'demo',MENA_DEMO_ORIGIN:origin,MENA_DEMO_ACCESS_KEY:key,MENA_SIRE_READONLY:optIn?'1':'0',MENA_SIRE_READONLY_RUC:optIn?testRuc:'',TMPDIR:dir,NO_COLOR:'1'},stdio:['ignore','pipe','inherit']});
 closed=once(server,'close');let output='';server.stdout.on('data',chunk=>output+=chunk);
 for(let i=0;i<300&&!output.includes('Ready')&&server.exitCode===null;i++)await sleep(100);
 const url=output.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];assert(url,output);
 function call(path='/api',body,cookies='',override={}){
  return new Promise((ok,fail)=>{const content=body?JSON.stringify(body):undefined;const req=request(url+path,{method:body?'POST':'GET',headers:{host:domain,'x-forwarded-proto':'https',cookie:cookies,...(body?{origin,'content-type':'application/json','content-length':Buffer.byteLength(content)}:{}),...override}},res=>{let data='';res.on('data',x=>data+=x);res.on('end',()=>ok({status:res.statusCode,body:JSON.parse(data),cookies:res.headers['set-cookie']||[],headers:res.headers}));});req.on('error',fail);req.end(content);});
 }
 const getCookie=(res,name)=>res.cookies.find(x=>x.startsWith(name+'='))?.split(';')[0];
 assert.equal((await call('/api',undefined,'',{host:'bad.test'})).status,403);
 assert.equal((await call()).body.demoGate,true);
 assert.equal((await call('/api',{op:'demoStart',Clave:key},'',{origin:'https://bad.test'})).status,403);
 assert.equal((await call('/api',{op:'demoStart',Clave:'wrong'})).status,401);
 assert.equal((await call('/api',{op:'login',Usuario:'admin',Clave:'Mena-Demo-2026!'})).status,409);
 const a=await call('/api',{op:'demoStart',Clave:key});assert.equal(a.status,200,JSON.stringify(a.body));
 const ca=getCookie(a,'mena_demo');assert(ca);assert(a.cookies.some(x=>x.includes('Secure')&&x.includes('HttpOnly')));
 const b=await call('/api',{op:'demoStart',Clave:key});const cb=getCookie(b,'mena_demo');assert(cb&&cb!==ca);
 const login=async(c)=>call('/api',{op:'login',Usuario:'admin',Clave:'Mena-Demo-2026!'},c);
 const aa=await login(ca);assert.equal(aa.status,200,JSON.stringify(aa.body).slice(0,500));assert(aa.body.me?.hostedDemo);assert(aa.body.db.prod.length>0);assert(aa.body.me.places.length>=4);console.log("Demo productos sede:",aa.body.db.prod.length,"respuesta bytes:",Buffer.byteLength(JSON.stringify(aa.body)));
 const sa=getCookie(aa,'mena');assert(sa);
 const auth=ca+'; '+sa;
 assert.equal((await call('/api?status=1',undefined,auth)).body.sid,aa.body.me.sid);
 assert.deepEqual((await call('/api?status=1',undefined,cb+'; '+sa)).body,{});
 const company=aa.body.me.places[0].company,oldName=aa.body.me.places[0].Nombre;
 const rename=await call('/api',{op:'rename',sid:aa.body.me.sid,site:aa.body.me.site,version:aa.body.db.version,data:{company,name:'Demo aislada HTTP'}},auth);
 assert.equal(rename.status,200,JSON.stringify(rename.body).slice(0,300));
 const bb=await login(cb);assert.equal(bb.body.me.places[0].Nombre,oldName);
 assert.equal((await call('/api',undefined,auth)).body.me.places[0].Nombre,'Demo aislada HTTP');
 const sireCmd={op:'sire37',k:'sire',sid:aa.body.me.sid,site:aa.body.me.site};
 assert.equal(aa.body.me.sireReadonly39,optIn);
 assert(!Object.hasOwn(aa.body.me,'sireRuc39'));
 if(optIn){
  const status=await call('/api',{...sireCmd,action:'status'},auth);assert.equal(status.status,200);assert.equal(status.body.connected,false);
  assert.equal((await call('/api',{...sireCmd,action:'connect',data:{ruc:'20999999990',confirmed:true}},auth)).status,403);
  assert.equal((await call('/api',{...sireCmd,action:'connect',data:{ruc:testRuc,confirmed:false}},auth)).status,403);
  // Missing API credentials rejected before any outbound call.
  const invalid=await call('/api',{...sireCmd,action:'connect',data:{ruc:testRuc,confirmed:true}},auth);assert.equal(invalid.status,400);
  assert.equal((await call('/api',{...sireCmd,action:'status'},cb+'; '+sa)).status,403);
  assert.equal((await call('/api',{...sireCmd,action:'disconnect'},auth)).body.connected,false);
 }else assert.equal((await call('/api',{...sireCmd,action:'connect'},auth)).status,403);
 assert.equal((await call('/api',{op:'demoReset'},auth)).body.demoGate,true);
 assert.equal((await call('/api',undefined,auth)).body.demoGate,true);
 assert.equal((await call('/api',undefined,cb)).body.hostedDemo,true);
 assert(!existsSync(join(dir,'data','mena.sqlite')));
 console.log('Demo HTTP: dominio/origen, clave, dos copias aisladas, login, sesión, SIRE '+(optIn?'opt-in aislado sin red':'bloqueado')+', reset y ausencia de base local verificados.');
}finally{if(server){server.kill();await closed;}rmSync(dir,{recursive:true,force:true,maxRetries:5});}
