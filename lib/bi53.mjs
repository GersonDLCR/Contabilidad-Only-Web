// F4-13 · Read-only analytical calculations; cents PEN, operational not accounting.
const sum=(a,f)=>a.reduce((n,x)=>n+f(x),0);
const pct=(a,b)=>b>0?Math.round(a/b*10000)/100:null;
const C=(label,type='text')=>({label,type}), M=s=>C(s+' (S/)','money'), N=s=>C(s,'number');
const KPI=(label,value,type='money',previous)=>({label,value,type,...(previous===undefined?{}:{previous})});
const sec=(title,columns,rows,chart)=>({title,columns,rows,...(chart?{chart}:{})});
const all=(s,q,...a)=>s.prepare(q).all(...a);
const within=(x,f,t)=>x>=f&&x<=t;
export function abc53(items){
 const sorted=items.slice().sort((a,b)=>b.base-a.base||a.id.localeCompare(b.id));
 const total=sum(sorted.filter(x=>x.base>0),x=>x.base);let cumulative=0;
 const ranked=sorted.map(x=>{if(x.base<=0)return {...x,group:'Sin base positiva',share:null,cumulative:null};const before=cumulative;cumulative+=x.base;return {...x,group:before<total*.8?'A':before<total*.95?'B':'C',share:pct(x.base,total),cumulative:pct(cumulative,total)};});
 return {total,ranked,groups:['A','B','C','Sin base positiva'].map(g=>{const a=ranked.filter(x=>x.group===g);return [g,a.length,sum(a,x=>x.base),sum(a,x=>x.margin)];})};
}
// No names or patient identifiers leave this function. A customer is site-local recorded patient.
export function customer53(sales,f,t){
 const earlier=new Set(sales.filter(s=>s.day<f&&s.patient).map(s=>s.patient)),current=new Map();let unassigned=0;
 for(const s of sales.filter(s=>within(s.day,f,t))){if(!s.patient){unassigned++;continue;}const prev=current.get(s.patient)||{count:0,gross:0};prev.count++;prev.gross+=s.total;current.set(s.patient,prev);}
 const segments=[['1 emisión',1,1],['2 emisiones',2,2],['3–5 emisiones',3,5],['6 o más',6,Infinity]].map(([label,min,max])=>{const a=[...current.values()].filter(x=>x.count>=min&&x.count<=max);return [label,a.length,sum(a,x=>x.count),sum(a,x=>x.gross)];});
 const returning=[...current.keys()].filter(k=>earlier.has(k)).length;
 return {customers:current.size,returning,first:current.size-returning,repeat:[...current.values()].filter(x=>x.count>=2).length,unassigned,segments};
}
function operational(s,d){
 const sales=all(s,'SELECT Fecha day,Paciente patient,Total total FROM sale WHERE Fecha<=?',d.t);
 const purchases=all(s,'SELECT Fecha day,Total total FROM purchase WHERE Fecha>=? AND Fecha<=?',d.previousFrom,d.t);
 const sn=all(s,"SELECT Fecha day,Total total FROM doc WHERE Documento='Nota de crédito' AND Fecha>=? AND Fecha<=?",d.previousFrom,d.t);
 const pn=all(s,'SELECT day,gross total FROM credit_note15 WHERE day>=? AND day<=?',d.previousFrom,d.t);
 const aggregate=(f,t)=>{const amt=a=>sum(a.filter(x=>within(x.day,f,t)),x=>x.total),refund=a=>sum(a.filter(x=>within(x.day,f,t)),x=>Math.abs(x.total));const sale=amt(sales),buy=amt(purchases),saleNotes=refund(sn),buyNotes=refund(pn);return [sale,saleNotes,sale-saleNotes,buy,buyNotes,buy-buyNotes];};
 return {current:aggregate(d.f,d.t),prior:aggregate(d.previousFrom,d.previousTo),customer:customer53(sales,d.f,d.t),aggregate};
}
export function commerce53(scoped,places,d){
 const sites=places.map(p=>({name:p.Sede,...operational(scoped(p.id),d)}));
 const totals=key=>Array.from({length:6},(_,i)=>sum(sites,x=>x[key][i])),a=totals('current'),b=totals('prior');
 const months=[];for(let m=d.f.slice(0,7);m<=d.t.slice(0,7);m=new Date(Date.UTC(+m.slice(0,4),+m.slice(5,7),1)).toISOString().slice(0,7)){
  const first=m+'-01',last=new Date(Date.UTC(+m.slice(0,4),+m.slice(5,7),0)).toISOString().slice(0,10),f=first<d.f?d.f:first,t=last>d.t?d.t:last;
  const values=sites.map(x=>x.aggregate(f,t));months.push([m,sum(values,x=>x[2]),sum(values,x=>x[5])]);
 }
 const labels=['Ventas emitidas','Notas de venta','Ventas netas operativas','Compras registradas','Notas de compra','Compras netas operativas'];
 const segments=sites.flatMap(x=>x.customer.segments.map(r=>[x.name,...r]));
 const customers=sum(sites,x=>x.customer.customers),repeat=sum(sites,x=>x.customer.repeat);
 return {title:'Inteligencia comercial por sede',kpis:[KPI(labels[2],a[2],'money',b[2]),KPI(labels[5],a[5],'money',b[5]),KPI('Pacientes-sede con emisiones',customers,'number'),KPI('Pacientes-sede con 2 o más emisiones',repeat,'number'),KPI('Frecuencia repetida (%)',pct(repeat,customers),'number')],notes:[
 'Importes operativos PEN registrados con impuestos cuando corresponda. Ventas y compras menos sus notas por fecha; comparar no equivale a utilidad, flujo de caja ni costo de ventas. Periodo previo de igual duración: '+d.previousFrom+' a '+d.previousTo+'.',
 'Frecuencia según documentos de venta emitidos, incluso si posteriormente se devuelven. Primera emisión observada según historial de la sede, no fecha de alta ni primera compra real. No se muestran identidades; fichas repetidas en sedes se cuentan por separado. No se usa información clínica. Las emisiones sin ficha se informan aparte. No es retención ni cohorte de compras no devueltas.',
 'Consulta de las sedes autorizadas de la empresa, sin consolidación legal. Evolución mensual limitada al intervalo seleccionado.'
 ],sections:[
 sec('Comparación del periodo',[C('Indicador'),M('Actual'),M('Anterior'),M('Diferencia'),N('Variación %')],labels.map((l,i)=>[l,a[i],b[i],a[i]-b[i],b[i]===0?null:Math.round((a[i]-b[i])/Math.abs(b[i])*10000)/100]),{label:0,values:[1,2]}),
 sec('Ventas y compras por sede',[C('Sede'),M('Ventas netas'),M('Compras netas'),M('Ventas previas'),M('Compras previas')],sites.map(x=>[x.name,x.current[2],x.current[5],x.prior[2],x.prior[5]]),{label:0,values:[1,2]}),
 sec('Evolución comercial mensual',[C('Mes'),M('Ventas netas'),M('Compras netas')],months,{label:0,values:[1,2],mode:'line'}),
 sec('Frecuencia e historial observado',[C('Sede'),N('Pacientes con emisión'),N('Primera observada'),N('Con historial previo'),N('2 o más emisiones'),N('Emisiones sin ficha')],sites.map(x=>[x.name,x.customer.customers,x.customer.first,x.customer.returning,x.customer.repeat,x.customer.unassigned]),{label:0,values:[2,3]}),
 sec('Distribución por frecuencia',[C('Sede'),C('Frecuencia'),N('Pacientes-sede'),N('Emisiones'),M('Importe emitido')],segments)
 ]};
}
export function movement53(products,last,from){
 return products.map(p=>{const day=last.get(p.id)||null;return [p.Nombre,p.SKU,p.Categoría,p.Stock,day,day?(day<from?'Última salida anterior al periodo':'Salida desde inicio del periodo'):'Sin salida gestionada observada'];});
}
