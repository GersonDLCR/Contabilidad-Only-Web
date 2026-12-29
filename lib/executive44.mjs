// Executive supervision. All monetary values are PEN cents; no individual clinical,
// payroll or customer information leaves this read model.
import {check} from "./core.mjs";
import {today} from "./catalog.mjs";
import {pnl} from "./reports22.mjs";
import {approvalView24} from "./accounting24.mjs";
import {budgetExecution20} from "./financial-statements.mjs";
export const executiveRoles44=["Administrador","Gerente general","Administrador de sucursal"];
export const objectiveMetrics44=["revenue","gross","expenses"];
const read=(r,k,a="read")=>r[k]?.includes("read")&&r[k].includes(a);
const all=(s,q,...a)=>s.prepare(q).all(...a);
const get=(s,q,...a)=>s.prepare(q).get(...a);
const validMonth=m=>typeof m==="string"&&/^20\d{2}-(0[1-9]|1[0-2])$/.test(m);
const maxTarget=100_000_000_000;
const nextMonth=m=>new Date(Date.UTC(+m.slice(0,4),+m.slice(5,7),1)).toISOString().slice(0,7);
const prevMonth=m=>new Date(Date.UTC(+m.slice(0,4),+m.slice(5,7)-2,1)).toISOString().slice(0,7);
const lastDay=m=>new Date(Date.parse(nextMonth(m)+"-01")-86400000).toISOString().slice(0,10);
const total=(a,k)=>a.reduce((n,r)=>n+r[k],0);
export function installExecutive44(sql){
 sql.exec(`CREATE TABLE IF NOT EXISTS executive_goal44(
 id INTEGER PRIMARY KEY,site INTEGER NOT NULL REFERENCES sites(id),period TEXT NOT NULL,
 metric TEXT NOT NULL CHECK(metric IN ('revenue','gross','expenses')),target INTEGER NOT NULL CHECK(target>0 AND target<=100000000000),
 actor TEXT NOT NULL REFERENCES user(id),reason TEXT NOT NULL CHECK(length(reason) BETWEEN 10 AND 250),created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT;
 CREATE INDEX IF NOT EXISTS executive_goal44_scope ON executive_goal44(site,period,metric,id DESC);
 CREATE TRIGGER IF NOT EXISTS executive_goal44_no_update BEFORE UPDATE ON executive_goal44 BEGIN SELECT RAISE(ABORT,'Historial de metas protegido'); END;
 CREATE TRIGGER IF NOT EXISTS executive_goal44_no_delete BEFORE DELETE ON executive_goal44 BEGIN SELECT RAISE(ABORT,'Historial de metas protegido'); END;`);
}
export function verifyExecutive44(sql){
 for(const x of all(sql,"SELECT period,target FROM executive_goal44"))check(validMonth(x.period)&&Number.isSafeInteger(x.target)&&x.target>0&&x.target<=maxTarget,"Meta gerencial inconsistente");
}
function authorize(user,rights){check(executiveRoles44.includes(user.Rol)&&read(rights,"home")&&read(rights,"report")&&read(rights,"journal"),"Sin permiso para el panel ejecutivo");}
function periodBounds(month,asof){
 check(validMonth(month)&&month<=asof.slice(0,7),"Selecciona un mes válido no futuro");
 const f=month+"-01",t=month===asof.slice(0,7)?asof:lastDay(month),prior=prevMonth(month);
 const priorEnd=month===asof.slice(0,7)?prior+"-"+String(Math.min(+t.slice(-2),+lastDay(prior).slice(-2))).padStart(2,"0"):lastDay(prior);
 return {month,from:f,to:t,previousFrom:prior+"-01",previousTo:priorEnd,asof};
}
function accounting(s,dates){
 const close=new Set(all(s,"SELECT jid FROM parts4 WHERE book IN (SELECT id FROM books4 WHERE kind=?)","Cierre ejercicio20").map(x=>x.jid));
 const entries=all(s,"SELECT id,Fecha,Debe,Haber,Total FROM journal WHERE Fecha>=? AND Fecha<=?",dates.previousFrom,dates.to).filter(x=>!close.has(x.id));
 const vector=rows=>{const [revenue,cost,gross,expenses,,,result]=pnl(rows);return {revenue,cost,gross,expenses,result};};
 return {current:vector(entries.filter(x=>x.Fecha>=dates.from)),previous:vector(entries.filter(x=>x.Fecha<=dates.previousTo))};
}
function revisions(sql,site,month,metric){return all(sql,"SELECT id,target,reason,created FROM executive_goal44 WHERE site=? AND period=? AND metric=? ORDER BY id DESC LIMIT 10",site,month,metric);}
function latestGoal(sql,site,month,metric){
 return get(sql,"SELECT id,target,reason,created FROM executive_goal44 WHERE site=? AND period=? AND metric=? ORDER BY id DESC LIMIT 1",site,month,metric)||null;
}
function goalProgress(goal,actual,metric){
 if(!goal)return {target:null,actual,remaining:null,percent:null,revision:null,reason:null,created:null};
 const limit=metric==="expenses",remaining=limit?goal.target-actual:actual-goal.target;
 return {target:goal.target,actual,remaining,percent:Math.round(actual/goal.target*10000)/100,revision:goal.id,reason:goal.reason,created:goal.created};
}
function budget(s,month,to){
 const parts=new Map(all(s,"SELECT jid,book FROM parts4").map(x=>[x.jid,x.book]));
 const journals=all(s,"SELECT id,Fecha,Debe,Haber,Total FROM journal WHERE Fecha>=? AND Fecha<=?",month+"-01",to).map(j=>({...j,Comprobante:parts.get(j.id)}));
 const close=all(s,"SELECT jid FROM parts4 WHERE book IN (SELECT id FROM books4 WHERE kind=?)","Cierre ejercicio20").map(x=>x.jid);
 const r=budgetExecution20(journals,all(s,"SELECT id,reverse_of Revierte FROM books4"),all(s,"SELECT * FROM center_book20 ORDER BY id DESC"),all(s,"SELECT * FROM center_budget20 ORDER BY id DESC"),all(s,"SELECT * FROM center20"),close,month,all(s,"SELECT * FROM center_split34 ORDER BY id DESC").map(x=>({...x,allocation:JSON.parse(x.allocation)})));
 const configured=r.centers.filter(c=>c.budget!==null);
 return {configured:configured.length,allocated:total(configured,"budget"),used:total(configured,"used"),over:configured.filter(c=>c.available<0).length,unassigned:r.unassigned};
}
function queue(sql,s,site,user,rights){
 const out=[];
 const add=(k,title,count)=>out.push({k,title,count});
 if(read(rights,"purchase","approvePurchase")&&read(rights,"vendor")&&read(rights,"prod"))add("purchase","Solicitudes de compra de otros usuarios",get(s,"SELECT count(*) n FROM request15 WHERE status='Pendiente' AND actor<>?",user.Usuario).n);
 if(read(rights,"stock","approveCount"))add("stock","Conteos pendientes de otros usuarios",get(s,"SELECT count(*) n FROM count_session26 WHERE state='Pendiente' AND actor<>?",user.Usuario).n);
 if(read(rights,"transfer","interbranch"))add("transfer","Traslados por recibir y decidir",get(sql,"SELECT count(*) n FROM transfer_request26 WHERE state='Pendiente' AND destination=? AND actor<>?",site,user.id).n);
 if(read(rights,"journal","manageAdvanced"))add("journal","Propuestas contables de otros usuarios",approvalView24(sql,site,user,rights).filter(x=>x.state==="Pendiente"&&x.proposer!==user.id).length);
 return out;
}
function operational(s,rights,asof){
 const out={};
 if(read(rights,"sale"))out.receivable=get(s,"SELECT coalesce(sum(Saldo),0) n FROM sale WHERE Saldo>0 AND Estado<>'Devuelta'").n;
 if(read(rights,"purchase"))out.payable=get(s,"SELECT coalesce(sum(Saldo),0) n FROM purchase WHERE Saldo>0").n;
 if(read(rights,"order"))out.delayed=get(s,"SELECT count(*) n FROM \"order\" WHERE Entrega<>'' AND Entrega<? AND Estado NOT IN ('Entregada','Cancelada')",asof).n;
 if(read(rights,"stock")&&read(rights,"prod")){
  const blocked=new Map(),held=new Set(all(s,"SELECT product,warehouse,code,expiry FROM lot_hold26 WHERE released IS NULL").map(l=>JSON.stringify([l.product,l.warehouse,l.code,l.expiry])));
  for(const l of all(s,"SELECT product,warehouse,code,expiry,quantity FROM lot14 WHERE quantity>0"))if((l.expiry&&l.expiry<asof)||held.has(JSON.stringify([l.product,l.warehouse,l.code,l.expiry])))blocked.set(l.product,(blocked.get(l.product)||0)+l.quantity);
  const inactive=new Set(all(s,"SELECT product FROM catalog7 WHERE active=0").map(x=>x.product));
  out.lowStock=all(s,"SELECT id,Stock,Reserva,Mínimo FROM prod WHERE Categoría<>'Servicio'").filter(p=>!inactive.has(p.id)&&Math.max(0,p.Stock-p.Reserva-(blocked.get(p.id)||0))<=p.Mínimo).length;
 }
 if(read(rights,"commission"))out.payrollPending=get(s,"SELECT count(*) n FROM payroll21 WHERE state='Aprobada' AND remaining>0").n;
 if(read(rights,"cash"))out.cashOpen=get(s,"SELECT count(*) n FROM cash WHERE Estado='Abierto'").n;
 return out;
}
export function executive44(sql,scope,places,site,user,rights,data,asof=today()){
 authorize(user,rights);
 const current=places.find(p=>p.id===site);check(current,"Sede no autorizada");
 const month=data.month??asof.slice(0,7),dates=periodBounds(month,asof);
 const selection=data.scope??"local";check(["local","company"].includes(selection),"Alcance inválido");
 if(selection==="company")check(read(rights,"report","consolidate20"),"Sin permiso para consultar otras sedes");
 const selected=selection==="company"?places.filter(p=>p.company===current.company):[current];
 check(selected.length<=100,"Selecciona una sede");
 const rows=selected.map(p=>{
  const s=scope(sql,p.id),values=accounting(s,dates),goals=Object.fromEntries(objectiveMetrics44.map(metric=>[metric,{...goalProgress(latestGoal(sql,p.id,month,metric),values.current[metric],metric),history:revisions(sql,p.id,month,metric)}]));
  return {site:p.id,name:p.Sede,...values,goals,budget:read(rights,"budget")&&read(rights,"books")?budget(s,month,dates.to):null,operations:operational(s,rights,asof),approvals:queue(sql,s,p.id,user,rights)};
 });
 const keys=Object.keys(rows[0].current);
 const sumPeriod=period=>Object.fromEntries(keys.map(k=>[k,rows.reduce((n,r)=>n+r[period][k],0)]));
 return {dates,company:current.Nombre,scope:selection,site,canManage:!!read(rights,"report","manageGoals44"),rows,current:sumPeriod("current"),previous:sumPeriod("previous")};
}
export function saveExecutiveGoal44(sql,site,user,rights,data,log,asof=today()){
 authorize(user,rights);check(read(rights,"report","manageGoals44"),"Sin permiso para gestionar metas");
 check(data.site===site,"Solo puedes modificar metas de la sede activa");
 periodBounds(data.month,asof);
 check(objectiveMetrics44.includes(data.metric)&&Number.isSafeInteger(data.target)&&data.target>0&&data.target<=maxTarget,"Meta inválida");
 check(typeof data.reason==="string"&&data.reason.trim().length>=10&&data.reason.trim().length<=250,"Motivo de 10 a 250 caracteres requerido");
 const existing=latestGoal(sql,site,data.month,data.metric);
 check((existing?.id??null)===data.revision,"La meta cambió; actualiza el panel antes de guardar");
 const result=sql.prepare("INSERT INTO executive_goal44(site,period,metric,target,actor,reason) VALUES(?,?,?,?,?,?)").run(site,data.month,data.metric,data.target,user.id,data.reason.trim());
 log(sql,user.Usuario,"Meta gerencial · nueva revisión",site,String(result.lastInsertRowid));
 return {saved:true};
}

// Explicit demo action: never overwrite a user's configured objective.
export function exampleGoals44(sql,site,user,rights,data,log,asof=today()){
 authorize(user,rights);check(read(rights,"report","manageGoals44"),"Sin permiso para gestionar metas");
 check(data.site===site,"Solo puedes modificar metas de la sede activa");periodBounds(data.month,asof);
 const examples={revenue:5_000_000,gross:2_000_000,expenses:1_500_000};
 for(const metric of objectiveMetrics44)if(!latestGoal(sql,site,data.month,metric))saveExecutiveGoal44(sql,site,user,rights,{site,month:data.month,metric,target:examples[metric],revision:null,reason:"Meta ficticia de demostración"},log,asof);
}
