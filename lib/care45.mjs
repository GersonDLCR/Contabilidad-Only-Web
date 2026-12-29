import {check} from "./core.mjs";
import {cancelReasons45,followStates45} from "./care-workspace45.mjs";
const all=(s,q,...a)=>s.prepare(q).all(...a),one=(s,q,...a)=>s.prepare(q).get(...a);
const allowed=(rights,k,action="read")=>rights[k]?.includes("read")&&rights[k].includes(action);
export function installCare45(sql){
 sql.exec(`CREATE TABLE IF NOT EXISTS appointment_event45(id INTEGER PRIMARY KEY,site INTEGER NOT NULL REFERENCES sites(id),appointment TEXT NOT NULL,kind TEXT NOT NULL,previous_day TEXT,previous_time TEXT,day TEXT NOT NULL,time TEXT NOT NULL,previous_state TEXT,state TEXT NOT NULL,reason TEXT NOT NULL,actor TEXT NOT NULL REFERENCES user(id),created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT;
 CREATE INDEX IF NOT EXISTS appointment_event45_scope ON appointment_event45(site,appointment,id DESC);
 CREATE TABLE IF NOT EXISTS care_followup45(id INTEGER PRIMARY KEY,site INTEGER NOT NULL REFERENCES sites(id),kind TEXT NOT NULL CHECK(kind IN ('rx','clinical')),source TEXT NOT NULL,patient TEXT NOT NULL,state TEXT NOT NULL CHECK(state IN ('Pendiente','Agendado','Completado','Retirado')),appointment TEXT,attention INTEGER,reason TEXT NOT NULL CHECK(length(reason) BETWEEN 10 AND 200),actor TEXT NOT NULL REFERENCES user(id),created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT;
 CREATE INDEX IF NOT EXISTS care_followup45_scope ON care_followup45(site,kind,source,id DESC);`);
 for(const table of ["appointment_event45","care_followup45"])for(const action of ["UPDATE","DELETE"])sql.exec(`CREATE TRIGGER IF NOT EXISTS ${table}_no_${action.toLowerCase()} BEFORE ${action} ON ${table} BEGIN SELECT RAISE(ABORT,'Historial protegido'); END;`);
}
const appointment=(local,id)=>one(local,"SELECT * FROM agenda WHERE id=?",id);
function source(local,kind,id){
 if(kind==="rx")return one(local,"SELECT id,Paciente patient,Fecha day,Control control FROM rx WHERE id=?",id);
 if(kind==="clinical"&&/^CLI-\d+$/.test(id||""))return one(local,"SELECT id,patient,day,followup control FROM clinical6 WHERE id=?",Number(id.slice(4)));
}
export function guardAppointment45(sql,site,cmd,before){
 if(cmd.k!=="agenda")return;
 if(cmd.op==="state"&&cmd.data.Estado==="Cancelada")check(cancelReasons45.includes(cmd.data.Motivo45||"Sin especificar"),"Motivo de cancelación inválido");
 if((cmd.op||"save")==="save"&&cmd.id){
  const old=before.agenda.find(a=>a.id===cmd.id);
  if(old&&cmd.data.Paciente!==old.Paciente)check(!one(sql,"SELECT 1 FROM care_followup45 WHERE site=? AND appointment=?",site,cmd.id),"No se puede cambiar el paciente de una cita vinculada a un seguimiento");
 }
}
export function recordAppointment45(sql,local,site,user,cmd,before,result){
 if(cmd.k!=="agenda"||!["save","state"].includes(cmd.op||"save"))return;
 const a=appointment(local,result.id),old=before.agenda.find(x=>x.id===result.id);
 if(!a)return;
 const kind=!old?"Alta":cmd.op==="state"?"Estado":old.Fecha!==a.Fecha||old.Hora!==a.Hora||old.Profesional!==a.Profesional?"Reprogramada":"Actualización";
 sql.prepare("INSERT INTO appointment_event45(site,appointment,kind,previous_day,previous_time,day,time,previous_state,state,reason,actor) VALUES(?,?,?,?,?,?,?,?,?,?,?)").run(site,a.id,kind,old?.Fecha??null,old?.Hora??null,a.Fecha,a.Hora,old?.Estado??null,a.Estado,cmd.op==="state"&&a.Estado==="Cancelada"?cmd.data.Motivo45||"Sin especificar":"",user.id);
}
export function saveFollowup45(sql,local,site,user,rights,data){
 const {kind,source:id,state,revision}=data;
 check(["rx","clinical"].includes(kind)&&allowed(rights,kind,"create")&&allowed(rights,"pac"),"Sin permiso para seguimiento clínico");
 check(followStates45.includes(state),"Estado de seguimiento inválido");
 const s=source(local,kind,id);check(s?.control,"El documento no tiene control indicado");
 check(one(local,"SELECT person FROM profiles5 WHERE person=? AND active=1",s.patient),"Paciente no activo");
 const prior=one(sql,"SELECT * FROM care_followup45 WHERE site=? AND kind=? AND source=? ORDER BY id DESC LIMIT 1",site,kind,id);
 check((prior?.id??null)===revision,"El seguimiento cambió; recarga la página");
 const reason=String(data.reason||"").trim();check(reason.length>=10&&reason.length<=200,"Indica un motivo de 10 a 200 caracteres");
 let a=null,attention=null;
 if(["Agendado","Completado"].includes(state)){
  check(allowed(rights,"agenda"),"Se requiere acceso a citas");
  a=appointment(local,String(data.appointment||""));check(a&&a.Paciente===s.patient&&a.Fecha>=s.day,"Selecciona una cita posterior del mismo paciente");
  if(state==="Agendado")check(["Programada","Confirmada","En sala"].includes(a.Estado),"La cita debe estar pendiente de atención");
  else {
   check(allowed(rights,"clinical")&&a.Estado==="Atendida","La cita debe estar atendida y tener evidencia clínica");
   attention=one(local,"SELECT id FROM clinical6 WHERE patient=? AND appointment=? AND day>=?",s.patient,a.id,s.day);
   check(attention&&(kind!=="clinical"||attention.id!==s.id),"Falta una atención clínica distinta vinculada al control");
   if(kind==="rx"){const c=one(local,"SELECT prescription FROM clinical6 WHERE id=?",attention.id);check(c.prescription!==id,"La atención original no acredita un control posterior");}
  }
 }
 sql.prepare("INSERT INTO care_followup45(site,kind,source,patient,state,appointment,attention,reason,actor) VALUES(?,?,?,?,?,?,?,?,?)").run(site,kind,id,s.patient,state,a?.id??null,attention?.id??null,reason,user.id);
}
export function careView45(sql,site,d,rights){
 if(allowed(rights,"agenda"))d.HistorialCitas45=all(sql,"SELECT id,appointment,kind,previous_day,previous_time,day,time,previous_state,state,reason,created FROM appointment_event45 WHERE site=? ORDER BY id DESC",site);
 if(allowed(rights,"pac")&&(allowed(rights,"rx")||allowed(rights,"clinical"))){
  const rows=all(sql,"SELECT id,kind,source,state,appointment,reason,created FROM care_followup45 WHERE site=? AND id IN (SELECT max(id) FROM care_followup45 WHERE site=? GROUP BY kind,source) ORDER BY id DESC",site,site);
  d.Seguimientos45=rows.filter(r=>allowed(rights,r.kind)&&(d[r.kind]||[]).some(x=>x.id===r.source)).map(r=>({...r,appointment:allowed(rights,"agenda")?r.appointment:null}));
 }
}
export function verifyCare45(sql,scope){
 for(const e of all(sql,"SELECT * FROM appointment_event45"))check(appointment(scope(sql,e.site),e.appointment),"Cita histórica inexistente");
 for(const e of all(sql,"SELECT * FROM care_followup45")){
  const local=scope(sql,e.site),s=source(local,e.kind,e.source);
  check(s&&s.patient===e.patient,"Origen de seguimiento inconsistente");
  if(e.appointment)check(appointment(local,e.appointment)?.Paciente===e.patient,"Cita de seguimiento inconsistente");
  if(e.state==="Completado")check(one(local,"SELECT id FROM clinical6 WHERE id=? AND patient=? AND appointment=?",e.attention,e.patient,e.appointment),"Evidencia de seguimiento inexistente");
 }
}
