import { existsSync, readdirSync, statSync, mkdtempSync, rmSync, mkdirSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { inspectDatabase } from './db-maintenance.mjs';
import { setTimeout as sleep } from 'node:timers/promises';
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
  try { const restored=await recover(file,join(dir,"verified")); return {status:"verified",file,summary:inspectDatabase(restored)}; }
  finally {rmSync(dir,{recursive:true,force:true});}
}
export async function dailyBackup(source, directory, now = new Date()) {
  if (!existsSync(source)) throw Error('Base de origen inexistente');
  const output=join(directory,`Mena-auto-${businessDay(now)}.mena`);
  if (existsSync(output)) {await verifyBackup(output); return {status:'exists',output};}
  try { await protect(source,output); }
  catch(e) { if(e.code==='EEXIST' && existsSync(output)) {await verifyBackup(output); return {status:'exists',output};} throw e; }
  await verifyBackup(output);
  return {status:'created',output};
}

// Never transmit keys, file paths, data, exception details or restore contents into logs.
const retryable=e=>['EBUSY','EAGAIN','SQLITE_BUSY','SQLITE_LOCKED'].includes(e?.code)||[5,6].includes(Number(e?.errcode)&255);
export async function runDailyMaintenance(source,directory,{now=new Date(),attempts=3,delay=500,task=dailyBackup}={}){
 if(process.env.VERCEL==='1')throw Error('El respaldo programado sólo está disponible en modo local.');
 if(!Number.isInteger(attempts)||attempts<1||attempts>3||!Number.isInteger(delay)||delay<0||delay>5000)throw Error('Política de reintentos inválida');
 mkdirSync(directory,{recursive:true,mode:0o700});
 const event=(outcome,attempt,reason)=>appendFileSync(join(directory,'maintenance.jsonl'),JSON.stringify({at:new Date().toISOString(),day:businessDay(now),task:'daily-backup',outcome,attempt,...(reason?{reason}:{})})+'\n',{mode:0o600});
 for(let i=1;i<=attempts;i++){
  let result;
  try{result=await task(source,directory,now);}
  catch(e){
   const again=retryable(e)&&i<attempts;
   event(again?'retry':'failed',i,retryable(e)?'TEMPORARY_CONTENTION':'BACKUP_NOT_VERIFIED');
   if(!again)throw Error('Respaldo no verificado. Revisa el origen, copia, clave y espacio; no se eliminó ninguna copia.',{cause:e});
   await sleep(delay*i);continue;
  }
  event(result.status==='created'?'created-verified':'existing-verified',i);
  return {result,attempt:i,inventory:backupInventory(directory,now)};
 }
}
