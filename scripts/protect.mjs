import {existsSync} from "node:fs";
import {protect} from "../lib/vault.mjs";
import {dailyBackup} from "../lib/automation.mjs";
const source="data/mena.sqlite", directory="data/respaldos";
const auto=process.argv.includes("--auto");
if(auto){if(existsSync(source)) console.log("Respaldo diario",await dailyBackup(source,directory));}
else console.log("Respaldo cifrado",await protect(source,directory+"/Mena-"+new Date().toISOString().replace(/[:.]/g,"-")+".mena"));
