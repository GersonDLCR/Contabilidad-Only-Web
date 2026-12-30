import {copyFileSync,mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {openDB,scope,verifyAll} from '../lib/sites.mjs';
import {permissions} from '../lib/policy.mjs';
import {buildReport22} from '../lib/reports22.mjs';
import {export22} from '../lib/report-export22.mjs';
import {reportRequirements} from '../lib/report-types22.mjs';
import {today} from '../lib/catalog.mjs';
const dir=mkdtempSync(join(tmpdir(),'mena-f316-demo-')),file='demo/mena.sqlite';
const hash=()=>createHash('sha256').update(readFileSync(file)).digest('hex'),initial=hash();
try{
 copyFileSync(file,join(dir,'mena.sqlite'));const db=openDB(dir);
 try{
  const places=db.prepare('SELECT id,company,branch FROM sites ORDER BY id').all().map(x=>({...x,Nombre:'Óptica Mena DEMO',Sede:'Sede '+x.id}));
  const rights=permissions('Administrador'),to=today(),from=new Date(Date.parse(to)-89*86400000).toISOString().slice(0,10);
  const names=new Set(scope(db,1).prepare('SELECT Nombre FROM pac').all().map(x=>x.Nombre).filter(x=>x.length>8));
  let max=0;for(const kind of Object.keys(reportRequirements)){
   const start=performance.now(),data={kind,from,to,scope:['overview','financial','commerce53'].includes(kind)?'company':'local'};
   const r=buildReport22(id=>scope(db,id),places,1,rights,data),ms=Math.round(performance.now()-start);max=Math.max(max,ms);const str=JSON.stringify(r);
   for(const name of names)assert(!str.includes(name),'Identificador de paciente en reporte');
   assert(r.sections.length&&r.canExport);const x=export22(r,'xlsx'),p=export22(r,'pdf');assert(Buffer.from(x.content,'base64').subarray(0,2).toString()==='PK');assert(Buffer.from(p.content,'base64').subarray(0,4).toString()==='%PDF');
   console.log(kind+': '+r.sections.length+' secciones · '+ms+' ms · '+Buffer.byteLength(str)+' bytes JSON');
  }
  verifyAll(db);console.log('Verificadas '+places.length+' sedes; tiempo máximo de consulta '+max+' ms.');
 }finally{db.close();}
 assert.equal(hash(),initial);console.log('Plantilla original intacta. Node '+process.version);
}finally{rmSync(dir,{recursive:true,force:true});}
