import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execute} from "../lib/security.mjs";
import {openDB,verifyAll} from "../lib/sites.mjs";
import {today} from "../lib/catalog.mjs";
import {importHeaders,parseContacts} from "../lib/people-helpers.mjs";
const Clave="Prueba-F206-123";
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),"mena-f206-"));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const call=(cmd,token="")=>execute(cmd,token,dir);
 call({op:"setup",Clave});
 const login=(Usuario="admin",clave=Clave,nueva)=>{
   const init=call({op:"login",Usuario,Clave:clave,nueva});
   assert(init.cookie,init.body.error);
   let current=init.body;
   function send(cmd){
     const r=call(cmd?{site:current.me.site,sid:current.me.sid,version:current.db.version,...cmd}:null,init.cookie);
     if(r.body.me)current=r.body;
     return r;
   }
   send.info=()=>current;
   return send;
 };
 const admin=login();
 const act=(cmd,ok=true,send=admin)=>{
   const r=send(cmd);
   assert.equal(r.status,ok?200:400,r.body.error);
   return r.body;
 };
 const newPerson=(data,send=admin)=>act({k:"pac",data:{Nombre:"Ficha Demo",Tipo:"Paciente",Consentimiento:"Pendiente",...data}},true,send).db.pac[0];
 const patient=id=>admin.info().db.pac.find(p=>p.id===id);
 return {dir,admin,act,newPerson,patient,login};
}
const openCase=(id,Tipo)=>({k:"pac",op:"privacyOpen37",id,data:{Tipo,Vence:today(),Referencia:"Folio ficticio 123"}});
const transition=(id,Expediente,op)=>({k:"pac",op,id,data:{Expediente,Referencia:"Decisión ficticia 123"}});
test("F3-12 reversión supervisada, preserva documentos y revoca autorización antigua",t=>{
 const {dir,admin,act,newPerson,patient,login}=fixture(t);
 const a=newPerson({Nombre:"Duplicada Demo F312",Nacimiento:"1980-01-01",Correo:"a@example.invalid"});
 const b=newPerson({Nombre:"Duplicada Demo F312",Nacimiento:"1980-01-01",Correo:"b@example.invalid"});
 const consent={k:"pac",op:"consent",id:a.id,data:{Finalidad:"Recordatorios de atención",Estado:"Autorizado",Versión:"DEMO-v1",Evidencia:"Folio ficticio"}};
 act(consent);
 const sale=act({k:"pos",data:{Paciente:a.id,Fecha:today(),Documento:"Boleta",Detalle:[{product:admin.info().db.prod.find(p=>p.Nombre==="Nilo negro").id,q:1}]}}).db.sale[0];
 const merge={k:"pac",op:"merge",id:a.id,data:{Destino:b.id,Motivo:"Duplicado confirmado",Confirmar:true}};
 act(merge,false);act({...merge,data:{...merge.data,ContactosRevisados:true}});
 act(openCase(a.id,"Reversión de fusión"));
 const c=patient(a.id).Privacidad37[0];assert(c.original_merge.includes("Contactos discrepantes revisados"));
 act(transition(a.id,c.case_id,"privacyClose37"),false);
 act(transition(a.id,c.case_id,"privacyReview37"));
 act(transition(a.id,c.case_id,"privacyClose37"),false);
 act({k:"user",data:{Nombre:"Supervisor Demo",Usuario:"supervisor",Rol:"Administrador",Clave:"Temporal-123456",sites:[1]}});
 const supervisor=login("supervisor","Temporal-123456","Cambio-123456");
 act(transition(a.id,c.case_id,"privacyClose37"),true,supervisor);
 admin();
 assert.equal(patient(a.id).Estado,"Activo");assert.equal(patient(a.id).FichaPrincipal,"");
 assert.equal(patient(a.id).PermisosContacto[0].Estado,"Revocado");
 assert.equal(patient(a.id).Privacidad37[0].history.length,3);
 assert.equal(admin.info().db.sale.find(x=>x.id===sale.id).Paciente,a.id);
 act(transition(a.id,c.case_id,"privacyClose37"),false);
 const db=openDB(dir);verifyAll(db);assert.equal(db.prepare("SELECT count(*) n FROM aliases11 WHERE source=?").get(a.id).n,0);db.close();
});
test("F3-12 conflicto de representación bloquea autorización y recordatorios; casos privados",t=>{
 const {act,newPerson,patient,login}=fixture(t);
 const a=newPerson({Nombre:"Paciente Demo F312",Nacimiento:"1980-01-01",Canal:"Correo",Correo:"f312@example.invalid"});
 const consent={k:"pac",op:"consent",id:a.id,data:{Finalidad:"Recordatorios de atención",Estado:"Autorizado",Versión:"DEMO-v1",Evidencia:"Folio ficticio"}};
 act(consent);
 act({k:"agenda",data:{Paciente:a.id,Fecha:today(),Hora:"11:30",Servicio:"Control",Profesional:"Profesional F312"}});
 assert.equal(patient(a.id).Recordatorios.length,1);
 act(openCase(a.id,"Conflicto de representación"));
 const c=patient(a.id).Privacidad37[0];
 assert.equal(patient(a.id).Recordatorios.length,0);
 act(consent,false);act(openCase(a.id,"Conflicto de representación"),false);
 act({k:"user",data:{Nombre:"Ventas Demo",Usuario:"ventas",Rol:"Ventas",Clave:"Temporal-123456",sites:[1]}});
 const sales=login("ventas","Temporal-123456","Cambio-123456");
 assert.equal(sales.info().db.pac.find(p=>p.id===a.id).Privacidad37,undefined);
 act(openCase(a.id,"Acceso"),false,sales);
 act(transition(a.id,c.case_id,"privacyReview37"));act(transition(a.id,c.case_id,"privacyClose37"));
 assert.equal(patient(a.id).Recordatorios.length,0);act(consent);assert.equal(patient(a.id).Recordatorios.length,1);
});
test("F3-12 CSV reconoce cabecera reordenada y rechaza columnas duplicadas",()=>{
 const headers=[...importHeaders].reverse();
 const row=headers.map(h=>h==="Nombre"?"Ficha prueba":h==="Tipo"?"Paciente":"");
 assert.equal(parseContacts(headers.join(";")+"\n"+row.join(";"))[0].Nombre,"Ficha prueba");
 headers[0]=headers[1];assert.throws(()=>parseContacts(headers.join(";")+"\n"+row.join(";")));
});
