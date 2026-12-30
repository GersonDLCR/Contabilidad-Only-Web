import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,writeFileSync,mkdirSync,cpSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {readProfessionalDemo,writeProfessionalDemo} from '../lib/demo-professional.mjs';
import {scope} from '../lib/sites.mjs';
import {duplicateObligation51} from '../lib/tax51.mjs';

test('plantilla profesional verificada, inmutable y sin sesiones',t=>{
 const root=mkdtempSync(join(tmpdir(),'mena-template-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const target=join(root,'mena.sqlite'),bytes=readProfessionalDemo();
 writeProfessionalDemo(target);assert(readFileSync(target).equals(bytes));
 assert.throws(()=>writeProfessionalDemo(target),/EEXIST/);
 const sql=new DatabaseSync(target,{readOnly:true});
 try{
  assert.equal(sql.prepare('SELECT count(*) n FROM sites').get().n,4);
  assert.equal(sql.prepare('SELECT count(*) n FROM user').get().n,96);
  assert.equal(sql.prepare('SELECT count(*) n FROM sessions').get().n,0);
  assert.equal(sql.prepare('PRAGMA quick_check').get().quick_check,'ok');
  assert.deepEqual(sql.prepare('PRAGMA foreign_key_check').all(),[]);
  for(let site=1;site<=4;site++){
   const s=scope(sql,site),p=s.prepare('SELECT * FROM fiscal_profile19 ORDER BY id DESC LIMIT 1').get(),o=s.prepare('SELECT * FROM obligation19 ORDER BY id DESC LIMIT 1').get();
   assert(duplicateObligation51(s,p,o.period,o.kind.toUpperCase()),'Duplicado en sede '+site);
   assert(!duplicateObligation51(s,p,o.period,'Obligación completamente distinta'));
  }
 }finally{sql.close();}
 mkdirSync(join(root,'demo'));cpSync('demo/professional',join(root,'demo','professional'),{recursive:true});
 const part=join(root,'demo','professional','part-00.bin'),bad=readFileSync(part);bad[0]^=1;writeFileSync(part,bad);
 assert.throws(()=>readProfessionalDemo(root),/Fragmento de plantilla no verificado/);
 assert.equal(createHash('sha256').update(readFileSync('demo/mena.sqlite')).digest('hex'),'dfdae02b714d42c7e6a3d6fb682cc816e8af769d5b779576f2dfdd028cf39aed');
});
