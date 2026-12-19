import {rehearseMigration} from "../lib/db-maintenance.mjs";
const [source="data/mena.sqlite",...extra]=process.argv.slice(2);
try{
 if(extra.length) throw Error("Indica solo una ruta SQLite");
 const result=rehearseMigration(source);
 console.log(JSON.stringify(result,null,2));
 if(!result.aggregatesMatch) process.exitCode=1;
}catch(e){console.error("Ensayo de migración fallido:",e.message);process.exitCode=1;}
