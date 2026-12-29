"use client";
import {useId,useState} from "react";
import {StockAlerts47} from "./logistics47.jsx";
import {money,today} from "../lib/catalog.mjs";
const vals=e=>Object.fromEntries(new FormData(e.currentTarget));
const Field=({name,label=name,type="text",...props})=><label>{label}<input name={name} type={type} required {...props}/></label>;
const Choice=({name,label=name,items,...props})=>{const id=useId();return <label htmlFor={id}>{label}<select id={id} aria-label={label} name={name} required {...props}><option value="">Selecciona…</option>{items.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>;};
const Table=({headers,rows})=><div className="overflow"><table><thead><tr>{headers.map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div>;
const items=d=>d.prod.filter(p=>p.Categoría!=="Servicio").map(p=>[p.id,p.Nombre+" · "+p.SKU]);
const warehouses=d=>(d.AlmacenesInventario||d.warehouse).map(w=>[w.id,w.Nombre]);
const name=(d,id)=>d.prod.find(p=>p.id===id)?.Nombre||warehouses(d).find(w=>w[0]===id)?.[1]||id;
export function Inventory26Panel({d,me,right,send,busy}){
 const [selected,setSelected]=useState(""),[lotProduct,setLotProduct]=useState(""),[lotRef,setLotRef]=useState(""),[scan,setScan]=useState("");
 const submit=(op,id,transform=x=>x)=>e=>{e.preventDefault();send({k:"stock",op,id,data:transform(vals(e))});};
 const active=(d.SesionesConteo26||[]).find(s=>s.id===selected),admin=right("stock","manageInventory26");
 const product=d.prod.find(p=>p.id===lotProduct),lots=product?.Partidas||[];
 return <section className="inventory-panel"><h3>Inventario controlado</h3>
 {right("stock","count")&&<details open><summary>Sesiones de conteo físico</summary>
 <form className="inventory-form" onSubmit={e=>{e.preventDefault();const a=vals(e),products=new FormData(e.currentTarget).getAll("Productos");delete a.Productos;send({k:"stock",op:"openCount26",data:{...a,...(products.length?{Productos:products}:{})}});}}>
 <Choice name="Almacén" items={warehouses(d)}/><Field name="Motivo"/><label>Productos (opcional)<select name="Productos" multiple size={5}>{items(d).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select><small>Sin selección: todos los productos con existencia física.</small></label><button disabled={busy}>Abrir sesión de conteo</button></form>
 <label>Sesión<select aria-label="Sesión" value={selected} onChange={e=>{setSelected(e.target.value);setScan("")}}><option value="">Seleccionar…</option>{(d.SesionesConteo26||[]).map(s=><option key={s.id} value={s.id}>{name(d,s.warehouse)} · {s.day} · {s.state} · {s.actor}</option>)}</select></label>
 {active&&<><p>{active.state} · {active.reason} · {active.actor}</p>{active.decision&&<p>{active.decision} · {active.reviewer}</p>}
 <label>Buscar por SKU o nombre<input value={scan} onChange={e=>setScan(e.target.value)} placeholder="Escanea o escribe el SKU"/></label>
 {active.lines.filter(l=>{const p=d.prod.find(p=>p.id===l.product);return [p?.Nombre,p?.SKU,p?.Código].join(" ").toLowerCase().includes(scan.toLowerCase())}).map(l=><div key={l.product}><p><b>{name(d,l.product)}</b> · {l.counted===null?"Sin registrar":"Contadas: "+l.counted}{active.state!=="Captura"&&l.expected!==undefined?" · sistema: "+l.expected+" · diferencia: "+(l.counted-l.expected):""}</p>
 {active.state==="Captura"&&active.actor===me.Usuario&&<form className="inventory-form" onSubmit={submit("recordCount26",active.id,a=>({...a,Producto:l.product}))}><Field name="Contado" type="number" min="0" max="1000000" step="1" defaultValue={l.counted??""}/><label>Lote del ajuste (opcional)<input name="Lote" defaultValue={l.lot}/></label><label>Vencimiento (entrada)<input name="Vence" type="date" defaultValue={l.expiry}/></label><button disabled={busy}>Guardar recuento</button></form>}</div>)}
 {active.state==="Captura"&&active.actor===me.Usuario&&<button disabled={busy||active.lines.some(l=>l.counted===null)} onClick={()=>send({k:"stock",op:"submitCount26",id:active.id,data:{}})}>Enviar sesión a revisión</button>}
 {["Captura","Pendiente"].includes(active.state)&&active.actor!==me.Usuario&&right("stock","approveCount")&&<form className="inventory-form" onSubmit={submit("reviewCount26",active.id)}><Choice name="Decisión" items={(active.state==="Pendiente"?["Aprobada","Rechazada"]:["Rechazada"]).map(x=>[x,x])}/><Field name="Motivo" minLength={10}/><button disabled={busy}>Registrar decisión independiente</button></form>}</>}
 </details>}
 {admin&&<>
 <details><summary>Política de lote obligatorio</summary><form className="inventory-form" onSubmit={submit("lotPolicy26")}><Choice name="Producto" items={items(d)}/><Choice name="Obligatorio" items={[["Sí","Sí"],["No","No"]]}/><Field name="Motivo"/><button disabled={busy}>Guardar política</button></form><p>Exigencia para nuevas entradas; no inventa lotes anteriores.</p></details>
 <details><summary>Cuarentena de partidas</summary><form className="inventory-form" onSubmit={submit("holdLot26",undefined,a=>{const l=lots[Number(lotRef)];return {...a,Producto:lotProduct,Almacén:l?.Almacén,Lote:l?.Lote,Vence:l?.Vencimiento};})}>
 <Choice name="Producto" items={items(d)} value={lotProduct} onChange={e=>{setLotProduct(e.target.value);setLotRef("")}}/><Choice name="Partida" items={lots.map((l,i)=>[String(i),name(d,l.Almacén)+" · "+(l.Lote||"Sin lote")+" · "+(l.Vencimiento||"Sin fecha")+" · "+l.Cantidad+(l.Cuarentena?" · cuarentena":"")])} value={lotRef} onChange={e=>setLotRef(e.target.value)}/><Field name="Motivo"/><button disabled={busy||lotRef===""}>Poner en cuarentena</button></form>
 {(d.Cuarentenas26||[]).map(h=><div key={h.id}><p>{name(d,h.product)} · {name(d,h.warehouse)} · {h.code||"Sin lote"} · {h.released?"Liberada":"Cuarentena"} · {h.reason}</p>{!h.released&&<form className="inventory-form" onSubmit={submit("releaseLot26",h.id)}><Field name="Motivo" minLength={10}/><button disabled={busy}>Levantar cuarentena</button></form>}</div>)}</details>
 <details><summary>Reposición por almacén y temporada</summary><form className="inventory-form" onSubmit={submit("reorder26")}><Choice name="Producto" items={items(d)}/><Choice name="Almacén" items={warehouses(d)}/><Field name="Desde" type="date" defaultValue={today()}/><Field name="Hasta" type="date" min={today()}/><Field name="Mínimo" type="number" min="0" step="1"/><Field name="Máximo" type="number" min="0" step="1"/><Field name="Plazo" label="Plazo reposición (días)" type="number" min="0" max="365" step="1"/><Field name="Seguridad" label="Stock de seguridad" type="number" min="0" step="1"/><Field name="Motivo"/><button disabled={busy}>Registrar límites</button></form>
 <Table headers={["Producto","Almacén","Vigencia","Mín. / máx.","Plazo","Estado"]} rows={(d.Reposicion26||[]).map(r=>[name(d,r.product),name(d,r.warehouse),r.start+" – "+r.finish,r.minimum+" / "+r.maximum,r.lead,r.revoked?"Revocada":<button key={r.id} disabled={busy} onClick={()=>send({k:"stock",op:"revokeReorder26",id:r.id,data:{}})}>Revocar</button>])}/></details>
 </>}
 </section>;
}
export function InventoryReport26({d,me,right}){
 const [date,setDate]=useState(today),[w,setW]=useState(""),[report,setReport]=useState(null),[error,setError]=useState(""),[family,setFamily]=useState("");
 if(!right("stock","read")||!right("move","read"))return null;
 async function query(e){e.preventDefault();setError("");setReport(null);try{const r=await fetch("/api",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({op:"inventoryReport26",site:me.site,sid:me.sid,data:{Fecha:date,Almacén:w}})});const b=await r.json();if(!r.ok||!b.report)throw Error(b.error||"Informe no disponible");setReport(b.report);}catch(e){setError(e.message);}}
 const rows=(report?.rows||[]).filter(r=>!family||r.family===family);
 const cell=x=>'"'+String(x??"").replace(/^\s*[=+@-]/,"'$&").replaceAll('"','""')+'"';
 const exportReport=()=>{const headers=["Producto","Familia","Físico","Disponible","Rotación unidades","Punto pedido","Sugerencia","Valor PEN","ABC","Advertencia"];const data=rows.map(r=>[r.name,r.family,r.physical,r.available,r.metrics.Rotación,r.reorder,r.proposal,r.value===null?"":r.value/100,r.abc,r.warning?"Revisar historial":r.reservationShortfall?"Reservas sin cobertura: "+r.reservationShortfall:""]);const url=URL.createObjectURL(new Blob(["\uFEFF"+[headers,...data].map(r=>r.map(cell).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="Mena-inventario-"+report.date+".csv";a.click();URL.revokeObjectURL(url);};
 return <section className="inventory-panel"><h3>Informe histórico y reposición</h3><form className="inventory-form" onSubmit={query}><label>Fecha de corte<input type="date" max={today()} value={date} onChange={e=>setDate(e.target.value)} required/></label><Choice name="Almacén" items={warehouses(d)} value={w} onChange={e=>setW(e.target.value)}/><button>Consultar inventario</button></form>{error&&<p role="alert">{error}</p>}
 {report&&<><StockAlerts47 {...{d,report,rows}}/><p>Rotación física: 30 días. ABC por valor de existencias, no por ingresos. Disponibilidad y sugerencias solo al día actual.</p><label>Familia<select value={family} onChange={e=>setFamily(e.target.value)}><option value="">Todas</option>{[...new Set(report.rows.map(r=>r.family).filter(Boolean))].map(f=><option key={f}>{f}</option>)}</select></label>{right("stock","export")&&<button onClick={exportReport}>Exportar informe CSV</button>}
 <Table headers={["Producto","Físico","Disponible","Rotación","Punto pedido","Sugerencia","Vence 30d",...(right("journal","read")?["Valor","ABC"]:[]),"Control"]} rows={rows.map(r=>[r.name,r.physical,r.available??"—",r.metrics.Rotación||"—",r.reorder??"—",r.reorder!==null?r.proposal:"—",r.expiring??"—",...(right("journal","read")?[r.value===null?"—":money(r.value),r.abc||"—"]:[]),r.warning?"Revisar historial":r.reservationShortfall?("Reservas sin cobertura: "+r.reservationShortfall):"OK"])}/></>}
 </section>;
}
export function TransferRequestPanel({d,me,right,send,busy}){
 const [target,setTarget]=useState("");
 if(!right("transfer","interbranch"))return null;
 return <section className="inventory-panel"><h3>Solicitudes de traslado intersede</h3><p>Otro usuario autorizado en destino debe confirmar. No compromete stock hasta la aprobación; contabiliza ambos extremos en una sola operación.</p>
 <form className="inventory-form" onSubmit={e=>{e.preventDefault();send({k:"transfer",op:"requestTransfer26",data:vals(e)});}}>
 <Choice name="Producto" items={items(d)}/><Choice name="Origen" items={warehouses(d)}/><Choice name="SedeDestino" label="Sede de destino" items={(d.SedesInventario||[]).map(s=>[s.id,s.Sede])} value={target} onChange={e=>setTarget(e.target.value)}/><Choice key={target} name="Destino" items={(d.SedesInventario||[]).find(s=>String(s.id)===target)?.Almacenes.map(w=>[w.id,w.Nombre])||[]}/><Field name="Cantidad" type="number" min="1" step="1"/><Field name="Motivo"/><button disabled={busy}>Solicitar traslado</button></form>
 {(d.SolicitudesTraslado26||[]).map(r=><div key={r.id}><p>{r.state} · {r.origin} → {r.destination} · {r.command.Producto} · {r.command.Cantidad} unidades · {r.created} · {r.transfer||""}</p>{r.state==="Pendiente"&&r.destination===me.site&&r.actor!==me.id&&<form className="inventory-form" onSubmit={e=>{e.preventDefault();send({k:"transfer",op:"reviewTransfer26",id:r.id,data:vals(e)});}}><Choice name="Decisión" items={[["Aprobada","Aprobar y recibir"],["Rechazada","Rechazar"]]}/><Field name="Motivo" minLength={10}/><button disabled={busy}>Resolver traslado</button></form>}</div>)}
 </section>;
}
