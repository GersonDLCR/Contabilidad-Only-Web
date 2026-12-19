import {restorePlain} from '../lib/db-maintenance.mjs';
import {fileURLToPath} from 'node:url';
if(process.env.MENA_MODE==="real")throw Error("No instales datos ficticios en modo real.");
const [target='data',...rest]=process.argv.slice(2);
if(rest.length)throw Error('Uso: npm run demo:install -- directorio-nuevo');
try{
 const source=fileURLToPath(new URL('../demo/mena.sqlite',import.meta.url));
 console.log('Demo ficticia instalada:',restorePlain(source,target));
 console.log('Usuario de demostración: admin / Mena-Demo-2026! (no usar con datos reales).');
}catch(e){console.error('No se instaló la demo; el destino debe ser nuevo:',e.message);process.exitCode=1;}
