import test from 'node:test';
import assert from 'node:assert/strict';
import {authenticate37,parseAuth41,createSire37} from '../lib/sire37.mjs';
const b64=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
const jwt=b64({alg:'RS256',typ:'JWT'})+'.'+b64({sub:'ficticio'})+'.'+Buffer.alloc(32,6).toString('base64url');
const creds={clientId:'fake-client',clientSecret:'fake-secret',user:'DEMO',password:'fake-pass'},ruc='20987654326';
const periods=[{numEjercicio:'2026',lisPeriodos:[{perTributario:'202611',codEstado:'1',desEstado:'Simulado'}]}];
test('AUTH-08: JWT de tipo no estándar requiere comprobación SUNAT; no cambiar esquemas de autenticación explícitos',()=>{
 for(const token_type of ['JWT','JWT Token','bearer jwt','otro-formato',null])assert.equal(parseAuth41({access_token:jwt,token_type,expires_in:3600}).probe,true);
 for(const token_type of ['Basic','DPoP','MAC','Digest'])assert.throws(()=>parseAuth41({access_token:jwt,token_type,expires_in:3600}),/AUTH-08/);
 assert.throws(()=>parseAuth41({access_token:'mock-token',token_type:'JWT',expires_in:3600}),/AUTH-08/);
 assert.throws(()=>parseAuth41({access_token:b64({alg:'none'})+'.'+b64({sub:'fake'})+'.'+Buffer.alloc(32).toString('base64url'),token_type:'JWT',expires_in:3600}),/AUTH-08/);
});
test('AUTH-08: sólo se habilita sesión tras lectura de periodos válida con Bearer, no se devuelve el token',async t=>{
 const calls=[],ctx={sid:'mock-sid',site:1,ruc,isolated:true},s=createSire37(async(url,opts)=>{
  calls.push(url);if(url.includes('oauth2'))return Response.json({access_token:jwt,token_type:'JWT',expires_in:3600});
  assert.equal(opts.headers.Authorization,'Bearer '+jwt);assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');
  assert.match(url,/^https:\/\/api-sire\.sunat\.gob\.pe\//);return Response.json(periods);
 });
 t.after(()=>s.purge(ctx.sid));const result=await s.run(ctx,{op:'connect',data:creds});
 assert.equal(result.connected,true);assert.equal(result.verifiedBook,'RCE');assert.equal(result.periods[0].period,'2026-11');assert(!JSON.stringify(result).includes(jwt));assert.equal(calls.length,2);assert(!Object.hasOwn(s.status(ctx),'periods'));
});
test('AUTH-08: rechazo de token en consulta, formatos inesperados, alternativa RVIE con permiso',async()=>{
 const auth=()=>Response.json({access_token:jwt,token_type:'JWT',expires_in:3600});
 for(const [body,status,code] of [[{},401,'AUTH-10'],[{},403,'AUTH-10'],[{},500,'AUTH-11'],[{error:'secret'},200,'AUTH-12']]){
  await assert.rejects(authenticate37(async url=>url.includes('oauth2')?auth():Response.json(body,{status}),ruc,creds),e=>e.message.includes(code)&&!e.message.includes(jwt)&&!e.message.includes('secret'));
 }
 const ok=await authenticate37(async url=>url.includes('oauth2')?auth():url.includes('080000')?Response.json({},{status:403}):Response.json(periods),ruc,creds);
 assert.equal(ok.verifiedBook,'RVIE');assert.equal(ok.initialPeriods[0].period,'2026-11');
});
