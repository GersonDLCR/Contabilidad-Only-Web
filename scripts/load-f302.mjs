import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {performance} from 'node:perf_hooks';
import {setTimeout as sleep} from 'node:timers/promises';
import {snapshot} from '../lib/db-maintenance.mjs';
import {openDB,scope,verifyAll} from '../lib/sites.mjs';
import {execute} from '../lib/security.mjs';
import {today} from '../lib/catalog.mjs';

const duration=Number(process.argv[3]||120);
const metrics=(db,site)=>{const s=scope(db,site);return s.prepare('SELECT (SELECT count(*) FROM sale) sales,(SELECT count(*) FROM quote) quotes,(SELECT coalesce(sum(Stock),0) FROM prod) stock').get();};
async function worker(){
 const [dir,user,siteText,staggerText]=process.argv.slice(3),site=Number(siteText);
 const stats={user,site,reads:0,sales:0,quotes:0,conflicts:0,busy:0,startupBusy:0,denied:0,errors:[],latencies:[]};
 const call=(cmd,token='')=>{const t=performance.now();try{return execute(cmd,token,dir);}finally{stats.latencies.push(performance.now()-t);}};
 const preflight=async(cmd,token='')=>{for(let attempt=0;attempt<5;attempt++){const r=call(cmd,token);if(r.status!==503||!r.body.retryable)return r;stats.startupBusy++;await sleep(300+Math.random()*500);}throw Error('Contención persistente durante preparación');};
 await sleep(Number(staggerText));
 const auth=await preflight({op:'login',Usuario:user,Clave:'Mena-Temporal-2026!',nueva:'Mena-Carga-2026!'});
 assert(auth.cookie,auth.body.error);assert.equal(auth.body.me.site,site);
 const bad=await preflight({op:'switch',site,sid:auth.body.me.sid,version:auth.body.db.version,data:{site:site===1?2:1}},auth.cookie);
 assert.equal(bad.status,400,'Debe rechazar otra sede');assert.match(bad.body.error,/Sede no autorizada/);stats.denied++;
 assert(process.send,"El trabajador requiere un canal de coordinación");
 const startSignal=once(process,'message');process.send({ready:true});
 const [{start,end}]=await startSignal;
 await sleep(Math.max(0,start-Date.now()));
 stats.started=new Date().toISOString();
 let n=0;
 while(Date.now()<end){
  try{
   const state=call(null,auth.cookie);
   if(state.status===503&&state.body.retryable){stats.busy++;await sleep(400);continue;}
   assert.equal(state.status,200,state.body.error);assert.equal(state.body.me.site,site);
   stats.reads++;
   if(user.endsWith('-4')||n++%3===0){await sleep(350+Math.random()*150);continue;}
   const db=state.body.db,p=db.prod.find(x=>x.SKU?.startsWith('DEMO-')&&x.Stock>3&&x.Stock>(x.Reserva||0)+1);
   if(!p){await sleep(350+Math.random()*150);continue;}
   const data={Fecha:today(),Paciente:db.pac[0].id,Vendedor:db.staff[0]?.id||'',Detalle:[{product:p.id,q:1}],Almacén:db.principal};
   const isSale=n%3===2;
   const r=call({site,sid:state.body.me.sid,version:db.version,k:isSale?'pos':'quote',data:isSale?{...data,Documento:'Ticket',Transferencia:10}:{...data,Vigencia:today()}},auth.cookie);
   if(r.status===200){if(isSale)stats.sales++;else stats.quotes++;}
   else if(/cambios recientes/i.test(r.body.error))stats.conflicts++;
   else if(r.status===503&&r.body.retryable)stats.busy++;
   else stats.errors.push(r.body.error||'Respuesta '+r.status);
  }catch(e){stats.errors.push(e.message);}
  await sleep(350+Math.random()*150);
 }
 stats.finished=new Date().toISOString();
 console.log(JSON.stringify(stats));process.disconnect();
}
if(process.argv[2]==='--worker')await worker();
else{
 assert(Number.isInteger(duration)&&duration>=10&&duration<=1800,'Duración válida: 10–1800 segundos');
 const source=resolve(process.argv[2]||'demo/mena.sqlite'),dir=mkdtempSync(join(tmpdir(),'mena-f302-load-'));
 try{
  snapshot(source,join(dir,'mena.sqlite'));const beforeDb=openDB(dir);
  const sites=beforeDb.prepare('SELECT id FROM sites ORDER BY id').all().map(x=>x.id);
  assert.equal(sites.length,4,'La demo completa debe tener 4 sedes');
  const initial=sites.map(site=>({site,...metrics(beforeDb,site)}));beforeDb.close();
  const workers=[];
  let results;
  try{
   for(const site of sites)for(let i=1;i<=4;i++){
    const proc=spawn(process.execPath,[fileURLToPath(import.meta.url),'--worker',dir,'demo'+site+'-'+i,String(site),String(workers.length*350)],{stdio:['ignore','pipe','inherit','ipc']});
    let out='';proc.stdout.on('data',x=>out+=x);
    const closed=once(proc,'close'),ready=Promise.race([once(proc,'message').then(([msg])=>assert(msg.ready)),closed.then(([code])=>{throw Error('Trabajador terminó antes de estar listo: '+code);})]);
    // Mark early rejections handled even if another worker fails first.
    ready.catch(()=>{});
    workers.push({proc,closed,ready,result:async()=>{assert.equal((await closed)[0],0);return JSON.parse(out);}});
   }
   await Promise.all(workers.map(w=>w.ready));
   const start=Date.now()+500,end=start+duration*1000;
   for(const w of workers)w.proc.send({start,end});
   results=await Promise.all(workers.map(w=>w.result()));
  }finally{
   for(const w of workers)if(w.proc.exitCode===null)w.proc.kill();
   await Promise.allSettled(workers.map(w=>w.closed));
  }
  const db=openDB(dir);let after;
  try{verifyAll(db);after=sites.map(site=>({site,...metrics(db,site)}));}finally{db.close();}
  const totals=Object.fromEntries(['reads','sales','quotes','conflicts','busy','startupBusy','denied'].map(k=>[k,results.reduce((n,x)=>n+x[k],0)]));
  const errors=results.flatMap(x=>x.errors),lat=results.flatMap(x=>x.latencies).sort((a,b)=>a-b),p=q=>Math.round(lat[Math.floor((lat.length-1)*q)]||0);
  const bySite=sites.map((site,i)=>{const a=after[i],b=initial[i],r=results.filter(x=>x.site===site);return {site,sales:a.sales-b.sales,quotes:a.quotes-b.quotes,stockDecrease:b.stock-a.stock,expectedSales:r.reduce((n,x)=>n+x.sales,0),expectedQuotes:r.reduce((n,x)=>n+x.quotes,0)};});
  console.log(JSON.stringify({durationSeconds:duration,users:results.length,sites:sites.length,totals,errors,latencyMs:{p50:p(.5),p95:p(.95),max:p(1)},bySite,integrity:'ok',workers:results.map(r=>{const summary={...r};delete summary.latencies;return summary;})},null,2));
  assert.equal(errors.length,0,'Errores inesperados');assert.equal(totals.denied,16);assert.equal(totals.busy,0,'Tiempo agotado por contención');
  for(const r of bySite){assert.equal(r.sales,r.expectedSales);assert.equal(r.quotes,r.expectedQuotes);assert.equal(r.stockDecrease,r.sales);assert(r.sales>0);assert(r.quotes>0);}
 }finally{rmSync(dir,{recursive:true,force:true});}
}
