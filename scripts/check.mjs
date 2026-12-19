import {inspectDatabase} from "../lib/db-maintenance.mjs";
const [source="data/mena.sqlite",...extra]=process.argv.slice(2);
try{
 if(extra.length) throw Error("Indica solo una ruta SQLite");
 const result=inspectDatabase(source);
 console.log(JSON.stringify(result,null,2));
}catch(e){console.error("Comprobación fallida:",e.message);process.exitCode=1;}
