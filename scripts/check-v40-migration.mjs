import assert from 'node:assert/strict';
import {copyFileSync,mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {openDB,verifyAll} from '../lib/sites.mjs';
import {rehearseMigration} from '../lib/db-maintenance.mjs';
const previous=process.argv[2];assert(previous,'Indica carpeta F3-16');
const {openDB:oldOpen}=await import(pathToFileURL(join(resolve(previous),'lib/sites.mjs')));
const dir=mkdtempSync(join(tmpdir(),'mena-v40-'));
try{
 const file=join(dir,'mena.sqlite'),template=resolve('demo/mena.sqlite'),original=readFileSync(template);copyFileSync(template,file);
 const old=oldOpen(dir);assert.equal(old.prepare('PRAGMA user_version').get().user_version,40);
 const names=old.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name<>'events' ORDER BY name").all().map(r=>r.name);
 const snap=db=>Object.fromEntries(names.map(n=>[n,db.prepare('SELECT * FROM "'+n.replaceAll('"','""')+'"').all()]));
 const before=snap(old),events=old.prepare('SELECT * FROM events ORDER BY id').all();old.close();
 const bytes=readFileSync(file),trial=rehearseMigration(file);assert(trial.aggregatesMatch);assert.deepEqual(readFileSync(file),bytes);
 const db=openDB(dir);try{
  assert.equal(db.prepare('PRAGMA user_version').get().user_version,46);assert.deepEqual(snap(db),before);
  const after=db.prepare('SELECT * FROM events ORDER BY id').all();assert.deepEqual(after.slice(0,-6),events);assert.match(after.at(-6).action,/Migración v41/);assert.match(after.at(-5).action,/Migración v42/);assert.match(after.at(-4).action,/Migración v43/);assert.match(after.at(-3).action,/Migración v44/);assert.match(after.at(-2).action,/Migración v45/);assert.match(after.at(-1).action,/Migración v46/);
  verifyAll(db);assert.deepEqual(readFileSync(template),original);
  const added=db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name<>'events'").all().length-names.length;
  assert.equal(added,12);
  console.log('Node '+process.version+' · v40→v46: '+names.length+' tablas anteriores idénticas, '+added+' nuevas, agregados de 4 sedes iguales, plantilla original intacta.');
 }finally{db.close();}
}finally{rmSync(dir,{recursive:true,force:true});}
