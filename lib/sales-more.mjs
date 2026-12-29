import {policy32,revoked32,schedule32,scheduleRows32,refundTotal32,campaignCheck32,enforceDiscount32} from './sales32.mjs';
import {bankOpen30} from './treasury30.mjs';
// F2-12: immutable sale snapshots, credit controls, schedules and credit notes.
import {check} from './core.mjs';
import {today} from './catalog.mjs';
import {decimal,proportion} from './money.mjs';
import {pricingRows} from './catalog-more.mjs';
import {effectivePrice} from './catalog-pricing.mjs';
const rows=(s,q,...v)=>s.prepare(q).all(...v);
const get=(s,q,...v)=>s.prepare(q).get(...v);
const put=(s,q,...v)=>s.prepare(q).run(...v);
const ddl=[
 "CREATE TABLE credit_policy17(id INTEGER PRIMARY KEY,payer TEXT NOT NULL REFERENCES pac(id),ceiling INTEGER NOT NULL CHECK(ceiling>=0),block_overdue INTEGER NOT NULL CHECK(block_overdue IN (0,1)),reason TEXT NOT NULL,actor TEXT NOT NULL,stamp TEXT DEFAULT CURRENT_TIMESTAMP) STRICT",
 "CREATE TABLE approval17(id INTEGER PRIMARY KEY,payer TEXT NOT NULL REFERENCES pac(id),maximum INTEGER NOT NULL CHECK(maximum>0),expiry TEXT NOT NULL,reason TEXT NOT NULL,actor TEXT NOT NULL,used TEXT UNIQUE REFERENCES sale(id)) STRICT",
 "CREATE TABLE campaign17(id INTEGER PRIMARY KEY,code TEXT NOT NULL UNIQUE,description TEXT NOT NULL,percentage INTEGER NOT NULL CHECK(percentage BETWEEN 1 AND 5000),start TEXT NOT NULL,finish TEXT NOT NULL,actor TEXT NOT NULL,disabled INTEGER NOT NULL DEFAULT 0 CHECK(disabled IN (0,1)),disabled_by TEXT NOT NULL DEFAULT '') STRICT",
 "CREATE TABLE sale_snapshot17(sale TEXT PRIMARY KEY REFERENCES sale(id),payer TEXT NOT NULL REFERENCES pac(id),currency TEXT NOT NULL CHECK(currency IN ('PEN','USD')),initial_due INTEGER NOT NULL CHECK(initial_due>=0),campaign INTEGER REFERENCES campaign17(id),approval INTEGER REFERENCES approval17(id),actor TEXT NOT NULL,stamp TEXT DEFAULT CURRENT_TIMESTAMP,reason TEXT NOT NULL) STRICT",
 "CREATE TABLE installment17(sale TEXT NOT NULL REFERENCES sale_snapshot17(sale),seq INTEGER NOT NULL CHECK(seq>0),day TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>0),PRIMARY KEY(sale,seq)) STRICT",
 "CREATE TABLE sale_line17(sale TEXT NOT NULL REFERENCES sale_snapshot17(sale),line INTEGER NOT NULL,product TEXT NOT NULL REFERENCES prod(id),quantity INTEGER NOT NULL CHECK(quantity>0),base INTEGER NOT NULL CHECK(base>=0),tax INTEGER NOT NULL CHECK(tax>=0),cost INTEGER NOT NULL CHECK(cost>=0),income_account TEXT NOT NULL,tax_account TEXT NOT NULL,cost_account TEXT NOT NULL,physical INTEGER NOT NULL CHECK(physical IN (0,1)),PRIMARY KEY(sale,line)) STRICT",
 "CREATE TABLE sale_note17(id TEXT PRIMARY KEY,sale TEXT NOT NULL REFERENCES sale_snapshot17(sale),line INTEGER NOT NULL,doc TEXT NOT NULL UNIQUE REFERENCES doc(id),quantity INTEGER NOT NULL CHECK(quantity>0),base INTEGER NOT NULL CHECK(base>=0),tax INTEGER NOT NULL CHECK(tax>=0),cost INTEGER NOT NULL CHECK(cost>=0),applied INTEGER NOT NULL CHECK(applied>=0),credit INTEGER NOT NULL CHECK(credit>=0),reason TEXT NOT NULL,actor TEXT NOT NULL,day TEXT NOT NULL,CHECK(base+tax=applied+credit),CHECK(base+tax>0)) STRICT",
 "CREATE TABLE customer_credit17(id TEXT PRIMARY KEY,payer TEXT NOT NULL REFERENCES pac(id),kind TEXT NOT NULL CHECK(kind IN ('Transferencia','Nota de crédito')),reference TEXT NOT NULL,day TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>0),available INTEGER NOT NULL CHECK(available BETWEEN 0 AND amount),actor TEXT NOT NULL,UNIQUE(payer,kind,reference)) STRICT",
 "CREATE TABLE customer_apply17(id TEXT PRIMARY KEY,credit TEXT NOT NULL REFERENCES customer_credit17(id),sale TEXT NOT NULL REFERENCES sale(id),amount INTEGER NOT NULL CHECK(amount>0),day TEXT NOT NULL,actor TEXT NOT NULL) STRICT",
];
export function installSales(sql,q){for(const s of ddl)sql.exec(q(s));}
export const salesOps=['policy17','approval17','campaign17','disableCampaign17','return17','returnAll17','advance17','apply17','policy32','revokeApproval32','reschedule32','refundCustomer32','collection32'];
const money=(v,zero=false)=>{const n=decimal(v);check(n<=100000000&&(zero||n>0),'Importe fuera de rango');return n;};
const text=(v,min=3,max=200)=>{const s=String(v??'').trim();check(s.length>=min&&s.length<=max,'Texto obligatorio o fuera de rango');return s;};
const date=s=>{check(typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s,'Fecha inválida');return s;};
const plus=(day,n)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10);
const payer=s=>s.Responsable||s.Paciente;
const amountNotes=(sql,id)=>get(sql,'SELECT COALESCE(SUM(base+tax),0) n FROM sale_note17 WHERE sale=?',id).n;
const policy=(sql,id)=>get(sql,'SELECT * FROM credit_policy17 WHERE payer=? ORDER BY id DESC LIMIT 1',id);
function installments(sql,s){
 const revision=schedule32(sql,s.id),list=revision?JSON.parse(revision.schedule):rows(sql,'SELECT * FROM installment17 WHERE sale=? ORDER BY seq',s.id);
 let applied=list.reduce((n,r)=>n+r.amount,0)-s.Saldo;
 return list.map(r=>{const n=Math.min(r.amount,Math.max(0,applied));applied-=n;return {...r,remaining:r.amount-n};});
}
function activePayer(sql,d,id){check(d.pac.some(p=>p.id===id)&&get(sql,'SELECT active FROM profiles5 WHERE person=?',id)?.active,'Responsable activo de esta sede requerido');return id;}
const ref=(d,prefix)=>prefix+'17-'+String(d.n+1).padStart(6,'0');
function bump(sql,d){d.version++;put(sql,'UPDATE control SET version=? WHERE id=1',d.version);}
const foreign=(sql,id)=>!!get(sql,'SELECT 1 FROM foreign4 WHERE operation=?',id);
export function prepareSale(sql,d,cmd,rights,user){
 const {k,op='save',data={},source,id}=cmd;
 if(k==='sale'&&op==='refund'){
  check(!get(sql,'SELECT 1 FROM sale_note17 WHERE sale=?',id)&&!get(sql,'SELECT 1 FROM customer_apply17 WHERE sale=?',id),'Venta con notas o créditos: usa la devolución por líneas');
 }
 if(k!=='pos'||op!=='save')return null;
 date(data.Fecha);check(data.Fecha<=today(),'La venta no puede ser futura');
 let reason='';
 if(data.Fecha<today()){
  check(!['Ventas','Vendedor'].includes(user.Rol),'Solo administración o contabilidad puede registrar ventas retroactivas');
  reason=text(data.MotivoRetroactivo,5);
 }
 const currency=data.Moneda||'PEN';
 check(currency==='PEN'||currency==='USD','Moneda inválida');
 let campaign=null;
 if(data.Campaña){
  check(!source&&currency==='PEN'&&data.Fecha===today()&&rights.pos.includes('discount')&&!Number(data.Descuento||0),'Campaña solo en venta directa PEN sin descuento manual');
  campaign=get(sql,'SELECT * FROM campaign17 WHERE id=?',Number(data.Campaña));
  check(campaign&&!campaign.disabled&&campaign.start<=data.Fecha&&campaign.finish>=data.Fecha,'Campaña no vigente');
  check(data.ListaPrecio==='Público','Campaña solo sobre lista pública');
  check(Array.isArray(data.Detalle)&&data.Detalle.length,'Carrito requerido');
  const prices=pricingRows(sql);
  let gross=0;
  for(const l of data.Detalle){
   const p=d.prod.find(p=>p.id===l.product);check(p&&Number.isInteger(Number(l.q))&&Number(l.q)>0&&Number(l.q)<=10000,'Producto o cantidad inválida');
   const priced=prices(p);check(effectivePrice(priced,'Público',data.Fecha)===p.Precio,'No combina campaña con promoción de producto');
   gross+=p.Precio*Number(l.q);
  }
  const discount=proportion(gross,campaign.percentage,10000);campaignCheck32(sql,campaign,data.Responsable||data.Paciente,gross,discount);data.Descuento=(discount/100).toFixed(2);
 }
 const n=Number(data.Cuotas||1),first=data.PrimerVencimiento||plus(data.Fecha,30);
 check(Number.isInteger(n)&&n>=1&&n<=12,'Entre 1 y 12 cuotas');date(first);
 check(first>=data.Fecha&&plus(first,(n-1)*30)<=plus(data.Fecha,365),'Vencimientos fuera de los 365 días siguientes a la venta');
 check(currency==='PEN'||(!data.PrimerVencimiento&&n===1&&!data.CuotasPersonalizadas32),'Cronograma nuevo solo en PEN');
 check(!data.ModoCuotas32||['Mensual','30 días'].includes(data.ModoCuotas32),'Periodicidad inválida');
 return {currency,campaign:campaign?.id||null,n,first,mode:data.ModoCuotas32,custom:data.CuotasPersonalizadas32,approval:data.Aprobación||null,reason,actor:user.Usuario};
}
function distribute(total,weights){
 const sum=weights.reduce((n,w)=>n+w,0);if(!sum){check(total===0,'Distribución inconsistente');return weights.map(()=>0);}
 let cumulative=0,prev=0;return weights.map(w=>{cumulative+=w;const next=proportion(total,cumulative,sum),n=next-prev;prev=next;return n;});
}
export function recordSale(sql,d,result,meta){
 if(!meta)return;
 const id=result.id,who=payer(result),global=policy32(sql),p=policy(sql,who)||(global.required?global:null);
 if(meta.currency==='PEN')enforceDiscount32(sql,result);else check(global.max_discount===10000&&global.min_margin===0,'Política de descuento/margen requiere revisión de ventas USD');
 let approval=null;
 if(result.Saldo&&p){
  const previous=d.sale.filter(s=>s.id!==id&&payer(s)===who&&s.Saldo>0);
  const exposure=previous.reduce((n,s)=>n+s.Saldo,result.Saldo);
  const overdue=previous.some(s=>installments(sql,s).some(r=>r.remaining>0&&r.day<today()));
  if(exposure>p.ceiling||p.block_overdue&&overdue){
   approval=get(sql,'SELECT * FROM approval17 WHERE id=?',Number(meta.approval));
   check(approval&&approval.payer===who&&!approval.used&&!revoked32(sql,approval.id)&&(!global.separate||approval.actor!==meta.actor)&&approval.expiry>=today()&&approval.maximum>=result.Saldo,'Crédito supera política o mora: requiere aprobación vigente');
  }
 }
 check(!meta.approval||approval,'La aprobación solo se utiliza para una excepción de crédito');
 put(sql,'INSERT INTO sale_snapshot17(sale,payer,currency,initial_due,campaign,approval,actor,reason) VALUES(?,?,?,?,?,?,?,?)',id,who,meta.currency,result.Saldo,meta.campaign,approval?.id||null,meta.actor,meta.reason);
 if(approval)put(sql,'UPDATE approval17 SET used=? WHERE id=?',id,approval.id);
 if(meta.custom)check(result.Saldo>0,'Cronograma personalizado requiere saldo pendiente');
 if(result.Saldo&&meta.currency==='PEN'){
  check(result.Saldo>=meta.n,'El saldo no alcanza un céntimo por cuota');
  const parts=scheduleRows32(result.Saldo,meta.first,meta.n,meta.mode,meta.custom,result.Fecha);
  parts.forEach(r=>put(sql,'INSERT INTO installment17 VALUES(?,?,?,?)',id,r.seq,r.day,r.amount));
 }
 if(meta.currency!=='PEN')return;
 const ls=result.Detalle,physical=ls.map(l=>d.prod.find(p=>p.id===l.product).Categoría!=='Servicio');
 const weight=ls.map(l=>l.Precio*l.q);
 const revenue=d.journal.find(j=>j.Debe==='121'&&j.Concepto===id);
 const services=d.journal.find(j=>j.Debe==='121'&&j.Concepto===id+' · servicios');
 const tax=d.journal.find(j=>j.Debe==='121'&&j.Concepto===id+' IGV');
 const cost=d.journal.find(j=>j.Debe!=='201'&&j.Haber==='201'&&j.Concepto===id+' costo');
 const bases=distribute(revenue?.Total||0,weight.map((w,i)=>physical[i]?w:0));
 const svc=distribute(services?.Total||0,weight.map((w,i)=>!physical[i]?w:0));
 const taxes=distribute(tax?.Total||0,weight);
 ls.forEach((l,i)=>{check(bases[i]+svc[i]+taxes[i]>=l.q,'El descuento deja menos de un céntimo por unidad');put(sql,'INSERT INTO sale_line17 VALUES(?,?,?,?,?,?,?,?,?,?,?)',id,i,l.product,l.q,bases[i]+svc[i],taxes[i],l.Costo*l.q,physical[i]?revenue?.Haber||'701':services?.Haber||'704',tax?.Haber||'401',cost?.Debe||'691',+physical[i]);});
 check(bases.reduce((a,b)=>a+b,0)+svc.reduce((a,b)=>a+b,0)+taxes.reduce((a,b)=>a+b,0)===result.Total,'Detalle de venta no concilia');
}
export function salesAction(sql,d,cmd,user,post,full=false){
 const {op,id,data={}}=cmd,actor=user.Usuario;
 if(op==='policy32'){
  const required=data.Obligatorio,block=data.BloquearMora,separate=data.Separar,discount=decimal(data.MaxDescuento),margin=decimal(data.MinMargen);
  check([required,block,separate].every(x=>['Sí','No'].includes(x))&&discount<=10000&&margin<=10000,'Política inválida');
  const r=put(sql,'INSERT INTO sales_policy32(ceiling,required,block_overdue,separate,max_discount,min_margin,actor,reason) VALUES(?,?,?,?,?,?,?,?)',money(data.Limite,true),+(required==='Sí'),+(block==='Sí'),+(separate==='Sí'),discount,margin,actor,text(data.Motivo,10));bump(sql,d);return String(r.lastInsertRowid);
 }
 if(op==='revokeApproval32'){
  const a=get(sql,'SELECT * FROM approval17 WHERE id=?',Number(id));check(a&&!a.used&&!revoked32(sql,a.id),'Aprobación no disponible');
  put(sql,'INSERT INTO approval_revoke32 VALUES(?,?,?,?)',a.id,actor,text(data.Motivo,10),today());bump(sql,d);return String(a.id);
 }
 if(op==='reschedule32'){
  const s=d.sale.find(v=>v.id===id),snap=get(sql,'SELECT * FROM sale_snapshot17 WHERE sale=?',String(id));
  check(s&&s.Saldo>0&&snap?.currency==='PEN'&&s.Estado!=='Devuelta','Venta PEN con saldo nuevo requerida');
  const schedule=scheduleRows32(s.Saldo,today(),1,'30 días',text(data.Cuotas,5,3000),today());
  const r=put(sql,'INSERT INTO schedule_revision32(sale,day,amount,previous,schedule,actor,reason) VALUES(?,?,?,?,?,?,?)',id,today(),s.Saldo,JSON.stringify(installments(sql,s)),JSON.stringify(schedule),actor,text(data.Motivo,10));bump(sql,d);return String(r.lastInsertRowid);
 }
 if(op==='collection32'){
  const s=d.sale.find(v=>v.id===id);check(s&&s.Saldo>0,'Venta con saldo requerida');check(['Contacto','Compromiso','Incidencia'].includes(data.Tipo),'Tipo de seguimiento inválido');
  const promise=data.FechaCompromiso?date(data.FechaCompromiso):null;check(!promise||promise>=today(),'Compromiso no puede ser pasado');
  const r=put(sql,'INSERT INTO sale_event32(sale,kind,actor,day,detail) VALUES(?,?,?,?,?)',id,data.Tipo,actor,today(),JSON.stringify({note:text(data.Motivo,5,500),promise}));bump(sql,d);return String(r.lastInsertRowid);
 }
 if(op==='refundCustomer32'){
  const c=get(sql,'SELECT * FROM customer_credit17 WHERE id=?',String(id)),n=money(data.Importe),bank=get(sql,'SELECT * FROM bank_account16 WHERE id=?',Number(data.Cuenta)),reference=text(data.Referencia,3,100).toUpperCase(),reason=text(data.Motivo,10);
  check(c&&n<=c.available&&bank?.currency==='PEN','Crédito disponible o cuenta PEN incompatible');check(get(sql,'SELECT COALESCE(SUM(amount),0) n FROM bank_link16 WHERE account=?',bank.id).n>=n,'Saldo bancario asignado insuficiente');check(!get(sql,'SELECT id FROM customer_refund32 WHERE account=? AND reference=?',bank.id,reference),'Referencia de reembolso duplicada');
  bankOpen30(sql,bank.id,today());const operation=ref(d,'REEMB-CLI');
  const j=post({k:'journal',data:{Fecha:today(),Concepto:operation,Debe:'122',Haber:'104',Total:(n/100).toFixed(2)}});
  put(sql,'INSERT INTO bank_link16 VALUES(?,?,?,?,?)',j.id,bank.id,-n,-n,actor);
  put(sql,'INSERT INTO customer_refund32 VALUES(?,?,?,?,?,?,?,?,?)',operation,c.id,bank.id,j.id,today(),n,reference,actor,reason);put(sql,'UPDATE customer_credit17 SET available=available-? WHERE id=?',n,c.id);return operation;
 }
 if(op==='policy17'){
  const who=activePayer(sql,d,data.Responsable),limit=money(data.Limite,true);
  check(['Sí','No'].includes(data.BloquearMora),'Indica política de mora');
  const result=put(sql,'INSERT INTO credit_policy17(payer,ceiling,block_overdue,reason,actor) VALUES(?,?,?,?,?)',who,limit,+(data.BloquearMora==='Sí'),text(data.Motivo,5),actor);bump(sql,d);return String(result.lastInsertRowid);
 }
 if(op==='approval17'){
  const who=activePayer(sql,d,data.Responsable),expires=date(data.Vence);
  check(expires>=today()&&expires<=plus(today(),30),'Aprobación vigente hasta 30 días');
  const result=put(sql,'INSERT INTO approval17(payer,maximum,expiry,reason,actor) VALUES(?,?,?,?,?)',who,money(data.Importe),expires,text(data.Motivo,5),actor);bump(sql,d);return String(result.lastInsertRowid);
 }
 if(op==='campaign17'){
  const code=text(data.Codigo,3,30).toUpperCase(),start=date(data.Inicio),finish=date(data.Fin),pct=decimal(data.Porcentaje);
  check(/^[A-Z0-9_-]+$/.test(code)&&start<=finish&&finish>=today()&&pct>=1&&pct<=5000,'Código, vigencia o porcentaje inválido (máximo 50%)');
  const result=put(sql,'INSERT INTO campaign17(code,description,percentage,start,finish,actor) VALUES(?,?,?,?,?,?)',code,text(data.Nombre),pct,start,finish,actor);
  const uses=Number(data.MaxUsos||0),payer=data.Responsable?activePayer(sql,d,data.Responsable):null;check(Number.isInteger(uses)&&uses>=0&&uses<=100000,'Límite de usos inválido');
  put(sql,'INSERT INTO campaign_rule32 VALUES(?,?,?,?,?)',result.lastInsertRowid,payer,uses,money(data.Minimo||0,true),money(data.Presupuesto||0,true));bump(sql,d);return String(result.lastInsertRowid);
 }
 if(op==='disableCampaign17'){
  check(get(sql,'SELECT 1 FROM campaign17 WHERE id=? AND disabled=0',Number(id)),'Campaña no disponible');
  put(sql,'UPDATE campaign17 SET disabled=1,disabled_by=? WHERE id=?',actor,Number(id));bump(sql,d);return String(id);
 }
 if(op==='advance17'){
  const who=activePayer(sql,d,data.Responsable),reference=text(data.Referencia,3,100).toUpperCase(),amount=money(data.Importe),operation=ref(d,'ANTC');
  check(!get(sql,"SELECT 1 FROM customer_credit17 WHERE kind='Transferencia' AND reference=?",reference),'Anticipo duplicado');
  post({k:'sale',op:'advance17',data:{CuentaBancoPEN:data.CuentaBancoPEN}},{customerAdvance:{operation,amount}});
  put(sql,'INSERT INTO customer_credit17 VALUES(?,?,?,?,?,?,?,?)',operation,who,'Transferencia',reference,today(),amount,amount,actor);return operation;
 }
 if(op==='apply17'){
  const c=get(sql,'SELECT * FROM customer_credit17 WHERE id=?',String(id)),s=d.sale.find(v=>v.id===data.Venta),amount=money(data.Importe),operation=ref(d,'APC');
  check(c&&s&&c.payer===payer(s)&&s.Saldo>=amount&&c.available>=amount&&s.Estado!=='Devuelta'&&s.Fecha<=today()&&!foreign(sql,s.id),'Crédito, responsable, moneda o saldo incompatible');
  post({k:'sale',op:'apply17',id:s.id,data:{}},{customerApply:{operation,amount}});
  put(sql,'UPDATE customer_credit17 SET available=available-? WHERE id=?',amount,c.id);
  put(sql,'INSERT INTO customer_apply17 VALUES(?,?,?,?,?,?)',operation,c.id,s.id,amount,today(),actor);return operation;
 }
 if(op==='returnAll17'){
  const s=d.sale.find(v=>v.id===id);check(s&&s.Estado!=='Devuelta','Venta no disponible');
  const list=rows(sql,'SELECT * FROM sale_line17 WHERE sale=? ORDER BY line',id);check(list.length,'Venta histórica o USD sin detalle nuevo');
  let last;for(const l of list){const left=l.quantity-rows(sql,'SELECT quantity FROM sale_note17 WHERE sale=? AND line=?',id,l.line).reduce((n,r)=>n+r.quantity,0);if(left)last=salesAction(sql,d,{k:'sale',op:'return17',id,data:{Linea:l.line,Cantidad:left,Motivo:data.Motivo}},user,post,true);}
  check(last&&s.Estado==='Devuelta','No se completó la devolución');return last;
 }
 if(op==='return17'){
  const s=d.sale.find(v=>v.id===id),l=get(sql,'SELECT * FROM sale_line17 WHERE sale=? AND line=?',String(id),Number(data.Linea)),quantity=Number(data.Cantidad),reason=text(data.Motivo,5);
  check(s&&s.Estado!=='Devuelta'&&l&&s.Fecha<=today()&&!foreign(sql,id),'Devolución por línea solo en ventas PEN nuevas');
  check(full||!d.order.some(o=>o.Venta===id&&!['Entregada','Cancelada'].includes(o.Estado)),'Orden óptica activa: registra devolución completa o finaliza trabajo');
  check(Number.isSafeInteger(quantity)&&quantity>0,'Cantidad inválida');
  const notes=rows(sql,'SELECT * FROM sale_note17 WHERE sale=? AND line=?',id,l.line),prev=notes.reduce((n,r)=>n+r.quantity,0);
  check(prev+quantity<=l.quantity,'Cantidad supera lo vendido');
  const part=n=>proportion(n,prev+quantity,l.quantity)-proportion(n,prev,l.quantity);
  const lineGross=l.base+l.tax,gBefore=proportion(lineGross,prev,l.quantity),gAfter=proportion(lineGross,prev+quantity,l.quantity),gross=gAfter-gBefore;
  const tax=proportion(l.tax,gAfter,lineGross)-proportion(l.tax,gBefore,lineGross),base=gross-tax,cost=part(l.cost);
  check(gross>0,'Importe de devolución inferior a un céntimo');
  const applied=Math.min(s.Saldo,gross),credit=gross-applied,operation=ref(d,'NCC');
  const total=amountNotes(sql,id)+gross,warehouse=get(sql,'SELECT warehouse FROM sale_loc14 WHERE sale=?',id)?.warehouse;
  let allocation=[];
  if(l.physical){
   check(warehouse,'Almacén original no documentado');
   let skip=rows(sql,'SELECT * FROM sale_note17 WHERE sale=?',id).filter(n=>get(sql,'SELECT product FROM sale_line17 WHERE sale=? AND line=?',id,n.line)?.product===l.product).reduce((n,r)=>n+r.quantity,0),left=quantity;
   const lots=rows(sql,"SELECT movement,allocation FROM trace14 WHERE operation=? AND kind='pos' ORDER BY rowid",id).filter(r=>get(sql,'SELECT Producto FROM move WHERE id=?',r.movement)?.Producto===l.product).flatMap(r=>JSON.parse(r.allocation));
   for(const lot of lots){const q=Math.min(left,Math.max(0,lot.q-skip));skip=Math.max(0,skip-lot.q);if(q){allocation.push({...lot,q});left-=q;}if(!left)break;}
   check(!left,'Trazabilidad de lotes original incompleta');
  }
  const result=post({k:'sale',op:'return17',id,data:{}},{customerReturn:{...l,quantity,base,tax,cost,gross,applied,credit,operation,warehouse,fully:total===s.Total,cancelOrder:full},...(l.physical?{incomingLots:allocation,inventoryLocation:warehouse}:{})});
  put(sql,'INSERT INTO sale_note17 VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',operation,id,l.line,result.note,quantity,base,tax,cost,applied,credit,reason,actor,today());
  if(credit)put(sql,'INSERT INTO customer_credit17 VALUES(?,?,?,?,?,?,?,?)',operation,payer(s),'Nota de crédito',result.note,today(),credit,credit,actor);
  return operation;
 }
 check(false,'Operación desconocida');
}
export function salesView(sql,d,rights){
 if(rights.flow.includes('read')||rights.review.includes('read')||rights.treasury.includes('read'))d.AnticiposClientesBanco=rows(sql,"SELECT day Fecha,amount Importe FROM customer_credit17 WHERE kind='Transferencia'");
 if(rights.doc.includes('read')||rights.sire.includes('read'))d.NotasVentaSire17=rows(sql,'SELECT doc,base,tax FROM sale_note17');
 if(rights.flow.includes('read')||rights.review.includes('read')||rights.treasury.includes('read'))d.ReembolsosCliente32=rows(sql,'SELECT day Fecha,amount Importe FROM customer_refund32');
 if(rights.quote.includes('read'))d.RevisionesCotizacion32=rows(sql,'SELECT * FROM quote_revision32 ORDER BY stamp DESC');
 if(!rights.sale.includes('read'))return;
 d.PoliticaVentas32=policy32(sql);d.Revocaciones32=rows(sql,'SELECT * FROM approval_revoke32');d.Reembolsos32=rows(sql,'SELECT * FROM customer_refund32 ORDER BY day DESC');d.Seguimiento32=rows(sql,'SELECT * FROM sale_event32 ORDER BY id DESC').map(e=>({...e,detail:JSON.parse(e.detail)}));d.Reprogramaciones32=rows(sql,'SELECT * FROM schedule_revision32 ORDER BY id DESC').map(e=>({...e,previous:JSON.parse(e.previous),schedule:JSON.parse(e.schedule)}));
 d.Campañas17=rows(sql,'SELECT * FROM campaign17 ORDER BY id DESC').map(c=>({...c,rule:get(sql,'SELECT * FROM campaign_rule32 WHERE campaign=?',c.id),uses:get(sql,'SELECT COUNT(*) n FROM sale_snapshot17 WHERE campaign=?',c.id).n}));
 d.Politicas17=rows(sql,'SELECT * FROM credit_policy17 ORDER BY id DESC').filter((p,i,a)=>a.findIndex(x=>x.payer===p.payer)===i);
 d.Aprobaciones17=rows(sql,'SELECT * FROM approval17 ORDER BY id DESC').map(a=>({...a,revoked:revoked32(sql,a.id)}));
 d.CreditosCliente17=rows(sql,'SELECT * FROM customer_credit17 ORDER BY day DESC,id DESC');
 d.AplicacionesCliente17=rows(sql,'SELECT * FROM customer_apply17 ORDER BY day DESC,id DESC');
 d.NotasVenta17=rows(sql,'SELECT * FROM sale_note17 ORDER BY day DESC,id DESC');
 for(const s of d.sale){
  const snap=get(sql,'SELECT * FROM sale_snapshot17 WHERE sale=?',s.id),notes=d.NotasVenta17.filter(n=>n.sale===s.id);
  s.ResponsableCuenta=payer(s);s.TotalNotas=notes.reduce((n,x)=>n+x.base+x.tax,0);if(rights.journal.length)s.CostoDevuelto=notes.reduce((n,x)=>n+x.cost,0);
  s.TotalVigente=s.Estado==='Devuelta'?0:s.Total-s.TotalNotas;
  s.Cronograma=installments(sql,s);
  s.Vencido=s.Cronograma.filter(r=>r.day<today()).reduce((n,r)=>n+r.remaining,0);
  s.Vence=s.Cronograma.find(r=>r.remaining)?.day||'';
  s.Campaña=snap?.campaign?d.Campañas17.find(c=>c.id===snap.campaign)?.code||'':'';
  s.RegistroVenta17=snap?{...snap}:null;
  s.LineasDevolucion17=rows(sql,'SELECT line,product,quantity,base,tax FROM sale_line17 WHERE sale=? ORDER BY line',s.id).map(l=>({...l,remaining:l.quantity-notes.filter(n=>n.line===l.line).reduce((n,r)=>n+r.quantity,0)}));
 }
 const accounts=new Map();
 for(const s of d.sale){const who=payer(s),a=accounts.get(who)||{payer:who,total:0,due:0,overdue:0,unscheduled:0,credit:0};a.total+=s.TotalVigente;a.due+=s.Saldo;a.overdue+=s.Vencido;if(!s.Cronograma.length)a.unscheduled+=s.Saldo;accounts.set(who,a);}
 for(const c of d.CreditosCliente17){const a=accounts.get(c.payer)||{payer:c.payer,total:0,due:0,overdue:0,unscheduled:0,credit:0};a.credit+=c.available;accounts.set(c.payer,a);}
 if(!rights.journal.length)d.NotasVenta17=d.NotasVenta17.map(n=>{const x={...n};delete x.cost;return x;});
 if(rights.pay.includes('read'))d.HistorialCobro32=d.sale.filter(s=>s.RegistroVenta17?.currency==='PEN'&&!(s.Estado==='Devuelta'&&!s.TotalNotas)).map(s=>({id:s.id,payer:payer(s),day:s.Fecha,total:s.Total,events:[...d.pay.filter(p=>p.Referencia===s.id).map(p=>({day:p.Fecha,amount:p.Importe,kind:'Cobro'})),...d.AplicacionesCliente17.filter(a=>a.sale===s.id).map(a=>({day:a.day,amount:a.amount,kind:'Aplicación'})),...d.NotasVenta17.filter(n=>n.sale===s.id).map(n=>({day:n.day,amount:n.applied,kind:'Nota'}))]})).filter(s=>s.total-s.events.reduce((n,e)=>n+e.amount,0)===d.sale.find(x=>x.id===s.id).Saldo);
 d.Cartera17=[...accounts.values()].map(a=>{const aging=[0,0,0,0];for(const s of d.sale.filter(s=>payer(s)===a.payer))for(const r of s.Cronograma)if(r.remaining&&r.day<today()){const days=(Date.parse(today())-Date.parse(r.day))/86400000;aging[days<=30?0:days<=60?1:days<=90?2:3]+=r.remaining;}return {...a,aging};});
}
export function verifySales(sql,d){
 for(const c of rows(sql,'SELECT * FROM customer_credit17')){const apps=rows(sql,'SELECT * FROM customer_apply17 WHERE credit=?',c.id);check(c.available===c.amount-apps.reduce((n,r)=>n+r.amount,0)-refundTotal32(sql,c.id)&&apps.every(a=>d.sale.some(s=>s.id===a.sale&&payer(s)===c.payer)),'Crédito cliente inconsistente');}
 for(const snap of rows(sql,'SELECT * FROM sale_snapshot17')){
  const s=d.sale.find(x=>x.id===snap.sale),ls=rows(sql,'SELECT * FROM sale_line17 WHERE sale=?',snap.sale),notes=rows(sql,'SELECT * FROM sale_note17 WHERE sale=?',snap.sale);
  check(s&&payer(s)===snap.payer,'Responsable de venta inconsistente');
  if(snap.currency==='PEN'){
   check(ls.length===s.Detalle.length&&ls.reduce((n,l)=>n+l.base+l.tax,0)===s.Total,'Detalle comercial no concilia');
   check(rows(sql,'SELECT amount FROM installment17 WHERE sale=?',s.id).reduce((n,r)=>n+r.amount,0)===snap.initial_due,'Cronograma inconsistente');
   check(s.Saldo<=snap.initial_due&&s.Saldo<=s.Total-notes.reduce((n,r)=>n+r.base+r.tax,0),'Saldo excede valor vigente');
   for(const l of ls){const ns=notes.filter(n=>n.line===l.line),qty=ns.reduce((n,r)=>n+r.quantity,0);check(qty<=l.quantity&&ns.reduce((n,r)=>n+r.base+r.tax,0)===proportion(l.base+l.tax,qty,l.quantity)&&ns.reduce((n,r)=>n+r.cost,0)===proportion(l.cost,qty,l.quantity),'Devolución excesiva o inconsistente');}
   for(const n of notes)check(d.doc.some(doc=>doc.id===n.doc&&doc.Venta===s.id&&doc.Total===-(n.base+n.tax)),'Nota no concilia');
  }
 }
}
