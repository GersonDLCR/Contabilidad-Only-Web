// F3-07-R: commercial presentation snapshots, approval policy, history.
import {check} from './core.mjs';
const all=(s,q,...a)=>s.prepare(q).all(...a);
const get=(s,q,...a)=>s.prepare(q).get(...a);
export function installPurchases29(s,q){
 for(const ddl of [
  "CREATE TABLE request_revision29(request INTEGER NOT NULL REFERENCES request15(id),revision INTEGER NOT NULL,actor TEXT NOT NULL,day TEXT NOT NULL,reason TEXT NOT NULL,snapshot TEXT NOT NULL,PRIMARY KEY(request,revision)) WITHOUT ROWID, STRICT",
  "CREATE TABLE purchase_policy29(id INTEGER PRIMARY KEY,threshold INTEGER NOT NULL CHECK(threshold>=0),actor TEXT NOT NULL,day TEXT NOT NULL,reason TEXT NOT NULL) STRICT",
  "CREATE TABLE purchase_approval29(purchase_order INTEGER PRIMARY KEY REFERENCES purchase_order15(id),policy INTEGER NOT NULL REFERENCES purchase_policy29(id),gross INTEGER NOT NULL CHECK(gross>0),request_reviewer TEXT NOT NULL,order_reviewer TEXT NOT NULL) STRICT",
  "CREATE TABLE supplier_refund29(id TEXT PRIMARY KEY,credit TEXT NOT NULL REFERENCES supplier_credit15(id),account INTEGER NOT NULL REFERENCES bank_account16(id),jid TEXT NOT NULL REFERENCES journal(id),day TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>0),reference TEXT NOT NULL,actor TEXT NOT NULL,reason TEXT NOT NULL,UNIQUE(account,reference)) STRICT",
  "CREATE TABLE note_group29(note TEXT PRIMARY KEY REFERENCES credit_note15(id),group_id TEXT NOT NULL REFERENCES credit_note15(id)) WITHOUT ROWID, STRICT",
  "CREATE TABLE receipt_unit29(purchase TEXT NOT NULL REFERENCES receipt15(purchase),product TEXT NOT NULL REFERENCES prod(id),unit TEXT NOT NULL,quantity INTEGER NOT NULL CHECK(quantity>0),factor INTEGER NOT NULL CHECK(factor>0),price INTEGER NOT NULL CHECK(price>0),currency TEXT NOT NULL CHECK(currency IN ('PEN','USD')),gross INTEGER NOT NULL CHECK(gross>0),extra INTEGER NOT NULL CHECK(extra>=0),PRIMARY KEY(purchase,product)) WITHOUT ROWID, STRICT"
 ])s.exec(q(ddl));
}
export function policy29(s){return get(s,'SELECT * FROM purchase_policy29 ORDER BY id DESC LIMIT 1')||{threshold:0};}
export function unit29(s,l,ordered,int){
 const unit=l.UnidadCompra||'Base',quantity=l.quantity;
 check(['Base','Caja','Par'].includes(unit),'Unidad de compra inválida');
 check(!ordered||unit==='Base','Una orden utiliza las unidades base cotizadas');
 if(unit==='Base')return {unit,quantity,factor:1};
 const base=get(s,'SELECT unit FROM catalog7 WHERE product=?',l.product)?.unit;
 const e=get(s,'SELECT box,pair FROM optical13 WHERE product=?',l.product);
 const factor=unit==='Caja'?e?.box:e?.pair;
 check(unit!==base&&factor>0,'Configura una equivalencia comercial válida');
 int(quantity*factor);return {unit,quantity,factor};
}
export function schedule29(s,p,gross,raw,first,day,money){
 const lines=String(raw||'').trim().split(/\r?\n/).filter(x=>x.trim());
 check(lines.length>=1&&lines.length<=36&&String(raw).length<=5000,'Registra entre 1 y 36 cuotas personalizadas');
 let prev='',sum=0;
 for(const [i,line] of lines.entries()){
  const a=line.split('|').map(x=>x.trim());check(a.length===2,'Formato cuota: fecha|importe PEN');
  const date=day(a[0]),amount=money(a[1]);check(date>=first&&date>prev&&(i!==0||date===first),'Primera cuota igual al vencimiento y fechas crecientes');
  prev=date;sum+=amount;s.prepare('INSERT INTO terms28 VALUES(?,?,?,?)').run(p,i+1,date,amount);
 }
 check(sum===gross,'Las cuotas deben sumar el total exacto en libros (PEN)');
}
export function movement29(s,d){
 const ids=new Set(d.purchase.map(p=>p.id));
 const settlements=new Map(all(s,'SELECT payment,book_value FROM settlements4').map(x=>[x.payment,x.book_value]));
 const payments=all(s,'SELECT id,Fecha,Referencia,Importe FROM pay').filter(p=>ids.has(p.Referencia)).map(p=>({purchase:p.Referencia,day:p.Fecha,kind:'Pago',reference:p.id,amount:settlements.get(p.id)??-p.Importe}));
 const raw=all(s,'SELECT id,purchase,day,reference,applied FROM credit_note15'),groups=new Map(all(s,'SELECT note,group_id FROM note_group29').map(x=>[x.note,x.group_id])),refs=new Map(raw.map(x=>[x.id,x.reference]));
 const notes=raw.map(x=>({purchase:x.purchase,day:x.day,kind:'Nota de crédito',reference:refs.get(groups.get(x.id))||x.reference,amount:x.applied}));
 const apps=all(s,'SELECT operation,purchase,day,amount FROM credit_apply15').map(x=>({purchase:x.purchase,day:x.day,kind:'Aplicación de crédito',reference:x.operation,amount:x.amount}));
 return [...payments,...notes,...apps];
}
export function verifyPurchases29(s){
 for(const x of all(s,'SELECT * FROM receipt_unit29')){
  const l=get(s,'SELECT * FROM receipt_line15 WHERE purchase=? AND product=?',x.purchase,x.product);
  check(l&&l.quantity===x.quantity*x.factor&&x.gross===x.quantity*x.price+x.extra,'Presentación de compra no concilia');
 }
 for(const x of all(s,'SELECT * FROM supplier_refund29')){
  const j=get(s,'SELECT Concepto,Debe,Haber,Total FROM journal WHERE id=?',x.jid),b=get(s,'SELECT account,amount,book FROM bank_link16 WHERE jid=?',x.jid);
  check(j?.Concepto===x.id&&j.Debe==='104'&&j.Haber==='422'&&j.Total===x.amount&&b?.account===x.account&&b.amount===x.amount&&b.book===x.amount,'Reembolso proveedor no concilia con banco');
 }
 for(const x of all(s,'SELECT * FROM note_group29')){
  const n=get(s,'SELECT purchase,vendor FROM credit_note15 WHERE id=?',x.note),g=get(s,'SELECT purchase,vendor FROM credit_note15 WHERE id=?',x.group_id);
  check(n&&g&&n.purchase===g.purchase&&n.vendor===g.vendor&&get(s,'SELECT group_id FROM note_group29 WHERE note=?',x.group_id)?.group_id===x.group_id,'Nota multilínea inconsistente');
 }
 for(const x of all(s,'SELECT * FROM purchase_approval29')){
  const pol=get(s,'SELECT threshold FROM purchase_policy29 WHERE id=?',x.policy);
  check(pol&&x.gross>=pol.threshold&&x.request_reviewer!==x.order_reviewer,'Aprobación superior no concilia');
 }
}
