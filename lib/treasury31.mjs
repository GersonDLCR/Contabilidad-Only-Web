import {check} from './core.mjs';
import {today} from './catalog.mjs';
import {decimal} from './money.mjs';
export const all31=(s,q,...a)=>s.prepare(q).all(...a);
export const get31=(s,q,...a)=>s.prepare(q).get(...a);
export const put31=(s,q,...a)=>s.prepare(q).run(...a);
export const is31=s=>get31(s,'PRAGMA user_version').user_version>=31;
export function installTreasury31(s,q){
 for(const ddl of [
 "CREATE TABLE bank_policy31(id INTEGER PRIMARY KEY,required INTEGER NOT NULL CHECK(required IN (0,1)),actor TEXT NOT NULL,reason TEXT NOT NULL,day TEXT NOT NULL) STRICT",
 "CREATE TABLE bank_reopen31(period INTEGER PRIMARY KEY REFERENCES bank_period30(id),actor TEXT NOT NULL,reason TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT",
 "CREATE TABLE bank_group31(id INTEGER PRIMARY KEY,account INTEGER NOT NULL REFERENCES bank_account16(id),statements TEXT NOT NULL,journals TEXT NOT NULL,amount INTEGER NOT NULL,actor TEXT NOT NULL,reason TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,removed TEXT,remove_reason TEXT) STRICT",
 "CREATE TABLE fund_policy31(id INTEGER PRIMARY KEY,limit_amount INTEGER NOT NULL CHECK(limit_amount>=0),threshold INTEGER NOT NULL CHECK(threshold>=0),actor TEXT NOT NULL,reason TEXT NOT NULL) STRICT",
 "CREATE TABLE fund_request31(id INTEGER PRIMARY KEY,reference TEXT NOT NULL UNIQUE,detail TEXT NOT NULL,actor TEXT NOT NULL,day TEXT NOT NULL,decision TEXT,reviewer TEXT,reason TEXT,fund INTEGER REFERENCES petty16(id)) STRICT",
 "CREATE TABLE liquidity_repeat31(id INTEGER PRIMARY KEY,detail TEXT NOT NULL,actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT",
 "CREATE TABLE card_dispute31(id INTEGER PRIMARY KEY,payment TEXT NOT NULL REFERENCES pay(id),reference TEXT NOT NULL UNIQUE,amount INTEGER NOT NULL CHECK(amount>0),reason TEXT NOT NULL,actor TEXT NOT NULL,day TEXT NOT NULL,resolution TEXT,reviewer TEXT) STRICT",
 "CREATE TABLE cash_investigation31(id INTEGER PRIMARY KEY,turn TEXT NOT NULL REFERENCES cash_count16(turn),actor TEXT NOT NULL,day TEXT NOT NULL,detail TEXT NOT NULL) STRICT"
 ])s.exec(q(ddl));
}
export const bankPolicy31=s=>is31(s)?get31(s,'SELECT * FROM bank_policy31 ORDER BY id DESC LIMIT 1')||{required:0}:{required:0};
export const fundPolicy31=s=>get31(s,'SELECT * FROM fund_policy31 ORDER BY id DESC LIMIT 1')||{limit_amount:0,threshold:0};
export const activePeriods31=(s,a)=>all31(s,is31(s)?'SELECT * FROM bank_period30 WHERE account=? AND id NOT IN (SELECT period FROM bank_reopen31) ORDER BY finish DESC':'SELECT * FROM bank_period30 WHERE account=? ORDER BY finish DESC',a);
export const groups31=s=>is31(s)?all31(s,'SELECT * FROM bank_group31 WHERE removed IS NULL').map(x=>({...x,statements:JSON.parse(x.statements),journals:JSON.parse(x.journals)})):[];
export function groupMatch31(s,statement,jid){return groups31(s).find(g=>g.statements.includes(statement)||g.journals.includes(jid));}
export function parseOFX31(raw,currency){
 const input=String(raw||'').trim();check(input.length>0&&input.length<=100000&&!/<!DOCTYPE|<!ENTITY/i.test(input),'OFX inválido o demasiado grande');
 const accounts=[...input.matchAll(/<BANKTRANLIST>([\s\S]*?)<\/BANKTRANLIST>/gi)];check(accounts.length===1,'OFX debe contener un solo extracto bancario');
 const tag=(x,k)=>x.match(new RegExp('<'+k+'>\\s*([^<\\r\\n]+)','i'))?.[1]?.trim();
 const curr=tag(input,'CURDEF');check(curr===currency,'Moneda OFX incompatible');
 const items=[...accounts[0][1].matchAll(/<STMTTRN>([\s\S]*?)<\/STMTTRN>/gi)];check(items.length>=1&&items.length<=500&&items.length===(accounts[0][1].match(/<STMTTRN>/gi)||[]).length,'Transacciones OFX inválidas');
 const seen=new Set();return items.map(([,x])=>{
  const date=tag(x,'DTPOSTED'),ref=tag(x,'FITID'),v=tag(x,'TRNAMT');check(/^\d{8}(?:\d{6}(?:\.\d+)?(?:\[[^\]]+\])?)?$/.test(date||'')&&ref&&ref.length>=3&&ref.length<=120&&!seen.has(ref)&&/^-?\d+(?:\.\d{1,2})?$/.test(v||''),'Campos OFX inválidos');
  const day=date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6,8);check(Number.isFinite(Date.parse(day))&&new Date(day).toISOString().slice(0,10)===day&&day<=today(),'Fecha OFX inválida');
  const n=decimal(v.replace(/^-/ ,''))*(v.startsWith('-')?-1:1);check(n!==0&&Math.abs(n)<=100000000,'Importe OFX inválido');seen.add(ref);return {day,reference:ref,amount:n};
 });
}
export function verifyTreasury31(s){
 const st=new Set(),js=new Set();
 for(const g of groups31(s)){
  const a=g.statements.map(id=>get31(s,'SELECT * FROM statement16 WHERE id=?',id)),b=g.journals.map(id=>get31(s,'SELECT * FROM bank_link16 WHERE jid=?',id));
  check(a.length&&b.length&&a.length+b.length>=3&&a.every(x=>x?.account===g.account&&Math.sign(x.amount)===Math.sign(g.amount))&&b.every(x=>x?.account===g.account&&Math.sign(x.amount)===Math.sign(g.amount))&&a.reduce((n,x)=>n+x.amount,0)===g.amount&&b.reduce((n,x)=>n+x.amount,0)===g.amount,'Grupo bancario inconsistente');
  for(const x of a){check(!st.has(x.id)&&!get31(s,'SELECT 1 FROM match16 WHERE statement=?',x.id),'Extracto conciliado dos veces');st.add(x.id);}
  for(const x of b){check(!js.has(x.jid)&&!get31(s,'SELECT 1 FROM match16 WHERE jid=?',x.jid),'Asiento conciliado dos veces');js.add(x.jid);}
 }
 for(const r of all31(s,'SELECT * FROM bank_reopen31'))check(r.reason.length>=10&&r.actor!==get31(s,'SELECT actor FROM bank_period30 WHERE id=?',r.period).actor,'Reapertura sin segregación');
 for(const r of all31(s,'SELECT * FROM fund_request31 WHERE decision IS NOT NULL'))check(r.reviewer!==r.actor&&['Aprobada','Rechazada'].includes(r.decision)&&(r.decision==='Aprobada'?r.fund!==null:r.fund===null),'Solicitud de fondo inconsistente');
}
