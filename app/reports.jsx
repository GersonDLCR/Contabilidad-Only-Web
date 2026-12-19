import {useState} from 'react';
import {today,money} from '../lib/catalog.mjs';
import {reportRequirements} from '../lib/report-types22.mjs';
const titles={financial:'Resultados comparativos',receivable:'Morosidad de clientes',payable:'Cuentas por pagar',products:'Margen por producto',clinical:'Actividad clínica',laboratory:'Laboratorios'};
const kinds={report:['financial'],due:['receivable','payable'],margin:['products'],clinical:['clinical'],lab:['laboratory']};
const value=(v,type)=>v==null?'—':type==='money'?money(v):typeof v==='number'?v.toLocaleString('es-PE',{maximumFractionDigits:2}):String(v);
function Graph({s}){
 const graph=s.chart;if(!graph)return null;
 const rows=(graph.excludeLast?s.rows.slice(0,-1):s.rows).slice(0,12);
 if(!rows.length)return null;
 const max=Math.max(1,...rows.flatMap(r=>graph.values.map(i=>Math.abs(r[i]||0))));
 return <div className="mena-report-graph" aria-label={'Gráfico de '+s.title}>
   <div className="mena-report-legend">{graph.values.map((i,j)=><span key={i}><i style={{background:j?'#bd7c35':'#178078'}}/>{s.columns[i].label}</span>)}</div>
   {rows.map((r,i)=><div className="mena-report-bar-group" key={i}><strong>{r[graph.label]}</strong><div>{graph.values.map((n,j)=><div className="mena-report-bar-row" key={n}><div className="mena-report-axis"><div className={'mena-report-bar '+(r[n]<0?'negative':'positive')} style={{width:Math.abs(r[n]||0)/max*50+'%',background:j?'#bd7c35':'#178078'}}/></div><span>{value(r[n],s.columns[n].type)}</span></div>)}</div></div>)}
   {s.rows.length-(graph.excludeLast?1:0)>12&&<small>Gráfico de los primeros 12 registros; consulta la tabla para el resto.</small>}
 </div>;
}
function Section({s}){
 const [page,setPage]=useState(0);
 const count=25, max=Math.max(1,Math.ceil(s.rows.length/count));
 return <article className="mena-report-section"><h4>{s.title}</h4><Graph s={s}/><div className="overflow"><table><thead><tr>{s.columns.map(c=><th key={c.label} scope="col">{c.label}</th>)}</tr></thead><tbody>{s.rows.slice(page*count,(page+1)*count).map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j} className={s.columns[j].type==='text'?'':'numeric'}>{value(v,s.columns[j].type)}</td>)}</tr>)}</tbody></table></div>
 {!s.rows.length&&<p>Sin registros en el periodo.</p>}
 {max>1&&<div className="tools noPrint"><button type="button" disabled={page===0} onClick={()=>setPage(p=>p-1)}>Anterior</button><span>Página {page+1} de {max} · {s.rows.length} registros</span><button type="button" disabled={page===max-1} onClick={()=>setPage(p=>p+1)}>Siguiente</button></div>}</article>;
}
export function ReportsPanel({k,me,right}){
 const available=(kinds[k]||[]).filter(x=>reportRequirements[x].every(m=>right(m,'read')));
 if(!available.length)return null;
 return <ReportQuery key={me.sid+'-'+me.site+'-'+k} {...{available,me,right}}/>;
}
function ReportQuery({available,me,right}){
 const [kind,setKind]=useState(available[0]),[from,setFrom]=useState(today().slice(0,7)+'-01'),[to,setTo]=useState(today()),[scope,setScope]=useState('local'),[report,setReport]=useState(null),[pending,setPending]=useState(false),[error,setError]=useState('');
 const aging=['receivable','payable'].includes(kind);
 const clear=fn=>e=>{fn(e.target.value);setReport(null);setError('');};
 const request=async format=>{
  if(pending)return;setPending(true);setError('');
  try{
   const res=await fetch('/api',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({op:'report22',sid:me.sid,site:me.site,data:{kind,from,to,scope:kind==='financial'?scope:'local',format}})});
   const result=await res.json();if(!res.ok||result.error)throw Error(result.error||'No se pudo generar el reporte.');
   if(format==='preview'){if(!result.report)throw Error('Sesión no disponible. Recarga la página.');setReport(result.report);}
   else{if(!result.download)throw Error('No se recibió el archivo.');const bytes=Uint8Array.from(atob(result.download.content),c=>c.charCodeAt(0));const url=URL.createObjectURL(new Blob([bytes],{type:result.download.mime}));const a=document.createElement('a');a.href=url;a.download=result.download.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);}
  }catch(e){setError(e.message);}finally{setPending(false);}
 };
 return <section className="inventory-panel mena-report-panel"><h3>Reportes bajo demanda</h3><form className="inventory-form noPrint" onSubmit={e=>{e.preventDefault();request('preview');}}>
  {available.length>1&&<label>Reporte<select value={kind} disabled={pending} onChange={clear(setKind)}>{available.map(v=><option key={v} value={v}>{titles[v]}</option>)}</select></label>}
  {!aging&&<><label>Desde<input type="date" value={from} onChange={clear(setFrom)} disabled={pending} required/></label><label>Hasta<input type="date" value={to} onChange={clear(setTo)} disabled={pending} required/></label></>}
  {kind==='financial'&&right('report','consolidate20')&&<label>Alcance<select value={scope} disabled={pending} onChange={clear(setScope)}><option value="local">Sede activa</option><option value="company">Sedes autorizadas de la empresa</option></select></label>}
  <button className="primary" disabled={pending}>Generar {titles[kind].toLowerCase()}</button></form>
  {aging&&<p>Antigüedad al día de hoy, independiente del filtro general de fechas.</p>}
  {error&&<p role="alert" className="notice">{error}</p>}{pending&&<p role="status">Generando reporte…</p>}
  {report&&<><div className="row"><div><h4>{report.title}</h4><p>{report.company} · {report.scope} · {report.from} a {report.to}</p></div>{report.canExport&&<div className="tools noPrint"><button disabled={pending} onClick={()=>request('xlsx')}>Exportar XLSX</button><button disabled={pending} onClick={()=>request('pdf')}>Exportar PDF</button></div>}</div>
  {report.notes.map((n,i)=><p key={i}>{n}</p>)}
  {!report.canExport&&<p>Consulta autorizada; sin permiso para exportar todas las fuentes del reporte.</p>}
  {report.sections.map(s=><Section key={report.from+'-'+report.to+'-'+report.scope+'-'+s.title} s={s}/>)}
  {report.canExport&&<small>La exportación vuelve a consultar los registros en el servidor con los mismos filtros.</small>}</>}
 </section>;
}
