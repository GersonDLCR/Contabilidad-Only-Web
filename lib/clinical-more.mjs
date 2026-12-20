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
export function installCalendar38(sql){
 for(const stmt of [
  "CREATE TABLE calendar_exception38(id INTEGER PRIMARY KEY,company INTEGER NOT NULL REFERENCES companies(id),site INTEGER REFERENCES sites(id),professional TEXT REFERENCES specialists12(id),from_day TEXT NOT NULL,to_day TEXT NOT NULL,start INTEGER NOT NULL,end INTEGER NOT NULL,kind TEXT NOT NULL,reason TEXT NOT NULL,actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,revoked TEXT,revoked_by TEXT, CHECK(start>=0 AND end<=1440 AND start<end AND from_day<=to_day),CHECK(site IS NOT NULL OR professional IS NOT NULL)) STRICT",
  "CREATE TABLE calendar_policy38(company INTEGER PRIMARY KEY REFERENCES companies(id),travel INTEGER NOT NULL CHECK(travel BETWEEN 0 AND 180),actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT",
  "CREATE TABLE service_duration38(company INTEGER NOT NULL REFERENCES companies(id),name_key TEXT NOT NULL,name TEXT NOT NULL,duration INTEGER NOT NULL CHECK(duration BETWEEN 5 AND 240),actor TEXT NOT NULL,PRIMARY KEY(company,name_key)) STRICT",
  "CREATE TABLE clinic_template38(company INTEGER NOT NULL REFERENCES companies(id),name_key TEXT NOT NULL,name TEXT NOT NULL,motive TEXT NOT NULL,actor TEXT NOT NULL,PRIMARY KEY(company,name_key)) STRICT",
  "CREATE TABLE calendar_review38(id INTEGER PRIMARY KEY,company INTEGER NOT NULL REFERENCES companies(id),site INTEGER NOT NULL REFERENCES sites(id),appointment TEXT NOT NULL,other_site INTEGER NOT NULL REFERENCES sites(id),other_appointment TEXT NOT NULL,day TEXT NOT NULL,reason TEXT NOT NULL,actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT"
 ])sql.exec(stmt);
}
const travel38=(sql,company)=>one(sql,"SELECT travel FROM calendar_policy38 WHERE company=?",company)?.travel||0;
const blocks38=(sql,company)=>all(sql,"SELECT * FROM calendar_exception38 WHERE company=? AND revoked IS NULL",company);
const isBlocked38=(block,row,names)=>row.Fecha>=block.from_day&&row.Fecha<=block.to_day&&(!block.site||block.site===row.site)&&(!block.professional||block.professional===proKey(row,names))&&intersects(block.start,block.end,clock(row.Hora),clock(row.Hora)+row.duration);
const travelConflict38=(a,b,names,margin)=>margin>0&&a.site!==b.site&&a.Fecha===b.Fecha&&a.Estado!=="Cancelada"&&b.Estado!=="Cancelada"&&proKey(a,names)===proKey(b,names)&&intersects(clock(a.Hora),clock(a.Hora)+a.duration+margin,clock(b.Hora),clock(b.Hora)+b.duration+margin);
function manageCalendar38(sql,site,company,cmd,user){
 const {op,data={},id}=cmd,local=scope(sql,site),names=keyMap(sql,company);
 let ref;
 if(op==="calendarException38"){
  const where=data.Sede?Number(data.Sede):null,professional=data.ProfesionalId||null;
  check((where||professional)&&(!where||companySites(sql,company).includes(where))&&(!professional||provider(sql,company,professional)?.active),"Selecciona sede o especialista de esta empresa");
  const from=data.Desde,to=data.Hasta,start=data.Inicio?clock(data.Inicio):0,end=data.Fin==="24:00"||!data.Fin?1440:clock(data.Fin);
  check(isDay(from)&&isDay(to)&&from>=today()&&from<=to&&Number.isFinite(start)&&Number.isFinite(end)&&start<end,"Fechas u horas de excepción inválidas");
  check(["Feriado","Vacaciones","Permiso","Cierre temporal"].includes(data.Tipo),"Tipo de excepción inválido");
  const reason=txt(data.Motivo,"Motivo",5);
  const block={site:where,professional,from_day:from,to_day:to,start,end};
  check(!companyRows(sql,company).some(a=>openAppointment(a)&&isBlocked38(block,a,names)),"Reprograma las citas pendientes antes de bloquear disponibilidad");
  ref="EXC-"+sql.prepare("INSERT INTO calendar_exception38(company,site,professional,from_day,to_day,start,end,kind,reason,actor) VALUES(?,?,?,?,?,?,?,?,?,?)").run(company,where,professional,from,to,start,end,data.Tipo,reason,user.Usuario).lastInsertRowid;
 }else if(op==="calendarRevoke38"){
  const row=one(sql,"SELECT * FROM calendar_exception38 WHERE id=? AND company=?",Number(id),company);
  check(row&&!row.revoked,"Excepción inexistente o revocada");
  sql.prepare("UPDATE calendar_exception38 SET revoked=CURRENT_TIMESTAMP,revoked_by=? WHERE id=?").run(user.Usuario,row.id);ref="EXC-"+row.id;
 }else if(op==="calendarPolicy38"){
  const margin=Number(data.Traslado);
  check(Number.isInteger(margin)&&margin>=0&&margin<=180&&data.Traslado!=="","Margen de traslado de 0 a 180 minutos");
  const future=companyRows(sql,company).filter(a=>openAppointment(a)&&a.Fecha>=today());
  const groups=new Map();
  for(const a of future){const key=a.Fecha+"|"+proKey(a,names),group=groups.get(key)||[];check(!group.some(b=>travelConflict38(a,b,names,margin)),"Reprograma las citas futuras incompatibles con el traslado");group.push(a);groups.set(key,group);}
  sql.prepare("INSERT INTO calendar_policy38(company,travel,actor) VALUES(?,?,?) ON CONFLICT(company) DO UPDATE SET travel=excluded.travel,actor=excluded.actor,stamp=CURRENT_TIMESTAMP").run(company,margin,user.Usuario);ref="Traslado "+margin;
 }else if(op==="serviceDuration38"){
  const name=txt(data.Servicio,"Servicio",2,100),duration=Number(data.Duración);
  check(Number.isInteger(duration)&&duration>=5&&duration<=240,"Duración de 5 a 240 minutos");
  sql.prepare("INSERT INTO service_duration38 VALUES(?,?,?,?,?) ON CONFLICT(company,name_key) DO UPDATE SET name=excluded.name,duration=excluded.duration,actor=excluded.actor").run(company,normalizedName(name),name,duration,user.Usuario);ref=name;
 }else if(op==="clinicTemplate38"){
  const name=txt(data.Nombre,"Nombre de plantilla",2,80),motive=txt(data.Motivo,"Motivo sugerido",2,200);
  sql.prepare("INSERT INTO clinic_template38 VALUES(?,?,?,?,?) ON CONFLICT(company,name_key) DO UPDATE SET name=excluded.name,motive=excluded.motive,actor=excluded.actor").run(company,normalizedName(name),name,motive,user.Usuario);ref=name;
 }else if(op==="calendarReview38"){
  const otherSite=Number(data.Sede),a=rowsFor(sql,site).find(x=>x.id===id);
  check(companySites(sql,company).includes(otherSite),"Sede de otra empresa");
  const b=rowsFor(sql,otherSite).find(x=>x.id===data.Otra);
  check(a&&b&&!(a.site===b.site&&a.id===b.id)&&(conflict(a,b,names)||travelConflict38(a,b,names,travel38(sql,company))),"El cruce ya no está disponible");
  check(!one(sql,"SELECT id FROM calendar_review38 WHERE company=? AND site=? AND appointment=? AND other_site=? AND other_appointment=? AND day=?",company,site,a.id,otherSite,b.id,a.Fecha),"Cruce ya revisado");
  ref="REV-"+sql.prepare("INSERT INTO calendar_review38(company,site,appointment,other_site,other_appointment,day,reason,actor) VALUES(?,?,?,?,?,?,?,?)").run(company,site,a.id,otherSite,b.id,a.Fecha,txt(data.Motivo,"Motivo",10),user.Usuario).lastInsertRowid;
 }else throw Error("Acción de agenda inválida");
 touch(local);return ref;
}
export function verifyCalendar38(sql){
 for(const r of all(sql,"SELECT * FROM calendar_exception38"))check(isDay(r.from_day)&&isDay(r.to_day)&&(!r.site||companyOf(sql,r.site)===r.company)&&(!r.professional||provider(sql,r.company,r.professional)),"Excepción de agenda incoherente");
 for(const r of all(sql,"SELECT * FROM calendar_review38"))check(companyOf(sql,r.site)===r.company&&companyOf(sql,r.other_site)===r.company&&isDay(r.day),"Revisión histórica incoherente");
}
const calendarOps38=["calendarException38","calendarRevoke38","calendarPolicy38","serviceDuration38","clinicTemplate38","calendarReview38"];
export const calendarAdminOps=["professional","availability","removeAvailability",...calendarOps38];
export function manageCalendar(sql,site,cmd,user){
 check(user.Rol==="Administrador","Solo administración gestiona especialistas y disponibilidad");
 const local=scope(sql,site),company=companyOf(sql,site),data=cmd.data||{},op=cmd.op;
 if(calendarOps38.includes(op))return manageCalendar38(sql,site,company,cmd,user);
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
 const suggested=one(sql,"SELECT duration FROM service_duration38 WHERE company=? AND name_key=?",company,normalizedName(data.Servicio))?.duration;
 const duration=Number(data.Duración??oldMeta?.duration??suggested??30),start=clock(data.Hora);
 check(Number.isInteger(duration)&&duration>=5&&duration<=240&&Number.isFinite(start)&&start+duration<=1440&&isDay(data.Fecha),"Duración (5 a 240 min), hora o fecha inválida");
 if(p)check(slotFits(all(sql,"SELECT * FROM availability12 WHERE professional=?",p.id),site,data.Fecha,start,start+duration),"La cita está fuera de la disponibilidad del especialista en esta sede");
 const row={...data,Profesional:p?.name||data.Profesional,site,duration,professional:p?.id||null,Estado:"Programada"};
 const names=keyMap(sql,company),margin=travel38(sql,company);
 check(!blocks38(sql,company).some(b=>isBlocked38(b,row,names)),"Existe una excepción de disponibilidad para esa cita");
 check(!companyRows(sql,company).some(a=>!(a.site===site&&a.id===cmd.id)&&travelConflict38(a,row,names,margin)),"No se cumple el margen de traslado entre sedes");
 check(!companyRows(sql,company).some(a=>!(a.site===site&&a.id===cmd.id)&&conflict(a,row,names)),"Horario ocupado por paciente o especialista (revisa también otras sedes)");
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
const safeDimensions=(w,h)=>Number.isInteger(w)&&Number.isInteger(h)&&w>0&&h>0&&w<=4096&&h<=4096&&w*h<=12000000;
function validPng38(b){
 if(b.length<45||!b.subarray(0,8).equals(Buffer.from("89504e470d0a1a0a","hex")))return false;
 let at=8,header=false,data=false;
 while(at+12<=b.length){
  const size=b.readUInt32BE(at),type=b.subarray(at+4,at+8).toString("ascii");
  if(size>b.length-at-12)return false;
  if(!header){if(type!=="IHDR"||size!==13||!safeDimensions(b.readUInt32BE(at+8),b.readUInt32BE(at+12)))return false;header=true;}
  else if(type==="IHDR")return false;
  if(type==="IDAT")data=true;
  at+=size+12;
  if(type==="IEND")return data&&size===0&&at===b.length;
 }
 return false;
}
function validJpeg38(b){
 if(b.length<12||b[0]!==255||b[1]!==216||b.at(-2)!==255||b.at(-1)!==217)return false;
 let at=2,dimensions=false;
 while(at+4<=b.length){
  if(b[at++]!==255)return false;
  while(b[at]===255)at++;
  const marker=b[at++];
  if(marker===0xda)return dimensions&&at+2<=b.length&&b.readUInt16BE(at)>=2&&at+b.readUInt16BE(at)<b.length-2;
  if(marker===0xd9||marker===0||at+2>b.length)return false;
  const size=b.readUInt16BE(at);
  if(size<2||at+size>b.length)return false;
  if([0xc0,0xc1,0xc2].includes(marker)){
   if(size<8||!safeDimensions(b.readUInt16BE(at+5),b.readUInt16BE(at+3)))return false;
   dimensions=true;
  }
  at+=size;
 }
 return false;
}
function validFile(mime,b){
 if(mime==="image/png")return validPng38(b);
 if(mime==="image/jpeg")return validJpeg38(b);
 if(mime==="application/pdf")return b.length>=8&&b.subarray(0,5).toString()==="%PDF-"&&b.subarray(-1024).toString().trimEnd().endsWith("%%EOF");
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
   if(data.Preview===true)check(["image/png","image/jpeg"].includes(file.mime)&&validFile(file.mime,decoded),"La imagen no cumple el límite de previsualización segura");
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
 const last=one(local,"SELECT outcome FROM reminders12 WHERE person=? AND kind=? AND reference=? AND day=? AND recipient=? AND channel=? ORDER BY id DESC LIMIT 1",p.id,r.Tipo,r.id,r.Fecha,r.Contacto,r.Canal);
 check(last?.outcome!=="No contactar","Esta gestión fue marcada No contactar");
 check(last?.outcome!==data.Resultado,"La misma gestión ya está registrada");
 local.prepare("INSERT INTO reminders12(person,kind,reference,day,recipient,channel,outcome,actor) VALUES(?,?,?,?,?,?,?,?)").run(p.id,r.Tipo,r.id,r.Fecha,r.Contacto,r.Canal,data.Resultado,user.Usuario);
 touch(local);return {id:r.id};
}
export function clinicalMoreView(sql,site,d,rights,user){
 const local=scope(sql,site),company=companyOf(sql,site);
 if(["agenda","rx","clinical"].some(k=>rights[k].includes("read"))){
   const pros=directory(sql,company),allWindows=all(sql,"SELECT * FROM availability12").filter(w=>pros.some(p=>p.id===w.professional));
   d.SedeAgenda=site;
   d.DuracionesServicio=all(sql,"SELECT name AS Nombre,duration AS Duración FROM service_duration38 WHERE company=? ORDER BY name",company);
   d.PlantillasClinicas=all(sql,"SELECT name AS Nombre,motive AS Motivo FROM clinic_template38 WHERE company=? ORDER BY name",company);
   if(rights.agenda.includes("manageClinical")){d.TrasladoAgenda=travel38(sql,company);d.ExcepcionesAgenda=all(sql,"SELECT * FROM calendar_exception38 WHERE company=? ORDER BY id DESC",company);}
   d.Especialistas=pros.map(p=>({id:p.id,Nombre:p.name,Credencial:p.credential,Activo:p.active?"Sí":"No",...(user.Rol==="Administrador"?{Cuenta:p.uid||""}:{})}));
   d.Disponibilidad=allWindows.filter(w=>user.Rol==="Administrador"||w.site===site).map(w=>({id:w.id,ProfesionalId:w.professional,Sede:w.site,Día:w.weekday,Inicio:w.start,Fin:w.end}));
 }
 if(rights.agenda.includes("read")){
   const meta=new Map(all(local,"SELECT * FROM agenda12").map(r=>[r.appointment,r]));
   for(const a of d.agenda){a.Duración=meta.get(a.id)?.duration||30;a.ProfesionalId=meta.get(a.id)?.professional||"";}
   if(user.Rol==="Administrador"){
     const rows=companyRows(sql,company),names=keyMap(sql,company),byDay=new Map();
     for(const a of rows){if(a.Estado==="Cancelada")continue;if(!byDay.has(a.Fecha))byDay.set(a.Fecha,[]);byDay.get(a.Fecha).push(a);}
     const conflicts=[],margin=travel38(sql,company),reviews=all(sql,"SELECT * FROM calendar_review38 WHERE company=? AND site=? ORDER BY id DESC",company,site);
     for(const a of rows.filter(a=>a.site===site&&a.Estado!=="Cancelada")){
       for(const b of byDay.get(a.Fecha)||[]){
         if((a.site===b.site&&a.id>=b.id)||!(conflict(a,b,names)||travelConflict38(a,b,names,margin)))continue;
         if(conflicts.length<200)conflicts.push({Cita:a.id,Fecha:a.Fecha,Otra:b.id,Sede:b.site,Revisión:reviews.find(r=>r.appointment===a.id&&r.other_site===b.site&&r.other_appointment===b.id&&r.day===a.Fecha)||null});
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
   for(const p of d.pac){
   if(rights.pac.includes("reminder"))p.HistorialRecordatorios=log.filter(a=>a.person===p.id&&rights[a.kind]?.includes("read")).map(a=>({id:a.id,Tipo:a.kind,Referencia:a.reference,Fecha:a.day,Canal:a.channel,Resultado:a.outcome,Usuario:a.actor,Registro:a.stamp}));
   for(const r of p.Recordatorios||[]){
     const last=log.find(a=>a.person===p.id&&a.kind===r.Tipo&&a.reference===r.id&&a.day===r.Fecha&&a.recipient===r.Contacto&&a.channel===r.Canal);
     if(last){r.Gestión=last.outcome;r.Gestor=last.actor;r.FechaGestión=last.stamp;}
   }p.Recordatorios=(p.Recordatorios||[]).filter(r=>r.Gestión!=="No contactar");}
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
