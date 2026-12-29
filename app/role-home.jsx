import { ArrowRight, BarChart3, CalendarDays, ClipboardCheck, Layers3, Package, Receipt, ShieldCheck, Users, Wallet, Wrench } from "lucide-react";
import { modules as M, areas, today, money } from "../lib/catalog.mjs";
import { roleDescriptions, specialistProfiles } from "../lib/roles-f401.mjs";

const legacyTasks={
  Ventas:["pos","quote","sale","cash","delivery"],
  Optometría:["agenda","rx","clinical","order","lab"],
  Contabilidad:["journal","trial","review","treasury","report"],
};
const actions={
  pos:["Registrar venta",Receipt], quote:["Preparar cotización",Receipt],
  sale:["Consultar ventas",Receipt],agenda:["Organizar citas",CalendarDays],pac:["Buscar pacientes",Users],
  clinical:["Registrar atención",ClipboardCheck],rx:["Consultar recetas",ClipboardCheck],
  order:["Seguir trabajos",Wrench],lab:["Gestionar laboratorio",Wrench],delivery:["Revisar entregas",Package],
  warranty:["Seguir garantías",Wrench],stock:["Consultar existencias",Package],reserve:["Revisar reservas",Package],
  transfer:["Consultar traslados",Package],move:["Consultar Kardex",Layers3],warehouse:["Ver almacenes",Layers3],
  prod:["Consultar catálogo",Package],purchase:["Gestionar compras",Receipt],vendor:["Ver proveedores",Users],
  cash:["Gestionar caja",Wallet],pay:["Revisar cobros y pagos",Wallet],due:["Revisar vencimientos",Wallet],
  treasury:["Gestionar tesorería",Wallet],bank:["Conciliar movimientos",Wallet],fund:["Ver transferencias",Wallet],
  journal:["Revisar libro diario",ClipboardCheck],trial:["Revisar balance",ClipboardCheck],
  review:["Ver conciliaciones",ShieldCheck],doc:["Consultar comprobantes",Receipt],audit:["Revisar auditoría",ShieldCheck],
  staff:["Gestionar trabajadores",Users],attendance:["Ver asistencia",CalendarDays],commission:["Revisar planillas",ClipboardCheck],
  report:["Consultar resultados",BarChart3],margin:["Analizar rentabilidad",BarChart3],alerts:["Revisar reposición",Package],
};
export function RoleHome({me,d,go}){
  const day=today();
  const can=k=>me.rights[k]?.includes("read");
  const list=(specialistProfiles[me.Rol]?.primary||legacyTasks[me.Rol]||[]).filter(can);
  const more=Object.keys(M).filter(k=>k!=="home"&&can(k)&&!list.includes(k));
  const badges=[
    ["agenda","Citas de hoy",()=>d.agenda.filter(x=>x.Fecha===day&&x.Estado!=="Cancelada").length],
    ["sale","Ventas vigentes de hoy",()=>money(d.sale.filter(x=>x.Fecha===day&&x.Estado!=="Devuelta").reduce((n,x)=>n+(x.TotalVigente??x.Total??0),0))],
    ["due","Documentos con saldo",()=>d.due.length],
    ["order","Órdenes activas",()=>d.order.filter(x=>!["Entregada","Cancelada"].includes(x.Estado)).length],
    ["delivery","Listas para entregar",()=>d.delivery.filter(x=>x.Estado==="Lista").length],
    ["stock","Referencias en mínimo",()=>d.stock.filter(x=>Number.isFinite(x.DisponibleTotal)&&x.DisponibleTotal<=x.Mínimo).length],
    ["purchase","Compras con saldo",()=>d.purchase.filter(x=>x.Saldo>0).length],
    ["cash","Turnos abiertos",()=>d.cash.filter(x=>x.Estado==="Abierto").length],
    ["attendance","Asistencias de hoy",()=>d.attendance.filter(x=>x.Fecha===day).length],
    ["commission","Planillas por revisar",()=> (d.Planillas21||[]).filter(x=>x.state==="Borrador").length],
    ["audit","Eventos de la sede",()=>me.events.length],
  ].filter(([k])=>can(k));
  const place=me.places.find(x=>x.id===me.site);
  return <div className="role-home">
    <section className="role-welcome">
      <div><p className="role-eyebrow">{me.Rol} · {place?.Sede}</p><h2>Hola, {me.Nombre}</h2><p>{roleDescriptions[me.Rol]}</p></div>
      <ShieldCheck aria-hidden="true" size={42}/>
    </section>
    {!!badges.length&&<div className="role-indicators">{badges.map(([k,label,get])=><button type="button" key={k} onClick={()=>go(k)}><span>{label}</span><strong>{get()}</strong><span className="role-card-link">Ver detalle <ArrowRight size={14}/></span></button>)}</div>}
    <section><h3>Tu espacio de trabajo</h3><div className="role-actions">{list.map(k=>{const [title,Icon]=actions[k]||[M[k].t,ClipboardCheck];return <button key={k} type="button" onClick={()=>go(k)}><Icon aria-hidden="true" size={23}/><span><strong>{title}</strong><small>{areas[M[k].g]}</small></span><ArrowRight size={17} aria-hidden="true"/></button>})}</div>
    {!list.length&&<p>Abre una opción autorizada del menú lateral.</p>}
    </section>
    {!!more.length&&<section><h3>Otros módulos autorizados</h3><div className="role-module-links">{more.map(k=><button key={k} type="button" onClick={()=>go(k)}>{M[k].t}<ArrowRight size={15} aria-hidden="true"/></button>)}</div></section>}
  </div>;
}
