import {useCallback,useEffect,useRef,useState} from 'react';
import {Bell,RefreshCw,X,CheckCircle,Clock,ExternalLink} from 'lucide-react';
import {money} from '../lib/catalog.mjs';
const statusFilters=[['active','Activas'],['unread','No leídas'],['urgent','Urgentes'],['snoozed','Pospuestas'],['muted','Silenciadas'],['all','Todas']];
const urgent=a=>a.priority==='Alta'||a.priority==='Crítica';
const reminder={appointment:'Le recordamos que tiene una cita programada. Comuníquese con la óptica para confirmar el horario.',followup:'Le recordamos que tiene un control visual programado. Comuníquese con la óptica para coordinar su atención.',delivery:'Le invitamos a comunicarse con la óptica para coordinar la entrega de su pedido.',warranty:'Estamos dando seguimiento a su solicitud de garantía. Comuníquese con la óptica para conocer su estado.',receivable:'Le invitamos a revisar con la óptica el saldo y las fechas de pago de su comprobante.'};
export function NotificationCenter({me,version,go}){
 const [open,setOpen]=useState(false),[data,setData]=useState(null),[filter,setFilter]=useState('active'),[categoryFilter,setCategory]=useState('all'),[page,setPage]=useState(0),[error,setError]=useState(''),[busy,setBusy]=useState(false),[days,setDays]=useState('3');
 const bell=useRef(null),close=useRef(null),sequence=useRef(0);
 const request=useCallback(async(action='list',extra={},signal)=>{
  const id=++sequence.current;
  try{
   const res=await fetch('/api',{method:'POST',headers:{'content-type':'application/json'},signal,body:JSON.stringify({op:'notifications41',sid:me.sid,site:me.site,data:{action,filter,categoryFilter,page,...extra}})});
   const result=await res.json();
   if(!res.ok||!result.notifications)throw Error(result.error||'No se pudo consultar el centro. Actualiza la sesión.');
   if(!signal?.aborted&&sequence.current===id){setData(result.notifications);setError('');}
  }catch(e){if(!signal?.aborted&&sequence.current===id)setError(e.message);}
  finally{if(!signal?.aborted&&sequence.current===id)setBusy(false);}
 },[me.sid,me.site,filter,categoryFilter,page]);
 useEffect(()=>{const controller=new AbortController();const timer=setTimeout(()=>request('list',{},controller.signal),0);return()=>{clearTimeout(timer);controller.abort();};},[request,version,open]);
 useEffect(()=>{if(open)close.current?.focus();},[open]);
 const action=(name,extra={})=>{if(busy)return;setBusy(true);request(name,extra);};
 const itemAction=(name,a,extra={})=>action(name,{id:a.id,fingerprint:a.fingerprint,...extra});
 const dismiss=()=>{setOpen(false);bell.current?.focus();};
 const categories=data?.categories||[],rows=data?.rows||[],summary=data?.summary;
 return <div className="mena-notifications noPrint">
  <button ref={bell} type="button" className="mena-notify-bell" aria-label={'Centro de notificaciones'+(summary?' · '+summary.unread+' no leídas':'')} title="Centro de notificaciones" aria-expanded={open} onClick={()=>open?dismiss():setOpen(true)}><Bell/>{summary?.unread>0&&<span className="mena-notify-badge">{summary.unread>99?'99+':summary.unread}</span>}</button>
  {open&&<section className="mena-notify-panel" role="dialog" aria-label="Centro de notificaciones" aria-modal="false" onKeyDown={e=>{if(e.key==='Escape')dismiss();}}>
   <div className="mena-notify-heading"><div><h2>Notificaciones</h2><small>Sede activa · {data?.asof||'Consultando…'}</small></div><button type="button" ref={close} aria-label="Cerrar notificaciones" onClick={dismiss}><X/></button></div>
   {summary&&<div className="mena-notify-kpis"><div><strong>{summary.total}</strong><small>Detectadas</small></div><div><strong>{summary.unread}</strong><small>No leídas</small></div><div className="mena-urgent"><strong>{summary.urgent}</strong><small>Urgentes</small></div></div>}
   <div className="mena-notify-tools"><label>Mostrar<select value={filter} disabled={busy} onChange={e=>{setFilter(e.target.value);setPage(0);}}>{statusFilters.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label><label>Categoría<select value={categoryFilter} disabled={busy} onChange={e=>{setCategory(e.target.value);setPage(0);}}><option value="all">Todas</option>{categories.map(c=><option value={c.key} key={c.key}>{c.label}</option>)}</select></label><button type="button" disabled={busy} onClick={()=>action('list')} title="Actualizar avisos"><RefreshCw size={16}/> Actualizar</button></div>
   {error&&<p className="notice" role="alert">{error}</p>}
   {!data&&!error&&<p role="status">Consultando los módulos autorizados…</p>}
   {data&&<><div className="mena-notify-tools"><small>{data.count} avisos en este filtro</small><button type="button" disabled={busy||!rows.some(a=>!a.read)} onClick={()=>action('readMany',{items:rows.filter(a=>!a.read).map(a=>({id:a.id,fingerprint:a.fingerprint}))})}><CheckCircle size={15}/> Leer esta página</button></div>
    <div className="mena-notify-list">{!rows.length&&<p>No hay avisos que coincidan con el filtro.</p>}
    {rows.map(a=><article key={a.id} className={'mena-notify-item '+(!a.read?'unread':'')}>
     <div className="mena-notify-meta"><span className={'mena-notify-priority '+(urgent(a)?'urgent':'')}>{a.priority}</span><small>{categories.find(c=>c.key===a.category)?.label} · {a.read?'Leída':'No leída'}{a.snooze?' · Pospuesta hasta '+a.snooze:''}{a.muted?' · Silenciada':''}</small></div>
     <strong>{a.title}</strong>
     <div className="mena-notify-details">{a.due&&<span><Clock size={13}/> {a.due}</span>}{a.amount!=null&&<b>{money(a.amount)}</b>}<small>Área: {a.area}</small>{a.claimed&&<small>Responsable: {a.claimed.mine?'Yo':a.claimed.name}</small>}</div>
     <div className="mena-notify-actions"><button disabled={busy} type="button" onClick={()=>itemAction(a.read?'unread':'read',a)}>{a.read?'Marcar no leída':'Marcar leída'}</button>
      {!a.claimed?<button disabled={busy} type="button" onClick={()=>itemAction('claim',a)}>Tomar atención</button>:(a.claimed.mine||data.canConfigure)&&<button disabled={busy} type="button" onClick={()=>itemAction('release',a)}>Liberar atención</button>}
      {a.snooze?<button disabled={busy} type="button" onClick={()=>itemAction('resume',a)}>Reactivar</button>:!urgent(a)&&<button disabled={busy} type="button" onClick={()=>itemAction('snooze',a,{days:Number(days)})}>Posponer {days} d.</button>}
      {a.draftAvailable&&!a.draft&&<button disabled={busy} type="button" onClick={()=>itemAction('draft',a)}>Preparar borrador</button>}
      <button type="button" onClick={()=>{dismiss();go(a.module);}}><ExternalLink size={13}/> Abrir módulo</button></div>
     {a.draft&&<details className="mena-notify-draft"><summary>Borrador interno · no enviado</summary><p>{reminder[a.category]||'Revise el aviso con el equipo de la óptica.'}</p><small>Verifica identidad, destinatario y consentimiento en el módulo correspondiente. No se ha enviado ningún mensaje.</small></details>}
    </article>)}</div>
    {data.pages>1&&<div className="mena-notify-tools"><button type="button" disabled={busy||data.page===0} onClick={()=>setPage(data.page-1)}>Anterior</button><span>Página {data.page+1} / {data.pages}</span><button type="button" disabled={busy||data.page+1>=data.pages} onClick={()=>setPage(data.page+1)}>Siguiente</button></div>}
    <details className="mena-notify-settings"><summary>Preferencias personales</summary><p>Silenciar una categoría nunca oculta avisos críticos o altos.</p><label>Posponer durante<select value={days} onChange={e=>setDays(e.target.value)}>{[1,3,7].map(n=><option key={n} value={n}>{n} días</option>)}</select></label><div className="mena-notify-pref">{categories.map(c=><label key={c.key}><input type="checkbox" checked={c.muted} disabled={busy} onChange={e=>action('preference',{category:c.key,muted:e.target.checked})}/> Silenciar {c.label.toLowerCase()}</label>)}</div></details>
    {data.canConfigure&&<details className="mena-notify-settings"><summary>Configuración de esta sede</summary><form key={JSON.stringify(data.rule)} className="inventory-form" onSubmit={e=>{e.preventDefault();action('config',Object.fromEntries(new FormData(e.currentTarget)));}}><label>Avisar antes de (días)<input name="window" type="number" min="1" max="90" defaultValue={data.rule.window} required/></label><label>Vencimiento de lotes (días)<input name="stock_days" type="number" min="1" max="180" defaultValue={data.rule.stock_days} required/></label><label>Revisión interna de garantías (días)<input name="review_days" type="number" min="1" max="90" defaultValue={data.rule.review_days} required/></label><button disabled={busy} className="primary">Guardar configuración</button></form></details>}
    <p className="mena-notify-foot">Los avisos se recalculan desde los módulos al consultar. Leer, posponer o tomar atención no modifica el origen. SIRE permanece separado; no se envían comunicaciones externas.</p>
   </>}
  </section>}
 </div>;
}
