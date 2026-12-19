import {invoice36,saleInvoice36,fiscalPurchaseGuard36} from './asset-fiscal36.mjs';
import {bankPolicy31} from './treasury31.mjs';
import {bankOpen30} from './treasury30.mjs';
import {activeAsset35,control35,closeDiagnostics35,advancedView35} from './advanced35.mjs';
import {lookup34,provisions34,closeDigest34,closeChecks34,closeGuard34,provisionBank34,advancedView34} from './advanced34.mjs';
import {randomUUID,createHash} from 'node:crypto';
import {check} from './core.mjs';
import {today} from './catalog.mjs';
import {decimal,soles,proportion} from './money.mjs';
import {isDay} from './people-helpers.mjs';
import {bankFxBalance,reconstructFx} from './fx-audit.mjs';
import {bankAccountsAt24} from './accounting24.mjs';
import {balanceAt} from './controls.mjs';
import {allowedGroups,nominal,statements20,compare34,budgetExecution20} from './financial-statements.mjs';
const all=(s,q,...a)=>s.prepare(q).all(...a),get=(s,q,...a)=>s.prepare(q).get(...a),put=(s,q,...a)=>s.prepare(q).run(...a);
const ddl=[
 'CREATE TABLE account_map20(id INTEGER PRIMARY KEY,code TEXT NOT NULL REFERENCES chart("Código"),"group" TEXT NOT NULL,reason TEXT NOT NULL,actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT',
 'CREATE TABLE asset_plan20(asset TEXT PRIMARY KEY REFERENCES asset(id),start TEXT NOT NULL,residual INTEGER NOT NULL CHECK(residual>=0),expense TEXT NOT NULL REFERENCES chart("Código"),accumulated TEXT NOT NULL REFERENCES chart("Código"),actor TEXT NOT NULL) STRICT',
 'CREATE TABLE provision20(id TEXT PRIMARY KEY,description TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>0),remaining INTEGER NOT NULL CHECK(remaining BETWEEN 0 AND amount),due TEXT NOT NULL,reason TEXT NOT NULL,actor TEXT NOT NULL,day TEXT NOT NULL) STRICT',
 'CREATE TABLE provision_event20(id TEXT PRIMARY KEY,provision TEXT NOT NULL REFERENCES provision20(id),kind TEXT NOT NULL CHECK(kind IN (\'Liberación\',\'Pago\')),amount INTEGER NOT NULL CHECK(amount>0),reason TEXT NOT NULL,actor TEXT NOT NULL,day TEXT NOT NULL) STRICT',
 'CREATE TABLE center20(id INTEGER PRIMARY KEY,code TEXT NOT NULL UNIQUE,name TEXT NOT NULL,actor TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1))) STRICT',
 'CREATE TABLE center_book20(id INTEGER PRIMARY KEY,book TEXT NOT NULL REFERENCES books4(id),center INTEGER NOT NULL REFERENCES center20(id),reason TEXT NOT NULL,actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT',
 'CREATE TABLE center_budget20(id INTEGER PRIMARY KEY,center INTEGER NOT NULL REFERENCES center20(id),period TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>=0),reason TEXT NOT NULL,actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT',
 'CREATE TABLE year_close20(year TEXT PRIMARY KEY,day TEXT NOT NULL,operation TEXT NOT NULL UNIQUE,result INTEGER NOT NULL,snapshot TEXT NOT NULL,digest TEXT NOT NULL,actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT',
 'CREATE TABLE year_open20(year TEXT PRIMARY KEY,prior TEXT NOT NULL REFERENCES year_close20(year),snapshot TEXT NOT NULL,digest TEXT NOT NULL,actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT',
 'CREATE TABLE fx_batch20(id TEXT PRIMARY KEY,day TEXT NOT NULL,rate INTEGER NOT NULL REFERENCES rates4(id),detail TEXT NOT NULL,actor TEXT NOT NULL,reversal TEXT UNIQUE,reversed_day TEXT) STRICT',
];
const addedAccounts={'1219':'Ajuste de valor en libros USD clientes (analítica interna)','4219':'Ajuste de valor en libros USD proveedores (analítica interna)','4699':'Ajuste de valor en libros USD otras obligaciones (analítica interna)','481':'Provisiones para litigios y otras obligaciones (demo)','686':'Gasto por provisiones','5911':'Resultado acumulado · utilidad de cierre (demo)','5921':'Resultado acumulado · pérdida de cierre (demo)','01':'Cuentas de orden deudoras (demo)','09':'Cuentas de orden acreedoras (demo)','91':'Costos analíticos (demo)','99':'Contrapartida analítica (demo)'};
export function installAdvanced(sql,q){
 for(const stmt of ddl)sql.exec(q(stmt));
 const add=sql.prepare(q('INSERT INTO chart(id,posicion,"Código",Nombre) VALUES(?,?,?,?)'));
 let position=sql.prepare(q('SELECT COALESCE(MIN(posicion),0) n FROM chart')).get().n;
 for(const [code,name] of Object.entries(addedAccounts))if(!sql.prepare(q('SELECT 1 FROM chart WHERE "Código"=?')).get(code))add.run('PCGE20-'+code,--position,code,name);
}
const txt=(v,min=3,max=250)=>{const s=String(v??'').trim();check(s.length>=min&&s.length<=max,'Texto obligatorio o fuera de rango');return s;};
const validDay=x=>{check(isDay(x),'Fecha inválida');return x;};
const month=x=>{check(typeof x==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(x),'Mes inválido');return x;};
const integer=(x,min,max)=>{const n=Number(x);check(Number.isInteger(n)&&n>=min&&n<=max,'Cantidad inválida');return n;};
const money=(x,zero=false)=>{const n=decimal(x);check(n<=100000000&&(zero||n>0),'Importe inválido');return n;};
const ref=p=>p+'-'+randomUUID();
const hash=x=>createHash('sha256').update(x).digest('hex');
const bump=(s,d)=>put(s,'UPDATE control SET version=? WHERE id=1',++d.version);
const leg=(Debe,Haber,Total,Fecha,Concepto)=>({Debe,Haber,Total,Fecha,Concepto});
const endOf=m=>new Date(Date.UTC(Number(m.slice(0,4)),Number(m.slice(5,7)),0)).toISOString().slice(0,10);
const addMonth=(m,n)=>new Date(Date.UTC(Number(m.slice(0,4)),Number(m.slice(5,7))-1+n,1)).toISOString().slice(0,7);
const currentMaps=s=>all(s,'SELECT * FROM account_map20 ORDER BY id DESC').filter((x,i,a)=>a.findIndex(y=>y.code===x.code)===i);
const closingIds=s=>all(s,'SELECT jid FROM parts4 WHERE book IN (SELECT id FROM books4 WHERE kind=?)','Cierre ejercicio20').map(x=>x.jid);
const bookRows=(s,d,id)=>all(s,'SELECT jid FROM parts4 WHERE book=?',id).map(x=>d.journal.find(j=>j.id===x.jid)).filter(Boolean);
const openFx=s=>get(s,'SELECT * FROM fx_batch20 WHERE reversal IS NULL');
export const advancedOps=['reviewChart35','asset35','payAsset35','disposeAsset35','requestCommit35','reviewCommit35','releaseCommit35','closeControl35','importChart34','closePolicy34','closeReview34','splitCenter34','depreciateBatch34','provision34','map20','asset20','depreciate20','provision20','release20','settle20','center20','disableCenter20','assignCenter20','budget20','closeYear20','openYear20','revalue20','reverseFx20'];
export function advancedGuard(s,d,cmd){
 const {k,id,op='save',data={}}=cmd;
 fiscalPurchaseGuard36(s,d,cmd);
 if(k==='asset'&&id)check(activeAsset35(s,id),'Activo dado de baja');
 if(k==='purchase'&&op==='save'&&data.Proveedor&&data.Factura)check(!get(s,'SELECT 1 FROM asset_acq35 WHERE vendor=? AND document=?',data.Proveedor,String(data.Factura).trim().toUpperCase()),'Documento de activo ya registrado');
 if(k==='asset'&&op==='toggle')check(!get(s,'SELECT 1 FROM asset_plan20 WHERE asset=?',id),'Activo controlado: usa depreciación programada');
 if(k==='period'&&op==='toggle'){
  const p=d.period.find(x=>x.id===id);check(!p||!get(s,'SELECT 1 FROM year_close20 WHERE year=?',p.Periodo.slice(0,4)),'Ejercicio cerrado formalmente; reapertura anual no disponible');
 }
 if(openFx(s)){
  if(['sale','purchase','expense'].includes(k)&&['pay','refund'].includes(op)&&get(s,'SELECT 1 FROM foreign4 WHERE operation=?',id))check(false,'Revierte la revaluación activa antes de liquidar USD');
  if(k==='journal'&&op==='toggle'&&d.journal.some(j=>j.id===id&&(j.Debe==="10412"||j.Haber==="10412")))check(false,"Revierte primero la revaluación activa");
  if(data.Moneda==='USD')check(false,'Revierte la revaluación activa antes de registrar operaciones USD');
 }
}
export function advancedAction(s,d,cmd,u,rights,post){
 const {k,id,op,data:a={}}=cmd,permit=(m,p)=>check(rights[m].includes(p),'Sin permiso de contabilidad avanzada');
 const done=x=>{bump(s,d);return String(x);};
 const journal=()=>permit('journal','create');
 const account=x=>check(d.chart.some(c=>c.Código===x),'Cuenta inexistente');
 const book=(k,op,operation,entries,kind,asset)=>{check(entries.length,'No hay movimientos por registrar');return post({k,op,data:{}},{advanced:{operation,entries,kind,asset}});};
 const ensureCode=code=>{const refs=lookup34(code);check(refs.length===1,'Código de referencia no único');if(!d.chart.some(c=>c.Código===code)){permit('chart','create');post({k:'chart',data:{Código:code,Nombre:refs[0][1]}});}};
 if(op==='reviewChart35'){
  check(k==='chart','Módulo incorrecto');permit(k,'manageAdvanced');const c=d.chart.find(c=>c.Código===a.Cuenta);check(c&&['Revisado','Analítica interna','Requiere ajuste'].includes(a.Estado),'Cuenta o estado inválido');check(a.Estado!=='Revisado'||lookup34(c.Código).length===1,'Código sin coincidencia única');
  return done(put(s,'INSERT INTO chart_review35(code,name,status,reason,actor) VALUES(?,?,?,?,?)',c.Código,c.Nombre,a.Estado,txt(a.Motivo,10),u.Usuario).lastInsertRowid);
 }
 if(op==='closeControl35'){
  check(k==='period','Módulo incorrecto');permit(k,'manageAdvanced');journal();check(u.Rol==='Administrador'&&['Sí','No'].includes(a.Obligatorio),'Solo administración');return done(put(s,'INSERT INTO close_control35(required,reason,actor) VALUES(?,?,?)',+(a.Obligatorio==='Sí'),txt(a.Motivo,10),u.Usuario).lastInsertRowid);
 }
 if(['requestCommit35','reviewCommit35','releaseCommit35'].includes(op)){
  check(k==='budget','Módulo incorrecto');permit(k,'manageAdvanced');permit('books','read');permit('journal','read');
  if(op==='requestCommit35'){const center=get(s,'SELECT * FROM center20 WHERE id=? AND active=1',Number(a.Centro));check(center,'Centro activo requerido');const period=month(a.Periodo);check(!d.period.some(p=>p.Estado==='Cerrado'&&p.Periodo>=period),'Periodo cerrado');return done(put(s,"INSERT INTO budget_commit35(center,period,amount,description,actor,state) VALUES(?,?,?,?,?,'Solicitado')",center.id,period,money(a.Importe),txt(a.Descripcion,10),u.Usuario).lastInsertRowid);}
  const c=get(s,'SELECT * FROM budget_commit35 WHERE id=?',Number(id));check(c,'Compromiso inexistente');const reason=txt(a.Motivo,10);
  if(op==='releaseCommit35'){check(c.state==='Aprobado','Compromiso no aprobado');put(s,"UPDATE budget_commit35 SET state='Liberado',closed_by=?,closed_reason=? WHERE id=?",u.Usuario,reason,c.id);return done(c.id);}
  check(c.state==='Solicitado'&&c.actor!==u.Usuario&&['Aprobado','Rechazado'].includes(a.Decision),'Revisión independiente requerida');
  if(a.Decision==='Aprobado'){
   check(get(s,'SELECT 1 FROM center20 WHERE id=? AND active=1',c.center)&&!d.period.some(p=>p.Estado==='Cerrado'&&p.Periodo>=c.period),'Centro o periodo no habilitado');
   const partMap=new Map(all(s,"SELECT jid,book FROM parts4").map(x=>[x.jid,x.book]));
   const execution=budgetExecution20(d.journal.map(j=>({...j,Comprobante:partMap.get(j.id)})),all(s,'SELECT id,reverse_of Revierte FROM books4'),all(s,'SELECT * FROM center_book20 ORDER BY id DESC'),all(s,'SELECT * FROM center_budget20 ORDER BY id DESC'),all(s,'SELECT * FROM center20'),closingIds(s),c.period,all(s,'SELECT * FROM center_split34 ORDER BY id DESC').map(x=>({...x,allocation:JSON.parse(x.allocation)}))).centers.find(x=>x.id===c.center);
   const reserved=get(s,"SELECT COALESCE(SUM(amount),0) n FROM budget_commit35 WHERE state='Aprobado' AND center=? AND period=?",c.center,c.period).n;
   check(execution.available!==null&&execution.available-reserved>=c.amount,'Presupuesto disponible insuficiente');
  }
  put(s,'UPDATE budget_commit35 SET state=?,reviewer=?,reason=? WHERE id=?',a.Decision,u.Usuario,reason,c.id);return done(c.id);
 }
 if(op==='asset35'){
  check(k==='asset','Módulo incorrecto');permit(k,'manageAdvanced');permit(k,'create');journal();
  const date=validDay(a.Fecha),start=month(a.Inicio),cost=money(a.Costo),residual=money(a.Residual||0,true),months=integer(a.Meses,1,600),code=String(a.Cuenta);
  check(date<=today()&&start>=date.slice(0,7)&&residual<cost&&cost-residual>=months&&['333','334','335','336'].includes(code)&&['Crédito','Banco'].includes(a.Modalidad),'Parámetros de activo inválidos');
  ensureCode(code);ensureCode('683');ensureCode('3951');
  const fiscal=a.Fiscal==='Sí',tax=fiscal?money(a.IGVCompra||0,true):0,creditTax=fiscal?money(a.IGVRecuperable||0,true):0,invoice=fiscal?invoice36(s,d,a,cost,tax,creditTax,permit):null,gross=cost+creditTax;
  if(creditTax)ensureCode('40111');
  let vendor=null,document='',due='',bank=null;
  if(a.Modalidad==='Crédito'){permit('vendor','read');vendor=a.Proveedor;document=invoice?.doc||txt(a.Documento,3).toUpperCase();due=validDay(a.Vence);check(d.vendor.some(v=>v.id===vendor)&&due>=date&&!get(s,'SELECT 1 FROM asset_acq35 WHERE vendor=? AND document=?',vendor,document)&&!d.purchase.some(p=>p.Proveedor===vendor&&String(p.Factura).trim().toUpperCase()===document),'Proveedor, vencimiento o documento duplicado inválido');ensureCode('4654');}
  else {check(date===today(),'Alta bancaria controlada requiere fecha de hoy');if(invoice){vendor=a.Proveedor;document=invoice.doc;}bank=provisionBank34(s,a,gross,rights);}
  const r=post({k:'asset',data:{Nombre:txt(a.Nombre),Fecha:date,Costo:a.Costo,Meses:months,Ubicación:txt(a.Ubicacion),Serie:txt(a.Serie,0)}},{assetRegistration35:{account:code,credit:a.Modalidad==='Crédito',tax:creditTax}});
  put(s,'INSERT INTO asset_plan20 VALUES(?,?,?,?,?,?)',r.id,start,residual,'683','3951',u.Usuario);
  put(s,'INSERT INTO asset_acq35 VALUES(?,?,?,?,?,?,?,?)',r.id,code,vendor,document,a.Modalidad,due,a.Modalidad==='Crédito'?gross:0,u.Usuario);
  if(invoice)put(s,'INSERT INTO asset_invoice36 VALUES(?,?,?,?,?,?,?,?)',r.id,invoice.profile,invoice.ruc,invoice.doc,invoice.base,invoice.tax,invoice.credit,u.Usuario);
  if(bank)for(const j of d.journal.filter(j=>j.Concepto===r.id&&j.Haber==='104'))put(s,'INSERT INTO bank_link16 VALUES(?,?,?,?,?)',j.id,bank.id,-j.Total,-j.Total,u.Usuario);
  return r.id;
 }
 if(op==='payAsset35'){
  check(k==='asset','Módulo incorrecto');permit(k,'manageAdvanced');journal();const acq=get(s,'SELECT * FROM asset_acq35 WHERE asset=?',id),amount=money(a.Importe),reference=txt(a.Referencia,3);
  check(acq&&acq.mode==='Crédito'&&amount<=acq.remaining&&!get(s,'SELECT 1 FROM asset_pay35 WHERE asset=? AND reference=?',id,reference),'Saldo o referencia inválido');
  const bank=provisionBank34(s,a,amount,rights),operation=ref('PAGACT');book(k,op,operation,[leg('4654','104',amount,today(),operation)],'Pago activo35');
  if(bank){const j=d.journal.find(j=>j.Concepto===operation&&j.Haber==='104');check(j,'Asiento bancario faltante');put(s,'INSERT INTO bank_link16 VALUES(?,?,?,?,?)',j.id,bank.id,-amount,-amount,u.Usuario);}
  put(s,'INSERT INTO asset_pay35 VALUES(?,?,?,?,?,?)',operation,id,today(),amount,reference,u.Usuario);put(s,'UPDATE asset_acq35 SET remaining=remaining-? WHERE asset=?',amount,id);return operation;
 }
 if(op==='disposeAsset35'){
  check(k==='asset','Módulo incorrecto');permit(k,'manageAdvanced');journal();const r=d.asset.find(x=>x.id===id),p=get(s,'SELECT * FROM asset_plan20 WHERE asset=?',id);check(r&&p&&activeAsset35(s,id),'Activo controlado y vigente requerido');
  const posted=Object.keys(r).filter(x=>/^\d{4}-\d{2}$/.test(x)).length;check(posted>=r.Meses||addMonth(p.start,posted)>=today().slice(0,7),'Registra depreciaciones de meses terminados antes de dar de baja');
  const acq=get(s,'SELECT * FROM asset_acq35 WHERE asset=?',id),original=d.journal.find(j=>j.Concepto===id&&j.Haber==='104'),code=acq?.account||original?.Debe;check(code&&code.startsWith('33'),'Cuenta de adquisición no identificada');
  const carrying=r.Costo-r.Depreciación,net=money(a.Neto||0,true),tax=money(a.IGV||0,true),reference=txt(a.Referencia,3),reason=txt(a.Motivo,10);check((net>0||tax===0)&&(!tax||a.Confirmar==='Sí'),'Confirma impuesto documentado');
  const fiscalSale=a.FiscalVenta==='Sí'?saleInvoice36(s,a,net,tax,permit):null;
  const operation=ref('BAJACT'),date=today(),entries=[];ensureCode('6551');if(r.Depreciación)entries.push(leg(p.accumulated,code,r.Depreciación,date,operation));if(carrying)entries.push(leg('6551',code,carrying,date,operation));
  let bank=null;if(net){check(a.Confirmar==='Sí','Confirma venta documentada y criterio tributario');ensureCode('75642');entries.push(leg('104','75642',net,date,operation));if(tax){ensureCode('40111');entries.push(leg('104','40111',tax,date,operation));}
   if(a.CuentaBancoPEN){permit('treasury','operateTreasury');bank=get(s,"SELECT * FROM bank_account16 WHERE id=? AND currency='PEN'",Number(a.CuentaBancoPEN));check(bank,'Cuenta PEN inválida');bankOpen30(s,bank.id,date);}check(!bankPolicy31(s).required||bank,'Política exige cuenta PEN individual');
  }
  book(k,op,operation,entries,'Baja activo35');if(bank)for(const j of d.journal.filter(j=>j.Concepto===operation&&j.Debe==='104'))put(s,'INSERT INTO bank_link16 VALUES(?,?,?,?,?)',j.id,bank.id,j.Total,j.Total,u.Usuario);
  put(s,'INSERT INTO asset_disposal35 VALUES(?,?,?,?,?,?,?,?,?,?,?)',id,operation,date,r.Costo,r.Depreciación,carrying,net,tax,reference,reason,u.Usuario);
  if(fiscalSale)put(s,'INSERT INTO asset_sale36 VALUES(?,?,?,?,?,?,?,?)',id,fiscalSale.profile,fiscalSale.kind,fiscalSale.party,fiscalSale.doc,net,tax,u.Usuario);return operation;
 }
 if(op==='importChart34'){
  check(k==='chart','Módulo incorrecto');permit(k,'manageAdvanced');permit(k,'create');check(!d.chart.some(c=>c.Código===a.Cuenta),'Cuenta ya existe: conserva la denominación local');ensureCode(String(a.Cuenta));return a.Cuenta;
 }
 if(op==='closePolicy34'||op==='closeReview34'){
  check(k==='period','Módulo incorrecto');permit(k,'manageAdvanced');journal();check(u.Rol==='Administrador','Solo administración');
  if(op==='closePolicy34'){check(['Sí','No'].includes(a.Independiente),'Política inválida');return done(put(s,'INSERT INTO close_policy34(required,actor,reason) VALUES(?,?,?)',+(a.Independiente==='Sí'),u.Usuario,txt(a.Motivo,10)).lastInsertRowid);}
  const year=String(a.Ejercicio);check(/^\d{4}$/.test(year)&&year+'-12-31'<today()&&!get(s,'SELECT 1 FROM year_close20 WHERE year=?',year),'Ejercicio terminado y abierto requerido');check(closeChecks34.every(c=>a.Checks?.[c]===true),'Completa la revisión de cierre');
  return done(put(s,'INSERT INTO close_review34(year,digest,checks,reason,actor) VALUES(?,?,?,?,?)',year,closeDigest34(d,year),JSON.stringify(closeChecks34),txt(a.Motivo,10),u.Usuario).lastInsertRowid);
 }
 if(op==='splitCenter34'){
  check(k==='budget','Módulo incorrecto');permit(k,'manageAdvanced');permit('journal','read');permit('books','read');
  const parent=get(s,'SELECT * FROM books4 WHERE id=?',a.Asiento),rows=parent?bookRows(s,d,parent.id):[];
  check(parent&&!parent.reverse_of&&parent.kind!=='Cierre ejercicio20'&&rows.some(r=>r.Debe.startsWith('6')||r.Haber.startsWith('6')),'Asiento operativo de gasto requerido');
  check(Array.isArray(a.Distribucion)&&a.Distribucion.length>=2&&a.Distribucion.length<=20,'Selecciona de 2 a 20 centros');
  const dist=a.Distribucion.map(x=>({center:Number(x.Centro),share:decimal(x.Porcentaje)}));
  check(new Set(dist.map(x=>x.center)).size===dist.length&&dist.every(x=>x.share>0&&get(s,'SELECT 1 FROM center20 WHERE id=? AND active=1',x.center))&&dist.reduce((n,x)=>n+x.share,0)===10000,'Centros activos distintos y 100% exacto requerido');
  return done(put(s,'INSERT INTO center_split34(book,allocation,reason,actor) VALUES(?,?,?,?)',parent.id,JSON.stringify(dist),txt(a.Motivo,10),u.Usuario).lastInsertRowid);
 }
 if(op==='map20'){
  check(k==='chart','Módulo incorrecto');permit(k,'manageAdvanced');account(a.Cuenta);check(allowedGroups(a.Cuenta).includes(a.Grupo),'Clasificación incompatible con la clase de cuenta');
  const r=put(s,'INSERT INTO account_map20(code,"group",reason,actor) VALUES(?,?,?,?)',a.Cuenta,a.Grupo,txt(a.Motivo),u.Usuario);return done(r.lastInsertRowid);
 }
 if(op==='asset20'){
  check(k==='asset','Módulo incorrecto');permit(k,'create');permit(k,'manageAdvanced');journal();
  const date=validDay(a.Fecha),start=month(a.Inicio),cost=money(a.Costo),residual=money(a.Residual||0,true),months=integer(a.Meses,1,600);
  check(date<=today()&&start>=date.slice(0,7)&&residual<cost&&cost-residual>=months,'Fecha, valor residual o vida útil inválidos');
  const r=post({k:'asset',data:{Nombre:txt(a.Nombre),Fecha:date,Costo:a.Costo,Meses:months,Ubicación:txt(a.Ubicacion),Serie:txt(a.Serie,0)}});
  const exp=get(s,"SELECT code FROM rules4 WHERE rule='depreciation' ORDER BY id DESC LIMIT 1").code;
  put(s,'INSERT INTO asset_plan20 VALUES(?,?,?,?,?,?)',r.id,start,residual,exp,'395',u.Usuario);return r.id;
 }
 if(op==='depreciateBatch34'){
  check(k==='asset','Módulo incorrecto');permit(k,'manageAdvanced');journal();const m=month(a.Periodo),date=endOf(m);check(date<=today(),'El mes debe haber terminado');
  const eligible=all(s,'SELECT * FROM asset_plan20').map(p=>{const r=d.asset.find(x=>x.id===p.asset),posted=Object.keys(r).filter(x=>/^\d{4}-\d{2}$/.test(x)).length;return {p,r,posted};}).filter(({p,r,posted})=>activeAsset35(s,r.id)&&posted<r.Meses&&addMonth(p.start,posted)===m);
  check(eligible.length&&eligible.length<=500,'No hay planes con ese mes siguiente o se excede el límite de 500');
  for(const {p,r,posted} of eligible){const basis=r.Costo-p.residual,n=proportion(basis,posted+1,r.Meses)-proportion(basis,posted,r.Meses),operation=ref('DEP');book(k,op,operation,[leg(p.expense,p.accumulated,n,date,'Depreciación '+r.id+' '+m)],'Depreciación controlada20',{id:r.id,month:m,amount:n});}
  return m;
 }
 if(op==='depreciate20'){
  check(k==='asset','Módulo incorrecto');permit(k,'manageAdvanced');journal();
  const r=d.asset.find(x=>x.id===id),p=get(s,'SELECT * FROM asset_plan20 WHERE asset=?',id);check(r&&p&&activeAsset35(s,id),'Activo controlado vigente requerido');
  const posted=Object.keys(r).filter(x=>/^\d{4}-\d{2}$/.test(x)).length,m=addMonth(p.start,posted);
  check(month(a.Periodo)===m&&m<=today().slice(0,7)&&posted<r.Meses,'Registra el siguiente mes pendiente, sin saltos');
  const basis=r.Costo-p.residual,n=proportion(basis,posted+1,r.Meses)-proportion(basis,posted,r.Meses);
  const operation=ref('DEP'),date=endOf(m);check(date<=today(),'Registra depreciación al finalizar el mes');
  book(k,op,operation,[leg(p.expense,p.accumulated,n,date,'Depreciación '+id+' '+m)],'Depreciación controlada20',{id,month:m,amount:n});return operation;
 }
 if(['provision20','provision34','release20','settle20'].includes(op)){
  check(k==='journal','Módulo incorrecto');permit(k,'manageAdvanced');journal();
  const reason=txt(a.Motivo,5),amount=money(a.Importe),operation=ref('PRO'),date=today();
  if(op==='provision20'||op==='provision34'){
   const due=validDay(a.Vence);check(due>=date,'Fecha de vencimiento anterior a hoy');
   let expense='686',liability='481',category=null,assessment=null;
   if(op==='provision34'){category=a.Categoria;check(Object.hasOwn(provisions34,category),'Categoría requerida');assessment=txt(a.Evaluacion,10,500);check(a.Reconocible==='Sí','Confirma criterio de reconocimiento evaluado');[expense,liability]=provisions34[category];ensureCode(expense);ensureCode(liability);}
   book(k,op,operation,[leg(expense,liability,amount,date,operation)],'Provisión20');
   put(s,'INSERT INTO provision20 VALUES(?,?,?,?,?,?,?,?)',operation,txt(a.Descripcion),amount,amount,due,reason,u.Usuario,date);if(category)put(s,'INSERT INTO provision_meta34 VALUES(?,?,?,?,?,?)',operation,category,expense,liability,assessment,u.Usuario);return operation;
  }
  const p=get(s,'SELECT * FROM provision20 WHERE id=?',id);check(p&&amount<=p.remaining,'Importe mayor al saldo de provisión');
  const meta=get(s,'SELECT * FROM provision_meta34 WHERE provision=?',id),bank=op==='settle20'?provisionBank34(s,a,amount,rights):null;
  book(k,op,operation,[leg(meta?.liability||'481',op==='release20'?(meta?.expense||'686'):'104',amount,date,operation)],op==='release20'?'Liberación provisión20':'Pago provisión20');
  if(bank){const j=d.journal.find(j=>j.Concepto===operation&&j.Haber==='104');check(j,'Asiento bancario faltante');put(s,'INSERT INTO bank_link16 VALUES(?,?,?,?,?)',j.id,bank.id,-amount,-amount,u.Usuario);}
  put(s,'INSERT INTO provision_event20 VALUES(?,?,?,?,?,?,?)',operation,id,op==='release20'?'Liberación':'Pago',amount,reason,u.Usuario,date);
  put(s,'UPDATE provision20 SET remaining=remaining-? WHERE id=?',amount,id);return operation;
 }
 if(['center20','disableCenter20','assignCenter20','budget20'].includes(op)){
  check(k==='budget','Módulo incorrecto');permit(k,'manageAdvanced');permit('journal','read');permit('books','read');
  if(op==='center20'){const code=txt(a.Codigo,2,20).toUpperCase();check(/^[A-Z0-9_-]+$/.test(code),'Código inválido');const r=put(s,'INSERT INTO center20(code,name,actor) VALUES(?,?,?)',code,txt(a.Nombre),u.Usuario);return done(r.lastInsertRowid);}
  if(op==='disableCenter20'){check(get(s,'SELECT 1 FROM center20 WHERE id=? AND active=1',Number(id)),'Centro activo requerido');put(s,'UPDATE center20 SET active=0 WHERE id=?',Number(id));return done(id);}
  const center=get(s,'SELECT * FROM center20 WHERE id=? AND active=1',Number(a.Centro));check(center,'Centro activo requerido');
  if(op==='budget20'){const r=put(s,'INSERT INTO center_budget20(center,period,amount,reason,actor) VALUES(?,?,?,?,?)',center.id,month(a.Periodo),money(a.Importe,true),txt(a.Motivo),u.Usuario);return done(r.lastInsertRowid);}
  const parent=get(s,'SELECT * FROM books4 WHERE id=?',a.Asiento),rows=parent?bookRows(s,d,parent.id):[];check(parent&&!parent.reverse_of&&parent.kind!=='Cierre ejercicio20'&&rows.some(r=>nominal(r.Debe)||nominal(r.Haber)),'Asiento operativo con resultado requerido');
  check(!get(s,'SELECT 1 FROM center_split34 WHERE book=?',parent.id),'Asiento distribuido: usa una revisión de distribución');
  const r=put(s,'INSERT INTO center_book20(book,center,reason,actor) VALUES(?,?,?,?)',parent.id,center.id,txt(a.Motivo),u.Usuario);return done(r.lastInsertRowid);
 }
 if(['closeYear20','openYear20'].includes(op)){
  check(k==='period','Módulo incorrecto');permit(k,'manageAdvanced');journal();check(u.Rol==='Administrador','Solo administración puede cerrar o abrir ejercicio');
  const year=String(a.Ejercicio),date=validDay(year+'-12-31');check(/^\d{4}$/.test(year),'Ejercicio inválido');
  if(op==='openYear20'){
   check(!get(s,'SELECT 1 FROM year_open20 WHERE year=?',year),'Apertura ya registrada');const prev=String(Number(year)-1),closed=get(s,'SELECT * FROM year_close20 WHERE year=?',prev);check(closed&&year<=today().slice(0,4),'Ejercicio anterior cerrado requerido');
   const snapshot=JSON.stringify([...balanceAt(d.journal,prev+'-12-31')].filter(([,v])=>v).sort(([a],[b])=>a.localeCompare(b)));
   put(s,'INSERT INTO year_open20(year,prior,snapshot,digest,actor) VALUES(?,?,?,?,?)',year,prev,snapshot,hash(snapshot),u.Usuario);return done(year);
  }
  check(date<today()&&!get(s,'SELECT 1 FROM year_close20 WHERE year=?',year)&&!openFx(s),'Ejercicio terminado, no cerrado y sin revaluación activa requerido');
  check(!d.period.some(p=>p.Periodo>=year+'-12'&&p.Estado==='Cerrado'),'Reabre cierres mensuales de diciembre o posteriores antes de cerrar formalmente');
  closeGuard34(s,d,year,u.Usuario);
  if(control35(s).required)check(closeDiagnostics35(s,d,year).ok,'Conciliaciones de activos y provisiones no conformes');
  const previous=balanceAt(d.journal,String(Number(year)-1)+'-12-31');
  check([...previous].every(([c,v])=>!nominal(c)||!v),'Existen saldos nominales anteriores: regulariza el ejercicio previo');
  const balances=balanceAt(d.journal,date),nom=[...balances].filter(([c,v])=>nominal(c)&&v);
  const result=-nom.reduce((n,[,v])=>n+v,0),target=result>=0?'5911':'5921',operation=ref('CIE');
  const snapshot=JSON.stringify([...balances].filter(([,v])=>v).sort(([a],[b])=>a.localeCompare(b)));
  if(nom.length)book(k,op,operation,nom.map(([c,v])=>leg(v>0?target:c,v>0?c:target,Math.abs(v),date,operation)),'Cierre ejercicio20');
  // Lock through December using the existing period guard. An opening does not duplicate carry-forward entries.
  const p=d.period.find(p=>p.Periodo===year+'-12');
  if(p)post({k:'period',op:'toggle',id:p.id,data:{Motivo:'Cierre formal de ejercicio '+year}});
  else post({k:'period',data:{Periodo:year+'-12',Responsable:u.Usuario}});
  put(s,'INSERT INTO year_close20(year,day,operation,result,snapshot,digest,actor) VALUES(?,?,?,?,?,?,?)',year,date,operation,result,snapshot,hash(snapshot),u.Usuario);
  return year;
 }
 if(['revalue20','reverseFx20'].includes(op)){
  check(k==='rates','Módulo incorrecto');permit(k,'manageAdvanced');journal();
  const active=openFx(s),date=op==='reverseFx20'?today():(a.Fecha||today());
  check(isDay(date)&&date<=today(),'Fecha de corte inválida');
  if(op==='reverseFx20'){
   check(active&&active.id===id,'Revaluación activa requerida');const detail=JSON.parse(active.detail),operation=ref('REVFX');
   book(k,op,operation,detail.map(x=>leg(x.credit,x.debit,Math.abs(x.difference),date,operation)),'Reversión revaluación20');put(s,'UPDATE fx_batch20 SET reversal=?,reversed_day=? WHERE id=?',operation,date,id);return operation;
  }
  check(!active,'Revierte la revaluación previa');const rate=get(s,'SELECT * FROM rates4 WHERE id=? AND day=?',Number(a.Tasa),date);check(rate,'Tipo de cambio de la fecha de corte requerido');
  if(date<today()){
   const usdBooks=new Set(all(s,"SELECT id FROM books4 WHERE rate IS NOT NULL").map(b=>b.id));
   const usdJids=new Set(all(s,"SELECT jid,book FROM parts4").filter(p=>usdBooks.has(p.book)).map(p=>p.jid));
   check(!d.journal.some(j=>j.Fecha>date&&(j.Debe==='10412'||j.Haber==='10412'||usdJids.has(j.id))),"Hay movimientos USD posteriores al corte; no se puede dejar una revaluación histórica activa");
  }
  const detail=[];
  if(a.IncluirBanco==="Individual"){
   const banks=bankAccountsAt24(s,d,date);
   check(!banks.unresolved.length,"Existen movimientos USD no asignados a una cuenta individual");
   for(const bank of banks.accounts){
    check(bank.amount>=0,"Saldo bancario USD negativo requiere revisión");
    const projected=soles(bank.amount,rate.rate),diff=projected-bank.book;
    if(diff)detail.push({document:bank.name+" · USD",account:bank.id,kind:"bank",original:bank.amount,carrying:bank.book,projected,difference:diff,debit:diff>0?"10412":"676",credit:diff>0?"776":"10412"});
   }
  }
  if(a.IncluirBanco==="Sí"){
   const bank=bankFxBalance(s,d,date);
   check(!bank.unclassified,"10412 tiene movimientos sin detalle USD; no se puede revaluar el banco");
   check(bank.amount>=0,"Saldo USD negativo requiere revisión");
   const projected=soles(bank.amount,rate.rate),diff=projected-bank.book;
   if(diff)detail.push({document:"10412 · saldo agregado USD",kind:"bank",original:bank.amount,carrying:bank.book,projected,difference:diff,debit:diff>0?"10412":"676",credit:diff>0?"776":"10412"});
  }
  const historical=date===today()?null:reconstructFx(s,d,date);
  if(historical)check(historical.rows.every(x=>!x.alert&&x.usd!==null),"Auxiliar histórico requiere revisión antes de contabilizar");
  const candidates=historical?historical.rows.filter(x=>x.usd>0).map(x=>({operation:x.id,pending:x.usd,kind:x.kind,carrying:x.pen})):all(s,'SELECT * FROM foreign4 WHERE pending>0').map(f=>{const kind=['sale','purchase','expense'].find(k=>d[k].some(x=>x.id===f.operation));return {...f,kind,carrying:d[kind]?.find(x=>x.id===f.operation)?.Saldo};});
  for(const f of candidates){
   const kind=f.kind;check(kind&&Number.isSafeInteger(f.carrying),'Documento USD no disponible');
   const projected=soles(f.pending,rate.rate),diff=projected-f.carrying;if(!diff)continue;
   const receivable=kind==='sale',account=receivable?'1219':kind==='purchase'?'4219':'4699',gain=receivable?diff>0:diff<0;
   const debit=gain?account:'676',credit=gain?'776':account;
   detail.push({document:f.operation,kind,original:f.pending,carrying:f.carrying,projected,difference:diff,debit,credit});
  }
  check(detail.length,'No hay diferencias cambiarias pendientes');
  const operation=ref('FX');book(k,op,operation,detail.map(x=>leg(x.debit,x.credit,Math.abs(x.difference),date,operation)),'Revaluación20');
  put(s,'INSERT INTO fx_batch20(id,day,rate,detail,actor) VALUES(?,?,?,?,?)',operation,date,rate.id,JSON.stringify(detail),u.Usuario);return operation;
 }
 check(false,'Operación desconocida');
}
export function advancedView(s,d,rights){
 if(!rights.journal.includes('read'))return;
 advancedView34(s,d,rights);
 advancedView35(s,d,rights);
 d.Mapeos20=currentMaps(s);
 d.CierresIds20=closingIds(s);
 d.FxRefs34=all(s,"SELECT id,reversal FROM fx_batch20").flatMap(r=>[r.id,r.reversal].filter(Boolean));
 if(rights.asset.includes('read'))d.PlanesActivo20=all(s,'SELECT * FROM asset_plan20');
 if(rights.journal.includes('manageAdvanced')){d.Provisiones20=all(s,'SELECT * FROM provision20');d.EventosProvision20=all(s,'SELECT * FROM provision_event20');}
 if(rights.budget.includes('read')&&rights.books.includes('read')){
  d.Centros20=all(s,'SELECT * FROM center20');d.Asignaciones20=all(s,'SELECT * FROM center_book20 ORDER BY id DESC');
  d.Presupuestos20=all(s,'SELECT * FROM center_budget20 ORDER BY id DESC');
 }
 if(rights.period.includes('read')){d.Cierres20=all(s,'SELECT * FROM year_close20').map(x=>({...x,snapshot:JSON.parse(x.snapshot)}));d.Aperturas20=all(s,'SELECT * FROM year_open20').map(x=>({...x,snapshot:JSON.parse(x.snapshot)}));}
 if(rights.rates.includes('read'))d.Revaluaciones20=all(s,'SELECT * FROM fx_batch20').map(x=>({...x,detail:JSON.parse(x.detail)}));
 d.PagosProvision20=all(s,"SELECT day Fecha,amount FROM provision_event20 WHERE kind='Pago'");
 // Only source-backed asset acquisition legs, never arbitrary manual bank movements.
 d.PagosActivos20=all(s,"SELECT id FROM books4 WHERE kind='Activo'").flatMap(b=>bookRows(s,d,b.id)).filter(j=>j.Haber==="104").map(j=>({Fecha:j.Fecha,amount:j.Total}));
}
export function consolidate20(sql,scope,load,places,selected){
 // All authorized branches of the current company only; no clinical or party data.
 return places.filter(p=>p.company===selected.company).map(p=>{
  const s=scope(sql,p.id),d=load(s),report=statements20(d.journal,d.chart,currentMaps(s),closingIds(s),'',today());
  const bridge=balanceAt(d.journal,today()).get('16914')||0;
  const from=today().slice(0,4)+'-01-01',fx=all(s,'SELECT id,reversal FROM fx_batch20').flatMap(r=>[r.id,r.reversal].filter(Boolean)),period=statements20(d.journal,d.chart,currentMaps(s),closingIds(s),from,today(),fx),previous=compare34(d.journal,d.chart,currentMaps(s),closingIds(s),from,today(),fx);
  return {site:p.id,name:p.Sede,period34:{from,to:today(),result:period.resultTotal,prior:previous?.result},assets:report.assetTotal,liabilities:report.liabilityTotal,equity:report.endEquity,result:report.resultTotal,bridge,difference:report.difference};
 });
}
export function verifyAdvanced(s,d,current34=true){
 for(const p of all(s,'SELECT * FROM asset_plan20')){
  const r=d.asset.find(x=>x.id===p.asset),months=Object.keys(r).filter(k=>/^\d{4}-\d{2}$/.test(k)).sort();
  check(months.length<=r.Meses&&r.Depreciación<=r.Costo-p.residual&&months.every((m,i)=>m===addMonth(p.start,i)&&r[m]===proportion(r.Costo-p.residual,i+1,r.Meses)-proportion(r.Costo-p.residual,i,r.Meses)),'Plan de depreciación inconsistente');
  for(const m of months)check(d.journal.some(j=>j.Concepto==='Depreciación '+p.asset+' '+m&&j.Debe===p.expense&&j.Haber===p.accumulated&&j.Total===r[m]),'Depreciación sin asiento');
 }
 for(const p of all(s,'SELECT * FROM provision20')){
  const m=current34?get(s,'SELECT * FROM provision_meta34 WHERE provision=?',p.id):null,expense=m?.expense||'686',liability=m?.liability||'481';
  const entries=all(s,'SELECT * FROM provision_event20 WHERE provision=?',p.id);check(p.remaining===p.amount-entries.reduce((n,x)=>n+x.amount,0)&&d.journal.some(j=>j.Concepto===p.id&&j.Debe===expense&&j.Haber===liability&&j.Total===p.amount),'Provisión inconsistente');
  for(const e of entries)check(d.journal.some(j=>j.Concepto===e.id&&j.Debe===liability&&j.Haber===(e.kind==='Pago'?'104':expense)&&j.Total===e.amount),'Evento provisión sin asiento');
 }
 for(const x of all(s,'SELECT * FROM year_close20'))check(hash(x.snapshot)===x.digest&&d.period.some(p=>p.Periodo===x.year+'-12'&&p.Estado==='Cerrado')&&[...balanceAt(d.journal,x.day)].every(([c,v])=>!nominal(c)||!v),'Cierre anual inconsistente');
 for(const x of all(s,'SELECT * FROM year_open20'))check(hash(x.snapshot)===x.digest,'Apertura anual inconsistente');
 for(const f of all(s,'SELECT * FROM fx_batch20'))for(const x of JSON.parse(f.detail)){
  check(d.journal.some(j=>j.Concepto===f.id&&j.Debe===x.debit&&j.Haber===x.credit&&j.Total===Math.abs(x.difference)),'Revaluación sin asiento');
  if(f.reversal)check(d.journal.some(j=>j.Concepto===f.reversal&&j.Debe===x.credit&&j.Haber===x.debit&&j.Total===Math.abs(x.difference)),'Reversión de revaluación sin asiento');
 }
 check(all(s,'SELECT * FROM fx_batch20 WHERE reversal IS NULL').length<=1,'Revaluación duplicada');
 // Legacy mixed-class entries remain visible, but new manual books are checked on creation.
 for(const x of all(s,'SELECT * FROM account_map20'))check(allowedGroups(x.code).includes(x.group),'Clasificación inconsistente');
}
