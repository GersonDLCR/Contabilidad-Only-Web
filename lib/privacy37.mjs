import {randomUUID} from "node:crypto";
import {check} from "./core.mjs";
import {today} from "./catalog.mjs";
import {isDay} from "./people-helpers.mjs";

export const privacyKinds37=["Acceso","Rectificación","Cancelación","Oposición","Conflicto de representación","Reversión de fusión","Revisión de conservación","Incidente de privacidad"];
export const privacyOps37=["privacyOpen37","privacyReview37","privacyClose37","privacyReject37"];
const all=(sql,q,...args)=>sql.prepare(q).all(...args);
const one=(sql,q,...args)=>sql.prepare(q).get(...args);
export function installPrivacy37(sql,q){
 sql.exec(q("CREATE TABLE privacy37(id INTEGER PRIMARY KEY, case_id TEXT NOT NULL, patient TEXT NOT NULL REFERENCES pac(id), kind TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('Registrado','Revisado','Cerrado','Rechazado')), evidence TEXT NOT NULL, due TEXT NOT NULL, target TEXT REFERENCES pac(id), original_merge TEXT, actor TEXT NOT NULL, stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT"));
 sql.exec(q("CREATE INDEX privacy37_patient ON privacy37(patient,case_id,id)"));
}
function latest(rows){const m=new Map();for(const row of rows)if(!m.has(row.case_id))m.set(row.case_id,row);return [...m.values()];}
const pending=r=>["Registrado","Revisado"].includes(r.state);
const cases=(sql,id)=>latest(all(sql,"SELECT * FROM privacy37 WHERE patient=? ORDER BY id DESC",id));
export function privacyHolds37(sql){return new Set(latest(all(sql,"SELECT * FROM privacy37 ORDER BY id DESC")).filter(r=>r.kind==="Conflicto de representación"&&pending(r)).map(r=>r.patient));}
export function privacyHold37(sql,id){
 return cases(sql,id).some(r=>r.kind==="Conflicto de representación"&&pending(r));
}
export function revokePrivacyConsent37(sql,id,actor,ref){
 const rows=all(sql,"SELECT * FROM consent11 WHERE person=? ORDER BY id DESC",id),seen=new Set();
 for(const r of rows){if(seen.has(r.purpose))continue;seen.add(r.purpose);if(r.status==="Autorizado")sql.prepare("INSERT INTO consent11(person,purpose,status,notice_version,evidence,representation,identity_at,actor) VALUES(?,?,?,?,?,?,?,?)").run(id,r.purpose,"Revocado",r.notice_version,ref,r.representation,r.identity_at,actor);}
}
export function privacyAction37(sql,d,cmd,user){
 const {id,op,data={}}=cmd;
 check(d.pac.some(p=>p.id===id),"Ficha inexistente en esta sede");
 const evidence=typeof data.Referencia==="string"?data.Referencia.trim():"";
 check(evidence.length>=5&&evidence.length<=200,"Referencia interna de 5 a 200 caracteres requerida");
 const rows=cases(sql,id);
 let r,state;
 if(op==="privacyOpen37"){
  check(privacyKinds37.includes(data.Tipo),"Tipo de expediente inválido");
  check(isDay(data.Vence)&&data.Vence>=today(),"Fecha de revisión inválida");
  check(!rows.some(x=>x.kind===data.Tipo&&pending(x)),"Ya existe un expediente pendiente de este tipo");
  const alias=one(sql,"SELECT * FROM aliases11 WHERE source=?",id);
  if(data.Tipo==="Reversión de fusión")check(alias,"La ficha no está consolidada");
  r={case_id:randomUUID(),patient:id,kind:data.Tipo,due:data.Vence,target:data.Tipo==="Reversión de fusión"?alias.target:null,original_merge:data.Tipo==="Reversión de fusión"?JSON.stringify({source:alias.source,target:alias.target,reason:alias.reason,actor:alias.actor,stamp:alias.stamp}):null};state="Registrado";
  if(r.kind==="Conflicto de representación")revokePrivacyConsent37(sql,id,user.Usuario,"Conflicto "+r.case_id);
 }else{
  r=rows.find(x=>x.case_id===data.Expediente);check(r&&pending(r),"Expediente inexistente o finalizado");
  if(op==="privacyReview37"){check(r.state==="Registrado","Expediente ya revisado");state="Revisado";}
  else if(op==="privacyClose37"){
   check(r.state==="Revisado","Requiere revisión previa");
   state="Cerrado";
   if(r.kind==="Reversión de fusión"){
    const first=one(sql,"SELECT * FROM privacy37 WHERE case_id=? ORDER BY id LIMIT 1",r.case_id);
    check(first.actor!==user.Usuario,"La reversión exige otro administrador");
    const alias=one(sql,"SELECT * FROM aliases11 WHERE source=?",id);
    check(alias?.target===r.target&&one(sql,"SELECT active FROM profiles5 WHERE person=?",r.target)?.active===1,"La consolidación cambió; revisa el expediente");
    check(!one(sql,"SELECT source FROM aliases11 WHERE target=?",id),"La ficha tiene otras consolidaciones");
    revokePrivacyConsent37(sql,id,user.Usuario,"Reversión "+r.case_id);
    sql.prepare("DELETE FROM aliases11 WHERE source=?").run(id);
    sql.prepare("UPDATE profiles5 SET active=1 WHERE person=?").run(id);
   }
  }else{check(op==="privacyReject37","Acción inválida");state="Rechazado";}
 }
 sql.prepare("INSERT INTO privacy37(case_id,patient,kind,state,evidence,due,target,original_merge,actor) VALUES(?,?,?,?,?,?,?,?,?)").run(r.case_id,id,r.kind,state,evidence,r.due,r.target,r.original_merge,user.Usuario);
 sql.prepare("UPDATE control SET version=version+1 WHERE id=1").run();
 return r.case_id;
}
export function privacyView37(sql,d,rights){
 if(!rights.pac.includes("privacy37"))return;
 const by=new Map();
 for(const r of all(sql,"SELECT * FROM privacy37 ORDER BY id DESC")){if(!by.has(r.patient))by.set(r.patient,[]);by.get(r.patient).push(r);}
 for(const p of d.pac){const history=by.get(p.id)||[];p.Privacidad37=latest(history).map(r=>({...r,history:history.filter(x=>x.case_id===r.case_id)}));}
}
export function verifyPrivacy37(sql){
 const grouped=new Map();
 for(const r of all(sql,"SELECT * FROM privacy37 ORDER BY id")){
  const last=grouped.get(r.case_id);
  check(privacyKinds37.includes(r.kind)&&isDay(r.due)&&(!last?r.state==="Registrado":last.patient===r.patient&&last.kind===r.kind&&last.due===r.due&&last.target===r.target&&last.original_merge===r.original_merge&&pending(last)&&(r.state==="Rechazado"||last.state==="Registrado"&&r.state==="Revisado"||last.state==="Revisado"&&r.state==="Cerrado")),"Historial de privacidad incoherente");
  grouped.set(r.case_id,r);
 }
}
