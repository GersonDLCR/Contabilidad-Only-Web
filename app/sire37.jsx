import {useEffect,useRef,useState} from 'react';
async function request37(me,action,data={},signal,binding){
 const response=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'sire37',k:'sire',action,sid:me.sid,site:me.site,data,binding}),cache:'no-store',signal});
 const result=await response.json();if(!response.ok||result.error)throw Error(result.error||'No se pudo consultar SIRE.');return result;
}
export function SireLive37({me,ruc,month:initialMonth,kind:initialKind,onFile,onClear,isolated=false}){
 const [connection,setConnection]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[files,setFiles]=useState([]),[selected,setSelected]=useState(0),[periods,setPeriods]=useState(null),[summaryType,setSummaryType]=useState("1"),[summary,setSummary]=useState(null),[inconsistencies,setInconsistencies]=useState(null),[partPage,setPartPage]=useState(0);
 const [book,setBook]=useState(initialKind),[period,setPeriod]=useState(initialMonth);
 const kind=isolated?book:initialKind,month=isolated?period:initialMonth;
 const active=useRef({generation:0,controller:null,channel:null,binding:null}),form=useRef(null);
 useEffect(()=>{
  const holder=active.current;holder.binding=crypto.randomUUID();const binding=holder.binding;
  const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('mena-sire37-'+me.sid):null;holder.channel=channel;
  if(channel)channel.onmessage=()=>{holder.generation++;holder.controller?.abort();setConnection(null);setFiles([]);setPeriods(null);setSummary(null);setInconsistencies(null);setBusy(false);onClear();};
  const disconnect=(clear=true)=>{holder.generation++;holder.controller?.abort();if(clear===true||typeof clear==="object"){setConnection(null);setFiles([]);setPeriods(null);setSummary(null);setInconsistencies(null);setBusy(false);onClear();}if(!isolated)channel?.postMessage('closed');void fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'sire37',k:'sire',action:'disconnect',sid:me.sid,site:me.site,binding}),keepalive:true}).catch(()=>{});};
  window.addEventListener('pagehide',disconnect);
  const onRestore=e=>{if(e.persisted)disconnect();};window.addEventListener('pageshow',onRestore);
  return ()=>{disconnect(false);channel?.close();holder.channel=null;window.removeEventListener('pagehide',disconnect);window.removeEventListener('pageshow',onRestore);};
 },[me.sid,me.site,onClear,isolated]);
 useEffect(()=>{
  if(!connection?.expires)return;
  const timer=setTimeout(()=>{active.current.generation++;active.current.controller?.abort();setConnection(null);setFiles([]);setPeriods(null);setSummary(null);setInconsistencies(null);setBusy(false);onClear();},Math.max(0,connection.expires-Date.now()));
  return ()=>clearTimeout(timer);
 },[connection?.expires,onClear]);
 useEffect(()=>{
  if(!connection?.connected)return;
  let done=false;
  const check=async()=>{try{const status=await request37(me,'status',{},undefined,active.current.binding);if(done||status.connected)return;}catch{if(done)return;}
   active.current.generation++;active.current.controller?.abort();setConnection(null);setFiles([]);setPeriods(null);setSummary(null);setInconsistencies(null);setBusy(false);onClear();};
  const id=setInterval(check,5000);return ()=>{done=true;clearInterval(id);};
 },[connection?.connected,me,onClear]);
 async function act(action,data={}){
  if(busy&&action!=='disconnect')return;
  if(action==='disconnect'){active.current.controller?.abort();if(!isolated)active.current.channel?.postMessage('closed');setConnection(null);setFiles([]);setPeriods(null);setSummary(null);setInconsistencies(null);onClear();}
  const holder=active.current,seq=++holder.generation,controller=new AbortController();holder.controller=controller;
  setError('');setBusy(true);
  try{const result=await request37(me,action,data,controller.signal,holder.binding);if(seq!==holder.generation)return;
    setConnection(result);if(result.files){setFiles(result.files);setSelected(0);setPartPage(0);setSummary(result.summary||null);}else if(action==='proposal'||action==='disconnect'||action==='summary'){setFiles([]);setSummary(null);}
    if(result.periods){if(isolated&&result.verifiedBook)setBook(result.verifiedBook);setPeriods(result.periods);if(isolated&&result.periods.length&&!result.periods.some(p=>p.period===month))setPeriod(result.periods[0].period);}if(result.inconsistencies)setInconsistencies(result.inconsistencies);
    if(!result.connected)onClear();
    if(action==='connect'&&isolated&&result.connected&&!result.periods){
      try{const first=await request37(me,'periods',{kind},controller.signal,holder.binding);if(seq===holder.generation){setConnection(first);setPeriods(first.periods);if(first.periods?.length&&!first.periods.some(p=>p.period===month))setPeriod(first.periods[0].period);}}
      catch(e){if(seq===holder.generation)setError('Autenticación aceptada. No se pudieron leer los periodos: '+e.message);}
    }
  }catch(e){if(seq===holder.generation){setError(e.message);if(action==='connect'||action==='disconnect'){setConnection(null);setFiles([]);setPeriods(null);setSummary(null);setInconsistencies(null);onClear();}else{try{const status=await request37(me,'status',{},controller.signal,holder.binding);if(seq===holder.generation&&!status.connected){setConnection(null);setFiles([]);setPeriods(null);setSummary(null);setInconsistencies(null);onClear();}}catch{if(seq===holder.generation){setConnection(null);setFiles([]);setPeriods(null);setSummary(null);setInconsistencies(null);onClear();}}}}}
  finally{if(seq===holder.generation)setBusy(false);}
 }
 function login(e){e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget));data.confirmed=data.confirmed==="on";e.currentTarget.reset();if(isolated)active.current.channel?.postMessage('closed');void act('connect',data);}
 if((!ruc&&!isolated)||!me?.sid)return null;
 return <section className="inventory-panel noPrint"><h3>{isolated?"Iniciar sesión en SUNAT — SIRE":"Conexión directa SUNAT · consulta"}</h3>
 <p>{isolated?"Consulta real aislada del entorno ficticio. Ingresa el RUC y las credenciales API y SOL del mismo contribuyente autorizado.": "RUC "+ruc+"."} Utiliza las credenciales de API habilitadas para MIGE RCE y RVIE – SIRE (Desktop). La conexión va directamente a SUNAT, no a un proveedor privado. No uses credenciales de terceros; sólo las de un usuario autorizado. No se guardan en Mena las credenciales. La sesión dura como máximo 10 minutos; salir de esta vista la cierra.</p>
 {!connection?.connected?<form ref={form} className="inventory-form" onSubmit={login} autoComplete="off">
 {isolated&&<label>RUC del contribuyente<input name="ruc" placeholder="11 dígitos" inputMode="numeric" pattern="[0-9]{11}" maxLength="11" required autoComplete="off"/></label>}<label>Client ID<input required name="clientId" autoComplete="off" maxLength="100"/></label><label>Client Secret<input required name="clientSecret" type="password" autoComplete="new-password" maxLength="512"/></label><label>Usuario SOL (sin RUC)<input required name="user" autoComplete="off" maxLength="80"/></label><label>Clave SOL<input required name="password" type="password" autoComplete="new-password" maxLength="256"/></label>{isolated&&<label className="payer"><input name="confirmed" type="checkbox" required/> Autorizo consultar mi RUC a través del servidor temporal. No utilizaré estos datos en las operaciones ficticias.</label>}<button className="primary" disabled={busy}>Conectar SUNAT</button></form>:
 <><p>Sesión SUNAT abierta temporalmente{connection.ruc?" · RUC "+connection.ruc:""}. No se presentan ni modifican registros. {isolated&&"La consulta de periodos de compras se intenta al iniciar sesión."}</p>{isolated&&<div className="inventory-form"><label>Libro<select value={book} disabled={busy} onChange={e=>{setBook(e.target.value);setPeriods(null);setFiles([]);setSummary(null);setInconsistencies(null);setSummaryType("1");}}><option>RCE</option><option>RVIE</option></select></label><label>Periodo de consulta<input type="month" min="2023-01" max={new Date().toISOString().slice(0,7)} value={period} disabled={busy} onChange={e=>{setPeriod(e.target.value);setFiles([]);setSummary(null);setInconsistencies(null);}}/></label></div>}<div className="tools"><button className="primary" disabled={busy||connection.job?.state==='pending'} onClick={()=>{onClear();act('proposal',{kind,period:month});}}>Solicitar propuesta {kind} {month}</button><button disabled={busy||!connection.job} onClick={()=>act('poll')}>Consultar ticket</button><button onClick={()=>act('disconnect')}>Desconectar SUNAT y borrar consulta</button></div>
 <div className="tools"><button disabled={busy} onClick={()=>act('periods',{kind})}>Consultar periodos habilitados {kind}</button>
 <label>Resumen<select value={summaryType} onChange={e=>setSummaryType(e.target.value)}>{[["1","Propuesta"],["2","Preliminar"],["3","No incluidos / excluidos"],["4","Registro"],["5","Preliminar registrado"],["6","Ajustes posteriores"],...(kind==="RCE"?[["7","No domiciliados"]]:[])].map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
 <button disabled={busy} onClick={()=>{setFiles([]);setSummary(null);onClear();act('summary',{kind,period:month,type:summaryType});}}>Consultar resumen</button>
 {<button disabled={busy||Number(summaryType)>(kind==="RCE"?6:4)} onClick={()=>{setInconsistencies(null);act('inconsistencies',{kind,period:month,type:summaryType});}}>Consultar inconsistencias {kind}</button>}</div>
 {periods&&<details open><summary>Periodos habilitados ({periods.length})</summary><div className="overflow"><table><thead><tr><th>Periodo</th><th>Código</th><th>Estado SUNAT</th></tr></thead><tbody>{periods.map(r=><tr key={r.period}><td>{isolated?<button type="button" disabled={busy} onClick={()=>{setPeriod(r.period);setFiles([]);setSummary(null);setInconsistencies(null);}}>{r.period}</button>:r.period}</td><td>{r.code}</td><td>{r.state}</td></tr>)}</tbody></table></div></details>}
 {inconsistencies&&<details open><summary>Resumen de inconsistencias {kind}</summary><div className="overflow"><table><thead><tr><th>Concepto</th><th>Total</th><th>Rel. fiscal %</th><th>No rel. fiscal %</th><th>Sin validaciones %</th></tr></thead><tbody>{Object.entries(inconsistencies).map(([k,v])=><tr key={k}><td>{k}</td><td>{v.total}</td><td>{v.porcentajeRelFiscal}</td><td>{v.porcentajeNoRelFiscal}</td><td>{v.porcentajeSinValidaciones}</td></tr>)}</tbody></table></div></details>}
 {connection.job&&<><p>Ticket {connection.job.ticket} · {connection.job.kind} · {connection.job.period} · {connection.job.state==='ready'?'Archivos disponibles':'Pendiente'}</p>{connection.job.files.map(f=><button key={f.index} disabled={busy} onClick={()=>act('file',{index:f.index})}>Leer ZIP: {f.name}</button>)}</>}
 {files.length>0&&<><label>Parte descomprimida<select value={selected} onChange={e=>{setSelected(Number(e.target.value));setPartPage(0);}}>{files.map((f,i)=><option key={i} value={i}>{f.name}</option>)}</select></label>{!isolated&&!summary&&<button disabled={busy||connection.job?.kind!==kind||connection.job?.period!==month} onClick={()=>onFile(files[selected].text)}>Abrir en conciliador temporal</button>}
 <details open><summary>{summary?"Resumen oficial":"Texto de propuesta"} · vista temporal</summary><p>Bloque {partPage+1} de {Math.max(1,Math.ceil(files[selected].text.length/12000))}</p><pre style={{overflow:'auto',maxHeight:420}}>{files[selected].text.slice(partPage*12000,(partPage+1)*12000)}</pre><div className="tools"><button type="button" disabled={partPage===0} onClick={()=>setPartPage(p=>p-1)}>Anterior</button><button type="button" disabled={(partPage+1)*12000>=files[selected].text.length} onClick={()=>setPartPage(p=>p+1)}>Siguiente</button></div></details><p>{isolated?"Sin traslado al registro ficticio.":"Se leen las partes individualmente. Verifica columnas y titular antes de comparar; no se generan asientos."}</p></>}
 </>}
 {busy&&<p role="status">Consultando SUNAT…</p>}{error&&<p role="alert">{error} {error.includes("AUTH-")&&"Comparte únicamente el código de diagnóstico, sin credenciales, token ni capturas del formulario."}</p>}
 </section>;
}
