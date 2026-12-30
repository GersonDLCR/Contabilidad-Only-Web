// F4-10 · Read-only controls; amounts are integer PEN cents, scoped to the current site.
const sum=(rows,key)=>rows.reduce((n,r)=>n+r[key],0);
const known=(rows,key)=>Array.isArray(rows)&&rows.every(r=>Number.isSafeInteger(r[key]));
const inRange=(j,from,to)=>(!from||j.Fecha>=from)&&(!to||j.Fecha<=to);
export function journalGroups50(journal,books=[],from='',to=''){
 const metadata=new Map(books.map(b=>[b.id,b])),reversals=new Map(),grouped=new Map();
 for(const b of books){if(b.Revierte&&b.Fecha&&(!to||b.Fecha<=to))reversals.set(b.Revierte,b.id);}
 for(const j of journal){
  if(!inRange(j,from,to))continue;
  const key=j.Comprobante?'book:'+j.Comprobante:'row:'+j.id;
  const b=metadata.get(j.Comprobante);
  if(!grouped.has(key))grouped.set(key,{key,id:j.Comprobante||j.id,book:b||null,day:j.Fecha,kind:b?.Tipo||(j.Comprobante?'Sin metadatos visibles':'Histórico sin comprobante'),source:b?.Origen||'',rows:[],total:0,status:b?.Revierte?'Reversión':reversals.has(j.Comprobante)?'Revertido al corte':b?'Contabilizado':'Sin estado verificable',reversal:reversals.get(j.Comprobante)||null});
  const g=grouped.get(key);g.rows.push(j);g.total+=j.Total;
 }
 return [...grouped.values()].sort((a,b)=>b.day.localeCompare(a.day));
}
export function trialControls50(journal,chart,from='',to=''){
 const map=new Map(),catalog=new Set(chart.map(c=>c.Código));
 for(const j of journal){
  if(to&&j.Fecha>to)continue;
  for(const [code,sign] of [[j.Debe,1],[j.Haber,-1]]){
   if(!map.has(code))map.set(code,{code,opening:0,debit:0,credit:0});
   const r=map.get(code);
   if(from&&j.Fecha<from)r.opening+=sign*j.Total;
   else r[sign===1?'debit':'credit']+=j.Total;
  }
 }
 const rows=[...map.values()].map(r=>({...r,closing:r.opening+r.debit-r.credit,known:catalog.has(r.code)}));
 const groups=[["Financiera",r=>!/^[09]/.test(r.code)],["Orden",r=>r.code.startsWith('0')],["Analítica",r=>r.code.startsWith('9')]].map(([label,where])=>{
  const part=rows.filter(where);return {label,count:part.length,opening:sum(part,'opening'),debit:sum(part,'debit'),credit:sum(part,'credit'),closing:sum(part,'closing')};
 });
 return {groups,rows,unknown:rows.filter(r=>!r.known).map(r=>r.code),opening:sum(rows,'opening'),debit:sum(rows,'debit'),credit:sum(rows,'credit'),closing:sum(rows,'closing')};
}
export function accountingView50(d,rights){
 const can=k=>rights[k]?.includes('read');
 if(!can('journal')||!can('review'))return;
 const full=code=>d.journal.reduce((n,j)=>n+(j.Debe===code?j.Total:0)-(j.Haber===code?j.Total:0),0);
 const check=(code,Concepto,parts,enabled,sign,detail)=>{
  const Contable=sign*full(code),valid=enabled&&parts.every(([rows,key])=>known(rows,key));
  const Auxiliar=valid?parts.reduce((n,[rows,key])=>n+sum(rows,key),0):null;
  return {id:code,Concepto,Auxiliar,Contable,Diferencia:valid?Auxiliar-Contable:null,Estado:!valid?'No evaluable':Auxiliar===Contable?'Conforme':'Revisar',detail};
 };
 const stock=(d.prod||[]).filter(p=>p.Categoría!=='Servicio').map(p=>({value:Number.isSafeInteger(p.Costo)&&Number.isFinite(p.Stock)?p.Costo*p.Stock:null}));
 d.ControlContable50=[
  check('121','Clientes · 121',[[d.sale,'Saldo']],can('sale'),1,'Saldo de ventas registrado en PEN.'),
  check('122','Anticipos de clientes · 122',[[d.CreditosCliente17,'available']],can('sale'),-1,'Créditos disponibles de clientes.'),
  check('421','Proveedores · 421',[[d.purchase,'Saldo'],[d.FacturasLab18,'remaining']],can('purchase')&&(can('treasury')||can('due')),-1,'Compras y facturas de laboratorio; requiere acceso a ambos auxiliares.'),
  check('422','Anticipos a proveedores · 422',[[d.CreditosProveedor,'available']],can('purchase'),1,'Créditos disponibles de proveedores.'),
  check('201','Inventario · 201',[[stock,'value']],can('stock')&&can('prod'),1,'Existencias actuales por costo registrado; excluye servicios.'),
  check('4654','Activos por pagar · 4654',[[d.ActivosAlta35,'remaining']],can('asset'),-1,'Importe pendiente de adquisiciones de activos.')
 ];
}
export function financialKPIs50(s,journal,prior,from,to,closing=[]){
 const total=(rows,group)=>rows.filter(r=>r.group===group).reduce((n,r)=>n+r.amount,0);
 const a=total(s.assets,'AC'),p=total(s.liabilities,'PC');
 // Reclassify advances only from their current groups, consistent with the management presentation.
 const customer=s.assets.find(r=>r.code==='122'&&r.group==='AC'&&r.amount<0);
 const supplier=s.liabilities.find(r=>r.code==='422'&&r.group==='PC'&&r.amount<0);
 const adjustment=-(customer?.amount||0)-(supplier?.amount||0),ac=a+adjustment,pc=p+adjustment;
 const revenue=total(s.result,'V'),gross=revenue+total(s.result,'CV');
 const ratio=(n,d)=>d>0?n/d:null,ids=new Set(closing);
 return {ac,pc,working:ac-pc,current:ratio(ac,pc),revenue,gross,grossMargin:ratio(gross,revenue),netMargin:ratio(s.resultTotal,revenue),activity:journal.filter(j=>inRange(j,from,to)&&!ids.has(j.id)).length,priorActivity:prior?journal.filter(j=>inRange(j,prior.from,prior.to)&&!ids.has(j.id)).length:null};
}
