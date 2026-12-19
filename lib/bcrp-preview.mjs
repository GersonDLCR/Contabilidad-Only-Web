import {randomUUID} from "node:crypto";
const entries=new Map(),ttl=5*60*1000;
function clean(now){for(const [id,v] of entries)if(v.expires<=now)entries.delete(id);}
export function savePreview(sid,site,day,rows,now=Date.now()){
 clean(now);
 while(entries.size>=128)entries.delete(entries.keys().next().value);
 const id=randomUUID();entries.set(id,{sid,site,day,rows:structuredClone(rows),expires:now+ttl});
 return id;
}
export function readPreview(id,sid,site,day,expected,now=Date.now()){
 clean(now);const v=entries.get(id);
 if(!v||v.sid!==sid||v.site!==site||v.day!==day||JSON.stringify(expected)!==JSON.stringify(v.rows.map(r=>r.Cambio)))return null;
 return structuredClone(v.rows);
}
