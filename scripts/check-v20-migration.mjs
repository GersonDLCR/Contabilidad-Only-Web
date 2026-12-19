import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {openDB,scope,verifyAll} from '../lib/sites.mjs';
import {load} from '../lib/store.mjs';
assert(process.argv[2],'Indica la carpeta extraída de F2-15');
const old=resolve(process.argv[2]);
const {execute}=await import(pathToFileURL(join(old,'lib/security.mjs')));
const {openDB:oldOpen,scope:oldScope}=await import(pathToFileURL(join(old,'lib/sites.mjs')));
const {load:oldLoad}=await import(pathToFileURL(join(old,'lib/store.mjs')));
const dir=mkdtempSync(join(tmpdir(),'mena-v21-'));
try{
 const Clave='Migration.F216.Prueba';execute({op:'setup',Clave},'',dir);
 const init=execute({op:'login',Usuario:'admin',Clave},'',dir);assert(init.cookie,init.body.error);
 const result=execute({k:'branch',data:{Nombre:init.body.me.places[0].Nombre,Sede:'Migración sede 2'},site:1,sid:init.body.me.sid,version:init.body.db.version},init.cookie,dir);assert.equal(result.status,200,result.body.error);
 let state=result.body;
 const send=cmd=>{const r=execute({site:state.me.site,sid:state.me.sid,version:state.db.version,...cmd},init.cookie,dir);assert.equal(r.status,200,r.body.error);state=r.body;return state;};
 for(const site of [1,2]){
  if(state.me.site!==site)send({op:'switch',data:{site}});
  send({k:'lab',op:'directory18',data:{Nombre:'Laboratorio migración '+site,Tipo:'Interno',Contacto:'Pruebas'}});
  send({k:'doc',op:'profile19',data:{RUC:'20999999990',RazonSocial:'Empresa ficticia',Direccion:'Ensayo',Establecimiento:String(site-1).padStart(4,'0'),Regimen:'RMT',Fuente:'Ensayo de migración',Revisado:(await import(pathToFileURL(join(old,'lib/catalog.mjs')))).today()}});
  send({k:'budget',op:'center20',data:{Codigo:'MIG'+site,Nombre:'Centro histórico'}});
  const bank=send({k:'treasury',op:'account16',data:{Nombre:'Banco migración '+site,Cuenta:'DEMO-'+site,Moneda:'PEN'}}).db.Bancos16[0];
  const {today}=await import(pathToFileURL(join(old,'lib/catalog.mjs')));
  const j=send({k:'journal',data:{Fecha:today(),Concepto:'Banco prueba',Debe:'10411',Haber:'501',Total:100}}).db.journal[0];
  send({k:'treasury',op:'assign16',id:j.id,data:{Cuenta:bank.id}});
 }
 const v20=oldOpen(dir);assert.equal(v20.prepare('PRAGMA user_version').get().user_version,20);
 const sites=v20.prepare('SELECT id FROM sites ORDER BY id').all(),snapshots=sites.map(({id})=>oldLoad(oldScope(v20,id))),lots=sites.map(({id})=>oldScope(v20,id).prepare('SELECT * FROM lot14 ORDER BY product,warehouse,code,expiry').all());const bankRows=sites.map(({id})=>oldScope(v20,id).prepare('SELECT * FROM bank_link16 ORDER BY jid').all());const workRows=sites.map(({id})=>oldScope(v20,id).prepare('SELECT * FROM directory18 ORDER BY id').all());const taxRows=sites.map(({id})=>oldScope(v20,id).prepare('SELECT * FROM fiscal_profile19 ORDER BY id').all());v20.close();
 const next=openDB(dir);assert.equal(next.prepare('PRAGMA user_version').get().user_version,27);
 for(const [{id},i] of sites.map((s,i)=>[s,i])){
  const local=scope(next,id);const migrated=load(local);migrated.chart=migrated.chart.filter(c=>snapshots[i].chart.some(x=>x.id===c.id));assert.deepEqual(migrated,snapshots[i]);
  assert.deepEqual(local.prepare('SELECT * FROM lot14 ORDER BY product,warehouse,code,expiry').all(),lots[i]);
  assert.deepEqual(local.prepare('SELECT * FROM bank_link16 ORDER BY jid').all(),bankRows[i]);
  assert.deepEqual(local.prepare('SELECT * FROM directory18 ORDER BY id').all(),workRows[i]);
  assert.equal(local.prepare('SELECT COUNT(*) n FROM fiscal_snapshot19').get().n,0);
  assert.deepEqual(local.prepare('SELECT * FROM fiscal_profile19 ORDER BY id').all(),taxRows[i]);
  assert.equal(local.prepare('SELECT COUNT(*) n FROM year_close20').get().n,0);
  assert.equal(local.prepare('SELECT COUNT(*) n FROM provision20').get().n,0);
  assert.equal(local.prepare('SELECT COUNT(*) n FROM center20').get().n,1);
  assert.equal(local.prepare('SELECT COUNT(*) n FROM contract21').get().n,0);
  assert.equal(local.prepare('SELECT COUNT(*) n FROM payroll21').get().n,0);
  console.log('Sede',id,'registros operativos, asientos y existencias idénticos; auxiliares bancarios conservados y directorio de laboratorio y perfiles fiscales conservados; no se inventan cierres ni provisiones.');
 }
 verifyAll(next);next.close();
 console.log('Migración real F2-15 v20 → F2-16 v21: correcta.');
}finally{rmSync(dir,{recursive:true,force:true});}
