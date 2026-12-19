import {privacyHold37,privacyHolds37} from "./privacy37.mjs";
import {check} from "./core.mjs";
import {today} from "./catalog.mjs";
import {createHash} from "node:crypto";
import { ageOn,isDay,parseContacts,normalizedDoc,normalizedName,consentPurposes,representationKinds,rucChecksum } from "./people-helpers.mjs";
export const ddl11=[
 "CREATE TABLE aliases11(source TEXT PRIMARY KEY REFERENCES pac(id),target TEXT NOT NULL REFERENCES pac(id),reason TEXT NOT NULL,actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,CHECK(source<>target)) STRICT",
 "CREATE INDEX aliases11_target ON aliases11(target)",
 "CREATE TABLE representation11(id INTEGER PRIMARY KEY,patient TEXT NOT NULL REFERENCES pac(id),representative TEXT NOT NULL REFERENCES pac(id),relation TEXT NOT NULL,evidence TEXT NOT NULL,valid_from TEXT NOT NULL,valid_until TEXT NOT NULL,patient_fp TEXT NOT NULL,representative_fp TEXT NOT NULL,actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,revoked TEXT,revoked_by TEXT,revoke_reason TEXT,CHECK(patient<>representative)) STRICT",
 "CREATE INDEX representation11_patient ON representation11(patient,id)",
 "CREATE TABLE consent11(id INTEGER PRIMARY KEY,person TEXT NOT NULL REFERENCES pac(id),purpose TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('Autorizado','Denegado','Revocado')),notice_version TEXT NOT NULL,evidence TEXT NOT NULL,representation INTEGER REFERENCES representation11(id),identity_at TEXT NOT NULL,actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT",
 "CREATE INDEX consent11_person ON consent11(person,purpose,id)",
 "CREATE TABLE identity11(id INTEGER PRIMARY KEY,person TEXT NOT NULL REFERENCES pac(id),fingerprint TEXT NOT NULL,evidence TEXT NOT NULL,actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT",
 "CREATE INDEX identity11_person ON identity11(person,id)",
];
export function installPeopleMore(sql,q){for(const stmt of ddl11)sql.exec(q(stmt));}
export const peopleOps=["merge","represent","revokeRepresentation","consent","verifyIdentity","importContacts"];
const fingerprint=(p,kind)=>createHash("sha256").update(JSON.stringify([p.Nombre,p.Tipo,kind,p.Documento||"",p.Nacimiento||""])).digest("hex");
const all=(sql,q,...args)=>sql.prepare(q).all(...args);
const one=(sql,q,...args)=>sql.prepare(q).get(...args);
function text(v,label,min=1,max=200){
 const s=typeof v==="string"?v.trim():"";
 check(s.length>=min&&s.length<=max,label+" inválido");
 return s;
}
function ali(sql,id){return one(sql,"SELECT * FROM aliases11 WHERE source=?",id);}
const isMinor=(p,day)=>{const a=ageOn(p?.Nacimiento,day);return a!==null&&a<18;};
const adult=(p,day)=>{const a=ageOn(p?.Nacimiento,day);return a!==null&&a>=18&&p.Tipo!=="Empresa";};
export function mergeCandidate(a,b){
 const aDoc=normalizedDoc(a.Documento),bDoc=normalizedDoc(b.Documento);
 if((a.Tipo==="Empresa")!==(b.Tipo==="Empresa"))return false;
 if(aDoc&&bDoc&&aDoc!==bDoc)return false;
 if(a.Nacimiento&&b.Nacimiento&&a.Nacimiento!==b.Nacimiento)return false;
 // A matching document plus name, or matching name and known birth.
 return !!normalizedName(a.Nombre)&&normalizedName(a.Nombre)===normalizedName(b.Nombre)&&(
    (!!aDoc&&aDoc===bDoc)|| (!!a.Nacimiento&&a.Nacimiento===b.Nacimiento));
}
function activeRep(row,day,byId,profiles){
 return !row.revoked && row.valid_from<=day && day<=row.valid_until &&
   isMinor(byId.get(row.patient),day)&&adult(byId.get(row.representative),day)&&
   !!profiles.get(row.patient)?.active&&!!profiles.get(row.representative)?.active&&
   row.patient_fp===fingerprint(byId.get(row.patient),profiles.get(row.patient).kind)&&
   row.representative_fp===fingerprint(byId.get(row.representative),profiles.get(row.representative).kind);
}
// Evaluación en servidor de una autorización concreta. Nunca convierte la marca antigua en evidencia.
export function currentConsent(sql,d,id,purpose){
 const p=d.pac.find(x=>x.id===id),row=one(sql,"SELECT * FROM consent11 WHERE person=? AND purpose=? ORDER BY id DESC LIMIT 1",id,purpose);
 const profiles=new Map(all(sql,"SELECT * FROM profiles5").map(p=>[p.person,p]));
 if(privacyHold37(sql,id)||!p||!profiles.get(id)?.active||row?.status!=="Autorizado"||row.identity_at!==fingerprint(p,profiles.get(id).kind))return null;
 if(row.representation){
  const rep=one(sql,"SELECT * FROM representation11 WHERE id=?",row.representation);
  if(!rep||rep.patient!==id||!activeRep(rep,today(),new Map(d.pac.map(x=>[x.id,x])),profiles))return null;
 }else if(!adult(p,today()))return null;
 return row.id;
}
export function peopleMorePost(sql,d,cmd,user,saveOne){
 const {op,id,data={}}=cmd,day=today();
 const byId=new Map(d.pac.map(p=>[p.id,p]));
 const profiles=new Map(all(sql,"SELECT * FROM profiles5").map(p=>[p.person,p]));
 const getActive=id=>{
   check(typeof id==="string"&&byId.has(id)&&profiles.get(id)?.active&&!ali(sql,id),"Selecciona una ficha activa de esta sede");
   return byId.get(id);
 };
 const touch=ref=>{sql.prepare("UPDATE control SET version=version+1 WHERE id=1").run();return {id:ref};};
 if(op==="importContacts"){
   check(user.Rol==="Administrador","Importación reservada a administración");
   const rows=parseContacts(data.CSV);
   check(data.Confirmar===true,"Confirma la importación");
   const ids=[];
   for(const [i,row] of rows.entries()){
     try{ids.push(saveOne({k:"pac",data:row}).id);}
     catch(e){throw Error("Fila "+(i+2)+": "+(e.code?"Registro inválido o duplicado":e.message));}
   }
   return {id:"Importación de "+ids.length+" fichas: "+ids[0]+" a "+ids.at(-1)};
 }
 if(op==="merge"){
   check(user.Rol==="Administrador","Fusión reservada a administración");
   const source=getActive(id), target=getActive(data.Destino);
   check(source.id!==target.id && mergeCandidate(source,target),"Las fichas no tienen evidencia de coincidencia suficiente");
   const aKind=profiles.get(id).kind,bKind=profiles.get(target.id).kind;
   check(!source.Documento||!target.Documento||aKind===bKind||aKind==="Otro"||bKind==="Otro","Tipos de documento distintos");
   check(data.Confirmar===true,"Confirma la consolidación");
   check(!privacyHold37(sql,id)&&!privacyHold37(sql,target.id),"Resuelve primero el conflicto de representación");
   const conflict=["Teléfono","Correo"].some(k=>source[k]&&target[k]&&String(source[k]).trim().toLowerCase()!==String(target[k]).trim().toLowerCase());
   if(conflict)check(data.ContactosRevisados===true,"Revisa y confirma los datos de contacto discrepantes");
   check(!one(sql,"SELECT source FROM aliases11 WHERE target=?",id),"Consolida primero las fichas de origen sin otras fichas vinculadas");
   check(!one(sql,"SELECT id FROM links5 WHERE active=1 AND (patient=? OR contact=?)",id,id),"Finaliza los vínculos activos de la ficha de origen");
   check(!all(sql,"SELECT * FROM representation11").some(r=>activeRep(r,day,byId,profiles)&&(r.patient===id||r.representative===id)),"Finaliza las representaciones vigentes de la ficha de origen");
   check(!d.agenda.some(r=>r.Paciente===id&&!["Atendida","Cancelada"].includes(r.Estado)) &&
     !d.quote.some(r=>[r.Paciente,r.Responsable].includes(id)&&r.Estado==="Vigente"&&r.Vigencia>=day) &&
     !d.reserve.some(r=>r.Paciente===id&&r.Estado==="Reservada") &&
     !d.order.some(r=>r.Paciente===id&&!["Entregada","Cancelada"].includes(r.Estado)),
     "Resuelve las citas, cotizaciones, reservas y órdenes pendientes antes de consolidar");
   // Require the primary profile to retain the known identity, without changing original documents.
   check(!source.Documento || normalizedDoc(source.Documento)===normalizedDoc(target.Documento),"Conserva el documento conocido en la ficha principal");
   check(!source.Nacimiento || source.Nacimiento===target.Nacimiento,"Conserva el nacimiento conocido en la ficha principal");
   sql.prepare("INSERT INTO aliases11(source,target,reason,actor) VALUES(?,?,?,?)").run(id,target.id,text(data.Motivo,"Motivo",10)+(conflict?" · Contactos discrepantes revisados":""),user.Usuario);
   sql.prepare("UPDATE profiles5 SET active=0 WHERE person=?").run(id);
   return touch(id+" → "+target.id);
 }
 const p=getActive(id);
 if(op==="represent"){
   const rep=getActive(data.Representante);
   check(isMinor(p,day)&&adult(rep,day)&&p.id!==rep.id,"Requiere menor y representante adulto con nacimiento conocido");
   check(representationKinds.includes(data.Relación),"Relación no válida");
   check(isDay(data.Desde)&&isDay(data.Hasta)&&data.Desde<=day&&data.Hasta>=day&&data.Desde<=data.Hasta,"Vigencia inválida");
   check(!all(sql,"SELECT * FROM representation11 WHERE patient=?",id).some(r=>r.representative===rep.id&&activeRep(r,day,byId,profiles)),"Representación vigente duplicada");
   const row=sql.prepare("INSERT INTO representation11(patient,representative,relation,evidence,valid_from,valid_until,patient_fp,representative_fp,actor) VALUES(?,?,?,?,?,?,?,?,?)")
     .run(id,rep.id,data.Relación,text(data.Evidencia,"Referencia documental",3),data.Desde,data.Hasta,fingerprint(p,profiles.get(id).kind),fingerprint(rep,profiles.get(rep.id).kind),user.Usuario);
   return touch("REP-"+row.lastInsertRowid);
 }
 if(op==="revokeRepresentation"){
   const row=one(sql,"SELECT * FROM representation11 WHERE id=?",Number(data.Representación));
   check(row?.patient===id&&!row.revoked,"Representación inexistente o finalizada");
   sql.prepare("UPDATE representation11 SET revoked=?,revoked_by=?,revoke_reason=? WHERE id=?").run(day,user.Usuario,text(data.Motivo,"Motivo",5),row.id);
   return touch("REP-"+row.id);
 }
 if(op==="consent"){
   check(p.Tipo!=="Empresa","Registra consentimientos de personas");
   check(consentPurposes.includes(data.Finalidad)&&["Autorizado","Denegado","Revocado"].includes(data.Estado),"Finalidad o decisión inválida");
   const rep=data.Representación?one(sql,"SELECT * FROM representation11 WHERE id=?",Number(data.Representación)):null;
   if(data.Estado==="Autorizado"){
     check(!privacyHold37(sql,id),"Resuelve primero el conflicto de representación");
     check(adult(p,day)||isMinor(p,day),"Registra el nacimiento para determinar quién autoriza");
     if(isMinor(p,day))check(rep?.patient===id&&activeRep(rep,day,byId,profiles),"Requiere representación vigente del menor");
     else check(!rep&&!data.Representación,"La persona adulta autoriza por sí misma");
   }else if(data.Representación)check(rep?.patient===id,"Representación de otra ficha");
   const row=sql.prepare("INSERT INTO consent11(person,purpose,status,notice_version,evidence,representation,identity_at,actor) VALUES(?,?,?,?,?,?,?,?)")
     .run(id,data.Finalidad,data.Estado,text(data.Versión,"Versión del aviso",1,60),text(data.Evidencia,"Referencia de evidencia",3),rep?.id||null,fingerprint(p,profiles.get(id).kind),user.Usuario);
   return touch("CON-"+row.lastInsertRowid);
 }
 if(op==="verifyIdentity"){
   const kind=profiles.get(id).kind;
   const patterns={DNI:/^\d{8}$/,RUC:/^(10|15|16|17|20)\d{9}$/,CE:/^[A-Z0-9]{6,12}$/,Pasaporte:/^[A-Z0-9]{5,15}$/};
   check(patterns[kind]?.test(p.Documento)&&(kind!=="RUC"||rucChecksum(p.Documento)),"Define un tipo y documento de formato válido");
   check(data.Confirmar===true,"Confirma la revisión documental");
   const row=sql.prepare("INSERT INTO identity11(person,fingerprint,evidence,actor) VALUES(?,?,?,?)")
     .run(id,fingerprint(p,kind),text(data.Evidencia,"Referencia de verificación",3),user.Usuario);
   return touch("IDE-"+row.lastInsertRowid);
 }
 throw Error("Acción inválida");
}

