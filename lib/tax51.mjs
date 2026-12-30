// F4-11. Read-only local fiscal work queues. No SUNAT requests or storage.
import {document36,localRows36} from './sire36.mjs';
import {isDay,rucChecksum} from './people-helpers.mjs';
const sum=(a,k)=>a.reduce((n,r)=>n+r[k],0);
const normalize=x=>String(x??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').trim().replace(/\s+/g,' ').toLowerCase();
export const obligationKey51=(o,p)=>JSON.stringify([p?.ruc??'perfil:'+o.profile,p?.establishment??'',o.period,normalize(o.kind)]);
export function duplicateObligation51(s,p,period,kind){
 const key=obligationKey51({period,kind},p);
 const profiles=new Set(s.prepare('SELECT id FROM fiscal_profile19 WHERE ruc=? AND establishment=?').all(p.ruc,p.establishment).map(x=>x.id));
 return s.prepare('SELECT * FROM obligation19 WHERE period=?').all(period).some(o=>profiles.has(o.profile)&&obligationKey51(o,p)===key);
}
export function calendar51(obligations=[],profiles=[],links=[],norms=[],now){
 const p=new Map(profiles.map(x=>[x.id,x])),l=new Map(links.map(x=>[x.obligation,x.norm])),n=new Map(norms.map(x=>[x.id,x])),counts=new Map();
 for(const o of obligations){const k=obligationKey51(o,p.get(o.profile));counts.set(k,(counts.get(k)||0)+1);}
 return obligations.map(o=>{
  const profile=p.get(o.profile),norm=n.get(l.get(o.id)),days=isDay(o.due)&&isDay(now)?Math.round((Date.parse(o.due)-Date.parse(now))/86400000):null;
  const status=o.state==='Revisada'?'Revisada':days===null?'Fecha por revisar':days<0?'Vencida':days===0?'Vence hoy':days<=7?'Próximos 7 días':'Programada';
  return {...o,status,days,version:profile?String(profile.id):'No visible',regime:profile?.regime||'No visible',duplicate:counts.get(obligationKey51(o,profile))>1,sourceKind:l.has(o.id)?'Referencia normativa':'Registro manual',normState:norm?.status||null};
 }).sort((a,b)=>Number(a.state==='Revisada')-Number(b.state==='Revisada')||String(a.due).localeCompare(String(b.due))||a.id-b.id);
}
export function localFiscal51(d,month,coverage){
 const rows=(d.sire||[]).filter(x=>x.Fecha?.startsWith(month)),profile=d.PerfilSire36?.ruc||d.PerfilesFiscales19?.[0]?.ruc;
 const loc=profile?['RVIE','RCE'].flatMap(k=>localRows36(d,k,month,profile).map(x=>({...x,kind:k}))):[];
 const localIndex=new Map(loc.map(x=>[x.kind+':'+x.id,x])),counts=new Map(),envelopes=new Map((d.SobresFiscales19||[]).map(x=>[x.doc,x])),snaps=new Map((d.SnapshotsFiscales19||[]).map(x=>[x.doc,x]));
 const identityKey=x=>{const a=localIndex.get(x.Tipo+':'+x.id);return a?.doc&&a.party?JSON.stringify([x.Tipo,a.type,a.doc,a.party]):null;};
 for(const r of rows){const key=identityKey(r);if(key)counts.set(key,(counts.get(key)||0)+1);}
 const checked=rows.map(r=>{
  const x=localIndex.get(r.Tipo+':'+r.id),key=identityKey(r),issues=[],envelope=envelopes.get(r.id),snap=snaps.get(r.id);
  if(!document36(r.SeriePrueba||r.Serie||r.Factura))issues.push('Serie o correlativo por revisar');
  if(!x?.verified||(r.Tipo==='RCE'&&(!/^\d{11}$/.test(x?.party||'')||!rucChecksum(x.party))))issues.push('Identidad documental por revisar');
  if(key&&counts.get(key)>1)issues.push('Posible duplicado');
  if(!['Base','IGV','Total'].every(k=>Number.isSafeInteger(r[k]))||r.Base+r.IGV!==r.Total)issues.push('Componentes del importe por revisar');
  if(x?.currency==='USD')issues.push('Moneda extranjera · revisar valor y tipo de cambio');
  if(r.Tipo==='RVIE'&&snap&&!envelope)issues.push('Comprobante sin preparar simulación');
  if(envelope&&['Rechazo simulado','Baja simulada','Contingencia local'].includes(envelope.state))issues.push(envelope.state);
  return {id:r.id,kind:r.Tipo,day:r.Fecha,doc:r.SeriePrueba||r.Serie||r.Factura||r.id,type:r.Documento||'Compra',amount:r.Total,issues,simulated:envelope?.state||(snap?'Sin preparar':null)};
 });
 const registers=['RVIE','RCE'].map(kind=>{const part=rows.filter(r=>r.Tipo===kind);return {kind,count:part.length,base:sum(part,'Base'),tax:sum(part,'IGV'),total:sum(part,'Total'),notes:part.filter(r=>r.Documento==='Nota de crédito').length};});
 // Never call a partially authorized comparison complete even when the aggregate is zero.
 const complete=!!(coverage.doc&&coverage.purchase&&coverage.journal&&coverage.assets);
 const s=(d.ConciliacionFiscal19||[]).find(r=>r.period===month);
 return {rows:checked,registers,profile:!!profile,complete,reconciliation:complete&&s?s:null,hasActivity:rows.length>0||!!s,issueCount:checked.filter(r=>r.issues.length).length};
}
