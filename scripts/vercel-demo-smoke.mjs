import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {request} from 'node:http';
import {mkdtempSync,rmSync,cpSync,symlinkSync,existsSync,writeFileSync,readFileSync,readdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as sleep} from 'node:timers/promises';
import {randomBytes,randomUUID} from 'node:crypto';
const dir=mkdtempSync(join(tmpdir(),'mena-hosted-test-'));
const any=process.env.MENA_TEST_SIRE_OPTIN==='any',optIn=any||process.env.MENA_TEST_SIRE_OPTIN==='1',testRuc='20987654326';
const key=randomBytes(32).toString('hex'),domain='demo.example.test',origin='https://'+domain;
let server,closed;
try{
 for(const item of ['package.json','public','.next','demo'])cpSync(item,join(dir,item),{recursive:true,filter:p=>!['cache','dev'].includes(p.split(/[\\/]/).pop())});
 symlinkSync(resolve('node_modules'),join(dir,'node_modules'),'junction');
 const preload=join(dir,'sunat-mock.mjs');
 // Test-only process preload; no mock switch or endpoint is included in the application.
 if(any)writeFileSync(preload,`const orig=globalThis.fetch;globalThis.fetch=async(input,options={})=>{const u=new URL(typeof input==="string"?input:input.url||input.href);if(u.hostname==="api-seguridad.sunat.gob.pe"){const b=new URLSearchParams(options.body);if(b.get("client_id")!=="mock-client-40"||b.get("client_secret")!=="mock-secret-40"||b.get("password")!=="mock-sol-40"||!["20987654326mockuser","20999999990mockuser"].includes(b.get("username")))return Response.json({cod:401},{status:401});return Response.json({access_token:"mock-token-"+b.get("username").slice(0,11),expires_in:300,token_type:"Bearer"});}if(u.hostname==="api-sire.sunat.gob.pe"){const a=new Headers(options.headers).get("Authorization");if(!["Bearer mock-token-20987654326","Bearer mock-token-20999999990"].includes(a))return Response.json({cod:403},{status:403});if(u.pathname.endsWith("/periodos"))return Response.json([{numEjercicio:"2026",lisPeriodos:[{perTributario:a.endsWith("26")?"202611":"202610",codEstado:"1",desEstado:"SIMULADO"}]}]);return Response.json({cod:404},{status:404});}return orig(input,options);};`);
 server=spawn(process.execPath,[...(any?['--import',preload]:[]),resolve('node_modules/next/dist/bin/next'),'start','-H','127.0.0.1','-p','0'],{cwd:dir,env:{...process.env,VERCEL:'1',MENA_MODE:'demo',MENA_DEMO_ORIGIN:origin,MENA_DEMO_ACCESS_KEY:key,MENA_SIRE_READONLY:optIn?'1':'0',MENA_SIRE_READONLY_RUC:optIn&&!any?testRuc:'',TMPDIR:dir,NO_COLOR:'1'},stdio:['ignore','pipe','inherit']});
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
 const notifyCmd={op:'notifications41',sid:aa.body.me.sid,site:aa.body.me.site,data:{filter:'all'}};
 const inbox=await call('/api',notifyCmd,auth);assert.equal(inbox.status,200,JSON.stringify(inbox.body).slice(0,300));assert(inbox.body.notifications.summary.total>0);
 const diagCmd={op:"diagnostic42",sid:aa.body.me.sid,site:aa.body.me.site};
 const diagnostic=await call("/api",diagCmd,auth);assert.equal(diagnostic.status,200,JSON.stringify(diagnostic.body).slice(0,350));assert(diagnostic.body.diagnostic.basic&&diagnostic.body.diagnostic.hosted&&diagnostic.body.diagnostic.rows.length>=8);
 const cpeId=aa.body.db.SobresFiscales19[0].doc,cpeCmd={op:"cpe43",sid:aa.body.me.sid,site:aa.body.me.site,data:{action:"validate",id:cpeId}};
 const cpe=await call("/api",cpeCmd,auth);assert.equal(cpe.status,200,JSON.stringify(cpe.body).slice(0,500));assert(cpe.body.validation.integrity);
 const cpeZip=await call("/api",{...cpeCmd,data:{...cpeCmd.data,action:"package"}},auth);assert.equal(cpeZip.status,200);assert.equal(cpeZip.body.download.mime,"application/zip");assert(Buffer.from(cpeZip.body.download.content,"base64").subarray(0,4).equals(Buffer.from("504b0304","hex")));
 const firstAlert=inbox.body.notifications.rows[0];assert(firstAlert&&!firstAlert.read);
 const readAlert=await call('/api',{...notifyCmd,data:{...notifyCmd.data,action:'read',id:firstAlert.id,fingerprint:firstAlert.fingerprint}},auth);assert.equal(readAlert.status,200);assert(readAlert.body.notifications.rows.find(x=>x.id===firstAlert.id).read);
 const reportDay=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Lima',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const analytics={op:'report22',sid:aa.body.me.sid,site:aa.body.me.site,data:{kind:'overview',from:reportDay.slice(0,7)+'-01',to:reportDay,scope:'company'}};
 const panel=await call('/api',analytics,auth);assert.equal(panel.status,200,JSON.stringify(panel.body).slice(0,250));assert(panel.body.report.kpis.length>=8);assert(panel.body.report.sections.some(s=>s.title==='Morosidad actual por sede'));
 const sheet=await call('/api',{...analytics,data:{...analytics.data,format:'xlsx'}},auth);assert.equal(sheet.status,200);assert(Buffer.from(sheet.body.download.content,'base64').subarray(0,2).toString()==='PK');
 console.log('Panel gerencial HTTP y exportación XLSX autenticados.');
 assert.equal((await call('/api?status=1',undefined,auth)).body.sid,aa.body.me.sid);
 assert.deepEqual((await call('/api?status=1',undefined,cb+'; '+sa)).body,{});
 const company=aa.body.me.places[0].company,oldName=aa.body.me.places[0].Nombre;
 const rename=await call('/api',{op:'rename',sid:aa.body.me.sid,site:aa.body.me.site,version:aa.body.db.version,data:{company,name:'Demo aislada HTTP'}},auth);
 assert.equal(rename.status,200,JSON.stringify(rename.body).slice(0,300));
 const bb=await login(cb);assert.equal(bb.body.me.places[0].Nombre,oldName);
 const secondAuth=cb+'; '+getCookie(bb,'mena');const otherInbox=await call('/api',{...notifyCmd,sid:bb.body.me.sid,site:bb.body.me.site},secondAuth);assert(otherInbox.body.notifications.rows.some(x=>x.id===firstAlert.id&&!x.read));
 const deniedCpe=await call("/api",cpeCmd,secondAuth);assert(!deniedCpe.body.validation);console.log("Expediente fiscal local, paquete ZIP HTTP y aislamiento.");
 const deniedDiag=await call("/api",diagCmd,secondAuth);assert(!deniedDiag.body.diagnostic);console.log("Diagnóstico de sede HTTP autenticado y aislado.");
 const forbiddenInbox=await call('/api',notifyCmd,secondAuth);assert(!forbiddenInbox.body.notifications);
 console.log('Centro de notificaciones HTTP: lectura y aislamiento entre demos.');
 const denied=await call('/api',analytics,cb+'; '+getCookie(bb,'mena'));assert(!denied.body.report&&!denied.body.download,'No debe consultar otra sesión');
 assert.equal((await call('/api',undefined,auth)).body.me.places[0].Nombre,'Demo aislada HTTP');
 const sireCmd={op:'sire37',k:'sire',sid:aa.body.me.sid,site:aa.body.me.site,binding:randomUUID()};
 assert.equal(aa.body.me.sireReadonly39,optIn);assert.equal(aa.body.me.sireAny40,any);
 assert(!Object.hasOwn(aa.body.me,'sireRuc39'));
 if(optIn){
  const status=await call('/api',{...sireCmd,action:'status'},auth);assert.equal(status.status,200);assert.equal(status.body.connected,false);
  assert.equal((await call('/api',{...sireCmd,action:'connect',data:{ruc:'20999999990',confirmed:true}},auth)).status,any?400:403);
  assert.equal((await call('/api',{...sireCmd,action:'connect',data:{ruc:'20123456789',confirmed:true}},auth)).status,403);
  assert.equal((await call('/api',{...sireCmd,binding:'bogus',action:'connect',data:{ruc:testRuc,confirmed:true}},auth)).status,403);
  assert.equal((await call('/api',{...sireCmd,action:'connect',data:{ruc:testRuc,confirmed:false}},auth)).status,403);
  // Missing API credentials rejected before any outbound call.
  const invalid=await call('/api',{...sireCmd,action:'connect',data:{ruc:testRuc,confirmed:true}},auth);assert.equal(invalid.status,400);
  assert.equal((await call('/api',{...sireCmd,action:'status'},cb+'; '+sa)).status,403);
  assert.equal((await call('/api',{...sireCmd,action:'disconnect'},auth)).body.connected,false);
  if(any){
   const credentials={confirmed:true,clientId:'mock-client-40',clientSecret:'mock-secret-40',user:'mockuser',password:'mock-sol-40'};
   const connected=await call('/api',{...sireCmd,action:'connect',data:{...credentials,ruc:testRuc}},auth);assert.equal(connected.status,200,JSON.stringify(connected.body));assert.equal(connected.body.ruc,testRuc);
   const otherAuth=cb+'; '+getCookie(bb,'mena'),otherCmd={...sireCmd,sid:bb.body.me.sid,site:bb.body.me.site,binding:randomUUID()};
   const other=await call('/api',{...otherCmd,action:'connect',data:{...credentials,ruc:'20999999990'}},otherAuth);assert.equal(other.status,200,JSON.stringify(other.body));assert.equal(other.body.ruc,'20999999990');
   for(const kind of ['RCE','RVIE']){
    const x=await call('/api',{...sireCmd,action:'periods',data:{kind,ruc:'20999999990'}},auth);assert.equal(x.status,200,JSON.stringify(x.body));assert.equal(x.body.periods[0].period,'2026-11');
   }
   const y=await call('/api',{...otherCmd,action:'periods',data:{kind:'RCE'}},otherAuth);assert.equal(y.body.periods[0].period,'2026-10');
   const stale={...sireCmd,binding:randomUUID()};
   assert.equal((await call('/api',{...stale,action:'status'},auth)).body.connected,false);
   assert.equal((await call('/api',{...stale,action:'disconnect'},auth)).body.connected,false);
   assert.equal((await call('/api',{...sireCmd,action:'status'},auth)).body.connected,true);
   assert.equal((await call('/api',{...sireCmd,action:'disconnect'},auth)).body.connected,false);
   assert.equal((await call('/api',{...otherCmd,action:'status'},otherAuth)).body.connected,true);
   assert.equal((await call('/api?status=1',undefined,auth)).body.sid,aa.body.me.sid);
   for(const demoId of readdirSync(join(dir,'mena-vercel-demo-v1')))for(const file of readdirSync(join(dir,'mena-vercel-demo-v1',demoId)).filter(f=>f.includes('sqlite'))){
    const bytes=readFileSync(join(dir,'mena-vercel-demo-v1',demoId,file));
    for(const secret of ['mock-secret-40','mock-sol-40','mockuser','mock-token-'])assert(!bytes.includes(secret),'no persistir credenciales');
   }
  }
 }else assert.equal((await call('/api',{...sireCmd,action:'connect'},auth)).status,403);
 assert.equal((await call('/api',{op:'demoReset'},auth)).body.demoGate,true);
 assert.equal((await call('/api',undefined,auth)).body.demoGate,true);
 assert.equal((await call('/api',undefined,cb)).body.hostedDemo,true);
 assert(!existsSync(join(dir,'data','mena.sqlite')));
 console.log('Demo HTTP: dominio/origen, clave, dos copias aisladas, login, sesión, SIRE '+(optIn?(any?'multi-RUC con transporte simulado aislado, sin red real':'RUC fijo aislado sin red'):'bloqueado')+', reset y ausencia de base local verificados.');
}finally{if(server){server.kill();await closed;}rmSync(dir,{recursive:true,force:true,maxRetries:5});}
