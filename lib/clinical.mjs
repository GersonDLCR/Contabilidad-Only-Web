import { check, run } from './core.mjs';
export const ddl6 = [
  'CREATE TABLE clinical6 (id INTEGER PRIMARY KEY, patient TEXT NOT NULL REFERENCES pac(id), appointment TEXT REFERENCES agenda(id), prescription TEXT REFERENCES rx(id), day TEXT NOT NULL, professional TEXT NOT NULL, reason TEXT NOT NULL, history TEXT NOT NULL, findings TEXT NOT NULL, assessment TEXT NOT NULL, plan TEXT NOT NULL, followup TEXT NOT NULL, actor TEXT NOT NULL, created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT',
  'CREATE INDEX clinical6_patient ON clinical6(patient,day)',
];
export function installClinical(sql,q){ for(const s of ddl6) sql.exec(q(s)); }
export function clinicalPost(sql,d,cmd,user,rights){
  check(!cmd.id && (cmd.op || 'save') === 'save','La atención registrada es inmutable');
  const a=cmd.data || {};
  const p=d.pac.find(p=>p.id===a.Paciente);
  check(p && p.Tipo!=='Empresa' && sql.prepare('SELECT active FROM profiles5 WHERE person=?').get(p.id)?.active,'Selecciona un paciente activo');
  check(rights.pac.includes('read'),'Sin acceso al paciente');
  for(const [field,key] of [['Cita','agenda'],['Receta','rx']]) if(a[field]){
    check(rights[key].includes('read'),'Sin acceso al documento vinculado');
    const ref=d[key].find(r=>r.id===a[field]);
    check(ref?.Paciente===p.id,'El documento pertenece a otro paciente');
    if(key==='agenda') {
      check(ref.Estado==='Atendida','La cita debe estar atendida');
      check(!sql.prepare('SELECT id FROM clinical6 WHERE appointment=?').get(ref.id),'La cita ya tiene una atención registrada');
    }
  }
  const r=run(d,cmd,user);
  const row=sql.prepare('INSERT INTO clinical6(patient,appointment,prescription,day,professional,reason,history,findings,assessment,plan,followup,actor) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(r.Paciente,r.Cita||null,r.Receta||null,r.Fecha,r.Profesional,r.Motivo,r.Antecedentes,r.Hallazgos,r.Evaluación,r.Plan,r.Control,user.Usuario);
  sql.prepare('UPDATE control SET version=version+1 WHERE id=1').run();
  return {id:'CLI-'+row.lastInsertRowid};
}
export function clinicalView(sql,d,rights){
  if(!rights.clinical.includes('read')) return;
  d.clinical=sql.prepare('SELECT * FROM clinical6 ORDER BY day DESC,id DESC').all().map(r=>({id:'CLI-'+r.id,Paciente:r.patient,Cita:rights.agenda.includes('read')?r.appointment||'':'',Receta:rights.rx.includes('read')?r.prescription||'':'',Fecha:r.day,Profesional:r.professional,Motivo:r.reason,Antecedentes:r.history,Hallazgos:r.findings,Evaluación:r.assessment,Plan:r.plan,Control:r.followup,Registro:r.created+' UTC',Autor:r.actor}));
}
