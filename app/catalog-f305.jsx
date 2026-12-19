import {useState} from "react";
import {money,today} from "../lib/catalog.mjs";
const tiers=["Público","Mayorista","Convenio"];
const vals=e=>Object.fromEntries(new FormData(e.currentTarget));
const Field=({name,label=name,type="text",...props})=><label>{label}<input name={name} type={type} required {...props}/></label>;
const Choices=({name,label=name,items})=><label>{label}<select required name={name}><option value="">Seleccionar</option>{items.map(x=><option key={x[0]} value={x[0]}>{x[1]}</option>)}</select></label>;
export function CatalogPanel({d,right,send,busy}){
 const [category,setCategory]=useState(""),[material,setMaterial]=useState(""),[family,setFamily]=useState(""),[color,setColor]=useState(""),[active,setActive]=useState("Sí"),[term,setTerm]=useState(""),[selected,setSelected]=useState("");
 const opts=key=>[...new Set(d.prod.map(p=>p[key]).filter(Boolean))].sort();
 const filtered=d.prod.filter(p=>(!category||p.Categoría===category)&&(!material||p.Material===material)&&(!family||p.Familia===family)&&(!color||p.Color===color)&&(!active||p.Activo===active)&&(!term||[p.Nombre,p.SKU,p.Código,p.Variante,p.Tratamiento].join(" ").toLowerCase().includes(term.toLowerCase())));
 const product=d.prod.find(p=>p.id===selected),can=right("prod","manageCatalog")&&right("prod","edit"),products=d.prod.filter(p=>p.Activo!=="No").map(p=>[p.id,p.Nombre+" · "+p.SKU]);
 const submit=(op,id)=>e=>{e.preventDefault();send({k:"prod",op,id,data:vals(e)});};
 const revoke=(op,id)=>e=>{e.preventDefault();send({k:"prod",op,id,data:vals(e)});};
 return <section className="inventory-panel">
 <h3>Catálogo avanzado</h3>
 <div className="fields">
 <label>Buscar<input value={term} onChange={e=>setTerm(e.target.value)} placeholder="Nombre, SKU, variante, tratamiento"/></label>
 {[[category,setCategory,"Categoría"],[material,setMaterial,"Material"],[family,setFamily,"Familia"],[color,setColor,"Color"]].map(([v,set,k])=><label key={k}>{k}<select value={v} onChange={e=>set(e.target.value)}><option value="">Todos</option>{opts(k).map(x=><option key={x}>{x}</option>)}</select></label>)}
 <label>Estado<select value={active} onChange={e=>setActive(e.target.value)}><option value="">Todos</option><option>Sí</option><option>No</option></select></label>
 </div><p role="status">{filtered.length} productos coincidentes</p>
 <label>Producto filtrado<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Selecciona para ver reglas y variantes</option>{filtered.map(p=><option key={p.id} value={p.id}>{p.Nombre} · {p.SKU}</option>)}</select></label>
 {product&&<div><h4>{product.Nombre}</h4><p>{product.Familia||"Sin familia"} · {product.Variante||"Sin variante"} · {product.Material||"Sin material"} · {product.Color||"Sin color"}</p><p>Unidad base: {product.Unidad} · Caja: {product.UnidadesCaja||"—"} · Par: {product.UnidadesPar||"—"}</p>
 {product.Consolidado25&&<p>Consolidado en {product.Consolidado25}; historial conservado.</p>}
 <div className="overflow"><table><thead><tr><th>Regla</th><th>Lista</th><th>Precio</th><th>Vigencia</th><th>Estado</th></tr></thead><tbody>{(product.Reglas25||[]).map(r=><tr key={r.id}><td>{r.kind}</td><td>{r.tier}</td><td>{money(r.price)}</td><td>{r.start} / {r.finish}</td><td>{r.revoked?"Revocada":r.finish<today()?"Vencida":r.start>today()?"Programada":"Vigente"}</td></tr>)}</tbody></table></div>
 {can&&<><details><summary>Historial de configuración</summary>{(product.HistorialCatalogo25||[]).map((r,i)=><details key={i}><summary>{r.stamp} · {r.actor}</summary><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{JSON.stringify(r.detail,null,2)}</pre></details>)}</details>
 {(product.Reglas25||[]).filter(r=>!r.revoked).map(r=><form className="inventory-form" key={r.id} onSubmit={revoke("revokePrice25",r.id)}><Field name="Motivo" label={"Motivo para revocar #"+r.id} minLength={10}/><button disabled={busy}>Revocar regla</button></form>)}
 {!!product.Similares25?.length&&<form className="inventory-form" onSubmit={e=>{e.preventDefault();send({k:"prod",op:"alias25",id:product.id,data:{...vals(e),Confirmar:true}});}}><p>Coincidencias de catálogo. Consolidar solo si el origen no tiene saldo ni reservas y se conserva todo su historial.</p><Choices name="Destino" label="Producto principal" items={products.filter(x=>product.Similares25.includes(x[0]))}/><Field name="Motivo" minLength={10}/><label><input type="checkbox" required/> Confirmo la revisión de stock, costos y documentos</label><button disabled={busy}>Consolidar sin mover historial</button></form>}
 </>}
 </div>}
 {can&&<><details><summary>Crear precio programado o promoción</summary><form className="inventory-form" onSubmit={submit("price25")}><Choices name="Producto" items={products}/><Choices name="Tipo" items={["Lista","Promoción"].map(x=>[x,x])}/><Choices name="Lista" items={[...tiers,"Todas"].map(x=>[x,x])}/><Field name="Precio" label="Precio PEN por unidad base" type="number" min=".01" step=".01"/><Field name="Desde" type="date" defaultValue={today()}/><Field name="Hasta" type="date" min={today()}/><Field name="Motivo"/><button disabled={busy}>Registrar regla</button></form></details>
 {right("pac","read")&&right("pac","edit")&&<details><summary>Convenios contractuales</summary><form className="inventory-form" onSubmit={submit("contract25")}><Choices name="Cliente" items={d.pac.filter(p=>p.Estado==="Activo").map(p=>[p.id,p.Nombre+" · "+p.id])}/><Choices name="Lista" items={tiers.map(x=>[x,x])}/><Field name="Prioridad" type="number" min="1" max="100" defaultValue="10"/><Field name="Desde" type="date" defaultValue={today()}/><Field name="Hasta" type="date" min={today()}/><Field name="Motivo" label="Referencia del convenio"/><button disabled={busy}>Registrar convenio</button></form>
 {(d.Contratos25||[]).map(c=><div key={c.id}><p>{d.pac.find(p=>p.id===c.person)?.Nombre||c.person} · {c.tier} · prioridad {c.priority} · {c.start} / {c.finish} · {c.revoked?"Revocado":"Registrado"}</p>{!c.revoked&&<form className="inventory-form" onSubmit={revoke("revokeContract25",c.id)}><Field name="Motivo" minLength={10}/><button disabled={busy}>Revocar convenio</button></form>}</div>)}</details>}
 </>}
 </section>;
}
