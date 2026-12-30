// Read-only, in-memory comparison of a user-selected export. No API calls or storage.
import {rucChecksum,isDay} from './people-helpers.mjs';
export const fields36={ruc:'RUC del titular',period:'Periodo',day:'Fecha emisión',kind:'Tipo comprobante',series:'Serie',number:'Correlativo',party:'Documento contraparte',currency:'Moneda',base:'Base gravada',tax:'IGV/IPM',total:'Importe total'};
const norm=s=>String(s??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const aliases={ruc:['ruc','ruc titular','ruc contribuyente'],period:['periodo','periodo tributario'],day:['fecha emision','fecha de emision','fecha de emision del cp','fecha de emision del cp o doc'],kind:['tipo cp doc','tipo cp','tipo comprobante','tipo de comprobante'],series:['serie','serie del cdp','serie del cp','serie del cp o doc'],number:['nro cp','nro cp o doc','numero','correlativo','nro cp inicial'],party:['nro doc identidad','nro doc de identidad','numero documento contraparte','ruc proveedor','documento contraparte'],currency:['moneda','codigo moneda'],base:['base','base gravada','bi gravada','bi gravada dg'],tax:['igv','igv ipm','igv ipm dg'],total:['total','importe total','total cp','importe total cp']};
const fail=m=>{throw Error(m);};
export function table36(text){
 if(typeof text!=='string'||text.length>4_000_000)fail('Archivo demasiado grande (máximo 4 MB de texto).');
 const raw=text.replace(/^\uFEFF/,'');const header=raw.split(/\r?\n/,1)[0];
 const sep=['|','\t',';',','].find(c=>header.includes(c));if(!sep)fail('Se requiere archivo TXT/CSV delimitado con encabezados.');
 const rows=[];let row=[],cell='',quote=false;
 for(let i=0;i<raw.length;i++){const c=raw[i];if(c==='"'){if(quote&&raw[i+1]==='"'){cell+='"';i++;}else if(quote||!cell)quote=!quote;else fail('Comillas inválidas');}else if(!quote&&(c===sep||c==='\n')){row.push(cell.trim());cell='';if(c==='\n'){if(row.some(Boolean))rows.push(row);row=[];if(rows.length>10001)fail('Máximo 10 000 documentos por archivo.');}}else if(c!=='\r')cell+=c;}
 if(quote)fail('Comillas sin cerrar');row.push(cell.trim());if(row.some(Boolean))rows.push(row);
 const heads=rows.shift();if(!heads||heads.length<10||heads.length>150)fail('Encabezado inválido.');
 // SUNAT exports may end each row with a pipe: preserve blank trailing column.
 if(rows.some(r=>r.length!==heads.length))fail('Número de columnas inconsistente.');
 const mapping=Object.fromEntries(Object.keys(fields36).map(k=>[k,heads.findIndex(h=>[fields36[k],...aliases[k]].some(a=>norm(a)===norm(h)))]));
 return {heads,rows,mapping};
}
const cents=x=>{if(!/^-?\d{1,11}(\.\d{1,2})?$/.test(x))fail('Importe no válido: usa punto decimal, sin separador de miles.');const [a,b='']=x.replace(/^-/,'').split('.');return (x.startsWith('-')?-1:1)*(Number(a)*100+Number(b.padEnd(2,'0')));};
export const document36=(x)=>{const m=String(x??'').trim().toUpperCase().match(/^([A-Z0-9]{1,4})[- ](\d{1,8})$/);return m&&Number(m[2])>0?m[1]+'-'+Number(m[2]):'';};
const type36=x=>({'1':'01','3':'03','7':'07','8':'08','01':'01','03':'03','07':'07','08':'08','Factura':'01','Boleta':'03','Nota de crédito':'07','Nota de débito':'08'}[x]||'');
const day36=x=>{const m=x.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);return m?m[3]+'-'+m[2]+'-'+m[1]:x;};
export function normalize36(table,mapping,{ruc,period,kind}){
 if(!/^\d{11}$/.test(ruc)||!rucChecksum(ruc)||!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)||!['RCE','RVIE'].includes(kind))fail('Titular, periodo o registro inválido.');
 const idx=Object.values(mapping);if(Object.keys(fields36).some(k=>!Number.isInteger(mapping[k])||mapping[k]<0||mapping[k]>=table.heads.length)||new Set(idx).size!==idx.length)fail('Asigna una columna distinta a cada campo.');
 if(!table.rows.length)fail('El archivo no tiene documentos.');
 return table.rows.map((row,i)=>{try{
  const v=k=>row[mapping[k]],p=v('period').replace(/^(\d{4})(\d{2})$/,'$1-$2'),day=day36(v('day')),type=type36(v('kind')),doc=document36(v('series')+'-'+v('number')),party=v('party'),currency=v('currency').toUpperCase();
  if(v('ruc')!==ruc||p!==period)fail('RUC titular o periodo no corresponde.');
  if(!isDay(day)||!type||!doc||!['PEN','USD'].includes(currency)||!/^\d{8,11}$/.test(party)||(kind==='RCE'&&(!/^\d{11}$/.test(party)||!rucChecksum(party))))fail('Fecha, tipo, documento, identidad o moneda no admitida.');
  const base=cents(v('base')),tax=cents(v('tax')),total=cents(v('total'));
  if(![base,tax,total].every(n=>type==='07'?n<=0:n>=0))fail('Signo incompatible con tipo de comprobante.');
  return {kind,period,day,type,doc,party,currency,base,tax,total,other:total-base-tax,line:i+2};
 }catch(e){fail('Fila '+(i+2)+': '+e.message);}});
}
const key=r=>[r.type,r.doc,r.party].join('|');
export function reconcile36(external,local){
 const count=new Map(),loc=new Map();for(const r of external)count.set(key(r),(count.get(key(r))||0)+1);
 for(const r of local){const k=key(r);if(!loc.has(k))loc.set(k,[]);loc.get(k).push(r);}
 const seen=new Set();const rows=external.map(r=>{const k=key(r),matches=loc.get(k)||[];seen.add(k);const l=matches[0];let state;
 if(count.get(k)>1||matches.length>1)state='Duplicado / ambiguo';
 else if(!l)state='Solo archivo';
 else if(!l.verified)state='Identidad local por revisar';
 else if(r.currency!==l.currency||r.currency!=='PEN')state='Moneda por conciliar';
 else if(r.other!==0)state='Otros conceptos por revisar';
 else if(r.day!==l.day||['base','tax','total'].some(f=>r[f]!==l[f]))state='Diferencia';
 else state='Coincide';
 return {external:r,local:l,state};});
 for(const l of local)if(!seen.has(key(l)))rows.push({local:l,state:loc.get(key(l)).length>1?'Duplicado / ambiguo':'Solo Mena'});
 return rows;
}
export function localRows36(d,kind,period,ruc){
 const snapshots=new Map((d.SnapshotsFiscales19||[]).map(x=>[x.doc,x])),profiles=new Map((d.PerfilesFiscales19||[]).map(x=>[x.id,x]));
 return d.sire.filter(x=>x.Tipo===kind&&x.Fecha.startsWith(period)).map(x=>{
 const snap=snapshots.get(x.id),purchase=d.purchase.find(p=>p.id===x.id),vendor=d.vendor.find(v=>v.id===x.Proveedor),doc=document36(x.SeriePrueba||x.Serie||x.Factura),type=type36(x.Documento||'Factura');
 const party=kind==='RCE'?(x.RucProveedor||vendor?.Documento||''):(snap?.identity_number||x.Contraparte36||'');
 const currency=x.Moneda36||snap?.currency||purchase?.Moneda||'PEN';
 const verified=!!doc&&!!party&&(kind==='RCE'?!!x.RucProveedor&&(!x.Titular36||x.Titular36===ruc):x.Titular36?x.Titular36===ruc:profiles.get(snap?.profile)?.ruc===ruc&&!!snap?.identity_number);
 return {id:x.id,type,doc,party,currency,day:x.Fecha,base:x.Base,tax:x.IGV,total:x.Total,verified};
 });
}

// Explicit fictional sample for hosted demo. No official connection or credentials.
export function demoSireText36(d,kind,period,ruc){
 const header=Object.values(fields36).join('|'),opts={ruc,period,kind};
 const lines=[];
 for(const row of localRows36(d,kind,period,ruc)){
   if(lines.length>=2)break;
   const [series,number]=(row.doc||'').split('-');
   const line=[ruc,period,row.day,row.type,series,number,row.party,row.currency,...[row.base,row.tax,row.total].map(n=>(n/100).toFixed(2))].join('|');
   try{const tab=table36(header+'\n'+line);normalize36(tab,tab.mapping,opts);lines.push(line);}catch{/* unsupported local sample */}
 }
 const party=kind==='RVIE'?'99999999':Array.from({length:10},(_,i)=>'2099999998'+i).find(x=>rucChecksum(x)&&x!==ruc)||'20999999990';
 lines.push([ruc,period,period+'-01','01','Z999','99999999',party,'PEN','100.00','18.00','118.00'].join('|'));
 return [header,...lines].join('\n');
}
