import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {openDB,scope,verifyAll} from '../lib/sites.mjs';
import {load} from '../lib/store.mjs';
assert(process.argv[2],'Indica la carpeta extraída de F2-12');
const old=resolve(process.argv[2]);
const {execute}=await import(pathToFileURL(join(old,'lib/security.mjs')));
const {openDB:oldOpen,scope:oldScope}=await import(pathToFileURL(join(old,'lib/sites.mjs')));
const {load:oldLoad}=await import(pathToFileURL(join(old,'lib/store.mjs')));
const dir=mkdtempSync(join(tmpdir(),'mena-v18-'));
try{
 const Clave='Migration.F213.Prueba';execute({op:'setup',Clave},'',dir);
 const init=execute({op:'login',Usuario:'admin',Clave},'',dir);assert(init.cookie,init.body.error);
 const result=execute({k:'branch',data:{Nombre:init.body.me.places[0].Nombre,Sede:'Migración sede 2'},site:1,sid:init.body.me.sid,version:init.body.db.version},init.cookie,dir);assert.equal(result.status,200,result.body.error);
 let state=result.body;
 const send=cmd=>{const r=execute({site:state.me.site,sid:state.me.sid,version:state.db.version,...cmd},init.cookie,dir);assert.equal(r.status,200,r.body.error);state=r.body;return state;};
 for(const site of [1,2]){
  if(state.me.site!==site)send({op:'switch',data:{site}});
  const bank=send({k:'treasury',op:'account16',data:{Nombre:'Banco migración '+site,Cuenta:'DEMO-'+site,Moneda:'PEN'}}).db.Bancos16[0];
  const {today}=await import(pathToFileURL(join(old,'lib/catalog.mjs')));
  const j=send({k:'journal',data:{Fecha:today(),Concepto:'Banco prueba',Debe:'10411',Haber:'501',Total:100}}).db.journal[0];
  send({k:'treasury',op:'assign16',id:j.id,data:{Cuenta:bank.id}});
 }
 const v17=oldOpen(dir);assert.equal(v17.prepare('PRAGMA user_version').get().user_version,17);
 const sites=v17.prepare('SELECT id FROM sites ORDER BY id').all(),snapshots=sites.map(({id})=>oldLoad(oldScope(v17,id))),lots=sites.map(({id})=>oldScope(v17,id).prepare('SELECT * FROM lot14 ORDER BY product,warehouse,code,expiry').all());const bankRows=sites.map(({id})=>oldScope(v17,id).prepare('SELECT * FROM bank_link16 ORDER BY jid').all());v17.close();
 const next=openDB(dir);assert.equal(next.prepare('PRAGMA user_version').get().user_version,27);
 for(const [{id},i] of sites.map((s,i)=>[s,i])){
  const local=scope(next,id);const migrated=load(local);migrated.chart=migrated.chart.filter(c=>snapshots[i].chart.some(x=>x.id===c.id));assert.deepEqual(migrated,snapshots[i]);
  assert.deepEqual(local.prepare('SELECT * FROM lot14 ORDER BY product,warehouse,code,expiry').all(),lots[i]);
  assert.deepEqual(local.prepare('SELECT * FROM bank_link16 ORDER BY jid').all(),bankRows[i]);
  assert.equal(local.prepare('SELECT COUNT(*) n FROM job18').get().n,0);
  assert.equal(local.prepare('SELECT COUNT(*) n FROM coverage18').get().n,0);
  console.log('Sede',id,'registros operativos, asientos y existencias idénticos; auxiliares bancarios conservados y sin trabajos ni garantías ficticias.');
 }
 verifyAll(next);next.close();
 console.log('Migración real F2-12 v17 → F2-13 v18: correcta.');
}finally{rmSync(dir,{recursive:true,force:true});}
