import {restorePlain} from '../lib/db-maintenance.mjs';
import {writeProfessionalDemo} from '../lib/demo-professional.mjs';
import {fileURLToPath} from 'node:url';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
if(process.env.MENA_MODE==="real")throw Error("No instales datos ficticios en modo real.");
const [target='data',...rest]=process.argv.slice(2);
if(rest.length>1||(rest.length===1&&rest[0]!=='--historical'))throw Error('Uso: npm run demo:install -- directorio-nuevo [--historical]');
const historical=rest[0]==='--historical',tmp=mkdtempSync(join(tmpdir(),'mena-instalar-'));
try{
 const source=historical?fileURLToPath(new URL('../demo/mena.sqlite',import.meta.url)):join(tmp,'mena.sqlite');
 if(!historical)writeProfessionalDemo(source,fileURLToPath(new URL('../',import.meta.url)));
 console.log('Demo ficticia instalada:',restorePlain(source,target));
 console.log('Usuario de demostración: admin / Mena-Demo-2026! (no usar con datos reales).');
}catch(e){console.error('No se instaló la demo; el destino debe ser nuevo:',e.message);process.exitCode=1;}
finally{rmSync(tmp,{recursive:true,force:true});}
