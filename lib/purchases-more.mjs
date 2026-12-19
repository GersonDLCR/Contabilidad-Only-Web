import {bankOpen30} from "./treasury30.mjs";
import {policy29,unit29,schedule29,movement29} from "./purchases29.mjs";
import {parts28,partView28,terms28,saveTerms28} from "./purchases28.mjs";
// F2-10: requests, offers, orders, receipts, supplier credit and debt.
import {check,net} from './core.mjs';
import {today,methods} from './catalog.mjs';
import {decimal,proportion,soles} from './money.mjs';
const ddl=[
 "CREATE TABLE request15(id INTEGER PRIMARY KEY, day TEXT NOT NULL, actor TEXT NOT NULL, note TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('Pendiente','Aprobada','Rechazada')), reviewer TEXT NOT NULL DEFAULT '', reviewed TEXT NOT NULL DEFAULT '', reason TEXT NOT NULL DEFAULT '') STRICT",
 "CREATE TABLE request_line15(request INTEGER NOT NULL REFERENCES request15(id), product TEXT NOT NULL REFERENCES prod(id), quantity INTEGER NOT NULL CHECK(quantity>0), PRIMARY KEY(request,product)) STRICT",
 "CREATE TABLE offer15(id INTEGER PRIMARY KEY, request INTEGER NOT NULL REFERENCES request15(id), vendor TEXT NOT NULL REFERENCES vendor(id), reference TEXT NOT NULL, day TEXT NOT NULL, expiry TEXT NOT NULL, days INTEGER NOT NULL CHECK(days BETWEEN 0 AND 365), actor TEXT NOT NULL, UNIQUE(request,vendor)) STRICT",
 "CREATE TABLE offer_line15(offer INTEGER NOT NULL REFERENCES offer15(id), product TEXT NOT NULL REFERENCES prod(id), price INTEGER NOT NULL CHECK(price>0), PRIMARY KEY(offer,product)) STRICT",
 "CREATE TABLE purchase_order15(id INTEGER PRIMARY KEY, request INTEGER NOT NULL UNIQUE REFERENCES request15(id), offer INTEGER NOT NULL UNIQUE REFERENCES offer15(id), day TEXT NOT NULL, actor TEXT NOT NULL, note TEXT NOT NULL, cancelled TEXT NOT NULL DEFAULT '') STRICT",
 "CREATE TABLE receipt15(purchase TEXT PRIMARY KEY REFERENCES purchase(id), purchase_order INTEGER REFERENCES purchase_order15(id), kind TEXT NOT NULL CHECK(kind IN ('Factura','Referencia interna')), supplier_doc TEXT NOT NULL, extra INTEGER NOT NULL CHECK(extra>=0), extra_note TEXT NOT NULL, day TEXT NOT NULL, actor TEXT NOT NULL) STRICT",
 "CREATE TABLE receipt_line15(purchase TEXT NOT NULL REFERENCES receipt15(purchase), product TEXT NOT NULL REFERENCES prod(id), warehouse TEXT NOT NULL REFERENCES warehouse(id), quantity INTEGER NOT NULL CHECK(quantity>0), price INTEGER NOT NULL CHECK(price>0), extra INTEGER NOT NULL CHECK(extra>=0), gross INTEGER NOT NULL CHECK(gross>0), base INTEGER NOT NULL CHECK(base>=0), lot TEXT NOT NULL, expiry TEXT NOT NULL, PRIMARY KEY(purchase,product)) STRICT",
 "CREATE TABLE credit_note15(id TEXT PRIMARY KEY, purchase TEXT NOT NULL REFERENCES receipt15(purchase), vendor TEXT NOT NULL REFERENCES vendor(id), product TEXT NOT NULL REFERENCES prod(id), quantity INTEGER NOT NULL CHECK(quantity>0), reference TEXT NOT NULL, day TEXT NOT NULL, gross INTEGER NOT NULL CHECK(gross>0), base INTEGER NOT NULL CHECK(base>=0), tax_account TEXT NOT NULL, applied INTEGER NOT NULL CHECK(applied>=0), remaining INTEGER NOT NULL CHECK(remaining>=0), note TEXT NOT NULL, actor TEXT NOT NULL, UNIQUE(vendor,reference), CHECK(applied+remaining=gross)) STRICT",
 "CREATE TABLE supplier_credit15(id TEXT PRIMARY KEY, vendor TEXT NOT NULL REFERENCES vendor(id), day TEXT NOT NULL, reference TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('Transferencia','Nota de crédito')), amount INTEGER NOT NULL CHECK(amount>0), available INTEGER NOT NULL CHECK(available BETWEEN 0 AND amount), actor TEXT NOT NULL, UNIQUE(vendor,reference,kind)) STRICT",
 "CREATE TABLE credit_apply15(id INTEGER PRIMARY KEY, credit TEXT NOT NULL REFERENCES supplier_credit15(id), purchase TEXT NOT NULL REFERENCES purchase(id), day TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0), actor TEXT NOT NULL, operation TEXT NOT NULL UNIQUE) STRICT"
];
export function installPurchases(sql,q){for(const s of ddl)sql.exec(q(s));}
const rows=(s,q,...v)=>s.prepare(q).all(...v);
const get=(s,q,...v)=>s.prepare(q).get(...v);
const write=(s,q,...v)=>s.prepare(q).run(...v);
const int=(v,min=1,max=1000000)=>{const n=Number(v);check(v!==''&&v!=null&&Number.isSafeInteger(n)&&n>=min&&n<=max,'Cantidad o plazo inválido');return n;};
const money=(v,optional=false)=>{const n=decimal(v===''||v==null?'0':v);check(n<=100000000&&(optional||n>0),'Importe inválido o fuera de rango');return n;};
const fixed=n=>(n/100).toFixed(2);
const txt=(v,min=5,max=200)=>{const s=String(v||'').trim();check(s.length>=min&&s.length<=max,'Indica una referencia o motivo válido');return s;};
const normal=v=>String(v||'').replace(/\s+/g,'').toUpperCase();
const day=v=>{check(typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v,'Fecha inválida');return v;};
const addDays=(v,n)=>new Date(Date.parse(day(v))+n*86400000).toISOString().slice(0,10);
const bump=s=>write(s,'UPDATE control SET version=version+1 WHERE id=1');
const ref=(prefix)=>prefix+'-'+crypto.randomUUID();
export function validRuc(v){
 const s=normal(v);if(!/^\d{11}$/.test(s)||!['10','15','16','17','20'].includes(s.slice(0,2)))return false;
 const n=11-[5,4,3,2,7,6,5,4,3,2].reduce((a,w,i)=>a+w*Number(s[i]),0)%11;
 return Number(s[10])===n%10;
}
const vendor=(d,id)=>{const v=d.vendor.find(v=>v.id===id);check(v,'Proveedor inválido');return v;};
function product(sql,d,id){
 const p=d.prod.find(p=>p.id===id);
 check(p&&p.Categoría!=='Servicio'&&get(sql,'SELECT active FROM catalog7 WHERE product=?',id)?.active!==0,'Producto físico activo requerido');
 return p;
}
function lines(sql,d,input){
 check(Array.isArray(input)&&input.length>=1&&input.length<=40,'Agrega entre 1 y 40 líneas');
 const used=new Set();return input.map(l=>{
  check(l&&typeof l==='object','Línea inválida');const p=product(sql,d,l.Producto);
  check(!used.has(p.id),'Usa una sola línea por producto en el documento');used.add(p.id);
  return {...l,product:p.id,quantity:int(l.Cantidad)};
 });
}
function requestLines(sql,id){return rows(sql,'SELECT * FROM request_line15 WHERE request=? ORDER BY product',id);}
function orderSnapshot(sql,id){
 const o=get(sql,'SELECT * FROM purchase_order15 WHERE id=?',id);check(o,'Orden no encontrada');
 const offer=get(sql,'SELECT * FROM offer15 WHERE id=?',o.offer);
 const prices=new Map(rows(sql,'SELECT * FROM offer_line15 WHERE offer=?',o.offer).map(l=>[l.product,l.price]));
 const receipts=rows(sql,'SELECT purchase FROM receipt15 WHERE purchase_order=?',id);
 const received={};
 for(const r of receipts)for(const l of rows(sql,'SELECT product,quantity FROM receipt_line15 WHERE purchase=?',r.purchase))received[l.product]=(received[l.product]||0)+l.quantity;
 const detail=requestLines(sql,o.request).map(l=>({...l,price:prices.get(l.product),received:received[l.product]||0,pending:l.quantity-(received[l.product]||0)}));
 const closure=get(sql,'PRAGMA user_version').user_version>=28?get(sql,'SELECT * FROM order_close28 WHERE purchase_order=?',id):null;
 return {...o,closure,vendor:offer.vendor,days:offer.days,detail,receipts:receipts.map(r=>r.purchase),status:o.cancelled?'Cancelada':closure?'Cerrada parcial':detail.every(l=>!l.pending)?'Recibida':detail.some(l=>l.received)?'Parcial':'Emitida'};
}
export const purchaseOps=['request15','reviseRequest29','policyPurchase29','approveRequest15','rejectRequest15','offer15','order15','cancelOrder15','receive15','return15','returnMulti29','advance15','applyCredit15','refundCredit29'];
export function purchaseAction(sql,d,cmd,user,post,internal=false){
 const {op,data={},id}=cmd,actor=user.Usuario;
 if(op==='request15'){
  const ls=lines(sql,d,data.Lineas);
  const r=write(sql,"INSERT INTO request15(day,actor,note,status) VALUES(?,?,?,'Pendiente')",today(),actor,txt(data.Motivo));
  for(const l of ls)write(sql,'INSERT INTO request_line15 VALUES(?,?,?)',r.lastInsertRowid,l.product,l.quantity);
  bump(sql);return String(r.lastInsertRowid);
 }
 if(op==='policyPurchase29'){
  const threshold=money(data.Umbral,true),reason=txt(data.Motivo);
  const r=write(sql,'INSERT INTO purchase_policy29(threshold,actor,day,reason) VALUES(?,?,?,?)',threshold,actor,today(),reason);
  bump(sql);return String(r.lastInsertRowid);
 }
 if(op==='reviseRequest29'){
  const r=get(sql,'SELECT * FROM request15 WHERE id=?',Number(id));
  check(r&&['Pendiente','Rechazada'].includes(r.status)&&r.actor===actor,'Solo el solicitante puede revisar una solicitud pendiente o rechazada');
  const ls=lines(sql,d,data.Lineas),reason=txt(data.MotivoRevision);
  const n=get(sql,'SELECT COALESCE(MAX(revision),0) n FROM request_revision29 WHERE request=?',r.id).n+1;
  write(sql,'INSERT INTO request_revision29 VALUES(?,?,?,?,?,?)',r.id,n,actor,today(),reason,JSON.stringify({...r,detail:requestLines(sql,r.id)}));
  write(sql,'DELETE FROM request_line15 WHERE request=?',r.id);
  for(const l of ls)write(sql,'INSERT INTO request_line15 VALUES(?,?,?)',r.id,l.product,l.quantity);
  write(sql,"UPDATE request15 SET note=?,status='Pendiente',reviewer='',reviewed='',reason='' WHERE id=?",txt(data.Motivo),r.id);
  bump(sql);return String(r.id);
 }
 if(['approveRequest15','rejectRequest15'].includes(op)){
  const r=get(sql,'SELECT * FROM request15 WHERE id=?',Number(id));check(r?.status==='Pendiente','Solicitud ya resuelta o inexistente');
  write(sql,'UPDATE request15 SET status=?,reviewer=?,reviewed=?,reason=? WHERE id=?',op==='approveRequest15'?'Aprobada':'Rechazada',actor,today(),txt(data.Motivo),r.id);bump(sql);return String(r.id);
 }
 if(op==='offer15'){
  const r=get(sql,'SELECT * FROM request15 WHERE id=?',Number(id));check(r?.status==='Aprobada'&&!get(sql,'SELECT id FROM purchase_order15 WHERE request=?',r.id),'Solicitud no disponible para cotizar');
  const v=vendor(d,data.Proveedor),expiry=day(data.Vence);check(expiry>=today(),'Cotización vencida');
  const original=requestLines(sql,r.id),submitted=lines(sql,d,data.Lineas);
  check(submitted.length===original.length&&original.every(l=>submitted.some(x=>x.product===l.product&&x.quantity===l.quantity)),'Cotiza todos los productos y cantidades de la solicitud');
  const prices=submitted.map(l=>({...l,price:money(l.Precio)}));check(prices.reduce((n,l)=>n+l.price*l.quantity,0)<=100000000,'Cotización fuera del límite local');
  const prior=get(sql,'SELECT * FROM offer15 WHERE request=? AND vendor=?',r.id,v.id);
  if(prior){
   const reason=txt(data.MotivoRevision,5,200);
   const previous=rows(sql,'SELECT * FROM offer_line15 WHERE offer=? ORDER BY product',prior.id);
   const revision=get(sql,'SELECT COALESCE(MAX(revision),0) n FROM offer_revision28 WHERE offer=?',prior.id).n+1;
   write(sql,'INSERT INTO offer_revision28 VALUES(?,?,?,?,?,?)',prior.id,revision,actor,today(),reason,JSON.stringify({...prior,detail:previous}));
   write(sql,'UPDATE offer15 SET reference=?,day=?,expiry=?,days=?,actor=? WHERE id=?',txt(data.Referencia,1,100),today(),expiry,int(data.Plazo,0,365),actor,prior.id);
   for(const l of prices)write(sql,'UPDATE offer_line15 SET price=? WHERE offer=? AND product=?',l.price,prior.id,l.product);
   bump(sql);return String(prior.id);
  }
  const o=write(sql,'INSERT INTO offer15(request,vendor,reference,day,expiry,days,actor) VALUES(?,?,?,?,?,?,?)',r.id,v.id,txt(data.Referencia,1,100),today(),expiry,int(data.Plazo,0,365),actor);
  for(const l of prices)write(sql,'INSERT INTO offer_line15 VALUES(?,?,?)',o.lastInsertRowid,l.product,l.price);
  bump(sql);return String(o.lastInsertRowid);
 }
 if(op==='order15'){
  const offer=get(sql,'SELECT * FROM offer15 WHERE id=?',Number(id));check(offer&&offer.expiry>=today(),'Oferta no vigente');
  const r=get(sql,'SELECT * FROM request15 WHERE id=?',offer.request);
  check(r.status==='Aprobada'&&!get(sql,'SELECT id FROM purchase_order15 WHERE request=?',r.id),'Solicitud ya ordenada o no aprobada');
  const policy=policy29(sql),total=requestLines(sql,r.id).reduce((n,l)=>n+l.quantity*get(sql,'SELECT price FROM offer_line15 WHERE offer=? AND product=?',offer.id,l.product).price,0);
  const senior=policy.threshold>0&&total>=policy.threshold;
  if(senior)check(actor!==r.reviewer&&actor!==r.actor&&actor!==offer.actor,'El importe requiere otro aprobador distinto de solicitante, revisor y cotizador');
  const o=write(sql,'INSERT INTO purchase_order15(request,offer,day,actor,note) VALUES(?,?,?,?,?)',r.id,offer.id,today(),actor,txt(data.Motivo));
  if(senior)write(sql,'INSERT INTO purchase_approval29 VALUES(?,?,?,?,?)',o.lastInsertRowid,policy.id,total,r.reviewer,actor);
  bump(sql);return String(o.lastInsertRowid);
 }
 if(op==='cancelOrder15'){
  const o=orderSnapshot(sql,Number(id));check(['Emitida','Parcial'].includes(o.status),'Orden no disponible para cierre');
  if(o.status==='Parcial'){check(data.CierreParcial==='Sí','Confirma el cierre del saldo pendiente');write(sql,'INSERT INTO order_close28 VALUES(?,?,?,?)',o.id,actor,today(),txt(data.Motivo));bump(sql);return String(o.id);}
  write(sql,'UPDATE purchase_order15 SET cancelled=? WHERE id=?',actor+' · '+today()+' · '+txt(data.Motivo,5,150),o.id);bump(sql);return String(o.id);
 }
 if(op==='receive15'){
  const o=data.Orden?orderSnapshot(sql,Number(data.Orden)):null;
  check(!o||['Emitida','Parcial'].includes(o.status),'Orden no disponible para recibir');
  const v=vendor(d,o?o.vendor:data.Proveedor);
  const fecha=day(data.Fecha),vence=o?addDays(fecha,o.days):day(data.Vence);
  check(fecha<=today()&&vence>=fecha&&(!o||fecha>=o.day),'Fecha o vencimiento inválido');
  const kind=data.TipoDocumento;check(['Factura','Referencia interna'].includes(kind),'Tipo de documento inválido');
  const factura=normal(data.Factura);check(factura.length<=100&&/^[A-Z0-9]+(?:[-/][A-Z0-9]+)*$/.test(factura),'Referencia inválida');
  if(kind==='Factura')check(validRuc(v.Documento)&&/^F[A-Z0-9]{3}-\d{1,8}$/.test(factura)&&Number(factura.split('-')[1])>0,'Factura requiere RUC con dígito verificador y serie F de cuatro caracteres, correlativo de 1 a 8 dígitos');
  // Normalize numeric correlatives including leading zeroes to block duplicates.
  const fiscalKey=x=>normal(x).replace(/^([A-Z0-9]+)-0+(\d+)$/,'$1-$2');
  check(!d.purchase.some(p=>p.Proveedor===v.id&&fiscalKey(p.Factura)===fiscalKey(factura)),'Documento de proveedor duplicado');
  const currency=data.Moneda||'PEN';check(['PEN','USD'].includes(currency)&&(!o||currency==='PEN'),'Las órdenes vigentes se cotizan en PEN; USD solo compra directa');
  const rate=currency==='USD'?get(sql,'SELECT rate FROM rates4 WHERE id=? AND day=?',Number(data.TasaId||0),fecha)?.rate:10000;
  check(rate,'Selecciona tipo de cambio de la fecha del documento');
  const ls=lines(sql,d,data.Lineas).map(l=>{
   const u=unit29(sql,l,!!o,int);l.quantity=u.quantity*u.factor;
   const ol=o?.detail.find(x=>x.product===l.product);
   if(o)check(ol&&l.quantity<=ol.pending,'Cantidad excede el saldo de orden');
   check(d.warehouse.some(w=>w.id===l.Almacén),'Almacén inválido');
   const parts=parts28(sql,l,day,int);
   const lot=parts.length===1?parts[0].code:'',expiry=parts.length===1?parts[0].expiry:'';
   const price=o?ol.price:money(l.Precio),subtotal=price*u.quantity;
   check(Number.isSafeInteger(subtotal)&&subtotal<=100000000,'Línea fuera del límite local');
   return {product:l.product,quantity:l.quantity,warehouse:l.Almacén,price,subtotal,lot,expiry,parts28:parts,unit29:u};
  });
  const subtotal=ls.reduce((n,l)=>n+l.subtotal,0),extra=money(data.Recargo,true),gross=subtotal+extra;
  const bookGross=soles(gross,rate),policy=policy29(sql);
  check(gross<=100000000&&bookGross<=100000000,'Total supera el límite local');
  if(policy.threshold>0&&bookGross>=policy.threshold)check(o&&get(sql,'SELECT purchase_order FROM purchase_approval29 WHERE purchase_order=?',o.id),'Compra sobre umbral exige orden con autorización superior');
  const extraNote=extra?txt(data.MotivoRecargo):'';
  const allocation=data.Prorrateo||'Valor';check(['Valor','Unidades'].includes(allocation),'Prorrateo inválido');
  const measure=allocation==='Valor'?subtotal:ls.reduce((n,l)=>n+l.quantity,0);
  const count=int(data.Cuotas||1,1,36),interval=int(data.IntervaloCuotas||30,1,365);
  const guide=String(data.Guia||'').trim(),inspection=String(data.Inspeccion||'').trim();
  check(guide.length<=100&&inspection.length<=300,'Guía u observaciones exceden límite');
  const quarantine=data.CuarentenaRecepcion29==='Sí';
  if(quarantine)check(inspection.length>=5&&ls.every(l=>l.parts28.every(p=>p.code)),'Cuarentena requiere motivo y partidas/series identificadas');
  let accumulated=0,allocated=0,grossSoFar=0,baseSoFar=0,bookSoFar=0;
  for(const l of ls){
   accumulated+=allocation==='Valor'?l.subtotal:l.quantity;const next=proportion(extra,accumulated,measure);
   l.extra=next-allocated;allocated=next;l.gross=l.subtotal+l.extra;
   l.originalGross=l.gross;l.originalExtra=l.extra;l.originalPrice=l.price;
   grossSoFar+=l.gross;
   const nextBook=soles(grossSoFar,rate);l.gross=nextBook-bookSoFar;bookSoFar=nextBook;
   const nextBase=kind==="Factura"?net(nextBook):nextBook;l.base=nextBase-baseSoFar;baseSoFar=nextBase;
   l.price=Math.max(1,Math.round(soles(l.originalPrice,rate)/l.unit29.factor));
   // Allocate PEN recargo separately using the same cumulative proportions.
   l.extra=soles(allocated,rate)-soles(allocated-l.originalExtra,rate);
  }
  const first=ls[0],pays=Object.fromEntries(methods.map(m=>[m,fixed(money(data[m],true))]));
  const r=post({k:'purchase',data:{Proveedor:v.id,Fecha:fecha,Factura:factura,Producto:first.product,Cantidad:first.quantity,Total:fixed(gross),Vence:vence,Almacén:first.warehouse,Moneda:currency,TasaId:data.TasaId,CuentaBancoUSD:data.CuentaBancoUSD,CuentaBancoPEN:data.CuentaBancoPEN,...pays}},{purchaseLines:ls});
  write(sql,'INSERT INTO receipt15 VALUES(?,?,?,?,?,?,?,?)',r.id,o?.id||null,kind,normal(v.Documento),soles(extra,rate),extraNote,fecha,actor);
  for(const l of ls)write(sql,'INSERT INTO receipt_line15 VALUES(?,?,?,?,?,?,?,?,?,?)',r.id,l.product,l.warehouse,l.quantity,l.price,l.extra,l.gross,l.base,l.lot,l.expiry);
  write(sql,'INSERT INTO receipt_meta28 VALUES(?,?,?,?)',r.id,guide,inspection,allocation);
  for(const l of ls)l.parts28.forEach((p,i)=>write(sql,'INSERT INTO receipt_part28 VALUES(?,?,?,?,?,?)',r.id,l.product,i+1,p.code,p.expiry,p.q));
  for(const l of ls)write(sql,'INSERT INTO receipt_unit29 VALUES(?,?,?,?,?,?,?,?,?)',r.id,l.product,l.unit29.unit,l.unit29.quantity,l.unit29.factor,l.originalPrice,currency,l.originalGross,l.originalExtra);
  if(quarantine)for(const l of ls)for(const p of l.parts28){
   if(!get(sql,'SELECT id FROM lot_hold26 WHERE product=? AND warehouse=? AND code=? AND expiry=? AND released IS NULL',l.product,l.warehouse,p.code,p.expiry))
    write(sql,'INSERT INTO lot_hold26(product,warehouse,code,expiry,actor,reason) VALUES(?,?,?,?,?,?)',l.product,l.warehouse,p.code,p.expiry,actor,'Recepción '+r.id+' · '+inspection);
  }
  if(String(data.CuotasPersonalizadas||'').trim())schedule29(sql,r.id,bookGross,data.CuotasPersonalizadas,vence,day,money);
  else saveTerms28(sql,r.id,bookGross,count,vence,interval,addDays);
  return r.id;
 }
 if(op==='returnMulti29'){
  const ls=data.Lineas;check(Array.isArray(ls)&&ls.length>=2&&ls.length<=40,'Agrega entre 2 y 40 líneas de devolución');
  let group;
  for(const l of ls){
   check(l&&typeof l==='object','Línea de devolución inválida');
   const note=purchaseAction(sql,d,{op:'return15',id,data:{Producto:l.Producto,Partida28:l.Partida28,Cantidad:l.Cantidad,Motivo:data.Motivo,Referencia:group?'@'+crypto.randomUUID():data.Referencia}},user,post,!!group);
   group??=note;write(sql,'INSERT INTO note_group29 VALUES(?,?)',note,group);
  }
  return group;
 }
 if(op==='return15'){
  const p=d.purchase.find(p=>p.id===id),receipt=get(sql,'SELECT * FROM receipt15 WHERE purchase=?',String(id));
  check(p&&receipt&&p.Fecha<=today()&&!get(sql,'SELECT operation FROM foreign4 WHERE operation=?',p.id),'Solo se devuelven recepciones F2-10 en PEN');
  const l=get(sql,'SELECT * FROM receipt_line15 WHERE purchase=? AND product=?',p.id,data.Producto);
  check(l,'Producto no pertenece a la recepción');const n=int(data.Cantidad),reason=txt(data.Motivo),reference=normal(data.Referencia);
  check(internal||reference.length<=100&&/^[A-Z0-9]+(?:[-/][A-Z0-9]+)*$/.test(reference),'Referencia de nota inválida');
  if(receipt.kind==='Factura'&&!internal)check(/^F[A-Z0-9]{3}-\d{1,8}$/.test(reference)&&Number(reference.split('-')[1])>0,'Nota de crédito requiere serie F de cuatro caracteres y correlativo');
  const key=x=>normal(x).replace(/^([A-Z0-9]+)-0+(\d+)$/,'$1-$2');
  check(!rows(sql,'SELECT reference FROM credit_note15 WHERE vendor=?',p.Proveedor).some(x=>key(x.reference)===key(reference)),'Nota de crédito duplicada');
  const parts=partView28(sql,p.id,l.product);
  const selected=parts.length===1?parts[0]:parts.find(x=>x.part===Number(data.Partida28));
  check(!parts.length||selected&&selected.returned+n<=selected.quantity,'Selecciona una partida original con saldo suficiente');
  const prev=get(sql,'SELECT COALESCE(SUM(quantity),0) n FROM credit_note15 WHERE purchase=? AND product=?',p.id,l.product).n;
  check(prev+n<=l.quantity,'Cantidad supera lo originalmente recibido');
  const gross=proportion(l.gross,prev+n,l.quantity)-proportion(l.gross,prev,l.quantity);
  const base=proportion(l.base,prev+n,l.quantity)-proportion(l.base,prev,l.quantity);
  check(gross>0&&base<=gross,'Importe demasiado pequeño');
  // Use the original tax account, even if rules have subsequently changed.
  const tax=d.journal.find(j=>j.Concepto===p.id+' IGV'&&j.Haber==='421')?.Debe||'401';
  const applied=Math.min(p.Saldo,gross),remaining=gross-applied,operation=ref('NC');
  post({k:'purchase',op:'return15',id:p.id,data:{}},{purchaseReturn:{...l,...(selected?{lot:selected.lot,expiry:selected.expiry}:{}),quantity:n,gross,base,tax,applied,remaining,operation}});
  write(sql,'INSERT INTO credit_note15 VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',operation,p.id,p.Proveedor,l.product,n,reference,today(),gross,base,tax,applied,remaining,reason,actor);
  if(selected)write(sql,'INSERT INTO return_part28 VALUES(?,?)',operation,selected.part);
  if(remaining)write(sql,'INSERT INTO supplier_credit15 VALUES(?,?,?,?,?,?,?,?)',operation,p.Proveedor,today(),reference,'Nota de crédito',remaining,remaining,actor);
  return operation;
 }
 if(op==='advance15'){
  const v=vendor(d,data.Proveedor),reference=normal(txt(data.Referencia,3,100)),amount=money(data.Importe),operation=ref('ANT');
  check(!get(sql,'SELECT id FROM supplier_credit15 WHERE vendor=? AND reference=? AND kind=?',v.id,reference,'Transferencia'),'Transferencia ya registrada');
  post({k:'purchase',op:'advance15',data:{CuentaBancoPEN:data.CuentaBancoPEN}},{supplierAdvance:{operation,amount}});
  write(sql,'INSERT INTO supplier_credit15 VALUES(?,?,?,?,?,?,?,?)',operation,v.id,today(),reference,'Transferencia',amount,amount,actor);
  return operation;
 }
 if(op==='refundCredit29'){
  const c=get(sql,'SELECT * FROM supplier_credit15 WHERE id=?',String(id)),amount=money(data.Importe),bank=get(sql,'SELECT id,currency FROM bank_account16 WHERE id=?',Number(data.Cuenta)),reference=normal(txt(data.Referencia,3,100)),reason=txt(data.Motivo);
  check(c&&amount<=c.available&&bank?.currency==='PEN','Crédito disponible o cuenta PEN incompatibles');
  check(!get(sql,'SELECT id FROM supplier_refund29 WHERE account=? AND reference=?',bank.id,reference),'Referencia bancaria de reembolso duplicada');
  const operation=ref('REEMB-PROV');
  post({k:'purchase',op:'refundCredit29',data:{}},{supplierRefund:{operation,amount}});
  const j=d.journal.find(j=>j.Concepto===operation&&j.Debe==='104'&&j.Haber==='422');
  check(j&&j.Total===amount,'Asiento de reembolso no registrado');
  bankOpen30(sql,bank.id,today());write(sql,'INSERT INTO bank_link16 VALUES(?,?,?,?,?)',j.id,bank.id,amount,amount,actor);
  write(sql,'INSERT INTO supplier_refund29 VALUES(?,?,?,?,?,?,?,?,?)',operation,c.id,bank.id,j.id,today(),amount,reference,actor,reason);
  write(sql,'UPDATE supplier_credit15 SET available=available-? WHERE id=?',amount,c.id);
  return operation;
 }
 if(op==='applyCredit15'){
  const c=get(sql,'SELECT * FROM supplier_credit15 WHERE id=?',String(id)),p=d.purchase.find(p=>p.id===data.Compra);const amount=money(data.Importe);
  check(c&&p&&c.vendor===p.Proveedor&&amount<=c.available&&amount<=p.Saldo&&p.Fecha<=today(),'Crédito, proveedor o saldo incompatible');
  check(!get(sql,'SELECT operation FROM foreign4 WHERE operation=?',p.id),'Crédito en PEN: no aplica a compras en dólares');
  const operation=ref('APLIC');
  post({k:'purchase',op:'applyCredit15',id:p.id,data:{}},{supplierApplication:{operation,amount}});
  write(sql,'UPDATE supplier_credit15 SET available=available-? WHERE id=?',amount,c.id);
  write(sql,'INSERT INTO credit_apply15(credit,purchase,day,amount,actor,operation) VALUES(?,?,?,?,?,?)',c.id,p.id,today(),amount,actor,operation);
  return operation;
 }
 check(false,'Operación de compra desconocida');
}

