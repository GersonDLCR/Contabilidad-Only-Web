import {useState} from "react";
import {today,money} from "../lib/catalog.mjs";
export function BcrpPanel({me,right,send,busy}){
 const [day,setDay]=useState(today),[rows,setRows]=useState([]),[previewId,setPreviewId]=useState(""),[error,setError]=useState(""),[waiting,setWaiting]=useState(false);
 if(!right("rates","create"))return null;
 async function preview(e){
  e.preventDefault();setWaiting(true);setRows([]);setError("");
  try{
   const r=await fetch("/api",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({k:"rates",op:"bcrpPreview23",sid:me.sid,site:me.site,data:{Fecha:day}})});
   const b=await r.json();if(!r.ok)throw Error(b.error);setRows(b.rows);setPreviewId(b.previewId);
  }catch(e){setError(e.message);}finally{setWaiting(false);}
 }
 return <section className="inventory-panel"><h3>Consulta BCRPData · tipo de cambio bancario SBS</h3>
 <p>Consulta por fecha y confirma el registro. No sustituye las tasas pactadas ni modifica asientos históricos.</p>
 <form className="inventory-form noPrint" onSubmit={preview}><label>Fecha<input type="date" min="2000-01-01" max={today()} value={day} onChange={e=>{setDay(e.target.value);setRows([]);setError("");}} required/></label><button disabled={waiting||busy}>Consultar BCRPData</button></form>
 {error&&<p role="alert">{error}</p>}
 {rows.length>0&&<><table><thead><tr><th>Fecha</th><th>Tipo</th><th>S/ por USD</th><th>Fuente</th></tr></thead><tbody>{rows.map(r=><tr key={r.Tipo}><td>{r.Fecha}</td><td>{r.Tipo}</td><td>{r.Cambio}</td><td>{r.Fuente}</td></tr>)}</tbody></table><button className="primary noPrint" disabled={busy||waiting} onClick={()=>send({k:"rates",op:"bcrpImport23",data:{Fecha:day,previewId,expected:rows.map(r=>r.Cambio)}})}>Registrar ambas tasas</button></>}
 </section>;
}
export function FxAuditPanel({me,right}){
 const [day,setDay]=useState(today),[result,setResult]=useState(null),[error,setError]=useState(""),[waiting,setWaiting]=useState(false);
 if(!["rates","sale","purchase","expense","journal","pay"].every(k=>right(k,"read")))return null;
 async function query(e){e.preventDefault();setWaiting(true);setError("");setResult(null);try{
  const r=await fetch("/api",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({op:"auditFx23",sid:me.sid,site:me.site,data:{Fecha:day}})});const b=await r.json();if(!r.ok)throw Error(b.error);setResult(b.audit);
 }catch(e){setError(e.message);}finally{setWaiting(false);}}
 return <section className="inventory-panel"><h3>Auxiliar cambiario por fecha de corte</h3>
 <form className="inventory-form noPrint" onSubmit={query}><label>Fecha de corte<input type="date" max={today()} value={day} onChange={e=>{setDay(e.target.value);setResult(null);}} required/></label><button disabled={waiting}>Reconstruir saldos</button></form>
 {error&&<p role="alert">{error}</p>}
 {result&&<><p>{result.day} · {result.rows.length} documentos · {result.rows.filter(x=>x.alert).length} advertencias.</p><p>Banco 10412: USD {(result.bank.amount/100).toFixed(2)} · {money(result.bank.book)} en libros · {result.bank.unclassified} movimientos sin detalle USD.</p><div className="overflow"><table><thead><tr><th>Documento</th><th>Tipo</th><th>Saldo USD</th><th>Saldo PEN</th><th>Control</th></tr></thead><tbody>{result.rows.map(r=><tr key={r.id}><td>{r.id}</td><td>{r.kind}</td><td>{r.usd===null?"—":(r.usd/100).toFixed(2)}</td><td>{r.pen===null?"—":money(r.pen)}</td><td>{r.alert||"Reconstruido"}</td></tr>)}</tbody></table></div></>}
 </section>;
}
