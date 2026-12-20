import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {randomBytes} from "node:crypto";
import {execute} from "../lib/security.mjs";
import {openDB,verifyAll} from "../lib/sites.mjs";
import {today} from "../lib/catalog.mjs";
import {weekday} from "../lib/clinical-helpers.mjs";
const Clave="Prueba-F207-123",day=()=>new Date(Date.parse(today())+86400000).toISOString().slice(0,10);
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),"mena-f207-"));
 const prev=process.env.MENA_KEY_FILE;process.env.MENA_KEY_FILE=join(dir,"test.key");writeFileSync(process.env.MENA_KEY_FILE,randomBytes(32));
 t.after(()=>{if(prev)process.env.MENA_KEY_FILE=prev;else delete process.env.MENA_KEY_FILE;rmSync(dir,{recursive:true,force:true});});
 const call=(cmd,token="")=>execute(cmd,token,dir);
 call({op:"setup",Clave});
 const login=(Usuario="admin",clave=Clave,nueva)=>{
   const init=call({op:"login",Usuario,Clave:clave,nueva});assert(init.cookie,init.body.error);let state=init.body;
   function send(cmd){const r=call(cmd?{site:state.me.site,sid:state.me.sid,version:state.db.version,...cmd}:null,init.cookie);if(r.body.me)state=r.body;return r;}
   send.info=()=>state;return send;
 };
 const admin=login();
 const act=(cmd,ok=true,send=admin)=>{const r=send(cmd);assert.equal(r.status,ok?200:400,r.body.error);return r.body;};
 const person=(extra={})=>act({k:"pac",data:{Nombre:"Paciente Ficticio "+Math.random().toString(36).slice(2,8),Tipo:"Paciente",Nacimiento:"1990-01-01",Consentimiento:"Pendiente",...extra}}).db.pac[0];
 const pro=(extra={})=>act({k:"agenda",op:"professional",data:{Nombre:"Especialista Demo",Credencial:"Folio DEMO",Cuenta:admin.info().me.id,Activo:"Sí",...extra}}).db.Especialistas.find(p=>p.Nombre===(extra.Nombre||"Especialista Demo"));
 const availability=(p,site=1,start="08:00",end="12:00",Date=day(),ok=true)=>act({k:"agenda",op:"availability",data:{ProfesionalId:p.id,Sede:site,Día:weekday(Date),Inicio:start,Fin:end}},ok);
 const changeSite=site=>act({op:"switch",data:{site}});
 const newSite=(name="Sede Dos")=>act({k:"branch",data:{Nombre:admin.info().me.places[0].Nombre,Sede:name}});
 const appoint=(p,pro,extra={},ok=true)=>act({k:"agenda",data:{Paciente:p.id,Fecha:day(),Hora:"09:00",Servicio:"Control",ProfesionalId:pro?.id,Profesional:pro?.Nombre||"Profesional legado",Duración:45,...extra}},ok);
 const consent=(p,purpose="Atención clínica",Estado="Autorizado")=>act({k:"pac",op:"consent",id:p.id,data:{Finalidad:purpose,Estado,Versión:"DEMO-v1",Evidencia:"Folio ficticio"}});
 const rx=(p,pro,extra={})=>act({k:"rx",data:{Paciente:p.id,Fecha:today(),ProfesionalId:pro?.id,Profesional:pro?.Nombre||"Nombre legado",Procedencia:"Interna",Uso:"Lejos","OD Esfera":0,"OI Esfera":0,...extra}}).db.rx[0];
 return {dir,admin,act,login,person,pro,availability,appoint,newSite,changeSite,consent,rx};
}
test("F3-13 excepciones, duración por servicio y traslado entre sedes",t=>{
 const {admin,act,person,pro,availability,appoint,newSite,changeSite,dir}=fixture(t);
 const a=person(),p=pro();newSite();availability(p,1,"08:00","12:00");availability(p,2,"12:00","16:00");
 act({k:"agenda",op:"serviceDuration38",data:{Servicio:"Control",Duración:60}});
 const first=appoint(a,p,{Hora:"11:00",Duración:undefined}).db.agenda[0];
 assert.equal(first.Duración,60);
 act({k:"agenda",op:"calendarException38",data:{Sede:1,Desde:day(),Hasta:day(),Tipo:"Feriado",Motivo:"Prueba clínica"}},false);
 act({k:"agenda",op:"calendarPolicy38",data:{Traslado:30}});
 changeSite(2);const b=person();
 appoint(b,p,{Hora:"12:00",Duración:30},false);
 appoint(b,p,{Hora:"12:30",Duración:30});
 act({k:"agenda",op:"calendarPolicy38",data:{Traslado:45}},false);
 act({k:"agenda",op:"calendarException38",data:{ProfesionalId:p.id,Desde:day(),Hasta:day(),Inicio:"13:00",Fin:"14:00",Tipo:"Permiso",Motivo:"Permiso ficticio"}});
 appoint(b,p,{Hora:"13:00",Duración:30},false);
 const exception=admin.info().db.ExcepcionesAgenda[0];act({k:"agenda",op:"calendarRevoke38",id:exception.id});
 appoint(b,p,{Hora:"13:00",Duración:30});
 act({k:"agenda",op:"clinicTemplate38",data:{Nombre:"Evaluación demo",Motivo:"Revisión visual ficticia"}});
 assert.equal(admin.info().db.PlantillasClinicas[0].Motivo,"Revisión visual ficticia");
 changeSite(1);assert.equal(admin.info().db.TrasladoAgenda,30);assert.equal(admin.info().db.DuracionesServicio[0].Duración,60);
 const db=openDB(dir);verifyAll(db);db.close();
});
test("F3-13 revisión de cruces legados sin alterar citas, permisos y auditoría",t=>{
 const {admin,act,person,appoint,dir,login}=fixture(t);
 const a=person(),b=person();
 const x=appoint(a,null,{Hora:"09:00",Duración:30}).db.agenda[0],y=appoint(b,null,{Hora:"09:45",Duración:30}).db.agenda[0];
 const db=openDB(dir);db.prepare("UPDATE agenda SET Hora=? WHERE id=?").run("09:15",y.id);db.close();
 admin(null);const crossing=admin.info().db.CrucesAgenda[0];
 const command={k:"agenda",op:"calendarReview38",id:crossing.Cita,data:{Otra:crossing.Otra,Sede:crossing.Sede,Motivo:"Cruce histórico revisado"}};
 act(command);assert.equal(admin.info().db.CrucesAgenda[0].Revisión.reason,"Cruce histórico revisado");
 assert.equal(admin.info().db.agenda.find(r=>r.id===x.id).Hora,"09:00");
 assert.equal(admin.info().db.agenda.find(r=>r.id===y.id).Hora,"09:15");
 act(command,false);
 act({k:"user",data:{Nombre:"Optometría demo",Usuario:"opto",Rol:"Optometría",Clave:"Temporal-123456",sites:[1]}});
 const opto=login("opto","Temporal-123456","Cambio-123456");
 assert.equal(opto.info().db.ExcepcionesAgenda,undefined);
 act({k:"agenda",op:"calendarPolicy38",data:{Traslado:15}},false,opto);
});
test("F3-13 historial de recordatorio persiste tras revocación de consentimiento",t=>{
 const {admin,act,person,appoint,consent}=fixture(t);
 const a=person({Canal:"Correo",Correo:"ejemplo@example.invalid"});
 consent(a,"Recordatorios de atención");
 appoint(a,null,{Fecha:day()});
 const patient=()=>admin.info().db.pac.find(p=>p.id===a.id),rem=patient().Recordatorios[0];
 act({k:"pac",op:"reviewReminder",id:a.id,data:{Tipo:rem.Tipo,Referencia:rem.id,Fecha:rem.Fecha,Contacto:rem.Contacto,Canal:rem.Canal,Resultado:"No contactar"}});
 assert.equal(patient().Recordatorios.length,0);
 act({k:"pac",op:"reviewReminder",id:a.id,data:{Tipo:rem.Tipo,Referencia:rem.id,Fecha:rem.Fecha,Contacto:rem.Contacto,Canal:rem.Canal,Resultado:"No contactar"}},false);
 consent(a,"Recordatorios de atención","Revocado");
 assert.equal(patient().Recordatorios.length,0);assert.equal(patient().HistorialRecordatorios[0].Resultado,"No contactar");
});

