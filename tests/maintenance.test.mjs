import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openDB, verifyAll } from '../lib/sites.mjs';
import { snapshot } from '../lib/db-maintenance.mjs';
function setup(t) { const dir=mkdtempSync(join(tmpdir(),'mena-maint-')); t.after(()=>rmSync(dir,{recursive:true,force:true})); return dir; }
test('E02-R · respaldo consistente con WAL y restauración independiente',t=>{
 const dir=setup(t), db=openDB(dir); t.after(()=>db.close());
 db.exec('PRAGMA journal_mode=WAL'); db.exec("UPDATE control SET origen='prueba WAL'");
 const source=join(dir,'mena.sqlite'), backup=join(dir,'backup.sqlite'), restored=join(dir,'restored.sqlite');
 snapshot(source,backup); snapshot(backup,restored);
 const copy=new DatabaseSync(restored); try {verifyAll(copy); assert.equal(copy.prepare('SELECT origen FROM control').get().origen,'prueba WAL'); assert.equal(copy.prepare('SELECT count(*) n FROM sessions').get().n,0);} finally {copy.close();}
 assert.throws(()=>snapshot(source,backup),/ya existe/);
});
test('E02-R · rechaza respaldo inconsistente y limpia temporales',t=>{
 const dir=setup(t), db=openDB(dir); db.exec('UPDATE prod SET Stock=Stock+1'); db.close();
 const dest=join(dir,'bad.sqlite'); assert.throws(()=>snapshot(join(dir,'mena.sqlite'),dest),/existencias/); assert.equal(existsSync(dest),false);
});
test('E02-R · no crea una base cuando falta el origen',t=>{const dir=setup(t);const source=join(dir,'missing.sqlite');assert.throws(()=>snapshot(source,join(dir,'backup.sqlite')),/inexistente/);assert.equal(existsSync(source),false);});
