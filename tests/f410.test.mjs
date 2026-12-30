import test from "node:test";
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execute} from "../lib/security.mjs";
import {openDB,verifyAll} from "../lib/sites.mjs";
import {today} from "../lib/catalog.mjs";
import {derive} from "../lib/views.mjs";
import {journalGroups50,trialControls50,accountingView50,financialKPIs50} from "../lib/accounting50.mjs";
test("F4-10: trazabilidad histórica, apertura y separación de clases",()=>{
 const journal=[
 {id:"r",Comprobante:"R",Fecha:"2026-03-01",Debe:"501",Haber:"101",Total:100},
 {id:"b",Comprobante:"B",Fecha:"2026-02-01",Debe:"101",Haber:"701",Total:50},
 {id:"o",Fecha:"2026-02-01",Debe:"01",Haber:"09",Total:200},
 {id:"old2",Fecha:"2026-02-01",Debe:"91",Haber:"99",Total:80},
 {id:"a",Comprobante:"A",Fecha:"2026-01-01",Debe:"101",Haber:"501",Total:100}];
 const books=[{id:"A",Fecha:"2026-01-01",Tipo:"Manual",Estado:"Revertido"},{id:"B",Fecha:"2026-02-01",Tipo:"Venta"},{id:"R",Fecha:"2026-03-01",Revierte:"A",Tipo:"Reversión"}];
 assert.equal(journalGroups50(journal,books,"","2026-02-28").find(g=>g.id==="A").status,"Contabilizado");
 assert.equal(journalGroups50(journal,books).find(g=>g.id==="A").reversal,"R");
 assert.equal(journalGroups50(journal,books).filter(g=>g.kind==="Histórico sin comprobante").length,2);
 const r=trialControls50(journal,["101","501","701","01","09","91","99"].map(Código=>({Código})),"2026-02-01","2026-02-28");
 assert.deepEqual([r.debit,r.credit,r.closing,r.unknown.length],[330,330,0,0]);
 assert.deepEqual(r.rows.find(x=>x.code==="101"),{code:"101",opening:100,debit:50,credit:0,closing:150,known:true});
 assert.deepEqual(r.groups.map(g=>g.debit),[50,200,80]);
 assert(trialControls50(journal,[]).unknown.includes("101"));
});
test("F4-10: control de auxiliares sin confundir falta de permiso con cero",()=>{
 const d={journal:[{Debe:"121",Haber:"701",Total:100},{Debe:"201",Haber:"421",Total:200}],sale:[{Saldo:100}],purchase:[{Saldo:200}],FacturasLab18:[],prod:[{Costo:100,Stock:2},{Categoría:"Servicio",Costo:999,Stock:10}],CreditosCliente17:[]};
 const rights=Object.fromEntries(["journal","review","sale","purchase","prod","stock","due"].map(k=>[k,["read"]]));
 accountingView50(d,rights);const row=c=>d.ControlContable50.find(r=>r.id===c);
 assert.equal(row("121").Estado,"Conforme");assert.equal(row("421").Estado,"Conforme");assert.equal(row("201").Diferencia,0);
 assert.equal(row("4654").Auxiliar,null);assert.equal(row("422").Estado,"No evaluable");
 delete rights.sale;delete rights.due;accountingView50(d,rights);
 assert.equal(row("121").Auxiliar,null);assert.equal(row("421").Diferencia,null);
 const denied={journal:d.journal};accountingView50(denied,{journal:["read"]});assert(!denied.ControlContable50);
});
test("F4-10: ratios, reclasificación y comparación sin evidencia",()=>{
 const s={assets:[{group:"AC",code:"101",amount:1000},{group:"AC",code:"122",amount:-100}],liabilities:[{group:"PC",code:"421",amount:500},{group:"PC",code:"422",amount:-50}],result:[{group:"V",amount:700},{group:"CV",amount:-300}],resultTotal:250};
 const prior={from:"2025-01-01",to:"2025-01-31"},r=financialKPIs50(s,[{id:"close",Fecha:"2025-01-01"},{id:"sale",Fecha:"2026-01-01"}],prior,"2026-01-01","2026-01-31",["close"]);
 assert.deepEqual([r.ac,r.pc,r.working,r.current,r.gross,r.activity,r.priorActivity],[1050,600,450,1.75,400,1,0]);
 const empty=financialKPIs50({assets:[],liabilities:[],result:[],resultTotal:0},[],null,"","");
 assert.equal(empty.current,null);assert.equal(empty.netMargin,null);assert.equal(empty.grossMargin,null);
});
test("F4-10: SQLite, comprobante múltiple, permisos y saldos conciliados",t=>{
 const dir=mkdtempSync(join(tmpdir(),"mena-f410-"));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const password=()=>randomBytes(24).toString("hex")+"!Aa1",call=(cmd,token="")=>execute(cmd,token,dir),key=password();
 assert.equal(call({op:"setup",Clave:key}).status,200);
 function login(Usuario,Clave,nueva){
  const auth=call({op:"login",Usuario,Clave,nueva});assert(auth.body.me,auth.body.error);let s=auth.body;
  const send=(cmd,ok=true)=>{const r=call(cmd?{site:s.me.site,sid:s.me.sid,version:s.db.version,...cmd}:null,auth.cookie);assert.equal(r.status,ok?200:400,r.body.error);if(r.body.me)s=r.body;return ok?s.db:r.body;};
  send.state=()=>s;return send;
 }
 const a=login("admin",key),d=()=>a.state().db,day=today(),initial=d().ControlContable50.find(r=>r.id==="121").Diferencia;
 const posted=a({k:"journal",data:{Fecha:day,Concepto:"Asiento ficticio F410",Lineas:[{account:"121",side:"Debe",amount:"11.01"},{account:"101",side:"Debe",amount:"5.00"},{account:"501",side:"Haber",amount:"16.01"}]}}).journal[0];
 const group=journalGroups50(d().journal,d().books,day,day).find(g=>g.id===posted.Comprobante);
 assert.equal(group.total,1601);assert.equal(group.rows.length,2);
 assert.equal(d().ControlContable50.find(r=>r.id==="121").Diferencia,initial-1101);
 const controls=trialControls50(d().journal,d().chart,day,day);assert.equal(controls.closing,0);assert.equal(controls.debit,controls.credit);
 assert.equal(derive(d(),day,day).ControlContable50.find(r=>r.id==="121").Diferencia,initial-1101);
 function create(Rol,deny=[]){const Usuario="f410-"+randomBytes(5).toString("hex"),temp=password();a(null);a({k:"user",data:{Nombre:"Perfil ficticio",Usuario,Rol,Clave:temp,sites:[1],deny}});return login(Usuario,temp,password());}
 const manager=create("Gerente general"),physical=create("Contador físico"),limited=create("Contabilidad",["asset.read"]),denied=create("Contabilidad",["sale.read"]);
 assert(!physical.state().db.ControlContable50);
 assert(!denied.state().db.ControlContable50);
 assert.equal(limited.state().db.ControlContable50.find(r=>r.id==="4654").Estado,"No evaluable");
 assert.equal(limited.state().db.ControlContable50.find(r=>r.id==="4654").Auxiliar,null);
 manager(null);manager({k:"journal",data:{Fecha:day,Concepto:"No permitido",Debe:"101",Haber:"501",Total:1}},false);
 const db=openDB(dir);try{verifyAll(db);}finally{db.close();}
});
