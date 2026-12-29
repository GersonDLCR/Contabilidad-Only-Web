// Read-only operating indicators: contractual delivery is not payment term.
export const openOrder47=o=>["Emitida","Parcial"].includes(o.status);
const total=(rows,key)=>rows.reduce((n,l)=>n+(l[key]||0),0);
export function purchaseQueue47(d,date){
 const orders=d.OrdenesCompra||[],requests=d.SolicitudesCompra||[],events=d.EntregasCompra47||[];
 const byOrder=new Map();
 for(const e of events.slice().sort((a,b)=>a.id-b.id)){const list=byOrder.get(e.order_id)||[];list.push(e);byOrder.set(e.order_id,list);}
 const purchases=new Map((d.purchase||[]).map(p=>[p.id,p]));
 const rows=orders.map(o=>{
  const history=byOrder.get(o.id)||[],first=history[0],latest=history.at(-1),pending=openOrder47(o)?total(o.detail,"pending"):0;
  const days=o.receipts.map(id=>purchases.get(id)?.Fecha);
  const dates=days.length&&days.every(Boolean)?days.slice().sort():[];
  const completed=o.status==="Recibida"&&dates.length?dates.at(-1):null;
  const measurable=!!(completed&&first&&dates[0]>=first.day);
  const delivery=openOrder47(o)?(!latest?"Sin compromiso":latest.promise<date?"Atrasada":latest.promise===date?"Vence hoy":"Programada"):o.status;
  return {order:o,history,first,latest,pending,completed,measurable,delivery,requested:total(o.detail,"quantity"),received:total(o.detail,"received"),pendingValue:openOrder47(o)?o.detail.reduce((n,l)=>n+l.pending*l.price,0):0};
 });
 const requestRows=requests.map(r=>{
  const order=orders.find(o=>o.request===r.id);
  const status=order?order.status:r.status==="Aprobada"?(r.offers.some(o=>o.expiry>=date)?"Oferta vigente":"Por cotizar"):r.status;
  return {request:r,order,status};
 });
 return {rows,requestRows};
}
export function supplierMetrics47(d,date,from="",to=date){
 const {rows}=purchaseQueue47(d,date);
 return (d.vendor||[]).map(v=>{
  const cohort=rows.filter(x=>x.order.vendor===v.id&&x.order.day>=from&&x.order.day<=to);
  const evaluated=cohort.filter(x=>x.measurable);
  const receipts=(d.purchase||[]).filter(p=>p.Proveedor===v.id&&p.Fecha>=from&&p.Fecha<=to&&p.Recepción);
  const units=receipts.reduce((n,p)=>n+total(p.Recepción.lines,"quantity"),0),returned=receipts.reduce((n,p)=>n+total(p.Recepción.lines,"returned"),0);
  const onTime=evaluated.filter(x=>x.completed<=x.first.promise).length;
  return {vendor:v,orders:cohort.length,complete:cohort.filter(x=>x.order.status==="Recibida").length,partial:cohort.filter(x=>x.order.status==="Parcial").length,closed:cohort.filter(x=>["Cancelada","Cerrada parcial"].includes(x.order.status)).length,late:cohort.filter(x=>x.delivery==="Atrasada").length,evaluated:evaluated.length,onTime,rate:evaluated.length?onTime/evaluated.length:null,units,returned};
 }).filter(x=>x.orders||x.units).sort((a,b)=>b.orders-a.orders||b.units-a.units);
}
export function stockFlags47(r){
 const flags=[];
 if(r.warning)flags.push("Revisar integridad");
 if(r.reservationShortfall>0)flags.push("Reserva sin cobertura");
 if(r.expiring>0)flags.push("Vence en 30 días");
 if(r.available===0&&r.physical>0)flags.push("Sin disponible");
 if(r.available===0&&r.physical===0)flags.push("Agotado");
 if(r.proposal>0&&r.active!==false)flags.push("Reponer");
 if(r.active===false&&r.physical>0)flags.push("Producto inactivo con stock");
 if(r.maximum!==null&&r.physical>r.maximum)flags.push("Sobre máximo");
 if(r.physical>0&&r.metrics.SalidasNetas===0)flags.push("Sin salida neta (30d)");
 if(r.physical>0&&r.metrics.SalidasNetas===undefined)flags.push("Sin historial suficiente");
 return flags;
}
export function incoming47(d){
 if(!Array.isArray(d.OrdenesCompra))return null;
 const map=new Map();
 for(const o of d.OrdenesCompra.filter(openOrder47))for(const l of o.detail)if(l.pending>0)map.set(l.product,(map.get(l.product)||0)+l.pending);
 return map;
}
export function transitQueue47(d,site){
 return (d.Transitos27||[]).filter(t=>["Solicitado","Autorizado","En tránsito","Parcial"].includes(t.status)).map(t=>({...t,direction:t.destination===site?"Entrada":"Salida",inTransit:["En tránsito","Parcial"].includes(t.status)?t.pending:0}));
}
