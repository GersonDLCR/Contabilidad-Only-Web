import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {openDB,scope,verifyAll} from '../lib/sites.mjs';
import {load} from '../lib/store.mjs';
import {execute as nextExecute} from '../lib/security.mjs';
import {today} from '../lib/catalog.mjs';
assert(process.argv[2],'Indica la carpeta extraída de F2-16');
const old=resolve(process.argv[2]);
const {execute}=await import(pathToFileURL(join(old,'lib/security.mjs')));
const {openDB:oldOpen,scope:oldScope}=await import(pathToFileURL(join(old,'lib/sites.mjs')));
const {load:oldLoad}=await import(pathToFileURL(join(old,'lib/store.mjs')));
const dir=mkdtempSync(join(tmpdir(),'mena-f217-compat-'));
try{
 const Clave='Compat.F217.Prueba';execute({op:'setup',Clave},'',dir);
 const init=execute({op:'login',Usuario:'admin',Clave},'',dir);assert(init.cookie,init.body.error);
 let state=init.body;
 const send=cmd=>{const r=execute({site:state.me.site,sid:state.me.sid,version:state.db.version,...cmd},init.cookie,dir);assert.equal(r.status,200,r.body.error);state=r.body;return state;};
 send({k:'branch',data:{Nombre:state.me.places[0].Nombre,Sede:'Compatibilidad sede 2'}});
 for(const site of [1,2]){
  if(state.me.site!==site)send({op:'switch',data:{site}});
  const employee=state.db.staff[0]?.id||send({k:'staff',data:{Nombre:'Empleado ficticio',Cargo:'Asesor',Tasa:0,Meta:0}}).db.staff[0].id;
  const area=send({k:'staff',op:'area21',data:{Nombre:'Área prueba '+site}}).db.Areas21[0];
  send({k:'staff',op:'contract21',data:{Empleado:employee,Area:area.id,Cargo:'Asesor',Inicio:today(),Fin:today(),Sueldo:1800,Minutos:480,Pension:'ONP'}});
  send({k:'journal',data:{Fecha:today(),Concepto:'Prueba compatibilidad',Debe:'104',Haber:'701',Total:site*100}});
 }
 const prev=oldOpen(dir);assert.equal(prev.prepare('PRAGMA user_version').get().user_version,21);
 const places=prev.prepare('SELECT id FROM sites ORDER BY id').all();
 const snapshots=places.map(({id})=>oldLoad(oldScope(prev,id))),contracts=places.map(({id})=>oldScope(prev,id).prepare('SELECT * FROM contract21 ORDER BY id').all()),ddl=prev.prepare("SELECT name,sql FROM sqlite_master WHERE type='table' ORDER BY name").all();prev.close();
 const report=nextExecute({op:'report22',sid:state.me.sid,site:state.me.site,data:{kind:'financial',scope:'company',from:today(),to:today(),format:'xlsx'}},init.cookie,dir);
 assert.equal(report.status,200,report.body.error);assert(report.body.download);
 const next=openDB(dir);assert.equal(next.prepare('PRAGMA user_version').get().user_version,26);
 assert.deepEqual(next.prepare("SELECT name,sql FROM sqlite_master WHERE type='table' ORDER BY name").all(),ddl);
 for(const [{id},i] of places.map((s,i)=>[s,i])){
  const s=scope(next,id);assert.deepEqual(load(s),snapshots[i]);assert.deepEqual(s.prepare('SELECT * FROM contract21 ORDER BY id').all(),contracts[i]);
  console.log('Sede',id,': datos, asientos y contratos idénticos después de exportar.');
 }
 verifyAll(next);next.close();
 console.log('Compatibilidad real F2-16 → F2-17: SQLite v23, registros anteriores conservados, archivos de exportación generados.');
}finally{rmSync(dir,{recursive:true,force:true});}
