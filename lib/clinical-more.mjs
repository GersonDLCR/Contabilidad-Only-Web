import {createHash,randomBytes,randomUUID,createCipheriv,createDecipheriv} from "node:crypto";
import {check,run} from "./core.mjs";
import {today} from "./catalog.mjs";
import {save} from "./store.mjs";
import {scope} from "./sites.mjs";
import {serviceKey} from "./vault.mjs";
import {normalizedName,isDay} from "./people-helpers.mjs";
import {currentConsent,peopleMoreView} from "./people-more.mjs";
import {peopleView} from "./people.mjs";
import {clinicalView} from "./clinical.mjs";
import {clock,weekday,intersects,carePurpose,clinicalKinds,fileLimit} from "./clinical-helpers.mjs";

const globalDDL=[
 "CREATE TABLE specialists12(id TEXT PRIMARY KEY,company INTEGER NOT NULL REFERENCES companies(id),name TEXT NOT NULL,credential TEXT NOT NULL,uid TEXT REFERENCES user(id),active INTEGER NOT NULL CHECK(active IN(0,1)),UNIQUE(company,uid)) STRICT",
 "CREATE TABLE professionalnames12(company INTEGER NOT NULL REFERENCES companies(id),name_key TEXT NOT NULL,professional TEXT NOT NULL REFERENCES specialists12(id),PRIMARY KEY(company,name_key)) STRICT",
 "CREATE TABLE availability12(id INTEGER PRIMARY KEY,professional TEXT NOT NULL REFERENCES specialists12(id),site INTEGER NOT NULL REFERENCES sites(id),weekday INTEGER NOT NULL CHECK(weekday BETWEEN 1 AND 7),start INTEGER NOT NULL CHECK(start BETWEEN 0 AND 1439),end INTEGER NOT NULL CHECK(end BETWEEN 1 AND 1440),CHECK(start<end)) STRICT",
 "CREATE INDEX availability12_pro ON availability12(professional,weekday)",
];
const localDDL=[
 "CREATE TABLE agenda12(appointment TEXT PRIMARY KEY REFERENCES agenda(id),professional TEXT REFERENCES specialists12(id),duration INTEGER NOT NULL CHECK(duration BETWEEN 5 AND 240)) STRICT",
 "CREATE TABLE documents12(id TEXT PRIMARY KEY,rx TEXT UNIQUE REFERENCES rx(id),clinical INTEGER UNIQUE REFERENCES clinical6(id),professional TEXT REFERENCES specialists12(id),consent INTEGER REFERENCES consent11(id),CHECK((rx IS NOT NULL)+(clinical IS NOT NULL)=1)) STRICT",
 "CREATE TABLE attachments12(id TEXT PRIMARY KEY,doc TEXT NOT NULL REFERENCES documents12(id),name TEXT NOT NULL,mime TEXT NOT NULL,size INTEGER NOT NULL CHECK(size BETWEEN 1 AND 524288),hash TEXT NOT NULL,encrypted BLOB NOT NULL,actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT",
 "CREATE INDEX attachments12_doc ON attachments12(doc)",
 "CREATE TABLE amendments12(id INTEGER PRIMARY KEY,doc TEXT NOT NULL REFERENCES documents12(id),field TEXT NOT NULL,motive TEXT NOT NULL,content TEXT NOT NULL,actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT",
 "CREATE INDEX amendments12_doc ON amendments12(doc)",
 "CREATE TABLE attestations12(id INTEGER PRIMARY KEY,doc TEXT NOT NULL REFERENCES documents12(id),professional TEXT NOT NULL REFERENCES specialists12(id),uid TEXT NOT NULL REFERENCES user(id),actor TEXT NOT NULL,hash TEXT NOT NULL,consent INTEGER NOT NULL REFERENCES consent11(id),stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT",
 "CREATE INDEX attestations12_doc ON attestations12(doc)",
 "CREATE TABLE reminders12(id INTEGER PRIMARY KEY,person TEXT NOT NULL REFERENCES pac(id),kind TEXT NOT NULL,reference TEXT NOT NULL,day TEXT NOT NULL,recipient TEXT NOT NULL REFERENCES pac(id),channel TEXT NOT NULL,outcome TEXT NOT NULL,actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT",
 "CREATE INDEX reminders12_person ON reminders12(person,kind,reference,day)",
];
export function installClinicalGlobal(sql){for(const s of globalDDL)sql.exec(s);}
export function installClinicalMore(sql,q){for(const s of localDDL)sql.exec(q(s));}
const all=(sql,q,...v)=>sql.prepare(q).all(...v), one=(sql,q,...v)=>sql.prepare(q).get(...v);
const touch=sql=>sql.prepare("UPDATE control SET version=version+1 WHERE id=1").run();
const hash=value=>createHash("sha256").update(value).digest("hex");
const txt=(v,label,min=1,max=200)=>{const x=typeof v==="string"?v.trim():"";check(x.length>=min&&x.length<=max,label+" inválido");return x;};
const companyOf=(sql,site)=>one(sql,"SELECT company FROM sites WHERE id=?",site).company;
const companySites=(sql,company)=>all(sql,"SELECT id FROM sites WHERE company=? ORDER BY id",company).map(x=>x.id);
const directory=(sql,company)=>all(sql,"SELECT * FROM specialists12 WHERE company=? ORDER BY name,id",company);
const keyMap=(sql,company)=>new Map(all(sql,"SELECT name_key,professional FROM professionalnames12 WHERE company=?",company).map(x=>[x.name_key,x.professional]));
const openAppointment=a=>!["Cancelada","Atendida"].includes(a.Estado);
const provider=(sql,company,id)=>one(sql,"SELECT * FROM specialists12 WHERE company=? AND id=?",company,id);
function rowsFor(sql,site){
 const local=scope(sql,site),meta=new Map(all(local,"SELECT * FROM agenda12").map(r=>[r.appointment,r]));
 return all(local,"SELECT id,Paciente,Fecha,Hora,Profesional,Estado FROM agenda").map(a=>({...a,site,duration:meta.get(a.id)?.duration||30,professional:meta.get(a.id)?.professional||null}));
}
const proKey=(row,names)=>row.professional||names.get(normalizedName(row.Profesional))||"name:"+normalizedName(row.Profesional);
function companyRows(sql,company){return companySites(sql,company).flatMap(s=>rowsFor(sql,s));}
function conflict(a,b,names){
 if(a.Estado==="Cancelada"||b.Estado==="Cancelada"||a.Fecha!==b.Fecha)return false;
 if(!intersects(clock(a.Hora),clock(a.Hora)+a.duration,clock(b.Hora),clock(b.Hora)+b.duration))return false;
 return (a.site===b.site&&a.Paciente===b.Paciente)||proKey(a,names)===proKey(b,names);
}
const slotFits=(windows,site,day,start,end)=>windows.some(w=>w.site===site&&w.weekday===weekday(day)&&w.start<=start&&end<=w.end);
export const calendarAdminOps=["professional","availability","removeAvailability"];
export function manageCalendar(sql,site,cmd,user){
 check(user.Rol==="Administrador","Solo administración gestiona especialistas y disponibilidad");
 const local=scope(sql,site),company=companyOf(sql,site),data=cmd.data||{},op=cmd.op;
 if(op==="professional"){
   const old=cmd.id?provider(sql,company,cmd.id):null;
   check(!cmd.id||old,"Especialista no disponible");
   const name=txt(data.Nombre,"Nombre",3,120),credential=txt(data.Credencial,"Referencia profesional",2,100);
   const uid=data.Cuenta||null,active=data.Activo!=="No";
   if(uid){
     const u=one(sql,"SELECT id,Rol,Estado FROM user WHERE id=?",uid);
     check(u?.Estado==="Activo"&&["Administrador","Optometría"].includes(u.Rol),"Cuenta profesional no válida");
     const assigned=one(sql,"SELECT id FROM specialists12 WHERE company=? AND uid=?",company,uid);
     check(!assigned||assigned.id===old?.id,"La cuenta ya pertenece a otro especialista");
   }
   const id=old?.id||"PRO-"+randomUUID().slice(0,12).toUpperCase(),nameKey=normalizedName(name);
   const alias=one(sql,"SELECT professional FROM professionalnames12 WHERE company=? AND name_key=?",company,nameKey);
   check(!alias||alias.professional===id,"Nombre profesional ya registrado; revisa el identificador existente");
   if(!active&&old)check(!companyRows(sql,company).some(a=>openAppointment(a)&&a.Fecha>=today()&&proKey(a,keyMap(sql,company))===id),"Resuelve primero las citas futuras pendientes");
   if(old)sql.prepare("UPDATE specialists12 SET name=?,credential=?,uid=?,active=? WHERE id=?").run(name,credential,uid,+active,id);
   else sql.prepare("INSERT INTO specialists12 VALUES(?,?,?,?,?,?)").run(id,company,name,credential,uid,+active);
   sql.prepare("INSERT OR IGNORE INTO professionalnames12 VALUES(?,?,?)").run(company,nameKey,id);
   touch(local);return id;
 }
 if(op==="availability"){
   const p=provider(sql,company,data.ProfesionalId),where=Number(data.Sede),wd=Number(data.Día);
   check(p?.active&&companySites(sql,company).includes(where),"Especialista o sede de otra empresa");
   const start=clock(data.Inicio),end=data.Fin==="24:00"?1440:clock(data.Fin);
   check(Number.isInteger(wd)&&wd>=1&&wd<=7&&Number.isFinite(start)&&Number.isFinite(end)&&end>start,"Horario semanal inválido");
   check(!all(sql,"SELECT * FROM availability12 WHERE professional=? AND weekday=?",p.id,wd).some(w=>intersects(start,end,w.start,w.end)),"El especialista tiene disponibilidad superpuesta entre sedes");
   const r=sql.prepare("INSERT INTO availability12(professional,site,weekday,start,end) VALUES(?,?,?,?,?)").run(p.id,where,wd,start,end);
   touch(local);return "DIS-"+r.lastInsertRowid;
 }
 const w=one(sql,"SELECT * FROM availability12 WHERE id=?",Number(cmd.id));
 check(w&&provider(sql,company,w.professional),"Disponibilidad no válida");
 check(!companyRows(sql,company).some(a=>openAppointment(a)&&a.Fecha>=today()&&a.site===w.site&&a.professional===w.professional&&weekday(a.Fecha)===w.weekday&&a.duration&&clock(a.Hora)>=w.start&&clock(a.Hora)+a.duration<=w.end),"Hay citas pendientes: reprograma antes de retirar este horario");
 sql.prepare("DELETE FROM availability12 WHERE id=?").run(w.id);touch(local);return "DIS-"+w.id;
}
export function agendaSave(sql,site,d,before,cmd,user){
 const local=scope(sql,site),company=companyOf(sql,site),data=cmd.data||{},old=cmd.id?d.agenda.find(r=>r.id===cmd.id):null;
 const oldMeta=old&&one(local,"SELECT * FROM agenda12 WHERE appointment=?",old.id);
 const professionalId=data.ProfesionalId||oldMeta?.professional||null;
 const p=professionalId&&provider(sql,company,professionalId);
 check(!professionalId||p?.active,"Selecciona un especialista activo de esta empresa");
 // Las bases sin directorio siguen aceptando el formato de E06. Una vez creado el directorio, las nuevas citas requieren ID.
 check(p||!directory(sql,company).length,"Selecciona un especialista registrado");
 const duration=Number(data.Duración??oldMeta?.duration??30),start=clock(data.Hora);
 check(Number.isInteger(duration)&&duration>=5&&duration<=240&&Number.isFinite(start)&&start+duration<=1440&&isDay(data.Fecha),"Duración (5 a 240 min), hora o fecha inválida");
 if(p)check(slotFits(all(sql,"SELECT * FROM availability12 WHERE professional=?",p.id),site,data.Fecha,start,start+duration),"La cita está fuera de la disponibilidad del especialista en esta sede");
 const row={...data,Profesional:p?.name||data.Profesional,site,duration,professional:p?.id||null,Estado:"Programada"};
 check(!companyRows(sql,company).some(a=>!(a.site===site&&a.id===cmd.id)&&conflict(a,row,keyMap(sql,company))),"Horario ocupado por paciente o especialista (revisa también otras sedes)");
 const result=run(d,{...cmd,data:{...data,Profesional:row.Profesional}},user,{agendaValidated:true});
 save(local,d,before);
 local.prepare("INSERT INTO agenda12 VALUES(?,?,?) ON CONFLICT(appointment) DO UPDATE SET professional=excluded.professional,duration=excluded.duration").run(result.id,p?.id||null,duration);
 return result;
}
// Recepción conserva el rol y el texto histórico. Los documentos externos admiten profesional no registrado.
export function prepareClinicalDocument(sql,site,d,cmd){
 const company=companyOf(sql,site),local=scope(sql,site),data={...cmd.data};
 const a=data.Cita&&d.agenda.find(r=>r.id===data.Cita),assigned=a&&one(local,"SELECT * FROM agenda12 WHERE appointment=?",a.id)?.professional;
 const id=data.ProfesionalId||assigned||null,p=id&&provider(sql,company,id);
 check(!id||p?.active,"Selecciona un especialista activo de esta empresa");
 if(assigned)check(id===assigned,"El especialista debe coincidir con la cita atendida");
 if(!p&&!(cmd.k==="rx"&&data.Procedencia==="Externa"))check(!directory(sql,company).length,"Selecciona un especialista registrado");
 if(p)data.Profesional=p.name;
 const consent=currentConsent(local,d,data.Paciente,carePurpose);
 return {cmd:{...cmd,data},professional:p?.id||null,consent};
}
function docColumns(k,id){
 if(k==="rx")return [id,null];
 check(/^CLI-[1-9]\d*$/.test(id),"Atención inválida");return [null,Number(id.slice(4))];
}
export function registerDocument(local,k,id,professional,consent){
 const [rx,clinical]=docColumns(k,id);
 local.prepare("INSERT INTO documents12(id,rx,clinical,professional,consent) VALUES(?,?,?,?,?)").run(id,rx,clinical,professional,consent);
}
function rawDoc(local,k,id){
 const [rx,clinical]=docColumns(k,id);
 return k==="rx"?one(local,"SELECT * FROM rx WHERE id=?",rx):one(local,"SELECT * FROM clinical6 WHERE id=?",clinical);
}
const patientOf=(k,row)=>k==="rx"?row.Paciente:row.patient;
const recordName=(k,row)=>k==="rx"?row.Profesional:row.professional;
function docDigest(local,k,id,row,meta){
 return hash(JSON.stringify([k,id,row,meta,all(local,"SELECT id,name,mime,size,hash,actor,stamp FROM attachments12 WHERE doc=? ORDER BY id",id),all(local,"SELECT * FROM amendments12 WHERE doc=? ORDER BY id",id)]));
}
const fileTypes={"image/png":".png","image/jpeg":".jpg","application/pdf":".pdf"};
function validFile(mime,b){
 if(mime==="image/png")return b.length>=24&&b.subarray(0,8).equals(Buffer.from("89504e470d0a1a0a","hex"));
 if(mime==="image/jpeg")return b.length>=4&&b[0]===255&&b[1]===216&&b[2]===255&&b.at(-2)===255&&b.at(-1)===217;
 if(mime==="application/pdf")return b.length>=8&&b.subarray(0,5).toString()==="%PDF-";
 return false;
}
const aad=(site,doc,id,mime,name,checksum,size)=>Buffer.from(JSON.stringify([site,doc,id,mime,name,checksum,size]));
function fileKey(){
 try{return serviceKey("clinical-attachments-v12");}catch{throw Error("Clave local de adjuntos no disponible. Conserva la clave de respaldo; si es una instalación nueva, crea primero un respaldo cifrado.");}
}
export const clinicalOps=["attach","amend","attest","bindClinical","downloadClinical"];
export function clinicalDocumentAction(sql,site,d,cmd,user,verifyPassword){
 const local=scope(sql,site),company=companyOf(sql,site),{k,id,op,data={}}=cmd,row=rawDoc(local,k,id);
 check(row,"Documento clínico inexistente de esta sede");
 let meta=one(local,"SELECT * FROM documents12 WHERE id=?",id);
 if(op==="downloadClinical"){
   const file=one(local,"SELECT * FROM attachments12 WHERE id=? AND doc=?",data.Adjunto,id);
   check(file,"Adjunto no disponible");
   const b=Buffer.from(file.encrypted);let decoded;
   try{
     const dec=createDecipheriv("aes-256-gcm",fileKey(),b.subarray(0,12));dec.setAAD(aad(site,id,file.id,file.mime,file.name,file.hash,file.size));dec.setAuthTag(b.subarray(-16));
     decoded=Buffer.concat([dec.update(b.subarray(12,-16)),dec.final()]);
   }catch{throw Error("No se puede verificar o descifrar el adjunto");}
   check(decoded.length===file.size&&hash(decoded)===file.hash,"Integridad del adjunto incorrecta");
   return {id:file.id,download:{name:file.name,mime:file.mime,content:decoded.toString("base64")}};
 }
 const p=patientOf(k,row);
 if(!meta){registerDocument(local,k,id,null,null);meta=one(local,"SELECT * FROM documents12 WHERE id=?",id);}
 if(op==="bindClinical"){
   check(user.Rol==="Administrador"&&!meta.professional,"Solo administración puede asignar el identificador de un documento legado");
   const pro=provider(sql,company,data.ProfesionalId);
   check(pro&&keyMap(sql,company).get(normalizedName(recordName(k,row)))===pro.id,"El nombre histórico no coincide con el directorio");
   const why=txt(data.Motivo,"Motivo",10);
   local.prepare("UPDATE documents12 SET professional=? WHERE id=?").run(pro.id,id);
   local.prepare("INSERT INTO amendments12(doc,field,motive,content,actor) VALUES(?,?,?,?,?)").run(id,"Identificador profesional",why,pro.id,user.Usuario);
 }else if(op==="attach"){
   const mime=data.Mime;
   check(Object.hasOwn(fileTypes,mime),"Formato no admitido: PNG, JPEG o PDF");
   check(typeof data.Contenido==="string"&&data.Contenido.length<=Math.ceil(fileLimit/3)*4&&/^[A-Za-z0-9+/]+={0,2}$/.test(data.Contenido),"Archivo inválido o supera 512 KiB");
   const b=Buffer.from(data.Contenido,"base64");
   check(b.length<=fileLimit&&b.toString("base64")===data.Contenido&&validFile(mime,b),"Archivo inválido o contenido no coincide con su formato");
   const name=txt(data.Nombre,"Nombre",1,120).replace(/[\\/\x00-\x1f\x7f]/g,"_");
   check(mime==="image/jpeg"?/\.jpe?g$/i.test(name):name.toLowerCase().endsWith(fileTypes[mime]),"Extensión no coincide con el formato");
   check(one(local,"SELECT count(*) AS n FROM attachments12 WHERE doc=?",id).n<10,"Máximo diez adjuntos por documento");
   const aid="ADJ-"+randomUUID(),checksum=hash(b),iv=randomBytes(12),enc=createCipheriv("aes-256-gcm",fileKey(),iv);
   enc.setAAD(aad(site,id,aid,mime,name,checksum,b.length));
   const encrypted=Buffer.concat([iv,enc.update(b),enc.final(),enc.getAuthTag()]);
   local.prepare("INSERT INTO attachments12(id,doc,name,mime,size,hash,encrypted,actor) VALUES(?,?,?,?,?,?,?,?)").run(aid,id,name,mime,b.length,checksum,encrypted,user.Usuario);
   touch(local);return {id:aid};
 }else if(op==="amend"){
   const field=txt(data.Campo,"Campo",1,80),motive=txt(data.Motivo,"Motivo",10),content=txt(data.Enmienda,"Enmienda",5,2000);
   const fields=k==="rx"?["Observaciones","Medidas","Profesional","Otros"]:["Motivo","Antecedentes","Hallazgos","Evaluación","Plan","Control","Otros"];
   check(fields.includes(field),"Campo de enmienda inválido");
   local.prepare("INSERT INTO amendments12(doc,field,motive,content,actor) VALUES(?,?,?,?,?)").run(id,field,motive,content,user.Usuario);
 }else if(op==="attest"){
   const pro=meta.professional&&provider(sql,company,meta.professional);
   check(pro?.active&&pro.uid===user.id,"Solo la cuenta vinculada al especialista autor puede atestiguar");
   check(data.Confirmar===true&&verifyPassword(data.Clave),"Confirma y verifica tu contraseña");
   const consent=currentConsent(local,d,p,carePurpose);
   check(consent,"Registra primero una autorización clínica vigente del paciente o representante");
   const checksum=docDigest(local,k,id,row,meta);
   const last=one(local,"SELECT * FROM attestations12 WHERE doc=? ORDER BY id DESC LIMIT 1",id);
   check(!last||last.hash!==checksum||last.consent!==consent,"Esta versión ya tiene una atestación");
   local.prepare("INSERT INTO attestations12(doc,professional,uid,actor,hash,consent) VALUES(?,?,?,?,?,?)").run(id,pro.id,user.id,user.Usuario,checksum,consent);
 }else throw Error("Acción clínica inválida");
 touch(local);return {id};
}
export function reviewReminder(sql,site,d,cmd,user,rights){
 const local=scope(sql,site);clinicalView(local,d,rights);peopleView(local,d,rights);peopleMoreView(local,d,rights);
 const p=d.pac.find(r=>r.id===cmd.id),data=cmd.data||{};
 const r=p?.Recordatorios?.find(x=>x.Tipo===data.Tipo&&x.id===data.Referencia&&x.Fecha===data.Fecha&&x.Contacto===data.Contacto&&x.Canal===data.Canal);
 check(r,"Recordatorio no disponible o sin autorización vigente");
 check(["Revisado","Contacto manual registrado","No contactar"].includes(data.Resultado),"Resultado inválido");
 local.prepare("INSERT INTO reminders12(person,kind,reference,day,recipient,channel,outcome,actor) VALUES(?,?,?,?,?,?,?,?)").run(p.id,r.Tipo,r.id,r.Fecha,r.Contacto,r.Canal,data.Resultado,user.Usuario);
 touch(local);return {id:r.id};
}
export function clinicalMoreView(sql,site,d,rights,user){
 const local=scope(sql,site),company=companyOf(sql,site);
 if(["agenda","rx","clinical"].some(k=>rights[k].includes("read"))){
   const pros=directory(sql,company),allWindows=all(sql,"SELECT * FROM availability12").filter(w=>pros.some(p=>p.id===w.professional));
   d.SedeAgenda=site;
   d.Especialistas=pros.map(p=>({id:p.id,Nombre:p.name,Credencial:p.credential,Activo:p.active?"Sí":"No",...(user.Rol==="Administrador"?{Cuenta:p.uid||""}:{})}));
   d.Disponibilidad=allWindows.filter(w=>user.Rol==="Administrador"||w.site===site).map(w=>({id:w.id,ProfesionalId:w.professional,Sede:w.site,Día:w.weekday,Inicio:w.start,Fin:w.end}));
 }
 if(rights.agenda.includes("read")){
   const meta=new Map(all(local,"SELECT * FROM agenda12").map(r=>[r.appointment,r]));
   for(const a of d.agenda){a.Duración=meta.get(a.id)?.duration||30;a.ProfesionalId=meta.get(a.id)?.professional||"";}
   if(user.Rol==="Administrador"){
     const rows=companyRows(sql,company),names=keyMap(sql,company),byDay=new Map();
     for(const a of rows){if(a.Estado==="Cancelada")continue;if(!byDay.has(a.Fecha))byDay.set(a.Fecha,[]);byDay.get(a.Fecha).push(a);}
     const conflicts=[];
     for(const a of rows.filter(a=>a.site===site&&a.Estado!=="Cancelada")){
       for(const b of byDay.get(a.Fecha)||[]){
         if((a.site===b.site&&a.id>=b.id)||!conflict(a,b,names))continue;
         if(conflicts.length<200)conflicts.push({Cita:a.id,Fecha:a.Fecha,Otra:b.id,Sede:b.site});
       }
     }
     d.CrucesAgenda=conflicts;
   }
 }
 for(const k of clinicalKinds){
   if(!rights[k].includes("read"))continue;
   const meta=new Map(all(local,"SELECT * FROM documents12").map(r=>[r.id,r]));
   for(const r of d[k]){
     const m=meta.get(r.id);r.ProfesionalId=m?.professional||"";
     const specialist=m?.professional&&provider(sql,company,m.professional);
     r.PuedeAtestiguar=!!specialist?.active&&specialist.uid===user.id&&rights[k].includes("attest");
     r.ConsentimientoClínico=m?.consent?"Evidencia vinculada al registro ("+m.consent+")":"Sin evidencia vinculada al registro";
     if(rights[k].includes("attachments"))r.Adjuntos=all(local,"SELECT id,name,mime,size,hash,actor,stamp FROM attachments12 WHERE doc=? ORDER BY stamp,id",r.id);
     r.Enmiendas=all(local,"SELECT * FROM amendments12 WHERE doc=? ORDER BY id",r.id);
     const attest=all(local,"SELECT * FROM attestations12 WHERE doc=? ORDER BY id DESC",r.id);
     if(attest.length){
       const current=docDigest(local,k,r.id,rawDoc(local,k,r.id),m);
       r.Atestaciones=attest.map(a=>({...a,Estado:a.hash===current?"Contenido coincidente":"Versión anterior"}));
     }else r.Atestaciones=[];
   }
 }
 if(rights.pac.includes("read")){
   const log=all(local,"SELECT * FROM reminders12 ORDER BY id DESC");
   for(const p of d.pac)for(const r of p.Recordatorios||[]){
     const last=log.find(a=>a.person===p.id&&a.kind===r.Tipo&&a.reference===r.id&&a.day===r.Fecha&&a.recipient===r.Contacto&&a.channel===r.Canal);
     if(last){r.Gestión=last.outcome;r.Gestor=last.actor;r.FechaGestión=last.stamp;}
   }
 }
}
export function verifyClinicalMore(sql,site){
 const local=scope(sql,site),company=companyOf(sql,site);
 for(const m of all(local,"SELECT * FROM agenda12")){
   check(!m.professional||provider(sql,company,m.professional),"Profesional de cita de otra empresa");
   const a=one(local,"SELECT Hora FROM agenda WHERE id=?",m.appointment);check(clock(a.Hora)+m.duration<=1440,"Duración de cita inválida");
 }
 for(const m of all(local,"SELECT * FROM documents12")){
   const k=m.rx?"rx":"clinical",row=rawDoc(local,k,m.id);
   check(row&&(m.rx===m.id||"CLI-"+m.clinical===m.id),"Documento clínico incoherente");
   check(!m.professional||provider(sql,company,m.professional),"Profesional clínico de otra empresa");
   if(m.consent)check(one(local,"SELECT person,purpose FROM consent11 WHERE id=?",m.consent)?.person===patientOf(k,row)&&one(local,"SELECT purpose FROM consent11 WHERE id=?",m.consent).purpose===carePurpose,"Consentimiento clínico incoherente");
 }
 for(const a of all(local,"SELECT doc,professional,consent FROM attestations12")){
   const m=one(local,"SELECT * FROM documents12 WHERE id=?",a.doc),row=rawDoc(local,m.rx?"rx":"clinical",m.id);
   check(a.professional===m.professional&&one(local,"SELECT person FROM consent11 WHERE id=?",a.consent)?.person===patientOf(m.rx?"rx":"clinical",row),"Atestación clínica incoherente");
 }
}

export function verifyClinicalGlobal(sql){
 const providers=new Map(all(sql,"SELECT * FROM specialists12").map(p=>[p.id,p]));
 for(const a of all(sql,"SELECT * FROM professionalnames12"))check(providers.get(a.professional)?.company===a.company,"Alias profesional incoherente");
 const windows=all(sql,"SELECT * FROM availability12");
 for(const w of windows)check(providers.get(w.professional)?.company===companyOf(sql,w.site)&&!windows.some(x=>x.id>w.id&&x.professional===w.professional&&x.weekday===w.weekday&&intersects(x.start,x.end,w.start,w.end)),"Disponibilidad profesional incoherente");
}
