import {copyFileSync,mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {openDB,scope,verifyAll} from '../lib/sites.mjs';
import {permissions} from '../lib/policy.mjs';
import {notifications41} from '../lib/notifications41.mjs';
const temp=mkdtempSync(join(tmpdir(),'mena-notify-demo-')),file='demo/mena.sqlite',digest=()=>createHash('sha256').update(readFileSync(file)).digest('hex'),original=digest();
try{
 copyFileSync(file,join(temp,'mena.sqlite'));const db=openDB(temp);
 try{
  const admin=db.prepare("SELECT * FROM user WHERE Rol='Administrador' AND Estado='Activo'").get();
  const roles=['Administrador','Ventas','Contabilidad','Optometría'];const places=db.prepare('SELECT id FROM sites ORDER BY id').all();
  let max=0,total=0;
  for(const {id} of places)for(const role of roles){
   const start=performance.now(),s=scope(db,id),r=notifications41(db,s,id,{...admin,Rol:role},permissions(role),{filter:'all'},()=>null,()=>{throw Error('No mutar en consulta');});
   const ms=Math.round(performance.now()-start);max=Math.max(max,ms);assert(r.summary.total>=r.rows.length);assert(r.rows.length<=50);
   if(role==='Ventas'||role==='Optometría')assert(!r.categories.some(c=>['payroll','fiscal','contracts','asset'].includes(c.key)));
   if(role==='Administrador'){assert(r.summary.total>0);total+=r.summary.total;}
   console.log('Sede '+id+' · '+role+' · '+r.summary.total+' avisos · '+ms+' ms');
  }
  for(const table of ['notification_read41','notification_claim41','notification_pref41','notification_rule41'])assert.equal(db.prepare('SELECT count(*) n FROM '+table).get().n,0);
  verifyAll(db);console.log(places.length+' sedes, '+total+' avisos para administrador, máximo '+max+' ms por consulta.');
 }finally{db.close();}
 assert.equal(digest(),original);console.log('Plantilla original intacta.');
}finally{rmSync(temp,{recursive:true,force:true});}
