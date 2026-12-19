import {check} from './core.mjs';
import {today} from './catalog.mjs';
import {fiscalKey28} from './purchases28.mjs';
const all=(s,q,...a)=>s.prepare(q).all(...a),get=(s,q,...a)=>s.prepare(q).get(...a);
export function installWork33(s,q){
 for(const ddl of [
 "CREATE TABLE directory_revision33(id INTEGER PRIMARY KEY,directory INTEGER NOT NULL REFERENCES directory18(id),specialties TEXT NOT NULL,rate INTEGER NOT NULL CHECK(rate>=0),sla INTEGER NOT NULL CHECK(sla BETWEEN 0 AND 365),contact TEXT NOT NULL,actor TEXT NOT NULL,reason TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT",
 "CREATE TABLE job_spec33(job TEXT PRIMARY KEY REFERENCES job18(id),rx TEXT REFERENCES rx(id),od TEXT NOT NULL,oi TEXT NOT NULL,treatment TEXT NOT NULL,actor TEXT NOT NULL) STRICT",
 "CREATE TABLE work_plan33(id INTEGER PRIMARY KEY,kind TEXT NOT NULL,ref TEXT NOT NULL,round INTEGER NOT NULL,product TEXT NOT NULL REFERENCES prod(id),warehouse TEXT NOT NULL REFERENCES warehouse(id),quantity INTEGER NOT NULL CHECK(quantity>0),actor TEXT NOT NULL,reason TEXT NOT NULL) STRICT",
 "CREATE TABLE material_class33(material TEXT PRIMARY KEY REFERENCES material18(id),kind TEXT NOT NULL CHECK(kind IN ('Consumo','Merma'))) STRICT",
 "CREATE TABLE quality_policy33(id INTEGER PRIMARY KEY,kind TEXT NOT NULL CHECK(kind IN ('lab','warranty')),independent INTEGER NOT NULL CHECK(independent IN (0,1)),tolerance INTEGER NOT NULL CHECK(tolerance>=0),actor TEXT NOT NULL,reason TEXT NOT NULL) STRICT",
 "CREATE TABLE quality_measure33(id INTEGER PRIMARY KEY,kind TEXT NOT NULL,ref TEXT NOT NULL,round INTEGER NOT NULL,policy INTEGER REFERENCES quality_policy33(id),deviation INTEGER,actor TEXT NOT NULL) STRICT",
 "CREATE TABLE claim_context33(claim TEXT PRIMARY KEY REFERENCES claim18(id),category TEXT NOT NULL,uncovered INTEGER NOT NULL CHECK(uncovered IN (0,1)),actor TEXT NOT NULL) STRICT",
 "CREATE TABLE work_budget33(id INTEGER PRIMARY KEY,job TEXT NOT NULL REFERENCES job18(id),limit_amount INTEGER NOT NULL CHECK(limit_amount>=0),actor TEXT NOT NULL,reason TEXT NOT NULL) STRICT"
 ])s.exec(q(ddl));
}
export const workPolicy33=(s,k)=>get(s,'SELECT * FROM quality_policy33 WHERE kind=? ORDER BY id DESC LIMIT 1',k)||{independent:0,tolerance:0};
export function costWork33(s,k,id){return get(s,'SELECT COALESCE(SUM(cost),0) n FROM material18 WHERE kind=? AND ref=?',k,id).n+get(s,'SELECT COALESCE(SUM(amount),0) n FROM bill18 WHERE kind=? AND ref=?',k,id).n;}
export function budgetCheck33(s,k,id,n){if(k!=='lab')return;const p=get(s,'SELECT * FROM work_budget33 WHERE job=? ORDER BY id DESC LIMIT 1',id);if(p)check(costWork33(s,k,id)+n<=p.limit_amount,'Costo excede presupuesto autorizado del trabajo');}
export function fiscalCross33(global,scope,site,d,cmd){
 const {k,op='save',data={}}=cmd,local=scope(global,site);
 let vendor,doc;
 if(op==='bill18'||op==='asset35'&&data.Fiscal==='Sí'){vendor=data.Proveedor;doc=data.Documento;}
 else if(k==='purchase'&&['save','receive15'].includes(op)){
  if(cmd.id)return;
  const order=data.Orden?get(local,'SELECT offer FROM purchase_order15 WHERE id=?',Number(data.Orden)):null;
  vendor=order?get(local,'SELECT vendor FROM offer15 WHERE id=?',order.offer)?.vendor:data.Proveedor;doc=data.Factura;
 }else return;
 const key=fiscalKey28(doc),v=d.vendor.find(x=>x.id===vendor);if(!key||!v)return;
 const ruc=fiscalKey28(v.Documento),company=get(global,'SELECT company FROM sites WHERE id=?',site)?.company;
 for(const {id} of all(global,'SELECT id FROM sites WHERE company=?',company)){
  const s=scope(global,id),vendors=new Map(all(s,'SELECT id,Documento FROM vendor').map(x=>[x.id,fiscalKey28(x.Documento)]));
  const same=x=>id===site&&x===vendor||/^\d{11}$/.test(ruc)&&vendors.get(x)===ruc;
  for(const invoice of all(s,'SELECT supplier_ruc,document FROM asset_invoice36'))check(fiscalKey28(invoice.supplier_ruc)!==ruc||fiscalKey28(invoice.document)!==key,'Factura ya registrada en Activos');
  if(op==='bill18'||op==='asset35'){
   for(const p of all(s,'SELECT id,Proveedor,Factura FROM purchase')){
    const receipt=get(s,'SELECT supplier_doc FROM receipt15 WHERE purchase=?',p.id);
    check(!(same(p.Proveedor)||/^\d{11}$/.test(ruc)&&fiscalKey28(receipt?.supplier_doc)===ruc)||fiscalKey28(p.Factura)!==key,'Documento ya registrado en Compras');
   }
   for(const b of all(s,'SELECT vendor,document FROM bill18'))check(!same(b.vendor)||fiscalKey28(b.document)!==key,'Documento de laboratorio duplicado');
  }else for(const b of all(s,'SELECT vendor,document FROM bill18'))check(!same(b.vendor)||fiscalKey28(b.document)!==key,'Documento ya registrado en Laboratorio');
 }
}
export function verifyWork33(s,d){
 for(const spec of all(s,'SELECT * FROM job_spec33'))if(spec.rx){const j=get(s,'SELECT work_order FROM job18 WHERE id=?',spec.job),o=d.order.find(x=>x.id===j.work_order);check(o&&d.rx.some(r=>r.id===spec.rx&&r.Paciente===o.Paciente),'Receta de trabajo inconsistente');}
 for(const p of all(s,'SELECT * FROM work_plan33'))check(p.kind==='lab'?d.lab.some(x=>x.id===p.ref):p.kind==='warranty'&&d.warranty.some(x=>x.id===p.ref),'Plan sin trabajo');
 for(const q of all(s,'SELECT * FROM quality_measure33')){const r=get(s,'SELECT * FROM quality18 WHERE kind=? AND ref=? AND round=?',q.kind,q.ref,q.round);check(r&&r.actor===q.actor,'Medición sin inspección');}
 for(const c of all(s,'SELECT * FROM claim_context33'))check(d.warranty.some(w=>w.id===c.claim),'Reclamo sin expediente');
 for(const p of all(s,'SELECT * FROM bill_pay18')){const j=d.journal.find(j=>j.Concepto===p.id&&j.Debe==='421'&&j.Haber==='104'),link=j&&get(s,'SELECT * FROM bank_link16 WHERE jid=?',j.id);if(link)check(link.amount===-p.amount,'Pago de laboratorio asignado inconsistente');}
}
export function workAlerts33(s,d){
 return all(s,'SELECT * FROM job18').filter(j=>!['Recibido'].includes(d.lab.find(x=>x.id===j.id)?.Estado)&&!['Cancelada','Entregada'].includes(d.order.find(x=>x.id===j.work_order)?.Estado)).map(j=>{
 const diff=Math.round((Date.parse(j.due)-Date.parse(today()))/86400000);
 return {id:j.id,due:j.due,days:diff,level:diff<0?'Vencido':diff<=2?'Próximo':'En plazo'};
 }).sort((a,b)=>a.days-b.days);
}
