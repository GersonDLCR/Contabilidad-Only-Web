import {check} from "./core.mjs";
import {noticeChannels48,noticeOutcomes48,pickupKinds48} from "./lab48.mjs";
const all=(s,q,...a)=>s.prepare(q).all(...a);
const read=(rights,k)=>rights[k].includes("read");
export const pickupOps48=["pickupNotice48","confirmPickup48"];
const parse=e=>{try{return JSON.parse(e.reason);}catch{return null;}};
function data48(op,a){
 const note=String(a.Nota||"").trim();check(note.length>=5&&note.length<=180,"Registra una observación de 5 a 180 caracteres, sin datos personales");
 if(op==="pickupNotice48"){
  check(noticeChannels48.includes(a.Canal)&&noticeOutcomes48.includes(a.Resultado),"Resultado o canal no válido");return {channel:a.Canal,outcome:a.Resultado,note};
 }
 check(pickupKinds48.includes(a.Receptor),"Tipo de receptor inválido");
 check(a.Verificado==="Sí","Confirma la verificación del receptor autorizado");
 return {receiver:a.Receptor,verified:true,note};
}
export function pickupAction48(s,d,cmd,u,rights,post){
 const {op,k,id,data={}}=cmd;
 check(k==="order"&&read(rights,"order")&&read(rights,"delivery")&&read(rights,"pac"),"Sin permiso para gestionar el retiro");
 const o=d.order.find(x=>x.id===id);check(o?.Estado==="Lista","Solo las órdenes listas permiten aviso o entrega");
 const sale=d.sale.find(x=>x.id===o.Venta);check(sale&&sale.Estado!=="Devuelta","Venta vigente requerida");
 const payload=data48(op,data);
 if(op==="confirmPickup48"){
  check(rights.order.includes("state")&&u.Rol!=="Técnico de laboratorio"&&read(rights,"sale"),"Sin permiso para confirmar entrega y saldo");
  check(sale.Saldo===0,"Cobra el saldo antes de entregar");
  post({k:"order",op:"state",id:o.id,data:{Estado:"Entregada",MotivoHistorial:"Entrega confirmada en el módulo de retiro"}});
 }else{
  check(rights.order.includes("state")||rights.agenda.includes("create"),"Sin permiso para registrar aviso de retiro");
  s.prepare("UPDATE control SET version=version+1 WHERE id=1").run();
 }
 s.prepare("INSERT INTO event18(kind,ref,previous,next,reason,actor) VALUES('delivery48',?,'Lista',?,?,?)").run(o.id,op==="confirmPickup48"?"Entrega":"Aviso",JSON.stringify(payload),u.Usuario);
 return o.id;
}
export function pickupView48(s,d,rights){
 if(read(rights,"order")&&read(rights,"delivery")&&read(rights,"pac"))d.EntregaOperativa48=all(s,"SELECT id,ref,next,reason,actor,stamp FROM event18 WHERE kind='delivery48' ORDER BY id DESC").map(e=>({id:e.id,ref:e.ref,next:e.next,detail:parse(e),actor:e.actor,stamp:e.stamp}));
}
export function verifyPickup48(s,d){
 const checked=new Set();
 for(const e of all(s,"SELECT * FROM event18 WHERE kind='delivery48'")){
  const detail=parse(e),order=d.order.find(o=>o.id===e.ref);
  check(order&&detail&&typeof detail.note==="string"&&detail.note.length>=5&&detail.note.length<=180&&e.previous==="Lista","Constancia de retiro inconsistente");
  if(e.next==="Aviso")check(noticeChannels48.includes(detail.channel)&&noticeOutcomes48.includes(detail.outcome),"Aviso inconsistente");
  else{check(e.next==="Entrega"&&pickupKinds48.includes(detail.receiver)&&detail.verified===true&&!checked.has(e.ref),"Constancia de entrega inconsistente");checked.add(e.ref);
   check(s.prepare("SELECT 1 FROM event18 WHERE kind='order' AND ref=? AND next='Entregada' AND id<?").get(e.ref,e.id),"Entrega sin transición documentada");
  }
 }
}
