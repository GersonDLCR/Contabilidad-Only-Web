import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { openDB, verifyAll } from "../lib/sites.mjs";
import { protect, recover } from "../lib/vault.mjs";

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(),"mena-f2-"));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  openDB(dir).close();
  return dir;
}
test("F2-02 · migración fallida conserva la versión y el historial", t=>{
  const dir=fixture(t), path=join(dir,"mena.sqlite");
  let db=new DatabaseSync(path);
  db.exec("PRAGMA foreign_keys=OFF; PRAGMA user_version=7; DROP INDEX sessions_expiry; DROP INDEX sessions_last; INSERT INTO events(actor,action,site,ref) VALUES('a','b',99999,'')");
  db.close();
  assert.throws(()=>openDB(dir),/FOREIGN KEY/);
  db=new DatabaseSync(path);
  assert.equal(db.prepare("PRAGMA user_version").get().user_version,7);
  assert(db.prepare("SELECT id FROM events WHERE site=99999").get());
  db.close();
});
test("F2-02 · índices y protección del historial",t=>{
  const db=openDB(fixture(t));
  try {
    const plan=db.prepare("EXPLAIN QUERY PLAN DELETE FROM sessions WHERE expiry<=? OR last<=?").all(1,1).map(x=>x.detail).join(" ");
    for(const index of ["sessions_expiry","sessions_last"]) assert(plan.includes(index));
    assert.throws(()=>db.exec("DELETE FROM events"),/protegido/);
    assert.throws(()=>db.exec("INSERT INTO events(actor,action,site,ref) VALUES('a','b',99999,'')"),/FOREIGN KEY/);
  } finally {db.close();}
});
test("F2-02 · recuperación, alteración y clave equivocada",async t=>{
  const dir=fixture(t), file=join(dir,"x.mena"), out=join(dir,"out");
  process.env.MENA_KEY_FILE=join(dir,"test.key");
  writeFileSync(process.env.MENA_KEY_FILE,Buffer.alloc(32,1));
  await protect(join(dir,"mena.sqlite"),file);
  await recover(file,out);
  const db=openDB(out);
  verifyAll(db);db.close();
  await assert.rejects(recover(file,out));
  writeFileSync(process.env.MENA_KEY_FILE,Buffer.alloc(32,2));
  await assert.rejects(recover(file,out+"2"));
  writeFileSync(process.env.MENA_KEY_FILE,Buffer.alloc(32,1));
  const bytes=readFileSync(file);bytes[100]^=1;writeFileSync(file,bytes);
  await assert.rejects(recover(file,out+"2"));
  assert(!existsSync(out+"2"));
  delete process.env.MENA_KEY_FILE;
});
test("F2-02 · cuatro procesos y 400 escrituras sin pérdidas",async t=>{
  const dir=fixture(t);
  await Promise.all(Array.from({length:4},async (_,i)=>{
    const proc=spawn(process.execPath,["--input-type=module","-e",`
      import {openDB,log} from "./lib/sites.mjs";
      const db=openDB(process.argv[1]);
      for(let n=0;n<100;n++){
        db.exec("BEGIN IMMEDIATE");
        log(db,"carga","prueba",1,process.argv[2]+"-"+n);
        db.exec("COMMIT");
      }
      db.close();`,dir,String(i)],{stdio:"inherit"});
    assert.equal((await once(proc,"exit"))[0],0);
  }));
  const db=openDB(dir);
  try {
    assert.equal(db.prepare("SELECT count(distinct ref) n FROM events WHERE actor='carga'").get().n,400);
    verifyAll(db);
  } finally {db.close();}
});
