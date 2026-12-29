import assert from 'node:assert/strict';
import {copyFileSync,mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash,randomBytes,scryptSync} from 'node:crypto';
import {execute} from '../lib/security.mjs';
import {openDB,verifyAll} from '../lib/sites.mjs';

const template='demo/mena.sqlite',hash=()=>createHash('sha256').update(readFileSync(template)).digest('hex'),original=hash();
const dir=mkdtempSync(join(tmpdir(),'mena-final-'));
const modules=['pac','rx','clinical','order','lab','quote','sale','prod','move','vendor','purchase','pay','expense','chart','journal','doc','staff','Planillas21','SobresFiscales19'];
try{
 copyFileSync(template,join(dir,'mena.sqlite'));
 // El verificador sólo modifica una copia aislada y usa una contraseña aleatoria.
 const password='Test.Integral-'+randomBytes(16).toString('hex'),salt=randomBytes(16).toString('hex');
 const fixture=openDB(dir);try{fixture.prepare("UPDATE user SET hash=?,salt=? WHERE Usuario='admin'").run(scryptSync(password,salt,32).toString('hex'),salt);fixture.exec("DELETE FROM sessions");}finally{fixture.close();}
 const a=execute({op:'login',Usuario:'admin',Clave:password},'',dir);
 assert.equal(a.status,200);assert(a.cookie);let state=a.body;
 const places=state.me.places;assert.equal(places.length,4);
 const totals=Object.fromEntries(modules.map(k=>[k,0]));let reconciliations=0;
 function call(cmd,expected=200){
  const result=execute({site:state.me.site,sid:state.me.sid,version:state.db.version,...cmd},a.cookie,dir);
  assert.equal(result.status,expected,result.body.error);
  if(result.body.me)state=result.body;
  return result.body;
 }
 for(const {id} of places){
  if(state.me.site!==id)call({op:'switch',data:{site:id}});
  assert.equal(state.me.site,id);
  for(const k of modules){assert(Array.isArray(state.db[k]),k);totals[k]+=state.db[k].length;}
  const diag=call({op:'diagnostic42'}).diagnostic;
  assert.equal(diag.site,id);assert.equal(diag.schema,42);assert(diag.basic);
  assert.equal(diag.rows.length,11);
  for(const row of diag.rows)assert.equal(row.difference,0,'Sede '+id+': '+row.concept);
  reconciliations+=diag.rows.length;
  call({op:'diagnostic42',site:id===1?2:1},400);
  console.log('Sede '+id+': '+diag.rows.length+' conciliaciones sin diferencia; inventario, sesión y sede verificados.');
 }
 for(const k of modules)assert(totals[k]>0,'Sin datos ficticios: '+k);
 const db=openDB(dir);try{verifyAll(db);assert.equal(db.prepare('PRAGMA quick_check').get().quick_check,'ok');assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);}finally{db.close();}
 assert.equal(hash(),original);
 console.log(JSON.stringify({sites:places.length,reconciliations,modules:totals,integrity:true,templateUnchanged:true},null,2));
}finally{rmSync(dir,{recursive:true,force:true});}
