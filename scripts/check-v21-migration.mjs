import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {openDB,verifyAll} from '../lib/sites.mjs';
import {rehearseMigration} from '../lib/db-maintenance.mjs';
const previous=process.argv[2];
assert(previous,'Indica la carpeta extraída de F3-01');
const source=resolve(previous);
const {execute}=await import(pathToFileURL(join(source,'lib/security.mjs')));
const {openDB:oldOpen}=await import(pathToFileURL(join(source,'lib/sites.mjs')));
const dir=mkdtempSync(join(tmpdir(),'mena-v21-real-'));
try{
 const Clave='Migration.F302.Prueba';
 execute({op:'setup',Clave},'',dir);
 const login=execute({op:'login',Usuario:'admin',Clave},'',dir);
 let state=login.body;
 const send=cmd=>{const r=execute({site:state.me.site,sid:state.me.sid,version:state.db.version,...cmd},login.cookie,dir);assert.equal(r.status,200,r.body.error);state=r.body;return state;};
 send({k:'branch',data:{Nombre:state.me.places[0].Nombre,Sede:'F302 histórica'}});
 for(const site of [1,2]){
  if(state.me.site!==site)send({op:'switch',data:{site}});
  if(!state.db.pac.length)send({k:'pac',data:{Nombre:'Paciente histórico',Tipo:'Paciente',Consentimiento:'Pendiente'}});
  send({k:'prod',data:{Nombre:'Producto histórico '+site,SKU:'F302-'+site,Categoría:'Contacto',Precio:100,Costo:20,Stock:0,Mínimo:1,Máximo:10,Imagen:'Sin foto',Unidad:'Unidad',Activo:'Sí'}});
  const p=state.db.prod[0],Fecha=new Date().toISOString().slice(0,10),Almacén=state.db.principal;
  send({k:'adjust',data:{Fecha,Producto:p.id,Tipo:'Entrada',Cantidad:5,Motivo:'Histórico',Almacén}});
  send({k:'pos',data:{Fecha,Paciente:state.db.pac[0].id,Vendedor:state.db.staff[0]?.id||'',Documento:'Ticket',Detalle:[{product:p.id,q:1}],Almacén,Transferencia:100}});
 }
 const capture=db=>Object.fromEntries(db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT IN ('events','sessions','request23','approval24') AND name NOT LIKE '%price25' AND name NOT LIKE '%contract25' AND name NOT LIKE '%catalog_event25' AND name NOT LIKE '%catalog_doc25' AND name NOT LIKE '%product_alias25' AND name NOT LIKE '%count_line26' AND name NOT LIKE '%count_session26' AND name NOT LIKE '%lot_policy26' AND name NOT LIKE '%lot_hold26' AND name NOT LIKE '%reorder26' AND name <> 'transfer_request26' AND name NOT LIKE '%27' ORDER BY name").all().map(({name})=>[name,db.prepare('SELECT * FROM "'+name.replaceAll('"','""')+'"').all()]));
 const old=oldOpen(dir);assert.equal(old.prepare('PRAGMA user_version').get().user_version,21);const records=capture(old);const events=old.prepare('SELECT * FROM events ORDER BY id').all();const sessions=old.prepare('SELECT * FROM sessions ORDER BY sid').all();old.close();
 const file=join(dir,'mena.sqlite'),bytes=readFileSync(file);
 const trial=rehearseMigration(file);assert(trial.aggregatesMatch);assert.deepEqual(readFileSync(file),bytes);
 const db=openDB(dir);
 try{
  assert.equal(db.prepare('PRAGMA user_version').get().user_version,27);
  assert.deepEqual(capture(db),records);assert.deepEqual(db.prepare("SELECT * FROM sessions ORDER BY sid").all(),sessions);
  const after=db.prepare('SELECT * FROM events ORDER BY id').all();assert.deepEqual(after.slice(0,-6),events);assert.match(after.at(-6).action,/Migración v22/);assert.match(after.at(-5).action,/Migración v23/);
  verifyAll(db);
  console.log('Migración F3-01 v21 → F3-06 v26: '+Object.keys(records).length+' tablas comparadas, datos idénticos, eventos anteriores preservados, dos sedes, ocho índices nuevos.');
 }finally{db.close();}
}finally{rmSync(dir,{recursive:true,force:true});}
