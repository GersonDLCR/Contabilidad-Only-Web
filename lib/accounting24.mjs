import {randomUUID} from "node:crypto";
import {check} from "./core.mjs";
import {today} from "./catalog.mjs";
import {isDay} from "./people-helpers.mjs";
import {requestFingerprint} from "./idempotency.mjs";
export const guarded24=({k,op="save"})=> (["journal","adjust","period"].includes(k)&&["save","toggle"].includes(op))||["closeYear20","openYear20","revalue20","reverseFx20","provision20","release20","settle20"].includes(op);
export function installApproval24(sql){
 sql.exec(`CREATE TABLE approval24(id TEXT PRIMARY KEY,site INTEGER NOT NULL REFERENCES sites(id),proposer TEXT NOT NULL REFERENCES user(id), reviewer TEXT REFERENCES user(id), command TEXT NOT NULL, fingerprint TEXT NOT NULL, version INTEGER NOT NULL, state TEXT NOT NULL CHECK(state IN ('Pendiente','Aprobada','Rechazada')), reason TEXT NOT NULL DEFAULT '', created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, resolved TEXT, CHECK(reviewer IS NULL OR reviewer<>proposer)) WITHOUT ROWID, STRICT`);
}
export function approvalView24(sql,site,user,rights){
 if(!rights.journal.includes("read"))return [];
 return sql.prepare("SELECT id,proposer,reviewer,command,version,state,reason,created,resolved FROM approval24 WHERE site=? AND (proposer=? OR ?=1) ORDER BY created DESC LIMIT 100").all(site,user.id,+rights.journal.includes("manageAdvanced")).map(x=>({...x,command:JSON.parse(x.command)})).filter(x=>rights[x.command.k]?.includes("read"));
}
export function propose24(sql,site,u,rights,cmd,version,validate){
 check(guarded24(cmd)&&rights[cmd.k]?.includes("read"),"No es una operación contable sujeta a aprobación");
 check(cmd.version===version,"Hay cambios recientes. Recarga la página.");
 const clean={k:cmd.k,op:cmd.op||"save",id:cmd.id??null,data:cmd.data||{}};
 sql.exec("SAVEPOINT approval_dry_run");
 try{validate(structuredClone(clean));}finally{sql.exec("ROLLBACK TO approval_dry_run; RELEASE approval_dry_run");}
 const id=randomUUID();sql.prepare("INSERT INTO approval24(id,site,proposer,command,fingerprint,version,state) VALUES(?,?,?,?,?,?,'Pendiente')").run(id,site,u.id,JSON.stringify(clean),requestFingerprint(clean),version);
 return id;
}
export function resolve24(sql,site,u,rights,data,version,apply){
 check(rights.journal.includes("manageAdvanced")&&rights.journal.includes("read"),"Sin permiso para aprobar o rechazar");
 const p=sql.prepare("SELECT * FROM approval24 WHERE id=? AND site=?").get(String(data.id||""),site);
 check(p&&p.state==="Pendiente","Solicitud pendiente no disponible");
 check(p.proposer!==u.id,"Se requiere otro usuario para decidir");
 const reason=String(data.reason||"").trim();check(reason.length>=10&&reason.length<=250,"Motivo de 10 a 250 caracteres requerido");
 check(["Aprobada","Rechazada"].includes(data.decision),"Decisión inválida");
 if(data.decision==="Aprobada"){
  check(p.version===version,"Solicitud desactualizada: recházala y genera otra");
  const cmd=JSON.parse(p.command);check(guarded24(cmd)&&requestFingerprint(cmd)===p.fingerprint,"Integridad de solicitud inválida");
  apply({...cmd,version});
 }
 sql.prepare("UPDATE approval24 SET state=?,reviewer=?,reason=?,resolved=CURRENT_TIMESTAMP WHERE id=?").run(data.decision,u.id,reason,p.id);
 return p.id;
}
export function bankAccountsAt24(s,d,day){
 const accounts=s.prepare("SELECT id,name,currency FROM bank_account16 WHERE currency='USD'").all().map(a=>({...a,amount:0,book:0}));
 const map=new Map(accounts.map(a=>[a.id,a])),journal=new Map(d.journal.map(j=>[j.id,j])),linked=new Set();
 for(const l of s.prepare("SELECT * FROM bank_link16").all()){
  const a=map.get(l.account),j=journal.get(l.jid);if(!a||!j||j.Fecha>day)continue;
  a.amount+=l.amount;a.book+=l.book;linked.add(l.jid);
 }
 const kinds=new Map(s.prepare("SELECT id,kind FROM books4").all().map(b=>[b.id,b.kind]));
 const parts=new Map(s.prepare("SELECT * FROM parts4").all().map(p=>[p.jid,p]));
 const unresolved=d.journal.filter(j=>j.Fecha<=day&&(j.Debe==="10412"||j.Haber==="10412")&&!linked.has(j.id)&&!["Revaluación20","Reversión revaluación20"].includes(kinds.get(parts.get(j.id)?.book))).map(j=>j.id);
 for(const batch of s.prepare("SELECT * FROM fx_batch20").all())if(batch.day<=day&&(!batch.reversed_day||batch.reversed_day>day)){
  for(const x of JSON.parse(batch.detail))if(x.kind==="bank"){if(map.has(x.account))map.get(x.account).book+=x.difference;else unresolved.push(batch.id);}
 }
 return {accounts,unresolved};
}
export function ledgerAt24(s,d,day){
 check(isDay(day)&&day<=today(),"Fecha de corte inválida");
 const books=new Map(s.prepare("SELECT * FROM books4").all().map(b=>[b.id,b]));
 const parts=new Map(s.prepare("SELECT * FROM parts4").all().map(p=>[p.jid,p]));
 const map=new Map(), totals=new Map();let missing=0;
 for(const j of d.journal){
  if(j.Fecha>day)continue;
  const b=books.get(parts.get(j.id)?.book);if(!b)missing++;
  for(const [account,debit,credit] of [[j.Debe,j.Total,0],[j.Haber,0,j.Total]]){
   const source=b?.source||"Sin comprobante identificado",key=JSON.stringify([account,source]);
   const x=map.get(key)||{account,source,debit:0,credit:0,balance:0};
   x.debit+=debit;x.credit+=credit;x.balance+=debit-credit;map.set(key,x);
   const t=totals.get(account)||{account,debit:0,credit:0,balance:0};t.debit+=debit;t.credit+=credit;t.balance+=debit-credit;totals.set(account,t);
  }
 }
 return {day,missing,rows:[...map.values()].sort((a,b)=>a.account.localeCompare(b.account)||a.source.localeCompare(b.source)),totals:[...totals.values()].sort((a,b)=>a.account.localeCompare(b.account)),banks:bankAccountsAt24(s,d,day)};
}

export function verifyApproval24(sql){
 for(const p of sql.prepare("SELECT * FROM approval24").all()){
  const cmd=JSON.parse(p.command);
  check(guarded24(cmd)&&requestFingerprint(cmd)===p.fingerprint,"Solicitud contable inconsistente");
  check(p.state==="Pendiente"?p.reviewer===null&&p.resolved===null:!!p.reviewer&&p.reviewer!==p.proposer&&!!p.resolved,"Decisión contable inconsistente");
 }
}
