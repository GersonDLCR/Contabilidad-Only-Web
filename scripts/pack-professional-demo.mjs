// Package a verified output of demo-professional.mjs. Never packages a live database.
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync,existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {DatabaseSync} from 'node:sqlite';
const [source,output]=process.argv.slice(2);
assert(source&&output,'Uso: node scripts/pack-professional-demo.mjs directorio-generado directorio-nuevo');
const dir=resolve(source),target=resolve(output);assert(!existsSync(target),'Destino existente');
const bytes=readFileSync(join(dir,'template.sqlite')),compressed=readFileSync(join(dir,'mena-profesional.sqlite.gz'));
assert(gunzipSync(compressed,{maxOutputLength:32*1024*1024}).equals(bytes));
const sha=b=>createHash('sha256').update(b).digest('hex');
const sql=new DatabaseSync(join(dir,'template.sqlite'),{readOnly:true});
try{
 assert.equal(sql.prepare('PRAGMA user_version').get().user_version,46);
 assert.equal(sql.prepare('SELECT count(*) n FROM sites').get().n,4);
 assert.equal(sql.prepare('SELECT count(*) n FROM sessions').get().n,0);
 assert.equal(sql.prepare('SELECT count(*) n FROM user WHERE Usuario LIKE ?').get('%.s%').n,72);
 assert.equal(sql.prepare('SELECT count(*) n FROM user').get().n,96);
 assert.equal(sql.prepare('PRAGMA quick_check').get().quick_check,'ok');
 assert.deepEqual(sql.prepare('PRAGMA foreign_key_check').all(),[]);
}finally{sql.close();}
mkdirSync(target,{recursive:false});
const parts=[],size=192*1024;
for(let i=0,j=0;i<compressed.length;i+=size,j++){
 const name='part-'+String(j).padStart(2,'0')+'.bin',b=compressed.subarray(i,i+size);
 writeFileSync(join(target,name),b,{flag:'wx'});
 parts.push({name,bytes:b.length,sha256:sha(b)});
}
const manifest={format:1,schema:46,sites:4,bytes:bytes.length,sha256:sha(bytes),parts};
writeFileSync(join(target,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({bytes:bytes.length,compressed:compressed.length,parts:parts.length,sha256:manifest.sha256}));
