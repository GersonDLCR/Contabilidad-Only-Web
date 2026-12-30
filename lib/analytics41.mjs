// F3-16. Read-only analytics. All amounts are integer PEN cents unless specified.
import {movement53} from './bi53.mjs';
import {budgetExecution20} from './financial-statements.mjs';
const all=(s,q,...a)=>s.prepare(q).all(...a);
const sum=(rows,fn)=>rows.reduce((n,x)=>n+fn(x),0);
const inRange=(x,f,t)=>x>=f&&x<=t;
const C=(label,type='text')=>({label,type});
const M=label=>C(label+' (S/)','money'),N=label=>C(label,'number');
const sec=(title,columns,rows,chart)=>({title,columns,rows,...(chart?{chart}:{})});
const chart=(values,mode='bar',extra={})=>({label:0,values,mode,...extra});
const pct=(a,b)=>b?Math.round(a/b*10000)/100:null;
const avg=(a,b)=>b?Math.round(a/b):null;
const KPI=(label,value,type='money',previous)=>({label,value,type,...(previous===undefined?{}:{previous})});
const top=(rows,idx)=>rows.sort((a,b)=>b[idx]-a[idx]||String(a[0]).localeCompare(String(b[0])));
const bounded=(rows)=>rows.slice(0,1500);
const report=(title,kpis,notes,sections)=>({title,kpis,notes:[...notes,'Detalle por dimensión: hasta 1 500 filas ordenadas; los indicadores incluyen todos los registros. Gráficos de ranking: hasta 12 categorías.'],sections});
function monthKeys(f,t){const m=[];for(let d=f.slice(0,7);d<=t.slice(0,7);d=new Date(Date.UTC(+d.slice(0,4),+d.slice(5,7),1)).toISOString().slice(0,7))m.push(d);return m;}
function series(events,{f,t},key='day'){
 const daily=(Date.parse(t)-Date.parse(f))/86400000<35;
 const keys=daily?Array.from({length:(Date.parse(t)-Date.parse(f))/86400000+1},(_,i)=>new Date(Date.parse(f)+i*86400000).toISOString().slice(0,10)):monthKeys(f,t);
 const groups=new Map(keys.map(k=>[k,[k,0,0,0]]));
 for(const e of events)if(inRange(e[key],f,t)){const row=groups.get(daily?e[key]:e[key].slice(0,7));row[1]+=e.gross;row[2]+=e.refund;row[3]+=e.gross-e.refund;}
 return [...groups.values()];
}
function salesEvents(s,f,t){
 const rows=all(s,'SELECT id,Fecha,Vendedor,Total,Saldo,Estado,Documento FROM sale WHERE Fecha>=? AND Fecha<=?',f,t);
 const notes=all(s,"SELECT Fecha,Venta,Total FROM doc WHERE Documento='Nota de crédito' AND Fecha>=? AND Fecha<=?",f,t);
 const sellers=new Map(rows.map(r=>[r.id,r.Vendedor]));
 const others=all(s,'SELECT id,Vendedor FROM sale').map(r=>[r.id,r.Vendedor]);for(const [id,v] of others)sellers.set(id,v);
 return {rows,events:[...rows.map(r=>({day:r.Fecha,gross:r.Total,refund:0,who:r.Vendedor||'Sin vendedor'})),...notes.map(r=>({day:r.Fecha,gross:0,refund:Math.abs(r.Total),who:sellers.get(r.Venta)||'Sin vendedor'}))],notes};
}
function aggregate(events,f,t){const a=events.filter(e=>inRange(e.day,f,t));const gross=sum(a,e=>e.gross),refund=sum(a,e=>e.refund);return {gross,refund,net:gross-refund};}
function sales(s,d){
 const {f,t,previousFrom,previousTo}=d,{rows,events}=salesEvents(s,previousFrom,t),a=aggregate(events,f,t),p=aggregate(events,previousFrom,previousTo);
 const current=rows.filter(r=>inRange(r.Fecha,f,t)),prior=rows.filter(r=>inRange(r.Fecha,previousFrom,previousTo));
 const staff=new Map(all(s,'SELECT id,Nombre FROM staff').map(r=>[r.id,r.Nombre]));
 const grouped=new Map();for(const e of events.filter(e=>inRange(e.day,f,t))){const r=grouped.get(e.who)||[staff.get(e.who)||'Sin vendedor',0,0,0];r[1]+=e.gross;r[2]+=e.refund;r[3]+=e.gross-e.refund;grouped.set(e.who,r);}
 const docs=new Map();for(const r of current){const a=docs.get(r.Documento)||[r.Documento,0,0];a[1]++;a[2]+=r.Total;docs.set(r.Documento,a);}
 const comparison=[['Ventas emitidas',a.gross,p.gross],['Notas de crédito',a.refund,p.refund],['Ventas netas operativas',a.net,p.net]];
 return report('Ventas y desempeño comercial',[KPI('Ventas netas operativas',a.net,'money',p.net),KPI('Comprobantes de venta',current.length,'number',prior.length),KPI('Ticket medio emitido',avg(a.gross,current.length),'money',avg(p.gross,prior.length)),KPI('Notas de crédito',a.refund,'money',p.refund),KPI('Tasa de notas / emisión',pct(a.refund,a.gross),'number')],[
  'Importe operativo registrado en PEN, incluido impuesto cuando corresponda (no es ingreso neto contable). Notas por fecha de emisión y vendedor original; las ventas anteriores devueltas pueden generar netos negativos. Ticket medio = emitido / número de ventas. No identifica clientes ni muestra observaciones.',
  'Comparación con intervalo inmediatamente anterior de igual duración. Tasa de notas no es tasa de devolución de una cohorte; puede superar 100%.'
 ],[sec('Comparativo comercial',[C('Indicador'),M('Actual'),M('Anterior')],comparison,chart([1,2])),sec('Evolución de ventas',[C('Fecha'),M('Emitido'),M('Notas'),M('Neto')],series(events,d),chart([1,3],'line')),sec('Vendedores por ventas netas',[C('Vendedor'),M('Emitido'),M('Notas'),M('Neto')],bounded(top([...grouped.values()],3)),chart([3])),sec('Documentos emitidos',[C('Tipo'),N('Cantidad'),M('Emitido')],top([...docs.values()],2),chart([2]))]);
}
function purchaseEvents(s,f,t){
 const rows=all(s,'SELECT id,Proveedor,Fecha,Total,Saldo,Vence FROM purchase WHERE Fecha>=? AND Fecha<=?',f,t);
 const notes=all(s,'SELECT vendor,day,gross FROM credit_note15 WHERE day>=? AND day<=?',f,t);
 return {rows,events:[...rows.map(r=>({day:r.Fecha,gross:r.Total,refund:0,who:r.Proveedor})),...notes.map(r=>({day:r.day,gross:0,refund:r.gross,who:r.vendor}))]};
}
function buying(s,d,asof){
 const {f,t,previousFrom,previousTo}=d,{rows,events}=purchaseEvents(s,previousFrom,t),a=aggregate(events,f,t),p=aggregate(events,previousFrom,previousTo),current=rows.filter(r=>inRange(r.Fecha,f,t));
 const vendor=new Map(all(s,'SELECT id,Nombre FROM vendor').map(r=>[r.id,r.Nombre]));
 const grouped=new Map();for(const e of events.filter(e=>inRange(e.day,f,t))){const r=grouped.get(e.who)||[vendor.get(e.who)||'Proveedor sin nombre',0,0,0];r[1]+=e.gross;r[2]+=e.refund;r[3]+=e.gross-e.refund;grouped.set(e.who,r);}
 const balances=all(s,'SELECT Proveedor,Saldo,Vence FROM purchase WHERE Saldo>0');
 const payable=new Map();for(const x of balances){const r=payable.get(x.Proveedor)||[vendor.get(x.Proveedor)||'Proveedor sin nombre',0];r[1]+=x.Saldo;payable.set(x.Proveedor,r);}
 return report('Compras y proveedores',[KPI('Compras netas operativas',a.net,'money',p.net),KPI('Compras registradas',current.length,'number'),KPI('Notas de proveedor',a.refund,'money',p.refund),KPI('Saldo por pagar hoy',sum(balances,r=>r.Saldo))],['Compras por fecha de registro menos notas de crédito gestionadas por su fecha; valores brutos registrados PEN, no equivalentes a gasto del periodo. Saldo vigente al '+asof+' de compras (no incluye otras obligaciones).'],[sec('Evolución de compras',[C('Fecha'),M('Compras'),M('Notas'),M('Neto')],series(events,d),chart([1,3],'line')),sec('Compras por proveedor',[C('Proveedor'),M('Bruto'),M('Notas'),M('Neto')],bounded(top([...grouped.values()],3)),chart([3])),sec('Deudas vigentes por proveedor',[C('Proveedor'),M('Pendiente')],bounded(top([...payable.values()],1)),chart([1]))]);
}
function blockedLots(s,asof){const blocked=new Map(),holds=new Set(all(s,'SELECT product,warehouse,code,expiry FROM lot_hold26 WHERE released IS NULL').map(x=>JSON.stringify([x.product,x.warehouse,x.code,x.expiry])));for(const l of all(s,'SELECT product,warehouse,code,expiry,quantity FROM lot14 WHERE quantity>0'))if((l.expiry&&l.expiry<asof)||holds.has(JSON.stringify([l.product,l.warehouse,l.code,l.expiry])))blocked.set(l.product,(blocked.get(l.product)||0)+l.quantity);return blocked;}
function inventory(s,d,asof){
 const products=all(s,'SELECT id,Nombre,SKU,Categoría,Stock,Reserva,Mínimo,Costo FROM prod WHERE Categoría<>?','Servicio');
 const meta=new Map(all(s,'SELECT product,active,unit FROM catalog7').map(x=>[x.product,x]));
 const active=products.filter(p=>meta.get(p.id)?.active!==0);
 const sales=all(s,'SELECT id,Fecha FROM sale WHERE Fecha>=? AND Fecha<=?',d.f,d.t),ids=new Set(sales.map(x=>x.id));
 const lines=all(s,'SELECT sale,line,product,quantity,physical FROM sale_line17'),byLine=new Map(lines.map(l=>[l.sale+'|'+l.line,l]));
 const net=new Map();const acc=(id,n)=>net.set(id,(net.get(id)||0)+n);
 for(const l of lines)if(l.physical&&ids.has(l.sale))acc(l.product,l.quantity);
 const notes=all(s,'SELECT sale,line,quantity FROM sale_note17 WHERE day>=? AND day<=?',d.f,d.t);
 for(const n of notes){const l=byLine.get(n.sale+'|'+n.line);if(l?.physical)acc(l.product,-n.quantity);}
 const withNotes=new Set(all(s,'SELECT sale FROM sale_note17').map(x=>x.sale));
 const totalRefunds=new Set(all(s,"SELECT Venta FROM doc WHERE Documento='Nota de crédito' AND Fecha>=? AND Fecha<=?",d.f,d.t).filter(r=>!withNotes.has(r.Venta)).map(r=>r.Venta));
 for(const l of lines)if(l.physical&&totalRefunds.has(l.sale))acc(l.product,-l.quantity);
 const blocked=blockedLots(s,asof);const days=d.days,rows=active.map(p=>{const available=Math.max(0,p.Stock-p.Reserva-(blocked.get(p.id)||0)),units=net.get(p.id)||0;return [p.Nombre,p.SKU,p.Categoría,meta.get(p.id)?.unit||'Unidad',p.Stock,p.Reserva,available,p.Mínimo,units,units>0?Math.round(available*days/units):null,available===0?'No disponible':available<=p.Mínimo?'Reponer':units<=0?'Sin salida neta gestionada':'Disponible'];});
 const historic=new Map(all(s,'SELECT id,Fecha FROM sale WHERE Fecha<=?',asof).map(x=>[x.id,x.Fecha])),last=new Map();
 for(const l of lines){const date=historic.get(l.sale);if(l.physical&&date&&date>(last.get(l.product)||''))last.set(l.product,date);}
 const slow=movement53(active.filter(p=>p.Stock>0),last,d.f).filter(r=>!r[4]||r[4]<d.f).sort((a,b)=>(a[4]||'').localeCompare(b[4]||'')||a[1].localeCompare(b[1]));
 const alerts=rows.filter(r=>r[6]<=r[7]);const groups=new Map();for(const r of rows){const a=groups.get(r[2])||[r[2],0,0,0];a[1]++;if(r[6]<=r[7])a[2]++;if(r[6]===0)a[3]++;groups.set(r[2],a);}
 const lots=all(s,'SELECT product,expiry,quantity FROM lot14 WHERE quantity>0 AND expiry<>?','');const future=new Date(Date.parse(asof)+30*86400000).toISOString().slice(0,10);const names=new Map(products.map(x=>[x.id,x.Nombre]));
 const expiry=lots.filter(l=>l.expiry<=future).map(l=>[names.get(l.product)||l.product,l.expiry,l.quantity,l.expiry<asof?'Vencido':'Próximo (30 días)']);
 return report('Inventario y reposición',[KPI('SKU físicos activos',active.length,'number'),KPI('SKU en mínimo o menos',alerts.length,'number'),KPI('SKU sin disponible',rows.filter(r=>r[6]===0).length,'number'),KPI('SKU sin salida neta gestionada con stock',rows.filter(r=>r[4]>0&&r[8]<=0).length,'number'),KPI('Lotes vencidos o próximos',expiry.length,'number'),KPI('SKU con stock sin emisión física desde inicio',slow.length,'number')],['Existencias y reservas actuales al '+asof+'; disponible conservador = máximo de 0, stock menos reservas y lotes vencidos o en cuarentena (puede descontar solapamiento). Cobertura aproximada en días = disponible / salida neta diaria de líneas físicas PEN gestionadas; no es pronóstico ni rotación contable. No suma unidades heterogéneas; revisa unidad por SKU. Ventas sin líneas gestionadas no se incluyen.','Baja salida: SKU activos con stock actual y sin emisión física de venta gestionada entre el inicio seleccionado y hoy; no resta devoluciones ni mide rotación contable, transferencias o salidas históricas sin línea. Última emisión observada hasta hoy.'],[sec('Alertas por categoría',[C('Categoría'),N('SKU'),N('En mínimo'),N('Sin disponible')],top([...groups.values()],2),chart([2,3])),sec('Detalle y cobertura por SKU',[C('Producto'),C('SKU'),C('Categoría'),C('Unidad'),N('Stock'),N('Reserva'),N('Disponible estimado'),N('Mínimo'),N('Salida neta'),N('Cobertura días'),C('Situación')],bounded(rows.sort((a,b)=>a[6]-b[6]||a[0].localeCompare(b[0])))),sec('Vencimientos próximos o vencidos',[C('Producto'),C('Vencimiento'),N('Cantidad'),C('Situación')],bounded(expiry.sort((a,b)=>a[1].localeCompare(b[1])))),sec('Stock sin emisión reciente observada',[C('Producto'),C('SKU'),C('Categoría'),N('Stock actual'),C('Última emisión'),C('Situación')],bounded(slow))]);
}
function workforce(s,d,asof){
 const employees=new Map(all(s,'SELECT id,Nombre,Cargo FROM staff').map(r=>[r.id,r]));
 const months=monthKeys(d.f,d.t);
 const plans=all(s,'SELECT employee,period,state,snapshot,remaining FROM payroll21 WHERE period>=? AND period<=?',months[0],months.at(-1)).filter(x=>x.state!=='Borrador').map(p=>({...p,detail:JSON.parse(p.snapshot)}));
 const shifts=all(s,'SELECT employee,kind,scheduled,worked,late,extra FROM shifts21 WHERE day>=? AND day<=?',d.f,d.t);
 const by=new Map();const get=e=>{if(!by.has(e))by.set(e,[employees.get(e)?.Nombre||'Empleado sin ficha',employees.get(e)?.Cargo||'',0,0,0,0,0,0,0]);return by.get(e);};
 for(const p of plans){const r=get(p.employee);r[2]+=p.detail.gross;r[3]+=p.detail.net;r[4]+=p.remaining;r[5]+=p.detail.commission;}
 for(const a of shifts){const r=get(a.employee);r[6]+=a.worked;r[7]+=a.late;if(a.kind==='Ausencia')r[8]++;}
 const trend=months.map(m=>{const x=plans.filter(p=>p.period===m);return [m,sum(x,p=>p.detail.gross),sum(x,p=>p.detail.net),sum(x,p=>p.remaining)];});
 const costs=months.map(m=>{const x=plans.filter(p=>p.period===m);const gross=sum(x,p=>p.detail.gross),health=sum(x,p=>p.detail.health),cts=sum(x,p=>p.detail.cts),grat=sum(x,p=>p.detail.grat);return [m,gross,health,cts,grat,gross+health+cts+grat];});
 const seen=new Set(),goals=all(s,'SELECT employee,period,amount FROM goal21 WHERE period>=? AND period<=? ORDER BY id DESC',months[0],months.at(-1)).filter(x=>{const key=x.employee+'|'+x.period;if(seen.has(key))return false;seen.add(key);return true;});
 const earned=all(s,'SELECT employee,day,base,amount,sale FROM earned21'),earnedIndex=new Map(earned.map(e=>[e.sale,e]));
 const refunded=all(s,'SELECT sale,day,base,amount FROM refund21');
 const goalRows=goals.map(g=>{const a=earned.filter(e=>e.employee===g.employee&&e.day.startsWith(g.period)),r=refunded.filter(e=>earnedIndex.get(e.sale)?.employee===g.employee&&e.day.startsWith(g.period));const net=sum(a,e=>e.base)-sum(r,e=>e.base);return [employees.get(g.employee)?.Nombre||'Empleado',g.period,g.amount,net,pct(net,g.amount)];});
 return report('Personal y productividad',[KPI('Trabajadores con actividad',by.size,'number'),KPI('Bruto aprobado',sum(plans,p=>p.detail.gross)),KPI('Neto pendiente actual',sum(plans,p=>p.remaining)),KPI('Costo laboral provisionado (demo)',sum(plans,p=>p.detail.gross+p.detail.health+p.detail.cts+p.detail.grat)),KPI('Horas trabajadas registradas',Math.round(sum(shifts,x=>x.worked)/60*100)/100,'number'),KPI('Ausencias registradas',shifts.filter(x=>x.kind==='Ausencia').length,'number')],['Nómina aprobada de los meses que intersectan el intervalo; asistencia por día exacto. Saldos vigentes al '+asof+'. No se interpreta ausencia de fichajes como falta. Comisiones gestionadas PEN; metas por mes completo. Sin datos de contacto, documento, dirección ni salud.'],[sec('Evolución mensual de planilla',[C('Mes'),M('Bruto'),M('Neto'),M('Pendiente')],trend,chart([1,2],'line')),sec('Desempeño y nómina por empleado',[C('Empleado'),C('Cargo'),M('Bruto'),M('Neto'),M('Pendiente'),M('Comisión aprobada'),N('Min trabajados'),N('Min tardanza'),N('Ausencias')],bounded(top([...by.values()],2))),sec('Cumplimiento de metas gestionadas',[C('Empleado'),C('Mes'),M('Meta'),M('Ventas netas gestionadas'),N('Cumplimiento %')],bounded(top(goalRows,4)),chart([4])),sec('Composición del costo laboral',[C('Mes'),M('Bruto'),M('Salud empleador'),M('CTS provisionada'),M('Gratificación provisionada'),M('Costo total')],costs,chart([1,2,3,4],'line'))]);
}
function cashflow(s,d){
 const isCash=c=>['101','102','103','104','105','106','107'].some(x=>c.startsWith(x));
 const entries=all(s,'SELECT Fecha,Debe,Haber,Total FROM journal WHERE Fecha>=? AND Fecha<=?',d.previousFrom,d.t);
 const events=entries.filter(j=>isCash(j.Debe)!==isCash(j.Haber)).map(j=>({day:j.Fecha,gross:isCash(j.Debe)?j.Total:0,refund:isCash(j.Haber)?j.Total:0,account:isCash(j.Debe)?j.Haber:j.Debe}));
 const a=aggregate(events,d.f,d.t),p=aggregate(events,d.previousFrom,d.previousTo);
 const groups=new Map();for(const e of events.filter(e=>inRange(e.day,d.f,d.t))){const r=groups.get(e.account)||[e.account,0,0,0];r[1]+=e.gross;r[2]+=e.refund;r[3]+=e.gross-e.refund;groups.set(e.account,r);}
 return report('Movimientos monetarios contables',[KPI('Cargos a cuentas monetarias',a.gross,'money',p.gross),KPI('Abonos a cuentas monetarias',a.refund,'money',p.refund),KPI('Movimiento neto',a.net,'money',p.net)],['Movimientos del diario en cuentas 101 a 107 contra cuentas no monetarias; excluye transferencias internas entre esas cuentas. Incluye ajustes contables y diferencias de cambio si existen: no equivale a flujo efectivo NIIF ni a extracto bancario.'],[sec('Evolución de movimientos',[C('Fecha'),M('Cargos'),M('Abonos'),M('Neto')],series(events,d),chart([1,2,3],'line')),sec('Contrapartidas contables',[C('Cuenta'),M('Cargos'),M('Abonos'),M('Neto')],bounded(top([...groups.values()],1)),chart([1,2]))]);
}
function centers(s,d){
 const journal=all(s,'SELECT id,Fecha,Debe,Haber,Total FROM journal WHERE Fecha>=? AND Fecha<=?',d.f.slice(0,7)+'-01',new Date(Date.UTC(+d.t.slice(0,4),+d.t.slice(5,7),0)).toISOString().slice(0,10));
 const parts=new Map(all(s,'SELECT jid,book FROM parts4').map(x=>[x.jid,x.book]));
 const books=all(s,'SELECT id,reverse_of Revierte FROM books4'),assignments=all(s,'SELECT * FROM center_book20 ORDER BY id DESC'),budgets=all(s,'SELECT * FROM center_budget20 ORDER BY id DESC'),centers=all(s,'SELECT * FROM center20'),closing=all(s,'SELECT jid FROM parts4 WHERE book IN (SELECT id FROM books4 WHERE kind=?)','Cierre ejercicio20').map(x=>x.jid),splits=all(s,'SELECT * FROM center_split34 ORDER BY id DESC').map(x=>({...x,allocation:JSON.parse(x.allocation)}));
 const months=monthKeys(d.f,d.t),rows=[],unassigned=[];const j=journal.map(r=>({...r,Comprobante:parts.get(r.id)}));
 for(const m of months){const result=budgetExecution20(j,books,assignments,budgets,centers,closing,m,splits);for(const c of result.centers)rows.push([m,c.name,c.budget,c.used,c.available,c.budget===null?null:pct(c.used,c.budget)]);unassigned.push([m,result.unassigned]);}
 const configured=rows.filter(x=>x[2]!==null),group=new Map();for(const r of configured){const x=group.get(r[1])||[r[1],0,0];x[1]+=r[2];x[2]+=r[3];group.set(r[1],x);}
 return report('Presupuesto y centros de costos',[KPI('Presupuesto configurado',sum(configured,x=>x[2])),KPI('Gasto en centros presupuestados',sum(configured,x=>x[3])),KPI('Gasto sin centro',sum(unassigned,x=>x[1])),KPI('Centros-mes con exceso',configured.filter(x=>x[4]<0).length,'number')],['Meses completos que intersectan el rango. Gastos clase 6 con asignaciones y distribuciones vigentes, incluidas reversiones, excluyendo cierre anual. Presupuesto ausente se muestra —; no se asignan gastos indirectos arbitrariamente por producto.'],[sec('Presupuesto y ejecución comparable',[C('Centro'),M('Presupuesto'),M('Ejecutado')],bounded(top([...group.values()],2)),chart([1,2])),sec('Ejecución mensual por centro',[C('Mes'),C('Centro'),M('Presupuesto'),M('Ejecutado'),M('Disponible'),N('% ejecutado')],bounded(rows)),sec('Gasto sin asignar',[C('Mes'),M('Pendiente de clasificar')],unassigned,chart([1],'line'))]);
}
function service(s,d,asof){
 const appointments=all(s,'SELECT Fecha,Estado,Servicio FROM agenda WHERE Fecha>=? AND Fecha<=?',d.f,d.t),prescriptions=all(s,'SELECT Fecha FROM rx WHERE Fecha>=? AND Fecha<=?',d.f,d.t),jobs=all(s,'SELECT Fecha,Estado,id FROM lab WHERE Fecha>=? AND Fecha<=?',d.f,d.t),due=new Map(all(s,'SELECT id,due FROM job18').map(x=>[x.id,x.due]));
 const status=new Map();for(const a of appointments)status.set(a.Estado,(status.get(a.Estado)||0)+1);
 const types=new Map();for(const a of appointments)types.set(a.Servicio,(types.get(a.Servicio)||0)+1);
 const attended=appointments.filter(a=>a.Estado==='Atendida').length,overdue=jobs.filter(a=>a.Estado!=='Recibido'&&due.get(a.id)&&due.get(a.id)<asof).length;
 return report('Atención óptica y laboratorio',[KPI('Citas registradas',appointments.length,'number'),KPI('Citas atendidas',attended,'number'),KPI('Recetas registradas',prescriptions.length,'number'),KPI('Trabajos de laboratorio',jobs.length,'number'),KPI('Trabajos vencidos con fecha',overdue,'number')],['Citas, recetas y trabajos por fecha registrada; estados actuales de citas y trabajos al '+asof+'. No hay nombres de pacientes, diagnósticos ni graduaciones. Una persona puede tener varias atenciones.'],[sec('Citas por estado',[C('Estado'),N('Citas')],top([...status],1),chart([1])),sec('Demanda por servicio',[C('Servicio'),N('Citas')],bounded(top([...types],1)),chart([1])),sec('Evolución de atención',[C('Mes'),N('Citas'),N('Atendidas'),N('Recetas'),N('Trabajos')],monthKeys(d.f,d.t).map(m=>[m,appointments.filter(x=>x.Fecha.startsWith(m)).length,appointments.filter(x=>x.Fecha.startsWith(m)&&x.Estado==='Atendida').length,prescriptions.filter(x=>x.Fecha.startsWith(m)).length,jobs.filter(x=>x.Fecha.startsWith(m)).length]),chart([1,2,3,4],'line'))]);
}
export function analytics41(kind,scoped,selected,site,d,asof,financial,aging){
 const s=scoped(site);
 if(kind==='sales')return sales(s,d);
 if(kind==='buying')return buying(s,d,asof);
 if(kind==='inventory')return inventory(s,d,asof);
 if(kind==='workforce')return workforce(s,d,asof);
 if(kind==='cashflow')return cashflow(s,d);
 if(kind==='centers')return centers(s,d);
 if(kind==='service')return service(s,d,asof);
 if(kind==='overview'){
  const fin=financial(scoped,selected,d),cmp=fin.sections[0].rows;
  const overdue=selected.map(place=>{const db=scoped(place.id),get=kind=>sum(aging(db,kind,{},asof).sections[0].rows.slice(2,6),r=>r[2]);return [place.Sede,get('receivable'),get('payable')];});
  const rows=selected.map(place=>{const db=scoped(place.id),sale=salesEvents(db,d.previousFrom,d.t),buy=purchaseEvents(db,d.previousFrom,d.t);const sr=aggregate(sale.events,d.f,d.t),br=aggregate(buy.events,d.f,d.t);
   return [place.Sede,sr.net,br.net,all(db,"SELECT Saldo FROM sale WHERE Saldo>0 AND Estado<>'Devuelta'").reduce((n,r)=>n+r.Saldo,0),all(db,'SELECT Saldo FROM purchase WHERE Saldo>0').reduce((n,r)=>n+r.Saldo,0),all(db,"SELECT remaining FROM payroll21 WHERE state='Aprobada'").reduce((n,r)=>n+r.remaining,0),(()=>{const blocked=blockedLots(db,asof);return all(db,"SELECT id,Stock,Reserva,Mínimo FROM prod WHERE Categoría<>'Servicio' AND id NOT IN (SELECT product FROM catalog7 WHERE active=0)").filter(r=>Math.max(0,r.Stock-r.Reserva-(blocked.get(r.id)||0))<=r.Mínimo).length;})()];
  });
  return report('Panel gerencial — Óptica Mena',[KPI('Ventas netas contables',cmp[0][1],'money',cmp[0][2]),KPI('Margen bruto',cmp[2][1],'money',cmp[2][2]),KPI('Resultado contable',cmp[6][1],'money',cmp[6][2]),KPI('Margen bruto %',pct(cmp[2][1],cmp[0][1]),'number',pct(cmp[2][2],cmp[0][2])),KPI('Por cobrar vigente',sum(rows,x=>x[3])),KPI('Por pagar compras vigente',sum(rows,x=>x[4])),KPI('Cobranza vencida',sum(overdue,x=>x[1])),KPI('Compras vencidas',sum(overdue,x=>x[2])),KPI('Neto nómina pendiente',sum(rows,x=>x[5])),KPI('SKU-sede en mínimo',sum(rows,x=>x[6]),'number')],['Vista de gestión de las sedes autorizadas, sin consolidación legal. Ventas y márgenes contables proceden del diario; ventas/compras operativas incluyen impuestos cuando corresponde y notas por fecha, no son base de utilidad. Deudas, nóminas pendientes e inventario son saldos actuales al '+asof+'. Los SKU repetidos en dos sedes cuentan dos veces.'],[...fin.sections,sec('Operación y saldos por sede',[C('Sede'),M('Ventas operativas netas'),M('Compras operativas netas'),M('Por cobrar'),M('Por pagar compras'),M('Nómina pendiente'),N('SKU en mínimo')],rows,chart([1,2])),sec('Alertas por sede',[C('Sede'),M('Por cobrar'),M('Por pagar compras'),M('Nómina pendiente')],rows.map(x=>[x[0],x[3],x[4],x[5]]),chart([1,2,3])),sec('Morosidad actual por sede',[C('Sede'),M('Cobranza vencida'),M('Compras vencidas')],overdue,chart([1,2]))]);
 }
 throw Error('Indicador no disponible');
}