export function peopleMoreView(sql,d,rights){
 if(!rights.pac.includes("read"))return;
 const day=today(),holds=privacyHolds37(sql);
 const repDetails=rights.pac.includes("represent"),consentDetails=rights.pac.includes("consent"),identityDetails=rights.pac.includes("identity");
 const byId=new Map(d.pac.map(p=>[p.id,p])),profiles=new Map(all(sql,"SELECT * FROM profiles5").map(p=>[p.person,p]));
 const aliases=all(sql,"SELECT * FROM aliases11"),represent=all(sql,"SELECT * FROM representation11 ORDER BY id DESC"),
   consent=all(sql,"SELECT * FROM consent11 ORDER BY id DESC"),identity=all(sql,"SELECT * FROM identity11 ORDER BY id DESC");
 const group=(rows,key)=>{const m=new Map();for(const r of rows){if(!m.has(r[key]))m.set(r[key],[]);m.get(r[key]).push(r);}return m;};
 const byName=group(d.pac.map(p=>({person:p,name:normalizedName(p.Nombre)})),"name");
 const aliasByTarget=group(aliases,"target"),aliasBySource=group(aliases,"source"),repGroup=group(represent,"patient"),consentGroup=group(consent,"person"),identityGroup=group(identity,"person");
 const until=new Date(Date.parse(day)+6*86400000).toISOString().slice(0,10);
 for(const p of d.pac){
   const age=ageOn(p.Nacimiento,day),prior=aliasBySource.get(p.id)?.[0];
   p.Segmento=p.Tipo==="Empresa"?"Empresa":age===null?"Edad sin registrar":age<18?"Menor de edad":age>=60?"Adulto mayor":"Adulto";
   p.FichaPrincipal=prior?.target||"";
   p.FichasConsolidadas=(aliasByTarget.get(p.id)||[]).map(a=>a.source);
   if(rights.pac.includes("merge"))p.Fusiones=[...(aliasByTarget.get(p.id)||[]),...(prior?[prior]:[])];
   if(rights.pac.includes("merge"))p.CandidatasFusion=(byName.get(normalizedName(p.Nombre))||[]).map(x=>x.person).filter(x=>x.id!==p.id&&x.Estado==="Activo"&&!aliasBySource.has(x.id)&&mergeCandidate(p,x)).map(x=>x.id);
   const reps=repGroup.get(p.id)||[];
   p.Representaciones=reps.map(r=>({id:r.id,Contacto:r.representative,Relación:r.relation,Desde:r.valid_from,Hasta:r.valid_until,Estado:activeRep(r,day,byId,profiles)?"Vigente":r.revoked?"Finalizada":"No vigente",...(repDetails?{Evidencia:r.evidence,Usuario:r.actor,Registro:r.stamp,Revocación:r.revoke_reason}: {})}));
   const current=new Map();
   for(const row of consentGroup.get(p.id)||[])if(!current.has(row.purpose))current.set(row.purpose,row);
   const hold=holds.has(p.id);
   p.PermisosContacto=consentPurposes.map(purpose=>{
     const row=current.get(purpose);
     const authorized=!hold && row?.status==="Autorizado" && row.identity_at===fingerprint(p,profiles.get(p.id).kind) && p.Estado==="Activo" && (row.representation?
       reps.some(r=>r.id===row.representation&&activeRep(r,day,byId,profiles)):adult(p,day));
     return {Finalidad:purpose,Estado:authorized?"Autorizado":row?.status==="Autorizado"?"Revisar":row?.status||"Sin evidencia"};
   });
   if(consentDetails)p.HistorialConsentimiento=(consentGroup.get(p.id)||[]).map(r=>({id:r.id,Finalidad:r.purpose,Estado:r.status,Versión:r.notice_version,Evidencia:r.evidence,Representación:r.representation,Usuario:r.actor,Registro:r.stamp}));
   const last=identityGroup.get(p.id)?.[0];
   p.IdentidadRevisada=last&&last.fingerprint===fingerprint(p,profiles.get(p.id).kind)?"Revisión documental registrada":"Sin revisión vigente";
   if(identityDetails&&last)p.DetalleIdentidad={Evidencia:last.evidence,Usuario:last.actor,Registro:last.stamp};
   const allowReminder=p.PermisosContacto.some(x=>x.Finalidad===consentPurposes[0]&&x.Estado==="Autorizado");
   p.Recordatorios=[];
   if(allowReminder){
     // For a minor, do not use the child's contact details. Use valid representative's channel.
     const row=current.get(consentPurposes[0]),recipient=row.representation?byId.get(reps.find(r=>r.id===row.representation)?.representative):p;
     if(!recipient||recipient.Canal==="Sin preferencia"||!recipient[recipient.Canal==="Correo"?"Correo":"Teléfono"])continue;
     // Only current primary profile reminders, from already authorized modules.
     const ids=new Set([p.id,...p.FichasConsolidadas]);
     for(const [key,field] of [["agenda","Fecha"],["rx","Control"],["clinical","Control"]]){
       if(!rights[key].includes("read"))continue;
       for(const r of d[key])if(ids.has(r.Paciente)&&r[field]>=day&&r[field]<=until&&(key!=="agenda"||["Programada","Confirmada"].includes(r.Estado)))
         p.Recordatorios.push({id:r.id,Tipo:key,Fecha:r[field],Canal:recipient.Canal,Contacto:recipient.id});
     }
   }
 }
}
export function verifyPeopleMore(sql){
 const aliases=all(sql,"SELECT * FROM aliases11"),ids=new Set(aliases.map(a=>a.source));
 const reps=new Map(all(sql,"SELECT * FROM representation11").map(r=>[r.id,r]));
 for(const c of all(sql,"SELECT * FROM consent11"))check(!c.representation||reps.get(c.representation)?.patient===c.person,"Consentimiento con representación incoherente");
 for(const row of aliases)check(!ids.has(row.target)&&one(sql,"SELECT active FROM profiles5 WHERE person=?",row.source)?.active===0,"Consolidación de fichas incoherente");
}
