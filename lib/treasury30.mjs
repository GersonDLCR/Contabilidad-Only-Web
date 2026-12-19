import {activePeriods31,groups31,is31} from './treasury31.mjs';
import {check} from './core.mjs';
import {today} from './catalog.mjs';
import {decimal} from './money.mjs';
const all=(s,q,...a)=>s.prepare(q).all(...a);
const get=(s,q,...a)=>s.prepare(q).get(...a);
export function installTreasury30(s,q){
 for(const ddl of [
  "CREATE TABLE bank_period30(id INTEGER PRIMARY KEY,account INTEGER NOT NULL REFERENCES bank_account16(id),start TEXT NOT NULL,finish TEXT NOT NULL,opening INTEGER NOT NULL,closing INTEGER NOT NULL,actor TEXT NOT NULL,reason TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT",
  "CREATE TABLE bank_unmatch30(id INTEGER PRIMARY KEY,statement INTEGER NOT NULL REFERENCES statement16(id),jid TEXT NOT NULL REFERENCES bank_link16(jid),actor TEXT NOT NULL,reason TEXT NOT NULL,original_actor TEXT NOT NULL,original_stamp TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT",
  "CREATE TABLE card_batch_line30(payment TEXT PRIMARY KEY REFERENCES pay(id),event INTEGER NOT NULL REFERENCES treasury_event16(id),gross INTEGER NOT NULL CHECK(gross>0),fee INTEGER NOT NULL CHECK(fee>=0 AND fee<gross)) WITHOUT ROWID, STRICT",
  "CREATE TABLE petty_topup30(event INTEGER PRIMARY KEY REFERENCES treasury_event16(id),fund INTEGER NOT NULL REFERENCES petty16(id),amount INTEGER NOT NULL CHECK(amount>0)) STRICT",
  "CREATE TABLE petty_close30(fund INTEGER PRIMARY KEY REFERENCES petty16(id),actor TEXT NOT NULL,day TEXT NOT NULL,reason TEXT NOT NULL) STRICT",
  "CREATE TABLE petty_evidence30(event INTEGER PRIMARY KEY REFERENCES petty_move16(event),document TEXT NOT NULL,expense_account TEXT NOT NULL) STRICT",
  "CREATE TABLE cash_difference30(turn TEXT PRIMARY KEY REFERENCES cash_count16(turn),difference INTEGER NOT NULL CHECK(difference<>0),reviewer TEXT,reason TEXT,jid TEXT REFERENCES journal(id),day TEXT) WITHOUT ROWID, STRICT",
  "CREATE TABLE cash_policy30(id INTEGER PRIMARY KEY,required INTEGER NOT NULL CHECK(required IN (0,1)),actor TEXT NOT NULL,reason TEXT NOT NULL,day TEXT NOT NULL) STRICT",
  "CREATE TABLE liquidity_plan30(id INTEGER PRIMARY KEY,day TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('Ingreso','Egreso')),amount INTEGER NOT NULL CHECK(amount>0),probable INTEGER NOT NULL CHECK(probable BETWEEN 0 AND 100),concept TEXT NOT NULL,actor TEXT NOT NULL,cancelled TEXT,cancel_reason TEXT) STRICT"
 ])s.exec(q(ddl));
}
export function valid30(day){return typeof day==='string'&&/^\d{4}-\d\d-\d\d$/.test(day)&&Number.isFinite(Date.parse(day))&&new Date(day).toISOString().slice(0,10)===day;}
const sum=(a,k)=>a.reduce((n,x)=>n+x[k],0);
export function signed30(v){const s=String(v??'').trim(),negative=s.startsWith('-');const n=decimal(negative?s.slice(1):s);check(n<=100000000,'Importe fuera de rango');return negative?-n:n;}
export function bankOpen30(s,account,day){
 check(!activePeriods31(s,account).some(p=>p.finish>=day),'Fecha pertenece a conciliación cerrada');
}
export function parseExtract30(csv){
 const input=String(csv||'').replace(/^\uFEFF/,'').trim();check(input.length<=100000,'CSV demasiado grande');
 const rows=input.split(/\r?\n/).filter(x=>x.trim());check(rows.shift()?.trim().toLowerCase()==='fecha;referencia;importe','Cabecera requerida: fecha;referencia;importe');
 check(rows.length>0&&rows.length<=500,'Importa de 1 a 500 líneas');
 const seen=new Set();return rows.map(row=>{
  const a=row.split(';').map(x=>x.trim());check(a.length===3,'Formato CSV: fecha;referencia;importe (sin delimitadores dentro de campos)');
  const [day,reference,value]=a;const amount=signed30(value);
  check(valid30(day)&&day<=today()&&reference.length>=3&&reference.length<=120&&amount!==0&&!seen.has(reference),'Fecha, referencia, importe o duplicado inválido');
  seen.add(reference);return {day,reference,amount};
 });
}
export function reconciliation30(s,account,start,finish){
 const statements=all(s,'SELECT * FROM statement16 WHERE account=?',account);
 const links=all(s,'SELECT * FROM bank_link16 WHERE account=?',account).map(l=>({...l,day:get(s,'SELECT Fecha FROM journal WHERE id=?',l.jid)?.Fecha}));
 const matches=all(s,'SELECT statement,jid FROM match16'),st=new Map(statements.map(x=>[x.id,x])),lk=new Map(links.map(x=>[x.jid,x]));
 const inRange=x=>x.day>=start&&x.day<=finish;
 const sr=statements.filter(inRange),lr=links.filter(inRange);
 const sids=new Set(sr.map(x=>x.id)),lids=new Set(lr.map(x=>x.jid));
 const paired=matches.filter(m=>sids.has(m.statement)&&lids.has(m.jid)&&st.has(m.statement)&&lk.has(m.jid));
 const grouped=groups31(s).filter(g=>g.account===account&&g.statements.every(id=>sids.has(id))&&g.journals.every(id=>lids.has(id)));
 return {bookOpening:sum(links.filter(x=>x.day<start),'amount'),bookClosing:sum(links.filter(x=>x.day<=finish),'amount'),statementNet:sum(sr,'amount'),bookNet:sum(lr,'amount'),unmatchedStatements:sr.length-paired.length-grouped.reduce((n,g)=>n+g.statements.length,0),unmatchedBooks:lr.length-paired.length-grouped.reduce((n,g)=>n+g.journals.length,0)};
}
export const cashPolicy30=s=>get(s,'SELECT * FROM cash_policy30 ORDER BY id DESC LIMIT 1')||{required:0};
export const pendingCash30=s=>!!get(s,'SELECT turn FROM cash_difference30 WHERE reviewer IS NULL LIMIT 1');
export function verifyTreasury30(s){
 for(const p of all(s,is31(s)?'SELECT * FROM bank_period30 WHERE id NOT IN (SELECT period FROM bank_reopen31)':'SELECT * FROM bank_period30')){
  const r=reconciliation30(s,p.account,p.start,p.finish);
  check(r.bookOpening===p.opening&&r.bookClosing===p.closing&&p.opening+r.statementNet===p.closing&&r.unmatchedStatements===0&&r.unmatchedBooks===0,'Conciliación cerrada alterada');
 }
 for(const r of all(s,'SELECT * FROM cash_difference30')){
  const c=get(s,'SELECT Diferencia FROM cash WHERE id=?',r.turn);check(c?.Diferencia===r.difference,'Diferencia de arqueo inconsistente');
  if(r.reviewer){const j=get(s,'SELECT Debe,Haber,Total FROM journal WHERE id=?',r.jid),a=get(s,'SELECT actor FROM cash_count16 WHERE turn=?',r.turn);
   check(j&&j.Total===Math.abs(r.difference)&&j.Debe===(r.difference>0?'101':'659')&&j.Haber===(r.difference>0?'759':'101')&&r.reviewer!==a.actor,'Ajuste de arqueo inconsistente');
  }
 }
 for(const e of all(s,"SELECT * FROM treasury_event16 WHERE kind='Liquidación lote tarjeta'")){
  const l=all(s,'SELECT * FROM card_batch_line30 WHERE event=?',e.id),d=JSON.parse(e.detail);
  check(l.length>=2&&sum(l,'gross')===d.gross&&sum(l,'fee')===d.fee,'Liquidación lote inconsistente');
  const js=all(s,'SELECT jid FROM treasury_journal16 WHERE event=?',e.id).map(x=>get(s,'SELECT Debe,Haber,Total FROM journal WHERE id=?',x.jid));
  check(js.filter(j=>j.Debe==='10411'&&j.Haber==='168').reduce((n,j)=>n+j.Total,0)===d.gross-d.fee&&js.filter(j=>j.Debe==='639'&&j.Haber==='168').reduce((n,j)=>n+j.Total,0)===d.fee,'Asiento lote tarjeta no concilia');
  for(const c of l)check(!get(s,'SELECT payment FROM card16 WHERE payment=?',c.payment)&&get(s,'SELECT Importe FROM pay WHERE id=?',c.payment)?.Importe===c.gross,'Cobro de lote inconsistente');
 }
}
