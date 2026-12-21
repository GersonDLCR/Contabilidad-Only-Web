import assert from 'node:assert/strict';
import {copyFileSync,mkdtempSync,rmSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {openDB,scope,verifyAll} from '../lib/sites.mjs';
import {permissions} from '../lib/policy.mjs';
import {cpe43} from '../lib/cpe43.mjs';
const root=mkdtempSync(join(tmpdir(),'mena-cpe-demo-')),template='demo/mena.sqlite',hash=b=>createHash('sha256').update(b).digest('hex'),original=hash(readFileSync(template)),evidence=process.env.MENA_CPE_EVIDENCE;
try{
 copyFileSync(template,join(root,'mena.sqlite'));const db=openDB(root);
 try{
  let count=0;for(const {id} of db.prepare('SELECT id FROM sites ORDER BY id').all()){
   const s=scope(db,id),r=permissions('Administrador'),env=s.prepare('SELECT doc FROM fiscal_envelope19').all();assert(env.length);
   for(const {doc} of env){
    const v=cpe43(s,r,{id:doc,action:'validate'}).validation;assert(v.integrity);assert(v.events.length>0);
    for(const action of ['xml','pdf','ticket','package','receipt']){
     const f=cpe43(s,r,{id:doc,action,event:v.events[0].id}).download,b=Buffer.from(f.content,'base64');assert.equal(hash(b),f.sha256);count++;
     if(evidence&&id===1&&['pdf','ticket'].includes(action)){mkdirSync(evidence,{recursive:true});writeFileSync(join(evidence,action+'.pdf'),b);}
    }
    assert.throws(()=>cpe43(s,permissions('Ventas'),{id:doc,action:'xml'}),/permiso/);
   }
   const day=s.prepare('SELECT day FROM fiscal_snapshot19 ORDER BY day DESC LIMIT 1').get().day,summary=cpe43(s,r,{action:'summary',day}).summary;assert(summary.environment==='LOCAL_TEST');assert(summary.groups.length);
   console.log('Sede '+id+' · '+env.length+' expedientes preparados · controles íntegros');
  }
  verifyAll(db);console.log(count+' descargas verificadas. Integridad global correcta.');
 }finally{db.close();}
 assert.equal(hash(readFileSync(template)),original);console.log('Plantilla original intacta.');
}finally{rmSync(root,{recursive:true,force:true});}
