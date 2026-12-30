// Reports on demand: scoped queries with explicit permission checks, no patient identifiers.
import {check} from './core.mjs';
import {abc53,commerce53} from './bi53.mjs';
import {analytics41} from './analytics41.mjs';
import {today} from './catalog.mjs';
const all=(s,q,...a)=>s.prepare(q).all(...a);
const day=x=>{check(typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x,'Fecha inválida');return x;};
const add=(x,n)=>new Date(Date.parse(x)+n*86400000).toISOString().slice(0,10);
const diff=(a,b)=>(Date.parse(a)-Date.parse(b))/86400000;
const C=(label,type='text')=>({label,type});
const section=(title,columns,rows,chart)=>({title,columns,rows,...(chart?{chart}:{})});
const money=C('Importe (S/)','money');
const number=C('Cantidad','number');
const has=(r,k,a='read')=>r[k]?.includes(a);
const inRange=(r,f,t)=>r.Fecha>=f&&r.Fecha<=t;
const range=(from,to)=>{const f=day(from),t=day(to),days=diff(t,f)+1;check(days>=1&&days<=366,'Selecciona un periodo de 1 a 366 días');return {f,t,days,previousFrom:add(f,-days),previousTo:add(f,-1)};};
const metrics=['Ventas netas','Costo de ventas','Margen bruto','Otros gastos (clase 6)','Otros ingresos (clase 7)','Resultado clase 8','Resultado contable'];
export function pnl(entries){
 let revenue=0,cost=0,otherExpense=0,otherIncome=0,eight=0;
 for(const j of entries)for(const [code,n] of [[j.Debe,j.Total],[j.Haber,-j.Total]]){
  if(code.startsWith('70'))revenue-=n;
  else if(code.startsWith('69'))cost+=n;
  else if(code.startsWith('6'))otherExpense+=n;
  else if(code.startsWith('7'))otherIncome-=n;
  else if(code.startsWith('8'))eight-=n;
 }
 return [revenue,cost,revenue-cost,otherExpense,otherIncome,eight,revenue-cost-otherExpense+otherIncome+eight];
}
const totalVectors=a=>metrics.map((_,i)=>a.reduce((n,b)=>n+b[i],0));
function financial(scoped,places,dates){
 const {f,t,previousFrom,previousTo}=dates,current=[],previous=[],sedeRows=[],trend=new Map();
 for(const place of places){
  const s=scoped(place.id);
  const close=new Set(all(s,'SELECT jid FROM parts4 WHERE book IN (SELECT id FROM books4 WHERE kind=?)','Cierre ejercicio20').map(x=>x.jid));
  const entries=all(s,'SELECT id,Fecha,Debe,Haber,Total FROM journal WHERE Fecha>=? AND Fecha<=?',previousFrom,t).filter(x=>!close.has(x.id));
  const active=entries.filter(j=>inRange(j,f,t)),now=pnl(active),past=pnl(entries.filter(j=>inRange(j,previousFrom,previousTo)));
  current.push(now);previous.push(past);sedeRows.push([place.Sede,...now]);
  for(const j of active){const m=j.Fecha.slice(0,7);if(!trend.has(m))trend.set(m,[]);trend.get(m).push(j);}
 }
 const a=totalVectors(current),b=totalVectors(previous);
 const shift=x=>{const y=+x.slice(0,4)-1,m=+x.slice(5,7),d=Math.min(+x.slice(8),new Date(Date.UTC(y,m,0)).getUTCDate());return new Date(Date.UTC(y,m-1,d)).toISOString().slice(0,10);};
 const yearFrom=shift(f),yearTo=shift(t),year=totalVectors(places.map(p=>{const s=scoped(p.id),close=new Set(all(s,'SELECT jid FROM parts4 WHERE book IN (SELECT id FROM books4 WHERE kind=?)','Cierre ejercicio20').map(x=>x.jid));return pnl(all(s,'SELECT id,Fecha,Debe,Haber,Total FROM journal WHERE Fecha>=? AND Fecha<=?',yearFrom,yearTo).filter(x=>!close.has(x.id)));}));
 // Percentage change over absolute baseline preserves the direction for losses.
 const comparison=metrics.map((name,i)=>[name,a[i],b[i],a[i]-b[i],b[i]===0?null:Math.round((a[i]-b[i])/Math.abs(b[i])*10000)/100]);
 const months=[];for(let m=f.slice(0,7);m<=t.slice(0,7);){const p=pnl(trend.get(m)||[]);months.push([m,p[0],p[2],p[6]]);m=new Date(Date.UTC(+m.slice(0,4),+m.slice(5,7),1)).toISOString().slice(0,7);}
 return {title:'Resultados comparativos',notes:['Periodo anterior de igual duración: '+previousFrom+' a '+previousTo+'.','Origen: libro diario; excluye asientos de cierre anual. Otros gastos incluye todos los gastos de clase 6 excepto clase 69; no supone distribución a productos. Sedes: operación individual; no es consolidación legal.','Variación porcentual sobre valor absoluto del periodo anterior; sin base se muestra —. Comparación interanual: '+yearFrom+' a '+yearTo+'.'],sections:[
 section('Comparación de resultados',[C('Indicador'),C('Actual (S/)','money'),C('Anterior (S/)','money'),C('Variación (S/)','money'),C('Variación (%)','number')],comparison,{label:0,values:[1,2]}),
 section('Rentabilidad por sede',[C('Sede'),...metrics.map(x=>C(x+' (S/)','money'))],[...sedeRows,['Total de sedes autorizadas',...a]],{label:0,values:[3,7],excludeLast:true}),
 section('Evolución mensual',[C('Mes'),C('Ventas netas (S/)','money'),C('Margen bruto (S/)','money'),C('Resultado (S/)','money')],months,{label:0,values:[1,3],mode:'line'}),
 section('Comparativo interanual',[C('Indicador'),C('Actual (S/)','money'),C('Año anterior (S/)','money'),C('Variación (S/)','money')],metrics.map((name,i)=>[name,a[i],year[i],a[i]-year[i]]),{label:0,values:[1,2]})
 ]};
}
const buckets=['Sin vencimiento','Por vencer / hoy','1–30 días','31–60 días','61–90 días','Más de 90 días'];
const bucket=(due,asof)=>{if(!due)return 0;const n=diff(asof,due);return n<=0?1:n<=30?2:n<=60?3:n<=90?4:5;};
function aging(s,kind,rights,asof){
 const detail=[],addRow=(type,id,due,amount)=>{if(amount>0)detail.push([type,id,due||'Sin fecha',buckets[bucket(due,asof)],amount]);};
 if(kind==='receivable'){
  const schedules=new Map();for(const r of all(s,'SELECT sale,seq,day,amount FROM installment17 ORDER BY sale,seq')){if(!schedules.has(r.sale))schedules.set(r.sale,[]);schedules.get(r.sale).push(r);}
  for(const sale of all(s,"SELECT id,Saldo FROM sale WHERE Saldo>0 AND Estado<>'Devuelta'")){
   const plan=schedules.get(sale.id)||[];let applied=plan.reduce((n,r)=>n+r.amount,0)-sale.Saldo,remaining=sale.Saldo;
   for(const p of plan){const paid=Math.min(p.amount,Math.max(0,applied));applied-=paid;const left=Math.min(remaining,p.amount-paid);addRow('Cliente',sale.id+' / cuota '+p.seq,p.day,left);remaining-=left;}
   addRow('Cliente',sale.id,'',remaining);
  }
 }else{
  const terms=new Map();for(const r of all(s,'SELECT purchase,seq,day,amount FROM terms28 ORDER BY purchase,seq')){if(!terms.has(r.purchase))terms.set(r.purchase,[]);terms.get(r.purchase).push(r);}
  for(const p of all(s,'SELECT id,Vence,Saldo FROM purchase WHERE Saldo>0')){const plan=terms.get(p.id)||[];if(!plan.length){addRow('Compra',p.id,p.Vence,p.Saldo);continue;}let applied=plan.reduce((n,r)=>n+r.amount,0)-p.Saldo,remaining=p.Saldo;for(const term of plan){const paid=Math.min(term.amount,Math.max(0,applied));applied-=paid;const left=Math.min(remaining,term.amount-paid);addRow('Compra',p.id+' / cuota '+term.seq,term.day,left);remaining-=left;}addRow('Compra',p.id,p.Vence,remaining);}
  // Only include cost-sensitive lab liabilities for users with ledger access, as in E18.
  if(has(rights,'journal'))for(const r of all(s,'SELECT id,due,remaining FROM bill18 WHERE remaining>0'))addRow('Laboratorio / garantía',r.id,r.due,r.remaining);
  if(has(rights,'expense'))for(const r of all(s,'SELECT id,Saldo FROM expense WHERE Saldo>0'))addRow('Gasto',r.id,'',r.Saldo);
 }
 const rows=buckets.map(b=>{const a=detail.filter(r=>r[3]===b);return [b,a.length,a.reduce((n,r)=>n+r[4],0)];});
 const total=rows.reduce((n,r)=>n+r[2],0);
 detail.sort((a,b)=>b[4]-a[4]||a[1].localeCompare(b[1]));
 // Full totals with explicit bounded document detail; no silent truncation.
 return {title:kind==='receivable'?'Antigüedad de cuentas por cobrar':'Antigüedad de cuentas por pagar',notes:['Saldo operativo vigente al '+asof+'; no reconstruye un saldo histórico. Vencidas desde el día siguiente a la fecha de pago pactada. Importe en PEN registrado, no revaluado.','Cuotas: imputación a vencimientos en orden de cuota conforme al cronograma. Sin fecha: documentos sin cronograma o exigibilidad registrada.','El resumen incluye todos los saldos autorizados; detalle limitado a los 1 500 mayores importes, sin nombres de pacientes ni proveedores.'+(detail.length>1500?' Se muestran 1 500 de '+detail.length+' registros.':'')],sections:[
 section('Tramos de vencimiento',[C('Antigüedad'),number,money],[...rows,['Total',detail.length,total]],{label:0,values:[2],excludeLast:true}),
 section('Detalle operativo',[C('Tipo'),C('Referencia'),C('Vencimiento'),C('Tramo'),money],detail.slice(0,1500))
 ]};
}
function clinical(s,{f,t}){
 const a=all(s,'SELECT day Fecha,followup FROM clinical6 WHERE day>=? AND day<=?',f,t);
 const m=new Map();for(const r of a)m.set(r.Fecha.slice(0,7),(m.get(r.Fecha.slice(0,7))||0)+1);
 const months=[];for(let x=f.slice(0,7);x<=t.slice(0,7);){months.push([x,m.get(x)||0]);x=new Date(Date.UTC(+x.slice(0,4),+x.slice(5,7),1)).toISOString().slice(0,7);}
 return {title:'Actividad clínica agregada',notes:['Atenciones registradas por fecha. No incluye diagnósticos, historias, recetas, identificaciones, nombres ni información individual. No equivale a pacientes únicos. Controles programados según campo de seguimiento, no confirma asistencia al control.'],sections:[section('Atenciones por mes',[C('Mes'),number],[...months,['Total',a.length]],{label:0,values:[1],excludeLast:true}),section('Seguimiento registrado',[C('Indicador'),number],[['Atenciones con control programado',a.filter(r=>r.followup).length],['Atenciones sin control programado',a.filter(r=>!r.followup).length]])]};
}
function lab(s,{f,t},asof,rights){
 const data=all(s,'SELECT id,Fecha,Estado FROM lab WHERE Fecha>=? AND Fecha<=?',f,t);
 const jobs=new Map(all(s,'SELECT id,due,round,directory FROM job18').map(r=>[r.id,r]));
 const quality=all(s,"SELECT ref,round,passed FROM quality18 WHERE kind='lab' AND day>=? AND day<=?",f,t);
 const directories=new Map(all(s,'SELECT id,name,type FROM directory18').map(x=>[x.id,x])),by=new Map();
 for(const r of data){const j=jobs.get(r.id),key=j?.directory??null,dir=directories.get(key);const row=by.get(key)||[dir?.name||'Sin laboratorio gestionado',dir?.type||'Sin registro',0,0,0,0];row[2]++;if(r.Estado==='Recibido')row[3]++;else if(j?.due&&j.due<asof)row[4]++;else if(!j?.due)row[5]++;by.set(key,row);}
 const qualityBy=new Map();for(const q of quality){const j=jobs.get(q.ref),key=j?.directory??null,dir=directories.get(key),row=qualityBy.get(key)||[dir?.name||'Sin laboratorio gestionado',0,0,0,null];row[1]++;row[q.passed===1?2:3]++;row[4]=Math.round(row[2]/row[1]*10000)/100;qualityBy.set(key,row);}
 const costs=new Map(),costSec=[];
 if(has(rights,'journal')){
  const acc=(ref,idx,amount)=>{const j=jobs.get(ref),key=j?.directory??null,dir=directories.get(key),row=costs.get(key)||[dir?.name||'Sin laboratorio gestionado',0,0,0];row[idx]+=amount;row[3]+=amount;costs.set(key,row);};
  for(const x of all(s,"SELECT ref,cost FROM material18 WHERE kind='lab' AND day>=? AND day<=?",f,t))acc(x.ref,1,x.cost);
  for(const x of all(s,"SELECT ref,amount FROM bill18 WHERE kind='lab' AND day>=? AND day<=?",f,t))acc(x.ref,2,x.amount);
  costSec.push(section('Costos registrados por laboratorio',[C('Laboratorio'),C('Materiales (S/)','money'),C('Externos (S/)','money'),C('Total (S/)','money')],[...costs.values()].sort((a,b)=>b[3]-a[3]),{label:0,values:[1,2]}));
 }
 const status=['Enviado','En fabricación','Observado','Recibido'];
 const rows=status.map(st=>[st,data.filter(r=>r.Estado===st).length]);
 const overdue=data.filter(r=>r.Estado!=='Recibido'&&jobs.get(r.id)?.due<asof).length;
 const pendingNoDate=data.filter(r=>r.Estado!=='Recibido'&&!jobs.get(r.id)?.due).length;
 return {title:'Actividad de laboratorio',notes:['Trabajos por fecha de registro y estado actual al '+asof+'. Vencimiento según fecha comprometida en trabajos gestionados; los históricos sin fecha se informan aparte.','Resultados del control de calidad registrados durante el periodo, no únicamente de los trabajos creados en él. Sin información clínica o personal. La distribución por laboratorio usa directorio y fecha comprometida actuales; no reconstruye fechas históricas de promesa ni cumplimiento puntual de entregas.',...(costSec.length?['Costos de materiales y facturas externas por fecha registrada, no solo de los trabajos creados en el periodo. No incluye mano de obra indirecta ni prorrateos; requiere libro diario.']:[])],sections:[
 section('Estado de trabajos',[C('Estado'),number],[...rows,['Total',data.length]],{label:0,values:[1],excludeLast:true}),
 section('Seguimiento',[C('Indicador'),number],[['Trabajos pendientes vencidos',overdue],['Pendientes sin fecha gestionada',pendingNoDate],['Controles aprobados',quality.filter(x=>x.passed===1).length],['Controles observados',quality.filter(x=>x.passed===0).length]]),section('Carga y vencimientos por laboratorio',[C('Laboratorio'),C('Tipo'),C('Trabajos','number'),C('Recibidos','number'),C('Vencidos pendientes','number'),C('Pendientes sin fecha','number')],[...by.values()].sort((a,b)=>b[2]-a[2]),{label:0,values:[2,3,4]}),section('Calidad por laboratorio',[C('Laboratorio'),C('Controles','number'),C('Aprobados','number'),C('Observados','number'),C('Aprobados %','number')],[...qualityBy.values()].sort((a,b)=>b[1]-a[1]),{label:0,values:[2,3]}),...costSec
 ]};
}
function products(s,{f,t}){
 const sales=new Map(all(s,'SELECT id,Fecha FROM sale').map(x=>[x.id,x.Fecha]));
 const products=all(s,'SELECT id,Nombre,Categoría FROM prod'),names=new Map(products.map(x=>[x.id,x.Nombre])),category=new Map(products.map(x=>[x.id,x.Categoría]));
 const lines=all(s,'SELECT sale,line,product,quantity,base,cost FROM sale_line17');
 const index=new Map(lines.map(l=>[l.sale+'|'+l.line,l]));
 const by=new Map(),managed=new Set(lines.map(x=>x.sale));
 const accumulate=(product,q,base,cost)=>{const row=by.get(product)||[names.get(product)||product,0,0,0,0];row[1]+=q;row[2]+=base;row[3]+=cost;row[4]=row[2]-row[3];by.set(product,row);};
 for(const l of lines)if(sales.get(l.sale)>=f&&sales.get(l.sale)<=t)accumulate(l.product,l.quantity,l.base,l.cost);
 for(const n of all(s,'SELECT sale,line,quantity,base,cost FROM sale_note17 WHERE day>=? AND day<=?',f,t)){const l=index.get(n.sale+'|'+n.line);if(l)accumulate(l.product,-n.quantity,-n.base,-n.cost);}
 // Legacy whole-sale refund of a managed sale: original lines reversed in the
 // document's period, only when there are no line-level notes for that sale.
 const lineNoteSales=new Set(all(s,'SELECT sale FROM sale_note17').map(x=>x.sale));
 const linesBySale=new Map();for(const l of lines){if(!linesBySale.has(l.sale))linesBySale.set(l.sale,[]);linesBySale.get(l.sale).push(l);}
 for(const n of all(s,"SELECT Venta FROM doc WHERE Documento='Nota de crédito' AND Fecha>=? AND Fecha<=?",f,t))if(!lineNoteSales.has(n.Venta))for(const l of linesBySale.get(n.Venta)||[])accumulate(l.product,-l.quantity,-l.base,-l.cost);
 const rows=[...by.values()].sort((a,b)=>b[4]-a[4]||a[0].localeCompare(b[0]));
 const total=[0,0,0,0];for(const r of rows)for(let i=1;i<5;i++)total[i-1]+=r[i];
 const excluded=[...sales].filter(([id,date])=>date>=f&&date<=t&&!managed.has(id)).length;
 const groups=new Map();for(const [id,r] of by){const c=category.get(id)||'Sin categoría',a=groups.get(c)||[c,0,0,0];a[1]+=r[2];a[2]+=r[3];a[3]+=r[4];groups.set(c,a);}
 const abc=abc53([...by].map(([id,r])=>({id,name:r[0],category:category.get(id)||'Sin categoría',base:r[2],margin:r[4]})));
 const kpis=[{label:'Base neta gestionada',value:total[1],type:'money'},{label:'Costo histórico neto',value:total[2],type:'money'},{label:'Margen bruto gestionado',value:total[3],type:'money'},{label:'Margen bruto %',value:total[1]>0?Math.round(total[3]/total[1]*10000)/100:null,type:'number'},{label:'Productos con margen negativo',value:rows.filter(r=>r[4]<0).length,type:'number'}];
 return {title:'Margen por producto gestionado',kpis,notes:['Ventas PEN con líneas congeladas F2-12 y notas de crédito por fecha de emisión. No incorpora ventas históricas/ USD sin líneas congeladas; ventas excluidas en el periodo: '+excluded+'.','Margen bruto: base sin IGV menos costo histórico. Netos negativos son posibles por devoluciones de ventas de meses anteriores; no incluye gastos indirectos.','ABC según base neta positiva sin IGV: A hasta alcanzar 80%, B hasta alcanzar 95%, C restante. La referencia que cruza un umbral permanece en el grupo inicial; netos cero/negativos se separan y no distorsionan porcentajes. No es una política automática de compra.','Detalle: máximo 1 500 productos por margen; el total contiene todos los productos.'+(rows.length>1500?' Se muestran 1 500 de '+rows.length+'.':'')],sections:[section('Margen por producto',[C('Producto'),C('Unidades netas','number'),C('Base (S/)','money'),C('Costo (S/)','money'),C('Margen (S/)','money')],[...rows.slice(0,1500),['Total',...total]],{label:0,values:[4],excludeLast:true}),section('Margen por categoría',[C('Categoría'),C('Base (S/)','money'),C('Costo (S/)','money'),C('Margen (S/)','money')],[...groups.values()].sort((a,b)=>b[3]-a[3]),{label:0,values:[3]}),section('Concentración ABC por base positiva',[C('Grupo'),number,C('Base (S/)','money'),C('Margen (S/)','money')],abc.groups,{label:0,values:[2]}),section('Ranking ABC de productos',[C('Producto'),C('Categoría'),C('Grupo'),C('Base (S/)','money'),C('Margen (S/)','money'),C('Participación %','number'),C('Acumulado %','number')],abc.ranked.slice(0,1500).map(x=>[x.name,x.category,x.group,x.base,x.margin,x.share,x.cumulative]))]};
}
import {reportRequirements} from "./report-types22.mjs";
export function buildReport22(scoped,places,site,rights,data){
 const kind=data.kind,format=data.format??'preview';
 check(Object.hasOwn(reportRequirements,kind)&&['preview','xlsx','pdf'].includes(format),'Reporte o formato inválido');
 const requirements=[...reportRequirements[kind]];
 if(kind==='laboratory'&&has(rights,'journal'))requirements.push('journal');
 if(kind==='payable'){if(has(rights,'journal'))requirements.push('journal');if(has(rights,'expense'))requirements.push('expense');}
 check(requirements.every(k=>has(rights,k)&& (format==='preview'||has(rights,k,'export'))),'Sin permisos para consultar o exportar este reporte');
 const current=places.find(p=>p.id===site);check(current,'Sede no autorizada');
 const selection=data.scope??'local';check(['local','company'].includes(selection),'Alcance inválido');
 if(selection==='company')check(['financial','overview','commerce53'].includes(kind)&&has(rights,'report','consolidate20'),'Sin permiso para consultar otras sedes');
 const selected=selection==='company'?places.filter(p=>p.company===current.company):[current];check(selected.length<=100,'Demasiadas sedes para una consulta; selecciona una sede');
 const asof=today(),agingKind=['receivable','payable'].includes(kind);
 const dates=agingKind?null:range(data.from,data.to);
 if(dates&&!['clinical','laboratory','service'].includes(kind))check(dates.t<=asof,'No se permiten fechas futuras para resultados contables');
 const s=scoped(site);
 let report;
 if(kind==='commerce53')report=commerce53(scoped,selected,dates);
 else if(kind==='financial')report=financial(scoped,selected,dates);
 else if(agingKind)report=aging(s,kind,rights,asof);
 else if(kind==='clinical')report=clinical(s,dates);
 else if(kind==='laboratory')report=lab(s,dates,asof,rights);
 else if(kind==='products')report=products(s,dates);
 else report=analytics41(kind,scoped,selected,site,dates,asof,financial,aging);
 return {...report,kind,company:current.Nombre,scope:selection==='company'?'Sedes autorizadas ('+selected.length+')':current.Sede,from:dates?.f??asof,to:dates?.t??asof,generated:asof,version:'F4-13',canExport:requirements.every(k=>has(rights,k,'export'))};
}
