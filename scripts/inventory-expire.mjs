// Execute hourly/daily via Windows Task Scheduler or cron; no authentication session required.
import {existsSync} from "node:fs";
import {join} from "node:path";
import {openDB,scope,log} from "../lib/sites.mjs";
import {load} from "../lib/store.mjs";
import {expireReservations} from "../lib/inventory-more.mjs";
import {refreshReplenishment27} from "../lib/inventory27.mjs";
const dir=process.argv[2]||"data";
if(!existsSync(join(dir,"mena.sqlite")))throw Error("No existe la base de origen");
const db=openDB(dir);
try{
 db.exec("BEGIN IMMEDIATE");let count=0,proposals=0;
 for(const {id} of db.prepare("SELECT id FROM sites").all())for(const ref of expireReservations(scope(db,id),load(scope(db,id)))){log(db,"Sistema","Reserva vencida · tarea programada",id,ref);count++;}
 if(process.argv.includes("--replenish"))for(const {id} of db.prepare("SELECT id FROM sites").all()){const local=scope(db,id),n=refreshReplenishment27(local,load(local));proposals+=n;if(n)log(db,"Sistema","Reposición · propuestas automáticas",id,String(n));}
 db.exec("COMMIT");console.log(JSON.stringify({released:count,proposals}));
}catch(e){if(db.isTransaction)db.exec("ROLLBACK");throw e;}finally{db.close();}
