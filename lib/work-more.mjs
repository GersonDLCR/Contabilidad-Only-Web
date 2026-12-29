import {pickupOps48,pickupAction48,pickupView48,verifyPickup48} from "./pickup48.mjs";
import {workPolicy33,costWork33,budgetCheck33,workAlerts33} from './work33.mjs';
import {bankOpen30} from './treasury30.mjs';
import {bankPolicy31} from './treasury31.mjs';
// F2-13: controlled laboratory and warranty workflows, isolated by site.
import {check} from './core.mjs';
import {today} from './catalog.mjs';
import {decimal} from './money.mjs';
import {randomUUID} from 'node:crypto';
const all=(s,q,...a)=>s.prepare(q).all(...a), get=(s,q,...a)=>s.prepare(q).get(...a), put=(s,q,...a)=>s.prepare(q).run(...a);
const ddl=[
 'CREATE TABLE directory18(id INTEGER PRIMARY KEY,name TEXT NOT NULL UNIQUE,type TEXT NOT NULL CHECK(type IN (\'Interno\',\'Externo\')),vendor TEXT REFERENCES vendor(id),contact TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),actor TEXT NOT NULL) STRICT',
 'CREATE TABLE job18(id TEXT PRIMARY KEY REFERENCES lab(id),work_order TEXT NOT NULL REFERENCES "order"(id),line INTEGER NOT NULL,product TEXT NOT NULL REFERENCES prod(id),quantity INTEGER NOT NULL CHECK(quantity>0),directory INTEGER NOT NULL REFERENCES directory18(id),spec TEXT NOT NULL,owner TEXT NOT NULL,due TEXT NOT NULL,round INTEGER NOT NULL DEFAULT 1 CHECK(round>0),UNIQUE(work_order,line)) STRICT',
 'CREATE TABLE policy18(id INTEGER PRIMARY KEY,product TEXT NOT NULL REFERENCES prod(id),days INTEGER NOT NULL CHECK(days BETWEEN 0 AND 730),conditions TEXT NOT NULL,actor TEXT NOT NULL,day TEXT NOT NULL) STRICT',
 'CREATE TABLE coverage18(sale TEXT NOT NULL REFERENCES sale(id),line INTEGER NOT NULL,product TEXT NOT NULL REFERENCES prod(id),patient TEXT NOT NULL REFERENCES pac(id),quantity INTEGER NOT NULL CHECK(quantity>0),days INTEGER NOT NULL,conditions TEXT NOT NULL,start TEXT,finish TEXT,PRIMARY KEY(sale,line)) STRICT',
 'CREATE TABLE claim18(id TEXT PRIMARY KEY REFERENCES warranty(id),sale TEXT NOT NULL REFERENCES sale(id),line INTEGER NOT NULL,quantity INTEGER NOT NULL CHECK(quantity>0),decision TEXT NOT NULL DEFAULT \'Pendiente\',reason TEXT NOT NULL DEFAULT \'\',round INTEGER NOT NULL DEFAULT 0 CHECK(round>=0)) STRICT',
 'CREATE TABLE quality18(kind TEXT NOT NULL,ref TEXT NOT NULL,round INTEGER NOT NULL,checks TEXT NOT NULL,passed INTEGER NOT NULL CHECK(passed IN (0,1)),evidence TEXT NOT NULL,actor TEXT NOT NULL,day TEXT NOT NULL,PRIMARY KEY(kind,ref,round)) STRICT',
 'CREATE TABLE event18(id INTEGER PRIMARY KEY,kind TEXT NOT NULL,ref TEXT NOT NULL,previous TEXT NOT NULL,next TEXT NOT NULL,reason TEXT NOT NULL,actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT',
 'CREATE TABLE material18(id TEXT PRIMARY KEY,kind TEXT NOT NULL,ref TEXT NOT NULL,round INTEGER NOT NULL,product TEXT NOT NULL REFERENCES prod(id),warehouse TEXT NOT NULL REFERENCES warehouse(id),quantity INTEGER NOT NULL CHECK(quantity>0),cost INTEGER NOT NULL CHECK(cost>=0),reason TEXT NOT NULL,actor TEXT NOT NULL,day TEXT NOT NULL) STRICT',
 'CREATE TABLE bill18(id TEXT PRIMARY KEY,kind TEXT NOT NULL,ref TEXT NOT NULL,round INTEGER NOT NULL,vendor TEXT NOT NULL REFERENCES vendor(id),document TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>0),remaining INTEGER NOT NULL CHECK(remaining BETWEEN 0 AND amount),due TEXT NOT NULL,actor TEXT NOT NULL,day TEXT NOT NULL,UNIQUE(vendor,document)) STRICT',
 'CREATE TABLE bill_pay18(id TEXT PRIMARY KEY,bill TEXT NOT NULL REFERENCES bill18(id),amount INTEGER NOT NULL CHECK(amount>0),reference TEXT NOT NULL UNIQUE,actor TEXT NOT NULL,day TEXT NOT NULL) STRICT',
];
export function installWork(sql,q){for(const s of ddl)sql.exec(q(s));}
const meta=(s,k,id)=>get(s,k==='lab'?'SELECT * FROM job18 WHERE id=?':'SELECT * FROM claim18 WHERE id=?',id);
const txt=(x,n=3,max=500)=>{const v=String(x??'').trim();check(v.length>=n&&v.length<=max,'Completa el texto solicitado');return v;};
const day=x=>{check(typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x,'Fecha inválida');return x;};
const plus=(x,n)=>new Date(Date.parse(x)+n*86400000).toISOString().slice(0,10);
const int=(x,min,max)=>{const n=Number(x);check(Number.isInteger(n)&&n>=min&&n<=max,'Cantidad fuera de rango');return n;};
const money=x=>{const n=decimal(x);check(n>0&&n<=100000000,'Importe inválido');return n;};
const bump=(s,d)=>put(s,'UPDATE control SET version=? WHERE id=1',++d.version);
const event=(s,k,id,from,to,reason,u)=>put(s,'INSERT INTO event18(kind,ref,previous,next,reason,actor) VALUES(?,?,?,?,?,?)',k,id,from,to,reason,u.Usuario);
export function workHistory(s,d,before,cmd,u){
 for(const k of ['order','lab','warranty'])for(const r of d[k]){
  const old=before[k].find(x=>x.id===r.id);
  if(!old||old.Estado!==r.Estado)event(s,k,r.id,old?.Estado||'',r.Estado, String(cmd.data?.MotivoHistorial||'').slice(0,500),u);
  if(k==='order'&&r.Estado==='Entregada'&&old?.Estado!==r.Estado)for(const c of all(s,'SELECT * FROM coverage18 WHERE sale=? AND start IS NULL',r.Venta))put(s,'UPDATE coverage18 SET start=?,finish=? WHERE sale=? AND line=?',today(),plus(today(),c.days),c.sale,c.line);
 }
}
export function recordCoverage(s,d,r,meta){if(!meta)return;for(const [i,l] of r.Detalle.entries()){
 const p=get(s,'SELECT * FROM policy18 WHERE product=? ORDER BY id DESC LIMIT 1',l.product);if(!p||!p.days)continue;
 const start=d.order.some(o=>o.Venta===r.id)?null:r.Fecha;
 put(s,'INSERT INTO coverage18 VALUES(?,?,?,?,?,?,?,?,?)',r.id,i,l.product,r.Paciente,l.q,p.days,p.conditions,start,start?plus(start,p.days):null);
}}
export const workOps=[...pickupOps48,'directory18','disableDirectory18','job18','state18','quality18','rework18','policy18','claim18','decision18','material18','bill18','payBill18','directoryRev33','qualityPolicy33','claimReview33','reassign33','plan33','budget33'];
const activeClaim=(s,d,sale,line)=>all(s,'SELECT * FROM claim18 WHERE sale=?',sale).some(c=>(line==null||c.line===line)&&d.warranty.find(w=>w.id===c.id)?.Estado!=='Resuelta');
export function workGuard(s,d,cmd){
 const {k,id,op='save'}=cmd;
 if(['lab','warranty'].includes(k)&&id&&meta(s,k,id))check(false,'Usa el flujo controlado de laboratorio o garantía');
 if(k==='sale'&&['refund','return17','returnAll17'].includes(op))check(!activeClaim(s,d,id),'Resuelve primero la garantía activa de esta venta');
}
export function workAction(s,d,cmd,u,rights,post){
 const {k,id,op,data:a={}}=cmd, permit=(m,p)=>check(rights[m].includes(p),'Sin permiso para esta gestión');
 if(pickupOps48.includes(op))return pickupAction48(s,d,cmd,u,rights,post);
 const managed=['lab','warranty'].includes(k), own=()=>{check(managed,'Módulo inválido');permit(k,'state');const r=d[k].find(x=>x.id===id),m=meta(s,k,id);check(r&&m,'Trabajo gestionado inexistente');if(k==='warranty'&&!rights.pac.includes('read'))check(rights.lab.includes('productionSpec')&&['state18','rework18'].includes(op),'Sin permiso para expediente de garantía');if(k==='lab'){permit('order','read');}if(k==='lab')check(!['Cancelada','Entregada'].includes(d.order.find(o=>o.id===r.Orden)?.Estado),'Orden cerrada');return [r,m];};
 const state=(to,why='')=>post({k,id,op:'state',data:{Estado:to,MotivoHistorial:why}});
 if(op==='qualityPolicy33'){
  check(managed,'Módulo inválido');permit(k,'manageWork');check(['Sí','No'].includes(a.Independiente),'Política inválida');
  const tolerance=decimal(a.Tolerancia||0);check(tolerance<=10000,'Tolerancia fuera de rango');
  const r=put(s,'INSERT INTO quality_policy33(kind,independent,tolerance,actor,reason) VALUES(?,?,?,?,?)',k,+(a.Independiente==='Sí'),tolerance,u.Usuario,txt(a.Motivo,10));bump(s,d);return String(r.lastInsertRowid);
 }
 if(op==='directoryRev33'){
  check(k==='lab','Módulo inválido');permit(k,'manageWork');const dir=get(s,'SELECT * FROM directory18 WHERE id=? AND active=1',Number(id));check(dir,'Laboratorio no disponible');
  const rate=decimal(a.Tarifa||0);check(rate<=100000000,'Tarifa inválida');const contact=txt(a.Contacto,0),reason=txt(a.Motivo,10);
  const rev=put(s,'INSERT INTO directory_revision33(directory,specialties,rate,sla,contact,actor,reason) VALUES(?,?,?,?,?,?,?)',dir.id,txt(a.Especialidades,0),rate,int(a.SLA,0,365),contact,u.Usuario,reason);
  put(s,'UPDATE directory18 SET contact=? WHERE id=?',contact,dir.id);bump(s,d);return String(rev.lastInsertRowid);
 }
 if(['directory18','disableDirectory18'].includes(op)){
  check(k==='lab','Módulo inválido');permit(k,'manageWork');
  if(op==='disableDirectory18'){check(get(s,'SELECT * FROM directory18 WHERE id=? AND active=1',Number(id)),'Laboratorio inexistente o inactivo');put(s,'UPDATE directory18 SET active=0 WHERE id=?',Number(id));bump(s,d);return id;}
  const type=a.Tipo;check(['Interno','Externo'].includes(type),'Tipo inválido');if(type==='Externo'){permit('vendor','read');check(d.vendor.some(v=>v.id===a.Proveedor),'Proveedor requerido');}
  const r=put(s,'INSERT INTO directory18(name,type,vendor,contact,actor) VALUES(?,?,?,?,?)',txt(a.Nombre).toLocaleLowerCase('es'),type,type==='Externo'?a.Proveedor:null,txt(a.Contacto,0),u.Usuario);bump(s,d);return String(r.lastInsertRowid);
 }
 if(op==='job18'){
  check(k==='lab','Módulo inválido');permit(k,'create');permit('order','read');
  const o=d.order.find(x=>x.id===a.Orden),dir=get(s,'SELECT * FROM directory18 WHERE id=? AND active=1',Number(a.Laboratorio));check(o&&!['Lista','Entregada','Cancelada'].includes(o.Estado)&&dir,'Orden abierta y laboratorio activo requeridos');
  const sale=d.sale.find(x=>x.id===o.Venta);check(sale&&sale.Estado!=='Devuelta','Venta vigente requerida');const line=int(a.Linea,0,sale.Detalle.length-1),l=sale.Detalle[line],spec=txt(a.Especificaciones),owner=txt(a.Responsable),due=day(a.Entrega);check(due>=today(),'Entrega no puede ser anterior a hoy');
  check(!get(s,'SELECT 1 FROM job18 WHERE work_order=? AND line=?',o.id,line),'Ya existe trabajo para esta línea');
  const estimate=decimal(a.Estimado||0);check(estimate>0&&estimate<=100000000,'Costo estimado debe ser positivo');
  const r=post({k,data:{Orden:o.id,Laboratorio:dir.name,Fecha:today(),Costo:(estimate/100).toFixed(2),Tratamiento:spec,Notas:owner}});
  put(s,'INSERT INTO job18(id,work_order,line,product,quantity,directory,spec,owner,due) VALUES(?,?,?,?,?,?,?,?,?)',r.id,o.id,line,l.product,l.q,dir.id,spec,owner,due);
  let rx=null;if(a.VincularReceta==='Sí'){permit('rx','read');check(o.Receta&&d.rx.some(x=>x.id===o.Receta&&x.Paciente===o.Paciente),'Receta de orden no disponible');rx=o.Receta;}
  put(s,'INSERT INTO job_spec33 VALUES(?,?,?,?,?,?)',r.id,rx,txt(a.OD,0,300),txt(a.OI,0,300),txt(a.Tratamientos,0,300),u.Usuario);return r.id;
 }
 if(op==='policy18'){
  check(k==='warranty','Módulo inválido');permit(k,'manageWork');permit('prod','read');check(d.prod.some(x=>x.id===a.Producto),'Producto inválido');
  const r=put(s,'INSERT INTO policy18(product,days,conditions,actor,day) VALUES(?,?,?,?,?)',a.Producto,int(a.Dias,0,730),txt(a.Condiciones),u.Usuario,today());bump(s,d);return String(r.lastInsertRowid);
 }
 if(op==='claimReview33'){
  check(k==='warranty','Módulo inválido');permit(k,'create');permit('pac','read');permit('sale','read');
  const sale=d.sale.find(x=>x.id===a.Venta),line=int(a.Linea,0,10000),l=sale?.Detalle[line];check(sale&&l&&sale.Estado!=='Devuelta'&&!d.order.some(o=>o.Venta===sale.id&&!['Entregada','Cancelada'].includes(o.Estado)),'Venta entregada y línea válidas requeridas');
  check(!get(s,'SELECT 1 FROM coverage18 WHERE sale=? AND line=?',sale.id,line),'Usa el circuito de cobertura existente');
  const returned=get(s,'SELECT COALESCE(SUM(quantity),0) n FROM sale_note17 WHERE sale=? AND line=?',sale.id,line).n,q=int(a.Cantidad,1,l.q-returned);check(!activeClaim(s,d,sale.id,line),'Ya hay garantía activa');
  const r=post({k,data:{Paciente:sale.Paciente,Venta:sale.id,Fecha:today(),Motivo:txt(a.Motivo),Responsable:txt(a.Responsable),Cobertura:'Sin política documentada: revisión de reclamo',Solución:'',Costo:0}});
  put(s,'INSERT INTO claim18(id,sale,line,quantity) VALUES(?,?,?,?)',r.id,sale.id,line,q);put(s,'INSERT INTO claim_context33 VALUES(?,?,?,?)',r.id,txt(a.Categoria||'Otros'),1,u.Usuario);return r.id;
 }
 if(op==='claim18'){
  check(k==='warranty','Módulo inválido');permit(k,'create');permit('pac','read');
  const c=get(s,'SELECT * FROM coverage18 WHERE sale=? AND line=?',a.Venta,int(a.Linea,0,10000)),sale=d.sale.find(x=>x.id===a.Venta);check(c&&c.start&&sale&&sale.Estado!=='Devuelta','Venta con cobertura iniciada requerida');
  const returned=get(s,'SELECT COALESCE(SUM(quantity),0) n FROM sale_note17 WHERE sale=? AND line=?',c.sale,c.line).n;const q=int(a.Cantidad,1,c.quantity-returned);check(!activeClaim(s,d,c.sale,c.line),'Ya hay una garantía activa para esta línea');
  const r=post({k,data:{Paciente:c.patient,Venta:c.sale,Fecha:today(),Motivo:txt(a.Motivo),Responsable:txt(a.Responsable),Cobertura:c.conditions,Solución:'',Costo:0}});
  put(s,'INSERT INTO claim18(id,sale,line,quantity) VALUES(?,?,?,?)',r.id,c.sale,c.line,q);put(s,'INSERT INTO claim_context33 VALUES(?,?,?,?)',r.id,txt(a.Categoria||'Otros'),0,u.Usuario);return r.id;
 }
 if(op==='payBill18'){
  check(k==='treasury','Módulo inválido');permit(k,'operateTreasury');check(rights.journal.includes('create')||(u.Rol==='Tesorero'&&rights.journal.includes('read')),'Sin permiso de contabilización');
  const bill=get(s,'SELECT * FROM bill18 WHERE id=?',id),amount=money(a.Importe),reference=txt(a.Referencia).toUpperCase();check(bill&&amount<=bill.remaining,'Importe supera saldo');
  const bank=a.CuentaBancoPEN?get(s,"SELECT * FROM bank_account16 WHERE id=? AND currency='PEN'",Number(a.CuentaBancoPEN)):null;
  check(!a.CuentaBancoPEN||bank,'Cuenta PEN inválida');check(!bankPolicy31(s).required||bank,'Política exige cuenta PEN individual');
  if(bank){check(get(s,'SELECT COALESCE(SUM(amount),0) n FROM bank_link16 WHERE account=?',bank.id).n>=amount,'Saldo bancario asignado insuficiente');bankOpen30(s,bank.id,today());}
  const ref='LP-'+randomUUID();post({k,op,data:{}},{workPayment:{ref,amount}});if(bank){const j=d.journal.find(j=>j.Concepto===ref&&j.Debe==='421'&&j.Haber==='104');check(j,'Asiento de pago inexistente');put(s,'INSERT INTO bank_link16 VALUES(?,?,?,?,?)',j.id,bank.id,-amount,-amount,u.Usuario);}put(s,'INSERT INTO bill_pay18 VALUES(?,?,?,?,?,?)',ref,id,amount,reference,u.Usuario,today());put(s,'UPDATE bill18 SET remaining=remaining-? WHERE id=?',amount,id);return ref;
 }
 const [r,m]=own();const why=()=>txt(a.Motivo);
 if(op==='reassign33'){
  permit(k,'manageWork');check(k==='lab'&&r.Estado!=='Recibido','Trabajo abierto requerido');
  const owner=txt(a.Responsable),due=day(a.Entrega);check(due>=today(),'Fecha prometida anterior a hoy');const reason=txt(a.Motivo,10);
  event(s,k,id,r.Estado,r.Estado,'Reasignación: '+m.owner+' / '+m.due+' → '+owner+' / '+due+' · '+reason,u);
  put(s,'UPDATE job18 SET owner=?,due=? WHERE id=?',owner,due,id);bump(s,d);return id;
 }
 if(op==='budget33'){
  permit(k,'manageWork');permit(k,'costWork');check(k==='lab'&&r.Estado!=='Recibido','Trabajo abierto requerido');
  const n=decimal(a.Limite||0);check(n<=100000000&&n>=costWork33(s,k,id),'Presupuesto menor que costo incurrido');
  const rev=put(s,'INSERT INTO work_budget33(job,limit_amount,actor,reason) VALUES(?,?,?,?)',id,n,u.Usuario,txt(a.Motivo,10));bump(s,d);return String(rev.lastInsertRowid);
 }
 if(op==='plan33'){
  permit(k,'costWork');permit('stock','read');check(k==='lab'&&['Enviado','En fabricación','Observado'].includes(r.Estado)||k==='warranty'&&['En revisión','Reproceso'].includes(r.Estado),'Trabajo abierto requerido');
  const p=d.prod.find(x=>x.id===a.Producto),w=d.warehouse.find(x=>x.id===a.Almacen);check(p&&w&&p.Categoría!=='Servicio','Material físico y almacén requeridos');
  const quantity=int(a.Cantidad,1,10000),reason=why();
  const rev=put(s,'INSERT INTO work_plan33(kind,ref,round,product,warehouse,quantity,actor,reason) VALUES(?,?,?,?,?,?,?,?)',k,id,m.round,p.id,w.id,quantity,u.Usuario,reason);bump(s,d);return String(rev.lastInsertRowid);
 }
 if(op==='state18'){
  const to=a.Estado;
  if(k==='lab'){check(r.Estado==='Enviado'&&to==='En fabricación'||r.Estado==='En fabricación'&&to==='Observado','Usa el control de calidad o reproceso');}
  else {check(r.Estado==='Recibida'&&to==='En revisión'||r.Estado==='Reproceso'&&to==='En revisión'||to==='Resuelta'&&['En revisión','Reproceso'].includes(r.Estado)&&m.decision!=='Pendiente'&&(!m.round||get(s,'SELECT passed FROM quality18 WHERE kind=? AND ref=? AND round=?',k,id,m.round)?.passed===1),'Decisión o control de calidad pendiente');}
  state(to,why());return id;
 }
 if(op==='decision18'){
  check(k==='warranty'&&r.Estado==='En revisión'&&m.decision==='Pendiente','Decisión no disponible');permit(k,'qualityWork');
  const c=get(s,'SELECT * FROM coverage18 WHERE sale=? AND line=?',m.sale,m.line);check(['Cubierta','No cubierta'].includes(a.Decision),'Decisión inválida');if(a.Decision==='Cubierta'&&(!c?.finish||r.Fecha>c.finish)){check(a.Excepcion==='Sí'&&u.Rol==='Administrador','Fuera de plazo o sin política: requiere excepción comercial de administración');txt(a.Motivo,10);}
  const reason=why();put(s,'UPDATE claim18 SET decision=?,reason=? WHERE id=?',a.Decision,reason,id);event(s,k,id,r.Estado,r.Estado,a.Decision+': '+reason,u);bump(s,d);return id;
 }
 if(op==='rework18'){
  check(k==='lab'?r.Estado==='Observado':r.Estado==='En revisión'&&m.decision==='Cubierta','Reproceso no disponible');const reason=why();
  put(s,k==='lab'?'UPDATE job18 SET round=round+1 WHERE id=?':'UPDATE claim18 SET round=round+1 WHERE id=?',id);state(k==='lab'?'En fabricación':'Reproceso',reason);return id;
 }
 const inProcess=k==='lab'?r.Estado==='En fabricación':r.Estado==='Reproceso'&&m.decision==='Cubierta';
 if(op==='quality18'){
  permit(k,'qualityWork');check(inProcess,'Trabajo fuera de proceso');
  const keys=['Especificación','Medidas','Acabado','Limpieza'];check(keys.every(x=>typeof a.Checks?.[x]==='boolean'),'Lista de control incompleta');
  const policy=workPolicy33(s,k);
  if(policy.independent){const last=get(s,'SELECT actor FROM event18 WHERE kind=? AND ref=? AND next=? ORDER BY id DESC LIMIT 1',k,id,k==='lab'?'En fabricación':'Reproceso');check(last&&last.actor!==u.Usuario,'Se requiere inspector distinto de quien inició la fabricación o reproceso');}
  let deviation=null;if(policy.tolerance){deviation=decimal(a.Desviacion);check(deviation<=10000,'Medición fuera de rango');}
  const passed=keys.every(x=>a.Checks[x])&&(!policy.tolerance||deviation<=policy.tolerance),evidence=txt(a.Evidencia);put(s,'INSERT INTO quality18 VALUES(?,?,?,?,?,?,?,?)',k,id,m.round,JSON.stringify(Object.fromEntries(keys.map(x=>[x,a.Checks[x]]))),+passed,evidence,u.Usuario,today());put(s,'INSERT INTO quality_measure33(kind,ref,round,policy,deviation,actor) VALUES(?,?,?,?,?,?)',k,id,m.round,policy.id||null,deviation,u.Usuario);
  if(k==='lab')state(passed?'Recibido':'Observado',evidence);else{event(s,k,id,r.Estado,r.Estado,(passed?'Aprobado: ':'Observado: ')+evidence,u);bump(s,d);}return id;
 }
 if(op==='material18'){
  permit(k,'costWork');permit('stock','read');permit('journal','create');check(inProcess,'Trabajo fuera de proceso');
  const p=d.prod.find(x=>x.id===a.Producto),quantity=int(a.Cantidad,1,10000);check(p&&p.Categoría!=='Servicio'&&get(s,'SELECT active FROM catalog7 WHERE product=?',p.id)?.active!==0,'Material físico activo requerido');
  const reason=why(),ref='LM-'+randomUUID(),cost=p.Costo*quantity;budgetCheck33(s,k,id,cost);const materialKind=a.Clase||'Consumo';check(['Consumo','Merma'].includes(materialKind),'Clasificación inválida');post({k,op,data:{}},{workMaterial:{ref,product:p.id,quantity,warehouse:a.Almacen,cost,kind:k}});
  put(s,'INSERT INTO material18 VALUES(?,?,?,?,?,?,?,?,?,?,?)',ref,k,id,m.round,p.id,a.Almacen,quantity,cost,reason,u.Usuario,today());put(s,'INSERT INTO material_class33 VALUES(?,?)',ref,materialKind);return ref;
 }
 if(op==='bill18'){
  permit(k,'costWork');permit('vendor','read');permit('journal','create');check(inProcess||k==='lab'&&r.Estado==='Recibido','Trabajo fuera de proceso');
  const dir=k==='lab'?get(s,'SELECT * FROM directory18 WHERE id=?',m.directory):null;check(d.vendor.some(v=>v.id===a.Proveedor)&&(!dir||dir.type==='Externo'&&dir.vendor===a.Proveedor),'Proveedor del laboratorio requerido');
  const due=day(a.Vence),amount=money(a.Importe),document=txt(a.Documento).toUpperCase(),ref='LF-'+randomUUID();check(due>=today(),'Vencimiento anterior a hoy');budgetCheck33(s,k,id,amount);
  post({k,op,data:{}},{workBill:{ref,amount,kind:k}});put(s,'INSERT INTO bill18 VALUES(?,?,?,?,?,?,?,?,?,?,?)',ref,k,id,m.round,a.Proveedor,document,amount,amount,due,u.Usuario,today());return ref;
 }
 check(false,'Operación desconocida');
}
export function workView(s,d,rights){
 const can=k=>rights[k].includes('read'),cost=can('journal');
 d.Directorio18=can('lab')?all(s,'SELECT * FROM directory18').map(x=>{const rev=get(s,'SELECT * FROM directory_revision33 WHERE directory=? ORDER BY id DESC LIMIT 1',x.id);if(rev&&!cost)delete rev.rate;return {...x,vendor:can('vendor')?x.vendor:null,revision:rev||null};}):[];
 d.DirectorioHistorial33=can('lab')?all(s,'SELECT * FROM directory_revision33 ORDER BY id DESC').map(x=>{if(!cost)delete x.rate;return x;}):[];
 d.Especificaciones33=can('lab')?all(s,'SELECT * FROM job_spec33').map(x=>{if(!can('rx')){delete x.rx;if(!rights.lab.includes('productionSpec')){delete x.od;delete x.oi;}}return x;}):[];
 d.AlertasTrabajo33=can('lab')?workAlerts33(s,d):[];
 d.PoliticasQA33=['lab','warranty'].filter(can).map(k=>({kind:k,...workPolicy33(s,k)}));
 d.Mediciones33=['lab','warranty'].filter(can).flatMap(k=>all(s,'SELECT * FROM quality_measure33 WHERE kind=?',k));
 d.PlanMaterial33=['lab','warranty'].filter(can).flatMap(k=>all(s,'SELECT * FROM work_plan33 WHERE kind=?',k));
 d.ClasificacionMaterial33=cost?all(s,'SELECT * FROM material_class33').filter(x=>can(get(s,'SELECT kind FROM material18 WHERE id=?',x.material)?.kind||'lab')):[];
 d.PresupuestoTrabajo33=can('lab')&&cost?all(s,'SELECT * FROM work_budget33 ORDER BY id DESC'):[];
 d.ContextoReclamo33=can('warranty')&&can('pac')?all(s,'SELECT * FROM claim_context33'):[];
 d.Trabajos18=can('lab')?all(s,'SELECT * FROM job18'):[];
 d.LineasSinCobertura33=can('warranty')&&can('sale')&&can('pac')?d.sale.filter(v=>v.Estado!=='Devuelta'&&!d.order.some(o=>o.Venta===v.id&&!['Entregada','Cancelada'].includes(o.Estado))).flatMap(v=>v.Detalle.map((l,i)=>({sale:v.id,line:i,product:l.product,quantity:l.q})).filter(l=>!get(s,'SELECT 1 FROM coverage18 WHERE sale=? AND line=?',l.sale,l.line))):[];
 d.Garantias18=can('warranty')?(can('pac')?all(s,'SELECT * FROM claim18'):rights.warranty.includes('state')&&rights.lab.includes('productionSpec')?all(s,'SELECT id,quantity,decision,round FROM claim18'):[]):[];
 d.Coberturas18=can('warranty')&&can('pac')?all(s,'SELECT * FROM coverage18'):[];
 d.Politicas18=can('warranty')&&can('prod')?all(s,'SELECT * FROM policy18'):[];
 d.LineasOrden18=can('order')&&can('lab')?d.order.flatMap(o=>{const sale=d.sale.find(x=>x.id===o.Venta);return (sale?.Detalle||[]).map((l,i)=>({order:o.id,line:i,product:l.product,quantity:l.q}));}):[];
 d.Historial18=['order','lab','warranty'].filter(can).flatMap(k=>all(s,'SELECT * FROM event18 WHERE kind=? ORDER BY id DESC',k));
 d.Calidad18=['lab','warranty'].filter(can).flatMap(k=>all(s,'SELECT * FROM quality18 WHERE kind=?',k));
 d.Materiales18=cost?['lab','warranty'].filter(can).flatMap(k=>all(s,'SELECT * FROM material18 WHERE kind=?',k)):[];
 d.FacturasLab18=cost&&(can('treasury')||can('due'))?all(s,'SELECT * FROM bill18').map(({kind,ref,round,...x})=>({...x,...(can(kind)?{kind,ref,round}:{})})):[];
 d.PagosLab18=cost&&can('treasury')?all(s,'SELECT * FROM bill_pay18').map(x=>({...x,Fecha:x.day})):[];
 for(const [k,list] of [['lab',d.Trabajos18],['warranty',d.Garantias18]])for(const r of d[k])if(list.some(x=>x.id===r.id)){r.Gestion18=true;if(!cost)delete r.Costo;}
 if(can('warranty')&&!can('pac'))d.warranty=d.warranty.map(({id,Fecha,Estado,Responsable,Motivo,Gestion18})=>({id,Fecha,Estado,Responsable,Motivo,Gestion18}));
 if(cost)d.CostosTrabajo48=['lab','warranty'].filter(can).flatMap(k=>(k==='lab'?d.Trabajos18:d.Garantias18).map(r=>{
  const mats=all(s,'SELECT * FROM material18 WHERE kind=? AND ref=?',k,r.id);
  const materials=mats.reduce((n,m)=>n+m.cost,0),waste=mats.filter(m=>get(s,'SELECT kind FROM material_class33 WHERE material=?',m.id)?.kind==='Merma').reduce((n,m)=>n+m.cost,0);
  const external=get(s,'SELECT COALESCE(SUM(amount),0) n FROM bill18 WHERE kind=? AND ref=?',k,r.id).n;
  return {kind:k,ref:r.id,materials,waste,external,total:materials+external};
 }));
 pickupView48(s,d,rights);
}
export function verifyWork(s,d){
 verifyPickup48(s,d);
 for(const b of all(s,'SELECT * FROM bill18')){
  check(b.remaining===b.amount-get(s,'SELECT COALESCE(SUM(amount),0) n FROM bill_pay18 WHERE bill=?',b.id).n,'Saldo de laboratorio inconsistente');
  check(d.journal.some(j=>j.Concepto===b.id&&j.Haber==='421'&&j.Total===b.amount),'Factura de laboratorio sin asiento');
 }
 for(const p of all(s,'SELECT * FROM bill_pay18'))check(d.journal.some(j=>j.Concepto===p.id&&j.Debe==='421'&&j.Haber==='104'&&j.Total===p.amount),'Pago laboratorio sin asiento');
 for(const m of all(s,'SELECT * FROM material18'))check(d.move.some(x=>x.Concepto===m.id&&x.Producto===m.product&&x.Cambio===-m.quantity)&&(!m.cost||d.journal.some(j=>j.Concepto===m.id&&j.Haber==='201'&&j.Total===m.cost)),'Consumo sin movimiento o asiento');
 for(const j of all(s,'SELECT * FROM job18'))if(d.lab.find(r=>r.id===j.id)?.Estado==='Recibido')check(get(s,'SELECT passed FROM quality18 WHERE kind=? AND ref=? AND round=?','lab',j.id,j.round)?.passed===1,'Laboratorio recibido sin control aprobado');
}
