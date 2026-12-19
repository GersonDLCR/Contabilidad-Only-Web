import {enroll,validate,otp} from "../lib/factors.mjs";
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {demoConfig,demoOrigin,checkDemoKey} from '../lib/hosted-demo.mjs';
import {localOrigin} from '../lib/local-http.mjs';
import {demoSireText36,table36,normalize36} from '../lib/sire36.mjs';
test('Vercel demo requiere dominio HTTPS y clave, rechaza real y host ajeno',()=>{
 const env={...process.env};
 const req=(host,proto='https:')=>({headers:new Headers({host}),nextUrl:{protocol:proto}});
 try{
  process.env.VERCEL='1';process.env.MENA_DEMO_ACCESS_KEY='a'.repeat(64);process.env.MENA_DEMO_ORIGIN='https://demo.example.test';process.env.MENA_MODE='demo';
  assert(demoConfig());assert.equal(demoOrigin(req('demo.example.test')),'https://demo.example.test');
  assert.equal(localOrigin(req('localhost:3000')),null);assert.equal(demoOrigin(req('demo.example.test','http:')),null);
  assert(!checkDemoKey('bad'));assert(checkDemoKey('a'.repeat(64)));
  const seed='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567',now=3000000;
  const [secret,last]=enroll('demo',seed,otp(seed,100),now);
  assert.equal(validate({uid:'demo',secret,last},otp(seed,101),now+30000),101);
  process.env.MENA_MODE='real';assert.equal(demoConfig(),null);
  process.env.MENA_MODE='demo';delete process.env.MENA_DEMO_ACCESS_KEY;assert.equal(demoConfig(),null);
 }finally{for(const k of ['VERCEL','MENA_DEMO_ACCESS_KEY','MENA_DEMO_ORIGIN','MENA_MODE']){if(env[k]===undefined)delete process.env[k];else process.env[k]=env[k];}}
});
test('propuesta ficticia RCE y RVIE es conciliable sin conexión ni claves',()=>{
 for(const kind of ['RCE','RVIE']){
  const opts={ruc:'20999999990',period:'2026-12',kind};
  const tab=table36(demoSireText36({sire:[]},kind,opts.period,opts.ruc));
  const rows=normalize36(tab,tab.mapping,opts);
  assert.equal(rows.length,1);assert.equal(rows[0].total,11800);
 }
});
