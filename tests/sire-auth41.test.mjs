import test from 'node:test';
import assert from 'node:assert/strict';
import {parseAuth41,authenticate37} from '../lib/sire37.mjs';
const now=1700000000000,ruc='20987654326',creds={clientId:'mock-client',clientSecret:'simulated-secret',user:'mockuser',password:'simulated-password'};
test('Auth: duración acotada, Bearer insensible al caso, expiración opcional de cinco minutos',()=>{
 for(const token_type of ['Bearer','bearer','BEARER',' Bearer '])assert.deepEqual(parseAuth41({access_token:'mock.jwt.demo',token_type,expires_in:'3600'},now),{token:'mock.jwt.demo',expires:now+600000});
 assert.equal(parseAuth41({access_token:'mock.jwt.demo'},now).expires,now+300000);
 assert.equal(parseAuth41({access_token:'mock.jwt.demo',expires_in:30},now).expires,now+30000);
});
test('Auth: códigos precisos, no reflejan datos de SUNAT ni secretos',()=>{
 const cases=[
 [null,'AUTH-02'],['irreconocible','AUTH-02'],[{error:'simulated-secret',error_description:'simulated-password'},'AUTH-03'],
 [{unrecognized:'simulated-secret'},'AUTH-04'],[{access_token:null},'AUTH-05'],[{access_token:'x'.repeat(16001)},'AUTH-06'],
 [{access_token:'mock token\nsecret'},'AUTH-07'],[{access_token:'mock-token',token_type:'simulated-secret'},'AUTH-08'],
 ...[0,-1,'bad',true,null,[],{},'1e3'].map(expires_in=>[{access_token:'mock-token',expires_in},'AUTH-09'])
 ];
 for(const [response,code] of cases)assert.throws(()=>parseAuth41(response,now),e=>e.message.includes(code)&&!e.message.includes('simulated-secret')&&!e.message.includes('simulated-password')&&!e.message.includes('mock-token'));
});
test('Auth: respuestas HTTP, JSON no válido y OAuth conocido sin reflejar descripción',async()=>{
 const json=(body,status=200)=>Response.json(body,{status});
 await assert.rejects(authenticate37(async()=>new Response('<html>simulated-secret</html>'),ruc,creds),/AUTH-01/);
 await assert.rejects(authenticate37(async()=>json({error:'invalid_grant',error_description:creds.password},400),ruc,creds),e=>e.message.includes('HTTP 400')&&e.message.includes('invalid_grant')&&!e.message.includes(creds.password));
 await assert.rejects(authenticate37(async()=>json({error:creds.clientSecret,error_description:creds.password},400),ruc,creds),e=>e.message.includes('HTTP 400')&&!e.message.includes(creds.clientSecret)&&!e.message.includes(creds.password));
 await assert.rejects(authenticate37(async()=>json({error:'invalid_client',error_description:creds.password}),ruc,creds),e=>e.message.includes('AUTH-03')&&e.message.includes('invalid_client')&&!e.message.includes(creds.password));
});
