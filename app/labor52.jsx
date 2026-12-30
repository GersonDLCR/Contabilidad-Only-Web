import {useState} from 'react';
import {money,today} from '../lib/catalog.mjs';
import {contracts52,attendance52,payroll52,commission52} from '../lib/labor52.mjs';
import './labor52.css';
const fmt=n=>n===null||n===undefined?'—':money(n);
const time=n=>Math.floor(n/60)+' h '+n%60+' min';
function Metrics({items}){return <div className="labor52-metrics">{items.map(([label,value,detail])=><div key={label}><small>{label}</small><strong>{value}</strong>{detail&&<small>{detail}</small>}</div>)}</div>}
function Table({cols,rows}){return <div className="labor52-scroll"><table><thead><tr>{cols.map(c=><th key={c} scope="col">{c}</th>)}</tr></thead><tbody>{rows.map(([id,...cells])=><tr key={id}>{cells.map((x,i)=><td key={i}>{x}</td>)}</tr>)}</tbody></table>{!rows.length&&<p>No hay registros para estos filtros.</p>}</div>}
function MonthFilter({month,setMonth}){return <label>Periodo de trabajo<input type="month" value={month} onChange={e=>{if(e.target.value)setMonth(e.target.value)}}/></label>}
export function ContractBoard52({d}){
 const [state,setState]=useState('Todos'),[query,setQuery]=useState(''),[window,setWindow]=useState(30);
 const rows=contracts52(d.staff,d.Contratos21||[],today(),window),filtered=rows.filter(r=>(state==='Todos'||state===r.status)&&[r.name,r.contract?.role].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
 return <section className="labor52"><h3>Seguimiento de contratos</h3><p>Vigencias registradas en la sede. Los contratos indeterminados conservan la fecha registrada en el modelo; la alerta no determina legalmente el fin de una relación laboral.</p>
 <Metrics items={[['Vigentes',rows.filter(r=>['Vigente','Por vencer'].includes(r.status)).length],['Vencen en '+window+' días',rows.filter(r=>r.status==='Por vencer').length],['Vencidos / sin contrato',rows.filter(r=>['Vencido','Sin contrato registrado'].includes(r.status)).length],['Inicio futuro',rows.filter(r=>r.status==='Inicio futuro').length]]}/>
 <div className="labor52-filters"><label>Ventana de vencimiento<select value={window} onChange={e=>setWindow(Number(e.target.value))}>{[7,15,30,60,90].map(n=><option key={n} value={n}>{n} días</option>)}</select></label><label>Estado<select value={state} onChange={e=>setState(e.target.value)}>{['Todos','Por vencer','Vencido','Sin contrato registrado','Inicio futuro','Vigente'].map(s=><option key={s}>{s}</option>)}</select></label><label>Buscar empleado o cargo<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Nombre o cargo"/></label></div>
 <Table cols={['Empleado','Cargo / área','Inicio','Fin registrado','Estado','Días hasta fin','Historial']} rows={filtered.map(r=>[r.employee,r.name,(r.contract?.role||'—')+' · '+((d.Areas21||[]).find(a=>a.id===r.contract?.area)?.name||'—'),r.contract?.start||'—',r.contract?.end||'—',<strong key="status" className={r.status==='Vencido'||r.status==='Por vencer'?'labor52-warn':''}>{r.status}</strong>,r.remaining??'—',r.history])}/>
 </section>;
}
export function AttendanceBoard52({d}){
 const [month,setMonth]=useState(today().slice(0,7)),[query,setQuery]=useState(''),[onlyIssues,setOnlyIssues]=useState(false);
 const rows=attendance52(d.staff,d.Turnos21||[],d.Vacaciones21||[],month,today()),filtered=rows.filter(r=>r.name.toLowerCase().includes(query.trim().toLowerCase())&&(!onlyIssues||r.absence||r.lateDays||!r.recorded));
 const sum=key=>rows.reduce((n,r)=>n+r[key],0);
 return <section className="labor52"><h3>Control mensual de asistencia</h3><p>Horas e incidencias registradas; los días sin marcación no se interpretan como faltas. Las vacaciones aprobadas son días calendario dentro del mes, no saldo legal de vacaciones.</p>
 <Metrics items={[[ 'Horas trabajadas',time(sum('worked'))],[ 'Tardanzas registradas',sum('lateDays'),time(sum('late'))],[ 'Ausencias registradas',sum('absence')],[ 'Sobretiempo aprobado',time(sum('extra'))]]}/>
 <div className="labor52-filters"><MonthFilter {...{month,setMonth}}/><label>Buscar empleado<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Nombre"/></label><label className="labor52-check"><input type="checkbox" checked={onlyIssues} onChange={e=>setOnlyIssues(e.target.checked)}/> Incidencias o sin marcación</label></div>
 <Table cols={['Empleado','Registros / trabajados','Ausencias / descansos','Tardanza','Horas programadas / trabajadas','Sobretiempo','Vacaciones aprobadas / registradas']} rows={filtered.map(r=>[r.employee,r.name,r.recorded?r.recorded+' / '+r.workedDays:'Sin marcación',r.absence+' / '+r.rest,r.lateDays+' · '+time(r.late),time(r.scheduled)+' / '+time(r.worked),time(r.extra),r.vacationApproved+' / '+r.vacationRecorded])}/>
 </section>;
}
export function PayrollBoard52({d,right,send,busy,month,setMonth,openDetail}){
 const [status,setStatus]=useState('Todos'),[query,setQuery]=useState('');
 const r=payroll52(d.staff,d.Contratos21||[],d.Planillas21||[],d.ObligacionesLaborales40||[],d.ControlPlanilla52||[],month,today()),rows=r.rows.filter(x=>(status==='Todos'||x.state===status)&&x.name.toLowerCase().includes(query.toLowerCase().trim()));
 const goals=commission52(d.Metas21||[],month);
 return <section className="labor52"><h3>Centro de control de planillas</h3><p>Costos devengados de planillas aprobadas o pagadas. Los borradores y las personas sin borrador no se incluyen en el costo ni en las obligaciones contabilizadas. Una verificación vigente no equivale a aprobación; pueden existir otros bloqueos contables.</p>
 <Metrics items={[[ 'Sin borrador',r.missing],[ 'Borradores',r.draft],[ 'Aprobadas / pagadas',r.approved+' / '+r.paid],[ 'Costo laboral devengado',fmt(r.cost),'Bruto + aportes y provisiones del modelo'],['Neto pendiente',fmt(r.netPending)],['Remisiones pendientes',fmt(r.remitPending)]]}/>
 <div className="labor52-filters"><MonthFilter {...{month,setMonth}}/><label>Estado<select value={status} onChange={e=>setStatus(e.target.value)}>{['Todos','Sin borrador','Borrador','Aprobada','Pagada'].map(s=><option key={s}>{s}</option>)}</select></label><label>Buscar empleado<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Nombre"/></label></div>
 <Table cols={['Empleado','Días con contrato','Planilla','Control del cálculo','Costo devengado','Neto / remisión pendiente','Acción']} rows={rows.map(x=>[x.employee,x.name,x.contractDays,x.state,<span key="check">{x.check||'—'}{x.reason&&<small>{x.reason}</small>}{x.state==='Borrador'&&!x.closed&&<small>Periodo aún abierto</small>}</span>,fmt(x.cost),fmt(x.netPending)+' / '+fmt(x.remitPending),right('commission','managePayroll')&&x.state==='Sin borrador'?<button key="create" type="button" disabled={busy} onClick={()=>send({k:'commission',op:'draft21',data:{Empleado:x.employee,Periodo:month}})}>Calcular borrador</button>:right('commission','managePayroll')&&x.state==='Borrador'&&x.check==='Requiere actualizar'?<button key="refresh" type="button" disabled={busy} onClick={()=>send({k:'commission',op:'refresh21',id:x.id,data:{}})}>Actualizar</button>:x.id?<button key="open" type="button" onClick={()=>openDetail(x)}>Ver detalle</button>:'—'])}/>
 <h4>Seguimiento de metas y comisiones</h4><p>Ventas netas gestionadas según registros de comisión PEN, con ajustes por devolución. No representa todos los ingresos comerciales ni una evaluación integral del empleado.</p>
 <Table cols={['Empleado','Meta','Ventas netas registradas','Avance','Diferencia respecto de meta','Comisión neta']} rows={goals.map(x=>[x.id,d.staff.find(s=>s.id===x.employee)?.Nombre||x.employee,fmt(x.amount),fmt(x.base),x.progress===null?'—':(x.progress*100).toLocaleString('es-PE',{maximumFractionDigits:1})+' %',fmt(x.gap),fmt(x.commission)])}/>
 </section>;
}
