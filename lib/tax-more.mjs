// F2-14: fiscal TEST laboratory. No signer, credentials, or network transport.
import {createHash} from 'node:crypto';
import {check} from './core.mjs';
import {today} from './catalog.mjs';
import {rucChecksum,isDay} from './people-helpers.mjs';
import {taxBreakdown} from './tax.mjs';
import {decimal} from './money.mjs';
import {duplicateObligation51} from './tax51.mjs';
const all=(s,q,...v)=>s.prepare(q).all(...v),get=(s,q,...v)=>s.prepare(q).get(...v),put=(s,q,...v)=>s.prepare(q).run(...v);
const ddl=[
 "CREATE TABLE fiscal_profile19(id INTEGER PRIMARY KEY,ruc TEXT NOT NULL,name TEXT NOT NULL,address TEXT NOT NULL,establishment TEXT NOT NULL,regime TEXT NOT NULL,source TEXT NOT NULL,reviewed TEXT NOT NULL,actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT",
 "CREATE TABLE fiscal_series19(id INTEGER PRIMARY KEY,ruc TEXT NOT NULL,establishment TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('Factura','Boleta','NC factura','NC boleta')),prefix TEXT NOT NULL,actor TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),UNIQUE(ruc,prefix)) STRICT",
 "CREATE TABLE fiscal_snapshot19(doc TEXT PRIMARY KEY REFERENCES doc(id),sale TEXT NOT NULL REFERENCES sale(id),profile INTEGER REFERENCES fiscal_profile19(id),kind TEXT NOT NULL,day TEXT NOT NULL,recipient TEXT NOT NULL,identity_kind TEXT NOT NULL,identity_number TEXT NOT NULL,currency TEXT NOT NULL CHECK(currency IN ('PEN','USD')),original_total INTEGER NOT NULL,rate INTEGER,base INTEGER NOT NULL,tax INTEGER NOT NULL,total INTEGER NOT NULL,lines TEXT NOT NULL,reference TEXT REFERENCES doc(id),reason TEXT NOT NULL,actor TEXT NOT NULL,CHECK(base+tax=total)) STRICT",
 "CREATE TABLE fiscal_envelope19(doc TEXT PRIMARY KEY REFERENCES fiscal_snapshot19(doc),series INTEGER NOT NULL REFERENCES fiscal_series19(id),number INTEGER NOT NULL CHECK(number BETWEEN 1 AND 99999999),xml TEXT NOT NULL,digest TEXT NOT NULL,state TEXT NOT NULL CHECK(state IN ('Preparado','Contingencia local','Aceptación simulada','Rechazo simulado','Baja simulada')),actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE(series,number)) STRICT",
 "CREATE TABLE fiscal_event19(id INTEGER PRIMARY KEY,doc TEXT NOT NULL REFERENCES fiscal_envelope19(doc),action TEXT NOT NULL,previous TEXT NOT NULL,next TEXT NOT NULL,detail TEXT NOT NULL,response TEXT NOT NULL,actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT",
 "CREATE TABLE debit_draft19(id INTEGER PRIMARY KEY,original TEXT NOT NULL REFERENCES fiscal_snapshot19(doc),amount INTEGER NOT NULL CHECK(amount>0),reason TEXT NOT NULL,actor TEXT NOT NULL,day TEXT NOT NULL,state TEXT NOT NULL DEFAULT 'Borrador sin asiento' CHECK(state IN ('Borrador sin asiento','Descartado'))) STRICT",
 "CREATE TABLE obligation19(id INTEGER PRIMARY KEY,profile INTEGER NOT NULL REFERENCES fiscal_profile19(id),period TEXT NOT NULL,kind TEXT NOT NULL,due TEXT NOT NULL,source TEXT NOT NULL,actor TEXT NOT NULL,state TEXT NOT NULL DEFAULT 'Pendiente' CHECK(state IN ('Pendiente','Revisada')),evidence TEXT NOT NULL DEFAULT '',reviewer TEXT NOT NULL DEFAULT '') STRICT",
];
export function installTaxMore(sql,q){for(const s of ddl)sql.exec(q(s));}
const profile=s=>get(s,'SELECT * FROM fiscal_profile19 ORDER BY id DESC LIMIT 1');
const validRuc=x=>typeof x==='string'&&/^(10|15|16|17|20)\d{9}$/.test(x)&&rucChecksum(x);
const text=(x,min=3,max=250)=>{const v=String(x??'').trim();check(v.length>=min&&v.length<=max&&!/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(v),'Texto inválido o incompleto');return v;};
const day=x=>{check(isDay(x),'Fecha inválida');return x;};
const period=x=>{check(typeof x==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(x),'Periodo inválido');return x;};
const bump=(s,d)=>put(s,'UPDATE control SET version=? WHERE id=1',++d.version);
const digest=x=>createHash('sha256').update(x,'utf8').digest('hex');
const fixed=x=>(x/100).toFixed(2);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const validIdentity=(x,kind)=>kind==='Factura'?x.identity_kind==='RUC'&&validRuc(x.identity_number):x.identity_kind==='RUC'?validRuc(x.identity_number):x.identity_kind==='DNI'&&/^\d{8}$/.test(x.identity_number);
// Snapshots are taken only for documents newly created in the operational transaction.
export function recordFiscalDocs(s,d,before,u){
 for(const doc of d.doc.filter(x=>!before.doc.some(y=>y.id===x.id))){
  const sale=d.sale.find(x=>x.id===doc.Venta);check(sale,'Documento sin venta');
  const note=doc.Documento==='Nota de crédito',original=note?d.doc.find(x=>x.Venta===doc.Venta&&x.Documento!=='Nota de crédito'):null;
  const prior=original&&get(s,'SELECT * FROM fiscal_snapshot19 WHERE doc=?',original.id);
  const person=d.pac.find(x=>x.id===(sale.Responsable||sale.Paciente));
  const identity=person&&get(s,'SELECT kind FROM profiles5 WHERE person=?',person.id);
  const current=profile(s),fx=get(s,'SELECT * FROM foreign4 WHERE operation=?',sale.id);
  const rate=fx?get(s,'SELECT rate FROM rates4 WHERE id=?',fx.rate)?.rate:null;
  const cn=note?get(s,'SELECT * FROM sale_note17 WHERE doc=?',doc.id):null;
  const {Base,IGV}=cn?{Base:-cn.base,IGV:-cn.tax}:taxBreakdown(doc.Total);
  const raw=all(s,'SELECT line,product,quantity,base,tax FROM sale_line17 WHERE sale=? ORDER BY line',sale.id);
  let lines=raw.map(l=>({line:l.line,product:l.product,description:sale.Detalle[l.line]?.Nombre||l.product,quantity:l.quantity,base:l.base,tax:l.tax}));
  if(note&&cn)lines=lines.filter(l=>l.line===cn.line).map(l=>({...l,quantity:cn.quantity,base:cn.base,tax:cn.tax}));
  // Full legacy refund has no partial allocation; use original snapshot lines when available.
  else if(note&&!cn)lines=prior?JSON.parse(prior.lines):[];
  if(fx)lines=[]; // USD original line/tax allocation is not yet supported.
  const p=note?prior?.profile??null:current?.id??null;
  put(s,'INSERT INTO fiscal_snapshot19 VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
   doc.id,sale.id,p,doc.Documento,doc.Fecha,prior?.recipient??person?.Nombre??'',prior?.identity_kind??identity?.kind??'',prior?.identity_number??person?.Documento??'',fx?'USD':'PEN',fx?fx.amount*Math.sign(doc.Total):doc.Total,rate??null,Base,IGV,doc.Total,JSON.stringify(lines),original?.id??null,note?cn?.reason||'Devolución completa local':'',u.Usuario);
 }
}
const getEnvelope=(s,id)=>get(s,'SELECT * FROM fiscal_envelope19 WHERE doc=?',id);
function event(s,id,action,previous,next,detail,response,u){put(s,'INSERT INTO fiscal_event19(doc,action,previous,next,detail,response,actor) VALUES(?,?,?,?,?,?,?)',id,action,previous,next,detail,JSON.stringify(response),u.Usuario);}
export function seriesLabel(series,n){return series.prefix+'-'+String(n).padStart(8,'0');}
export function xmlDraft(x,p,label,old,oldType,oldTotal){
 const note=x.kind==='Nota de crédito',root=note?'CreditNote':'Invoice',lineTag=note?'CreditNoteLine':'InvoiceLine',qtyTag=note?'CreditedQuantity':'InvoicedQuantity';
 const tag=(k,v)=>'<cbc:'+k+'>'+esc(v)+'</cbc:'+k+'>';
 const moneyTag=(k,n)=>'<cbc:'+k+' currencyID="PEN">'+fixed(n)+'</cbc:'+k+'>';
 const party=(tagName,name,id,scheme)=>'<cac:'+tagName+'><cac:Party><cac:PartyIdentification><cbc:ID schemeID="'+scheme+'">'+esc(id)+'</cbc:ID></cac:PartyIdentification><cac:PartyLegalEntity>'+tag('RegistrationName',name)+'</cac:PartyLegalEntity></cac:Party></cac:'+tagName+'>';
 const tax=(base,n)=>'<cac:TaxTotal>'+moneyTag('TaxAmount',n)+'<cac:TaxSubtotal>'+moneyTag('TaxableAmount',base)+moneyTag('TaxAmount',n)+'<cac:TaxCategory><cbc:Percent>18</cbc:Percent><cbc:TaxExemptionReasonCode>10</cbc:TaxExemptionReasonCode><cac:TaxScheme><cbc:ID>1000</cbc:ID><cbc:Name>IGV</cbc:Name><cbc:TaxTypeCode>VAT</cbc:TaxTypeCode></cac:TaxScheme></cac:TaxCategory></cac:TaxSubtotal></cac:TaxTotal>';
 return '<?xml version="1.0" encoding="UTF-8"?>\n<!-- BORRADOR DIDÁCTICO SIN FIRMA, SIN VALOR TRIBUTARIO, NO TRANSMITIR -->\n<'+root+' xmlns="urn:oasis:names:specification:ubl:schema:xsd:'+root+'-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2">'+
 tag('UBLVersionID','2.1')+tag('CustomizationID','2.0')+tag('ID',label)+tag('IssueDate',x.day)+(note?'':tag('InvoiceTypeCode',x.kind==='Factura'?'01':'03'))+tag('Note','SIMULACIÓN SIN VALOR TRIBUTARIO')+tag('DocumentCurrencyCode','PEN')+
 (note?'<cac:DiscrepancyResponse>'+tag('ReferenceID',old)+tag('ResponseCode',Math.abs(x.total)===oldTotal?'06':'07')+tag('Description',x.reason)+'</cac:DiscrepancyResponse><cac:BillingReference><cac:InvoiceDocumentReference>'+tag('ID',old)+tag('DocumentTypeCode',oldType)+'</cac:InvoiceDocumentReference></cac:BillingReference>':'')+
 party('AccountingSupplierParty',p.name,p.ruc,'6')+party('AccountingCustomerParty',x.recipient,x.identity_number,x.identity_kind==='RUC'?'6':'1')+
 tax(Math.abs(x.base),Math.abs(x.tax))+'<cac:LegalMonetaryTotal>'+moneyTag('LineExtensionAmount',Math.abs(x.base))+moneyTag('TaxInclusiveAmount',Math.abs(x.total))+moneyTag('PayableAmount',Math.abs(x.total))+'</cac:LegalMonetaryTotal>'+
 JSON.parse(x.lines).map((l,i)=>'<cac:'+lineTag+'>'+tag('ID',i+1)+'<cbc:'+qtyTag+'>'+l.quantity+'</cbc:'+qtyTag+'>'+moneyTag('LineExtensionAmount',l.base)+tax(l.base,l.tax)+'<cac:Item>'+tag('Description',l.description)+'</cac:Item><cac:Price><cbc:PriceAmount currencyID="PEN">'+(l.base/l.quantity/100).toFixed(6)+'</cbc:PriceAmount></cac:Price></cac:'+lineTag+'>').join('')+'</'+root+'>';
}
export const taxOps=['profile19','series19','disableSeries19','prepare19','simulate19','contingency19','void19','debit19','discardDebit19','obligation19','reviewObligation19'];
export function taxGuard(s,cmd){if(cmd.k==='doc'&&cmd.op==='toggle')check(!get(s,'SELECT 1 FROM fiscal_snapshot19 WHERE doc=?',cmd.id),'Documento nuevo: utiliza el circuito fiscal simulado');}
export function taxAction(s,d,cmd,u,rights,uniqueSeries){
 const {k,op,id,data:a={}}=cmd,permit=(m,p)=>check(rights[m].includes(p),'Sin permiso para esta gestión fiscal');
 const done=ref=>{bump(s,d);return String(ref);};
 if(['obligation19','reviewObligation19'].includes(op)){
  check(k==='sire','Módulo inválido');permit(k,'manageTax');
  if(op==='reviewObligation19'){const row=get(s,"SELECT * FROM obligation19 WHERE id=? AND state='Pendiente'",Number(id));check(row,'Obligación pendiente requerida');put(s,"UPDATE obligation19 SET state='Revisada',evidence=?,reviewer=? WHERE id=?",text(a.Evidencia,5),u.Usuario,row.id);return done(row.id);}
  const p=profile(s);check(p,'Configura perfil fiscal primero');
  const per=period(a.Periodo),kind=text(a.Obligacion),due=day(a.Vence);check(due.slice(0,7)>=per,'El vencimiento no puede preceder al periodo');check(!duplicateObligation51(s,p,per,kind),'Obligación ya registrada para el contribuyente, establecimiento y periodo');
  const r=put(s,'INSERT INTO obligation19(profile,period,kind,due,source,actor) VALUES(?,?,?,?,?,?)',p.id,per,kind,due,text(a.Fuente,5),u.Usuario);return done(r.lastInsertRowid);
 }
 check(k==='doc','Módulo inválido');
 if(op==='profile19'){
  permit(k,'manageTax');const ruc=text(a.RUC,11,11),est=text(a.Establecimiento,4,4),reviewed=day(a.Revisado);
  check(validRuc(ruc)&&/^\d{4}$/.test(est)&&reviewed<=today(),'RUC (dígito de control), establecimiento o fecha de revisión inválidos');
  check(['NRUS','RER','RMT','General','Por revisar'].includes(a.Regimen),'Régimen inválido');
  const r=put(s,'INSERT INTO fiscal_profile19(ruc,name,address,establishment,regime,source,reviewed,actor) VALUES(?,?,?,?,?,?,?,?)',ruc,text(a.RazonSocial),text(a.Direccion),est,a.Regimen,text(a.Fuente,5),reviewed,u.Usuario);return done(r.lastInsertRowid);
 }
 if(op==='series19'){
  permit(k,'manageTax');const p=profile(s),kind=a.Tipo,prefix=text(a.Serie,4,4).toUpperCase();
  check(p&&['Factura','Boleta','NC factura','NC boleta'].includes(kind),'Perfil y tipo requeridos');
  check((kind==='Factura'||kind==='NC factura'?/^F[A-Z0-9]{3}$/:/^B[A-Z0-9]{3}$/).test(prefix),'Serie de prueba inválida');
  uniqueSeries(p.ruc,prefix);
  const r=put(s,'INSERT INTO fiscal_series19(ruc,establishment,kind,prefix,actor) VALUES(?,?,?,?,?)',p.ruc,p.establishment,kind,prefix,u.Usuario);return done(r.lastInsertRowid);
 }
 if(op==='disableSeries19'){
  permit(k,'manageTax');check(get(s,'SELECT 1 FROM fiscal_series19 WHERE id=? AND active=1',Number(id)),'Serie activa requerida');put(s,'UPDATE fiscal_series19 SET active=0 WHERE id=?',Number(id));return done(id);
 }
 permit(k,'simulateTax'); // explicit fiscal permission allows minimal fiscal identity, never clinical data.
 if(op==='discardDebit19'){check(get(s,"SELECT 1 FROM debit_draft19 WHERE id=? AND state='Borrador sin asiento'",Number(id)),'Borrador no disponible');put(s,"UPDATE debit_draft19 SET state='Descartado' WHERE id=?",Number(id));return done(id);}
 const x=get(s,'SELECT * FROM fiscal_snapshot19 WHERE doc=?',id);check(x,'Documento histórico o sin snapshot fiscal; no se inventan datos');
 if(op==='debit19'){
  check(['Factura','Boleta'].includes(x.kind)&&x.currency==='PEN'&&getEnvelope(s,id)?.state==='Aceptación simulada','Referencia de prueba aceptada PEN requerida');
  const amount=decimal(a.Importe);check(amount>0&&amount<=100000000,'Importe inválido');
  const r=put(s,'INSERT INTO debit_draft19(original,amount,reason,actor,day) VALUES(?,?,?,?,?)',id,amount,text(a.Motivo,5),u.Usuario,today());return done(r.lastInsertRowid);
 }
 if(op==='prepare19'){
  check(!getEnvelope(s,id),'Documento ya preparado');
  const p=x.profile&&get(s,'SELECT * FROM fiscal_profile19 WHERE id=?',x.profile);check(p,'Sin perfil fiscal al emitir la venta');
  check(p.regime!=='Por revisar','Revisa el régimen antes de preparar');
  check(x.kind!=='Ticket'&&x.currency==='PEN','Solo factura, boleta o nota de crédito PEN; ticket/USD no se preparan');
  const original=x.reference&&get(s,'SELECT * FROM fiscal_snapshot19 WHERE doc=?',x.reference),o=original&&getEnvelope(s,original.doc);
  const kind=x.kind==='Nota de crédito'?(original?.kind==='Factura'?'NC factura':'NC boleta'):x.kind;
  if(x.kind==='Nota de crédito')check(original&&['Factura','Boleta'].includes(original.kind)&&o?.state==='Aceptación simulada','La referencia original debe estar aceptada en simulación');
  check(validIdentity(x,kind==='Factura'||kind==='NC factura'?'Factura':'Boleta'),'Identidad fiscal de destinatario no válida; no se modifica el snapshot');
  check(!(p.regime==='NRUS'&&(kind==='Factura'||kind==='NC factura')),'Perfil NRUS incompatible con factura en este ensayo');
  const lines=JSON.parse(x.lines);check(lines.length&&lines.reduce((n,l)=>n+l.base,0)===Math.abs(x.base)&&lines.reduce((n,l)=>n+l.tax,0)===Math.abs(x.tax),'Detalle tributario disponible no concilia; revisar antes de preparar');
  const series=get(s,'SELECT * FROM fiscal_series19 WHERE id=? AND active=1',Number(a.Serie));
  check(series&&series.ruc===p.ruc&&series.establishment===p.establishment&&series.kind===kind,'Serie compatible activa requerida');
  const number=get(s,'SELECT COALESCE(MAX(number),0)+1 n FROM fiscal_envelope19 WHERE series=?',series.id).n;check(number<=99999999,'Serie agotada');
  const oldSeries=o&&get(s,'SELECT * FROM fiscal_series19 WHERE id=?',o.series);
  const xml=xmlDraft(x,p,seriesLabel(series,number),o?seriesLabel(oldSeries,o.number):'',original?.kind==='Factura'?'01':'03',original?.total);
  check(xml.isWellFormed()&&Buffer.byteLength(xml)<=500000&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/u.test(xml)&&!/<!(?:DOCTYPE|ENTITY)/i.test(xml),'XML de prueba no válido o demasiado grande');
  put(s,"INSERT INTO fiscal_envelope19(doc,series,number,xml,digest,state,actor) VALUES(?,?,?,?,?,'Preparado',?)",id,series.id,number,xml,digest(xml),u.Usuario);
  event(s,id,op,'','Preparado','Borrador UBL didáctico sin firma',{},u);return done(id);
 }
 const env=getEnvelope(s,id);check(env&&digest(env.xml)===env.digest,'Documento preparado e íntegro requerido');
 const previous=env.state;let next,detail,response={};
 if(op==='contingency19'){check(['Preparado','Rechazo simulado'].includes(previous),'Estado no disponible para contingencia');next='Contingencia local';detail=text(a.Motivo,5);}
 else if(op==='simulate19'){
  check(['Preparado','Contingencia local','Rechazo simulado'].includes(previous),'Envío simulado no disponible');
  check(['Aceptar','Rechazar'].includes(a.Resultado),'Selecciona escenario de prueba');
  if(x.reference)check(getEnvelope(s,x.reference)?.state==='Aceptación simulada','Comprobante original no aceptado en simulación');
  next=a.Resultado==='Aceptar'?'Aceptación simulada':'Rechazo simulado';detail='Respuesta generada localmente, sin acceso a SUNAT/OSE';
  response={environment:'LOCAL_TEST',code:a.Resultado==='Aceptar'?'TEST-000':'TEST-001',message:next,digest:env.digest,day:today()};
 }else if(op==='void19'){
  permit(k,'manageTax');check(previous==='Aceptación simulada','Solo aceptación simulada permite ensayar baja');
  check(!all(s,'SELECT doc FROM fiscal_snapshot19 WHERE reference=?',id).some(n=>getEnvelope(s,n.doc)?.state==='Aceptación simulada'),'Existe nota aceptada vinculada; no se permite baja de referencia');
  next='Baja simulada';detail=text(a.Motivo,5);response={environment:'LOCAL_TEST',code:'TEST-BAJA',message:'No anula la venta ni el asiento'};
 }else check(false,'Acción fiscal desconocida');
 put(s,'UPDATE fiscal_envelope19 SET state=? WHERE doc=?',next,id);event(s,id,op,previous,next,detail,response,u);return done(id);
}
export function fiscalView(s,d,rights){
 if(rights.doc.includes('read')){
  d.PerfilesFiscales19=all(s,'SELECT * FROM fiscal_profile19 ORDER BY id DESC');
  d.SeriesFiscales19=all(s,'SELECT * FROM fiscal_series19 ORDER BY id DESC');
  const identity=rights.doc.includes('simulateTax');
  d.SnapshotsFiscales19=all(s,'SELECT * FROM fiscal_snapshot19').map(x=>{if(identity)return {...x,lines:JSON.parse(x.lines)};const rest={...x};for(const key of ['recipient','identity_kind','identity_number','lines'])delete rest[key];return rest;});
  d.SobresFiscales19=all(s,'SELECT * FROM fiscal_envelope19').map(x=>{const series=d.SeriesFiscales19.find(r=>r.id===x.series),label=seriesLabel(series,x.number);if(identity&&rights.doc.includes('export'))return {...x,label};const rest={...x,label};delete rest.xml;return rest;});
  d.EventosFiscales19=all(s,'SELECT * FROM fiscal_event19 ORDER BY id DESC').map(e=>({...e,response:JSON.parse(e.response)}));
  d.BorradoresDebito19=all(s,'SELECT * FROM debit_draft19 ORDER BY id DESC');
  for(const r of d.doc){const e=d.SobresFiscales19.find(x=>x.doc===r.id),x=d.SnapshotsFiscales19.find(s=>s.doc===r.id);r.Fiscal19=!!x;r.EstadoFiscal=e?.state||(x?'Sin preparar':'Histórico');r.SeriePrueba=e?.label||'';}
 }
 if(rights.sire.includes('read'))d.Obligaciones19=all(s,'SELECT * FROM obligation19 ORDER BY due,id');
}
export function verifyFiscal(s,d){
 for(const x of all(s,'SELECT * FROM fiscal_snapshot19')){
  const doc=d.doc.find(r=>r.id===x.doc);check(doc&&doc.Total===x.total&&doc.Venta===x.sale&&x.base+x.tax===x.total,'Snapshot fiscal inconsistente');
  const note=get(s,'SELECT * FROM sale_note17 WHERE doc=?',x.doc);if(note)check(x.base===-note.base&&x.tax===-note.tax,'Nota fiscal no concilia');
 }
 for(const x of all(s,'SELECT * FROM fiscal_envelope19')){
  const events=all(s,'SELECT * FROM fiscal_event19 WHERE doc=? ORDER BY id',x.doc);check(digest(x.xml)===x.digest&&events.length&&events.at(-1).next===x.state&&events.every((e,i)=>e.previous===(i?events[i-1].next:'')),'Historial o XML fiscal inconsistente');
 }
}
