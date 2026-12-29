import {useState} from "react";
import {Executive44} from "./executive44.jsx";
import { ArrowRight, BarChart3, CalendarDays, ClipboardCheck, Layers3, Package, Receipt, ShieldCheck, Users, Wallet, Wrench, Star, Clock3, Plus, ChevronRight } from "lucide-react";
import { modules as M, areas, today } from "../lib/catalog.mjs";
import { roleDescriptions } from "../lib/roles-f401.mjs";
import {buildWorkspace} from "../lib/role-workspace-f403.mjs";

const icons=[ShieldCheck,CalendarDays,Receipt,Package,Layers3,Wallet,ClipboardCheck,Receipt,Users,BarChart3,ShieldCheck];
const iconsByModule={lab:Wrench,warranty:Wrench,order:Wrench,delivery:Package,pac:Users};
export function RoleHome({me,d,go,prefs,change,children}){
 const day=today();
 const executive=["Administrador","Gerente general","Administrador de sucursal"].includes(me.Rol)&&me.rights.report?.includes("read")&&me.rights.journal?.includes("read");
 const [mode,setMode]=useState(me.Rol==="Gerente general"?"executive":"daily");
 const isExecutive=executive&&mode==="executive";
 const model=buildWorkspace(me,d,day,prefs);
 const place=me.places.find(x=>x.id===me.site);
 const pin=k=>change({fav:model.fav.includes(k)?model.fav.filter(x=>x!==k):[k,...model.fav].slice(0,8)});
 const openMetric=m=>go(m.k,m.filter==="today"?{from:day,to:day}:m.filter?{queue:m.filter}:{});
 const openTask=t=>go(t.k,t.action==="create"?{create:true}:t.queue?{queue:t.queue,section:"registros-modulo"}:t.action==="operations"?{section:"operaciones-modulo"}:{});
 return <div className="role-home professional-home">
  <section className="role-welcome">
   <div><p className="role-eyebrow">{me.Rol} · {place?.Sede}</p><h2>Hola, {me.Nombre}</h2><p>{roleDescriptions[me.Rol]}</p></div>
   <div className="role-home-context"><ShieldCheck aria-hidden="true" size={28}/><span><strong>{place?.Nombre}</strong><small>Datos de la sede activa</small></span></div>
  </section>
  {executive&&<nav className="exec-view-switch" aria-label="Vistas de inicio"><button type="button" aria-pressed={!isExecutive} onClick={()=>setMode("daily")}>Resumen del día</button><button type="button" aria-pressed={!!isExecutive} onClick={()=>setMode("executive")}>Panel ejecutivo</button></nav>}
  {isExecutive?<Executive44 key={me.sid+"-"+me.site} {...{me,go}}/>:<>
  {!!model.metrics.length&&<div className="role-indicators" aria-label="Indicadores de la sede">{model.metrics.map(m=><button type="button" key={m.title} onClick={()=>openMetric(m)}><span>{m.title}</span><strong>{m.value}</strong><span className="role-card-link">Consultar <ArrowRight size={14}/></span></button>)}</div>}
  <div className="role-home-grid">
   <section className="role-task-section"><div className="role-block-heading"><div><h3>Acciones de tu puesto</h3><p>Accesos según tus permisos vigentes.</p></div></div>
    <div className="role-actions">{model.tasks.map(t=>{const Icon=iconsByModule[t.k]||icons[M[t.k].g]||ClipboardCheck;return <div className="role-task-card" key={t.k+":"+t.title}><button type="button" className="role-task-open" onClick={()=>openTask(t)}><span className="role-task-icon"><Icon aria-hidden="true" size={21}/></span><span><strong>{t.title}</strong><small>{t.action==="create"?"Nuevo registro":areas[M[t.k].g]}</small></span>{t.action==="create"?<Plus size={18} aria-hidden="true"/>:<ChevronRight size={18} aria-hidden="true"/>}</button><button className="role-pin" type="button" title={model.fav.includes(t.k)?"Quitar favorito":"Añadir favorito"} aria-label={(model.fav.includes(t.k)?"Quitar de favoritos: ":"Añadir a favoritos: ")+M[t.k].t} aria-pressed={model.fav.includes(t.k)} onClick={()=>pin(t.k)}><Star size={17} fill={model.fav.includes(t.k)?"currentColor":"none"}/></button></div>})}</div>
    {!model.tasks.length&&<p>No hay acciones sugeridas para los permisos actuales. Consulta los módulos disponibles.</p>}
   </section>
   <section className="role-queue-section"><div className="role-block-heading"><div><h3>Pendientes de la sede</h3><p>Según los registros autorizados, al día de hoy.</p></div></div>
    {!model.queues.length?<p>No hay categorías de pendientes disponibles para este perfil.</p>:<div className="role-queue-list">{model.queues.map(q=><button key={q.id} type="button" className="role-queue" onClick={()=>go(q.k,q.mode==="records"?{queue:q.id,section:"registros-modulo"}:{section:"operaciones-modulo"})}><span className={"role-queue-count "+(q.count?(q.priority===0?"urgent":"pending"):"clear")}>{q.count}</span><span><strong>{q.title}</strong><small>{q.description}</small></span><ChevronRight size={16} aria-hidden="true"/></button>)}</div>}
    {!!model.queues.length&&model.queues.every(q=>q.count===0)&&<p className="role-queue-empty">Sin pendientes en las categorías consultadas.</p>}
   </section>
  </div>
  <div className="role-home-grid role-personal-grid">
   <section><div className="role-block-heading"><h3><Star size={18}/> Favoritos</h3><small>{model.fav.length}/8</small></div>{prefs.favStatus&&<small role="status">{prefs.favStatus}{prefs.favStatus.startsWith("No se")&&<button type="button" onClick={()=>change({fav:model.fav})}>Reintentar guardado</button>}</small>}{model.fav.length?<div className="role-shortcut-list">{model.fav.map(k=><div key={k}><button type="button" onClick={()=>go(k)}>{M[k].t}<ArrowRight size={15}/></button><button type="button" aria-label={"Eliminar favorito: "+M[k].t} onClick={()=>pin(k)}><Star size={16} fill="currentColor"/></button></div>)}</div>:<p>Marca la estrella de una acción o módulo para tenerlo a mano.</p>}</section>
   <section><div className="role-block-heading"><h3><Clock3 size={18}/> Vistos recientemente</h3></div>{model.recent.length?<div className="role-shortcut-list">{model.recent.map(k=><button type="button" key={k} onClick={()=>go(k)}>{M[k].t}<ArrowRight size={15}/></button>)}</div>:<p>Los módulos que consultes aparecerán aquí.</p>}</section>
  </div>
  {children&&<div className="role-admin-dashboard"><h2>Resumen operativo de la sede</h2>{children}</div>}
  <section className="role-directory"><div className="role-block-heading"><div><h3>Módulos autorizados</h3><p>Organizados por área de trabajo.</p></div></div><div className="role-directory-grid">{model.groups.map(g=><div className="role-directory-group" key={g.title}><h4>{g.title}</h4>{g.links.map(k=><div key={k}><button type="button" onClick={()=>go(k)}>{M[k].t}<ChevronRight size={14}/></button><button type="button" aria-label={(model.fav.includes(k)?"Desmarcar favorito: ":"Marcar favorito: ")+M[k].t} aria-pressed={model.fav.includes(k)} onClick={()=>pin(k)}><Star size={15} fill={model.fav.includes(k)?"currentColor":"none"}/></button></div>)}</div>)}</div></section>
  </>}
 </div>;
}
