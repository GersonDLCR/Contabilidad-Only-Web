import {useState} from 'react';
import {today,money} from '../lib/catalog.mjs';
import {reportRequirements} from '../lib/report-types22.mjs';
const titles={commerce53:'Inteligencia comercial por sede',overview:'Panel gerencial',sales:'Ventas y vendedores',buying:'Compras y proveedores',inventory:'Inventario y reposición',workforce:'Personal y productividad',cashflow:'Movimientos monetarios',centers:'Presupuestos y centros',service:'Atención óptica y laboratorio',financial:'Resultados comparativos',receivable:'Morosidad de clientes',payable:'Cuentas por pagar',products:'Margen por producto',clinical:'Actividad clínica',laboratory:'Laboratorios'};
const kinds={report:['overview','financial','commerce53','sales','buying','inventory','products','workforce','cashflow','centers','receivable','payable','service','clinical','laboratory'],analysis:['overview','commerce53','sales','buying','inventory','products','workforce','cashflow','centers'],sale:['sales'],purchase:['buying'],stock:['inventory'],commission:['workforce'],staff:['workforce'],bank:['cashflow'],budget:['centers'],due:['receivable','payable'],margin:['products'],clinical:['clinical','service'],agenda:['service'],lab:['laboratory','service']};
const value=(v,type)=>v==null?'—':type==='money'?money(v):typeof v==='number'?v.toLocaleString('es-PE',{maximumFractionDigits:2}):String(v);
const palette=['#168278','#B56D25','#596BC4','#C25079','#596B79'];
function Graph({s}){
 const graph=s.chart;const [hidden,setHidden]=useState([]);
 if(!graph)return null;
 const line=graph.mode==='line',allRows=graph.excludeLast?s.rows.slice(0,-1):s.rows,rows=line?allRows:allRows.slice(0,12);
 if(!rows.length)return null;
 const active=graph.values.filter(i=>!hidden.includes(i)),color=i=>palette[graph.values.indexOf(i)%palette.length];
 const numbers=rows.flatMap(r=>active.map(i=>r[i]).filter(Number.isFinite)),high=Math.max(0,...numbers),low=Math.min(0,...numbers),span=Math.max(1,high-low),zero=-low/span*100;
 const type=s.columns[active[0]]?.type,compact=n=>type==='money'?'S/ '+(n/100).toLocaleString('es-PE',{notation:'compact',maximumFractionDigits:1}):n.toLocaleString('es-PE',{notation:'compact',maximumFractionDigits:1});
 const W=760,H=260,left=90,right=22,top=12,bottom=44,innerW=W-left-right,innerH=H-top-bottom;
 const X=i=>left+(rows.length===1?innerW/2:i/(rows.length-1)*innerW),Y=v=>top+(high-v)/span*innerH;
 return <div className="mena-report-graph" aria-label={'Gráfico de '+s.title}>
  <div className="mena-report-legend noPrint" aria-label="Series visibles">{graph.values.map(i=><button type="button" key={i} aria-pressed={!hidden.includes(i)} onClick={()=>setHidden(h=>h.includes(i)?h.filter(x=>x!==i):active.length>1?[...h,i]:h)}><i style={{background:color(i)}}/>{s.columns[i].label}</button>)}</div>
  {line&&rows.length>1?<div className="mena-trend-scroll"><svg className="mena-trend" viewBox={'0 0 '+W+' '+H} role="img" aria-label={s.title+'; datos completos en la tabla'}>
   {[0,1,2,3,4].map(i=>{const v=high-span*i/4,y=Y(v);return <g key={i}><line x1={left} x2={W-right} y1={y} y2={y} stroke="currentColor" opacity=".13"/><text x={left-8} y={y+4} textAnchor="end" fill="currentColor" fontSize="10">{compact(v)}</text></g>;})}
   <line x1={left} x2={W-right} y1={Y(0)} y2={Y(0)} stroke="currentColor" opacity=".45"/>
   {rows.map((r,i)=>(i===0||i===rows.length-1||i%Math.ceil(rows.length/7)===0)&&<text key={i} x={X(i)} y={H-15} textAnchor="middle" fontSize="10" fill="currentColor">{String(r[graph.label]).slice(0,10)}</text>)}
   {active.map(n=><g key={n}>{rows.map((r,i)=>i>0&&Number.isFinite(r[n])&&Number.isFinite(rows[i-1][n])&&<line key={'segment-'+i} x1={X(i-1)} y1={Y(rows[i-1][n])} x2={X(i)} y2={Y(r[n])} stroke={color(n)} strokeWidth="2.5" strokeLinecap="round"/>)}{rows.map((r,i)=>Number.isFinite(r[n])&&<circle key={i} cx={X(i)} cy={Y(r[n])} r={rows.length>15?2.5:4} fill={color(n)}><title>{r[graph.label]} · {s.columns[n].label}: {value(r[n],s.columns[n].type)}</title></circle>)}</g>)}
  </svg></div>:rows.map((r,i)=><div className="mena-report-bar-group" key={i}><strong>{r[graph.label]}</strong><div>{active.map(n=><div className="mena-report-bar-row" key={n}><div className="mena-report-axis" style={{'--zero':zero+'%'}}>{Number.isFinite(r[n])&&<div className="mena-report-bar" style={{left:(r[n]<0?zero-Math.abs(r[n])/span*100:zero)+'%',width:Math.abs(r[n]||0)/span*100+'%',background:color(n)}}/>}</div><span>{value(r[n],s.columns[n].type)}</span></div>)}</div></div>)}
  {!line&&allRows.length>12&&<small>Primeros 12 registros del ranking; detalle en la tabla.</small>}
 </div>;
}
function Section({s,index}){
 const [page,setPage]=useState(0),[search,setSearch]=useState(''),[sort,setSort]=useState(null),[open,setOpen]=useState(true);
 const count=25,term=search.trim().toLocaleLowerCase('es-PE'),total=s.chart?.excludeLast?s.rows.at(-1):null;
 let rows=(total?s.rows.slice(0,-1):s.rows).filter(r=>!term||r.some(v=>String(v??'').toLocaleLowerCase('es-PE').includes(term)));
 if(sort)rows=[...rows].sort((a,b)=>{const x=a[sort.i],y=b[sort.i];if(x==null)return y==null?0:1;if(y==null)return -1;return (typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),'es-PE'))*sort.dir;});
 const max=Math.max(1,Math.ceil(rows.length/count));
 const renderRow=(r,i)=><tr key={i}>{r.map((v,j)=><td key={j} className={s.columns[j].type==='text'?'':'numeric'}>{value(v,s.columns[j].type)}</td>)}</tr>;
 return <article className="mena-report-section" id={'informe-seccion-'+index} style={{scrollMarginTop:100}}><div className="mena-section-head"><h4>{s.title}</h4><button type="button" className="noPrint" aria-expanded={open} onClick={()=>setOpen(o=>!o)}>{open?'Ocultar':'Mostrar'}</button></div>{open&&<><Graph s={s}/><div className="mena-table-tools noPrint"><label>Buscar en el detalle<input type="search" placeholder="Filtrar filas…" value={search} onChange={e=>{setSearch(e.target.value);setPage(0);}}/></label><small>{rows.length} registros{total?' · total general separado':''}</small></div><div className="overflow"><table><thead><tr>{s.columns.map((c,i)=><th key={c.label} scope="col" aria-sort={sort?.i===i?(sort.dir===1?'ascending':'descending'):'none'}><button className="mena-sort" type="button" onClick={()=>{setSort(v=>({i,dir:v?.i===i?-v.dir:1}));setPage(0);}}>{c.label}{sort?.i===i?(sort.dir===1?' ↑':' ↓'):' ↕'}</button></th>)}</tr></thead><tbody>{rows.slice(page*count,(page+1)*count).map(renderRow)}</tbody>{total&&<tfoot>{renderRow(total,'total')}</tfoot>}</table></div>
 {!rows.length&&<p>Sin registros para el filtro.</p>}
 {max>1&&<div className="tools noPrint"><button type="button" disabled={page===0} onClick={()=>setPage(p=>p-1)}>Anterior</button><span>Página {page+1} de {max}</span><button type="button" disabled={page>=max-1} onClick={()=>setPage(p=>p+1)}>Siguiente</button></div>}</>}</article>;
}
function Kpis({items=[]}){
 return items.length>0&&<div className="mena-kpi-grid">{items.map(k=>{const diff=k.value!=null&&k.previous!=null?k.value-k.previous:null;const relative=diff==null||!k.previous?null:diff/Math.abs(k.previous)*100;return <article key={k.label} className="mena-kpi"><small>{k.label}</small><strong>{value(k.value,k.type)}</strong>{diff!=null&&<span>Anterior: {value(k.previous,k.type)} · {diff>0?'↑':diff<0?'↓':'='} {relative===null?value(diff,k.type):Math.abs(relative).toLocaleString('es-PE',{maximumFractionDigits:1})+'%'}</span>}</article>;})}</div>;
}
export const availableReports=(k,right)=>(kinds[k]||[]).filter(x=>reportRequirements[x].every(m=>right(m,'read')));
export function ReportsPanel({k,me,right}){
 const available=availableReports(k,right);
 if(!available.length)return null;
 return <ReportQuery key={me.sid+'-'+me.site+'-'+k} {...{available,me,right}}/>;
}
function ReportQuery({available,me,right}){
 const [kind,setKind]=useState(available[0]),[from,setFrom]=useState(today().slice(0,7)+'-01'),[to,setTo]=useState(today()),[scope,setScope]=useState('local'),[report,setReport]=useState(null),[pending,setPending]=useState(false),[error,setError]=useState('');
 const aging=['receivable','payable'].includes(kind);
 const quick=n=>{const end=today();let start=end.slice(0,7)+'-01';if(n==='year')start=end.slice(0,4)+'-01-01';else if(n==='last'){const d=new Date(Date.UTC(+end.slice(0,4),+end.slice(5,7)-1,0));setTo(d.toISOString().slice(0,10));setFrom(d.toISOString().slice(0,7)+'-01');setReport(null);setError('');return;}else if(Number(n))start=new Date(Date.parse(end)-(Number(n)-1)*86400000).toISOString().slice(0,10);setFrom(start);setTo(end);setReport(null);setError('');};
 const clear=fn=>e=>{fn(e.target.value);setReport(null);setError('');};
 const request=async format=>{
  if(pending)return;setPending(true);setError('');
  try{
   const res=await fetch('/api',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({op:'report22',sid:me.sid,site:me.site,data:{kind,from,to,scope:['financial','overview','commerce53'].includes(kind)?scope:'local',format}})});
   const result=await res.json();if(!res.ok||result.error)throw Error(result.error||'No se pudo generar el reporte.');
   if(format==='preview'){if(!result.report)throw Error('Sesión no disponible. Recarga la página.');setReport(result.report);}
   else{if(!result.download)throw Error('No se recibió el archivo.');const bytes=Uint8Array.from(atob(result.download.content),c=>c.charCodeAt(0));const url=URL.createObjectURL(new Blob([bytes],{type:result.download.mime}));const a=document.createElement('a');a.href=url;a.download=result.download.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);}
  }catch(e){setError(e.message);}finally{setPending(false);}
 };
 return <section className="inventory-panel mena-report-panel"><h3>Análisis y reportes</h3>{!aging&&<div className="mena-quick noPrint" aria-label="Periodos rápidos">{[['month','Este mes'],['last','Mes anterior'],['30','30 días'],['90','90 días'],['year','Este año']].map(([n,l])=><button type="button" disabled={pending} key={n} onClick={()=>quick(n)}>{l}</button>)}</div>}<form className="inventory-form noPrint" onSubmit={e=>{e.preventDefault();request('preview');}}>
  {available.length>1&&<label>Reporte<select value={kind} disabled={pending} onChange={clear(setKind)}>{available.map(v=><option key={v} value={v}>{titles[v]}</option>)}</select></label>}
  {!aging&&<><label>Desde<input type="date" value={from} onChange={clear(setFrom)} disabled={pending} required/></label><label>Hasta<input type="date" value={to} onChange={clear(setTo)} disabled={pending} required/></label></>}
  {['financial','overview','commerce53'].includes(kind)&&right('report','consolidate20')&&<label>Alcance<select value={scope} disabled={pending} onChange={clear(setScope)}><option value="local">Sede activa</option><option value="company">Sedes autorizadas de la empresa</option></select></label>}
  <button className="primary" disabled={pending}>Generar {titles[kind].toLowerCase()}</button></form>
  {aging&&<p>Antigüedad al día de hoy, independiente del filtro general de fechas.</p>}
  {error&&<p role="alert" className="notice">{error}</p>}{pending&&<p role="status">Generando reporte…</p>}
  {report&&<><div className="row"><div><h4>{report.title}</h4><p>{report.company} · {report.scope} · {report.from} a {report.to}</p></div>{report.canExport&&<div className="tools noPrint"><button disabled={pending} onClick={()=>request('xlsx')}>Exportar XLSX</button><button disabled={pending} onClick={()=>request('pdf')}>Exportar PDF</button></div>}</div>
  <Kpis items={report.kpis}/><nav className="mena-quick noPrint" aria-label="Secciones del reporte">{report.sections.map((s,i)=><button type="button" key={s.title} onClick={()=>document.getElementById('informe-seccion-'+i)?.scrollIntoView({block:'start'})}>{s.title}</button>)}</nav><details className="mena-notes"><summary>Alcance, fuentes y criterios de cálculo</summary>{report.notes.map((n,i)=><p key={i}>{n}</p>)}</details>
  {!report.canExport&&<p>Consulta autorizada; sin permiso para exportar todas las fuentes del reporte.</p>}
  {report.sections.map((s,index)=><Section index={index} key={report.kind+'-'+report.from+'-'+report.to+'-'+report.scope+'-'+s.title} s={s}/>)}
  {report.canExport&&<small>La exportación vuelve a consultar los registros en el servidor con los mismos filtros.</small>}</>}
 </section>;
}
