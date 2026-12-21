// Unified notification inbox. Operational alerts are projected from current sources;
// read/snooze/claim metadata is independent from the accounting records.
import {createHash} from 'node:crypto';
import {check} from './core.mjs';
import {today} from './catalog.mjs';
const all=(s,q,...a)=>s.prepare(q).all(...a),get=(s,q,...a)=>s.prepare(q).get(...a),put=(s,q,...a)=>s.prepare(q).run(...a);
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const addDays=(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10);
const dayDiff=(a,b)=>Math.round((Date.parse(a)-Date.parse(b))/86400000);
const has=(r,...keys)=>keys.every(k=>r[k]?.includes('read'));
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(Date.parse(x)).toISOString().slice(0,10)===x;
const endMonth=m=>new Date(Date.UTC(+m.slice(0,4),+m.slice(5,7),0)).toISOString().slice(0,10);
const severityRank={Crítica:0,Alta:1,Media:2,Baja:3};
const urgent=x=>x.priority==='Crítica'||x.priority==='Alta';
export const categories41={
 inventory:{label:'Inventario',area:'Inventario y compras',requires:['prod','stock']},
 receivable:{label:'Cobranza',area:'Ventas y cobranza',requires:['sale','due']},
 payable:{label:'Proveedores',area:'Contabilidad',requires:['purchase','due']},
 reservation:{label:'Reservas',area:'Ventas',requires:['reserve']},
 quote:{label:'Cotizaciones',area:'Ventas',requires:['quote']},
 appointment:{label:'Citas',area:'Atención óptica',requires:['agenda']},
 followup:{label:'Controles visuales',area:'Optometría',requires:['clinical']},
 delivery:{label:'Entregas',area:'Atención óptica',requires:['order']},
 lab:{label:'Laboratorio',area:'Laboratorio',requires:['lab']},
 warranty:{label:'Garantías',area:'Posventa',requires:['warranty']},
 fiscal:{label:'Tributación',area:'Contabilidad tributaria',requires:['sire']},
 payroll:{label:'Planillas',area:'Contabilidad y personal',requires:['commission','staff']},
 contracts:{label:'Contratos',area:'Personal',requires:['staff'],permission:['staff','managePersonnel']},
 cash:{label:'Caja',area:'Tesorería',requires:['cash']},
 asset:{label:'Activos',area:'Contabilidad',requires:['asset','journal']},
 count:{label:'Conteos pendientes',area:'Inventario',requires:['stock','prod'],permission:['stock','approveCount']}
};
export function allowedCategory41(rights,k){
 const c=Object.hasOwn(categories41,k)?categories41[k]:null;return !!c&&has(rights,...c.requires)&&(!c.permission||rights[c.permission[0]]?.includes(c.permission[1]));
}
export function installNotifications41(sql){
 sql.exec(`
 CREATE TABLE notification_rule41(site INTEGER PRIMARY KEY REFERENCES sites(id),window INTEGER NOT NULL CHECK(window BETWEEN 1 AND 90),stock_days INTEGER NOT NULL CHECK(stock_days BETWEEN 1 AND 180),review_days INTEGER NOT NULL CHECK(review_days BETWEEN 1 AND 90),actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT;
 CREATE TABLE notification_pref41(uid TEXT NOT NULL REFERENCES user(id),site INTEGER NOT NULL REFERENCES sites(id),category TEXT NOT NULL,muted INTEGER NOT NULL CHECK(muted IN(0,1)),PRIMARY KEY(uid,site,category)) WITHOUT ROWID, STRICT;
 CREATE TABLE notification_read41(uid TEXT NOT NULL REFERENCES user(id),site INTEGER NOT NULL REFERENCES sites(id),ref TEXT NOT NULL CHECK(length(ref)=64),fingerprint TEXT NOT NULL CHECK(length(fingerprint)=64),seen INTEGER NOT NULL CHECK(seen IN(0,1)),snooze TEXT NOT NULL,draft INTEGER NOT NULL CHECK(draft IN(0,1)),stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(uid,site,ref)) WITHOUT ROWID, STRICT;
 CREATE TABLE notification_claim41(site INTEGER NOT NULL REFERENCES sites(id),ref TEXT NOT NULL CHECK(length(ref)=64),fingerprint TEXT NOT NULL CHECK(length(fingerprint)=64),uid TEXT NOT NULL REFERENCES user(id),stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(site,ref)) WITHOUT ROWID, STRICT;
 `);
}
function rules(sql,site){return get(sql,'SELECT window,stock_days,review_days FROM notification_rule41 WHERE site=?',site)||{window:7,stock_days:30,review_days:7};}
function build(s,rights,asof,rule){
 const rows=[],allowed=k=>allowedCategory41(rights,k);
 const add=(category,kind,ref,title,module,due='',amount=null,priority='Media',facts=[],draft=false)=>{
  const stable=hash([category,kind,ref]),fingerprint=hash([stable,due,amount,priority,...facts]);
  rows.push({id:stable,fingerprint,category,kind,ref:String(ref),title,module,due,amount,priority,area:categories41[category].area,draftAvailable:draft});
 };
 const dateAlert=(cat,kind,ref,title,module,due,amount=null,window=rule.window,draft=false,facts=[])=>{
  if(!date(due)||due>addDays(asof,window))return;
  const n=dayDiff(due,asof),p=n<0?'Alta':n===0?'Alta':n<=2?'Media':'Baja';
  add(cat,kind,ref,title,module,due,amount,p,facts,draft);
 };
 if(allowed('inventory')){
  const meta=new Map(all(s,'SELECT product,active FROM catalog7').map(x=>[x.product,x.active]));
  const products=all(s,"SELECT id,Nombre,SKU,Stock,Reserva,Mínimo,Vencimiento,Lote FROM prod WHERE Categoría<>'Servicio'").filter(p=>meta.get(p.id)!==0);
  const index=new Map(products.map(p=>[p.id,p])),maximum=new Map(all(s,'SELECT product,maximum FROM max14').map(x=>[x.product,x.maximum]));
  const lots=all(s,'SELECT product,warehouse,code,expiry,quantity FROM lot14 WHERE quantity>0');
  const holds=new Set(all(s,'SELECT product,warehouse,code,expiry FROM lot_hold26 WHERE released IS NULL').map(l=>JSON.stringify([l.product,l.warehouse,l.code,l.expiry])));
  const known=new Set(lots.map(l=>JSON.stringify([l.product,l.code,l.expiry])));
  const blocked=new Map();for(const l of lots){if(!index.has(l.product))continue;
   const held=holds.has(JSON.stringify([l.product,l.warehouse,l.code,l.expiry])),expired=date(l.expiry)&&l.expiry<asof;
   if(held||expired)blocked.set(l.product,(blocked.get(l.product)||0)+l.quantity);
   const ref=[l.product,l.warehouse,l.code,l.expiry];
   if(date(l.expiry)&&l.expiry<=addDays(asof,rule.stock_days))add('inventory','lot-expiry',JSON.stringify(ref),'Lote '+l.code+' · '+index.get(l.product).Nombre+' ('+l.quantity+' und.)','stock',l.expiry,null,expired?'Crítica':l.expiry===asof?'Alta':'Media',[l.quantity]);
   if(held)add('inventory','quarantine',JSON.stringify(ref),'Lote en cuarentena · '+index.get(l.product).Nombre+' · '+l.code,'stock','',null,'Alta',[l.quantity]);
  }
  for(const p of products){
   const available=Math.max(0,p.Stock-p.Reserva-(blocked.get(p.id)||0));
   if(available<=p.Mínimo)add('inventory','minimum',p.id,p.Nombre+' · disponible estimado '+available+' / mínimo '+p.Mínimo,'stock','',null,available===0?'Alta':'Media',[available,p.Mínimo]);
   if(maximum.get(p.id)>0&&p.Stock>maximum.get(p.id))add('inventory','maximum',p.id,p.Nombre+' · stock '+p.Stock+' supera máximo '+maximum.get(p.id),'stock','',null,'Media',[p.Stock,maximum.get(p.id)]);
   if(p.Vencimiento&&date(p.Vencimiento)&&p.Vencimiento<=addDays(asof,rule.stock_days)&&!known.has(JSON.stringify([p.id,p.Lote,p.Vencimiento])))dateAlert('inventory','catalog-expiry',p.id,'Revisar vencimiento indicado en ficha · '+p.Nombre,'stock',p.Vencimiento,null,rule.stock_days);
  }
  const warehouses=new Map(all(s,'SELECT id,Nombre FROM warehouse').map(w=>[w.id,w.Nombre]));
  const physical=new Map(all(s,'SELECT producto,almacen,cantidad FROM existencias').map(r=>[r.producto+'|'+r.almacen,r.cantidad])),seen=new Set();
  for(const r of all(s,'SELECT product,warehouse,minimum,maximum FROM reorder26 WHERE revoked IS NULL AND start<=? AND finish>=? ORDER BY id DESC',asof,asof)){
   const key=r.product+'|'+r.warehouse;if(seen.has(key)||!index.has(r.product))continue;seen.add(key);
   const units=physical.get(key)||0,where=warehouses.get(r.warehouse)||'Almacén',name=index.get(r.product).Nombre;
   if(units<=r.minimum)add('inventory','warehouse-min',key,name+' · '+where+' · existencia física '+units+' / mínimo '+r.minimum,'stock','',null,units===0?'Alta':'Media',[units,r.minimum]);
   if(r.maximum>0&&units>r.maximum)add('inventory','warehouse-max',key,name+' · '+where+' · existencia física '+units+' / máximo '+r.maximum,'stock','',null,'Media',[units,r.maximum]);
  }
 }
 function aging(kind,planTable,column,query,module,category){
  const plans=new Map();for(const p of all(s,'SELECT '+column+' ref,seq,day,amount FROM '+planTable+' ORDER BY '+column+',seq')){if(!plans.has(p.ref))plans.set(p.ref,[]);plans.get(p.ref).push(p);}
  for(const x of all(s,query)){
   const list=plans.get(x.id)||[];let paid=list.reduce((n,p)=>n+p.amount,0)-x.Saldo,left=x.Saldo;
   for(const p of list){const applied=Math.min(p.amount,Math.max(0,paid));paid-=applied;const balance=Math.min(left,p.amount-applied);left-=balance;if(balance>0)dateAlert(category,kind+'-installment',x.id+'/'+p.seq,(category==='receivable'?'Cobrar':'Pagar')+' cuota '+p.seq+' · '+x.id,module,p.day,balance,rule.window,category==='receivable');}
   if(left>0){if(x.Vence)dateAlert(category,kind,x.id,(category==='receivable'?'Cobrar':'Pagar')+' saldo · '+x.id,module,x.Vence,left,rule.window,category==='receivable');else add(category,kind,x.id,'Saldo sin vencimiento pactado · '+x.id,module,'',left,'Media',[],category==='receivable');}
  }
 }
 if(allowed('receivable'))aging('sale','installment17','sale',"SELECT id,Saldo FROM sale WHERE Saldo>0 AND Estado<>'Devuelta'",'sale','receivable');
 if(allowed('payable'))aging('purchase','terms28','purchase','SELECT id,Saldo,Vence FROM purchase WHERE Saldo>0','purchase','payable');
 if(allowed('reservation'))for(const x of all(s,"SELECT id,Vence,Cantidad FROM reserve WHERE Estado='Reservada'"))dateAlert('reservation','reservation',x.id,'Reserva activa próxima a vencer · '+x.id,'reserve',x.Vence,null,rule.window,false,[x.Cantidad]);
 if(allowed('quote'))for(const x of all(s,"SELECT id,Vigencia FROM quote WHERE Estado='Vigente'"))dateAlert('quote','validity',x.id,'Cotización vigente por revisar · '+x.id,'quote',x.Vigencia);
 if(allowed('appointment'))for(const x of all(s,"SELECT id,Fecha,Hora,Estado FROM agenda WHERE Estado IN ('Programada','Confirmada','En sala')"))dateAlert('appointment','appointment',x.id,'Cita '+x.Estado.toLowerCase()+' · '+x.Hora+' · '+x.id,'agenda',x.Fecha,null,rule.window,true,[x.Estado,x.Hora]);
 if(allowed('followup'))for(const x of all(s,'SELECT id,followup FROM clinical6 WHERE followup<>?',''))dateAlert('followup','control',x.id,'Revisar control visual programado · '+x.id,'clinical',x.followup,null,rule.window,true);
 if(allowed('delivery'))for(const x of all(s,"SELECT id,Entrega,Estado FROM \"order\" WHERE Estado<>'Entregada'"))dateAlert('delivery','delivery',x.id,(x.Estado==='Lista'?'Entrega lista':'Entrega pendiente')+' · '+x.id,'order',x.Entrega,null,rule.window,true,[x.Estado]);
 if(allowed('lab')){
  const jobs=new Map(all(s,'SELECT id,due,round FROM job18').map(x=>[x.id,x]));
  for(const x of all(s,"SELECT id,Fecha,Estado FROM lab WHERE Estado<>'Recibido'")){
   const j=jobs.get(x.id);if(j?.due)dateAlert('lab','job',x.id,'Trabajo '+x.Estado.toLowerCase()+' · '+x.id,'lab',j.due,null,rule.window,false,[x.Estado,j.round]);
   else if(dayDiff(asof,x.Fecha)>=rule.review_days)add('lab','no-date',x.id,'Trabajo pendiente sin compromiso gestionado · '+x.id,'lab','',null,'Media',[x.Estado,x.Fecha]);
  }
 }
 if(allowed('warranty'))for(const x of all(s,"SELECT id,Fecha,Estado FROM warranty WHERE Estado<>'Resuelta'")){
  const due=addDays(x.Fecha,rule.review_days);dateAlert('warranty','review',x.id,'Revisión interna de garantía · '+x.id,'warranty',due,null,rule.window,true,[x.Estado]);
 }
 if(allowed('fiscal'))for(const x of all(s,"SELECT id,kind,period,due FROM obligation19 WHERE state='Pendiente'"))dateAlert('fiscal','obligation',String(x.id),'Obligación registrada: '+x.kind+' · '+x.period,'sire',x.due);
 if(allowed('contracts'))for(const x of all(s,'SELECT id,employee,end FROM contract21 WHERE end>=?',asof))dateAlert('contracts','end',x.id,'Contrato próximo a finalizar · '+x.id,'staff',x.end);
 if(allowed('payroll')){
  const remits=new Map();for(const x of all(s,'SELECT payroll,account,amount FROM labor_remit40'))remits.set(x.payroll+'|'+x.account,(remits.get(x.payroll+'|'+x.account)||0)+x.amount);
  for(const x of all(s,"SELECT id,period,state,snapshot,remaining FROM payroll21")){
   const a=JSON.parse(x.snapshot),end=endMonth(x.period);
   if(x.state==='Borrador'&&end<asof)add('payroll','draft',x.id,'Planilla de mes terminado pendiente de aprobación · '+x.period,'commission','',null,'Media',[x.state,x.period]);
   if(x.state==='Aprobada'&&x.remaining>0)add('payroll','pay',x.id,'Neto de planilla pendiente · '+x.period,'commission','',x.remaining,'Alta',[x.period]);
   if(x.state!=='Borrador'){
    const amount=[['40321','health'],['40322','pension'],['40323','deduction'],['41521','cts'],['41522','grat']].reduce((n,[account,key])=>n+Math.max(0,(a[key]||0)-(remits.get(x.id+'|'+account)||0)),0);
    if(amount>0)add('payroll','remit',x.id,'Obligaciones laborales provisionadas pendientes · '+x.period,'commission','',amount,'Media',[x.period]);
   }
  }
 }
 if(allowed('cash')){
  const reviewed=new Set(all(s,'SELECT turn FROM cash_investigation31').map(x=>x.turn));
  for(const x of all(s,'SELECT id,Fecha,Estado,Diferencia FROM cash')){
   if(x.Estado==='Abierto'&&x.Fecha<asof)add('cash','open',x.id,'Turno de caja anterior sin cierre · '+x.id,'cash',x.Fecha,null,'Alta');
   if(x.Estado!=='Abierto'&&x.Diferencia&&!reviewed.has(x.id))add('cash','difference',x.id,'Diferencia de caja sin investigación registrada · '+x.id,'cash',x.Fecha,Math.abs(x.Diferencia),'Alta');
  }
 }
 if(allowed('asset'))for(const x of all(s,'SELECT asset,due,remaining FROM asset_acq35 WHERE remaining>0'))dateAlert('asset','asset-pay',x.asset,'Obligación por adquisición de activo · '+x.asset,'asset',x.due,x.remaining);
 if(allowed('count'))for(const x of all(s,"SELECT id,day FROM count_session26 WHERE state='Pendiente'"))add('count','count-review',x.id,'Conteo físico pendiente de aprobación · '+x.id,'stock',x.day,null,'Media');
 return rows.sort((a,b)=>severityRank[a.priority]-severityRank[b.priority]||(a.due||'9999').localeCompare(b.due||'9999')||a.title.localeCompare(b.title)||a.id.localeCompare(b.id));
}
function inbox(sql,s,site,user,rights,activeOwner){
 const asof=today(),rule=rules(sql,site),category=Object.entries(categories41).filter(([k])=>allowedCategory41(rights,k)).map(([k,v])=>({key:k,label:v.label,area:v.area}));
 const prefs=new Set(all(sql,'SELECT category FROM notification_pref41 WHERE uid=? AND site=? AND muted=1',user.id,site).map(x=>x.category));
 const receipts=new Map(all(sql,'SELECT * FROM notification_read41 WHERE uid=? AND site=?',user.id,site).map(x=>[x.ref,x]));
 const claims=new Map(all(sql,'SELECT * FROM notification_claim41 WHERE site=?',site).map(x=>[x.ref,x]));
 const rows=build(s,rights,asof,rule).map(a=>{
  const rec=receipts.get(a.id),r=rec?.fingerprint===a.fingerprint?rec:null,claim=claims.get(a.id);
  const owner=claim?.fingerprint===a.fingerprint?activeOwner(claim.uid,a.category):null;
  return {...a,read:!!r?.seen,snooze:!urgent(a)&&r?.snooze>asof?r.snooze:'',muted:!urgent(a)&&prefs.has(a.category),claimed:owner?{name:owner,mine:claim.uid===user.id}:null,draft:!!r?.draft};
 });
 const visible=rows.filter(x=>!x.snooze&&!x.muted),summary={total:rows.length,unread:visible.filter(x=>!x.read).length,urgent:rows.filter(urgent).length,snoozed:rows.filter(x=>x.snooze).length,muted:rows.filter(x=>x.muted).length};
 // A stable ordered cap for the interactive payload; full counts and explicit page controls.
 return {asof,rule,category:category.map(c=>({...c,muted:prefs.has(c.key)})),rows,summary,canConfigure:user.Rol==='Administrador'};
}
export function notifications41(sql,s,site,user,rights,data,activeOwner,record){
 check(user.Rol!=='Contador físico','Centro de notificaciones no disponible para conteo ciego');
 const action=data.action||'list',current=inbox(sql,s,site,user,rights,activeOwner),index=new Map(current.rows.map(x=>[x.id,x])),find=(v)=>{
  check(v&&typeof v.id==='string'&&typeof v.fingerprint==='string','Alerta inválida');
  const row=index.get(v.id);check(row&&row.fingerprint===v.fingerprint,'La alerta cambió o dejó de estar disponible. Actualiza el centro.');return row;
 };
 const setReceipt=(a,change)=>{
  const old=get(sql,'SELECT * FROM notification_read41 WHERE uid=? AND site=? AND ref=?',user.id,site,a.id);
  const prior=old?.fingerprint===a.fingerprint?old:{seen:0,snooze:'',draft:0};
  const next={...prior,...change};put(sql,'INSERT INTO notification_read41(uid,site,ref,fingerprint,seen,snooze,draft) VALUES(?,?,?,?,?,?,?) ON CONFLICT(uid,site,ref) DO UPDATE SET fingerprint=excluded.fingerprint,seen=excluded.seen,snooze=excluded.snooze,draft=excluded.draft,stamp=CURRENT_TIMESTAMP',user.id,site,a.id,a.fingerprint,next.seen,next.snooze,next.draft);
 };
 if(action==='config'){
  check(user.Rol==='Administrador','Sólo administrador configura la sede');
  const window=Number(data.window),stock=Number(data.stock_days),review=Number(data.review_days);check([window,stock,review].every(Number.isInteger)&&window>=1&&window<=90&&stock>=1&&stock<=180&&review>=1&&review<=90,'Ventanas fuera de rango');
  put(sql,'INSERT INTO notification_rule41(site,window,stock_days,review_days,actor) VALUES(?,?,?,?,?) ON CONFLICT(site) DO UPDATE SET window=excluded.window,stock_days=excluded.stock_days,review_days=excluded.review_days,actor=excluded.actor,stamp=CURRENT_TIMESTAMP',site,window,stock,review,user.Usuario);record('Configuración de alertas',String(site));
 }else if(action==='preference'){
  check(allowedCategory41(rights,data.category)&&typeof data.muted==='boolean','Preferencia no autorizada');
  put(sql,'INSERT INTO notification_pref41 VALUES(?,?,?,?) ON CONFLICT(uid,site,category) DO UPDATE SET muted=excluded.muted',user.id,site,data.category,Number(data.muted));record('Preferencia de alertas',data.category);
 }else if(action==='readMany'){
  check(Array.isArray(data.items)&&data.items.length>=1&&data.items.length<=200,'Selecciona entre 1 y 200 alertas');const rows=data.items.map(find);for(const a of rows)setReceipt(a,{seen:1});record('Lectura de alertas en lote',String(rows.length));
 }else if(action!=='list'){
  const a=find(data);
  if(action==='read'||action==='unread')setReceipt(a,{seen:action==='read'?1:0});
  else if(action==='snooze'){const days=Number(data.days);check(!urgent(a)&&Number.isInteger(days)&&days>=1&&days<=7,'Sólo alertas no urgentes pueden posponerse 1 a 7 días');setReceipt(a,{snooze:addDays(current.asof,days)});}
  else if(action==='resume')setReceipt(a,{snooze:''});
  else if(action==='draft'){check(a.draftAvailable,'No hay recordatorio disponible');setReceipt(a,{draft:1});}
  else if(action==='claim'){
   check(!a.claimed||a.claimed.mine,'Alerta ya tomada por otro responsable');
   put(sql,'INSERT INTO notification_claim41(site,ref,fingerprint,uid) VALUES(?,?,?,?) ON CONFLICT(site,ref) DO UPDATE SET fingerprint=excluded.fingerprint,uid=excluded.uid,stamp=CURRENT_TIMESTAMP',site,a.id,a.fingerprint,user.id);
  }else if(action==='release'){
   check(a.claimed&&(a.claimed.mine||user.Rol==='Administrador'),'No puedes liberar una alerta asignada a otra persona');
   put(sql,'DELETE FROM notification_claim41 WHERE site=? AND ref=?',site,a.id);
  }else check(false,'Acción de notificación inválida');
  record('Notificación · '+action,a.id);
 }
 const result=action==='list'?current:inbox(sql,s,site,user,rights,activeOwner);
 const filter=data.filter||'active',category=data.categoryFilter||'all';
 check(['active','unread','urgent','snoozed','muted','all'].includes(filter),'Filtro inválido');
 check(category==='all'||allowedCategory41(rights,category),'Categoría no autorizada');
 const filtered=result.rows.filter(a=>(category==='all'||a.category===category)&&(filter==='all'||filter==='active'&&!a.snooze&&!a.muted||filter==='unread'&&!a.read&&!a.snooze&&!a.muted||filter==='urgent'&&urgent(a)||filter==='snoozed'&&!!a.snooze||filter==='muted'&&a.muted));
 const page=Number(data.page??0);check(Number.isInteger(page)&&page>=0&&page<=100000,'Página inválida');
 const perPage=50,maxPage=Math.max(0,Math.ceil(filtered.length/perPage)-1),actual=Math.min(page,maxPage);
 return {asof:result.asof,rule:result.rule,categories:result.category,summary:result.summary,rows:filtered.slice(actual*perPage,(actual+1)*perPage),page:actual,pages:maxPage+1,count:filtered.length,canConfigure:result.canConfigure};
}
