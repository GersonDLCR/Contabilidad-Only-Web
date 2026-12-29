"use client";
import {useState} from "react";
import {Delivery47,PurchaseBoard47} from "./logistics47.jsx";
import {statement29} from "../lib/supplier-statement29.mjs";
import {today} from "../lib/catalog.mjs";
const cash=n=>new Intl.NumberFormat("es-PE",{style:"currency",currency:"PEN"}).format((n||0)/100);
const label=(d,k,id)=>d[k]?.find(x=>x.id===id)?.Nombre||id;
const warehouseName=(d,id)=>d.AlmacenesInventario?.find(w=>w.id===id)?.Nombre||label(d,"warehouse",id);
const vendors=d=>d.vendor||[];
const products=d=>d.prod.filter(p=>p.Categoría!=="Servicio"&&p.Activo!=="No");
const blank=()=>({UnidadCompra:"Base",Producto:"",Cantidad:1,Precio:"",Almacén:"",LotePartida:"",VencePartida:"",Partidas28:"",Series27:""});
const values=e=>Object.fromEntries(new FormData(e.currentTarget));
const good=(right,op)=>right("purchase",op);
function Grid({columns,rows,empty="No hay registros."}){
 return rows.length?<div className="overflow"><table><thead><tr>{columns.map(c=><th key={c} scope="col">{c}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div>:<p>{empty}</p>;
}
function VendorSelect({d,name="Proveedor",required=true,children}){
 return <select name={name} required={required}><option value="">Seleccionar…</option>{vendors(d).map(v=><option key={v.id} value={v.id}>{v.Nombre} {v.Documento&&"· "+v.Documento}</option>)}{children}</select>;
}
function LinesEditor({d,ls,set,mode,order,currency="PEN"}){
 const update=(i,key,value)=>set(ls.map((l,j)=>j===i?{...l,[key]:value}:l));
 return <div className="purchase-lines">
 {ls.map((l,i)=><fieldset key={i}><legend>{order?label(d,"prod",l.Producto):"Línea "+(i+1)}</legend><div className="purchase-fields">
 {!order&&<label>Producto<select required value={l.Producto} onChange={e=>update(i,"Producto",e.target.value)}><option value="">Seleccionar…</option>{products(d).map(p=><option key={p.id} value={p.id} disabled={ls.some((x,j)=>j!==i&&x.Producto===p.id)}>{p.Nombre} · {p.SKU}</option>)}</select></label>}
 <label>Cantidad {order&&"(máx. "+l.max+")"}<input required type="number" min={order?0:1} max={order?l.max:1000000} step="1" value={l.Cantidad} onChange={e=>update(i,"Cantidad",e.target.value)}/></label>
 {mode==="receive"&&<>
 {!order&&<label>Presentación comercial<select value={l.UnidadCompra||"Base"} onChange={e=>update(i,"UnidadCompra",e.target.value)}><option>Base</option>{d.prod.find(p=>p.id===l.Producto)?.UnidadesCaja>0&&<option>Caja</option>}{d.prod.find(p=>p.id===l.Producto)?.UnidadesPar>0&&<option>Par</option>}</select></label>}<label>Precio bruto por presentación ({currency})<input required type="number" min=".01" max="1000000" step=".01" value={l.Precio} readOnly={!!order} onChange={e=>update(i,"Precio",e.target.value)}/></label>
 <label>Almacén<select required={!order||Number(l.Cantidad)>0} value={l.Almacén} onChange={e=>update(i,"Almacén",e.target.value)}><option value="">Seleccionar…</option>{(d.AlmacenesInventario||d.warehouse).map(w=><option key={w.id} value={w.id}>{w.Nombre}</option>)}</select></label>
 {d.prod.find(p=>p.id===l.Producto)?.Seriado27?<label>Series individuales (separadas por punto y coma)<textarea value={l.Series27} onChange={e=>update(i,"Series27",e.target.value)} required={Number(l.Cantidad)>0}/></label>:<><label>Lote (opcional)<input value={l.LotePartida} maxLength="100" onChange={e=>update(i,"LotePartida",e.target.value)}/></label><label>Varias partidas (alternativa al lote individual)<textarea value={l.Partidas28} onChange={e=>update(i,"Partidas28",e.target.value)} placeholder="LOTE-A|2027-12-31|3" /><small>Una por línea: lote|vencimiento (opcional)|unidades base</small></label></>}
 <label>Vencimiento lote<input type="date" value={l.VencePartida} onChange={e=>update(i,"VencePartida",e.target.value)}/></label>
 </>}
 </div>{!order&&ls.length>1&&<button type="button" onClick={()=>set(ls.filter((_,j)=>j!==i))}>Eliminar línea {i+1}</button>}</fieldset>)}
 {!order&&ls.length<40&&<button type="button" onClick={()=>set([...ls,blank()])}>+ Agregar línea</button>}
 </div>;
}
function RequestForm({d,send,busy,r}){
 const [ls,set]=useState(()=>r?r.detail.map(l=>({...blank(),Producto:l.product,Cantidad:l.quantity})):[blank()]);
 return <form className="purchase-form" onSubmit={e=>{e.preventDefault();send({k:"purchase",op:r?"reviseRequest29":"request15",id:r?.id,data:{...values(e),Lineas:ls}});}}>
 <label>Motivo de solicitud<input name="Motivo" required minLength="5" maxLength="200" placeholder="Reposición, pedido especial…" defaultValue={r?.note}/></label>
 {r&&<label>Motivo de revisión<input name="MotivoRevision" required minLength="5" maxLength="200"/></label>}<LinesEditor {...{d,ls,set}} mode="request"/><button className="primary" disabled={busy}>{r?"Guardar revisión":"Registrar solicitud"}</button></form>;
}
function OfferForm({d,r,send,busy}){
 return <form className="purchase-form" onSubmit={e=>{e.preventDefault();const data=values(e);data.Lineas=r.detail.map((l,i)=>({Producto:l.product,Cantidad:l.quantity,Precio:data["Precio"+i]}));send({k:"purchase",op:"offer15",id:r.id,data});}}>
 <div className="purchase-fields"><label>Proveedor<VendorSelect d={d}/></label><label>Referencia de cotización<input name="Referencia" required maxLength="100"/></label><label>Válida hasta<input name="Vence" type="date" required min={today()} defaultValue={today()}/></label><label>Plazo de pago en días<input name="Plazo" type="number" min="0" max="365" defaultValue="0" required/></label></div>
 <div className="purchase-fields">{r.detail.map((l,i)=><label key={l.product}>{label(d,"prod",l.product)} · {l.quantity} u. · precio bruto S/<input name={"Precio"+i} required min=".01" type="number" step=".01"/></label>)}</div>
 <label>Motivo de revisión (obligatorio si proveedor ya cotizó)<input name="MotivoRevision" maxLength="200"/></label><button disabled={busy} className="primary">Guardar cotización</button></form>;
}
function Requests({d,right,send,busy,openReceipt,initialRequest}){
 const [active,setActive]=useState(initialRequest||""),[newRequest,setNew]=useState(false),[revision,setRevision]=useState(false);
 const requests=d.SolicitudesCompra||[],orders=d.OrdenesCompra||[],r=requests.find(x=>String(x.id)===active);
 const order=orders.find(o=>o.request===r?.id);
 const total=o=>r.detail.reduce((n,l)=>n+(o.detail.find(x=>x.product===l.product)?.price||0)*l.quantity,0);
 return <div className="purchase-layout"><div className="inventory-heading"><h3>Solicitudes y cotizaciones</h3>{good(right,"requestPurchase")&&<button type="button" className="primary" onClick={()=>setNew(!newRequest)}>{newRequest?"Cerrar formulario":"Nueva solicitud"}</button>}</div>
 {good(right,"approvePurchase")&&<details><summary>Política de aprobación por importe</summary><p>Umbral vigente: {d.PoliticaCompra29?.threshold?cash(d.PoliticaCompra29.threshold):"Desactivado"}. Las compras desde el umbral requieren orden autorizada por una cuenta distinta.</p><form className="inventory-form" onSubmit={e=>{e.preventDefault();send({k:"purchase",op:"policyPurchase29",data:values(e)});}}><label>Umbral PEN (0 desactiva)<input name="Umbral" type="number" min="0" max="1000000" step=".01" required defaultValue={(d.PoliticaCompra29?.threshold||0)/100}/></label><label>Motivo obligatorio<input name="Motivo" required minLength="5" maxLength="200"/></label><button disabled={busy}>Registrar nueva política</button></form></details>}
 {newRequest&&<RequestForm {...{d,send,busy}}/>}
 <Grid columns={["Solicitud","Motivo","Fecha","Estado","Orden","Detalle"]} rows={requests.map(r=>["SOL-"+r.id,r.note,r.day,r.status,orders.find(o=>o.request===r.id)?.status||"—",<button key={r.id} onClick={()=>setActive(String(r.id))}>Ver SOL-{r.id}</button>])}/>
 {r&&<div className="purchase-card" key={r.id}><h3>Solicitud SOL-{r.id}</h3><p>{r.actor} · {r.day} · {r.status}</p>
 <Grid columns={["Producto","Cantidad"]} rows={r.detail.map(l=>[label(d,"prod",l.product),l.quantity])}/>
 {["Pendiente","Rechazada"].includes(r.status)&&good(right,"requestPurchase")&&<><button type="button" onClick={()=>setRevision(!revision)}>{revision?"Cerrar revisión":"Revisar solicitud propia"}</button>{revision&&<RequestForm key={r.id} {...{d,send,busy,r}}/>}</>}
 {r.revisions29?.length>0&&<Grid columns={["Versión anterior","Fecha","Motivo","Detalle anterior"]} rows={r.revisions29.map(x=>[x.revision,x.day,x.reason,JSON.parse(x.snapshot).detail.map(l=>label(d,"prod",l.product)+": "+l.quantity).join("; ")])}/>}
 {r.reviewer&&<p>Decisión: {r.reviewer} · {r.reviewed} · {r.reason}</p>}
 {r.status==="Pendiente"&&good(right,"approvePurchase")&&<form className="inventory-form" onSubmit={e=>{e.preventDefault();send({k:"purchase",op:e.nativeEvent.submitter?.value||"approveRequest15",id:r.id,data:values(e)});}}><label>Motivo de decisión<input name="Motivo" minLength="5" maxLength="200" required/></label><div className="tools"><button value="approveRequest15" className="primary" disabled={busy}>Aprobar solicitud</button><button value="rejectRequest15" disabled={busy}>Rechazar</button></div></form>}
 {r.status==="Aprobada"&&<>
 <h4>Comparativo de cotizaciones</h4>
 <Grid columns={["Proveedor","Cotización","Vigente hasta","Plazo","Total bruto","Selección"]} rows={[...r.offers].sort((a,b)=>total(a)-total(b)).map(o=>[label(d,"vendor",o.vendor),o.reference,o.expiry,o.days+" días",cash(total(o)),!order&&good(right,"approvePurchase")&&o.expiry>=today()?<form key={o.id} className="purchase-inline" onSubmit={e=>{e.preventDefault();send({k:"purchase",op:"order15",id:o.id,data:values(e)});}}><label><span className="sr-only">Motivo de seleccionar {o.reference}</span><input name="Motivo" minLength="5" maxLength="200" placeholder="Motivo de selección" required/></label><button className="primary" disabled={busy}>Emitir orden</button></form>:order?.offer===o.id?"Seleccionada":"—"] )}/>
 {r.offers.length>0&&<Grid columns={["Proveedor","Producto","Precio unitario bruto"]} rows={r.offers.flatMap(o=>o.detail.map(l=>[label(d,"vendor",o.vendor),label(d,"prod",l.product),cash(l.price)]))}/>}
 {r.offers.some(o=>o.revisions28?.length)&&<><h4>Historial de cotizaciones anteriores</h4><Grid columns={["Proveedor","Versión anterior","Motivo","Fecha","Actor","Total anterior"]} rows={r.offers.flatMap(o=>(o.revisions28||[]).map(v=>[label(d,"vendor",o.vendor),JSON.parse(v.snapshot).reference,v.reason,v.day,v.actor,cash(total(JSON.parse(v.snapshot)))]))}/></>}{!order&&good(right,"requestPurchase")&&<><h4>Registrar o revisar oferta de proveedor</h4><OfferForm {...{d,r,send,busy}}/></>}
 </>}
 {order&&<><h4>Orden OC-{order.id} · {order.status}</h4><p>{label(d,"vendor",order.vendor)} · {order.days} días de plazo de pago · {order.note}</p><Delivery47 {...{d,order,right,send,busy}}/>
 <Grid columns={["Producto","Pedido","Recibido","Pendiente","Precio unitario"]} rows={order.detail.map(l=>[label(d,"prod",l.product),l.quantity,l.received,l.pending,cash(l.price)])}/>
 {order.cancelled&&<p>Cancelación: {order.cancelled}</p>}{order.closure&&<p>Cierre de pendiente: {order.closure.reason} · {order.closure.actor} · {order.closure.day}</p>}
 {["Emitida","Parcial"].includes(order.status)&&good(right,"create")&&<button className="primary" onClick={()=>openReceipt(String(order.id))}>Recibir orden OC-{order.id}</button>}
 {order.status==="Emitida"&&good(right,"approvePurchase")&&<form className="purchase-inline" onSubmit={e=>{e.preventDefault();send({k:"purchase",op:"cancelOrder15",id:order.id,data:values(e)});}}><label>Motivo de cancelación<input name="Motivo" required minLength="5" maxLength="150"/></label><button disabled={busy}>Cancelar orden sin recepciones</button></form>}
 {order.status==="Parcial"&&good(right,"approvePurchase")&&<form className="purchase-inline" onSubmit={e=>{e.preventDefault();send({k:"purchase",op:"cancelOrder15",id:order.id,data:{...values(e),CierreParcial:"Sí"}});}}><label>Motivo de cierre parcial<input name="Motivo" required minLength="5" maxLength="200"/></label><button disabled={busy}>Cerrar saldo pendiente</button></form>}{order.receipts.length>0&&<p>Recepciones: {order.receipts.join(" · ")}</p>}</>}
 </div>}
 </div>;
}
function ReceiveForm({d,order,send,busy,right}){
 const [ls,set]=useState(()=>order?order.detail.filter(l=>l.pending>0).map(l=>({...blank(),Producto:l.product,Cantidad:l.pending,max:l.pending,Precio:(l.price/100).toFixed(2),Almacén:d.principal})): [{...blank(),Almacén:d.principal}]);
 const [extra,setExtra]=useState("0"),[tipo,setTipo]=useState("Referencia interna"),[currency,setCurrency]=useState("PEN"),[date,setDate]=useState(today());
 const total=ls.reduce((n,l)=>n+Number(l.Cantidad||0)*Math.round(Number(l.Precio||0)*100),0)+Math.round(Number(extra||0)*100);
 return <form className="purchase-form" onSubmit={e=>{e.preventDefault();const data={...values(e),Orden:order?.id||"",Lineas:ls.filter(l=>Number(l.Cantidad)>0),Recargo:extra};send({k:"purchase",op:"receive15",data});}}>
 <div className="purchase-fields">{order?<p>Proveedor de la orden: <strong>{label(d,"vendor",order.vendor)}</strong> · plazo de {order.days} días</p>:<label>Proveedor<VendorSelect d={d}/></label>}
 <label>Tipo de documento<select name="TipoDocumento" value={tipo} onChange={e=>setTipo(e.target.value)}><option>Referencia interna</option><option>Factura</option></select></label>
 <label>{tipo==="Factura"?"Serie y correlativo":"Referencia de compra"}<input name="Factura" placeholder={tipo==="Factura"?"F001-123":"COMP-001"} maxLength="100" required/></label>
 <label>Fecha de recepción<input type="date" name="Fecha" value={date} onChange={e=>setDate(e.target.value)} min={order?.day} max={today()} required/></label>
 {!order&&<label>Vencimiento del saldo<input type="date" name="Vence" defaultValue={today()} required/></label>}</div>
 {!order&&<div className="purchase-fields"><label>Moneda<select name="Moneda" value={currency} onChange={e=>setCurrency(e.target.value)}><option>PEN</option><option>USD</option></select></label>{currency==="USD"&&<><label>Tipo de cambio de la fecha<select name="TasaId" required><option value="">Seleccionar…</option>{(d.rates||[]).filter(r=>r.Fecha===date).map(r=><option key={r.id} value={r.rateId}>{r.Cambio} · {r.Fuente}</option>)}</select></label><label>Cuenta USD (si pago por transferencia)<select name="CuentaBancoUSD"><option value="">Sin cuenta individual (solo demo)</option>{(d.Bancos16||[]).filter(b=>b.currency==="USD").map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label></>}</div>}
 <div className="purchase-fields"><label>Guía / remisión (opcional)<input name="Guia" maxLength="100"/></label><label>Observación de recepción e inspección<input name="Inspeccion" maxLength="300"/></label>{right("stock","manageInventory26")&&<label>Inspección de calidad<select name="CuarentenaRecepcion29"><option>No</option><option>Sí</option></select><small>Sí bloquea toda partida identificada (también unidades anteriores del mismo lote). Liberar en inventario.</small></label>}<label>Número de cuotas<input name="Cuotas" type="number" min="1" max="36" defaultValue="1" required/></label><label>Intervalo entre cuotas (días)<input name="IntervaloCuotas" type="number" min="1" max="365" defaultValue="30" required/></label><label>Cuotas personalizadas en PEN (opcional)<textarea name="CuotasPersonalizadas" placeholder="2027-01-15|150.25" /><small>Una fecha|importe por línea; sustituye cuotas iguales. Primera fecha = vencimiento, suma = total en libros.</small></label></div><LinesEditor {...{d,ls,set,order,currency}} mode="receive"/>
 <div className="purchase-fields"><label>Recargo bruto de la misma factura ({currency})<input type="number" step=".01" min="0" value={extra} onChange={e=>setExtra(e.target.value)}/></label><label>Concepto del recargo<input name="MotivoRecargo" required={Number(extra)>0} minLength="5" maxLength="200"/></label>
 <label>Distribución de recargo<select name="Prorrateo"><option>Valor</option><option>Unidades</option></select></label>{good(right,"pay")&&currency==="PEN"&&<label>Cuenta bancaria PEN (transferencia)<select name="CuentaBancoPEN"><option value="">Sin asignación automática</option>{(d.CuentasPEN30||[]).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}{good(right,"pay")&&<label>Pago inicial por transferencia ({currency})<input name="Transferencia" type="number" min="0" step=".01" defaultValue="0"/></label>}</div>
 <p>{tipo==="Factura"?"Factura nacional gravada: IGV 18 % incluido en el total; verificación formal local.":"Referencia interna: el total se incorpora al costo sin reconocer crédito fiscal."}</p><div className="inventory-heading"><strong>Total estimado: {currency==="USD"? "US$ "+(total/100).toFixed(2):cash(total)}</strong><button disabled={busy||!ls.some(l=>Number(l.Cantidad)>0)} className="primary">Registrar recepción</button></div>
 </form>;
}
function Statement({d,right}){
 const [supplier,setSupplier]=useState(""),[cutoff,setCutoff]=useState(today());
 const p=d.purchase.filter(x=>!supplier||x.Proveedor===supplier);
 const credits=(d.CreditosProveedor||[]).filter(x=>(!supplier||x.vendor===supplier)&&x.day<=cutoff).map(c=>({...c,available:c.amount-(d.AplicacionesProveedor||[]).filter(a=>a.credit===c.id&&a.day<=cutoff).reduce((n,a)=>n+a.amount,0)-(d.ReembolsosProveedor29||[]).filter(a=>a.credit===c.id&&a.day<=cutoff).reduce((n,a)=>n+a.amount,0)}));
 const history=Array.isArray(d.MovimientosProveedor29)?statement29(p,d.MovimientosProveedor29,cutoff):p.map(x=>({id:x.id,reconciled:false,balance:cutoff===today()?x.Saldo:null,movements:[]}));
 const items=history.map(h=>{const x=p.find(x=>x.id===h.id),applied=h.movements.filter(m=>m.kind!=="Pago").reduce((n,m)=>n+m.amount,0);
  return [label(d,"vendor",x.Proveedor),x.Factura,x.Fecha,x.Moneda||"PEN",x.Total,h.reconciled?h.settled-applied:null,h.reconciled?applied:null,h.balance];
 });
 const movements=history.flatMap(h=>h.movements.map(m=>[p.find(x=>x.id===h.id)?.Factura,m.day,m.kind,m.reference,m.amount]));
 const csv=()=>{
  const quote=v=>'"'+String(v??"").replace(/^[\s]*[=+@-]/,m=>"'"+m).replaceAll('"','""')+'"';
  const data=[["Proveedor","Documento","Fecha","Moneda origen","Original PEN","Liquidado en libros PEN","Créditos aplicados PEN","Saldo PEN"],...items.map(row=>row.map((v,i)=>i>=4?(v===null?"Sin evidencia":(v/100).toFixed(2)):v)),[],["Proveedor","Origen crédito","Referencia","Fecha","Importe PEN","Disponible PEN"],...credits.map(c=>[label(d,"vendor",c.vendor),c.kind,c.reference,c.day,(c.amount/100).toFixed(2),(c.available/100).toFixed(2)]),[],["Documento","Fecha","Tipo","Referencia","Importe PEN"],...movements.map(m=>m.map((v,i)=>i===4?(v/100).toFixed(2):v))].map(r=>r.map(quote).join(";")).join("\r\n");
  const url=URL.createObjectURL(new Blob(["\uFEFF",data],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="Mena_estado_proveedor_"+cutoff+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 return <div className="purchase-layout"><div className="inventory-heading"><h3>Estado de cuenta por proveedor</h3>{good(right,"export")&&<button type="button" onClick={csv}>Exportar CSV</button>}</div><label>Proveedor<select value={supplier} onChange={e=>setSupplier(e.target.value)}><option value="">Todos</option>{vendors(d).map(v=><option key={v.id} value={v.id}>{v.Nombre}</option>)}</select></label><label>Fecha de corte<input type="date" value={cutoff} max={today()} onChange={e=>setCutoff(e.target.value||today())}/></label><p>Saldo documental en PEN de la sede activa a la fecha de corte. Documentos sin conciliación histórica suficiente no muestran saldo reconstruido.</p><Grid columns={["Proveedor","Documento","Fecha","Moneda original","Original PEN","Liquidado PEN","Créditos aplicados","Saldo PEN"]} rows={items.map(r=>r.map((v,i)=>i>=4?(v===null?"Sin evidencia":cash(v)):v))}/><h4>Movimientos hasta el corte</h4><Grid columns={["Documento","Fecha","Tipo","Referencia","Importe PEN"]} rows={movements.map(m=>m.map((v,i)=>i===4?cash(v):v))}/><h4>Créditos disponibles (separados de deuda)</h4><Grid columns={["Proveedor","Origen","Referencia","Fecha","Importe","Disponible"]} rows={credits.map(c=>[label(d,"vendor",c.vendor),c.kind,c.reference,c.day,cash(c.amount),cash(c.available)])}/></div>;
}
function Credits({d,right,send,busy}){
 const [selected,setSelected]=useState("");
 const credits=d.CreditosProveedor||[],c=credits.find(x=>x.id===selected);
 return <div className="purchase-layout"><h3>Anticipos y créditos del proveedor</h3>
 {good(right,"supplierCredit")&&good(right,"pay")&&<form className="inventory-form" onSubmit={e=>{e.preventDefault();send({k:"purchase",op:"advance15",data:values(e)});}}><label>Proveedor<VendorSelect d={d}/></label><label>Operación bancaria (referencia)<input name="Referencia" required minLength="3" maxLength="100"/></label><label>Anticipo transferido (S/)<input name="Importe" type="number" min=".01" step=".01" required/></label><label>Cuenta bancaria PEN<select name="CuentaBancoPEN"><option value="">Sin asignación automática</option>{(d.CuentasPEN30||[]).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label><button className="primary" disabled={busy}>Registrar anticipo</button></form>}
 <Grid columns={["Proveedor","Origen","Referencia","Fecha","Importe inicial","Disponible","Acción"]} rows={credits.map(x=>[label(d,"vendor",x.vendor),x.kind,x.reference,x.day,cash(x.amount),cash(x.available),x.available>0&&good(right,"supplierCredit")&&good(right,"pay")?<button key={x.id} onClick={()=>setSelected(x.id)}>Aplicar saldo</button>:"—"])}/>
 {c&&c.available>0&&<form key={c.id} className="inventory-form" onSubmit={e=>{e.preventDefault();send({k:"purchase",op:"applyCredit15",id:c.id,data:values(e)});}}><label>Compra del mismo proveedor<select name="Compra" required><option value="">Seleccionar…</option>{d.purchase.filter(p=>p.Proveedor===c.vendor&&p.Saldo>0&&p.Moneda!=="USD").map(p=><option key={p.id} value={p.id}>{p.Factura} · saldo {cash(p.Saldo)}</option>)}</select></label><label>Importe a aplicar (S/)<input name="Importe" type="number" min=".01" max={c.available/100} step=".01" required/></label><button disabled={busy} className="primary">Aplicar crédito</button></form>}
 {c&&c.available>0&&good(right,"supplierCredit")&&good(right,"pay")&&right("treasury","read")&&<form className="inventory-form" onSubmit={e=>{e.preventDefault();send({k:"purchase",op:"refundCredit29",id:c.id,data:values(e)});}}><h4>Registrar reembolso bancario recibido del proveedor</h4><label>Cuenta PEN<select name="Cuenta" required><option value="">Seleccionar…</option>{(d.Bancos16||[]).filter(b=>b.currency==="PEN").map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label><label>Referencia bancaria<input name="Referencia" required minLength="3" maxLength="100"/></label><label>Importe recibido<input name="Importe" type="number" min=".01" max={c.available/100} step=".01" required/></label><label>Motivo<input name="Motivo" required minLength="5" maxLength="200"/></label><button disabled={busy}>Registrar reembolso</button></form>}
 <h4>Reembolsos registrados</h4><Grid columns={["Fecha","Referencia","Importe","Motivo"]} rows={(d.ReembolsosProveedor29||[]).map(a=>[a.day,a.reference,cash(a.amount),a.reason||"—"])}/>
 <h4>Aplicaciones registradas</h4><Grid columns={["Fecha","Compra","Crédito","Importe","Usuario"]} rows={(d.AplicacionesProveedor||[]).map(a=>[a.day,d.purchase.find(p=>p.id===a.purchase)?.Factura||a.purchase,credits.find(c=>c.id===a.credit)?.reference||a.credit,cash(a.amount),a.actor])}/></div>;
}
export function DebtPanel({d,view,vendorId=""}){
 const [supplier,setSupplier]=useState(vendorId);
 const rows=d.purchase.filter(p=>p.Saldo>0&&(!supplier||p.Proveedor===supplier)).flatMap(p=>(p.Cuotas28||[{seq:1,day:p.Vence,amount:p.Total,balance:p.Saldo}]).filter(c=>c.balance>0).map(c=>({...p,seq:c.seq,Vence:c.day,Total:c.amount,Saldo:c.balance})));
 const days=p=>Math.floor((Date.parse(today())-Date.parse(p.Vence))/86400000);
 const sum=(a)=>a.reduce((n,p)=>n+p.Saldo,0);
 const buckets=[["Por vencer",sum(rows.filter(p=>days(p)<=0))],["1–30 días",sum(rows.filter(p=>days(p)>0&&days(p)<=30))],["31–60 días",sum(rows.filter(p=>days(p)>30&&days(p)<=60))],["Más de 60 días",sum(rows.filter(p=>days(p)>60))]];
 const credit=(d.CreditosProveedor||[]).filter(c=>!supplier||c.vendor===supplier).reduce((n,c)=>n+c.available,0);
 return <section className="purchase-layout"><div className="inventory-heading"><h3>Antigüedad de deuda en PEN</h3>{!vendorId&&<label>Proveedor<select value={supplier} onChange={e=>setSupplier(e.target.value)}><option value="">Todos</option>{vendors(d).map(v=><option key={v.id} value={v.id}>{v.Nombre}</option>)}</select></label>}</div>
 <div className="purchase-buckets">{[["Saldo pendiente",sum(rows)],...buckets,["Crédito disponible separado",credit]].map(([name,n])=><div key={name}><small>{name}</small><strong>{cash(n)}</strong></div>)}</div>
 <Grid columns={["Proveedor","Compra","Vencimiento","Días de atraso","Original (PEN)","Saldo (PEN)","Detalle"]} rows={rows.sort((a,b)=>a.Vence.localeCompare(b.Vence)).map(p=>[label(d,"vendor",p.Proveedor),p.Factura+" · cuota "+p.seq,p.Vence,Math.max(0,days(p)),cash(p.Total),cash(p.Saldo),<button key={p.id+"-"+p.seq} onClick={()=>view("purchase",d.purchase.find(a=>a.id===p.id))}>Ver compra</button>])}/></section>;
}
export function PurchasesPanel({d,right,send,busy,view}){
 const [tab,setTab]=useState(()=>Array.isArray(d.OrdenesCompra)?"board":"requests"),[selected,setSelected]=useState(""),[request,setRequest]=useState("");
 const orders=d.OrdenesCompra||[],order=orders.find(o=>String(o.id)===selected);
 const tabs=[...(Array.isArray(d.OrdenesCompra)?[["board","Centro de trabajo"]]:[]),["requests","Solicitudes y órdenes"],...(good(right,"create")?[["receive","Recepción multilínea"]]:[]),["credits","Anticipos y créditos"],["debt","Deuda por vencer"],["statement","Estado de cuenta"]];
 return <section className="inventory-panel purchase-panel"><nav className="tools purchase-tabs" aria-label="Gestión de compras">{tabs.map(([id,t])=><button className={tab===id?"primary":""} type="button" key={id} aria-pressed={tab===id} onClick={()=>setTab(id)}>{t}</button>)}</nav>
 {tab==="board"&&<PurchaseBoard47 {...{d,right}} openRequest={id=>{setRequest(String(id));setTab("requests");}} openReceipt={id=>{setSelected(String(id));setTab("receive");}}/>}
 {tab==="requests"&&<Requests key={request} initialRequest={request} {...{d,right,send,busy}} openReceipt={id=>{setSelected(id);setTab("receive");}}/>}
 {tab==="receive"&&<div className="purchase-layout"><h3>Recepción con comprobante</h3><label>Orden de compra (opcional)<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Compra directa sin orden</option>{orders.filter(o=>["Emitida","Parcial"].includes(o.status)).map(o=><option value={o.id} key={o.id}>OC-{o.id} · {label(d,"vendor",o.vendor)} · {o.status}</option>)}</select></label>
 {order&&!["Emitida","Parcial"].includes(order.status)?<p>Esta orden ya fue atendida o cancelada. Selecciona otra orden.</p>:<ReceiveForm key={selected+(order?.detail.map(l=>l.pending).join("-")||"")} {...{d,order,send,busy,right}}/>}</div>}
 {tab==="credits"&&<Credits {...{d,right,send,busy}}/>}
 {tab==="debt"&&<DebtPanel {...{d,view}}/>}{tab==="statement"&&<Statement {...{d,right}}/>}
 </section>;
}
function MultiReturn({receipt,r,d,send,busy}){
 const [ls,set]=useState([{Producto:"",Partida28:"",Cantidad:1},{Producto:"",Partida28:"",Cantidad:1}]);
 function change(i,k,v){set(ls.map((l,j)=>i===j?{...l,[k]:v,...(k==="Producto"?{Partida28:""}:{})}:l));}
 return <details><summary>Nota de crédito con varias partidas o productos</summary><form className="purchase-form" onSubmit={e=>{e.preventDefault();send({k:"purchase",op:"returnMulti29",id:r.id,data:{...values(e),Lineas:ls}});}}>
 {ls.map((l,i)=>{const row=receipt.lines.find(x=>x.product===l.Producto);return <fieldset key={i}><legend>Devolución {i+1}</legend><div className="purchase-fields"><label>Producto<select value={l.Producto} required onChange={e=>change(i,"Producto",e.target.value)}><option value="">Seleccionar…</option>{receipt.lines.filter(x=>x.quantity>x.returned).map(x=><option key={x.product} value={x.product}>{label(d,"prod",x.product)}</option>)}</select></label>{row?.parts28?.length>1&&<label>Partida<select value={l.Partida28} required onChange={e=>change(i,"Partida28",e.target.value)}><option value="">Seleccionar…</option>{row.parts28.filter(x=>x.quantity>x.returned).map(x=><option key={x.part} value={x.part}>{x.lot||"Sin lote"} · {x.quantity-x.returned}</option>)}</select></label>}<label>Cantidad<input type="number" min="1" required value={l.Cantidad} onChange={e=>change(i,"Cantidad",e.target.value)}/></label>{ls.length>2&&<button type="button" onClick={()=>set(ls.filter((_,j)=>i!==j))}>Eliminar línea</button>}</div></fieldset>;})}
 {ls.length<40&&<button type="button" onClick={()=>set([...ls,{Producto:"",Partida28:"",Cantidad:1}])}>Agregar devolución</button>}
 <label>Referencia única de nota<input name="Referencia" required maxLength="100"/></label><label>Motivo<input name="Motivo" minLength="5" maxLength="200" required/></label><button className="primary" disabled={busy}>Registrar nota multilínea</button></form></details>;
}
export function PurchaseDetail({d,r,right,send,busy}){
 const [show,setShow]=useState(false),[product,setProduct]=useState("");
 const receipt=r.Recepción,notes=r.NotasCredito||[],applications=r.CreditosAplicados||[];
 const applied=notes.reduce((n,x)=>n+x.applied,0)+applications.reduce((n,x)=>n+x.amount,0);
 const openLine=receipt?.lines.find(l=>l.product===product);
 return <section className="purchase-layout">
 {receipt&&<><h3>Recepción {r.Factura}</h3><p>{receipt.kind} · {receipt.purchase_order&&"OC-"+receipt.purchase_order+" · "}Recargo distribuido: {cash(receipt.extra)} {receipt.extra_note&&" · "+receipt.extra_note}</p>
 <Grid columns={["Producto","Almacén","Cantidad","Devuelto","Lote","Precio bruto/u.","Recargo","Base","Total"]} rows={receipt.lines.map(l=>[label(d,"prod",l.product)+(l.unit29?" · "+l.unit29.quantity+" "+l.unit29.unit+" × "+l.unit29.factor:""),warehouseName(d,l.warehouse),l.quantity,l.returned,l.lot||"Sin lote",cash(l.price),cash(l.extra),cash(l.base),cash(l.gross)])}/>{receipt.meta28&&<p>Guía: {receipt.meta28.guide||"No indicada"} · Inspección: {receipt.meta28.inspection||"Sin observaciones"} · Prorrateo: {receipt.meta28.allocation}</p>}<Grid columns={["Producto","Partida / serie","Vencimiento","Unidades","Devueltas"]} rows={receipt.lines.flatMap(l=>(l.parts28||[]).map(p=>[label(d,"prod",l.product),p.lot||"Sin lote",p.expiry||"—",p.quantity,p.returned]))}/></>}
 <h3>Desglose del saldo</h3><div className="purchase-buckets">{[["Original en PEN",r.Total],["Pagado en libros",r.Total-r.Saldo-applied],["Créditos aplicados",applied],["Saldo en PEN",r.Saldo]].map(([k,v])=><div key={k}><small>{k}</small><strong>{cash(v)}</strong></div>)}</div>
 {r.Cuotas28?.length>0&&<><h4>Cronograma contractual (aplicación FIFO)</h4><Grid columns={["Cuota","Vencimiento","Importe","Saldo"]} rows={r.Cuotas28.map(c=>[c.seq,c.day,cash(c.amount),cash(c.balance)])}/></>}{notes.length>0&&<><h4>Notas de crédito</h4><Grid columns={["Referencia","Fecha","Producto","Cantidad","Importe","Reduce deuda","Crédito a favor"]} rows={notes.map(n=>[n.reference,n.day,label(d,"prod",n.product),n.quantity,cash(n.gross),cash(n.applied),cash(n.remaining)])}/></>}
 {applications.length>0&&<><h4>Aplicaciones de anticipo / crédito</h4><Grid columns={["Fecha","Referencia","Importe"]} rows={applications.map(a=>[a.day,(d.CreditosProveedor||[]).find(c=>c.id===a.credit)?.reference||a.credit,cash(a.amount)])}/></>}
 {r.Moneda!=="USD"&&receipt&&receipt.lines.some(l=>l.quantity>l.returned)&&good(right,"returnPurchase")&&<button type="button" onClick={()=>setShow(!show)}>{show?"Cerrar devolución":"Registrar devolución y nota de crédito"}</button>}
 {r.Moneda!=="USD"&&receipt&&receipt.lines.some(l=>l.quantity>l.returned)&&good(right,"returnPurchase")&&<MultiReturn {...{receipt,r,d,send,busy}}/>}
 {show&&<form className="inventory-form" onSubmit={e=>{e.preventDefault();send({k:"purchase",op:"return15",id:r.id,data:values(e)});}}>
 <label>Producto devuelto<select name="Producto" value={product} onChange={e=>setProduct(e.target.value)} required><option value="">Seleccionar…</option>{receipt.lines.filter(l=>l.quantity>l.returned).map(l=><option key={l.product} value={l.product}>{label(d,"prod",l.product)} · lote {l.lot||"sin lote"}</option>)}</select></label>
 {openLine?.parts28?.length>1&&<label>Partida original<select name="Partida28" required key={product}><option value="">Seleccionar…</option>{openLine.parts28.filter(p=>p.quantity>p.returned).map(p=><option key={p.part} value={p.part}>{p.lot||"Sin lote"} · {p.quantity-p.returned} disponibles en documento</option>)}</select></label>}<label>Unidades a devolver<input name="Cantidad" type="number" min="1" max={openLine?openLine.quantity-openLine.returned:1} required/></label><label>Referencia de nota de crédito<input name="Referencia" maxLength="100" required/></label><label>Motivo<input name="Motivo" minLength="5" maxLength="200" required/></label><p>Se retirará stock de la partida original. El importe se calcula según el costo de factura documentado, incluido el recargo proporcional.</p><button className="primary" disabled={busy}>Confirmar devolución</button></form>}
 </section>;
}
