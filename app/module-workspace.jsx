import {useRef} from "react";
import {Search,X,ArrowDown,ArrowUpRight,CalendarDays,ClipboardList, SlidersHorizontal, ChartColumn} from "lucide-react";
import {findWorkspaceResults,periodRange,normalizeTerm} from "../lib/workspace-f402.mjs";

export function jumpTo(id){
 const target=document.getElementById(id);
 if(target){target.scrollIntoView({block:"start"});target.focus({preventScroll:true});}
}
export function WorkspaceFinder({query,setQuery,allowed,modules,db,match,label,go,view}){
 const input=useRef(null),root=useRef(null);
 const result=findWorkspaceResults(query,allowed,modules,db,match,label);
 const open=!!query.trim();
 const buttons=()=>Array.from(root.current?.querySelectorAll(".finder-result")||[]);
 function keyboard(e){
  const options=buttons(),at=options.indexOf(document.activeElement);
  if(e.key==="Escape"){e.stopPropagation();setQuery("");input.current?.focus();}
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){
   if(!options.length)return;e.preventDefault();
   const next=e.key==="ArrowDown"?at+1:at-1;
   (next<0||next>=options.length?input.current:options[next])?.focus();
  }
  if(e.key==="Enter"&&e.target===input.current&&options.length){e.preventDefault();options[0].click();}
 }
 return <div className="finder" ref={root} onKeyDown={keyboard} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setQuery("");}}>
  <Search aria-hidden="true"/><input ref={input} aria-label="Buscar en todos los módulos" aria-controls={open?"global-results":undefined} autoComplete="off" placeholder="Buscar módulos o registros" value={query} onChange={e=>setQuery(e.target.value)}/>
  {!open&&<kbd className="finder-key">Ctrl K</kbd>}
  {open&&<section className="finder-results" id="global-results" aria-label="Resultados de búsqueda">
   <div className="finder-result-head"><strong>Resultados</strong><button type="button" onClick={()=>{setQuery("");input.current?.focus();}} aria-label="Cerrar búsqueda"><X/></button></div>
   {normalizeTerm(query).length<2?<p>Escribe al menos dos caracteres.</p>:<>
    <p className="sr-only" role="status">{result.modules.length} módulos y {result.records.length} registros encontrados</p>
    {!!result.modules.length&&<div className="finder-group"><h3>Módulos</h3>{result.modules.map(k=><button type="button" className="finder-result" key={k} onClick={()=>go(k)}>{modules[k].t}<ArrowUpRight aria-hidden="true"/></button>)}</div>}
    {!!result.records.length&&<div className="finder-group"><h3>Registros</h3>{result.records.map(({k,row,name})=><button className="finder-result finder-record" type="button" key={k+":"+row.id} onClick={()=>{setQuery("");view(k,row);}}><span><strong>{name}</strong><small>{modules[k].t}</small></span><ArrowUpRight aria-hidden="true"/></button>)}</div>}
    {!result.modules.length&&!result.records.length&&<p>No encontramos coincidencias en tus módulos autorizados.</p>}
    {!!result.records.length&&<p className="finder-hint">Hasta 3 registros por módulo. Abre el módulo para consultar la lista completa.</p>}
   </>}
   <footer className="finder-hint"><ArrowDown size={13}/> Navegar · Enter para abrir · Esc para cerrar</footer>
  </section>}
 </div>;
}
const sections=[["operaciones-modulo","Operaciones",SlidersHorizontal],["analisis-modulo","Análisis y control",ChartColumn],["registros-modulo","Registros",ClipboardList]];
export function ModuleNavigation({operations,analysis}){
 if(!operations&&!analysis)return null;
 return <nav className="module-navigation noPrint" aria-label="Secciones de este módulo">{sections.filter(([id])=>id==="registros-modulo"||(id==="operaciones-modulo"?operations:analysis)).map(([id,title,Icon])=><button key={id} type="button" onClick={()=>jumpTo(id)}><Icon size={17}/>{title}<ArrowDown size={13}/></button>)}</nav>;
}
export function ModuleSection({id,title,children}){
 return <div className="module-section" id={id} tabIndex={-1}><div className="module-section-title"><h2>{title}</h2><button className="noPrint" type="button" onClick={()=>jumpTo("registros-modulo")}>Ver registros <ArrowDown size={13}/></button></div>{children}</div>;
}
export function ModulePeriod({from,to,start,end,today}){
 return <div className="module-period noPrint" role="group" aria-label="Periodo general del módulo">
  <div className="period-title"><CalendarDays size={18}/><div><strong>Periodo general</strong><small>Filtra registros con fecha e indicadores del periodo; los saldos actuales y los reportes con fechas propias son independientes.</small></div></div>
  <div className="period-controls"><label>Desde<input type="date" aria-label="Fecha desde" max={to||undefined} value={from} onChange={e=>{start(e.target.value);if(to&&e.target.value>to)end("");}}/></label><label>Hasta<input type="date" aria-label="Fecha hasta" min={from||undefined} value={to} onChange={e=>{end(e.target.value);if(from&&e.target.value&&e.target.value<from)start("");}}/></label><div className="period-presets" aria-label="Periodos rápidos del módulo">{[["all","Todo"],["month","Este mes"],["last30","30 días"],["year","Este año"]].map(([key,title])=>{const [a,b]=periodRange(key,today);return <button type="button" key={key} aria-pressed={a===from&&b===to} onClick={()=>{start(a);end(b);}}>{title}</button>;})}</div></div>
 </div>;
}
