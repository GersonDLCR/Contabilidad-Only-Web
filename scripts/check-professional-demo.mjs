// Read the published template, verify all branches and log into each pre-created professional account.
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomBytes,createHash} from 'node:crypto';
import {readProfessionalDemo} from '../lib/demo-professional.mjs';
import {openDB,scope,verifyAll} from '../lib/sites.mjs';
import {execute} from '../lib/security.mjs';
import {roles} from '../lib/policy.mjs';
import {initialWorkspace,canNavigate,buildWorkspace} from '../lib/role-workspace-f403.mjs';
import {derive} from '../lib/views.mjs';
import {today} from '../lib/catalog.mjs';
const root=mkdtempSync(join(tmpdir(),'mena-professional-check-')),raw=readProfessionalDemo(),oldHash=createHash('sha256').update(readFileSync('demo/mena.sqlite')).digest('hex');
const keys=['pac','prod','staff','vendor','agenda','rx','clinical6','links5','sale','quote','purchase','reserve','move','journal','pay','expense','doc','lab','warranty','payroll21','shifts21','asset','budget','fiscal_envelope19','obligation19','adjust','fund','period','cash','request15','purchase_order15','claim18','count_job27','quote_followup46'];
try{
 writeFileSync(join(root,'mena.sqlite'),raw,{mode:0o600});
 const db=openDB(root);let users,counts;
 try{
  verifyAll(db);assert.equal(db.prepare('PRAGMA user_version').get().user_version,46);
  assert.equal(db.prepare('PRAGMA quick_check').get().quick_check,'ok');assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
  assert.equal(db.prepare('SELECT count(*) n FROM sessions').get().n,0);assert.equal(db.prepare('SELECT count(*) n FROM factors').get().n,0);
  assert.deepEqual(db.prepare('SELECT status FROM transit27 ORDER BY origin').all().map(x=>x.status),['Solicitado','En tránsito','Parcial','Recibido']);
  users=db.prepare("SELECT u.Usuario,u.Rol,s.reset FROM user u JOIN security s ON s.uid=u.id WHERE u.Estado='Activo' ORDER BY u.Usuario").all();assert.equal(users.length,96);
  counts=[1,2,3,4].map(site=>{const s=scope(db,site);const c=Object.fromEntries(keys.map(k=>[k,(k==='quote_followup46'?db.prepare('SELECT count(*) n FROM quote_followup46 WHERE site=?').get(site):s.prepare('SELECT count(*) n FROM "'+k+'"').get()).n]));for(const k of keys)assert(c[k]>0,`Sede ${site}: ${k} vacío`);assert(c.sale>=140&&c.pac>=85&&c.prod>=40&&c.staff>=12&&c.purchase>=40);return{site,...c};});
 }finally{db.close();}
 const admin=execute({op:'login',Usuario:'admin',Clave:'Mena-Demo-2026!'},'',root);assert(admin.cookie,admin.body.error);let st=admin.body;
 let reconciliations=0,maxBytes=0;
 for(const site of [1,2,3,4]){
  if(st.me.site!==site){const res=execute({op:'switch',site:st.me.site,sid:st.me.sid,version:st.db.version,data:{site}},admin.cookie,root);assert.equal(res.status,200,res.body.error);st=res.body;}
  maxBytes=Math.max(maxBytes,Buffer.byteLength(JSON.stringify(st)));assert(maxBytes<4*1024*1024,'Respuesta demasiado grande para Vercel');
  const result=execute({op:'diagnostic42',site,sid:st.me.sid},admin.cookie,root);assert.equal(result.status,200,result.body.error);
  assert.equal(result.body.diagnostic.rows.length,11);for(const row of result.body.diagnostic.rows)assert.equal(row.difference,0,site+' '+row.concept);reconciliations+=11;
  console.log('Sede',site,'11 conciliaciones; filas',JSON.stringify(counts[site-1]));
 }
 let logins=1;let rolesSeen=new Set(['Administrador']);
 for(const u of users.filter(x=>x.Usuario!=='admin')){
  assert.equal(u.reset,1,u.Usuario);
  const next='Test.Professional-'+randomBytes(16).toString('hex'),a=execute({op:'login',Usuario:u.Usuario,Clave:'Mena-Temporal-2026!',nueva:next},'',root);
  assert.equal(a.status,200,u.Usuario+': '+a.body.error);assert(a.cookie,u.Usuario);assert.equal(a.body.me.Rol,u.Rol);
  const {me,db}=a.body,site=Number(u.Usuario.match(/\.s([1-4])$/)?.[1]||u.Usuario.match(/^demo([1-4])-/)?.[1]||0);
  rolesSeen.add(me.Rol);assert(canNavigate(me,initialWorkspace(me)));
  if(site){assert.deepEqual(me.places.map(x=>x.id),[site]);assert.equal(me.site,site);}
  else assert.equal(me.places.length,4);
  const model=buildWorkspace(me,derive(db),today());
  if(me.Rol==='Contador físico'){assert.equal(initialWorkspace(me),'stock');assert.equal(model.metrics.length,0);assert(db.prod.every(p=>!Object.hasOwn(p,'Stock')&&!Object.hasOwn(p,'Costo')));assert.equal(db.move.length,0);assert(db.Controles27.some(c=>c.state==='Captura'));}
  if(!me.rights.journal.includes('read'))assert(db.move.every(x=>!Object.hasOwn(x,'Valor')));
  if(me.Rol==='Auditor')assert(!me.rights.journal.includes('create'));
  const logout=execute({op:'logout',site:me.site,sid:me.sid},a.cookie,root);assert.equal(logout.status,200);logins++;
 }
 assert.deepEqual(rolesSeen,new Set(roles));
 assert.equal(oldHash,createHash('sha256').update(readFileSync('demo/mena.sqlite')).digest('hex'));
 assert(raw.equals(readProfessionalDemo()));
 console.log(JSON.stringify({logins,profiles:rolesSeen.size,sites:4,reconciliations,maxBytes,counts,templateUnchanged:true},null,2));
}finally{rmSync(root,{recursive:true,force:true});}
