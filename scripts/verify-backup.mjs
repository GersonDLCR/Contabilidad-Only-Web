import {verifyBackup} from "../lib/automation.mjs";
const [file,...extra]=process.argv.slice(2);
if(!file||extra.length)throw Error("Uso: npm run backup:verify -- archivo.mena");
try{console.log(await verifyBackup(file));}catch(e){console.error("Respaldo no verificable:",e.message);process.exitCode=1;}
