import {modules as M,areas,money} from "./catalog.mjs";
import {specialistProfiles} from "./roles-f401.mjs";

const has=(me,k,a="read")=>!!me?.rights?.[k]?.includes("read")&&me.rights[k].includes(a);
const active=r=>!["Entregada","Cancelada"].includes(r.Estado);
const outstanding=r=>Number(r.Saldo)>0&&r.Estado!=="Devuelta";
const visit=(k,title,action="view")=>({k,title,action});
const create=(k,title)=>visit(k,title,"create");
const read=(k,title)=>visit(k,title);
const operations=(k,title)=>visit(k,title,"operations");

const jobs={
 Administrador:[create("pos","Registrar venta"),create("purchase","Registrar compra"),read("report","Revisar resultados"),operations("stock","Supervisar existencias"),read("user","Gestionar usuarios")],
 "Gerente general":[read("report","Revisar resultados"),read("due","Consultar cartera"),read("margin","Analizar márgenes"),read("analysis","Evaluar ventas por vendedor"),read("lab","Supervisar laboratorio")],
 "Administrador de sucursal":[operations("purchase","Revisar compras y aprobaciones"),read("order","Supervisar órdenes"),operations("stock","Revisar conteos"),read("cash","Revisar caja"),read("sale","Consultar ventas")],
 "Asistente contable":[create("journal","Preparar propuesta de asiento"),read("trial","Revisar balance"),read("review","Revisar conciliación"),read("doc","Consultar comprobantes")],
 Contabilidad:[create("journal","Registrar asiento"),read("trial","Revisar balance"),read("report","Consultar estados financieros"),operations("commission","Revisar planillas"),read("period","Revisar cierres")],
 Tesorero:[operations("treasury","Gestionar tesorería"),read("due","Consultar vencimientos"),operations("bank","Conciliar movimientos"),create("fund","Registrar fondo o traslado"),operations("commission","Registrar pagos de nómina")],
 Cajero:[operations("cash","Gestionar turno de caja"),{...read("sale","Cobrar ventas pendientes"),queue:"credit"},read("pay","Consultar cobros"),read("doc","Consultar comprobantes")],
 "Recursos humanos":[create("staff","Registrar trabajador"),operations("attendance","Gestionar asistencia"),operations("commission","Preparar planillas"),read("staff","Consultar equipo")],
 "Encargado de compras":[operations("purchase","Solicitar o recibir compras"),create("vendor","Registrar proveedor"),read("prod","Consultar catálogo"),read("stock","Consultar existencias")],
 "Encargado de almacén":[operations("stock","Revisar conteos y reposición"),operations("transfer","Gestionar traslados"),read("move","Revisar Kardex"),read("warehouse","Consultar almacenes")],
 "Auxiliar de almacén":[operations("stock","Registrar conteos"),create("transfer","Registrar traslado interno"),read("move","Consultar Kardex")],
 Recepcionista:[create("agenda","Programar cita"),create("pac","Registrar paciente"),read("agenda","Consultar agenda"),read("delivery","Revisar entregas")],
 "Técnico de laboratorio":[read("order","Consultar órdenes de trabajo"),read("lab","Consultar fabricación"),operations("warranty","Revisar garantías"),read("delivery","Consultar entregas")],
 Auditor:[read("audit","Revisar auditoría"),read("review","Consultar conciliaciones"),read("journal","Consultar diario"),read("trial","Consultar balance")],
 Vendedor:[create("pos","Registrar venta"),create("quote","Preparar cotización"),read("sale","Consultar ventas"),operations("reserve","Gestionar reservas")],
 Ventas:[create("pos","Registrar venta"),create("quote","Preparar cotización"),operations("cash","Gestionar caja"),read("sale","Consultar ventas"),read("delivery","Consultar entregas")],
 "Optometría":[read("agenda","Consultar citas"),create("rx","Registrar receta"),create("clinical","Registrar atención"),read("order","Consultar órdenes"),operations("lab","Revisar calidad")],
 "Contador físico":[],
};

