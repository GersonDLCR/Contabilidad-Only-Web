"use client";
import {useState} from "react";
import {TransitBoard47} from "./logistics47.jsx";
import {money} from "../lib/catalog.mjs";
const vals=e=>Object.fromEntries(new FormData(e.currentTarget));
const products=d=>d.prod.filter(p=>p.Categoría!=="Servicio").map(p=>[p.id,p.SKU+" · "+p.Nombre]);
const warehouses=d=>(d.AlmacenesInventario||d.warehouse).map(w=>[w.id,w.Nombre]);
const label=(d,id)=>d.prod.find(p=>p.id===id)?.Nombre||warehouses(d).find(w=>w[0]===id)?.[1]||id;
const Select=({name,items,...props})=><label>{name}<select aria-label={name} name={name} required {...props}><option value="">Seleccionar…</option>{items.map(([a,b])=><option key={a} value={a}>{b}</option>)}</select></label>;
const Field=({name,type="text",...props})=><label>{name}<input aria-label={name} name={name} type={type} required {...props}/></label>;
const Submit=({busy,children})=><button disabled={busy}>{children}</button>;
const pairs=a=>a.map(x=>[x,x]);
export function Blind27({d,me,right,send,busy}){
 const counter=me.Rol==="Contador físico",admin=right("stock","manageInventory26");
 if(!counter&&!admin)return null;
 const action=(op,id)=>e=>{e.preventDefault();send({k:"stock",op,id,data:vals(e)});};
 return <section className="inventory-panel"><h3>Conteo ciego por partida y doble recuento</h3>
 {admin&&<><p>Asigna dos cuentas exclusivas de contador físico. La aprobación exige coincidencia de ambos recuentos y una tercera persona.</p><form className="inventory-form" onSubmit={action("openBlind27")}>
 <Select name="Producto" items={products(d)}/><Select name="Almacén" items={warehouses(d)}/><Select name="Primero" items={pairs(d.Contadores27||[])}/><Select name="Segundo" items={pairs(d.Contadores27||[])}/><Field name="Motivo"/><Submit busy={busy}>Asignar conteo doble</Submit></form></>}
 {(d.Controles27||[]).map(h=><div key={h.id}><p><b>{label(d,h.product)}</b> · {label(d,h.warehouse)} · {h.state} · {h.reason}</p>
 {counter&&h.state==="Captura"&&!h.submitted&&<form className="inventory-form" onSubmit={action("captureBlind27",h.id)}><label>Partidas físicas (una línea: lote|AAAA-MM-DD|cantidad)<textarea name="Partidas" rows={5} placeholder={"L001|2027-06-30|5\n||3"} /></label><small>Si no hay unidades, deja vacío. Sin lote o fecha usa separadores vacíos. El envío es definitivo.</small><Submit busy={busy}>Enviar recuento independiente</Submit></form>}
 {counter&&h.submitted&&<p>Recuento enviado.</p>}
 {admin&&<><p>Teórico: {h.expected} · Primero: {h.first_count||"Pendiente"} · Segundo: {h.second_count||"Pendiente"}</p>
 {["Captura","Revisión"].includes(h.state)&&<form className="inventory-form" onSubmit={action("reviewBlind27",h.id)}><Select name="Decisión" items={pairs(h.state==="Revisión"&&h.first_count===h.second_count?["Aprobada","Rechazada"]:["Rechazada"])}/><Field name="Motivo"/><Submit busy={busy}>Resolver conteo</Submit></form>}</>}
 </div>)}
 </section>;
}
export function Stock27({d,me,right,send,busy}){
 const [w,setW]=useState(""),[data,setData]=useState(null),[err,setErr]=useState("");
 const admin=right("stock","manageInventory26");
 const action=(op,id)=>e=>{e.preventDefault();send({k:"stock",op,id,data:vals(e)});};
 async function query(e){e.preventDefault();setErr("");setData(null);try{const r=await fetch("/api",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({op:"forecast27",sid:me.sid,site:me.site,data:{Almacén:w}})}),b=await r.json();if(!r.ok||!b.forecast)throw Error(b.error||"Informe no disponible");setData(b.forecast);}catch(e){setErr(e.message);}}
 return <><Blind27 {...{d,me,right,send,busy}}/>
 {admin&&<section className="inventory-panel"><h3>Series y reposición automática</h3>
 <form className="inventory-form" onSubmit={action("serialPolicy27")}><Select name="Producto" items={products(d)}/><Field name="Motivo"/><Submit busy={busy}>Activar series unitarias</Submit></form><p>Solo productos sin existencias. Registra las series en entradas y salidas; ejemplo: S001; S002. El código de partida se guarda como SER:S001.</p>
 <p>Seriados: {d.prod.filter(p=>p.Seriado27).map(p=>p.SKU).join(", ")||"Ninguno"}</p>
 <form className="inventory-form" onSubmit={action("categoryLot27")}><Select name="Categoría" items={pairs([...new Set(d.prod.filter(p=>p.Categoría!=="Servicio").map(p=>p.Categoría))])}/><Select name="Obligatorio" items={pairs(["Sí","No"])}/><Field name="Motivo"/><Submit busy={busy}>Aplicar lotes a categoría actual</Submit></form>
 <p>Propuestas automáticas del programador (no órdenes de compra).</p>
 {(d.Propuestas27||[]).map(p=><div key={p.id}><p>{label(d,p.product)} · {label(d,p.warehouse)} · {p.quantity} unidades · {p.state} · {p.day}</p>{["Pendiente","Solicitada"].includes(p.state)&&<form className="inventory-form" onSubmit={e=>{e.preventDefault();const a=vals(e);send({k:"stock",op:a.Decisión==="Solicitar"?"replenish27":"dismissProposal27",id:p.id,data:a});}}><Select name="Decisión" items={pairs(p.state==="Pendiente"?["Solicitar","Descartar"]:["Cerrar seguimiento"])}/><Field name="Motivo"/><Submit busy={busy}>Confirmar propuesta</Submit></form>}</div>)}
 </section>}
 {right("stock","read")&&right("move","read")&&right("journal","read")&&<section className="inventory-panel"><h3>PEPS auxiliar y previsión de demanda</h3><form className="inventory-form" onSubmit={query}><Select name="Almacén" items={warehouses(d)} value={w} onChange={e=>setW(e.target.value)}/><button>Consultar capas y demanda</button></form>{err&&<p role="alert">{err}</p>}
 {data&&<><p>PEPS auxiliar desde v27, no cambia el libro contable. Previsión: 70% media 30 días + 30% media 60 días anteriores.</p><div className="overflow"><table><thead><tr>{["Producto","Demanda/día","Cobertura (días)","Promedio sede","Promedio almacén auxiliar","PEPS auxiliar","Rotación costo*","Capas vigentes"].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{data.map(p=><tr key={p.id}><td>{label(d,p.id)}</td><td>{p.forecast.toFixed(2)}</td><td>{p.days===null?"—":p.days.toFixed(1)}</td><td>{money(p.average)}</td><td>{money(p.localAverage)}</td><td>{money(p.fifo)}</td><td>{p.rotationCost===null?"—":p.rotationCost.toFixed(2)}</td><td><details><summary>{p.layers.length} capas</summary>{p.layers.map(l=><p key={l.id}>{l.day} · {l.quantity} · {money(l.value)} · {l.source}</p>)}</details></td></tr>)}</tbody></table></div><small>* Indicador auxiliar en ventana documentada, no certificado.</small></>}
 </section>}
 </>;
}
export function Reservation27({d,right,send,busy}){
 if(!right("reserve","toggle")||!right("reserve","create"))return null;
 return <section className="inventory-panel"><h3>Partidas reservadas y división</h3>{d.reserve.filter(r=>r.Estado==="Reservada").map(r=><details key={r.id}><summary>{label(d,r.Producto)} · {r.Cantidad} · {r.id}</summary><p>{r.Partidas27?.map(l=>(l.code||"Sin lote")+" · "+l.q+" · "+(l.expiry||"Sin vencimiento")).join("; ")||"Reserva histórica sin asignación específica"}</p><form className="inventory-form" onSubmit={e=>{e.preventDefault();send({k:"reserve",op:"reassignReserve27",id:r.id,data:vals(e)});}}><Field name="LoteReserva" required={false}/><Field name="Motivo"/><Submit busy={busy}>Reasignar partida (vacío: FEFO)</Submit></form>{r.Cantidad>1&&<form className="inventory-form" onSubmit={e=>{e.preventDefault();send({k:"reserve",op:"splitReserve27",id:r.id,data:vals(e)});}}><Field name="Cantidad" type="number" min="1" max={r.Cantidad-1}/><Field name="Motivo"/><Submit busy={busy}>Dividir reserva</Submit></form>}</details>)}</section>;
}
export function Transit27({d,me,right,send,busy}){
 const [dest,setDest]=useState("");if(!right("transfer","interbranch"))return null;
 const action=(op,id)=>e=>{e.preventDefault();send({k:"transfer",op,id,data:vals(e)});};
 return <section className="inventory-panel"><h3>Despacho, tránsito y recepción parcial</h3><TransitBoard47 {...{d,me}}/><form className="inventory-form" onSubmit={action("requestTransit27")}><Select name="Producto" items={products(d)}/><Select name="Origen" items={warehouses(d)}/><Select name="SedeDestino" items={(d.SedesInventario||[]).map(s=>[s.id,s.Sede])} value={dest} onChange={e=>setDest(e.target.value)}/><Select name="Destino" items={(d.SedesInventario||[]).find(s=>String(s.id)===dest)?.Almacenes.map(w=>[w.id,w.Nombre])||[]}/><Field name="Cantidad" type="number" min="1"/><Field name="Motivo"/><Submit busy={busy}>Solicitar despacho separado</Submit></form>
 {(d.Transitos27||[]).map(r=><div key={r.id}><p><b>{r.sku}</b> · {r.origin} → {r.destination} · {r.status} · {r.pending}/{r.quantity} pendientes · {r.document}</p>
 {r.status==="Solicitado"&&r.destination===me.site&&r.proposer!==me.id&&<form className="inventory-form" onSubmit={action("authorizeTransit27",r.id)}><Select name="Decisión" items={pairs(["Autorizar","Rechazar"])}/><Field name="Motivo"/><Submit busy={busy}>Revisar solicitud</Submit></form>}
 {r.status==="Autorizado"&&r.origin===me.site&&<form className="inventory-form" onSubmit={action("dispatchTransit27",r.id)}><Field name="Documento"/><Field name="Series27" required={false}/><Field name="Motivo"/><Submit busy={busy}>Registrar despacho</Submit></form>}
 {["En tránsito","Parcial"].includes(r.status)&&<form className="inventory-form" onSubmit={action(r.origin===me.site?"returnTransit27":"receiveTransit27",r.id)}><Field name="Cantidad" type="number" min="1" max={r.pending}/><Field name="Motivo"/><Submit busy={busy}>{r.origin===me.site?"Retornar unidades en tránsito":"Recibir unidades verificadas"}</Submit></form>}
 <details><summary>Historial de despacho y diferencias</summary>{r.events.map(e=><p key={e.id}>{e.action} · {e.quantity} · {e.reason} · {e.stamp}</p>)}</details></div>)}
 </section>;
}
