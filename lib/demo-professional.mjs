// The original demo/mena.sqlite is a historical regression fixture.
// The current, immutable professional template is compressed to keep the deployment small.
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';

export const professionalDir='demo/professional';
const limit=32*1024*1024;
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
export function readProfessionalDemo(root=process.cwd()){
 const dir=resolve(root,professionalDir);
 const m=JSON.parse(readFileSync(join(dir,'manifest.json'),'utf8'));
 if(m.format!==1||m.schema!==46||m.sites!==4||!Array.isArray(m.parts)||m.parts.length<1||m.parts.length>32||
 !Number.isSafeInteger(m.bytes)||m.bytes<1024||m.bytes>limit||!(/^[a-f0-9]{64}$/).test(m.sha256))throw Error('Plantilla profesional no reconocida.');
 const parts=m.parts.map((p,i)=>{
  if(p.name!=='part-'+String(i).padStart(2,'0')+'.bin'||!Number.isSafeInteger(p.bytes)||p.bytes<=0||p.bytes>256*1024)throw Error('Fragmento de plantilla inválido.');
  const bytes=readFileSync(join(dir,p.name));if(bytes.length!==p.bytes||digest(bytes)!==p.sha256)throw Error('Fragmento de plantilla no verificado.');return bytes;
 });
 const bytes=gunzipSync(Buffer.concat(parts),{maxOutputLength:limit});
 if(bytes.length!==m.bytes||digest(bytes)!==m.sha256||bytes.subarray(0,16).toString('binary')!=='SQLite format 3\0')throw Error('Plantilla profesional no verificada.');
 return bytes;
}
export function writeProfessionalDemo(target,root=process.cwd()){
 writeFileSync(target,readProfessionalDemo(root),{mode:0o600,flag:'wx'});
}