export function purchasesView(sql,d,rights){
 // Bank outflows are exposed only as a minimal aggregate when purchases are restricted.
 if(rights.flow.includes('read')||rights.treasury.includes('read')||rights.review.includes('read'))d.AnticiposBanco=rows(sql,"SELECT day Fecha,amount Importe FROM supplier_credit15 WHERE kind='Transferencia'");
 if(rights.flow.includes('read')||rights.treasury.includes('read')||rights.review.includes('read'))d.ReembolsosProveedorBanco=rows(sql,'SELECT day Fecha,amount Importe FROM supplier_refund29');
 if(rights.sire.includes('read')&&rights.purchase.includes('read')){
  d.RegistroCompras15=rows(sql,'SELECT purchase,kind,supplier_doc FROM receipt15');
  const fiscalNotes=rows(sql,'SELECT id,purchase,vendor,reference,day,gross,base FROM credit_note15').filter(n=>get(sql,'SELECT kind FROM receipt15 WHERE purchase=?',n.purchase)?.kind==='Factura');
  const groups=new Map(),linked=new Map(rows(sql,'SELECT note,group_id FROM note_group29').map(x=>[x.note,x.group_id]));
  for(const n of fiscalNotes){
   const id=linked.get(n.id)||n.id,head=fiscalNotes.find(x=>x.id===id)||n;
   if(!groups.has(id))groups.set(id,{...head,gross:0,base:0,invoice:get(sql,'SELECT Factura FROM purchase WHERE id=?',head.purchase)?.Factura,ruc:get(sql,'SELECT supplier_doc FROM receipt15 WHERE purchase=?',head.purchase)?.supplier_doc});
   const g=groups.get(id);g.gross+=n.gross;g.base+=n.base;
  }
  d.NotasCompraSire=[...groups.values()];
 }
 if(!rights.purchase.includes('read'))return;
 const credits=rows(sql,'SELECT * FROM supplier_credit15 ORDER BY day DESC,id DESC'),applications=rows(sql,'SELECT * FROM credit_apply15 ORDER BY id DESC');
 const notes=rows(sql,'SELECT * FROM credit_note15 ORDER BY day DESC,id DESC');
 const linked=new Map(rows(sql,'SELECT note,group_id FROM note_group29').map(x=>[x.note,x.group_id]));
 const refs=new Map(notes.map(n=>[n.id,n.reference]));
 for(const n of notes)if(linked.has(n.id)){n.group29=linked.get(n.id);n.reference=refs.get(n.group29);}
 for(const c of credits)if(linked.has(c.id))c.reference=refs.get(linked.get(c.id));
 d.PoliticaCompra29=policy29(sql);
 d.MovimientosProveedor29=rights.pay.includes('read')?movement29(sql,d):null;
 d.CreditosProveedor=credits;
 d.ReembolsosProveedor29=rows(sql,'SELECT * FROM supplier_refund29 ORDER BY day DESC,id DESC').map(x=>rights.treasury.includes('read')?x:({credit:x.credit,day:x.day,amount:x.amount,reference:x.reference}));
 d.AplicacionesProveedor=applications;
 d.NotasCompra=notes;
 for(const p of d.purchase){
  const receipt=get(sql,'SELECT * FROM receipt15 WHERE purchase=?',p.id);
  if(receipt){
   p.Recepción={...receipt,meta28:get(sql,'SELECT * FROM receipt_meta28 WHERE purchase=?',p.id),lines:rows(sql,'SELECT * FROM receipt_line15 WHERE purchase=? ORDER BY product',p.id).map(l=>({...l,parts28:partView28(sql,p.id,l.product),unit29:get(sql,'SELECT * FROM receipt_unit29 WHERE purchase=? AND product=?',p.id,l.product),returned:notes.filter(n=>n.purchase===p.id&&n.product===l.product).reduce((a,n)=>a+n.quantity,0)}))};
  }
  p.Cuotas28=terms28(sql,p);
  p.NotasCredito=notes.filter(n=>n.purchase===p.id);
  p.CreditosAplicados=applications.filter(n=>n.purchase===p.id);
 }
 if(rights.vendor.includes('read')&&rights.prod.includes('read')){
  d.SolicitudesCompra=rows(sql,'SELECT * FROM request15 ORDER BY id DESC').map(r=>({...r,revisions29:rows(sql,'SELECT * FROM request_revision29 WHERE request=? ORDER BY revision DESC',r.id),detail:requestLines(sql,r.id),offers:rows(sql,'SELECT * FROM offer15 WHERE request=? ORDER BY id',r.id).map(o=>({...o,revisions28:rows(sql,'SELECT * FROM offer_revision28 WHERE offer=? ORDER BY revision DESC',o.id),detail:rows(sql,'SELECT * FROM offer_line15 WHERE offer=?',o.id)}))}));
  d.OrdenesCompra=rows(sql,'SELECT id FROM purchase_order15 ORDER BY id DESC').map(o=>orderSnapshot(sql,o.id));
 }
}
export function verifyPurchases(sql){
 const journal=rows(sql,'SELECT Concepto,Debe,Haber,Total FROM journal');
 const account=(ref,code)=>journal.filter(j=>j.Concepto===ref).reduce((n,j)=>n+(j.Debe===code?j.Total:0)-(j.Haber===code?j.Total:0),0);
 for(const {id} of rows(sql,'SELECT id FROM purchase_order15')){
  const o=orderSnapshot(sql,id);check(o.detail.every(l=>l.pending>=0)&&(!o.cancelled||!o.receipts.length),'Recepciones exceden orden o cancelación incorrecta');
 }
 for(const r of rows(sql,'SELECT * FROM receipt15')){
  const p=get(sql,'SELECT * FROM purchase WHERE id=?',r.purchase),ls=rows(sql,'SELECT * FROM receipt_line15 WHERE purchase=?',r.purchase);
  check(p&&ls.length&&ls.reduce((n,l)=>n+l.gross,0)===p.Total&&ls.reduce((n,l)=>n+l.base,0)===(r.kind==="Factura"?net(p.Total):p.Total)&&ls.reduce((n,l)=>n+l.extra,0)===r.extra,'Recepción no concilia con su factura');
  for(const l of ls){
   const m=get(sql,'SELECT SUM(Cambio) n FROM move WHERE Concepto=? AND Producto=? AND Almacén=?',p.id,l.product,l.warehouse);
   const notes=rows(sql,'SELECT * FROM credit_note15 WHERE purchase=? AND product=?',p.id,l.product);
   check(m.n===l.quantity&&l.quantity>=notes.reduce((n,c)=>n+c.quantity,0)&&l.gross>=notes.reduce((n,c)=>n+c.gross,0),'Movimientos o notas no concilian con recepción');
  }
 }
 for(const n of rows(sql,'SELECT * FROM credit_note15')){
  check(account(n.id,'421')===n.applied&&account(n.id,'422')===n.remaining,'Nota de crédito no concilia con cuentas por pagar');
  const m=get(sql,'SELECT SUM(Cambio) n FROM move WHERE Concepto=? AND Producto=?',n.id,n.product);
  check(m.n===-n.quantity,'Devolución no concilia con kardex');
 }
 for(const c of rows(sql,'SELECT * FROM supplier_credit15')){
  const apps=rows(sql,'SELECT * FROM credit_apply15 WHERE credit=?',c.id);
  const refunds=get(sql,'PRAGMA user_version').user_version>=29?rows(sql,'SELECT amount FROM supplier_refund29 WHERE credit=?',c.id):[];
  check(c.available===c.amount-apps.reduce((n,a)=>n+a.amount,0)-refunds.reduce((n,a)=>n+a.amount,0)&&account(c.id,'422')===c.amount,'Crédito no concilia');
  if(c.kind==='Transferencia')check(account(c.id,'104')===-c.amount,'Anticipo no concilia con banco');
  for(const a of apps)check(account(a.operation,'421')===a.amount&&account(a.operation,'422')===-a.amount&&get(sql,'SELECT Proveedor FROM purchase WHERE id=?',a.purchase)?.Proveedor===c.vendor,'Aplicación inválida');
 }
 for(const p of rows(sql,'SELECT id,Total,Saldo FROM purchase')){
  // USD payments are verified separately by finance.
  if(get(sql,'SELECT operation FROM foreign4 WHERE operation=?',p.id))continue;
  const applied=rows(sql,'SELECT applied FROM credit_note15 WHERE purchase=?',p.id).reduce((a,n)=>a+n.applied,0)+rows(sql,'SELECT amount FROM credit_apply15 WHERE purchase=?',p.id).reduce((a,n)=>a+n.amount,0);
  if(!get(sql,'SELECT purchase FROM receipt15 WHERE purchase=?',p.id)&&!applied)continue;
  const paid=-get(sql,'SELECT COALESCE(SUM(Importe),0) n FROM pay WHERE Referencia=?',p.id).n;
  check(p.Saldo===p.Total-paid-applied,'Saldo documental de compra no concilia');
 }
}
