import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {businessDay,backupInventory,dailyBackup} from '../lib/automation.mjs';
import {openDB} from '../lib/sites.mjs';
import {recover} from '../lib/vault.mjs';
import {randomBytes} from 'node:crypto';
test('F2-18: fecha Lima e inventario de retención no destructivo',t=>{
 const dir=mkdtempSync(join(tmpdir(),'mena-auto-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const now=new Date('2026-12-18T02:00:00Z');assert.equal(businessDay(now),'2026-12-17');
 writeFileSync(join(dir,'Mena-auto-2026-10-01.mena'),'old');writeFileSync(join(dir,'Mena-auto-2026-12-17.mena'),'new');writeFileSync(join(dir,'manual.mena'),'manual');
 assert.deepEqual(backupInventory(dir,now).map(x=>x.review),[true,false]);assert.equal(backupInventory(dir,now).length,2);assert.throws(()=>backupInventory(dir,now,0));
});
test('F2-18: respaldo diario idempotente y recuperable',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'mena-auto-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const prior=process.env.MENA_KEY_FILE;process.env.MENA_KEY_FILE=join(dir,'key');writeFileSync(process.env.MENA_KEY_FILE,randomBytes(32));t.after(()=>{if(prior===undefined)delete process.env.MENA_KEY_FILE;else process.env.MENA_KEY_FILE=prior;});
 openDB(dir).close();const source=join(dir,'mena.sqlite'),dest=join(dir,'backups'),now=new Date('2026-12-18T02:00:00Z');
 const a=await dailyBackup(source,dest,now);assert.equal(a.status,'created');assert.equal((await dailyBackup(source,dest,now)).status,'exists');await recover(a.output,join(dir,'restored'));await assert.rejects(dailyBackup(join(dir,'missing'),dest,now),/inexistente/);
});
