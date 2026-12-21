// CPE local TEST evidence only. No signer, network, XML parser or file extraction.
import {createHash} from 'node:crypto';
import {check} from './core.mjs';
import {isDay,rucChecksum} from './people-helpers.mjs';
import {xmlDraft,seriesLabel} from './tax-more.mjs';
import {zip22} from './report-export22.mjs';
const all=(s,q,...p)=>s.prepare(q).all(...p),get=(s,q,...p)=>s.prepare(q).get(...p);
const hash=b=>createHash('sha256').update(b).digest('hex');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const fixed=n=>(n/100).toFixed(2);
const validRuc=x=>typeof x==='string'&&/^(10|15|16|17|20)\d{9}$/.test(x)&&rucChecksum(x);
const cleanXml=s=>typeof s==='string'&&s.isWellFormed()&&Buffer.byteLength(s)<=500000&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/u.test(s)&&!/<!(?:DOCTYPE|ENTITY)/i.test(s);
const state=e=>e?.state||'Sin preparar';
const rows=(s,id)=>all(s,'SELECT * FROM fiscal_event19 WHERE doc=? ORDER BY id',id);
function snapshot(s,id){
 check(typeof id==='string'&&id.length<=100,'Referencia inválida');
 const x=get(s,'SELECT * FROM fiscal_snapshot19 WHERE doc=?',id);check(x,'Documento sin snapshot fiscal');
 const p=x.profile&&get(s,'SELECT * FROM fiscal_profile19 WHERE id=?',x.profile);
 const e=get(s,'SELECT * FROM fiscal_envelope19 WHERE doc=?',id),series=e&&get(s,'SELECT * FROM fiscal_series19 WHERE id=?',e.series);
 const original=x.reference&&get(s,'SELECT * FROM fiscal_snapshot19 WHERE doc=?',x.reference),old=original&&get(s,'SELECT * FROM fiscal_envelope19 WHERE doc=?',original.doc),oldSeries=old&&get(s,'SELECT * FROM fiscal_series19 WHERE id=?',old.series);
 let lines=[];try{lines=JSON.parse(x.lines);}catch{/* validated below */}
 const kind=x.kind==='Nota de crédito'?(original?.kind==='Factura'?'NC factura':'NC boleta'):x.kind;
 const number=series&&seriesLabel(series,e.number),oldLabel=oldSeries&&seriesLabel(oldSeries,old.number);
 const goodLines=Array.isArray(lines)&&lines.length>0&&lines.length<=500&&lines.every(l=>Number.isSafeInteger(l.quantity)&&l.quantity>0&&Number.isSafeInteger(l.base)&&l.base>=0&&Number.isSafeInteger(l.tax)&&l.tax>=0&&typeof l.description==='string')&&lines.reduce((n,r)=>n+r.base,0)===Math.abs(x.base)&&lines.reduce((n,r)=>n+r.tax,0)===Math.abs(x.tax)&&x.base+x.tax===x.total;
 const history=e?rows(s,id):[],historyOK=!!e&&history.length>0&&history[0].action==='prepare19'&&history.at(-1).next===e.state&&history.every((r,i)=>{
  if(r.previous!==(i?history[i-1].next:''))return false;
  let response;try{response=JSON.parse(r.response);}catch{return false;}
  if(r.action==='prepare19')return i===0&&r.next==='Preparado';
  if(r.action==='contingency19')return ['Preparado','Rechazo simulado'].includes(r.previous)&&r.next==='Contingencia local';
  if(r.action==='simulate19')return ['Preparado','Contingencia local','Rechazo simulado'].includes(r.previous)&&response?.environment==='LOCAL_TEST'&&response.digest===e.digest&&response.message===r.next&&(r.next==='Aceptación simulada'&&response.code==='TEST-000'||r.next==='Rechazo simulado'&&response.code==='TEST-001');
  return r.action==='void19'&&r.previous==='Aceptación simulada'&&r.next==='Baja simulada'&&response?.environment==='LOCAL_TEST'&&response.code==='TEST-BAJA';
 });
 const compatible=!!series&&!!p&&series.kind===kind&&series.ruc===p.ruc&&series.establishment===p.establishment;
 let exact=false;
 if(e&&compatible&&goodLines&&cleanXml(e.xml)&&hash(e.xml)===e.digest&&(!x.reference||oldLabel))exact=e.xml===xmlDraft(x,p,number,oldLabel||'',original?.kind==='Factura'?'01':'03',original?.total);
 const refOK=x.kind!=='Nota de crédito'||!!old&&!!original&&['Factura','Boleta'].includes(original.kind)&&old.state==='Aceptación simulada';
 const identityOK=kind==='Factura'||kind==='NC factura'?x.identity_kind==='RUC'&&validRuc(x.identity_number):x.identity_kind==='DNI'&&/^\d{8}$/.test(x.identity_number)||x.identity_kind==='RUC'&&validRuc(x.identity_number);
 const typeOK=['Factura','Boleta','Nota de crédito'].includes(x.kind)&&x.currency==='PEN';
 const profileOK=!!p&&validRuc(p.ruc)&&/^\d{4}$/.test(p.establishment)&&p.regime!=='Por revisar'&&!(p.regime==='NRUS'&&['Factura','NC factura'].includes(kind));
 const hasSeries=!!p&&!!get(s,'SELECT 1 FROM fiscal_series19 WHERE ruc=? AND establishment=? AND kind=? AND active=1',p.ruc,p.establishment,kind);
 const checks=[
 ['Tipo y moneda PEN',typeOK],['Perfil fiscal congelado y régimen',profileOK],['Identidad fiscal congelada',identityOK],['Importes y detalle en céntimos',!!goodLines],['Referencia aceptada para NC',refOK],['Fecha del comprobante',isDay(x.day)],
 [e?'Serie utilizada compatible':'Serie activa compatible',e?compatible:hasSeries],
 ...(e?[['XML coincide con snapshot y SHA-256',exact],['Historial de estados consistente',historyOK]]:[])
 ].map(([label,ok])=>({label,ok:!!ok}));
 return {x,p,e,series,number,oldLabel,lines,checks,history,integrity:exact&&historyOK,ready:checks.every(c=>c.ok)};
}
const download=(name,mime,bytes)=>{const b=Buffer.from(bytes);check(b.length<=2500000,'Archivo de prueba demasiado grande');return {name,mime,content:b.toString('base64'),sha256:hash(b),bytes:b.length};};
// A non-UBL response intentionally incompatible with official CDRs.
function receipt(c,ev){
 const r=JSON.parse(ev.response);
 check(r.environment==='LOCAL_TEST'&&(['simulate19','void19'].includes(ev.action)),'No hay una respuesta local');
 if(ev.action==='simulate19')check(r.digest===c.e.digest,'Huella de respuesta no coincide');
 return '<?xml version="1.0" encoding="UTF-8"?>\n<MenaSimulationReceipt xmlns="urn:mena:local-test:receipt:1"><Environment>LOCAL_TEST</Environment><Disclaimer>FICTICIO - NO ES CDR SUNAT NI OSE - SIN VALOR TRIBUTARIO</Disclaimer><Document>'+esc(c.number)+'</Document><Event>'+ev.id+'</Event><Status>'+esc(ev.next)+'</Status><Code>'+esc(r.code)+'</Code><Message>'+esc(r.message)+'</Message><TimestampUTC>'+esc(ev.stamp)+'</TimestampUTC><DocumentSHA256>'+c.e.digest+'</DocumentSHA256></MenaSimulationReceipt>';
}
// Simple paginated portrait A4 / 80 mm receipt. Courier makes wrapping predictable.
const latin=v=>String(v??'').replace(/[–—]/g,'-').replace(/[^\x20-\x7e\xa0-\xff]/g,'?');
const pdfEscape=v=>latin(v).replace(/[\\()]/g,'\\$&');
function wrap(s,n){s=latin(s);const out=[];while(s.length>n){let i=s.lastIndexOf(' ',n);if(i<n/3)i=n;out.push(s.slice(0,i));s=s.slice(i).trimStart();}out.push(s);return out;}
function pdf(c,ticket=false,draft=null){
 const W=ticket?227:595,margin=ticket?13:34,size=ticket?8:11,max=Math.floor((W-2*margin)/(size*.6)),body=[];
 const add=(v='')=>body.push(...wrap(v,max));
 if(draft){
  add('NOTA DE DEBITO - BORRADOR INTERNO');add('Sin correlativo fiscal ni asiento');add('Referencia: '+c.number);add('Fecha: '+draft.day);add('Importe referencial PEN: '+fixed(draft.amount));add('Motivo: '+draft.reason);add('Estado: '+draft.state);
 }else{
  add(c.x.kind.toUpperCase()+' - '+c.number);add('Estado actual: '+c.e.state);add('Fecha: '+c.x.day+' | Moneda: PEN');add();add('Emisor: '+c.p.name);add('RUC: '+c.p.ruc+' | Est.: '+c.p.establishment);add(c.p.address);add();add('Destinatario: '+c.x.recipient);add(c.x.identity_kind+': '+c.x.identity_number);
  if(c.oldLabel){add('Referencia: '+c.oldLabel);add('Motivo: '+c.x.reason);}
  add();add('DETALLE');add('-'.repeat(max));
  for(const l of c.lines){add(l.description);add('Cant: '+l.quantity+' | Base: '+fixed(l.base));add('IGV: '+fixed(l.tax)+' | Importe: '+fixed(l.base+l.tax));}
  add('-'.repeat(max));add('Base PEN: '+fixed(c.x.base));add('IGV PEN: '+fixed(c.x.tax));add('TOTAL PEN: '+fixed(c.x.total));if(c.x.kind==='Nota de crédito')add('Importes negativos en libros; detalle en magnitud positiva.');
  add();add('SHA-256 XML didáctico:');add(c.e.digest);
 }
 add();add('NO FIRMADO - NO TRANSMITIR.');add('No es representación tributaria oficial.');
 const H=ticket?Math.max(200,Math.min(600,95+body.length*(size+4))):842,per=Math.floor((H-95)/(size+4)),pages=[];
 for(let from=0;from<body.length;from+=per){
  const commands=[],txt=(x,y,v,font='F1',sz=size,col='0.10 0.17 0.20')=>commands.push(col+' rg BT /'+font+' '+sz+' Tf 1 0 0 1 '+x+' '+y+' Tm ('+pdfEscape(v)+') Tj ET');
  commands.push('0.08 0.34 0.32 rg '+margin+' '+(H-54)+' '+(W-2*margin)+' 38 re f');
  txt(margin+6,H-29,'OPTICA MENA - DEMO','F2',size+1,'1 1 1');txt(margin+6,H-43,'SIN VALOR TRIBUTARIO','F2',size,'1 1 1');
  body.slice(from,from+per).forEach((l,i)=>txt(margin,H-66-i*(size+4),l,(/^(?:TOTAL PEN|DETALLE|FACTURA -|BOLETA -|NOTA DE CRÉDITO -|NOTA DE DEBITO)/.test(l)?'F2':'F1')));
  txt(margin,18,'LOCAL_TEST | Pag. '+(pages.length+1),'F1',size);pages.push(commands.join('\n'));
 }
 const objs=['<< /Type /Catalog /Pages 2 0 R >>','','<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>'],refs=[];
 for(const stream of pages){const n=objs.length+1;refs.push(n+' 0 R');objs.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+(n+1)+' 0 R >>','<< /Length '+Buffer.byteLength(stream,'latin1')+' >>\nstream\n'+stream+'\nendstream');}
 objs[1]='<< /Type /Pages /Kids ['+refs.join(' ')+'] /Count '+refs.length+' >>';
 const chunks=[Buffer.from('%PDF-1.4\n','latin1')],offset=[0];let pos=chunks[0].length;
 objs.forEach((o,i)=>{offset.push(pos);const b=Buffer.from((i+1)+' 0 obj\n'+o+'\nendobj\n','latin1');chunks.push(b);pos+=b.length;});
 chunks.push(Buffer.from('xref\n0 '+offset.length+'\n0000000000 65535 f \n'+offset.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offset.length+' /Root 1 0 R >>\nstartxref\n'+pos+'\n%%EOF\n'));
 return Buffer.concat(chunks);
}
function packet(c){
 const files={'NO-ENVIAR-XML-DEMO.xml':Buffer.from(c.e.xml),'REPRESENTACION-DEMO.pdf':pdf(c)};
 const responses=c.history.filter(ev=>['simulate19','void19'].includes(ev.action));check(responses.length<=100,'Demasiadas respuestas para un paquete');
 for(const ev of responses)files['RESPUESTA-LOCAL-'+ev.id+'.xml']=Buffer.from(receipt(c,ev));
 files['MANIFIESTO-LOCAL.json']=Buffer.from(JSON.stringify({environment:'LOCAL_TEST',disclaimer:'SIN VALOR TRIBUTARIO, no firmado ni recibido de SUNAT/OSE',document:c.number,state:c.e.state,files:Object.entries(files).map(([name,b])=>({name,bytes:b.length,sha256:hash(b)}))},null,2));
 check(Object.values(files).reduce((n,b)=>n+b.length,0)<=2000000,'Paquete demasiado grande');return zip22(files);
}
function daySummary(s,day){
 check(isDay(day),'Fecha de emisión inválida');
 const result=all(s,"SELECT doc,kind,day,currency,total FROM fiscal_snapshot19 WHERE day=? AND kind<>'Ticket' ORDER BY kind,doc",day);
 const envelopes=new Map(all(s,"SELECT doc,state,number,series FROM fiscal_envelope19").map(e=>[e.doc,e]));
 check(result.length<=2000,'Demasiadas filas; revisa un conjunto menor');
 const series=all(s,'SELECT id,prefix FROM fiscal_series19');
 const summary=result.map(r=>{const e=envelopes.get(r.doc);return {doc:r.doc,kind:r.kind,currency:r.currency,total:r.total,state:e?.state||'Sin preparar',label:e?seriesLabel(series.find(v=>v.id===e.series),e.number):null};});
 const groups={};for(const r of summary){const key=r.kind+' / '+r.state;groups[key]??={kind:r.kind,state:r.state,count:0,pen:0};groups[key].count++;groups[key].pen+=r.total;}
 return {day,summary,groups:Object.values(groups),environment:'LOCAL_TEST'};
}
export function cpe43(s,rights,data){
 check(rights.doc?.includes('read')&&rights.doc.includes('simulateTax'),'Sin permiso de laboratorio fiscal');
 if(data.action==='summary')return {summary:daySummary(s,data.day)};
 if(data.action==='summaryCsv'){
  check(rights.doc.includes('export'),'Sin permiso de exportación');
  const r=daySummary(s,data.day),csv=[['LOCAL_TEST SIN VALOR TRIBUTARIO','Fecha emisión','Tipo','Serie local','Estado local','Total en libros PEN'],...r.summary.map(x=>['DEMO',r.day,x.kind,x.label||'',x.state,fixed(x.total)])].map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(';')).join('\r\n');
  return {download:download('RESUMEN-NO-OFICIAL-'+data.day+'.csv','text/csv;charset=utf-8','\uFEFF'+csv)};
 }
 if(data.action==='draftPdf'){
  check(rights.doc.includes('export'),'Sin permiso de exportación');
  const d=get(s,'SELECT * FROM debit_draft19 WHERE id=?',Number(data.id));check(d,'Borrador no encontrado');
  const c=snapshot(s,d.original);check(c.integrity,'Referencia no íntegra');
  return {download:download('ND-BORRADOR-NO-EMITIDO-'+d.id+'.pdf','application/pdf',pdf(c,false,d))};
 }
 const c=snapshot(s,data.id);
 if(data.action==='validate')return {validation:{state:state(c.e),checks:c.checks,ready:c.ready,integrity:c.integrity,doc:c.x.doc,label:c.number||null,digest:c.e?.digest||null,events:c.history.filter(e=>['simulate19','void19'].includes(e.action)).map(e=>({id:e.id,state:e.next,stamp:e.stamp}))}};
 check(rights.doc.includes('export'),'Sin permiso de exportación');
 check(c.e&&c.integrity,'Prepara un XML íntegro antes de descargar');
 const label=c.number;check(/^[FB][A-Z0-9]{3}-\d{8}$/.test(label),'Serie no admitida');
 if(data.action==='xml')return {download:download('NO-ENVIAR-'+label+'.xml','application/xml',c.e.xml)};
 if(data.action==='pdf'||data.action==='ticket')return {download:download('DEMO-'+label+'-'+(data.action==='ticket'?'80mm':'A4')+'.pdf','application/pdf',pdf(c,data.action==='ticket'))};
 if(data.action==='receipt'){const ev=c.history.find(e=>e.id===Number(data.event));check(ev,'Respuesta no encontrada');return {download:download('NO-CDR-'+label+'-'+ev.id+'.xml','application/xml',receipt(c,ev))};}
 if(data.action==='package')return {download:download('PAQUETE-LOCAL-NO-ENVIAR-'+label+'.zip','application/zip',packet(c))};
 check(false,'Operación fiscal local no admitida');
}
