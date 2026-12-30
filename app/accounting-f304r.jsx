import {useState} from "react";
import {today,money} from "../lib/catalog.mjs";
export const approvalDemoKey=me=>"mena-approval-demo24:"+me.id+":"+me.site;
export const recoveryKey=me=>"mena-recovery24:"+me.id+":"+me.site;
export function RecoveryPanel({me}){
 const [feedback,setFeedback]=useState("");
 async function checkPending(){
  try{
   const key=recoveryKey(me),record=JSON.parse(sessionStorage.getItem(key)||"null");
   if(!record){setFeedback("No hay solicitudes interrumpidas guardadas en esta pestaña.");return;}
   const r=await fetch("/api",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({op:"requestStatus24",sid:me.sid,site:me.site,data:{requestId:record.requestId}})});
   const b=await r.json();if(!r.ok)throw Error(b.error);
   if(b.committed){sessionStorage.removeItem(key);setFeedback("La solicitud fue registrada. Recarga para ver los cambios; no la repitas.");}
   else setFeedback("No consta confirmación. Reabre el formulario y reproduce exactamente la operación para reutilizar su identificador. No hagas otra operación hasta resolverla.");
  }catch(e){setFeedback(e.message);}
 }
 return <details className="noPrint"><summary>Recuperar solicitud interrumpida</summary><button type="button" onClick={checkPending}>Comprobar última solicitud</button>{feedback&&<p role="status">{feedback}</p>}</details>;
}
export function ApprovalPanel({d,me,right,send,busy}){
 const [demo,setDemo]=useState(()=>typeof window!=="undefined"&&sessionStorage.getItem(approvalDemoKey(me))==="1");
 if(!right("journal","read"))return null;
 const mandatory=me.approvalRequired||me.Rol==="Asistente contable";
 return <section className="inventory-panel"><h3>Aprobación independiente</h3><p>{mandatory?"Este perfil o modo de operación exige revisión por otro usuario para las operaciones sujetas a aprobación.":"En modo capacitación puedes activar el circuito de dos usuarios en esta pestaña."}</p>
 {!mandatory&&<label><input type="checkbox" checked={demo} onChange={e=>{setDemo(e.target.checked);sessionStorage.setItem(approvalDemoKey(me),e.target.checked?"1":"0");}}/> Solicitar aprobación en lugar de contabilizar directamente (demo)</label>}
 {(d.Aprobaciones24||[]).map(a=><div key={a.id}><p><b>{a.command.k} · {a.command.op}</b> · {a.state} · {a.created} · solicitante {a.proposer} {a.reviewer&&" · revisor "+a.reviewer}</p><details><summary>Datos propuestos</summary><pre>{JSON.stringify(a.command.data,null,2)}</pre></details>{a.reason&&<p>{a.reason}</p>}
 {a.state==="Pendiente"&&a.proposer!==me.id&&right("journal","manageAdvanced")&&<form className="inventory-form" onSubmit={e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget));send({op:"approve24",data:{...data,id:a.id}});}}><label>Decisión<select name="decision"><option>Aprobada</option><option>Rechazada</option></select></label><label>Motivo<input name="reason" required minLength={10} maxLength={250}/></label><button disabled={busy}>Registrar decisión</button></form>}</div>)}
 </section>;
}
export function LedgerPanel({me,right}){
 const [day,setDay]=useState(today),[result,setResult]=useState(null),[error,setError]=useState(""),[filter,setFilter]=useState("");
 if(!right("journal","read")||!right("treasury","read"))return null;
 async function query(e){e.preventDefault();setError("");setResult(null);try{const r=await fetch("/api",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({op:"auditLedger24",site:me.site,sid:me.sid,data:{Fecha:day}})});const b=await r.json();if(!r.ok)throw Error(b.error);setResult(b.audit);}catch(e){setError(e.message);}}
 return <section className="inventory-panel"><h3>Auxiliares históricos por cuenta y comprobante</h3><form className="inventory-form" onSubmit={query}><label>Fecha de corte<input type="date" max={today()} value={day} onChange={e=>setDay(e.target.value)} required/></label><button>Reconstruir</button></form>{error&&<p role="alert">{error}</p>}{result&&<><p>Corte {result.day} · {result.missing} asientos sin comprobante identificado · {result.banks.unresolved.length} movimientos USD sin asignación individual.</p><h4>Cuentas bancarias USD</h4><ul>{result.banks.accounts.map(a=><li key={a.id}>{a.name} · USD {(a.amount/100).toFixed(2)} · {money(a.book)}</li>)}</ul><label>Filtrar por cuenta<input value={filter} onChange={e=>setFilter(e.target.value)} /></label><div className="overflow"><table><thead><tr><th>Cuenta</th><th>Comprobante / operación</th><th>Debe</th><th>Haber</th><th>Saldo</th></tr></thead><tbody>{result.rows.filter(x=>x.account.startsWith(filter)).map(x=><tr key={x.account+"|"+x.source}><td>{x.account}</td><td>{x.source}</td><td>{money(x.debit)}</td><td>{money(x.credit)}</td><td>{money(x.balance)}</td></tr>)}</tbody></table></div></>}</section>;
}
