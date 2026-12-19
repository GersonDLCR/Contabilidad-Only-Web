import {useEffect,useRef,useState} from 'react';
async function request37(me,action,data={},signal){
 const response=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'sire37',k:'sire',action,sid:me.sid,site:me.site,data}),cache:'no-store',signal});
 const result=await response.json();if(!response.ok||result.error)throw Error(result.error||'No se pudo consultar SIRE.');return result;
}
export function SireLive37({me,ruc,month,kind,onFile,onClear}){
 const [connection,setConnection]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[files,setFiles]=useState([]),[selected,setSelected]=useState(0);
 const active=useRef({generation:0,controller:null,channel:null}),form=useRef(null);
 useEffect(()=>{
  const holder=active.current;
  const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('mena-sire37-'+me.sid):null;holder.channel=channel;
  if(channel)channel.onmessage=()=>{holder.generation++;holder.controller?.abort();setConnection(null);setFiles([]);setBusy(false);onClear();};
  const disconnect=()=>{holder.generation++;holder.controller?.abort();channel?.postMessage('closed');void fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'sire37',k:'sire',action:'disconnect',sid:me.sid,site:me.site}),keepalive:true}).catch(()=>{});};
  window.addEventListener('pagehide',disconnect);
  return ()=>{disconnect();channel?.close();holder.channel=null;window.removeEventListener('pagehide',disconnect);};
 },[me.sid,me.site,onClear]);
 useEffect(()=>{
  if(!connection?.expires)return;
  const timer=setTimeout(()=>{active.current.generation++;active.current.controller?.abort();setConnection(null);setFiles([]);setBusy(false);onClear();},Math.max(0,connection.expires-Date.now()));
  return ()=>clearTimeout(timer);
 },[connection?.expires,onClear]);
 useEffect(()=>{
  if(!connection?.connected)return;
  let done=false;
  const check=async()=>{try{const status=await request37(me,'status');if(done||status.connected)return;}catch{if(done)return;}
   active.current.generation++;active.current.controller?.abort();setConnection(null);setFiles([]);setBusy(false);onClear();};
  const id=setInterval(check,5000);return ()=>{done=true;clearInterval(id);};
 },[connection?.connected,me,onClear]);
 async function act(action,data={}){
  if(busy&&action!=='disconnect')return;
  if(action==='disconnect'){active.current.controller?.abort();active.current.channel?.postMessage('closed');setConnection(null);setFiles([]);onClear();}
  const holder=active.current,seq=++holder.generation,controller=new AbortController();holder.controller=controller;
  setError('');setBusy(true);
  try{const result=await request37(me,action,data,controller.signal);if(seq!==holder.generation)return;
    setConnection(result);if(result.files){setFiles(result.files);setSelected(0);}else if(action==='proposal'||action==='disconnect')setFiles([]);
    if(!result.connected)onClear();
  }catch(e){if(seq===holder.generation){setError(e.message);if(action==='connect'||action==='disconnect'){setConnection(null);setFiles([]);onClear();}else{try{const status=await request37(me,'status',{},controller.signal);if(seq===holder.generation&&!status.connected){setConnection(null);setFiles([]);onClear();}}catch{if(seq===holder.generation){setConnection(null);setFiles([]);onClear();}}}}}
  finally{if(seq===holder.generation)setBusy(false);}
 }
 function login(e){e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget));e.currentTarget.reset();void act('connect',data);}
 if(!ruc||!me?.sid)return null;
 return <section className="inventory-panel noPrint"><h3>Conexión directa SUNAT · consulta</h3>
 <p>RUC {ruc}. Utiliza las credenciales de API habilitadas para MIGE RCE y RVIE – SIRE (Desktop). La conexión va directamente a SUNAT, no a un proveedor privado. No se guardan las credenciales. La sesión dura como máximo 10 minutos; salir de esta vista la cierra.</p>
 {!connection?.connected?<form ref={form} className="inventory-form" onSubmit={login} autoComplete="off">
 <label>Client ID<input required name="clientId" autoComplete="off" maxLength="100"/></label><label>Client Secret<input required name="clientSecret" type="password" autoComplete="new-password" maxLength="512"/></label><label>Usuario SOL (sin RUC)<input required name="user" autoComplete="off" maxLength="80"/></label><label>Clave SOL<input required name="password" type="password" autoComplete="new-password" maxLength="256"/></label><button className="primary" disabled={busy}>Conectar SUNAT</button></form>:
 <><p>Sesión SUNAT abierta temporalmente. No se presentan ni modifican registros.</p><div className="tools"><button className="primary" disabled={busy||connection.job?.state==='pending'} onClick={()=>{onClear();act('proposal',{kind,period:month});}}>Solicitar propuesta {kind} {month}</button><button disabled={busy||!connection.job} onClick={()=>act('poll')}>Consultar ticket</button><button onClick={()=>act('disconnect')}>Desconectar SUNAT y borrar consulta</button></div>
 {connection.job&&<><p>Ticket {connection.job.ticket} · {connection.job.kind} · {connection.job.period} · {connection.job.state==='ready'?'Archivos disponibles':'Pendiente'}</p>{connection.job.files.map(f=><button key={f.index} disabled={busy} onClick={()=>act('file',{index:f.index})}>Leer ZIP: {f.name}</button>)}</>}
 {files.length>0&&<><label>Parte descomprimida<select value={selected} onChange={e=>setSelected(Number(e.target.value))}>{files.map((f,i)=><option key={i} value={i}>{f.name}</option>)}</select></label><button disabled={busy||connection.job?.kind!==kind||connection.job?.period!==month} onClick={()=>onFile(files[selected].text)}>Abrir en conciliador temporal</button><details><summary>Vista previa del texto (primeras 3 líneas)</summary><pre style={{overflow:'auto'}}>{files[selected]?.text.split(/\r?\n/).slice(0,3).join('\n').slice(0,5000)}</pre></details><p>Se leen las partes individualmente. Verifica columnas y titular antes de comparar; no se generan asientos.</p></>}
 </>}
 {busy&&<p role="status">Consultando SUNAT…</p>}{error&&<p role="alert">{error}</p>}
 </section>;
}
