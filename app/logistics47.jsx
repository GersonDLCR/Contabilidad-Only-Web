"use client";
import {useState} from "react";
import {money,today} from "../lib/catalog.mjs";
import {purchaseQueue47,supplierMetrics47,openOrder47,stockFlags47,incoming47,transitQueue47} from "../lib/logistics47.mjs";
const fmt=n=>new Intl.NumberFormat("es-PE").format(n);
const name=(d,k,id)=>d[k]?.find(x=>x.id===id)?.Nombre||id;
const dateBack=n=>new Date(Date.parse(today())-n*86400000).toISOString().slice(0,10);
function Cards({items}){return <div className="logistics-kpis">{items.map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>;}
function Table({headers,rows}){return rows.length?<div className="overflow"><table><thead><tr>{headers.map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead><tbody>{rows.map(([id,...cells])=><tr key={id}>{cells.map((cell,i)=><td key={i}>{cell}</td>)}</tr>)}</tbody></table></div>:<p>No hay registros para estos filtros.</p>;}
export function Delivery47({d,order,right,send,busy}){
 const row=purchaseQueue47(d,today()).rows.find(x=>x.order.id===order.id);
 if(!row)return null;
 const can=right("purchase","requestPurchase")&&openOrder47(order)&&(row.latest||row.received===0);
 return <section className="logistics-block"><h4>Compromiso de entrega del proveedor</h4><p>Fecha original: <b>{row.first?.promise||"No registrada"}</b> · Fecha vigente: <b>{row.latest?.promise||"Sin compromiso"}</b> · {row.delivery}. El plazo de pago no determina la fecha de entrega.</p>
 {can&&<form key={row.latest?.id||"new"} className="inventory-form" onSubmit={e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget));send({op:"saveDelivery47",data:{...data,order:order.id,revision:row.latest?.id??null}});}}><label>Fecha prometida<input name="promise" type="date" min={today()} defaultValue={row.latest?.promise>=today()?row.latest.promise:""} required/></label><label>Motivo del acuerdo o reprogramación<input name="reason" minLength={5} maxLength={200} required/></label><button className="primary" disabled={busy}>{row.first?"Actualizar compromiso":"Registrar compromiso"}</button></form>}
 {!row.first&&row.received>0&&<p>Sin evidencia previa a la recepción: no se genera una promesa retrospectiva.</p>}
 {row.history.length>0&&<details><summary>Historial de fechas de entrega ({row.history.length})</summary><Table headers={["Registrado","Fecha prometida","Motivo"]} rows={row.history.map(e=>[e.id,e.day,e.promise,e.reason])}/></details>}
 </section>;
}
export function PurchaseBoard47({d,right,openRequest,openReceipt}){
 const [filter,setFilter]=useState("Pendientes"),[search,setSearch]=useState("");
 const {rows,requestRows}=purchaseQueue47(d,today()),active=rows.filter(x=>openOrder47(x.order));
 const matches=(...s)=>s.join(" ").toLocaleLowerCase("es").includes(search.trim().toLocaleLowerCase("es"));
 const req=requestRows.filter(x=>!x.order&&matches(x.request.id,x.request.note,x.status)&& (filter==="Todas"||filter==="Pendientes"&&["Pendiente","Por cotizar","Oferta vigente"].includes(x.status)||filter===x.status));
 const ord=rows.filter(x=>matches(x.order.id,name(d,"vendor",x.order.vendor),x.delivery,x.order.status)&& (filter==="Todas"||filter==="Pendientes"&&openOrder47(x.order)||filter===x.delivery||filter===x.order.status));
 return <div className="logistics-board"><header><h3>Centro de trabajo de compras</h3><p>La orden pendiente es un compromiso comercial, no una existencia ni un gasto contabilizado.</p></header>
 <Cards items={[["Por aprobar",requestRows.filter(x=>x.status==="Pendiente").length],["Aprobadas sin orden",requestRows.filter(x=>["Por cotizar","Oferta vigente"].includes(x.status)).length],["Órdenes abiertas",active.length],["Entrega atrasada",active.filter(x=>x.delivery==="Atrasada").length],["Sin fecha de entrega",active.filter(x=>!x.latest).length]]}/>
 <div className="logistics-block"><h4>Cola operativa</h4><div className="tools logistics-filters"><label>Buscar<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Orden, solicitud o proveedor"/></label><label>Estado<select value={filter} onChange={e=>setFilter(e.target.value)}>{["Pendientes","Todas","Pendiente","Por cotizar","Oferta vigente","Emitida","Parcial","Atrasada","Vence hoy","Sin compromiso","Programada","Recibida","Cancelada","Cerrada parcial","Rechazada"].map(s=><option key={s}>{s}</option>)}</select></label></div>
 <h4>Solicitudes sin orden ({req.length})</h4><Table headers={["Solicitud","Fecha","Motivo","Estado","Acción"]} rows={req.map(x=>[x.request.id,"SOL-"+x.request.id,x.request.day,x.request.note,x.status,<button key={x.request.id} onClick={()=>openRequest(x.request.id)}>Abrir solicitud</button>])}/>
 <h4>Órdenes ({ord.length})</h4><Table headers={["Orden / proveedor","Estado","Entrega vigente","Recepción","Pendiente bruto PEN","Acciones"]} rows={ord.map(x=>[x.order.id,<span key="oc">OC-{x.order.id} · {name(d,"vendor",x.order.vendor)}</span>,<span key="status">{x.order.status} · {x.delivery}</span>,x.latest?.promise||"—",fmt(x.received)+" / "+fmt(x.requested),openOrder47(x.order)?money(x.pendingValue):"—",<div className="tools" key="actions"><button onClick={()=>openRequest(x.order.request)}>Detalle</button>{openOrder47(x.order)&&right("purchase","create")&&<button className="primary" onClick={()=>openReceipt(x.order.id)}>Recibir</button>}</div>])}/>
 </div>
 <SupplierBoard47 d={d}/>
 </div>;
}
export function SupplierBoard47({d}){
 const [from,setFrom]=useState(()=>dateBack(89)),[to,setTo]=useState(today);
 if(!Array.isArray(d.OrdenesCompra))return null;
 const suppliers=from&&to&&from<=to?supplierMetrics47(d,today(),from,to):[];
 return <section className="logistics-block"><h4>Evaluación de proveedores</h4><p>Órdenes por fecha de emisión; recepciones por fecha de compra. Puntualidad respecto al primer compromiso registrado; sin evidencia se muestra «—». Devoluciones acumuladas de las recepciones seleccionadas.</p><div className="tools logistics-filters"><label>Desde<input type="date" value={from} max={to} onChange={e=>setFrom(e.target.value)}/></label><label>Hasta<input type="date" min={from} max={today()} value={to} onChange={e=>setTo(e.target.value)}/></label></div>
 <Table headers={["Proveedor","Órdenes","Completas","Parciales","Cerradas","Atrasadas abiertas","Puntualidad (muestra)","Unidades recibidas / devueltas"]} rows={suppliers.map(x=>[x.vendor.id,x.vendor.Nombre,x.orders,x.complete,x.partial,x.closed,x.late,x.rate===null?"—":Math.round(x.rate*100)+"% ("+x.onTime+"/"+x.evaluated+")",fmt(x.units)+" / "+fmt(x.returned)])}/>
 </section>;
}
export function StockAlerts47({d,report,rows}){
 const [filter,setFilter]=useState("Con alerta"),[search,setSearch]=useState("");
 if(!report||report.date!==today())return null;
 const incoming=incoming47(d),data=rows.map(r=>{const active=d.prod.find(p=>p.id===r.id)?.Activo!=="No";return {...r,proposal:active?r.proposal:0,flags:stockFlags47({...r,active})};});
 const filtered=data.filter(r=>(filter==="Todos"||filter==="Con alerta"&&r.flags.length||r.flags.includes(filter))&&[r.name,r.family,d.prod.find(p=>p.id===r.id)?.SKU].join(" ").toLowerCase().includes(search.toLowerCase()));
 const count=f=>data.filter(r=>r.flags.includes(f)).length;
 return <section className="logistics-block"><h4>Prioridades de inventario · almacén seleccionado</h4><Cards items={[["Por reponer",count("Reponer")],["Agotados",count("Agotado")],["Sobre máximo",count("Sobre máximo")],["Vence en 30 días",count("Vence en 30 días")],["Reserva sin cobertura",count("Reserva sin cobertura")]]}/>
 <p>Las sugerencias se calculan con políticas vigentes y stock disponible. Las compras pendientes son por sede, no están asignadas al almacén y no se suman al stock. Revisa las órdenes antes de solicitar más unidades.</p>
 <div className="tools logistics-filters"><label>Buscar producto<input value={search} onChange={e=>setSearch(e.target.value)}/></label><label>Prioridad<select value={filter} onChange={e=>setFilter(e.target.value)}>{["Con alerta","Todos",...new Set(data.flatMap(r=>r.flags))].map(x=><option key={x}>{x}</option>)}</select></label></div>
 <Table headers={["Producto","Físico","Disponible","Punto / máximo","Sugerencia",...(incoming?["OC abiertas (sede)"]:[]),"Rotación 30d","Alertas"]} rows={filtered.map(r=>[r.id,r.name,r.physical,r.available??"—",r.reorder===null?"Sin política":r.reorder+" / "+r.maximum,r.proposal||"—",...(incoming?[incoming.get(r.id)||0]:[]),r.metrics.Rotación??"—",r.flags.join(" · ")||"Sin alerta"])}/>
 </section>;
}
export function TransitBoard47({d,me}){
 const rows=transitQueue47(d,me.site);
 const nameSite=id=>me.places?.find(p=>p.id===id)?.Sede||d.SedesInventario?.find(p=>p.id===id)?.Sede||"Sede "+id;
 return <section className="logistics-block"><h4>Seguimiento de traslados abiertos</h4><Cards items={[["Por autorizar",rows.filter(r=>r.status==="Solicitado").length],["Por despachar",rows.filter(r=>r.status==="Autorizado").length],["Por recibir",rows.filter(r=>r.direction==="Entrada"&&r.inTransit>0).length],["Unidades en tránsito (salida)",rows.filter(r=>r.direction==="Salida").reduce((n,r)=>n+r.inTransit,0)]]}/><Table headers={["Traslado / SKU","Ruta","Estado","Pendiente","Documento"]} rows={rows.map(r=>[r.id,r.id+" · "+r.sku,nameSite(r.origin)+" → "+nameSite(r.destination),r.direction+" · "+r.status,r.pending,r.document||"—"])}/><p>Las operaciones se registran en los formularios de despacho y recepción inferiores; lo que está en tránsito no es stock disponible en destino.</p></section>;
}
