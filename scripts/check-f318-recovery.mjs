// Complete isolated recovery rehearsal using the fictional template only.
import assert from 'node:assert/strict';
import {copyFileSync,mkdtempSync,rmSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomBytes,createHash} from 'node:crypto';
import {runDailyMaintenance,verifyBackup} from '../lib/automation.mjs';
import {recover} from '../lib/vault.mjs';
import {inspectDatabase} from '../lib/db-maintenance.mjs';
import {openDB} from '../lib/sites.mjs';
const dir=mkdtempSync(join(tmpdir(),'mena-rehearsal-f318-')),template='demo/mena.sqlite',digest=file=>createHash('sha256').update(readFileSync(file)).digest('hex'),original=digest(template);
const previous=process.env.MENA_KEY_FILE;
try{
 process.env.MENA_KEY_FILE=join(dir,'test.key');writeFileSync(process.env.MENA_KEY_FILE,randomBytes(32),{mode:0o600});
 const source=join(dir,'mena.sqlite'),backups=join(dir,'backups');copyFileSync(template,source);openDB(dir).close();
 const before=inspectDatabase(source),start=performance.now();
 const {result}=await runDailyMaintenance(source,backups),same=await runDailyMaintenance(source,backups);
 assert.equal(result.status,'created');assert.equal(same.result.status,'exists');
 const recovered=await recover(result.output,join(dir,'restored'));
 assert.deepEqual(inspectDatabase(recovered),before);
 const verified=await verifyBackup(result.output);assert.deepEqual(verified.summary,before);
 const oldHash=digest(result.output),corrupt=join(dir,'corrupt.mena'),bytes=readFileSync(result.output);bytes[bytes.length-1]^=1;writeFileSync(corrupt,bytes);
 await assert.rejects(recover(corrupt,join(dir,'rejected')));
 assert.equal(digest(result.output),oldHash);assert.equal(digest(template),original);
 console.log(JSON.stringify({sites:before.sites.length,tables:before.tables,indexes:before.indexes,elapsedMs:Math.round(performance.now()-start),restored:true,corruptionRejected:true,templateUnchanged:true},null,2));
}finally{if(previous===undefined)delete process.env.MENA_KEY_FILE;else process.env.MENA_KEY_FILE=previous;rmSync(dir,{recursive:true,force:true});}
