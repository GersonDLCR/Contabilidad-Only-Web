import {randomUUID} from 'node:crypto';
import {check} from './core.mjs';
import {today} from './catalog.mjs';
import {decimal,proportion} from './money.mjs';
import {isDay} from './people-helpers.mjs';
const all=(s,q,...a)=>s.prepare(q).all(...a),get=(s,q,...a)=>s.prepare(q).get(...a),put=(s,q,...a)=>s.prepare(q).run(...a);
const ddl=[
 'CREATE TABLE area21(id TEXT PRIMARY KEY,name TEXT NOT NULL UNIQUE,actor TEXT NOT NULL) STRICT',
 'CREATE TABLE contract21(id TEXT PRIMARY KEY,employee TEXT NOT NULL REFERENCES staff(id),area TEXT NOT NULL REFERENCES area21(id),role TEXT NOT NULL,start TEXT NOT NULL,end TEXT NOT NULL,salary INTEGER NOT NULL CHECK(salary>0),minutes INTEGER NOT NULL CHECK(minutes BETWEEN 60 AND 720),pension TEXT NOT NULL,actor TEXT NOT NULL,CHECK(start<=end)) STRICT',
 'CREATE TABLE assignment21(id TEXT PRIMARY KEY,employee TEXT NOT NULL REFERENCES staff(id),destination INTEGER NOT NULL,start TEXT NOT NULL,end TEXT NOT NULL,reason TEXT NOT NULL,actor TEXT NOT NULL,CHECK(start<=end)) STRICT',
 'CREATE TABLE shifts21(id TEXT PRIMARY KEY,employee TEXT NOT NULL REFERENCES staff(id),day TEXT NOT NULL,kind TEXT NOT NULL,scheduled INTEGER NOT NULL,worked INTEGER NOT NULL,late INTEGER NOT NULL,extra INTEGER NOT NULL,detail TEXT NOT NULL,actor TEXT NOT NULL,UNIQUE(employee,day)) STRICT',
 'CREATE TABLE vacation21(id TEXT PRIMARY KEY,employee TEXT NOT NULL REFERENCES staff(id),start TEXT NOT NULL,end TEXT NOT NULL,reason TEXT NOT NULL,actor TEXT NOT NULL,CHECK(start<=end)) STRICT',
 'CREATE TABLE policy21(id INTEGER PRIMARY KEY,period TEXT NOT NULL,afp INTEGER NOT NULL,onp INTEGER NOT NULL,health INTEGER NOT NULL,cts INTEGER NOT NULL,bonus INTEGER NOT NULL,extra INTEGER NOT NULL,divisor INTEGER NOT NULL,source TEXT NOT NULL,actor TEXT NOT NULL) STRICT',
 'CREATE TABLE variable21(id TEXT PRIMARY KEY,employee TEXT NOT NULL REFERENCES staff(id),period TEXT NOT NULL,kind TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>0),reason TEXT NOT NULL,actor TEXT NOT NULL) STRICT',
 'CREATE TABLE rate21(id INTEGER PRIMARY KEY,employee TEXT NOT NULL REFERENCES staff(id),day TEXT NOT NULL,rate INTEGER NOT NULL CHECK(rate BETWEEN 0 AND 10000),reason TEXT NOT NULL,actor TEXT NOT NULL) STRICT',
 'CREATE TABLE earned21(sale TEXT PRIMARY KEY REFERENCES sale(id),employee TEXT NOT NULL REFERENCES staff(id),day TEXT NOT NULL,rate INTEGER NOT NULL,base INTEGER NOT NULL,amount INTEGER NOT NULL,actor TEXT NOT NULL) STRICT',
 'CREATE TABLE refund21(doc TEXT PRIMARY KEY REFERENCES doc(id),sale TEXT NOT NULL REFERENCES earned21(sale),day TEXT NOT NULL,base INTEGER NOT NULL,amount INTEGER NOT NULL,actor TEXT NOT NULL) STRICT',
 'CREATE TABLE goal21(id INTEGER PRIMARY KEY,employee TEXT NOT NULL REFERENCES staff(id),period TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>0),actor TEXT NOT NULL) STRICT',
 'CREATE TABLE advance21(id TEXT PRIMARY KEY,employee TEXT NOT NULL REFERENCES staff(id),day TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>0),remaining INTEGER NOT NULL CHECK(remaining BETWEEN 0 AND amount),reference TEXT NOT NULL,actor TEXT NOT NULL) STRICT',
 'CREATE TABLE payroll21(id TEXT PRIMARY KEY,employee TEXT NOT NULL REFERENCES staff(id),period TEXT NOT NULL,state TEXT NOT NULL CHECK(state IN (\'Borrador\',\'Aprobada\',\'Pagada\')),snapshot TEXT NOT NULL,remaining INTEGER NOT NULL CHECK(remaining>=0),actor TEXT NOT NULL,approved TEXT,UNIQUE(employee,period)) STRICT',
 'CREATE TABLE apply21(payroll TEXT NOT NULL REFERENCES payroll21(id),advance TEXT NOT NULL REFERENCES advance21(id),amount INTEGER NOT NULL CHECK(amount>0),PRIMARY KEY(payroll,advance)) STRICT',
 'CREATE TABLE payroll_payment21(id TEXT PRIMARY KEY,payroll TEXT NOT NULL REFERENCES payroll21(id),day TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>0),reference TEXT NOT NULL,actor TEXT NOT NULL) STRICT',
 'CREATE TABLE labor_event21(id TEXT PRIMARY KEY,payroll TEXT NOT NULL REFERENCES payroll21(id),kind TEXT NOT NULL,snapshot TEXT NOT NULL,actor TEXT NOT NULL,day TEXT NOT NULL) STRICT',
 'CREATE TABLE payroll_ref21(reference TEXT PRIMARY KEY,operation TEXT NOT NULL UNIQUE) STRICT',
];
export function installLabor40(s,q){
 for(const stmt of [
  'CREATE TABLE contract_meta40(contract TEXT PRIMARY KEY REFERENCES contract21(id),kind TEXT NOT NULL,weekly INTEGER NOT NULL CHECK(weekly BETWEEN 1 AND 72),reference TEXT NOT NULL) STRICT',
  'CREATE TABLE labor_change40(id TEXT PRIMARY KEY,kind TEXT NOT NULL,target TEXT NOT NULL,employee TEXT NOT NULL,previous TEXT NOT NULL,reason TEXT NOT NULL,actor TEXT NOT NULL,day TEXT NOT NULL) STRICT',
  'CREATE TABLE labor_remit40(id TEXT PRIMARY KEY,payroll TEXT NOT NULL REFERENCES payroll21(id),account TEXT NOT NULL CHECK(account IN (\'40321\',\'40322\',\'40323\',\'41521\',\'41522\')),amount INTEGER NOT NULL CHECK(amount>0),day TEXT NOT NULL,reference TEXT NOT NULL,actor TEXT NOT NULL) STRICT'
 ])s.exec(q(stmt));
}
const liabilities={'40321':['Salud empleador','health'],'40322':['Pensiones','pension'],'40323':['Otras retenciones','deduction'],'41521':['CTS','cts'],'41522':['Gratificaciones','grat']};
function obligations(s,p){
 const snap=JSON.parse(p.snapshot);
 return Object.entries(liabilities).map(([account,[label,key]])=>{
 const amount=snap[key],paid=get(s,'SELECT COALESCE(SUM(amount),0) n FROM labor_remit40 WHERE payroll=? AND account=?',p.id,account).n;
 return {payroll:p.id,employee:p.employee,period:p.period,account,label,amount,paid,remaining:amount-paid};
 });
}
const accounts={'41121':'Remuneraciones netas pendientes (demo)','40321':'Salud empleador pendiente (demo)','40322':'Pensiones retenidas (demo)','40323':'Otras retenciones laborales (demo)','41521':'CTS provisionada (demo)','41522':'Gratificaciones provisionadas (demo)','14121':'Adelantos al personal (demo)','62121':'Remuneraciones y variables (demo)','62721':'Aportes empleador (demo)','62921':'Provisiones laborales (demo)'};
export function installPayroll(s,q){
 for(const stmt of ddl)s.exec(q(stmt));
 let pos=get(s,q('SELECT COALESCE(MIN(posicion),0) n FROM chart')).n;
 for(const [code,name] of Object.entries(accounts))if(!get(s,q('SELECT 1 FROM chart WHERE "Código"=?'),code))put(s,q('INSERT INTO chart(id,posicion,"Código",Nombre) VALUES(?,?,?,?)'),'PCGE21-'+code,--pos,code,name);
}
const id=()=> 'LABOR-'+randomUUID(), txt=(x,min=3)=>{const v=String(x??'').trim();check(v.length>=min&&v.length<=250,'Texto obligatorio o inválido');return v;};
const day=x=>{check(isDay(x),'Fecha inválida');return x;};
const month=x=>{check(typeof x==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(x),'Periodo inválido');return x;};
const end=m=>new Date(Date.UTC(+m.slice(0,4),+m.slice(5,7),0)).toISOString().slice(0,10);
const days=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000)+1;
const int=(x,min,max)=>{const n=Number(x);check(Number.isInteger(n)&&n>=min&&n<=max,'Cantidad inválida');return n;};
const amt=(x,zero=false)=>{const n=decimal(x);check(n<=100000000&&(zero||n>0),'Importe inválido');return n;};
const pct=x=>{const n=decimal(x);check(n<=10000,'Tasa fuera de rango');return n;};
const contracts=(s,e,a,b)=>all(s,'SELECT * FROM contract21 WHERE employee=? AND start<=? AND end>=? ORDER BY start',e,b,a);
const finalized=(s,e,m)=>get(s,"SELECT 1 FROM payroll21 WHERE employee=? AND period=? AND state<>'Borrador'",e,m);
const unlocked=(s,e,m)=>check(!finalized(s,e,m),'Planilla ya aprobada en ese periodo');
const rangeUnlocked=(s,e,a,b)=>check(!get(s,"SELECT 1 FROM payroll21 WHERE employee=? AND period>=? AND period<=? AND state<>'Borrador'",e,a.slice(0,7),b.slice(0,7)),'Periodo con planilla aprobada');
const bump=(s,d)=>put(s,'UPDATE control SET version=? WHERE id=1',++d.version);
const leg=(Debe,Haber,Total,Fecha,Concepto)=>({Debe,Haber,Total,Fecha,Concepto});
const sum=(a,k)=>a.reduce((n,x)=>n+x[k],0);
const minutes=x=>{check(/^([01]\d|2[0-3]):[0-5]\d$/.test(x),'Hora inválida');return +x.slice(0,2)*60 + +x.slice(3);};
const span=(a,b)=>{const i=minutes(a),j=minutes(b);check(i!==j,'Turno de duración cero o 24 horas');return j>i?j-i:j+1440-i;};
const policy=(s,m)=>get(s,'SELECT * FROM policy21 WHERE period<=? ORDER BY period DESC,id DESC LIMIT 1',m);
const earned=(s,e,m)=>{
 const a=all(s,'SELECT * FROM earned21 WHERE employee=? AND day>=? AND day<=? ORDER BY sale',e,m+'-01',end(m));
 const r=all(s,'SELECT * FROM refund21 WHERE day>=? AND day<=? ORDER BY doc',m+'-01',end(m)).filter(x=>get(s,'SELECT employee FROM earned21 WHERE sale=?',x.sale).employee===e);
 return {base:sum(a,'base')-sum(r,'base'),commission:sum(a,'amount')-sum(r,'amount'),sales:a.map(x=>x.sale),refunds:r.map(x=>x.doc)};
};
function calculate(s,d,e,m){
 const cs=contracts(s,e,m+'-01',end(m));check(cs.length>0,'Se requiere contrato vigente en el mes');
 check(cs.every(x=>x.pension===cs[0].pension),'Cambio de sistema de pensiones dentro del mes: requiere revisión manual');
 check(!d.commission.some(x=>x.Empleado===e&&x.Periodo===m),'Comisión histórica ya liquidada para el mes');
 const c=cs[0],p=policy(s,m);check(p,'Configura parámetros de prueba para el periodo');
 const activeDays=x=>days(x.start>m+'-01'?x.start:m+'-01',x.end<end(m)?x.end:end(m));
 const active=cs.reduce((n,x)=>n+activeDays(x),0);
 const salary=cs.reduce((n,x)=>n+proportion(x.salary,activeDays(x),days(m+'-01',end(m))),0);
 const shifts=all(s,'SELECT * FROM shifts21 WHERE employee=? AND day>=? AND day<=? ORDER BY day',e,m+'-01',end(m));
 const extraMinutes=sum(shifts,'extra'),extra=cs.reduce((n,x)=>n+proportion(x.salary,sum(shifts.filter(t=>t.day>=x.start&&t.day<=x.end),'extra')*(10000+p.extra),p.divisor*x.minutes*10000),0);
 const vars=all(s,'SELECT * FROM variable21 WHERE employee=? AND period=? ORDER BY id',e,m);
 const bonus=sum(vars.filter(x=>x.kind==='Bono'),'amount'),deduction=sum(vars.filter(x=>x.kind==='Descuento'),'amount');
 const sales=earned(s,e,m);check(sales.commission>=0,'Comisión neta negativa: requiere revisión y ajuste manual antes de aprobar');
 const gross=salary+extra+bonus+sales.commission;
 const pension=proportion(gross,c.pension==='AFP'?p.afp:c.pension==='ONP'?p.onp:0,10000);
 const health=proportion(gross,p.health,10000),cts=proportion(gross,p.cts,10000),grat=proportion(gross,p.bonus,10000);
 let net=gross-pension-deduction;check(net>=0,'Descuentos superan remuneración disponible');
 const advances=[];for(const a of all(s,'SELECT * FROM advance21 WHERE employee=? AND day<=? AND remaining>0 ORDER BY day,id',e,end(m))){const amount=Math.min(net,a.remaining);if(amount){advances.push({id:a.id,amount});net-=amount;}}
 return {contract:c.id,...(cs.length>1?{segments:cs.map(x=>({contract:x.id,days:activeDays(x),salary:proportion(x.salary,activeDays(x),days(m+'-01',end(m)))}))}:{}),policy:p.id,active,salary,extraMinutes,extra,bonus,deduction,commission:sales.commission,sales:sales.sales,refunds:sales.refunds,gross,pension,health,cts,grat,advances,net,variables:vars.map(x=>x.id),shifts:shifts.map(x=>x.id)};
}
export const staffOps=['area21','contract21','assign21','shift21','vacation21','policy21','variable21','rate21','goal21','advance21','draft21','refresh21','approve21','payrollPay21','remit40','correct40'];
export function staffGuard(s,d,{k,op='save',data={},id:row}){
 if(k==='journal'&&op==='save'){const codes=data.Lineas?.map(x=>x.account)||[data.Debe,data.Haber];check(!codes.some(x=>Object.hasOwn(accounts,x)),'Usa el flujo laboral para cuentas controladas de nómina');}
 if(k==='journal'&&op==='toggle'){const part=get(s,'SELECT book FROM parts4 WHERE jid=?',String(row));if(part){const b=get(s,'SELECT kind FROM books4 WHERE id=?',part.book);check(!['Devengo planilla21','Pago planilla21','Adelanto personal21','Remisión laboral40'].includes(b?.kind),'Asiento laboral controlado: no se admite reversión manual');}}
 if(k==='sale'&&op==='refund'&&get(s,'SELECT 1 FROM earned21 WHERE sale=?',String(row)))check(false,'Usa devolución por líneas para conservar ajuste de comisión');
 if(k==='attendance'&&op==='save'){const e=data.Empleado||d.attendance.find(x=>x.id===row)?.Empleado,f=data.Fecha||d.attendance.find(x=>x.id===row)?.Fecha;if(e&&f)check(!contracts(s,e,f,f).length,'Usa asistencia gestionada para personal con contrato');}
 if(k==='commission'&&op==='save'&&data.Empleado&&data.Periodo){const m=month(data.Periodo);check(!contracts(s,data.Empleado,m+'-01',end(m)).length,'Usa planilla gestionada para este contrato');}
}
export function staffAction(s,d,cmd,u,rights,post,places){
 const {op,k,data:a={},id:row}=cmd,actor=u.Usuario,ref=id();
 const permit=(module,permission)=>check(k===module&&rights[module].includes(permission),'Sin permiso de gestión laboral');
 const employee=()=>{check(d.staff.some(x=>x.id===a.Empleado),'Empleado inválido');return a.Empleado;};
 const done=()=>{bump(s,d);return ref;};
 const posting=(operation,entries,kind)=>{check(rights.journal.includes('create')||(u.Rol==='Tesorero'&&rights.journal.includes('read')&&rights.commission.includes('settlePayroll')&&['advance21','payrollPay21','remit40'].includes(op)),'Sin permiso de contabilización');post({k,op,data:{}},{advanced:{operation,entries:entries.filter(x=>x.Total>0),kind}});};
 const reference=()=>{const r=txt(a.Referencia,4);check(!get(s,'SELECT 1 FROM payroll_ref21 WHERE reference=?',r),'Referencia bancaria ya registrada');put(s,'INSERT INTO payroll_ref21 VALUES(?,?)',r,ref);return r;};
 if(op==='area21'){permit('staff','managePersonnel');const name=txt(a.Nombre);check(!get(s,'SELECT 1 FROM area21 WHERE name=?',name),'Área duplicada');put(s,'INSERT INTO area21 VALUES(?,?,?)',ref,name,actor);return done();}
 if(op==='contract21'){permit('staff','managePersonnel');const e=employee(),start=day(a.Inicio),finish=day(a.Fin);check(start<=finish&&days(start,finish)<=36525,'Vigencia inválida');rangeUnlocked(s,e,start,finish);check(!contracts(s,e,start,finish).length,'Contrato superpuesto');check(get(s,'SELECT 1 FROM area21 WHERE id=?',a.Area),'Área inválida');check(['AFP','ONP','Ninguno'].includes(a.Pension),'Régimen inválido');put(s,'INSERT INTO contract21 VALUES(?,?,?,?,?,?,?,?,?,?)',ref,e,a.Area,txt(a.Cargo),start,finish,amt(a.Sueldo),int(a.Minutos,60,720),a.Pension,actor);const kind=a.Modalidad||'No especificada';check(['No especificada','Indeterminado','Plazo fijo','Tiempo parcial','Prácticas'].includes(kind),'Modalidad inválida');put(s,'INSERT INTO contract_meta40 VALUES(?,?,?,?)',ref,kind,int(a.HorasSemanales??40,1,72),txt(a.Documento||'Sin referencia',3));return done();}
 if(op==='assign21'){permit('staff','managePersonnel');const e=employee(),start=day(a.Inicio),finish=day(a.Fin),dest=Number(a.Sede);check(places.some(x=>x.id===dest),'Sede no autorizada de la empresa');check(start<=finish&&contracts(s,e,start,finish).some(c=>c.start<=start&&c.end>=finish),'Asignación fuera de contrato');check(!get(s,'SELECT 1 FROM assignment21 WHERE employee=? AND start<=? AND end>=?',e,finish,start),'Asignación superpuesta');put(s,'INSERT INTO assignment21 VALUES(?,?,?,?,?,?,?)',ref,e,dest,start,finish,txt(a.Motivo),actor);return done();}
 if(op==='vacation21'){permit('attendance','manageAttendance');const e=employee(),start=day(a.Inicio),finish=day(a.Fin);check(start<=finish&&contracts(s,e,start,finish).some(c=>c.start<=start&&c.end>=finish),'Vacaciones fuera del contrato');rangeUnlocked(s,e,start,finish);check(!get(s,'SELECT 1 FROM vacation21 WHERE employee=? AND start<=? AND end>=?',e,finish,start),'Vacaciones superpuestas');check(!get(s,"SELECT 1 FROM shifts21 WHERE employee=? AND day>=? AND day<=? AND kind<>'Vacaciones'",e,start,finish),'Existe asistencia incompatible');put(s,'INSERT INTO vacation21 VALUES(?,?,?,?,?,?)',ref,e,start,finish,txt(a.Motivo),actor);return done();}
 if(op==='shift21'){permit('attendance','manageAttendance');const e=employee(),f=day(a.Fecha),kind=a.Estado;check(f<=today()&&contracts(s,e,f,f).length===1,'Asistencia fuera del contrato o futura');unlocked(s,e,f.slice(0,7));check(['Trabajado','Ausencia','Descanso','Vacaciones'].includes(kind),'Estado inválido');check(!get(s,'SELECT 1 FROM shifts21 WHERE employee=? AND day=?',e,f)&&!d.attendance.some(x=>x.Empleado===e&&x.Fecha===f),'Asistencia duplicada');const vacation=get(s,'SELECT 1 FROM vacation21 WHERE employee=? AND start<=? AND end>=?',e,f,f);check(Boolean(vacation)===(kind==='Vacaciones'),'Revisa vacaciones aprobadas');let scheduled=0,worked=0,late=0,extra=0;const detail={};
 if(kind==='Trabajado'||kind==='Ausencia'){scheduled=span(a.Inicio,a.Fin);check(scheduled<=720,'Turno programado superior a 12 h');detail.Inicio=a.Inicio;detail.Fin=a.Fin;}
 if(kind==='Trabajado'){const rest=int(a.Descanso,0,360),duration=span(a.Entrada,a.Salida);check(duration<=960&&rest<duration,'Duración o descanso inválido');worked=duration-rest;let diff=minutes(a.Entrada)-minutes(a.Inicio);if(diff < -720)diff+=1440;if(diff>720)diff-=1440;late=Math.max(0,diff);extra=int(a.Extra,0,Math.max(0,worked-scheduled));Object.assign(detail,{Entrada:a.Entrada,Salida:a.Salida,Descanso:rest});const absolute=Date.parse(f)/60000+minutes(a.Entrada),finish=absolute+duration;
 for(const other of all(s,"SELECT * FROM shifts21 WHERE employee=? AND kind='Trabajado'",e)){const t=JSON.parse(other.detail),start=Date.parse(other.day)/60000+minutes(t.Entrada),stop=start+span(t.Entrada,t.Salida);check(absolute>=stop||finish<=start,'Turnos superpuestos');}}
 put(s,'INSERT INTO shifts21 VALUES(?,?,?,?,?,?,?,?,?,?)',ref,e,f,kind,scheduled,worked,late,extra,JSON.stringify(detail),actor);return done();}
 if(op==='policy21'){permit('commission','managePayroll');const m=month(a.Periodo);put(s,'INSERT INTO policy21(period,afp,onp,health,cts,bonus,extra,divisor,source,actor) VALUES(?,?,?,?,?,?,?,?,?,?)',m,pct(a.AFP),pct(a.ONP),pct(a.Salud),pct(a.CTS),pct(a.Gratificacion),pct(a.Sobretiempo),int(a.Divisor,1,31),txt(a.Fuente,5),actor);return done();}
 if(['variable21','rate21','goal21'].includes(op)){permit('commission','managePayroll');const e=employee();if(op==='rate21'){const f=day(a.Fecha);check(f>=today(),'Tasa solo vigente desde hoy o futuro');put(s,'INSERT INTO rate21(employee,day,rate,reason,actor) VALUES(?,?,?,?,?)',e,f,pct(a.Tasa),txt(a.Motivo),actor);}else{const m=month(a.Periodo);unlocked(s,e,m);if(op==='variable21'){check(['Bono','Descuento'].includes(a.Tipo),'Tipo inválido');put(s,'INSERT INTO variable21 VALUES(?,?,?,?,?,?,?)',ref,e,m,a.Tipo,amt(a.Importe),txt(a.Motivo),actor);}else put(s,'INSERT INTO goal21(employee,period,amount,actor) VALUES(?,?,?,?)',e,m,amt(a.Importe),actor);}return done();}
 if(op==='advance21'){permit('commission','settlePayroll');const e=employee(),f=today(),amount=amt(a.Importe);check(contracts(s,e,f,f).length===1,'Sin contrato vigente');const r=reference();posting(ref,[leg('14121','104',amount,f,'Adelanto laboral registrado')],'Adelanto personal21');put(s,'INSERT INTO advance21 VALUES(?,?,?,?,?,?,?)',ref,e,f,amount,amount,r,actor);return ref;}
 if(op==='draft21'){permit('commission','managePayroll');const e=employee(),m=month(a.Periodo);check(!get(s,'SELECT 1 FROM payroll21 WHERE employee=? AND period=?',e,m),'Planilla duplicada');const snap=JSON.stringify(calculate(s,d,e,m));put(s,'INSERT INTO payroll21 VALUES(?,?,?,?,?,?,?,?)',ref,e,m,'Borrador',snap,0,actor,null);put(s,'INSERT INTO labor_event21 VALUES(?,?,?,?,?,?)',id(),ref,'Borrador',snap,actor,today());return done();}
 if(op==='correct40'){
  const types={Turno:['attendance','manageAttendance','shifts21'],Vacación:['attendance','manageAttendance','vacation21'],Variable:['commission','managePayroll','variable21']};
  const type=types[a.Tipo];check(type,'Tipo de corrección inválido');permit(type[0],type[1]);
  const old=get(s,'SELECT * FROM '+type[2]+' WHERE id=?',String(row));check(old,'Registro inexistente');
  if(a.Tipo==='Vacación'){rangeUnlocked(s,old.employee,old.start,old.end);check(!get(s,"SELECT 1 FROM shifts21 WHERE employee=? AND day>=? AND day<=? AND kind='Vacaciones'",old.employee,old.start,old.end),'Corrige primero los turnos de vacaciones');}
  else unlocked(s,old.employee,old.period||old.day.slice(0,7));
  put(s,'INSERT INTO labor_change40 VALUES(?,?,?,?,?,?,?,?)',ref,a.Tipo,old.id,old.employee,JSON.stringify(old),txt(a.Motivo,5),actor,today());
  put(s,'DELETE FROM '+type[2]+' WHERE id=?',old.id);return done();
 }
 const p=get(s,'SELECT * FROM payroll21 WHERE id=?',String(row));check(p,'Planilla inexistente');
 if(op==='refresh21'||op==='approve21'){permit('commission','managePayroll');check(p.state==='Borrador','Planilla inmutable');const calc=calculate(s,d,p.employee,p.period),snap=JSON.stringify(calc);
 if(op==='refresh21'){put(s,'UPDATE payroll21 SET snapshot=? WHERE id=?',snap,p.id);put(s,'INSERT INTO labor_event21 VALUES(?,?,?,?,?,?)',ref,p.id,'Actualización',snap,actor,today());return done();}
 check(end(p.period)<today(),'El mes debe estar terminado');check(!get(s,"SELECT 1 FROM payroll21 WHERE employee=? AND ((period>? AND state<>'Borrador') OR (period<? AND state='Borrador'))",p.employee,p.period,p.period),'Aprueba planillas en orden cronológico');check(snap===p.snapshot,'Cambió el cálculo: actualiza y revisa el borrador');const f=end(p.period),a=calc;
 posting(p.id,[leg('62121','41121',a.gross,f,'Devengo planilla'),leg('41121','40322',a.pension,f,'Retención pensión'),leg('41121','40323',a.deduction,f,'Otras retenciones'),leg('41121','14121',sum(a.advances,'amount'),f,'Aplicación adelantos'),leg('62721','40321',a.health,f,'Aporte empleador'),leg('62921','41521',a.cts,f,'Provisión CTS'),leg('62921','41522',a.grat,f,'Provisión gratificación')],'Devengo planilla21');
 for(const x of a.advances){put(s,'UPDATE advance21 SET remaining=remaining-? WHERE id=?',x.amount,x.id);put(s,'INSERT INTO apply21 VALUES(?,?,?)',p.id,x.id,x.amount);}
 put(s,'UPDATE payroll21 SET state=?,remaining=?,approved=? WHERE id=?',a.net?'Aprobada':'Pagada',a.net,actor,p.id);put(s,'INSERT INTO labor_event21 VALUES(?,?,?,?,?,?)',ref,p.id,'Aprobación',snap,actor,today());return p.id;}
 if(op==='remit40'){
  permit('commission','settlePayroll');check(p.state!=='Borrador','Aprueba primero la planilla');
  const o=obligations(s,p).find(x=>x.account===a.Cuenta);const amount=amt(a.Importe);check(o&&amount<=o.remaining,'Remisión excede obligación pendiente');
  const r=reference();posting(ref,[leg(o.account,'104',amount,today(),'Remisión laboral registrada: '+o.label)],'Remisión laboral40');
  put(s,'INSERT INTO labor_remit40 VALUES(?,?,?,?,?,?,?)',ref,p.id,o.account,amount,today(),r,actor);return ref;
 }
 if(op==='payrollPay21'){permit('commission','settlePayroll');const amount=amt(a.Importe);check(p.state==='Aprobada'&&amount<=p.remaining,'Pago excede saldo disponible');const r=reference();posting(ref,[leg('41121','104',amount,today(),'Pago nómina registrado')],'Pago planilla21');put(s,'INSERT INTO payroll_payment21 VALUES(?,?,?,?,?,?)',ref,p.id,today(),amount,r,actor);put(s,'UPDATE payroll21 SET remaining=remaining-?,state=? WHERE id=?',amount,amount===p.remaining?'Pagada':'Aprobada',p.id);return ref;}
 check(false,'Operación laboral desconocida');
}
export function recordStaffSales(s,d,before,u){
 for(const sale of d.sale.filter(x=>!before.sale.some(b=>b.id===x.id))){
  if(get(s,'SELECT 1 FROM foreign4 WHERE operation=?',sale.id)||!sale.Vendedor||!contracts(s,sale.Vendedor,sale.Fecha,sale.Fecha).length)continue;
  unlocked(s,sale.Vendedor,sale.Fecha.slice(0,7));const rate=get(s,'SELECT * FROM rate21 WHERE employee=? AND day<=? ORDER BY day DESC,id DESC LIMIT 1',sale.Vendedor,sale.Fecha)?.rate??0;
  put(s,'INSERT INTO earned21 VALUES(?,?,?,?,?,?,?)',sale.id,sale.Vendedor,sale.Fecha,rate,sale.Total,proportion(sale.Total,rate,10000),u.Usuario);
 }
 for(const n of all(s,'SELECT * FROM sale_note17 ORDER BY rowid')){
  const sale=get(s,'SELECT * FROM earned21 WHERE sale=?',n.sale);if(!sale||get(s,'SELECT 1 FROM refund21 WHERE doc=?',n.doc))continue;
  unlocked(s,sale.employee,n.day.slice(0,7));const prior=all(s,'SELECT * FROM refund21 WHERE sale=?',n.sale),base=n.base+n.tax;
  const cumulative=sum(prior,'base')+base;check(cumulative<=sale.base,'Devolución sobre base de comisión');const amount=(sale.base?proportion(sale.amount,cumulative,sale.base):0)-sum(prior,'amount');
  put(s,'INSERT INTO refund21 VALUES(?,?,?,?,?,?)',n.doc,n.sale,n.day,base,amount,u.Usuario);
 }
}
export function staffView(s,d,rights,places){
 if(rights.staff.includes('managePersonnel')){d.Areas21=all(s,'SELECT * FROM area21');d.Contratos21=all(s,'SELECT * FROM contract21');d.Asignaciones21=all(s,'SELECT * FROM assignment21');d.SedesPersonal21=places;d.FichasContrato40=all(s,'SELECT * FROM contract_meta40');}
 if(rights.attendance.includes('read')){d.Turnos21=all(s,'SELECT * FROM shifts21 ORDER BY day DESC');d.Vacaciones21=all(s,'SELECT * FROM vacation21 ORDER BY start DESC');d.CorreccionesAsistencia40=all(s,"SELECT id,kind,target,employee,reason,actor,day FROM labor_change40 WHERE kind IN ('Turno','Vacación') ORDER BY day DESC");}
 if(rights.commission.includes('read')){
  d.Contratos21=all(s,'SELECT * FROM contract21');d.ObligacionesLaborales40=all(s,"SELECT * FROM payroll21 WHERE state<>'Borrador' ORDER BY period DESC").flatMap(p=>obligations(s,p));d.Remisiones40=all(s,'SELECT * FROM labor_remit40 ORDER BY day DESC');d.CorreccionesVariable40=all(s,"SELECT id,kind,target,employee,reason,actor,day FROM labor_change40 WHERE kind='Variable' ORDER BY day DESC");d.Politicas21=all(s,'SELECT * FROM policy21 ORDER BY period DESC,id DESC');d.Variables21=all(s,'SELECT * FROM variable21');d.Tasas21=all(s,'SELECT * FROM rate21 ORDER BY day DESC,id DESC');d.Adelantos21=all(s,'SELECT * FROM advance21');d.Planillas21=all(s,'SELECT * FROM payroll21 ORDER BY period DESC').map(x=>({...x,detail:JSON.parse(x.snapshot)}));d.Liquidaciones21=all(s,'SELECT * FROM payroll_payment21');d.Comisiones21=all(s,'SELECT * FROM earned21');d.AjustesComision21=all(s,'SELECT * FROM refund21');d.Metas21=all(s,'SELECT * FROM goal21 ORDER BY id DESC').filter((x,i,a)=>a.findIndex(y=>y.employee===x.employee&&y.period===x.period)===i).map(x=>({...x,...earned(s,x.employee,x.period)}));
 }
 if(rights.commission.includes('read')&&rights.commission.includes('managePayroll')){
  d.ControlPlanilla52=d.Planillas21.filter(p=>p.state==='Borrador').map(p=>{
   try{const current=JSON.stringify(calculate(s,d,p.employee,p.period));return {id:p.id,status:current===p.snapshot?'Cálculo vigente':'Requiere actualizar'};}
   catch(error){return {id:p.id,status:'Requiere revisión',reason:['Se requiere contrato vigente en el mes','Cambio de sistema de pensiones dentro del mes: requiere revisión manual','Comisión histórica ya liquidada para el mes','Configura parámetros de prueba para el periodo','Comisión neta negativa: requiere revisión y ajuste manual antes de aprobar','Descuentos superan remuneración disponible'].includes(error.message)?error.message:'No fue posible verificar el cálculo'};}
  });
 }
 if(rights.bank.includes('read')||rights.flow.includes('read'))d.PagosPlanilla21=[...all(s,'SELECT day Fecha,amount FROM payroll_payment21'),...all(s,'SELECT day Fecha,amount FROM advance21'),...all(s,'SELECT day Fecha,amount FROM labor_remit40')];
}
export function verifyLabor40(s){
 for(const p of all(s,"SELECT * FROM payroll21 WHERE state<>'Borrador'"))for(const o of obligations(s,p))check(o.remaining>=0,'Remisión laboral excedida');
 for(const x of all(s,'SELECT * FROM labor_remit40')){const p=get(s,'SELECT * FROM payroll21 WHERE id=?',x.payroll);check(p&&p.state!=='Borrador','Remisión sin obligación aprobada');const b=get(s,'SELECT id FROM books4 WHERE source=? AND kind=?',x.id,'Remisión laboral40');check(b,'Remisión sin asiento');const rows=all(s,'SELECT jid FROM parts4 WHERE book=?',b.id).map(r=>get(s,'SELECT Debe,Haber,Total FROM journal WHERE id=?',r.jid));check(sum(rows.filter(r=>r.Debe===x.account&&r.Haber==='104'),'Total')===x.amount,'Remisión incoherente');check(get(s,'SELECT operation FROM payroll_ref21 WHERE reference=?',x.reference)?.operation===x.id,'Referencia laboral incoherente');}
}
export function verifyPayroll(s){
 for(const p of all(s,'SELECT * FROM payroll21')){
  const a=JSON.parse(p.snapshot),paid=sum(all(s,'SELECT amount FROM payroll_payment21 WHERE payroll=?',p.id),'amount');
  check(p.state==='Borrador'?p.remaining===0&&!paid:p.remaining===a.net-paid&&p.remaining>=0&&(p.state==='Pagada')===(p.remaining===0),'Saldo de planilla incoherente');
  if(p.state!=='Borrador'){const b=get(s,'SELECT id FROM books4 WHERE source=? AND kind=?',p.id,'Devengo planilla21');check(b,'Devengo sin asiento');const rows=all(s,'SELECT jid FROM parts4 WHERE book=?',b.id).map(x=>get(s,'SELECT Debe,Haber,Total FROM journal WHERE id=?',x.jid));check(sum(rows.filter(x=>x.Debe==='62121'&&x.Haber==='41121'),'Total')===a.gross,'Importe devengado incoherente');}
 }
 for(const a of all(s,'SELECT * FROM advance21'))check(a.remaining===a.amount-sum(all(s,'SELECT amount FROM apply21 WHERE advance=?',a.id),'amount'),'Saldo de adelanto incoherente');
 for(const x of [...all(s,'SELECT id FROM advance21'),...all(s,'SELECT id FROM payroll_payment21')])check(!!get(s,'SELECT 1 FROM books4 WHERE source=?',x.id),'Pago laboral sin asiento');
}
