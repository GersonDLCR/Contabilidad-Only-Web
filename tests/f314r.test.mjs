import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {demoSirePolicy40,permitSireRuc40} from '../lib/hosted-demo.mjs';
import {createSire37} from '../lib/sire37.mjs';
import {demoGroups40,demoPortal40,demoDocument40} from '../lib/sire-demo40.mjs';
const first='20987654326',second='20999999990';
test('F3-14-R: opt-in apagado, multi-RUC auténtico o restricción privada opcional',()=>{
 const names=['VERCEL','MENA_MODE','MENA_DEMO_ACCESS_KEY','MENA_DEMO_ORIGIN','MENA_SIRE_READONLY','MENA_SIRE_READONLY_RUC'],before=Object.fromEntries(names.map(n=>[n,process.env[n]]));
 try{
  Object.assign(process.env,{VERCEL:'1',MENA_MODE:'demo',MENA_DEMO_ACCESS_KEY:'x'.repeat(64),MENA_DEMO_ORIGIN:'https://demo.example.test',MENA_SIRE_READONLY:'0'});
  delete process.env.MENA_SIRE_READONLY_RUC;assert.equal(demoSirePolicy40(),null);
  process.env.MENA_SIRE_READONLY='1';const policy=demoSirePolicy40();assert.deepEqual(policy,{fixed:null});
  assert(permitSireRuc40(policy,first));assert(permitSireRuc40(policy,second));assert(!permitSireRuc40(policy,'20123456789'));assert(!permitSireRuc40(policy,first+'x'));
  process.env.MENA_SIRE_READONLY_RUC=first;assert(permitSireRuc40(demoSirePolicy40(),first));assert(!permitSireRuc40(demoSirePolicy40(),second));
  process.env.MENA_SIRE_READONLY_RUC='bad';assert.equal(demoSirePolicy40(),null);
 }finally{for(const n of names){if(before[n]===undefined)delete process.env[n];else process.env[n]=before[n];}}
});
test('F3-14-R: dos contribuyentes con tokens independientes, vínculo de pestaña, ambos libros y cierre',async t=>{
 const creds={clientId:'client-ficticio',clientSecret:'secret-ficticio',user:'usuarioPrueba',password:'clave-ficticia'},seen=[];
 const server=createSire37(async(url,opts)=>{
  if(url.includes('oauth2')){const user=opts.body.get('username');seen.push(user);return Response.json({access_token:'token-'+user.slice(0,11),expires_in:300});}
  seen.push(opts.headers.Authorization);
  assert.match(url,/\/periodos$/);return Response.json([{numEjercicio:'2026',lisPeriodos:[{perTributario:'202611',codEstado:'1',desEstado:'Ejemplo'}]}]);
 });
 const ctx=(sid,ruc)=>({sid,ruc,site:1,binding:randomUUID(),isolated:true});const a=ctx('s1',first),b=ctx('s2',second);t.after(()=>{server.purge(a.sid);server.purge(b.sid)});
 assert.equal((await server.run(a,{op:'connect',data:creds})).ruc,first);
 assert.equal((await server.run(b,{op:'connect',data:creds})).ruc,second);
 assert.equal(server.boundRuc(a.sid,a.site,a.binding),first);assert.equal(server.boundRuc(b.sid,b.site,b.binding),second);assert.equal(server.boundRuc(a.sid,a.site,b.binding),null);
 for(const kind of ['RCE','RVIE'])assert.equal((await server.run(a,{op:'periods',data:{kind}})).periods[0].period,'2026-11');
 await server.run(b,{op:'periods',data:{kind:'RCE'}});
 assert.deepEqual(seen,[first+creds.user,second+creds.user,'Bearer token-'+first,'Bearer token-'+first,'Bearer token-'+second]);
 await server.run(a,{op:'disconnect'});assert.equal(server.boundRuc(a.sid,a.site,a.binding),null);assert.equal(server.boundRuc(b.sid,b.site,b.binding),second);
 const next=ctx(b.sid,first);await server.run(next,{op:'connect',data:creds});assert.equal(server.boundRuc(b.sid,b.site,b.binding),null);assert.equal(server.boundRuc(next.sid,next.site,next.binding),first);
});
test('F3-14-R: muestras de todos los servicios exclusivamente ficticias y descargables',()=>{
 const rows=demoPortal40('2026-11');assert.equal(rows.length,14);assert.deepEqual([...new Set(rows.map(r=>r.group))],demoGroups40);
 for(const row of rows){const doc=demoDocument40(row);assert.match(doc.name,/DEMO-.*SIN-VALOR/);assert.match(doc.text,/SIMULACI[ÓO]N MENA/);assert(!doc.text.includes(first));assert(!doc.text.includes(second));}
 assert.deepEqual(demoPortal40('bad'),[]);assert.throws(()=>demoDocument40({id:'real'}));
});
