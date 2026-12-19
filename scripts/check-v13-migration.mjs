import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {openDB,scope,verifyAll} from '../lib/sites.mjs';
import {load} from '../lib/store.mjs';
assert(process.argv[2],'Indica la carpeta extraída de F2-08');
const previous=resolve(process.argv[2]);
const {execute}=await import(pathToFileURL(join(previous,'lib/security.mjs')));
const {openDB:oldOpen,scope:oldScope}=await import(pathToFileURL(join(previous,'lib/sites.mjs')));
const {load:oldLoad}=await import(pathToFileURL(join(previous,'lib/store.mjs')));
const dir=mkdtempSync(join(tmpdir(),'mena-migration-v14-'));
try{
 const Clave='Migration.F209.Prueba';
 execute({op:'setup',Clave},'',dir);
 const init=execute({op:'login',Usuario:'admin',Clave},'',dir);assert(init.cookie,init.body.error);
 const result=execute({k:'branch',data:{Nombre:init.body.me.places[0].Nombre,Sede:'Migración sede 2'},site:1,sid:init.body.me.sid,version:init.body.db.version},init.cookie,dir);assert.equal(result.status,200,result.body.error);
 const old=oldOpen(dir);assert.equal(old.prepare('PRAGMA user_version').get().user_version,13);
 const sites=old.prepare('SELECT id FROM sites ORDER BY id').all();const snapshots=sites.map(({id})=>oldLoad(oldScope(old,id)));old.close();
 const next=openDB(dir);
 assert.equal(next.prepare('PRAGMA user_version').get().user_version,27);
 for(const [{id},snapshot] of sites.map((x,i)=>[x,snapshots[i]])){
  const local=scope(next,id),current=load(local);
  assert.deepEqual({...current,chart:current.chart.filter(c=>c.Código!=='16914')},snapshot);
  assert(local.prepare("SELECT 1 FROM chart WHERE \"Código\"='16914'").get());
  assert.equal(local.prepare('SELECT count(*) n FROM trace14').get().n,0);
  assert.equal(local.prepare('SELECT count(*) n FROM lot14 WHERE code<>\'\' OR expiry<>\'\'').get().n,0);
  console.log('Sede',id,'registros operativos idénticos; cuenta puente agregada; lotes anteriores no inferidos.');
 }
 verifyAll(next);next.close();
 console.log('Migración real F2-08 v13 → F2-09 v14, dos sedes: correcta.');
}finally{rmSync(dir,{recursive:true,force:true});}
