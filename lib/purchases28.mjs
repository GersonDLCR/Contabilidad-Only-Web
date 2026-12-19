// F3-07: additive, auditable purchase workflow and physical receipt detail.
import {check} from './core.mjs';
import {proportion} from './money.mjs';
import {serialPolicy27,serialCodes27} from './inventory27.mjs';
const all=(s,q,...a)=>s.prepare(q).all(...a);
const get=(s,q,...a)=>s.prepare(q).get(...a);
const put=(s,q,...a)=>s.prepare(q).run(...a);
export function installPurchases28(s,q){
 for(const ddl of [
  "CREATE TABLE offer_revision28(offer INTEGER NOT NULL REFERENCES offer15(id),revision INTEGER NOT NULL,actor TEXT NOT NULL,day TEXT NOT NULL,reason TEXT NOT NULL,snapshot TEXT NOT NULL,PRIMARY KEY(offer,revision)) WITHOUT ROWID, STRICT",
  "CREATE TABLE order_close28(purchase_order INTEGER PRIMARY KEY REFERENCES purchase_order15(id),actor TEXT NOT NULL,day TEXT NOT NULL,reason TEXT NOT NULL) STRICT",
  "CREATE TABLE receipt_meta28(purchase TEXT PRIMARY KEY REFERENCES receipt15(purchase),guide TEXT NOT NULL,inspection TEXT NOT NULL,allocation TEXT NOT NULL CHECK(allocation IN ('Valor','Unidades'))) WITHOUT ROWID, STRICT",
  "CREATE TABLE receipt_part28(purchase TEXT NOT NULL REFERENCES receipt15(purchase),product TEXT NOT NULL REFERENCES prod(id),part INTEGER NOT NULL,lot TEXT NOT NULL,expiry TEXT NOT NULL,quantity INTEGER NOT NULL CHECK(quantity>0),PRIMARY KEY(purchase,product,part)) WITHOUT ROWID, STRICT",
  "CREATE TABLE return_part28(note TEXT PRIMARY KEY REFERENCES credit_note15(id),part INTEGER NOT NULL) WITHOUT ROWID, STRICT",
  "CREATE TABLE terms28(purchase TEXT NOT NULL REFERENCES receipt15(purchase),seq INTEGER NOT NULL,day TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>0),PRIMARY KEY(purchase,seq)) WITHOUT ROWID, STRICT"
 ])s.exec(q(ddl));
}
export function parts28(s,l,day,int){
 const raw=String(l.Partidas28||'').trim(),serial=serialPolicy27(s,l.product);
 check(!raw||!serial,'Usa números de serie, no partidas múltiples, para este producto');
 check(!raw||!l.LotePartida&&!l.VencePartida,'Usa el lote individual o el detalle de partidas, no ambos');
 check(serial||!l.Series27,'El producto no tiene política de serialización');
 const expiry=String(l.VencePartida||'');
 let parts;
 if(serial) {check(!l.LotePartida,'No combines lote individual y números de serie');parts=serialCodes27(l.Series27,l.quantity).map(code=>({code,expiry,q:1}));}
 else if(raw){
  check(raw.length<=24000,'Detalle de partidas demasiado largo');
  parts=raw.split(/\r?\n/).filter(x=>x.trim()).map(row=>{
   const fields=row.split('|').map(x=>x.trim());check(fields.length===3,'Formato de partida: lote|AAAA-MM-DD|cantidad');
   const [code,expiry,n]=fields;check(code&&!code.startsWith('SER:'),'Lote inválido');return {code,expiry,q:int(n)};
  });
 }else parts=[{code:String(l.LotePartida||'').trim(),expiry,q:l.quantity}];
 check(parts.length>0&&parts.length<=1000&&parts.reduce((n,x)=>n+x.q,0)===l.quantity,'Partidas no suman unidades recibidas');
 check(parts.every(p=>p.code.length<=100&&(!p.expiry||p.code&&day(p.expiry))),'Lote o vencimiento inválido');
 check(new Set(parts.map(p=>p.code)).size===parts.length,'Lote repetido en la línea');
 return parts;
}
export function partView28(s,purchase,product){
 const parts=all(s,'SELECT * FROM receipt_part28 WHERE purchase=? AND product=? ORDER BY part',purchase,product);
 const notes=all(s,'SELECT id,quantity FROM credit_note15 WHERE purchase=? AND product=?',purchase,product);
 return parts.map(p=>({...p,returned:notes.filter(n=>get(s,'SELECT part FROM return_part28 WHERE note=?',n.id)?.part===p.part).reduce((a,n)=>a+n.quantity,0)}));
}
export function terms28(s,p){
 const saved=all(s,'SELECT * FROM terms28 WHERE purchase=? ORDER BY seq',p.id);
 if(!saved.length)return [{seq:1,day:p.Vence,amount:p.Total,balance:p.Saldo}];
 let settled=p.Total-p.Saldo;
 return saved.map(x=>{const paid=Math.min(x.amount,Math.max(0,settled));settled-=paid;return {...x,balance:x.amount-paid};});
}
export function saveTerms28(s,p,gross,count,first,interval,addDays){
 check(count<=gross,'Importe insuficiente para la cantidad de cuotas');
 let allocated=0;
 for(let i=1;i<=count;i++){const n=proportion(gross,i,count);put(s,'INSERT INTO terms28 VALUES(?,?,?,?)',p,i,addDays(first,(i-1)*interval),n-allocated);allocated=n;}
}
export function verifyPurchases28(s){
 for(const r of all(s,'SELECT purchase FROM receipt_meta28')){
  const p=get(s,'SELECT * FROM purchase WHERE id=?',r.purchase);
  const terms=terms28(s,p);
  check(terms.reduce((n,x)=>n+x.amount,0)===p.Total&&terms.reduce((n,x)=>n+x.balance,0)===p.Saldo,'Cuotas no concilian con compra');
  for(const l of all(s,'SELECT * FROM receipt_line15 WHERE purchase=?',p.id)){
   const parts=partView28(s,p.id,l.product),notes=all(s,'SELECT quantity FROM credit_note15 WHERE purchase=? AND product=?',p.id,l.product);
   check(parts.reduce((n,x)=>n+x.quantity,0)===l.quantity&&parts.every(x=>x.returned<=x.quantity)&&parts.reduce((n,x)=>n+x.returned,0)===notes.reduce((n,x)=>n+x.quantity,0),'Partidas o devoluciones no concilian');
   const original=all(s,'SELECT allocation,movement FROM trace14 WHERE operation=?',p.id).filter(x=>get(s,'SELECT Producto FROM move WHERE id=?',x.movement)?.Producto===l.product).flatMap(x=>JSON.parse(x.allocation));
   check(parts.every(x=>original.some(y=>y.code===x.lot&&y.expiry===x.expiry&&y.q===x.quantity)),'Partida no concilia con trazabilidad');
  }
 }
 for(const r of all(s,'SELECT purchase_order FROM order_close28'))check(all(s,'SELECT purchase FROM receipt15 WHERE purchase_order=?',r.purchase_order).length>0,'Cierre parcial sin recepción');
}
export const fiscalKey28=x=>String(x||'').replace(/\s+/g,'').toUpperCase().replace(/^([A-Z0-9]+)-0+(\d+)$/,'$1-$2');
export function duplicateFiscal28(global,scope,site,d,cmd){
 const {op,data={},id}=cmd,local=scope(global,site);
 let ruc,reference,kind;
 if(op==='save'&&!id&&/^F[A-Z0-9]{3}-\d{1,8}$/.test(fiscalKey28(data.Factura))){
  ruc=d.vendor.find(v=>v.id===data.Proveedor)?.Documento;if(!/^\d{11}$/.test(String(ruc||'')))return;reference=data.Factura;kind='purchase';
 }else if(op==='receive15'&&data.TipoDocumento==='Factura'){
  const order=data.Orden?get(local,'SELECT offer FROM purchase_order15 WHERE id=?',Number(data.Orden)):null;
  const vendor=order?get(local,'SELECT vendor FROM offer15 WHERE id=?',order.offer)?.vendor:data.Proveedor;
  ruc=d.vendor.find(v=>v.id===vendor)?.Documento;reference=data.Factura;kind='purchase';
 }else if(['return15','returnMulti29'].includes(op)){
  const r=get(local,'SELECT * FROM receipt15 WHERE purchase=?',String(id));if(r?.kind!=='Factura')return;
  ruc=r.supplier_doc;reference=data.Referencia;kind='note';
 }else return;
 if(!ruc||!reference)return;
 const doc=fiscalKey28(ruc),key=fiscalKey28(reference);
 const company=get(global,'SELECT company FROM sites WHERE id=?',site)?.company;
 for(const x of all(global,'SELECT id FROM sites WHERE company=?',company)){
  const s=scope(global,x.id);
  if(kind==='purchase'){
   const vendors=new Map(all(s,'SELECT id,Documento FROM vendor').map(v=>[v.id,v.Documento]));
   const receipts=new Map(all(s,'SELECT purchase,supplier_doc FROM receipt15').map(r=>[r.purchase,r.supplier_doc]));
   for(const p of all(s,'SELECT id,Proveedor,Factura FROM purchase')){
    const v=receipts.get(p.id)||vendors.get(p.Proveedor);
    check(fiscalKey28(v)!==doc||fiscalKey28(p.Factura)!==key,'Documento fiscal duplicado en la empresa');
   }
  }else for(const n of all(s,'SELECT purchase,reference FROM credit_note15')){
   const r=get(s,'SELECT supplier_doc,kind FROM receipt15 WHERE purchase=?',n.purchase);
   check(r?.kind!=='Factura'||fiscalKey28(r.supplier_doc)!==doc||fiscalKey28(n.reference)!==key,'Nota fiscal duplicada en la empresa');
  }
 }
}
