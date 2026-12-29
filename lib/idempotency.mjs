import {createHash} from "node:crypto";
import {check} from "./core.mjs";
const modules=new Set(["pos","sale","purchase","expense","journal","fund","cash","pay","stock","transfer","adjust","prod","reserve","quote","treasury","rates","rules","period","chart","asset","budget","commission","lab","warranty","doc","sire"]);
export function requestEligible(cmd){return (modules.has(cmd?.k)||cmd?.k==="order"&&["pickupNotice48","confirmPickup48"].includes(cmd.op))&&!["report22","downloadClinical","bcrpPreview23"].includes(cmd.op);}
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
export function requestFingerprint(cmd){
 return createHash("sha256").update(JSON.stringify(canonical({k:cmd.k,op:cmd.op||"save",id:cmd.id??null,source:cmd.source??null,data:cmd.data||{},...(cmd.propose===true?{propose:true}:{})}))).digest("hex");
}
export function receipt(sql,uid,site,cmd){
 if(!requestEligible(cmd)||cmd.requestId===undefined)return null;
 check(typeof cmd.requestId==="string"&&/^[a-zA-Z0-9_-]{16,80}$/.test(cmd.requestId),"Identificador de solicitud inválido");
 const fingerprint=requestFingerprint(cmd);
 const existing=sql.prepare("SELECT fingerprint FROM request23 WHERE uid=? AND site=? AND request=?").get(uid,site,cmd.requestId);
 check(!existing||existing.fingerprint===fingerprint,"Identificador ya utilizado para otra operación");
 return {fingerprint,duplicate:!!existing,record:()=>sql.prepare("INSERT INTO request23(uid,site,request,fingerprint) VALUES(?,?,?,?)").run(uid,site,cmd.requestId,fingerprint)};
}
