import test from 'node:test';
import assert from 'node:assert/strict';
import {crc32,deflateRawSync} from 'node:zlib';
import {proposalUrl37,ticketUrl37,reportUrl37,authenticate37,readTicket37,unzip37,createSire37} from '../lib/sire37.mjs';
const ctx={sid:'session-ficticia',site:1,ruc:'20999999990'},period='2026-11',ticket='202600000001';
const creds={clientId:'test-client',clientSecret:'secreto-simulado',user:'DEMO',password:'clave-simulada'};
const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'Content-Type':'application/json'}});
const ticketResponse={registros:[{perTributario:'202611',numTicket:ticket,codEstadoProceso:'06',codProceso:'10',archivoReporte:[{nomArchivoReporte:'propuesta.zip',codTipoAchivoReporte:'01'}]}]};
function zip(name,text){
 const file=Buffer.from(text),raw=deflateRawSync(file),n=Buffer.from(name),local=Buffer.alloc(30),central=Buffer.alloc(46),end=Buffer.alloc(22);
 local.writeUInt32LE(0x04034b50);local.writeUInt16LE(20,4);local.writeUInt16LE(8,8);local.writeUInt32LE(crc32(file),14);local.writeUInt32LE(raw.length,18);local.writeUInt32LE(file.length,22);local.writeUInt16LE(n.length,26);
 central.writeUInt32LE(0x02014b50);central.writeUInt16LE(20,4);central.writeUInt16LE(20,6);central.writeUInt16LE(8,10);central.writeUInt32LE(crc32(file),16);central.writeUInt32LE(raw.length,20);central.writeUInt32LE(file.length,24);central.writeUInt16LE(n.length,28);
 end.writeUInt32LE(0x06054b50);end.writeUInt16LE(1,8);end.writeUInt16LE(1,10);end.writeUInt32LE(central.length+n.length,12);end.writeUInt32LE(local.length+n.length+raw.length,16);
 return Buffer.concat([local,n,raw,central,n,end]);
}
test('SIRE 37 · rutas y parámetros documentados RCE v29/RVIE v32',()=>{
 let u=new URL(proposalUrl37('RCE',period));assert.equal(u.hostname,'api-sire.sunat.gob.pe');assert.match(u.pathname,/rce\/propuesta\/web\/propuesta\/202611\/exportacioncomprobantepropuesta$/);assert.equal(u.searchParams.get('codOrigenEnvio'),'2');
 u=new URL(proposalUrl37('RVIE',period));assert.match(u.pathname,/rvie\/propuesta\/web\/propuesta\/202611\/exportapropuesta$/);
 assert.equal(new URL(ticketUrl37('RCE',period,ticket)).searchParams.get('codLibro'),'080000');assert.equal(new URL(ticketUrl37('RVIE',period,ticket)).searchParams.get('codLibro'),'140000');
 assert.throws(()=>proposalUrl37('https://evil.example',period));assert.throws(()=>proposalUrl37('RCE','2026-99'));
 const report=new URL(reportUrl37({kind:'RCE',period,ticket,process:'10'},{name:'propuesta.zip',type:'01'}));assert.equal(report.searchParams.get('numTicket'),ticket);
});
test('SIRE 37 · OAuth con credenciales transitorias y errores sin secretos',async()=>{
 const fake=async(url,opts)=>{assert.equal(url,'https://api-seguridad.sunat.gob.pe/v1/clientessol/test-client/oauth2/token/');assert.equal(opts.redirect,'error');assert.equal(opts.body.get('username'),ctx.ruc+creds.user);assert.equal(opts.body.get('password'),creds.password);assert.equal(opts.body.get('scope'),'https://api-sire.sunat.gob.pe');return json({access_token:'fake-token',token_type:'Bearer',expires_in:3600});};
 const r=await authenticate37(fake,ctx.ruc,creds);assert.equal(r.token,'fake-token');assert(r.expires-Date.now()<=600000);assert(!JSON.stringify(r).includes(creds.password));
 await assert.rejects(authenticate37(async()=>json({cod:'422',msg:creds.password,errors:[{cod:'1001',msg:creds.clientSecret}]},422),ctx.ruc,creds),e=>e.message.includes('1001')&&!e.message.includes(creds.password)&&!e.message.includes(creds.clientSecret));
});
test('SIRE 37 · seguimiento de ticket estricto y ZIP seguro',()=>{
 const job={kind:'RCE',period,ticket};assert.equal(readTicket37(ticketResponse,job).state,'ready');
 assert.equal(readTicket37({registros:[{...ticketResponse.registros[0],codEstadoProceso:'05'}]},job).state,'pending');
 assert.equal(readTicket37({registros:[{...ticketResponse.registros[0],numTicket:'202600000002'}]},job).state,'pending');
 assert.throws(()=>readTicket37({registros:[{...ticketResponse.registros[0],codProceso:'11'}]},job));
 assert.throws(()=>readTicket37({registros:[{...ticketResponse.registros[0],archivoReporte:[]}]},job));
 assert.deepEqual(unzip37(zip('propuesta.txt','RUC|Periodo\n20999999990|202611')),[{name:'propuesta.txt',text:'RUC|Periodo\n20999999990|202611'}]);
 assert.throws(()=>unzip37(zip('../malicioso.txt','x')));assert.throws(()=>unzip37(Buffer.from('no zip')));
 const tampered=zip('x.txt','x');tampered[14]=0; // local CRC is informational; central CRC is checked
 const central=tampered.indexOf(Buffer.from([0x50,0x4b,0x01,0x02]));tampered[central+16]^=1;assert.throws(()=>unzip37(tampered),/integridad/);
});
test('SIRE 37 · flujo simulado de punta a punta, aislamiento, cierre, datos no persistentes',async t=>{
 let calls=0;const server=createSire37(async(url,opts)=>{
  calls++;if(url.includes('oauth2'))return json({access_token:'fake-token',expires_in:300,token_type:'Bearer'});
  assert.equal(opts.headers.Authorization,'Bearer fake-token');assert.equal(opts.method,'GET');
  if(url.includes('exportacioncomprobante'))return json({numTicket:ticket});
  if(url.includes('consultaestadotickets'))return json(ticketResponse);
  if(url.includes('archivoreporte'))return new Response(zip('propuesta.txt','RUC|Periodo\n20999999990|202611'));
  throw Error('Ruta inesperada');
 });t.after(()=>server.purge(ctx.sid));
 const a=await server.run(ctx,{op:'connect',data:creds});assert.equal(a.connected,true);assert(!JSON.stringify(a).includes('fake-token'));
 assert.equal(server.status({...ctx,sid:'otra'}).connected,false);
 await server.run(ctx,{op:'proposal',data:{kind:'RCE',period}});await assert.rejects(server.run(ctx,{op:'proposal',data:{kind:'RCE',period}}),/pendiente/);
 await server.run(ctx,{op:'poll'});const result=await server.run(ctx,{op:'file',data:{index:0}});assert.equal(result.files[0].name,'propuesta.txt');
 assert.equal(calls,4);assert(!JSON.stringify(server.status(ctx)).includes('20999999990|202611'));
 await server.run(ctx,{op:'disconnect'});assert.equal(server.status(ctx).connected,false);await assert.rejects(server.run(ctx,{op:'file',data:{index:0}}));
});
test('SIRE 37 · cancelación, cambio de sede y autorización revocada',async t=>{
 let approve=true;const server=createSire37(async(url)=>url.includes('oauth2')?json({access_token:'fake-token',expires_in:300}):json({numTicket:ticket}));t.after(()=>server.purge(ctx.sid));
 await server.run(ctx,{op:'connect',data:creds});approve=false;
 await assert.rejects(server.run(ctx,{op:'proposal',data:{kind:'RCE',period}},()=>approve));assert.equal(server.status(ctx).connected,false);
 await server.run(ctx,{op:'connect',data:creds});assert.equal(server.status({...ctx,site:2}).connected,false);assert.equal(server.status(ctx).connected,false);
});
test('F3-14 SIRE: periodos, resumen de registro, inconsistencias y límites de lectura',async t=>{
 const seen=[],server=createSire37(async(url,opts)=>{
  seen.push(url);if(url.includes('oauth2'))return json({access_token:'token-ficticio',expires_in:300});
  assert.equal(opts.method,url.includes('/resumeninconsistencias/')&&url.includes('codLibro=080000')?'POST':'GET');
  if(url.includes('/periodos'))return json([{numEjercicio:'2026',lisPeriodos:[{perTributario:'202611',codEstado:'1',desEstado:'Estado de prueba'}]}]);
  if(url.includes('/resumencomprobantes/'))return new Response(zip('resumen.txt','Tipo|Cantidad\n01|2'));
  if(url.includes('/resumeninconsistencias/'))return json({numRuc:ctx.ruc,perTributario:'202611',codTipoResumen:1,cantidad:{porcentajeRelFiscal:0,porcentajeNoRelFiscal:10,porcentajeSinValidaciones:90,total:10},monto:{porcentajeRelFiscal:0,porcentajeNoRelFiscal:10,porcentajeSinValidaciones:90,total:100}});
  throw Error('ruta inesperada');
 });t.after(()=>server.purge(ctx.sid));
 await server.run(ctx,{op:'connect',data:creds});
 const p=await server.run(ctx,{op:'periods',data:{kind:'RVIE'}});assert.equal(p.periods[0].period,period);assert.match(seen.at(-1),/140000\/periodos$/);
 const s=await server.run(ctx,{op:'summary',data:{kind:'RCE',period,type:'4'}});assert.equal(s.files[0].text,'Tipo|Cantidad\n01|2');assert.equal(s.summary.type,'4');assert.match(seen.at(-1),/202611\/4\/0\/exporta\?codLibro=080000/);
 const i=await server.run(ctx,{op:'inconsistencies',data:{kind:'RVIE',period,type:'1'}});assert.equal(i.inconsistencies.monto.total,100);
 assert(!JSON.stringify(server.status(ctx)).includes('Tipo|Cantidad'));
 const ic=await server.run(ctx,{op:'inconsistencies',data:{kind:'RCE',period,type:'1'}});assert.equal(ic.inconsistencies.cantidad.total,10);
 await assert.rejects(server.run(ctx,{op:'inconsistencies',data:{kind:'RVIE',period,type:'6'}}));
 await assert.rejects(server.run(ctx,{op:'summary',data:{kind:'constructor',period,type:'1'}}));
 await assert.rejects(server.run(ctx,{op:'present',data:{kind:'RVIE',period}}));
 await server.run(ctx,{op:'disconnect'});assert.equal(server.status(ctx).connected,false);
});
