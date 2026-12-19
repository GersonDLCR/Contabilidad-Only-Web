import { existsSync, readdirSync, statSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { protect, recover } from './vault.mjs';
export function businessDay(now = new Date()) {
  return new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Lima'}).format(now);
}
// Inventory only: never delete a recovery copy automatically.
export function backupInventory(directory, now = new Date(), retentionDays = 30) {
  if (!Number.isInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650) throw Error('Retención inválida');
  const cutoff = new Date(businessDay(now)+'T00:00:00Z');
  cutoff.setUTCDate(cutoff.getUTCDate()-retentionDays);
  return (existsSync(directory)?readdirSync(directory,{withFileTypes:true}):[])
    .filter(e=>e.isFile() && /^Mena-auto-\d{4}-\d{2}-\d{2}\.mena$/.test(e.name))
    .map(e=>({file:e.name,bytes:statSync(join(directory,e.name)).size,review:e.name.slice(10,20)<cutoff.toISOString().slice(0,10)}));
}
export async function verifyBackup(file) {
  const dir=mkdtempSync(join(tmpdir(),"mena-backup-check-"));
  try { await recover(file,join(dir,"verified")); return {status:"verified",file}; }
  finally {rmSync(dir,{recursive:true,force:true});}
}
export async function dailyBackup(source, directory, now = new Date()) {
  if (!existsSync(source)) throw Error('Base de origen inexistente');
  const output=join(directory,`Mena-auto-${businessDay(now)}.mena`);
  if (existsSync(output)) {await verifyBackup(output); return {status:'exists',output};}
  try { await protect(source,output); }
  catch(e) { if(e.code==='EEXIST' && existsSync(output)) {await verifyBackup(output); return {status:'exists',output};} throw e; }
  return {status:'created',output};
}
