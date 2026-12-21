import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, linkSync, rmSync, chmodSync, mkdtempSync, rmdirSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { openDB, scope, verifyAll } from './sites.mjs';
import { verifyPhysical } from './store.mjs';

const version = db => db.prepare('PRAGMA user_version').get().user_version;
function openReadOnly(source) {
  if (!existsSync(source)) throw Error('Base de origen inexistente');
  const db = new DatabaseSync(source, {readOnly:true});
  try { db.exec('PRAGMA busy_timeout=5000; PRAGMA query_only=ON; PRAGMA foreign_keys=ON'); return db; }
  catch (e) { db.close(); throw e; }
}
function supported(v) {
  if (!Number.isInteger(v) || v<2 || v>41) throw Error('Versión de base incompatible');
}
function summary(db) {
  const v=version(db);
  supported(v);
  const sites=v===2?[{id:1}]:db.prepare('SELECT id FROM sites ORDER BY id').all();
  return {version:v,sites:sites.map(({id})=>({id,...scope(db,id).prepare(
    'SELECT (SELECT count(*) FROM pac) pacientes,(SELECT count(*) FROM sale) ventas,(SELECT coalesce(sum(Saldo),0) FROM sale) saldo_clientes,(SELECT coalesce(sum(Saldo),0) FROM purchase) saldo_proveedores,(SELECT count(*) FROM journal) asientos,(SELECT coalesce(sum(Stock),0) FROM prod) existencias'
  ).get()})),tables:db.prepare("SELECT count(*) n FROM sqlite_schema WHERE type='table'").get().n,
  indexes:db.prepare("SELECT count(*) n FROM sqlite_schema WHERE type='index'").get().n};
}
// Does not create, migrate, or repair a source file. Consistent read transaction.
export function inspectDatabase(source) {
  const db=openReadOnly(source);
  try {
    db.exec('BEGIN');
    supported(version(db));
    verifyAll(db);
    return {status:'ok',...summary(db)};
  } finally { db.close(); }
}
// A consistent snapshot, including committed WAL changes, without copying sidecars.
function copyDatabase(source, destination, {stripSessions=true, physicalOnly=false}={}) {
  source=resolve(source); destination=resolve(destination);
  if (!existsSync(source)) throw Error('Base de origen inexistente');
  if (existsSync(destination)) throw Error('El destino ya existe');
  mkdirSync(dirname(destination),{recursive:true});
  const dir=mkdtempSync(join(dirname(destination),'.snapshot-'));
  const tmp=join(dir,randomUUID()+'.sqlite');
  try {
    const db=openReadOnly(source);
    try {
      // VACUUM INTO needs a connection not in query_only mode; readOnly still forbids modifying source.
      db.exec('PRAGMA query_only=OFF');
      db.prepare('VACUUM INTO ?').run(tmp);
    } finally { db.close(); }
    chmodSync(tmp,0o600);
    const copy=new DatabaseSync(tmp);
    try {
      copy.exec('PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON');
      supported(version(copy));
      if (stripSessions) copy.exec('DELETE FROM sessions; VACUUM');
      if (physicalOnly) verifyPhysical(copy); else verifyAll(copy);
    } finally {copy.close();}
    linkSync(tmp,destination);
    return destination;
  } finally {rmSync(dir,{recursive:true,force:true});}
}
export function snapshot(source,destination,{stripSessions=true}={}) {
  return copyDatabase(source,destination,{stripSessions});
}
// Exercise the actual migration on an isolated snapshot only; never publish it.
export function rehearseMigration(source) {
  const dir=mkdtempSync(join(tmpdir(),'mena-rehearsal-'));
  try {
    const copy=copyDatabase(source,join(dir,'mena.sqlite'),{physicalOnly:true,stripSessions:false});
    const before=openReadOnly(copy);
    let pre;
    try {pre=summary(before);} finally {before.close();}
    const migrated=openDB(dir);
    try {
      verifyAll(migrated);
      const post=summary(migrated);
      return {status:'ok',before:pre,after:post,aggregatesMatch:JSON.stringify(pre.sites)===JSON.stringify(post.sites)};
    } finally {migrated.close();}
  } finally {rmSync(dir,{recursive:true,force:true});}
}
// Reserve a new destination; on failure only remove our own empty directory.
export function restorePlain(source,target) {
  const dir=resolve(target);
  mkdirSync(dir,{mode:0o700});
  try {return snapshot(source,join(dir,'mena.sqlite'));}
  catch(e){try{rmdirSync(dir);}catch{/* preserve unexpected contents */}throw e;}
}
