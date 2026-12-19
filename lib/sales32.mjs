import {check} from './core.mjs';
import {decimal,proportion} from './money.mjs';
const get=(s,q,...a)=>s.prepare(q).get(...a);
const all=(s,q,...a)=>s.prepare(q).all(...a);
const put=(s,q,...a)=>s.prepare(q).run(...a);
export const is32=s=>get(s,'PRAGMA user_version').user_version>=32;
export function installSales32(s,q){
 for(const ddl of [
 "CREATE TABLE quote_revision32(old_quote TEXT PRIMARY KEY REFERENCES quote(id),new_quote TEXT NOT NULL UNIQUE REFERENCES quote(id),actor TEXT NOT NULL,reason TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT",
 "CREATE TABLE sales_policy32(id INTEGER PRIMARY KEY,ceiling INTEGER NOT NULL CHECK(ceiling>=0),required INTEGER NOT NULL CHECK(required IN (0,1)),block_overdue INTEGER NOT NULL CHECK(block_overdue IN (0,1)),separate INTEGER NOT NULL CHECK(separate IN (0,1)),max_discount INTEGER NOT NULL CHECK(max_discount BETWEEN 0 AND 10000),min_margin INTEGER NOT NULL CHECK(min_margin BETWEEN 0 AND 10000),actor TEXT NOT NULL,reason TEXT NOT NULL) STRICT",
 "CREATE TABLE approval_revoke32(approval INTEGER PRIMARY KEY REFERENCES approval17(id),actor TEXT NOT NULL,reason TEXT NOT NULL,day TEXT NOT NULL) STRICT",
 "CREATE TABLE campaign_rule32(campaign INTEGER PRIMARY KEY REFERENCES campaign17(id),payer TEXT REFERENCES pac(id),max_uses INTEGER NOT NULL CHECK(max_uses>=0),min_total INTEGER NOT NULL CHECK(min_total>=0),budget INTEGER NOT NULL CHECK(budget>=0)) STRICT",
 "CREATE TABLE schedule_revision32(id INTEGER PRIMARY KEY,sale TEXT NOT NULL REFERENCES sale(id),day TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>0),previous TEXT NOT NULL,schedule TEXT NOT NULL,actor TEXT NOT NULL,reason TEXT NOT NULL) STRICT",
 "CREATE TABLE customer_refund32(id TEXT PRIMARY KEY,credit TEXT NOT NULL REFERENCES customer_credit17(id),account INTEGER NOT NULL REFERENCES bank_account16(id),jid TEXT NOT NULL UNIQUE REFERENCES journal(id),day TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>0),reference TEXT NOT NULL,actor TEXT NOT NULL,reason TEXT NOT NULL) STRICT",
 "CREATE TABLE sale_event32(id INTEGER PRIMARY KEY,sale TEXT NOT NULL REFERENCES sale(id),kind TEXT NOT NULL,actor TEXT NOT NULL,day TEXT NOT NULL,detail TEXT NOT NULL) STRICT"
 ])s.exec(q(ddl));
}
export const policy32=s=>is32(s)?get(s,'SELECT * FROM sales_policy32 ORDER BY id DESC LIMIT 1')||{required:0,separate:0,max_discount:10000,min_margin:0}:{required:0,separate:0,max_discount:10000,min_margin:0};
export const revoked32=(s,id)=>is32(s)&&!!get(s,'SELECT approval FROM approval_revoke32 WHERE approval=?',id);
export const schedule32=(s,id)=>is32(s)?get(s,'SELECT * FROM schedule_revision32 WHERE sale=? ORDER BY id DESC LIMIT 1',id):null;
export const refundTotal32=(s,id)=>is32(s)?get(s,'SELECT COALESCE(SUM(amount),0) n FROM customer_refund32 WHERE credit=?',id).n:0;
export function date32(x){check(typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x,'Fecha inválida');return x;}
const plus=(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10);
export function scheduleRows32(total,first,n,mode,custom,origin){
 check(Number.isSafeInteger(total)&&total>0,'Saldo para cronograma inválido');
 if(custom){
  const lines=String(custom).trim().split(/\r?\n/);check(lines.length>=1&&lines.length<=36,'Entre 1 y 36 vencimientos');let sum=0,prev='';
  const rs=lines.map((line,i)=>{const x=line.split('|');check(x.length===2,'Usa fecha|importe por línea');const day=date32(x[0].trim()),amount=decimal(x[1]);check(day>=origin&&day>prev&&day<=plus(origin,1096)&&amount>0,'Fecha o importe de cuota inválido');prev=day;sum+=amount;return {seq:i+1,day,amount};});check(sum===total,'Cuotas personalizadas deben sumar saldo exacto');return rs;
 }
 check(Number.isInteger(n)&&n>=1&&n<=12&&total>=n,'Cuotas inválidas');let prev=0;
 return Array.from({length:n},(_,i)=>{let day;if(mode==='Mensual'){const dt=new Date(first+'T00:00:00Z'),y=dt.getUTCFullYear(),m=dt.getUTCMonth()+i,dayNum=dt.getUTCDate(),last=new Date(Date.UTC(y,m+1,0)).getUTCDate();day=new Date(Date.UTC(y,m,Math.min(dayNum,last))).toISOString().slice(0,10);}else day=plus(first,i*30);
  check(day>=origin&&day<=plus(origin,365),'Vencimientos fuera de 365 días');const cumulative=proportion(total,i+1,n),amount=cumulative-prev;prev=cumulative;return {seq:i+1,day,amount};});
}
export function enforceDiscount32(s,result){
 const p=policy32(s),gross=result.Total+(result.Descuento||0);
 if(p.max_discount<10000)check((result.Descuento||0)*10000<=gross*p.max_discount,'Descuento supera política comercial');
 if(p.min_margin>0){const income=result.Detalle?result.Total:0;const net=proportion(income,100,118);check(net>0&&(net-result.Costo)*10000>=net*p.min_margin,'Margen comercial inferior a política');}
}
export function campaignCheck32(s,c,payer,gross,discount){
 const r=get(s,'SELECT * FROM campaign_rule32 WHERE campaign=?',c.id);if(!r)return;
 const sales=all(s,'SELECT sale FROM sale_snapshot17 WHERE campaign=?',c.id),u={n:sales.length,used:sales.reduce((n,x)=>n+(get(s,'SELECT Descuento FROM sale WHERE id=?',x.sale)?.Descuento||0),0)};
 check((!r.payer||r.payer===payer)&&gross>=r.min_total&&(!r.max_uses||u.n<r.max_uses)&&(!r.budget||u.used+discount<=r.budget),'Campaña fuera de segmento, mínimo, usos o presupuesto');
}
export function quoteRevision32(s,d,cmd,user,rights){
 if(!cmd.data?.RevisionCotizacion32)return null;
 check(cmd.k==='quote'&&cmd.op!=='state'&&!cmd.id&&!cmd.source&&rights.quote.includes('state'),'Sin permiso de revisión de cotización');
 const old=d.quote.find(q=>q.id===cmd.data.RevisionCotizacion32);check(old&&old.Estado==='Vigente'&&!get(s,'SELECT old_quote FROM quote_revision32 WHERE old_quote=?',old.id)&&old.Paciente===cmd.data.Paciente,'Cotización anterior no disponible o paciente distinto');
 const reason=String(cmd.data.MotivoRevision32||'').trim();check(reason.length>=5&&reason.length<=200,'Motivo de revisión obligatorio');return {old,reason,actor:user.Usuario};
}
export function saveQuoteRevision32(s,meta,result,post){
 if(!meta)return;post({k:'quote',op:'state',id:meta.old.id,data:{Estado:'Rechazada'}});put(s,'INSERT INTO quote_revision32(old_quote,new_quote,actor,reason) VALUES(?,?,?,?)',meta.old.id,result.id,meta.actor,meta.reason);
}
export function verifySales32(s){
 for(const r of all(s,'SELECT * FROM quote_revision32'))check(get(s,'SELECT Estado FROM quote WHERE id=?',r.old_quote)?.Estado==='Rechazada'&&r.new_quote!==r.old_quote,'Revisión de cotización inconsistente');
 for(const r of all(s,'SELECT * FROM schedule_revision32')){const list=JSON.parse(r.schedule);check(list.length&&list.reduce((n,x)=>n+x.amount,0)===r.amount&&list.every((x,i)=>x.amount>0&&(!i||x.day>list[i-1].day)),'Reprogramación inconsistente');}
 for(const r of all(s,'SELECT * FROM customer_refund32')){const j=get(s,'SELECT Debe,Haber,Total FROM journal WHERE id=?',r.jid),l=get(s,'SELECT account,amount FROM bank_link16 WHERE jid=?',r.jid);check(j?.Debe==='122'&&j.Haber==='104'&&j.Total===r.amount&&l?.account===r.account&&l.amount===-r.amount,'Reembolso cliente inconsistente');}
 for(const r of all(s,'SELECT * FROM approval_revoke32'))check(!get(s,'SELECT used FROM approval17 WHERE id=?',r.approval).used,'Aprobación revocada ya usada');
}
