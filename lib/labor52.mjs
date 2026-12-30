// Read-only labor supervision in the current site. Dates are contractual / recorded, not statutory entitlements.
const sum=(rows,key)=>rows.reduce((n,x)=>n+(Number.isSafeInteger(x[key])?x[key]:0),0);
export const validMonth52=m=>typeof m==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(m);
export const monthEnd52=m=>new Date(Date.UTC(+m.slice(0,4),+m.slice(5,7),0)).toISOString().slice(0,10);
const days=(a,b)=>a>b?0:Math.round((Date.parse(b)-Date.parse(a))/86400000)+1;
const later=(a,b)=>a>b?a:b,earlier=(a,b)=>a<b?a:b;
const overlap=(a,b,c,d)=>a<=d&&b>=c;
export function contracts52(staff,contracts,now,window=30){
 const records=staff.map(e=>{
  const list=contracts.filter(c=>c.employee===e.id).sort((a,b)=>a.start.localeCompare(b.start)),active=list.find(c=>c.start<=now&&c.end>=now),future=list.find(c=>c.start>now),prior=list.filter(c=>c.end<now).at(-1);
  const remaining=active?days(now,active.end)-1:null;
  const status=active?(remaining<=window?'Por vencer':'Vigente'):future?'Inicio futuro':prior?'Vencido':'Sin contrato registrado';
  return {employee:e.id,name:e.Nombre,status,remaining,contract:active||future||prior||null,history:list.length};
 });
 return records.sort((a,b)=>(['Por vencer','Vencido','Sin contrato registrado','Inicio futuro','Vigente'].indexOf(a.status)-['Por vencer','Vencido','Sin contrato registrado','Inicio futuro','Vigente'].indexOf(b.status))||a.name.localeCompare(b.name,'es'));
}
export function attendance52(staff,shifts,vacations,month,now){
 if(!validMonth52(month))return [];
 const first=month+'-01',last=monthEnd52(month),cut=earlier(last,now);
 return staff.map(e=>{
  const r=shifts.filter(x=>x.employee===e.id&&x.day>=first&&x.day<=cut),v=vacations.filter(x=>x.employee===e.id&&overlap(x.start,x.end,first,last));
  return {employee:e.id,name:e.Nombre,recorded:r.length,workedDays:r.filter(x=>x.kind==='Trabajado').length,absence:r.filter(x=>x.kind==='Ausencia').length,rest:r.filter(x=>x.kind==='Descanso').length,vacationRecorded:r.filter(x=>x.kind==='Vacaciones').length,vacationApproved:v.reduce((n,x)=>n+days(later(first,x.start),earlier(last,x.end)),0),scheduled:sum(r,'scheduled'),worked:sum(r,'worked'),late:sum(r,'late'),lateDays:r.filter(x=>x.late>0).length,extra:sum(r,'extra')};
 });
}
export function payroll52(staff,contracts,payrolls,obligations,checks,month,now){
 if(!validMonth52(month))return {rows:[],draft:0,approved:0,paid:0,missing:0,gross:0,cost:0,netPending:0,remitPending:0};
 const first=month+'-01',last=monthEnd52(month),ps=payrolls.filter(p=>p.period===month),os=obligations.filter(o=>o.period===month),map=new Map(checks.map(c=>[c.id,c]));
 const ids=new Set([...contracts.filter(c=>overlap(c.start,c.end,first,last)).map(c=>c.employee),...ps.map(p=>p.employee)]);
 const rows=[...ids].map(employee=>{
  const p=ps.find(x=>x.employee===employee),detail=p?.detail??{},approved=p&&p.state!=='Borrador',remit=sum(os.filter(o=>o.employee===employee),'remaining');
  const contractDays=contracts.filter(c=>c.employee===employee&&overlap(c.start,c.end,first,last)).reduce((n,c)=>n+days(later(first,c.start),earlier(last,c.end)),0);
  return {employee,name:staff.find(s=>s.id===employee)?.Nombre||employee,id:p?.id||null,contractDays,state:p?.state||'Sin borrador',check:p?.state==='Borrador'?map.get(p.id)?.status||'Sin verificación de cálculo':null,reason:map.get(p?.id)?.reason||'',closed:last<now,gross:approved?detail.gross:null,cost:approved?(detail.gross+detail.health+detail.cts+detail.grat):null,netPending:approved?p.remaining:0,remitPending:remit};
 });
 return {rows,draft:rows.filter(r=>r.state==='Borrador').length,approved:rows.filter(r=>r.state==='Aprobada').length,paid:rows.filter(r=>r.state==='Pagada').length,missing:rows.filter(r=>r.state==='Sin borrador').length,gross:sum(rows,'gross'),cost:sum(rows,'cost'),netPending:sum(rows,'netPending'),remitPending:sum(rows,'remitPending')};
}
export function commission52(goals,month){
 return goals.filter(x=>x.period===month).map(x=>({...x,progress:x.amount>0?x.base/x.amount:null,gap:x.amount-x.base}));
}