// Predicates are shared by home counters and filtered record lists. Secondary data
// is shown only if already present in the authorized site snapshot.
const record=(k,title,description,test,priority=1)=>({k,source:k,title,description,test,priority,mode:"records"});
const section=(k,source,title,description,test,priority=1,requires=[])=>({k,source,title,description,test,priority,requires,mode:"operations"});
export const queues={
 appointments:record("agenda","Citas por atender hoy","Programadas, confirmadas o en sala.",(r,day)=>r.Fecha===day&&["Programada","Confirmada","En sala"].includes(r.Estado)),
 delayed:record("order","Entregas atrasadas","Órdenes activas cuya entrega ya venció.",(r,day)=>active(r)&&!!r.Entrega&&r.Entrega<day,0),
 orders:record("order","Órdenes en proceso","Trabajos sin entrega ni cancelación.",active),
 ready:record("delivery","Listas para entregar","Órdenes listas, todavía no entregadas.",r=>r.Estado==="Lista"),
 credit:record("sale","Ventas con saldo","Ventas vigentes con importes pendientes.",outstanding),
 dues:record("due","Documentos con saldo","Cuentas por cobrar o pagar de la sede.",r=>Number(r.Saldo)>0),
 quotes:record("quote","Cotizaciones vigentes","Cotizaciones vigentes a la fecha.",(r,day)=>r.Estado==="Vigente"&&!!r.Vigencia&&r.Vigencia>=day),
 cash:record("cash","Turnos abiertos","Turnos de caja actualmente abiertos.",r=>r.Estado==="Abierto"),
 shortages:record("stock","Referencias en mínimo","Disponibilidad total menor o igual al mínimo.",r=>Number.isFinite(r.DisponibleTotal)&&Number.isFinite(r.Mínimo)&&r.DisponibleTotal<=r.Mínimo,1),
 alerts:record("alerts","Alertas de inventario","Reposición, máximo o vencimientos.",()=>true),
 payables:record("purchase","Compras con saldo","Compras con importes pendientes.",outstanding),
 warranty:record("warranty","Garantías por resolver","Solicitudes no resueltas ni canceladas.",r=>!["Resuelta","Cancelada"].includes(r.Estado)),
 attendance:record("attendance","Asistencias abiertas hoy","Registros de hoy sin hora de salida.",(r,day)=>r.Fecha===day&&!r.Salida),
 requests:section("purchase","SolicitudesCompra","Solicitudes pendientes","Solicitudes de compra a la espera de decisión.",r=>r.status==="Pendiente",1,[["vendor"],["prod"]]),
 receipts:section("purchase","OrdenesCompra","Órdenes por recibir","Órdenes no anuladas con unidades pendientes.",r=>!r.cancelled&&!r.closure&&Array.isArray(r.detail)&&r.detail.some(l=>l.pending>0),1,[["vendor"],["prod"]]),
 drafts:section("commission","Planillas21","Planillas en borrador","Nóminas todavía no aprobadas.",r=>r.state==="Borrador"),
 payroll:section("commission","Planillas21","Planillas con saldo","Nóminas aprobadas pendientes de pago.",r=>r.state==="Aprobada"&&r.remaining>0,1,[["commission","settlePayroll"]]),
 approvals:section("journal","Aprobaciones24","Solicitudes contables visibles","Solicitudes pendientes visibles según tus permisos.",r=>r.state==="Pendiente"),
 transfers:section("transfer","SolicitudesTraslado26","Solicitudes de traslado pendientes","Solicitudes visibles de origen o destino.",r=>r.state==="Pendiente",1,[["transfer","interbranch"]]),
};
const roleQueues={
 Administrador:"delayed requests approvals shortages ready drafts",
 "Gerente general":"delayed dues alerts orders payables drafts",
 "Administrador de sucursal":"delayed requests receipts shortages cash ready",
 "Asistente contable":"approvals dues payables",
 Contabilidad:"approvals dues drafts payables",
 Tesorero:"dues credit payables payroll",
 Cajero:"cash credit",
 "Recursos humanos":"attendance drafts",
 "Encargado de compras":"requests receipts shortages",
 "Encargado de almacén":"shortages alerts transfers",
 "Auxiliar de almacén":"shortages",
 Recepcionista:"appointments ready delayed",
 "Técnico de laboratorio":"delayed orders warranty",
 Auditor:"approvals dues alerts",
 Vendedor:"quotes credit ready",
 Ventas:"quotes credit cash ready",
 "Optometría":"appointments orders delayed",
 "Contador físico":"",
};
const available=(me,def)=>me?.Rol!=="Contador físico"&&has(me,"home")&&has(me,def.k)&&(def.requires||[]).every(([k,a])=>has(me,k,a));
export function queueFor(me,id,k){
 const def=Object.hasOwn(queues,id)?queues[id]:null;
 return def&&def.k===k&&(roleQueues[me?.Rol]||"").split(" ").includes(id)&&available(me,def)?def:null;
}
export function queueMatches(me,id,k,row,day){
 if(!id)return true;
 const def=queueFor(me,id,k);
 return !!def&&def.mode==="records"&&def.test(row,day);
}
export function initialWorkspace(me){
 return Object.keys(M).find(k=>has(me,k))||null;
}
export function canNavigate(me,k){return Object.hasOwn(M,k)&&has(me,k);}
export function canCreateFromHome(me,k){return canNavigate(me,k)&&has(me,"home")&&has(me,k,"create")&&(k==="pos"||!!M[k].fields||["rates","rules","family"].includes(k));}
export function roleNavigationKey(me){
 if(!me?.id||!me?.site||!me.Rol)return "";
 // Only a scope for module IDs; do not include the session ID, username or secrets.
 return "mena.f403.nav."+encodeURIComponent(JSON.stringify([!!me.hostedDemo,me.id,me.site,me.Rol]));
}
export function cleanNavigation(nav,me){
 const allowed=keys=>Array.isArray(keys)?[...new Set(keys.filter(k=>canNavigate(me,k)&&k!=="home"))].slice(0,8):[];
 if(!me||me.Rol==="Contador físico")return {fav:[],recent:[]};
 return {fav:allowed(nav?.fav),recent:allowed(nav?.recent)};
}
export function buildWorkspace(me,d,day,nav={}){
 if(!has(me,"home")||me.Rol==="Contador físico")return {tasks:[],queues:[],metrics:[],groups:[],fav:[],recent:[]};
 const operationalRights={
  "Gestionar turno de caja":[["cash","create"],["cash","toggle"]],
  "Gestionar caja":[["cash","create"],["cash","toggle"]],
  "Cobrar ventas pendientes":[["sale","pay"]],
  "Gestionar tesorería":[["treasury","operateTreasury"]],
  "Conciliar movimientos":[["treasury","reconcileBank"]],
  "Registrar pagos de nómina":[["commission","settlePayroll"]],
  "Gestionar asistencia":[["attendance","manageAttendance"]],
  "Preparar planillas":[["commission","managePayroll"]],
  "Solicitar o recibir compras":[["purchase","requestPurchase"],["purchase","create"]],
  "Revisar compras y aprobaciones":[["purchase","approvePurchase"]],
  "Registrar conteos":[["stock","count"]],
  "Revisar conteos y reposición":[["stock","approveCount"],["stock","manageInventory26"]],
  "Gestionar traslados":[["transfer","interbranch"]],
  "Gestionar reservas":[["reserve","create"],["reserve","toggle"]],
  "Revisar calidad":[["lab","qualityWork"]],
 };
 const tasks=(jobs[me.Rol]||specialistProfiles[me.Rol]?.primary?.map(k=>read(k,M[k].t))||[]).filter(t=>canNavigate(me,t.k)&&(t.action!=="create"||canCreateFromHome(me,t.k))).map(t=>{
  const required=operationalRights[t.title];
  return required&&!required.some(([k,a])=>has(me,k,a))?read(t.k,M[t.k].t):t;
 });
 const filteredQueues=(roleQueues[me.Rol]||"").split(" ").filter(Boolean).flatMap(id=>{
  const def=queueFor(me,id,queues[id].k);
  if(!def||!Array.isArray(d[def.source]))return [];
  const count=d[def.source].filter(r=>def.test(r,day)).length;
  return [{id,k:def.k,title:def.title,description:def.description,count,priority:def.priority,mode:def.mode}];
 }).sort((a,b)=>Number(b.count>0)-Number(a.count>0)||a.priority-b.priority);
 const groups=areas.flatMap((title,g)=>{
  const links=Object.keys(M).filter(k=>k!=="home"&&M[k].g===g&&canNavigate(me,k));
  return links.length?[{title,links}]:[];
 });
 const selected=cleanNavigation(nav,me);
 const metricSets={
  "Gerente general":["sales","receivable","inventory"], "Administrador de sucursal":["sales","orders","cash"],
  "Asistente contable":["journal","receivable"], Contabilidad:["journal","receivable"], Tesorero:["receivable","payments"], Cajero:["payments","cash"],
  "Recursos humanos":["staff","attendance"],"Encargado de compras":["purchase","inventory"],"Encargado de almacén":["inventory"],"Auxiliar de almacén":["inventory"],
  Recepcionista:["appointments","ready"],"Técnico de laboratorio":["orders","ready"],Auditor:["audit","journal"],Vendedor:["quotes","sales"],Ventas:["sales","cash"],"Optometría":["appointments","orders"],Administrador:["sales","orders","payments","cash"],
 };
 const metricDefs={
  sales:["sale","Ventas vigentes de hoy",()=>money((d.sale||[]).filter(r=>r.Fecha===day&&r.Estado!=="Devuelta").reduce((n,r)=>n+(r.TotalVigente??r.Total??0),0)),"today"],
  orders:["order","Órdenes activas",()=>d.order.filter(active).length,"orders"],
  cash:["cash","Turnos abiertos",()=>d.cash.filter(queues.cash.test).length,"cash"],
  payments:["pay","Cobros positivos de hoy",()=>money(d.pay.filter(r=>r.Fecha===day&&r.Importe>0).reduce((n,r)=>n+r.Importe,0)),"today"],
  receivable:["due","Documentos con saldo",()=>d.due.filter(queues.dues.test).length,"dues"],
  inventory:["stock","Referencias en mínimo",()=>d.stock.filter(queues.shortages.test).length,"shortages"],
  staff:["staff","Fichas laborales visibles",()=>d.staff.length],
  attendance:["attendance","Registros de asistencia hoy",()=>d.attendance.filter(r=>r.Fecha===day).length,"today"],
  purchase:["purchase","Compras con saldo",()=>d.purchase.filter(outstanding).length,"payables"],
  appointments:["agenda","Citas de hoy (no canceladas)",()=>d.agenda.filter(r=>r.Fecha===day&&r.Estado!=="Cancelada").length,"today"],
  ready:["delivery","Listas para entregar",()=>d.delivery.filter(queues.ready.test).length,"ready"],
  quotes:["quote","Cotizaciones vigentes",()=>d.quote.filter(r=>queues.quotes.test(r,day)).length,"quotes"],
  audit:["audit","Eventos visibles",()=>Array.isArray(me.events)?me.events.length:0],
  journal:["journal","Asientos registrados hoy",()=>d.journal.filter(r=>r.Fecha===day).length,"today"],
 };
 const metrics=(metricSets[me.Rol]||[]).flatMap(id=>{
  const [k,title,calc,filter]=metricDefs[id];
  if(!canNavigate(me,k)||!Array.isArray(d[k])||filteredQueues.some(q=>q.id===filter))return [];
  return [{k,title,value:calc(),filter:filter==="today"?"today":queueFor(me,filter,k)?.mode==="records"?filter:null}];
 });
 return {tasks,queues:filteredQueues,metrics,groups,...selected};
}
