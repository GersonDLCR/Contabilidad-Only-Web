// Shared presentation selectors: only records already authorized by the server.
export const careLabels={agenda:"Citas",clinical:"Atenciones",rx:"Recetas",quote:"Cotizaciones",sale:"Ventas",order:"Órdenes",lab:"Laboratorio",warranty:"Garantías"};
export const cancelReasons45=["Inasistencia","Solicitud del paciente","Operación de sede","Reprogramación","Otro","Sin especificar"];
export const nextAppointment45={Programada:"Confirmada",Confirmada:"En sala","En sala":"Atendida"};
export const followStates45=["Pendiente","Agendado","Completado","Retirado"];
export const recipeFields45=[...["OD","OI"].flatMap(o=>["Esfera","Cilindro","Eje","Adición","Prisma","Base","DNP","Altura","Agudeza"].map(f=>o+" "+f)),"DP","Uso"];
export function patientJourney45(d,p,right){
 const ids=new Set([p.id,...(p.FichasConsolidadas||[])]), read=k=>right(k,"read")?d[k]||[]:[];
 const direct=k=>read(k).filter(r=>ids.has(r.Paciente));
 const orders=direct("order"), orderIds=new Set(orders.map(r=>r.id));
 const groups={agenda:direct("agenda"),clinical:direct("clinical"),rx:direct("rx"),quote:direct("quote"),sale:direct("sale"),order:orders,lab:read("lab").filter(r=>orderIds.has(r.Orden)),warranty:direct("warranty")};
 return Object.entries(groups).flatMap(([kind,items])=>items.map(record=>({kind,record,day:record.Fecha||record.Entrega||""}))).sort((a,b)=>b.day.localeCompare(a.day)||b.record.id.localeCompare(a.record.id));
}
export function reception45(d,day,professional="",state=""){
 return (d.agenda||[]).filter(a=>a.Fecha===day&&(!professional||a.Profesional===professional)&&(!state||a.Estado===state)).sort((a,b)=>a.Hora.localeCompare(b.Hora)||a.id.localeCompare(b.id));
}
export function followupRows45(d,k,day){
 return (d[k]||[]).filter(r=>r.Control).map(record=>{
  const event=(d.Seguimientos45||[]).find(e=>e.kind===k&&e.source===record.id);
  const state=event?.state||"Pendiente",appointment=(d.agenda||[]).find(a=>a.id===event?.appointment);
  return {record,event,state,appointment,late:record.Control<day&&!["Completado","Retirado"].includes(state)};
 }).sort((a,b)=>a.record.Control.localeCompare(b.record.Control));
}
