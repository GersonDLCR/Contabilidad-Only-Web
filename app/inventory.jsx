"use client";
import {useState} from "react";
const cash=n=>new Intl.NumberFormat("es-PE",{style:"currency",currency:"PEN"}).format(n/100);
const title=(d,id)=>d.prod.find(p=>p.id===id)?.Nombre||d.AlmacenesInventario?.find(w=>w.id===id)?.Nombre||id;
function Grid({columns,rows}){
 return <div className="overflow"><table><thead><tr>{columns.map(c=><th key={c} scope="col">{c}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div>;
}
export function StockDetail({d,r}){
 const local=r.ExistenciasLocales||[];
 return <section className="inventory-detail"><h3>Existencias por almacén</h3>
 <Grid columns={["Almacén","Físico","Reservado","Utilizable","Disponible"]} rows={local.map(w=>[title(d,w.Almacén),w.Físico,w.Reservado,w.Utilizable,w.Disponible])}/>
 <h3>Partidas y vencimientos</h3><p>Las unidades anteriores a la migración se muestran sin lote documentado.</p>
 {r.Partidas?.length?<Grid columns={["Almacén","Lote","Vencimiento","Cantidad","Disponibilidad"]} rows={r.Partidas.map(l=>[title(d,l.Almacén),l.Lote||"Sin lote documentado",l.Vencimiento||"Sin fecha",l.Cantidad,l.Cuarentena?"Cuarentena":"Sin cuarentena"])}/>:<p>Sin existencias por partida.</p>}
 {r.Valorizaciones?.length>0&&<><h3>Últimas valorizaciones locales</h3><Grid columns={["Fecha","Almacén","Referencia","Tipo","Unidades","Costo unitario","Saldo valorizado"]} rows={r.Valorizaciones.map(v=>[v.Fecha,title(d,v.Almacén),v.Referencia,v.Tipo,v.Cantidad,cash(v.Costo),cash(v.Valor)])}/></>}
 </section>;
}
export function CountPanel({d,right,send,busy}){
 const [show,setShow]=useState(false),[product,setProduct]=useState(""),[warehouse,setWarehouse]=useState(""),[selected,setSelected]=useState(null);
 const counts=d.Conteos||[],physical=d.prod.find(p=>p.id===product)?.ExistenciasLocales?.find(w=>w.Almacén===warehouse)?.Físico??0;
 if(!right("stock","count"))return null;
 const submit=e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget));send({k:"stock",op:"count",data});};
 return <section className="inventory-panel"><div className="inventory-heading"><h3>Conteos físicos</h3><button type="button" className="primary" onClick={()=>setShow(v=>!v)}>{show?"Ocultar formulario":"Registrar conteo"}</button></div>
 {show&&<form onSubmit={submit} className="inventory-form">
 <label>Producto<select name="Producto" required value={product} onChange={e=>setProduct(e.target.value)}><option value="">Seleccionar…</option>{d.prod.filter(p=>p.Categoría!=="Servicio").map(p=><option key={p.id} value={p.id}>{p.Nombre} · {p.SKU}</option>)}</select></label>
 <label>Almacén<select name="Almacén" required value={warehouse} onChange={e=>setWarehouse(e.target.value)}><option value="">Seleccionar…</option>{(d.AlmacenesInventario||[]).map(w=><option key={w.id} value={w.id}>{w.Nombre}</option>)}</select></label>
 <label>Unidades contadas<input name="Contado" type="number" min="0" max="1000000" step="1" required/></label>
 <label>Motivo<input name="Motivo" minLength="5" maxLength="200" required/></label>
 {product&&warehouse&&<p>Existencia registrada: <b>{physical}</b> unidades. Registrar no modifica el stock.</p>}
 <button className="primary" disabled={busy}>Enviar a aprobación</button>
 </form>}
 {counts.length?<Grid columns={["Producto","Almacén","Sistema","Conteo","Diferencia","Estado","Acción"]} rows={counts.map(c=>[title(d,c.product),title(d,c.warehouse),c.expected,c.counted,c.counted-c.expected,c.decision,<button type="button" key={c.id} onClick={()=>setSelected(selected===c.id?null:c.id)}>Ver #{c.id}</button>])}/>:<p>Sin conteos registrados.</p>}
 {counts.filter(c=>c.id===selected).map(c=><div key={c.id} className="inventory-review"><p><b>Conteo #{c.id}</b> · {c.day} · {c.actor}: {c.note}</p>{c.reviewer&&<p>{c.reviewer} · {c.reviewed} · {c.reason} · {c.adjustment||"Sin ajuste"}</p>}
 {c.decision==="Pendiente"&&right("stock","approveCount")&&<form className="inventory-form" onSubmit={e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget));send({k:"stock",op:e.nativeEvent.submitter.value,id:String(c.id),data});}}>
 <label>Motivo de decisión<input name="Motivo" required minLength="5" maxLength="200"/></label><label>Lote para el ajuste (opcional)<input name="LotePartida" maxLength="100"/></label><label>Vencimiento de partida (entrada)<input name="VencePartida" type="date"/></label>
 <div className="tools"><button disabled={busy} value="approveCount" className="primary">Aprobar y ajustar</button><button disabled={busy} value="rejectCount">Rechazar</button></div></form>}</div>)}
 </section>;
}
export function BranchPanel({d,me,right,send,busy}){
 const [show,setShow]=useState(false),[target,setTarget]=useState("");
 if(!right("transfer","interbranch"))return null;
 const destinations=d.SedesInventario||[];
 return <section className="inventory-panel"><div className="inventory-heading"><h3>Traslados entre sucursales</h3><button type="button" className="primary" disabled={!destinations.length} onClick={()=>setShow(v=>!v)}>{show?"Ocultar formulario":"Nuevo traslado entre sedes"}</button></div>
 {!destinations.length&&<p>Crea otra sede de la misma empresa y su catálogo de destino para habilitar traslados.</p>}
 {show&&<form className="inventory-form" onSubmit={e=>{e.preventDefault();send({k:"transfer",op:"interbranch",data:Object.fromEntries(new FormData(e.currentTarget))});}}>
 <label>Producto de origen<select name="Producto" required><option value="">Seleccionar…</option>{d.prod.filter(p=>p.Categoría!=="Servicio"&&p.Activo!=="No").map(p=><option key={p.id} value={p.id}>{p.Nombre} · {p.SKU}</option>)}</select></label>
 <label>Almacén de origen<select name="Origen" required><option value="">Seleccionar…</option>{d.warehouse.map(w=><option key={w.id} value={w.id}>{w.Nombre}</option>)}</select></label>
 <label>Sede de destino<select name="SedeDestino" required value={target} onChange={e=>setTarget(e.target.value)}><option value="">Seleccionar…</option>{destinations.map(s=><option key={s.id} value={s.id}>{s.Sede}</option>)}</select></label>
 <label>Almacén de destino<select key={target} name="Destino" required><option value="">Seleccionar…</option>{destinations.find(s=>String(s.id)===target)?.Almacenes.map(w=><option key={w.id} value={w.id}>{w.Nombre}</option>)}</select></label>
 <label>Unidades base<input name="Cantidad" type="number" required min="1" max="1000000" step="1"/></label><label>Motivo<input name="Motivo" required minLength="5" maxLength="200"/></label>
 <p>El destino debe tener un producto activo con el mismo SKU, categoría y unidad base. Se contabilizan salida y entrada en una sola operación.</p><button disabled={busy} className="primary">Confirmar traslado</button></form>}
 {d.TrasladosSedes?.length>0&&<Grid columns={["Fecha","Dirección","SKU","Unidades",...(right("journal","read")?["Valor transferido"]:[]),"Referencia"]} rows={d.TrasladosSedes.map(t=>[t.day,t.origin===me.site?"Salida → "+(me.places.find(p=>p.id===t.destination)?.Sede||t.destination):"Entrada ← "+(me.places.find(p=>p.id===t.origin)?.Sede||t.origin),t.sku,t.quantity,...(right("journal","read")?[cash(t.value)]:[]),t.id])}/>}
 </section>;
}
export function MovementLots({r}){
 return r.Partidas?.length>0?<section><h3>Partidas del movimiento</h3><Grid columns={["Lote","Vencimiento","Unidades"]} rows={r.Partidas.map(l=>[l.code||"Sin lote documentado",l.expiry||"Sin fecha",l.q])}/></section>:null;
}
