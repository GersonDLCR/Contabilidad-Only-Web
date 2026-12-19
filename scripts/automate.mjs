import { dailyBackup, backupInventory } from '../lib/automation.mjs';
const source='data/mena.sqlite', directory='data/respaldos';
try {
  const result=await dailyBackup(source,directory);
  console.log(JSON.stringify({result,inventory:backupInventory(directory)},null,2));
} catch(e) { console.error('Tarea de respaldo fallida:',e.message); process.exitCode=1; }
