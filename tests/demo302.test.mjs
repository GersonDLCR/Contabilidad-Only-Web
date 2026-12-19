import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {restorePlain,inspectDatabase} from '../lib/db-maintenance.mjs';
import {scope,verifyAll} from '../lib/sites.mjs';
import {execute} from '../lib/security.mjs';
const source=fileURLToPath(new URL('../demo/mena.sqlite',import.meta.url));
test('F3-02 demo: cuatro sedes, volumen de datos y relaciones verificadas',()=>{
 const info=inspectDatabase(source);
 assert.equal(info.version,23);assert.equal(info.sites.length,4);
 const db=new DatabaseSync(source,{readOnly:true});
 try{
  verifyAll(db);assert.equal(db.prepare('SELECT count(*) n FROM sessions').get().n,0);
  assert.equal(db.prepare('SELECT count(*) n FROM user').get().n,21);
  for(const {id} of info.sites){
   const s=scope(db,id);
   for(const [table,min] of Object.entries({pac:48,prod:28,sale:72,purchase:28,quote:10,agenda:24,rx:24,clinical6:12,staff:5,vendor:5,journal:100,payroll21:5,shifts21:20,lab:12,warranty:1,asset:1,fiscal_envelope19:1,obligation19:1,adjust:1,fund:1,period:1,cash:1,links5:1})){
    assert(s.prepare('SELECT count(*) n FROM "'+table+'"').get().n>=min,`Sede ${id}: ${table}`);
   }
  }
 }finally{db.close();}
});
test('F3-02 demo: copia independiente sin sobrescritura y login local',t=>{
 const dir=mkdtempSync(join(tmpdir(),'mena-demo-test-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const before=readFileSync(source),target=join(dir,'data');
 assert(!existsSync(target));restorePlain(source,target);
 assert.throws(()=>restorePlain(source,target),/EEXIST|ya existe/i);
 const auth=execute({op:'login',Usuario:'admin',Clave:'Mena-Demo-2026!'},'',target);
 assert(auth.cookie,auth.body.error);assert.equal(auth.body.me.places.length,4);
 assert.deepEqual(readFileSync(source),before);
});
test('F3-02 concurrencia: conexión vigente no adquiere otro bloqueo de escritor',t=>{
 const dir=mkdtempSync(join(tmpdir(),'mena-current-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 restorePlain(source,join(dir,'data'));
 // Import dynamically to keep fixture tests independent of setup.
 return import('../lib/sites.mjs').then(({openDB})=>{
  const a=openDB(join(dir,'data'));
  try{
   assert.equal(a.prepare('PRAGMA journal_mode').get().journal_mode,'wal');
   a.exec('BEGIN IMMEDIATE');
   const b=openDB(join(dir,'data'));
   try{assert.equal(b.prepare('PRAGMA foreign_keys').get().foreign_keys,1);assert.equal(b.prepare('SELECT count(*) n FROM sites').get().n,4);}
   finally{b.close();}
   a.exec('ROLLBACK');
  }finally{a.close();}
 });
});
