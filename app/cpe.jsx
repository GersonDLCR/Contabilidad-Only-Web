import {useState} from 'react';
import {money,today} from '../lib/catalog.mjs';
const request=async(me,data)=>{
 const res=await fetch('/api',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({op:'cpe43',sid:me.sid,site:me.site,data})});
 const out=await res.json();if(!res.ok||out.error)throw Error(out.error||'No se pudo completar la acción de prueba.');return out;
};
function download(file){
 const bytes=Uint8Array.from(atob(file.content),c=>c.charCodeAt(0)),url=URL.createObjectURL(new Blob([bytes],{type:file.mime})),a=document.createElement('a');
 a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
}
export function CpeArtifacts({me,id,env,events,canExport}){
 const [validation,setValidation]=useState(null),[result,setResult]=useState(null),[feedback,setFeedback]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const run=async(action,event)=>{
  if(busy)return;setBusy(true);setError('');setFeedback('');
  try{const out=await request(me,{id,action,event});if(out.validation)setValidation(out.validation);else if(out.download){download(out.download);const {name,sha256,bytes}=out.download;setResult({name,sha256,bytes});}}
  catch(e){setError(e.message);}finally{setBusy(false);}
 };
 const verify=async e=>{
  const file=e.target.files?.[0];e.target.value='';if(!file||!result)return;
  setFeedback('');if(file.size>2500000||file.size!==result.bytes){setFeedback('El tamaño no coincide con el archivo generado o supera el límite.');return;}
  try{const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('');setFeedback(digest===result.sha256?'Coincide exactamente con el archivo de prueba generado.':'Archivo diferente o alterado; no coincide con la huella.');}
  catch{setFeedback('No se pudo calcular la huella en este navegador.');}
 };
 return <div className="noPrint">
  <h4>Laboratorio de documentos electrónicos</h4>
  <p>Valida el expediente local, no la normativa SUNAT. Sin firma ni transmisión oficial.</p>
  <div className="tools"><button type="button" disabled={busy} onClick={()=>run('validate')}>Verificar expediente</button>
   {env&&canExport&&[['xml','XML de prueba'],['pdf','PDF A4'],['ticket','PDF 80 mm'],['package','Paquete ZIP de evidencias']].map(([a,l])=><button key={a} type="button" disabled={busy} onClick={()=>run(a)}>{l}</button>)}
  </div>
  {env&&canExport&&events.filter(a=>['simulate19','void19'].includes(a.action)).map(a=><div key={a.id} className="tools"><small>{a.stamp} · {a.next}</small><button type="button" disabled={busy} onClick={()=>run('receipt',a.id)}>Descargar respuesta local (no CDR oficial)</button></div>)}
  {error&&<p role="alert" className="notice">{error}</p>}
  {validation&&<section aria-live="polite"><p><strong>{validation.ready?'Controles locales conformes':'Revisar los controles indicados'}</strong> · {validation.state}</p><ul>{validation.checks.map(x=><li key={x.label}>{x.ok?'Conforme':'Revisar'} · {x.label}</li>)}</ul></section>}
  {result&&<section aria-live="polite"><h4>Verificación de descarga</h4><p>{result.name} · {result.bytes.toLocaleString('es-PE')} bytes</p><p>SHA-256: <code style={{overflowWrap:'anywhere'}}>{result.sha256}</code></p><label>Comparar archivo con la última descarga<input type="file" accept=".xml,.pdf,.zip" onChange={verify}/></label><p>Se compara la huella en tu navegador sin abrir el XML, descomprimir el ZIP ni subir el archivo.</p>{feedback&&<p role="status">{feedback}</p>}</section>}
 </div>;
}
export function CpeDraftDownload({me,id}){
 const [error,setError]=useState(''),[busy,setBusy]=useState(false);
 const run=async()=>{setBusy(true);setError('');try{download((await request(me,{action:'draftPdf',id})).download);}catch(e){setError(e.message);}finally{setBusy(false);}};
 return <><button type="button" disabled={busy} onClick={run}>PDF borrador</button>{error&&<small role="alert">{error}</small>}</>;
}
export function CpeQueue({d,view}){
 const [month,setMonth]=useState(''),[kind,setKind]=useState('all'),[status,setStatus]=useState('all'),[page,setPage]=useState(0),[search,setSearch]=useState('');
 const env=new Map((d.SobresFiscales19||[]).map(x=>[x.doc,x])),docs=new Map(d.doc.map(x=>[x.id,x]));
 const rows=(d.SnapshotsFiscales19||[]).map(x=>({...x,record:docs.get(x.doc),env:env.get(x.doc),status:env.get(x.doc)?.state||(x.kind==='Ticket'?'Ticket interno':x.profile?'Sin preparar':'Sin perfil al emitir')})).sort((a,b)=>b.day.localeCompare(a.day));
 const selected=rows.filter(x=>(!month||x.day.startsWith(month))&&(kind==='all'||x.kind===kind)&&(status==='all'||x.status===status)&&(!search||[x.doc,x.record?.Serie,x.env?.label].some(s=>String(s||'').toLowerCase().includes(search.toLowerCase()))));
 const pages=Math.max(1,Math.ceil(selected.length/25)),current=Math.min(page,pages-1),change=fn=>e=>{fn(e.target.value);setPage(0);};
 return <><p>Perfil y destinatario congelados en cada venta; los tickets y documentos históricos conservan su registro local.</p>
 <div className="mena-notify-kpis"><div><strong>{rows.filter(x=>x.env?.state==='Aceptación simulada').length}</strong><small>Aceptados de prueba</small></div><div><strong>{rows.filter(x=>x.env?.state==='Rechazo simulado').length}</strong><small>Rechazados</small></div><div><strong>{rows.filter(x=>!x.env&&x.kind!=='Ticket').length}</strong><small>Sin preparar</small></div></div>
 <div className="inventory-form noPrint"><label>Mes de emisión<input type="month" value={month} onChange={change(setMonth)}/></label><label>Tipo<select value={kind} onChange={change(setKind)}>{['all','Factura','Boleta','Nota de crédito','Ticket'].map(k=><option key={k} value={k}>{k==='all'?'Todos':k}</option>)}</select></label><label>Estado<select value={status} onChange={change(setStatus)}>{['all','Sin preparar','Sin perfil al emitir','Preparado','Aceptación simulada','Rechazo simulado','Contingencia local','Baja simulada','Ticket interno'].map(k=><option key={k} value={k}>{k==='all'?'Todos':k}</option>)}</select></label><label>Documento o serie<input value={search} onChange={change(setSearch)}/></label><button type="button" onClick={()=>{setMonth('');setKind('all');setStatus('all');setSearch('');setPage(0);}}>Limpiar filtros</button></div>
 <p>{selected.length} documentos · página {current+1}/{pages}</p><div className="overflow" role="region" aria-label="Comprobantes de prueba" tabIndex={0}><table><thead><tr>{['Documento','Fecha','Tipo','Importe original','Estado','Serie local'].map(x=><th scope="col" key={x}>{x}</th>)}</tr></thead><tbody>{selected.slice(current*25,(current+1)*25).map(x=><tr key={x.doc}><td>{x.record?<button type="button" onClick={()=>view('doc',x.record)}>{x.record.Serie||x.doc}</button>:x.doc}</td><td>{x.day}</td><td>{x.kind}</td><td>{(x.original_total/100).toLocaleString('es-PE',{style:'currency',currency:x.currency})}</td><td>{x.status}</td><td>{x.env?.label||'—'}</td></tr>)}</tbody></table></div><div className="tools noPrint"><button type="button" disabled={current===0} onClick={()=>setPage(current-1)}>Anterior</button><button type="button" disabled={current+1>=pages} onClick={()=>setPage(current+1)}>Siguiente</button></div></>;
}
export function CpeDaily({me,canExport,view,d}){
 const [day,setDay]=useState(today()),[result,setResult]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const run=async action=>{setBusy(true);setError('');try{const r=await request(me,{action,day});if(r.summary)setResult(r.summary);if(r.download)download(r.download);}catch(e){setError(e.message);}finally{setBusy(false);}};
 return <section><h3>Resumen diario de control interno</h3><p>Fecha de emisión, estados actuales de facturas, boletas y NC; no constituye resumen diario oficial, comunicación de baja ni declaración. Importes PEN en libros, no deuda fiscal.</p><div className="inventory-form"><label>Fecha de emisión<input type="date" value={day} onChange={e=>{setDay(e.target.value);setResult(null);}}/></label><button type="button" disabled={busy||!day} onClick={()=>run('summary')}>Consultar</button>{canExport&&<button type="button" disabled={busy||!day} onClick={()=>run('summaryCsv')}>Descargar CSV local</button>}</div>{error&&<p role="alert">{error}</p>}
 {result&&<><p>{result.summary.length} documentos.</p><div className="overflow" role="region" aria-label="Resumen agrupado" tabIndex={0}><table><thead><tr>{['Tipo','Estado','Cantidad','PEN en libros'].map(x=><th scope="col" key={x}>{x}</th>)}</tr></thead><tbody>{result.groups.map(x=><tr key={x.kind+x.state}><td>{x.kind}</td><td>{x.state}</td><td>{x.count}</td><td>{money(x.pen)}</td></tr>)}</tbody></table></div><div className="overflow"><table><thead><tr>{['Documento','Tipo','Serie','Estado'].map(x=><th scope="col" key={x}>{x}</th>)}</tr></thead><tbody>{result.summary.map(x=><tr key={x.doc}><td>{d.doc.some(r=>r.id===x.doc)?<button type="button" onClick={()=>view('doc',d.doc.find(r=>r.id===x.doc))}>{x.doc}</button>:x.doc}</td><td>{x.kind}</td><td>{x.label||'—'}</td><td>{x.state}</td></tr>)}</tbody></table></div></>}
 </section>;
}