test("F3-13 previsualización sólo imágenes acotadas, PDF sólo descarga",t=>{
 const {admin,act,person,rx}=fixture(t),p=person(),r=rx(p,null);
 const raw=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/X3kAAAAASUVORK5CYII=","base64");
 const attach=(name,mime,b,ok=true)=>act({k:"rx",op:"attach",id:r.id,data:{Nombre:name,Mime:mime,Contenido:b.toString("base64")}},ok);
 const oversized=Buffer.from(raw);oversized.writeUInt32BE(99999,16);
 attach("grande.png","image/png",oversized,false);attach("truncada.png","image/png",raw.subarray(0,24),false);
 attach("prueba.png","image/png",raw);
 const files=()=>admin.info().db.rx.find(x=>x.id===r.id).Adjuntos;
 const download=(file,Preview,ok=true)=>act({k:"rx",op:"downloadClinical",id:r.id,data:{Adjunto:file.id,Preview}},ok);
 assert.deepEqual(Buffer.from(download(files()[0],true).download.content,"base64"),raw);
 const pdf=Buffer.from("%PDF-1.4\n% Ficticio\n%%EOF");
 attach("prueba.pdf","application/pdf",pdf);
 download(files().find(x=>x.mime==="application/pdf"),true,false);
 assert.deepEqual(Buffer.from(download(files().find(x=>x.mime==="application/pdf"),false).download.content,"base64"),pdf);
});
