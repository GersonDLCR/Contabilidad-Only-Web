import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execute} from "../lib/security.mjs";
import {openDB,verifyAll} from "../lib/sites.mjs";
import {today} from "../lib/catalog.mjs";
const day=today(),old=new Date(Date.parse(day)-86400000).toISOString().slice(0,10),pw="Mena-Prueba-304R!";
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),"mena-f304r-"));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 execute({op:"setup",Clave:pw},"",dir);
 function login(Usuario="admin",Clave=pw,nueva){
  const a=execute({op:"login",Usuario,Clave,nueva},"",dir);assert(a.cookie,a.body.error);let state=a.body;
  const send=(cmd,status=200)=>{const r=execute(cmd?{site:state.me.site,sid:state.me.sid,version:state.db.version,...cmd}:null,a.cookie,dir);assert.equal(r.status,status,r.body.error);if(r.body.me)state=r.body;return r.body;};send.state=()=>state.db;return send;
 }
 const send=login();return {send,dir,login};
}
const rate=(send,Fecha,Cambio)=>send({k:"rates",data:{Fecha,Cambio,Fuente:"Prueba 304R"}}).db.rates[0].rateId;
const bank=(send,Nombre)=>send({k:"treasury",op:"account16",data:{Nombre,Cuenta:"FICTICIA",Moneda:"USD"}}).db.Bancos16[0].id;
function fund(send,account,Fecha,TasaId,n){
 const j=send({k:"journal",data:{Fecha,Concepto:"Fondo USD",Debe:"10412",Haber:"501",Total:n,Moneda:"USD",TasaId}}).db.journal[0];
 send({k:"treasury",op:"assign16",id:j.id,data:{Cuenta:account}});
}
test("F3-04-R: aprobación por otro usuario, no autoaprobación, rechazo de repetición y propuesta desactualizada",t=>{
 const {send,login,dir}=fixture(t);
 send({k:"user",data:{Nombre:"Contador prueba",Usuario:"revisor",Rol:"Contabilidad",Clave:"Temporal-12345678",sites:[1],deny:[]}});
 const other=login("revisor","Temporal-12345678","Definitiva-12345678");
 const command={k:"journal",propose:true,data:{Fecha:day,Concepto:"Asiento aprobado",Debe:"101",Haber:"501",Total:30},requestId:"f304r-propuesta-0001"};
 const count=send.state().journal.length;
 const r=send(command);assert(r.proposed);assert.equal(r.db.journal.length,count);const id=r.db.Aprobaciones24[0].id;
 assert(send(command).duplicate);
 const data={id,decision:"Aprobada",reason:"Revisado con documentación"};
 send({op:"approve24",data},400);other(null);
 const approved=other({op:"approve24",data});assert.equal(approved.db.journal.length,count+1);assert.equal(approved.db.Aprobaciones24[0].state,"Aprobada");
 other({op:"approve24",data},400);send(null);
 const next=send({...command,requestId:"f304r-propuesta-0002"}).db.Aprobaciones24.find(x=>x.state==="Pendiente").id;
 send({k:"journal",data:{...command.data,Concepto:"Otro asiento"}});other(null);
 other({op:"approve24",data:{...data,id:next}},400);
 other({op:"approve24",data:{...data,id:next,decision:"Rechazada"}});
 assert.equal(other.state().Aprobaciones24.find(x=>x.id===next).state,"Rechazada");
 const sql=openDB(dir);verifyAll(sql);sql.close();
});
test("F3-04-R: cobro y pago USD en banco individual, cambio, saldo e integridad",t=>{
 const {send,dir}=fixture(t),a=bank(send,"Banco A USD"),b=bank(send,"Banco B USD"),r=rate(send,old,3.6);
 fund(send,a,old,r,500);
 const d=send.state(),p=d.prod.find(x=>x.Stock>1&&x.Categoría!=="Servicio");
 const purchase=send({k:"purchase",data:{Fecha:old,Proveedor:d.vendor[0].id,Factura:"USD-304R",Producto:p.id,Cantidad:1,Total:100,Vence:day,Almacén:d.principal,Moneda:"USD",TasaId:r}}).db.purchase[0];
 const r2=rate(send,day,3.8);
 send({k:"purchase",op:"pay",id:purchase.id,data:{TasaId:r2,Transferencia:30,CuentaBancoUSD:b}},400);
 const paid=send({k:"purchase",op:"pay",id:purchase.id,data:{TasaId:r2,Transferencia:30,CuentaBancoUSD:a}}).db;
 assert.equal(paid.Bancos16.find(x=>x.id===a).balance,47000);assert.equal(paid.Bancos16.find(x=>x.id===a).book,168600);
 const sold=send({k:"pos",data:{Fecha:day,Paciente:d.pac[0].id,Vendedor:d.staff[0].id,Documento:"Ticket",Detalle:[{product:p.id,q:1}],Almacén:d.principal,Moneda:"USD",TasaId:r2,Transferencia:1,CuentaBancoUSD:b}}).db;
 assert.equal(sold.Bancos16.find(x=>x.id===b).balance,100);assert.equal(sold.Bancos16.find(x=>x.id===b).book,380);
 const audit=send({op:"auditLedger24",data:{Fecha:old}}).audit;
 assert.equal(audit.banks.accounts.find(x=>x.id===a).amount,50000);assert.equal(audit.banks.accounts.find(x=>x.id===b).amount,0);
 assert.equal(audit.totals.reduce((n,x)=>n+x.balance,0),0);
 for(const row of audit.totals)assert.equal(audit.rows.filter(x=>x.account===row.account).reduce((n,x)=>n+x.balance,0),row.balance);
 const sql=openDB(dir);verifyAll(sql);sql.close();
});
test("F3-04-R: revaluación bancaria individual histórica y reversión conservan moneda original",t=>{
 const {send,dir}=fixture(t),a=bank(send,"Banco USD 1"),b=bank(send,"Banco USD 2"),r=rate(send,old,3.5);
 fund(send,a,old,r,100);fund(send,b,old,r,200);
 const next=rate(send,old,3.8);
 const fx=send({k:"rates",op:"revalue20",data:{Fecha:old,Tasa:next,IncluirBanco:"Individual"}}).db.Revaluaciones20[0];
 assert.equal(send.state().Bancos16.find(x=>x.id===a).book,38000);assert.equal(fx.day,old);assert.equal(fx.detail.find(x=>x.account===a).difference,3000);assert.equal(fx.detail.find(x=>x.account===b).difference,6000);
 let audit=send({op:"auditLedger24",data:{Fecha:old}}).audit;assert.equal(audit.banks.accounts.find(x=>x.id===a).book,38000);
 send({k:"rates",op:"reverseFx20",id:fx.id});audit=send({op:"auditLedger24",data:{Fecha:day}}).audit;assert.equal(audit.banks.accounts.find(x=>x.id===a).book,35000);
 const sql=openDB(dir);verifyAll(sql);sql.close();
});
test("F3-04-R: recuperación del recibo después de nueva sesión y aislamiento de sede",t=>{
 const {send,login}=fixture(t),id="f304r-recuperacion-0001";
 send({k:"journal",requestId:id,data:{Fecha:day,Concepto:"Recuperación",Debe:"101",Haber:"501",Total:10}});
 const other=login();assert.equal(other({op:"requestStatus24",data:{requestId:id}}).committed,true);
 assert.equal(other({op:"requestStatus24",data:{requestId:"f304r-no-existe-0001"}}).committed,false);
 send({k:"branch",data:{Nombre:"Óptica Mena",Sede:"Otra sede"}});other(null);other({op:"switch",data:{site:2}});
 assert.equal(other({op:"requestStatus24",data:{requestId:id}}).committed,false);
});
