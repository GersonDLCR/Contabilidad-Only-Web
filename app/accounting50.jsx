"use client";
import {useState} from "react";
import {money,today} from "../lib/catalog.mjs";
import {journalGroups50,trialControls50,financialKPIs50} from "../lib/accounting50.mjs";
import "./accounting50.css";
const amount=n=>n===null||n===undefined?"—":money(n);
const percent=n=>n===null?"—":(100*n).toLocaleString("es-PE",{maximumFractionDigits:1})+" %";
function Metrics({items}){return <div className="account50-metrics">{items.map(([label,value,note])=><div key={label}><small>{label}</small><strong>{value}</strong>{note&&<small>{note}</small>}</div>)}</div>}
function Table({cols,rows}){return <div className="account50-scroll"><table><thead><tr>{cols.map(c=><th key={c} scope="col">{c}</th>)}</tr></thead><tbody>{rows.map(([id,...cells])=><tr key={id}>{cells.map((c,i)=><td key={i}>{c}</td>)}</tr>)}</tbody></table>{!rows.length&&<p className="account50-empty">No hay registros para estos filtros.</p>}</div>}
export function Trace50({d,from,to,view,right}){
 const [query,setQuery]=useState(""),[state,setState]=useState(""),[limit,setLimit]=useState(20);
 const groups=journalGroups50(d.journal,right("books","read")?d.books:[],from,to);
 const filtered=groups.filter(g=>(!state||g.status===state)&&[g.id,g.kind,g.source,...g.rows.flatMap(j=>[j.id,j.Concepto,j.Debe,j.Haber])].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
 return <section className="account50"><h3>Trazabilidad de asientos</h3><p>Consulta por comprobante, origen, concepto o cuenta. El importe corresponde a un lado de la partida doble; no equivale a ventas.</p>
 <Metrics items={[[ "Grupos de asientos",groups.length],[ "Partidas del periodo",groups.reduce((n,g)=>n+g.rows.length,0)],[ "Históricos sin comprobante",groups.filter(g=>g.kind==="Histórico sin comprobante").length]]}/>
 <div className="account50-filters"><label>Buscar asiento<input value={query} onChange={e=>{setQuery(e.target.value);setLimit(20)}} placeholder="Comprobante, cuenta o concepto"/></label><label>Estado al corte<select value={state} onChange={e=>{setState(e.target.value);setLimit(20)}}><option value="">Todos los estados</option>{[...new Set(groups.map(g=>g.status))].map(s=><option key={s}>{s}</option>)}</select></label></div>
 <Table cols={["Comprobante / fecha","Tipo / origen","Estado al corte","Partidas","Debe = Haber","Detalle"]} rows={filtered.slice(0,limit).map(g=>[g.key,<span key="id">{g.id}<small>{g.day}</small></span>,<span key="kind">{g.kind}<small>{g.source||"—"}</small></span>,<span key="status">{g.status}{g.reversal&&<small>Reversión: {g.reversal}</small>}</span>,g.rows.length,amount(g.total),<button key="detail" type="button" onClick={()=>g.book?view("books",g.book):view("journal",g.rows[0])}>Ver asiento</button>])}/>
 <div className="account50-actions"><small>{Math.min(limit,filtered.length)} de {filtered.length} grupos</small>{filtered.length>limit&&<button type="button" onClick={()=>setLimit(n=>n+50)}>Mostrar más</button>}</div></section>
}
export function Trial50({d,from,to}){
 const r=trialControls50(d.journal,d.chart,from,to);
 return <section className="account50"><h3>Control de saldos y movimientos</h3><p>Importes en PEN. Apertura y cierre con signo deudor positivo, acreedor negativo. Separamos cuentas financieras, de orden y analíticas.</p><Metrics items={[[ "Debe del periodo",amount(r.debit)],[ "Haber del periodo",amount(r.credit)],[ "Diferencia de cierre",amount(r.closing)],[ "Cuentas sin catálogo visible",r.unknown.length]]}/>
 <Table cols={["Clase","Cuentas","Apertura neta","Debe","Haber","Cierre neto"]} rows={r.groups.map(g=>[g.label,g.label,g.count,amount(g.opening),amount(g.debit),amount(g.credit),amount(g.closing)])}/>{r.unknown.length>0&&<p role="status">Revisar códigos sin catálogo visible: {r.unknown.join(", ")}.</p>}<p>Una partida doble equilibrada no acredita por sí sola que la clasificación o los documentos sean correctos.</p></section>
}
export function Reconcile50({d,right,go}){
 const rows=d.ControlContable50||[];
 return <section className="account50"><h3>Conciliación de auxiliares de la sede</h3><p>Saldo acumulado actual, no reconstrucción histórica. Un auxiliar oculto o incompleto queda como no evaluable, nunca como saldo cero.</p>
 <Metrics items={[["Conformes",rows.filter(r=>r.Estado==="Conforme").length],["Con diferencias",rows.filter(r=>r.Estado==="Revisar").length],["No evaluables",rows.filter(r=>r.Estado==="No evaluable").length]]}/>
 <Table cols={["Control","Cobertura","Estado"]} rows={rows.map(r=>[r.id,r.Concepto,r.detail,<strong key="state" className={r.Estado==="Conforme"?"account50-ok":r.Estado==="Revisar"?"account50-warn":""}>{r.Estado}</strong>])}/>
 <p className="account50-note">Caja, bancos, billeteras y tarjetas se revisan con sus auxiliares de tesorería, conciliaciones y extractos. No se declaran conciliados solo por coincidencia de sumas.</p>{right("treasury","read")&&<div><button type="button" onClick={()=>go("treasury")}>Ir a tesorería</button></div>}</section>
}
export function Financial50({d,from,to}){
 const s=d.Estados20,p=d.Comparativo34,k=financialKPIs50(s,d.journal,p,from,to,d.CierresIds20||[]);
 return <section className="account50"><h3>Lectura financiera para decisiones</h3><p>Indicadores calculados desde el diario, no desde cobros ni presupuestos. Los márgenes requieren ingresos ordinarios positivos. Los anticipos corrientes se reclasifican para la lectura gerencial.</p>
 <Metrics items={[["Capital de trabajo",amount(k.working),"Activo corriente menos pasivo corriente"],["Liquidez corriente",k.current===null?"—":k.current.toLocaleString("es-PE",{maximumFractionDigits:2})+" ×","Activo / pasivo corriente"],["Margen bruto",percent(k.grossMargin),amount(k.gross)+" de resultado bruto"],["Margen neto",percent(k.netMargin),amount(s.resultTotal)+" de resultado"] ]}/>
 <Table cols={["Concepto","Importe"]} rows={[[1,"Ingresos ordinarios",amount(k.revenue)],[2,"Activo corriente ajustado",amount(k.ac)],[3,"Pasivo corriente ajustado",amount(k.pc)],[4,"Resultado del periodo",amount(s.resultTotal)],[5,"Flujo neto clasificado",amount(s.netCash)]]}/>
 {p?<p className="account50-note">Comparación {p.from} a {p.to}: {k.priorActivity? "resultado "+amount(p.result)+" · variación "+amount(s.resultTotal-p.result):"sin partidas operativas registradas; no se interpreta como crecimiento sobre cero."}</p>:<p>Selecciona inicio y fin para comparar con el año anterior.</p>}
 {!k.activity&&<p role="status">No hay partidas operativas registradas en el periodo seleccionado.</p>}</section>
}
export function Close50({d,right,go}){
 const [month,setMonth]=useState(today().slice(0,7));
 const last=month?new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).toISOString().slice(0,10):"";
 const r=trialControls50(d.journal,d.chart,month+"-01",last),locked=d.period.some(p=>p.Estado==="Cerrado"&&p.Periodo>=month);
 const trace=journalGroups50(d.journal,d.books||[],month+"-01",last),checks=d.ControlContable50||[],pending=(d.Aprobaciones24||[]).filter(a=>a.state==="Pendiente").length;
 return <section className="account50"><h3>Preparación del cierre mensual</h3><p>Lista de revisión previa; no sustituye una autorización ni modifica el estado del periodo.</p><div className="account50-filters"><label>Mes a revisar<input type="month" value={month} max={today().slice(0,7)} onChange={e=>{if(e.target.value&&e.target.value<=today().slice(0,7))setMonth(e.target.value)}}/></label></div>
 <Metrics items={[[ "Estado del periodo",locked?"Bloqueado":"Sin bloqueo mensual identificado"],["Asientos del mes",trace.length],["Diferencia movimiento",amount(r.debit-r.credit)],["Códigos sin catálogo visible",r.unknown.length]]}/>
 <p>{month===today().slice(0,7)&&checks.length?"Auxiliares actuales: "+checks.filter(c=>c.Estado==="Revisar").length+" con diferencias; "+checks.filter(c=>c.Estado==="No evaluable").length+" no evaluables.":"No existe reconstrucción de auxiliares históricos para este mes o no están disponibles con este perfil."}</p>
 <p>Solicitudes contables pendientes visibles: {pending}. Pueden corresponder a otros meses; el alcance depende de tus permisos.</p><ul><li>Verificar comprobantes, notas de crédito y reversión de asientos.</li><li>Conciliar bancos, inventario, cuentas por cobrar y pagar.</li><li>Revisar devengos, activos, depreciaciones, planillas e impuestos aplicables.</li><li>Revisar saldos de apertura y autorizaciones antes de cerrar.</li></ul>
 <div className="account50-actions">{[["journal","Libro diario"],["review","Conciliación"],["report","Estados financieros"]].filter(([k])=>right(k,"read")).map(([k,label])=><button key={k} type="button" onClick={()=>go(k)}>{label}</button>)}</div></section>
}
