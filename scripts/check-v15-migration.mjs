import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {openDB,scope,verifyAll} from '../lib/sites.mjs';
import {load} from '../lib/store.mjs';
assert(process.argv[2],'Indica la carpeta extraída de F2-10');
const old=resolve(process.argv[2]);
const {execute}=await import(pathToFileURL(join(old,'lib/security.mjs')));
const {openDB:oldOpen,scope:oldScope}=await import(pathToFileURL(join(old,'lib/sites.mjs')));
const {load:oldLoad}=await import(pathToFileURL(join(old,'lib/store.mjs')));
const dir=mkdtempSync(join(tmpdir(),'mena-v16-'));
try{
 const Clave='Migration.F211.Prueba';execute({op:'setup',Clave},'',dir);
 const init=execute({op:'login',Usuario:'admin',Clave},'',dir);assert(init.cookie,init.body.error);
 const result=execute({k:'branch',data:{Nombre:init.body.me.places[0].Nombre,Sede:'Migración sede 2'},site:1,sid:init.body.me.sid,version:init.body.db.version},init.cookie,dir);assert.equal(result.status,200,result.body.error);
 const v15=oldOpen(dir);assert.equal(v15.prepare('PRAGMA user_version').get().user_version,15);
 const sites=v15.prepare('SELECT id FROM sites ORDER BY id').all(),snapshots=sites.map(({id})=>oldLoad(oldScope(v15,id))),lots=sites.map(({id})=>oldScope(v15,id).prepare('SELECT * FROM lot14 ORDER BY product,warehouse,code,expiry').all());v15.close();
 const next=openDB(dir);assert.equal(next.prepare('PRAGMA user_version').get().user_version,27);
 for(const [{id},i] of sites.map((s,i)=>[s,i])){
  const local=scope(next,id);const migrated=load(local);migrated.chart=migrated.chart.filter(c=>snapshots[i].chart.some(x=>x.id===c.id));assert.deepEqual(migrated,snapshots[i]);
  assert.deepEqual(local.prepare('SELECT * FROM lot14 ORDER BY product,warehouse,code,expiry').all(),lots[i]);
  assert.equal(local.prepare('SELECT COUNT(*) n FROM bank_account16').get().n,0);
  console.log('Sede',id,'registros operativos, asientos y existencias idénticos; sin asignar cuentas bancarias ficticias.');
 }
 verifyAll(next);next.close();
 console.log('Migración real F2-10 v15 → F2-11 v16: correcta.');
}finally{rmSync(dir,{recursive:true,force:true});}
