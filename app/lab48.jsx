"use client";
import {useState} from "react";
import {money,today} from "../lib/catalog.mjs";
import {labQueue48,labMetrics48,orderQueue48,warrantyQueue48,noticeChannels48,noticeOutcomes48,pickupKinds48,contribution48,eventDay48} from "../lib/lab48.mjs";
const values=e=>Object.fromEntries(new FormData(e.currentTarget));
const text=(...a)=>a.filter(Boolean).join(" ");
const fmt=n=>new Intl.NumberFormat("es-PE").format(n);
const name=(d,k,id)=>d[k]?.find(x=>x.id===id)?.Nombre||id||"—";
function Metrics({items}){return <div className="lab48-kpis">{items.map(([label,n])=><div key={label}><small>{label}</small><strong>{n}</strong></div>)}</div>;}
function Table({headers,rows}){return rows.length?<div className="overflow"><table><thead><tr>{headers.map(t=><th key={t} scope="col">{t}</th>)}</tr></thead><tbody>{rows.map(([id,...cells])=><tr key={id}>{cells.map((c,i)=><td key={i}>{c}</td>)}</tr>)}</tbody></table></div>:<p>No hay registros para estos filtros.</p>;}
function Filters({search,setSearch,filter,setFilter,options}){return <div className="tools lab48-filters"><label>Buscar<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Código, responsable o estado"/></label><label>Estado<select value={filter} onChange={e=>setFilter(e.target.value)}>{options.map(x=><option key={x}>{x}</option>)}</select></label></div>;}
export function LabBoard48({d,right,view}){
 const [filter,setFilter]=useState("Pendientes"),[search,setSearch]=useState(""),[from,setFrom]=useState(""),[to,setTo]=useState(today);
 const rows=labQueue48(d,today()),active=rows.filter(r=>r.open),cost=right("journal","read")&&Array.isArray(d.CostosTrabajo48);
 const shown=rows.filter(r=>text(r.record.id,r.record.Orden,r.record.Laboratorio,r.job?.owner,r.record.Estado).toLowerCase().includes(search.trim().toLowerCase())&&(filter==="Todos"||filter==="Pendientes"&&r.open||filter==="Vencidos"&&r.late||filter==="Próximos"&&r.soon||r.record.Estado===filter));
 // Cohort is the date the job was registered; counts are current, not historical snapshots.
 const cohort=rows.filter(r=>(!from||r.record.Fecha>=from)&&(!to||r.record.Fecha<=to));
 return <section className="lab48"><h3>Centro de trabajo del laboratorio</h3><Metrics items={[["Pendientes",active.length],["Vencidos",active.filter(r=>r.late).length],["Vencen en 2 días",active.filter(r=>r.soon).length],["Observados",active.filter(r=>r.record.Estado==="Observado").length],["Recibidos",rows.filter(r=>r.record.Estado==="Recibido").length]]}/>
 <Filters {...{search,setSearch,filter,setFilter}} options={["Pendientes","Todos","Vencidos","Próximos","Enviado","En fabricación","Observado","Recibido"]}/>
 <Table headers={["Trabajo / orden","Responsable","Laboratorio","Estado","Plazo vigente","Ronda / calidad",...(cost?["Costo registrado / estimado"]:[]),"Acción"]} rows={shown.map(r=>[r.record.id,<span key="work">{r.record.id} · {r.record.Orden}</span>,r.job?.owner||"Histórico",r.record.Laboratorio,r.late?"Vencido · "+r.record.Estado:r.soon?"Próximo · "+r.record.Estado:r.record.Estado,r.due||"Sin registro",r.job?"Ronda "+r.job.round+(r.firstPass===null?"":" · 1ª "+(r.firstPass?"aprobada":"observada")):"Sin control vinculado",...(cost?[r.cost?money(r.cost.total)+" / "+money(r.record.Costo):"Sin detalle"]:[]),<button key="open" onClick={()=>view("lab",r.record)}>Abrir trabajo</button>])}/>
 <details><summary>Indicadores por responsable y calidad</summary><p>Responsable actual, no atribución histórica individual. Selecciona la fecha de registro del trabajo. Puntualidad de recibidos con fecha comprobable frente al plazo vigente (puede haberse reprogramado); primera inspección con evidencia, sin inferir datos faltantes.</p><div className="tools lab48-filters"><label>Desde<input type="date" value={from} max={to} onChange={e=>setFrom(e.target.value)}/></label><label>Hasta<input type="date" value={to} min={from||undefined} max={today()} onChange={e=>setTo(e.target.value)}/></label></div>
 <Table headers={["Responsable actual","Abiertos","Atrasados","Recibidos","En plazo (muestra)","Primera QA aprobada (muestra)"]} rows={labMetrics48(cohort).map(r=>[r.owner,r.owner,r.open,r.late,r.completed,r.measured?r.onTime+"/"+r.measured:"—",r.firstMeasured?r.firstPassed+"/"+r.firstMeasured:"—"])}/>
 {cost&&<p>Consumo y servicios documentados: <b>{money(cohort.reduce((n,r)=>n+(r.cost?.total||0),0))}</b> · Merma incluida: {money(cohort.reduce((n,r)=>n+(r.cost?.waste||0),0))}. No incluye mano de obra ni indirectos.</p>}</details></section>;
}
export function OrderBoard48({d,k,right,view}){
 const [filter,setFilter]=useState(k==="delivery"?"Lista":"Pendientes"),[search,setSearch]=useState("");
 const rows=orderQueue48(d,today()),active=rows.filter(r=>r.open),ready=rows.filter(r=>r.record.Estado==="Lista");
 const canLab=right("lab","read"),canNotice=right("pac","read")&&right("delivery","read"),canSale=right("sale","read");
 const shown=rows.filter(r=>text(r.record.id,r.record.Responsable,canNotice?name(d,"pac",r.record.Paciente):null,r.record.Estado).toLowerCase().includes(search.trim().toLowerCase())&&(filter==="Todas"||filter==="Pendientes"&&r.open||filter==="Vencidas"&&r.late||filter==="Por avisar"&&r.record.Estado==="Lista"&&(!r.contact||r.contact.detail?.outcome!=="Contactado")||filter===r.record.Estado));
 return <section className="lab48"><h3>{k==="delivery"?"Cola de retiro y entregas":"Seguimiento de órdenes ópticas"}</h3><Metrics items={[["Órdenes abiertas",active.length],["Vencidas",active.filter(r=>r.late).length],["Listas para retiro",ready.length],...(canSale?[["Listas con saldo",ready.filter(r=>r.balance>0).length]]:[]),...(canNotice?[["Aviso pendiente",ready.filter(r=>!r.contact||r.contact.detail?.outcome!=="Contactado").length]]:[])]}/>
 <Filters {...{search,setSearch,filter,setFilter}} options={["Pendientes","Todas","Vencidas","Confirmada","En laboratorio","En montaje","Control de calidad","Lista",...(canNotice?["Por avisar"]:[]),"Entregada","Cancelada"]}/>
 <Table headers={["Orden",...(canNotice?["Paciente"]:[]),"Estado","Fecha comprometida",...(canLab?["Trabajos recibidos"]:[]),...(canSale?["Saldo"]:[]),...(canNotice?["Aviso / entrega"]:[]),"Acción"]} rows={shown.map(r=>[r.record.id,r.record.id,...(canNotice?[name(d,"pac",r.record.Paciente)]:[]),r.late?"Vencida · "+r.record.Estado:r.record.Estado,r.record.Entrega,...(canLab?[r.linked.length?fmt(r.linked.filter(l=>l.Estado==="Recibido").length)+" / "+r.linked.length:"Sin trabajos"]:[]),...(canSale?[r.balance===null?"No disponible":money(r.balance)]:[]),...(canNotice?[r.confirmation?"Retiro confirmado":r.record.Estado==="Entregada"?"Entrega sin constancia adicional":r.contact?.detail?.outcome||"Sin aviso registrado"]:[]),<button key="open" onClick={()=>view("order",r.record)}>Abrir orden</button>])}/>
 <p>Se mantiene la secuencia de fabricación y control. La entrega continúa bloqueada mientras existan trabajos pendientes o saldo por cobrar.</p>
 </section>;
}
export function PickupDetail48({d,r,right,send,busy}){
 const row=orderQueue48(d,today()).find(x=>x.record.id===r.id);
 if(!row)return null;
 const canNotice=right("order","read")&&right("delivery","read")&&right("pac","read")&&(right("order","state")||right("agenda","create"));
 const canConfirm=canNotice&&right("order","state")&&right("sale","read");
 const sendForm=op=>e=>{e.preventDefault();send({k:"order",id:r.id,op,data:values(e)});};
 const contribution=right("journal","read")&&right("sale","read")&&right("lab","read")?contribution48(d,row):null;
 return <section className="lab48"><h3>Estado de producción y retiro</h3><p>Fecha comprometida: <b>{r.Entrega}</b> · Lista: {row.ready||"Sin evidencia"} · Entregada: {row.delivered||"Sin evidencia"}</p>
 {right("lab","read")&&<p>{row.linked.length?row.linked.filter(l=>l.Estado==="Recibido").length+" de "+row.linked.length+" trabajos recibidos":"Sin trabajos registrados"}.</p>}
 {right("sale","read")&&<p>Saldo actual: <b>{row.balance===null?"No disponible":money(row.balance)}</b></p>}
 {contribution&&<details><summary>Contribución directa documentada</summary><Metrics items={[["Base de venta",money(contribution.netBase)],["Costo de mercadería",money(contribution.goods)],["Costo adicional de laboratorio",money(contribution.lab)],["Contribución",money(contribution.contribution)]]}/><p>Estimación operativa de una orden entregada con costos controlados. No es utilidad neta: excluye garantías, mano de obra e indirectos no imputados.</p></details>}
 {canNotice&&r.Estado==="Lista"&&<><details><summary>Registrar aviso de retiro</summary><form className="inventory-form" onSubmit={sendForm("pickupNotice48")}><label>Canal<select name="Canal">{noticeChannels48.map(s=><option key={s}>{s}</option>)}</select></label><label>Resultado<select name="Resultado">{noticeOutcomes48.map(s=><option key={s}>{s}</option>)}</select></label><label>Observación sin datos personales<input name="Nota" minLength={5} maxLength={180} required/></label><button disabled={busy}>Registrar aviso efectuado</button></form><p>No envía llamadas ni mensajes; registra la comunicación realizada por el personal autorizado.</p></details>
 {canConfirm&&<details open><summary>Confirmar retiro presencial</summary>{row.balance===0&&!row.blocked?<form className="inventory-form" onSubmit={sendForm("confirmPickup48")}><label>Receptor<select name="Receptor">{pickupKinds48.map(s=><option key={s}>{s}</option>)}</select></label><label className="lab48-check"><input type="checkbox" name="Verificado" value="Sí" required/>Verifiqué presencialmente que puede recoger el pedido.</label><label>Constancia sin datos personales<input name="Nota" minLength={5} maxLength={180} required/></label><button className="primary" disabled={busy}>Confirmar entrega</button></form>:<p role="status">No disponible hasta verificar saldo cero y trabajos recibidos.</p>}</details>}</>}
 {row.contacts.length>0&&<details><summary>Historial de avisos y constancias ({row.contacts.length})</summary><Table headers={["Fecha Lima","Acción","Resultado","Observación","Actor"]} rows={row.contacts.map(e=>[e.id,eventDay48(e.stamp)||"—",e.next,e.detail?.outcome||e.detail?.receiver,e.detail?.note,e.actor])}/></details>}
 {r.Estado==="Entregada"&&!row.confirmation&&<p>Entrega registrada por el flujo previo, sin constancia adicional de retiro.</p>}
 </section>;
}
export function WarrantyBoard48({d,right,view}){
 const [filter,setFilter]=useState("Pendientes"),[search,setSearch]=useState("");
 const rows=warrantyQueue48(d,today()),active=rows.filter(r=>r.open);
 const shown=rows.filter(r=>text(r.record.id,r.record.Responsable,r.record.Estado,r.category,r.claim?.decision).toLowerCase().includes(search.trim().toLowerCase())&&(filter==="Todas"||filter==="Pendientes"&&r.open||filter==="Sin decisión"&&r.open&&r.claim?.decision==="Pendiente"||filter===r.record.Estado));
 return <section className="lab48"><h3>Cola de garantías y reparaciones</h3><Metrics items={[["Abiertas",active.length],["Por decidir",active.filter(x=>x.claim?.decision==="Pendiente").length],["En reproceso",active.filter(x=>x.record.Estado==="Reproceso").length],["Resueltas",rows.filter(x=>!x.open).length]]}/>
 <Filters {...{search,setSearch,filter,setFilter}} options={["Pendientes","Todas","Sin decisión","Recibida","En revisión","Reproceso","Resuelta"]}/>
 <Table headers={["Reclamo","Responsable","Estado","Decisión / categoría","Días transcurridos","Ronda / calidad",...(right("journal","read")?["Costo documentado"]:[]),"Acción"]} rows={shown.map(x=>[x.record.id,x.record.id,x.record.Responsable||"—",x.record.Estado,text(x.claim?.decision||"Sin expediente",x.category),x.age??"—",x.claim?x.claim.round+(x.quality?(x.quality.passed?" · Aprobada":" · Observada"):""):"—",...(right("journal","read")?[d.CostosTrabajo48?.find(c=>c.kind==="warranty"&&c.ref===x.record.id)?money(d.CostosTrabajo48.find(c=>c.kind==="warranty"&&c.ref===x.record.id).total):"—"]:[]),<button key="open" onClick={()=>view("warranty",x.record)}>Abrir reclamo</button>])}/>
 <p>Antigüedad en días calendario, no un plazo legal de respuesta. Las decisiones de cobertura y calidad permanecen separadas de la ejecución técnica.</p></section>;
}
