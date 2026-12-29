// Operating metrics are derived from current state and documented events, never invented dates.
export const noticeChannels48=["Llamada","Mensaje","Presencial","Otro"];
export const noticeOutcomes48=["Contactado","Sin respuesta","Reprogramación solicitada"];
export const pickupKinds48=["Titular","Persona autorizada"];
const lima=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Lima"});
export function eventDay48(stamp){
 if(!stamp)return null;
 const time=Date.parse(stamp.includes("T")?stamp:stamp.replace(" ","T")+"Z");
 return Number.isFinite(time)?lima.format(new Date(time)):null;
}
const dayDiff=(a,b)=>Math.round((Date.parse(a)-Date.parse(b))/86400000);
const isOpen=o=>!["Entregada","Cancelada"].includes(o?.Estado);
const events=(d,kind,id)=>(d.Historial18||[]).filter(e=>e.kind===kind&&e.ref===id).sort((a,b)=>a.id-b.id);
export function labQueue48(d,date){
 const managed=new Map((d.Trabajos18||[]).map(j=>[j.id,j])),orders=new Map((d.order||[]).map(o=>[o.id,o]));
 return (d.lab||[]).map(r=>{
  const j=managed.get(r.id),order=orders.get(r.Orden),history=events(d,"lab",r.id);
  const due=j?.due||null,done=r.Estado==="Recibido"?eventDay48(history.findLast(e=>e.next==="Recibido"&&e.previous!==e.next)?.stamp):null;
  const open=r.Estado!=="Recibido"&&(!order||isOpen(order));
  const quality=(d.Calidad18||[]).filter(e=>e.kind==="lab"&&e.ref===r.id);
  const first=quality.find(e=>e.round===1),cost=(d.CostosTrabajo48||[]).find(c=>c.kind==="lab"&&c.ref===r.id);
  return {record:r,job:j,order,open,due,done,firstPass:first?!!first.passed:null,late:open&&!!due&&due<date,soon:open&&!!due&&due>=date&&dayDiff(due,date)<=2,cost,history};
 });
}
export function labMetrics48(rows){
 const groups=new Map();
 for(const row of rows){
  if(!row.job)continue;
  const owner=row.job.owner||"Sin responsable",g=groups.get(owner)||{owner,open:0,late:0,completed:0,measured:0,onTime:0,firstMeasured:0,firstPassed:0};
  if(row.open)g.open++;if(row.late)g.late++;
  if(row.record.Estado==="Recibido"){g.completed++;if(row.done&&row.due){g.measured++;if(row.done<=row.due)g.onTime++;}}
  if(row.firstPass!==null){g.firstMeasured++;if(row.firstPass)g.firstPassed++;}
  groups.set(owner,g);
 }
 return [...groups.values()].sort((a,b)=>b.open-a.open||a.owner.localeCompare(b.owner,"es"));
}
export function orderQueue48(d,date){
 const jobs=new Map(),sales=new Map((d.sale||[]).map(s=>[s.id,s]));
 for(const l of d.lab||[]){const list=jobs.get(l.Orden)||[];list.push(l);jobs.set(l.Orden,list);}
 return (d.order||[]).map(o=>{
  const linked=jobs.get(o.id)||[],history=events(d,"order",o.id),contacts=(d.EntregaOperativa48||[]).filter(x=>x.ref===o.id).sort((a,b)=>a.id-b.id);
  const ready=eventDay48(history.findLast(e=>e.next==="Lista"&&e.previous!==e.next)?.stamp),delivered=eventDay48(history.findLast(e=>e.next==="Entregada"&&e.previous!==e.next)?.stamp);
  return {record:o,linked,open:isOpen(o),late:isOpen(o)&&o.Entrega<date,soon:isOpen(o)&&o.Entrega>=date&&dayDiff(o.Entrega,date)<=2,ready,delivered,contact:contacts.findLast(e=>e.next==="Aviso"),confirmation:contacts.findLast(e=>e.next==="Entrega"),contacts,balance:Number.isSafeInteger(o.Saldo)?o.Saldo:Number.isSafeInteger(sales.get(o.Venta)?.Saldo)?sales.get(o.Venta).Saldo:null,blocked:linked.some(l=>l.Estado!=="Recibido")};
 });
}
export function warrantyQueue48(d,date){
 const claims=new Map((d.Garantias18||[]).map(c=>[c.id,c])),contexts=new Map((d.ContextoReclamo33||[]).map(c=>[c.claim,c]));
 return (d.warranty||[]).map(r=>{
  const claim=claims.get(r.id),opened=r.Fecha,closed=r.Estado==="Resuelta"?eventDay48(events(d,"warranty",r.id).findLast(e=>e.next==="Resuelta"&&e.previous!==e.next)?.stamp):null;
  const age=opened&&(closed||r.Estado!=="Resuelta")?Math.max(0,dayDiff(closed||date,opened)):null;
  const quality=(d.Calidad18||[]).find(q=>q.kind==="warranty"&&q.ref===r.id&&q.round===claim?.round);
  return {record:r,claim,category:contexts.get(r.id)?.category,age,closed,open:r.Estado!=="Resuelta",quality};
 });
}
export function contribution48(d,row){
 if(!Array.isArray(d.CostosTrabajo48)||!row.linked.length||row.record.Estado!=="Entregada")return null;
 const sale=(d.sale||[]).find(s=>s.id===row.record.Venta);
 if(!sale||sale.RegistroVenta17?.currency!=="PEN"||sale.LineasDevolucion17?.length!==sale.Detalle?.length||sale.Estado==="Devuelta"||!Number.isSafeInteger(sale.Total)||!sale.Detalle?.length||!sale.Detalle.every(l=>Number.isSafeInteger(l.Costo)&&Number.isSafeInteger(l.q)))return null;
 const costs=row.linked.map(l=>d.CostosTrabajo48.find(c=>c.kind==="lab"&&c.ref===l.id));
 if(costs.some(c=>!c))return null;
 const notes=(d.NotasVenta17||[]).filter(n=>n.sale===sale.id);
 const base=sale.LineasDevolucion17.reduce((n,l)=>n+l.base,0);
 const netBase=base-notes.reduce((n,l)=>n+l.base,0),goods=sale.Detalle.reduce((n,l)=>n+l.Costo*l.q,0)-notes.reduce((n,l)=>n+l.cost,0),lab=costs.reduce((n,c)=>n+c.total,0);
 return {netBase,goods,lab,contribution:netBase-goods-lab};
}
