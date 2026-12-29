import test from 'node:test';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {openDB,scope,verifyAll} from '../lib/sites.mjs';
import {load} from '../lib/store.mjs';
import {inspectDatabase,rehearseMigration,restorePlain} from '../lib/db-maintenance.mjs';
import {dailyBackup,verifyBackup} from '../lib/automation.mjs';
import {execute} from '../lib/security.mjs';
import {today} from '../lib/catalog.mjs';

const names=['move_concept_prod_warehouse22','reserve_product_state22','doc_kind_date22','purchase_pending22'];
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'mena-f302-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 openDB(dir).close();return {dir,path:join(dir,'mena.sqlite')};
}
function oldVersion(path){
 const db=new DatabaseSync(path);
 for(const name of names) db.exec('DROP INDEX '+name);
 db.exec('DROP TABLE notification_claim41; DROP TABLE notification_read41; DROP TABLE notification_pref41; DROP TABLE notification_rule41; DROP TABLE labor_remit40; DROP TABLE labor_change40; DROP TABLE contract_meta40; DROP TABLE norm_obligation39; DROP TABLE norm39; DROP TABLE fiscal_check39; DROP TABLE calendar_exception38; DROP TABLE calendar_policy38; DROP TABLE service_duration38; DROP TABLE clinic_template38; DROP TABLE calendar_review38; DROP TABLE privacy37; DROP TABLE asset_sale36; DROP TABLE asset_invoice36; DROP TABLE close_control35; DROP TABLE budget_commit35; DROP TABLE chart_review35; DROP TABLE asset_disposal35; DROP TABLE asset_pay35; DROP TABLE asset_acq35; DROP TABLE center_split34; DROP TABLE close_policy34; DROP TABLE close_review34; DROP TABLE provision_meta34; DROP TABLE work_budget33; DROP TABLE claim_context33; DROP TABLE quality_measure33; DROP TABLE quality_policy33; DROP TABLE material_class33; DROP TABLE work_plan33; DROP TABLE job_spec33; DROP TABLE directory_revision33; DROP TABLE sale_event32; DROP TABLE customer_refund32; DROP TABLE schedule_revision32; DROP TABLE campaign_rule32; DROP TABLE approval_revoke32; DROP TABLE sales_policy32; DROP TABLE quote_revision32; DROP TABLE cash_investigation31; DROP TABLE card_dispute31; DROP TABLE liquidity_repeat31; DROP TABLE fund_request31; DROP TABLE fund_policy31; DROP TABLE bank_group31; DROP TABLE bank_reopen31; DROP TABLE bank_policy31; DROP TABLE liquidity_plan30; DROP TABLE cash_policy30; DROP TABLE cash_difference30; DROP TABLE petty_evidence30; DROP TABLE petty_close30; DROP TABLE petty_topup30; DROP TABLE card_batch_line30; DROP TABLE bank_unmatch30; DROP TABLE bank_period30; DROP TABLE supplier_refund29; DROP TABLE note_group29; DROP TABLE receipt_unit29; DROP TABLE purchase_approval29; DROP TABLE purchase_policy29; DROP TABLE request_revision29; DROP TABLE return_part28; DROP TABLE receipt_part28; DROP TABLE receipt_meta28; DROP TABLE terms28; DROP TABLE order_close28; DROP TABLE offer_revision28; DROP TABLE transit_event27; DROP TABLE transit27; DROP TABLE reorder_proposal27; DROP TABLE count_job27; DROP TABLE cost_move27; DROP TABLE cost_average27; DROP TABLE cost_layer27; DROP TABLE serial_policy27; DROP TABLE reservation_event27; DROP TABLE reserve_lot27; DROP TABLE transfer_request26; DROP TABLE count_line26; DROP TABLE count_session26; DROP TABLE lot_hold26; DROP TABLE lot_policy26; DROP TABLE reorder26; DROP TABLE product_alias25; DROP TABLE catalog_doc25; DROP TABLE catalog_event25; DROP TABLE contract25; DROP TABLE price25; DROP TABLE approval24; DROP TABLE request23; PRAGMA user_version=21');db.close();
}
test('F3-02: diagnóstico sin creación ni migración; ensayo conserva fuente',t=>{
 const {dir,path}=fixture(t);oldVersion(path);
 const bytes=readFileSync(path);
 assert.equal(inspectDatabase(path).version,21);
 assert.throws(()=>inspectDatabase(join(dir,'missing.sqlite')),/inexistente/);
 assert(!existsSync(join(dir,'missing.sqlite')));
 const result=rehearseMigration(path);
 assert.equal(result.before.version,21);assert.equal(result.after.version,46);
 assert.equal(result.after.indexes-result.before.indexes,30);
 assert(result.aggregatesMatch);assert.deepEqual(readFileSync(path),bytes);
 const before=readFileSync(path);
 assert.equal(inspectDatabase(path).version,21);assert.deepEqual(readFileSync(path),before);
});
test('F3-02: migración v22 conserva operaciones y crea índices por sede',t=>{
 const {dir,path}=fixture(t);oldVersion(path);
 const before=new DatabaseSync(path);const original=load(before);before.close();
 const db=openDB(dir);
 assert.deepEqual(load(db),original);
 const plans=[
  ['SELECT SUM(Cambio) FROM move WHERE Concepto=? AND Producto=? AND Almacén=?',['x','y','z'],names[0]],
  ["SELECT SUM(Cantidad) FROM reserve WHERE Producto=? AND Estado='Reservada'",['x'],names[1]],
  ["SELECT Venta FROM doc WHERE Documento='Nota de crédito' AND Fecha>=? AND Fecha<=?",['2026-01-01','2026-12-31'],names[2]],
  ['SELECT id,Vence,Saldo FROM purchase WHERE Saldo>0',[],names[3]]
 ];
 for(const [q,args,index] of plans)assert(db.prepare('EXPLAIN QUERY PLAN '+q).all(...args).some(r=>r.detail.includes(index)),index);
 db.close();
 const key=('Test.F302-'+randomBytes(16).toString('hex'));execute({op:'setup',Clave:key},'',dir);
 const auth=execute({op:'login',Usuario:'admin',Clave:key},'',dir);
 const result=execute({k:'branch',data:{Nombre:auth.body.me.places[0].Nombre,Sede:'Prueba F302'},site:1,sid:auth.body.me.sid,version:auth.body.db.version},auth.cookie,dir);
 assert.equal(result.status,200,result.body.error);
 const multi=openDB(dir);
 try{for(const name of names)assert(multi.prepare("SELECT name FROM sqlite_schema WHERE type='index' AND name=?").get('s2_'+name));
  for(const [q,args,index] of plans)assert(scope(multi,2).prepare('EXPLAIN QUERY PLAN '+q).all(...args).some(r=>r.detail.includes('s2_'+index)),index);
  verifyAll(multi);
 }finally{multi.close();}
});
test('F3-02: rollback v22 si un índice entra en conflicto',t=>{
 const {dir,path}=fixture(t);oldVersion(path);
 const db=new DatabaseSync(path);db.exec('CREATE INDEX '+names[2]+' ON doc(Fecha)');db.close();
 assert.throws(()=>openDB(dir),/already exists/);
 const after=new DatabaseSync(path);
 assert.equal(after.prepare('PRAGMA user_version').get().user_version,21);
 assert(!after.prepare('SELECT name FROM sqlite_schema WHERE name=?').get(names[0]));
 after.close();
});
test('F3-02: fuente histórica inconsistente se rechaza sin modificación ni destino residual',t=>{
 const {dir,path}=fixture(t);
 const db=new DatabaseSync(path);db.exec('UPDATE prod SET Stock=Stock+1');db.close();
 const original=readFileSync(path),out=join(dir,'restore');
 assert.throws(()=>inspectDatabase(path),/existencias/);
 oldVersion(path);const inconsistent=readFileSync(path);
 assert.throws(()=>rehearseMigration(path),/existencias/);
 assert.deepEqual(readFileSync(path),inconsistent);
 assert.throws(()=>restorePlain(path,out),/existencias/);assert(!existsSync(out));
 assert.notDeepEqual(original,inconsistent);
});
test('F3-02: respaldo diario corrupto no se acepta ni se sobreescribe',async t=>{
 const {dir,path}=fixture(t),dest=join(dir,'backups'),prior=process.env.MENA_KEY_FILE;
 process.env.MENA_KEY_FILE=join(dir,'test.key');writeFileSync(process.env.MENA_KEY_FILE,Buffer.alloc(32,42));
 t.after(()=>{if(prior===undefined)delete process.env.MENA_KEY_FILE;else process.env.MENA_KEY_FILE=prior;});
 const now=new Date('2026-12-18T15:00:00Z'),r=await dailyBackup(path,dest,now);
 assert.equal((await verifyBackup(r.output)).status,'verified');
 const bad=readFileSync(r.output);bad[100]^=1;writeFileSync(r.output,bad);
 await assert.rejects(dailyBackup(path,dest,now));assert.deepEqual(readFileSync(r.output),bad);
});
test('F3-02: cuatro procesos compiten por inventario y no venden stock inexistente',async t=>{
 const {dir}=fixture(t),Clave=('Test.F302-'+randomBytes(16).toString('hex'));
 execute({op:'setup',Clave},'',dir);let a=execute({op:'login',Usuario:'admin',Clave},'',dir);
 function send(k,data){const r=execute({k,data,site:1,sid:a.body.me.sid,version:a.body.db.version},a.cookie,dir);assert.equal(r.status,200,r.body.error);a.body=r.body;return r.body.db;}
 const p=send('prod',{Nombre:'Producto carga',SKU:'CARGA302',Categoría:'Contacto',Precio:100,Costo:20,Stock:0,Mínimo:1,Máximo:40,Imagen:'Sin foto',Unidad:'Unidad',Activo:'Sí'}).prod[0];
 send('adjust',{Fecha:today(),Producto:p.id,Tipo:'Entrada',Cantidad:23,Motivo:'Carga concurrente',Almacén:a.body.db.principal});
 const stale={site:1,sid:a.body.me.sid,version:a.body.db.version};
 send('adjust',{Fecha:today(),Producto:p.id,Tipo:'Entrada',Cantidad:1,Motivo:'Ajuste concurrente',Almacén:a.body.db.principal});
 const outdated=execute({...stale,k:'pos',data:{Fecha:today(),Paciente:a.body.db.pac[0].id,Vendedor:a.body.db.staff[0].id,Documento:'Ticket',Detalle:[{product:p.id,q:1}],Almacén:a.body.db.principal,Efectivo:100}},a.cookie,dir);
 assert.equal(outdated.status,400);assert.match(outdated.body.error,/cambios recientes/i);
 const counts=await Promise.all(Array.from({length:4},async()=>{
  const proc=spawn(process.execPath,['--input-type=module','-e',`
   import {execute} from './lib/security.mjs'; import {today} from './lib/catalog.mjs';
   const [dir,product,Clave]=process.argv.slice(1);
   const auth=execute({op:'login',Usuario:'admin',Clave},'',dir);
   let successes=0,conflicts=0,rejected=0;
   for(let i=0;i<8;i++){
    for(let retry=0;retry<60;retry++){
     const state=execute(null,auth.cookie,dir).body;
     const result=execute({k:'pos',site:1,sid:state.me.sid,version:state.db.version,data:{Fecha:today(),Paciente:state.db.pac[0].id,Vendedor:state.db.staff[0].id,Documento:'Ticket',Detalle:[{product,q:1}],Almacén:state.db.principal,Efectivo:100}},auth.cookie,dir);
     if(result.status===200){successes++;break;}
     if(/cambios recientes/i.test(result.body.error)){conflicts++;continue;}
     if(!/stock|existencia|disponible|cantidad|insuficiente/i.test(result.body.error))throw Error(result.body.error);
     rejected++;break;
    }
   }
   console.log(JSON.stringify({successes,conflicts,rejected}));`,dir,p.id,Clave],{stdio:['ignore','pipe','inherit']});
  let output='';proc.stdout.on('data',d=>output+=d);assert.equal((await once(proc,'close'))[0],0);return JSON.parse(output);
 }));
 assert.equal(counts.reduce((n,x)=>n+x.successes,0),24,JSON.stringify(counts));
 assert.equal(counts.reduce((n,x)=>n+x.rejected,0),8);
 const db=openDB(dir);try{assert.equal(db.prepare('SELECT Stock FROM prod WHERE id=?').get(p.id).Stock,0);verifyAll(db);}finally{db.close();}
 console.log('F3-02 carga:',JSON.stringify(counts));
});
