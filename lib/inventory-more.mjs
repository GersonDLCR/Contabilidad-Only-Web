import {assigned27,reservedLot27,reservationPlan27,recordReserve27,serialPolicy27,serialCodes27,serialIn27,layerMovement27} from "./inventory27.mjs";
import {held26,lotRequired26} from "./inventory26.mjs";
// F2-09: physical traceability in base units, with no invented legacy batches.
import {check} from './core.mjs';
import {today} from './catalog.mjs';
import {load,save} from './store.mjs';
const rows=(s,q,...v)=>s.prepare(q).all(...v);
const get=(s,q,...v)=>s.prepare(q).get(...v);
const write=(s,q,...v)=>s.prepare(q).run(...v);
const ddl=[
 "CREATE TABLE reserve14(reservation TEXT PRIMARY KEY REFERENCES reserve(id), warehouse TEXT NOT NULL REFERENCES warehouse(id), released TEXT NOT NULL DEFAULT '') STRICT",
 "CREATE TABLE sale_loc14(sale TEXT PRIMARY KEY REFERENCES sale(id), warehouse TEXT NOT NULL REFERENCES warehouse(id)) STRICT",
 "CREATE TABLE lot14(product TEXT NOT NULL REFERENCES prod(id), warehouse TEXT NOT NULL REFERENCES warehouse(id), code TEXT NOT NULL, expiry TEXT NOT NULL, quantity INTEGER NOT NULL CHECK(quantity>=0), PRIMARY KEY(product,warehouse,code,expiry)) STRICT",
 "CREATE TABLE trace14(movement TEXT PRIMARY KEY REFERENCES move(id), operation TEXT NOT NULL, kind TEXT NOT NULL, quantity INTEGER NOT NULL, cost INTEGER NOT NULL CHECK(cost>=0), value INTEGER NOT NULL CHECK(value>=0), allocation TEXT NOT NULL CHECK(json_valid(allocation))) STRICT",
 "CREATE TABLE value14(id INTEGER PRIMARY KEY, product TEXT NOT NULL REFERENCES prod(id), warehouse TEXT NOT NULL REFERENCES warehouse(id), operation TEXT NOT NULL, day TEXT NOT NULL, kind TEXT NOT NULL, quantity INTEGER NOT NULL CHECK(quantity>=0), cost INTEGER NOT NULL CHECK(cost>=0), value INTEGER NOT NULL CHECK(value>=0)) STRICT",
 "CREATE TABLE max14(product TEXT PRIMARY KEY REFERENCES prod(id), maximum INTEGER NOT NULL CHECK(maximum>=0)) STRICT",
 "CREATE TABLE count14(id INTEGER PRIMARY KEY, product TEXT NOT NULL REFERENCES prod(id), warehouse TEXT NOT NULL REFERENCES warehouse(id), expected INTEGER NOT NULL CHECK(expected>=0), counted INTEGER NOT NULL CHECK(counted>=0), latest TEXT NOT NULL, actor TEXT NOT NULL, day TEXT NOT NULL, note TEXT NOT NULL, decision TEXT NOT NULL DEFAULT 'Pendiente' CHECK(decision IN ('Pendiente','Aprobado','Rechazado')), reviewer TEXT NOT NULL DEFAULT '', reviewed TEXT NOT NULL DEFAULT '', reason TEXT NOT NULL DEFAULT '', adjustment TEXT REFERENCES adjust(id)) STRICT",
 "CREATE INDEX value14_product ON value14(product,id)"
];
export function installInventory(sql,q){
 for(const s of ddl)sql.exec(q(s));
 const local={prepare:s=>sql.prepare(q(s))};
 const d=load(local),central=d.warehouse.at(-1)?.id;
 if(central)for(const r of d.reserve)write(local,'INSERT INTO reserve14(reservation,warehouse) VALUES(?,?)',r.id,central);
 for(const p of d.prod)for(const [w,n] of Object.entries(p.ubicación||{}))if(n){
  write(local,'INSERT INTO lot14 VALUES(?,?,?,?,?)',p.id,w,'','',n);
  snapshot(local,p,w,'Migración v14',today(),'Apertura sin lote documentado');
 }
 if(!d.chart.some(c=>c.Código==='16914'))write(local,'INSERT INTO chart(id,posicion,"Código",Nombre) VALUES(?,?,?,?)','MENA-16914',Math.min(0,...d.chart.map((_,i)=>-i))-200,'16914','Cuenta puente interna entre sedes (demo)');
}
const validDay=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const integer=(v,min=0)=>{const n=Number(v);check(v!==''&&v!=null&&Number.isSafeInteger(n)&&n>=min&&n<=1000000,'Cantidad entera inválida');return n;};
const note=v=>{const s=String(v||'').trim();check(s.length>=5&&s.length<=200,'Indica un motivo de 5 a 200 caracteres');return s;};
const main=d=>d.warehouse.at(-1)?.id;
const product=(d,id)=>{const p=d.prod.find(p=>p.id===id);check(p&&p.Categoría!=='Servicio','Selecciona producto físico');return p;};
const warehouse=(d,id)=>{check(d.warehouse.some(w=>w.id===id),'Almacén inválido');return id;};
const lotRows=(sql,p,w)=>rows(sql,'SELECT * FROM lot14 WHERE product=? AND warehouse=? AND quantity>0 ORDER BY CASE WHEN expiry=\'\' THEN 1 ELSE 0 END,expiry,code',p,w);
const availableLots=(sql,p,w)=>lotRows(sql,p,w).filter(l=>(!l.expiry||l.expiry>=today())&&!held26(sql,p,w,l.code,l.expiry)).reduce((a,l)=>a+l.quantity,0);
function lotAdd(sql,p,w,code,expiry,n){
 // Never silently attach a different expiry to an identified batch.
 if(code)check(!get(sql,'SELECT 1 FROM lot14 WHERE product=? AND code=? AND expiry<>?',p,code,expiry),'El lote ya tiene otro vencimiento');
 write(sql,'INSERT INTO lot14 VALUES(?,?,?,?,?) ON CONFLICT(product,warehouse,code,expiry) DO UPDATE SET quantity=quantity+excluded.quantity',p,w,code,expiry,n);
}
function lotTake(sql,p,w,n,sell,code,exact,transfer=false,preferred=[],serials=[]){
 let left=n;const out=[];
 const lots=lotRows(sql,p,w).filter(l=>(!sell||!l.expiry||l.expiry>=today())&&(!(sell||transfer||(!code&&!exact))||!held26(sql,p,w,l.code,l.expiry))&&(exact?l.code===(exact.lot??exact.code)&&l.expiry===exact.expiry:!code||l.code===code)&&(!serials.length||serials.includes(l.code)));
 check(preferred.reduce((a,l)=>a+l.q,0)<=n,"Cantidad menor a reserva asignada");
 const prior=l=>preferred.find(x=>x.code===l.code&&x.expiry===l.expiry)?.q||0;
 lots.sort((a,b)=>Number(prior(b)>0)-Number(prior(a)>0));
 for(const l of preferred)check(lots.some(x=>x.code===l.code&&x.expiry===l.expiry&&x.quantity>=l.q+reservedLot27(sql,p,w,x)),"Partida de reserva bloqueada, vencida o insuficiente; reasigna");
 for(const pass of [true,false])for(const l of lots){const already=out.filter(x=>x.code===l.code&&x.expiry===l.expiry).reduce((a,x)=>a+x.q,0);const q=Math.min(left,pass?prior(l):Math.max(0,l.quantity-reservedLot27(sql,p,w,l)-already));if(!q)continue;
  write(sql,'UPDATE lot14 SET quantity=quantity-? WHERE product=? AND warehouse=? AND code=? AND expiry=?',q,p,w,l.code,l.expiry);
  out.push({code:l.code,expiry:l.expiry,q});left-=q;
 }
 check(left===0,sell?'Stock utilizable insuficiente (lotes vencidos excluidos)':'Cantidad insuficiente en el lote o almacén');
 const combined=[];for(const a of out){const found=combined.find(l=>l.code===a.code&&l.expiry===a.expiry);if(found)found.q+=a.q;else combined.push(a);}return combined;
}
function snapshot(sql,p,w,operation,day,kind){
 const q=p.ubicación?.[w]||0;write(sql,'INSERT INTO value14(product,warehouse,operation,day,kind,quantity,cost,value) VALUES(?,?,?,?,?,?,?,?)',p.id,w,operation,day,kind,q,p.Costo,q*p.Costo);
}
function locations(sql,d){
 const loc=new Map(rows(sql,'SELECT * FROM reserve14').map(r=>[r.reservation,r.warehouse]));
 return {loc,reserved:(p,w)=>d.reserve.filter(r=>r.Estado==='Reservada'&&r.Producto===p&&(loc.get(r.id)||main(d))===w).reduce((n,r)=>n+r.Cantidad,0)};
}
export function inventoryContext(sql,d,cmd,options={}){
 const {k,op='save',data={},id}=cmd;
 const {loc,reserved}=locations(sql,d);
 let reservePlan27;
 let at=main(d);
 if(op==='save'&&['reserve','pos','purchase','adjust'].includes(k)){
  at=warehouse(d,data.Almacén|| (data.Reserva?loc.get(data.Reserva):null)||at);
 }
 if(k==='sale'&&op==='refund')at=get(sql,'SELECT warehouse FROM sale_loc14 WHERE sale=?',id)?.warehouse||at;
 if(k==='pos'&&data.Reserva)check((loc.get(data.Reserva)||main(d))===at,'La reserva pertenece a otro almacén');
 if(k==='reserve'&&op==='save'){
  const p=product(d,data.Producto),n=integer(data.Cantidad,1);
  check(availableLots(sql,p.id,at)-reserved(p.id,at)>=n,'Stock utilizable insuficiente para reservar');
  reservePlan27=options.reservePlan27||reservationPlan27(sql,p.id,at,n,String(data.LoteReserva||''));
 }
 if(k==='prod'&&op==='save'&&id&&data.Unidad){
  const prior=get(sql,'SELECT unit FROM catalog7 WHERE product=?',id)?.unit||'Unidad';
  const p=d.prod.find(p=>p.id===id);
  if(p&&prior!==data.Unidad)check(!p.Stock&&!d.move.some(m=>m.Producto===id),'No se cambia la unidad base con historial de inventario');
 }
 return {inventoryLocation:at,reservedAt:(p,w)=>reserved(p.id,w),...options,reservePlan27};
}
export function recordInventory(sql,d,before,cmd,result,ctx){
 const {k,op='save',data={}}=cmd;
 if(k==='reserve'&&op==='save'){write(sql,'INSERT INTO reserve14(reservation,warehouse) VALUES(?,?)',result.id,ctx.inventoryLocation);recordReserve27(sql,result,ctx.inventoryLocation,ctx.reservePlan27);}
 if(k==='reserve'&&op==='toggle')write(sql,'UPDATE reserve14 SET released=? WHERE reservation=?',today(),result.id);
 if(k==='pos'&&op==='save')write(sql,'INSERT INTO sale_loc14 VALUES(?,?)',result.id,ctx.inventoryLocation);
 if(k==='prod'&&op==='save'&&data.Máximo!==undefined){
  const max=integer(data.Máximo||0);
  check(!max||max>=result.Mínimo,'El máximo no puede ser menor al mínimo');
  check(result.Categoría!=='Servicio'||!max,'Servicio sin stock máximo');
  write(sql,'INSERT INTO max14 VALUES(?,?) ON CONFLICT(product) DO UPDATE SET maximum=excluded.maximum',result.id,max);
 }
 if(k==='prod'&&op==='save'){const max=get(sql,'SELECT maximum FROM max14 WHERE product=?',result.id)?.maximum||0;check(!max||max>=result.Mínimo,'El mínimo supera el máximo');}
 const movements=d.move.slice(0,d.move.length-before.move.length).reverse(), changed=new Set(), moved=new Set();
 const {reserved}=locations(sql,d), transferred=[],queue=[];
 const initial=k==='prod'&&!cmd.id&&movements.length>0;
 const lotCode=String(data.LotePartida||(initial?data.Lote:'')||'').trim(), expiry=String(data.VencePartida||(initial?data.Vencimiento:'')||'').trim();
 check(lotCode.length<=100&&(!expiry||lotCode&&validDay(expiry)),'Indica lote y vencimiento válido');
 for(const m of movements){
  const p=product(d,m.Producto),w=m.Almacén,n=Math.abs(m.Cambio);let allocation;
  if(m.Cambio<0){
   if(k==='adjust')check(!expiry,'El vencimiento se registra solamente en la entrada del lote');
   const preferred=k==='pos'&&data.Reserva&&before.reserve.find(r=>r.id===data.Reserva)?.Producto===p.id?assigned27(sql,data.Reserva):[];
   const serials=serialPolicy27(sql,p.id)?serialCodes27(data.Detalle?.find(l=>l.product===p.id)?.Series27||data.Series27||(ctx.purchaseReturn?.lot?.startsWith('SER:')?ctx.purchaseReturn.lot:'')||(preferred.length===n?preferred.map(l=>l.code):''),n):[];
   allocation=lotTake(sql,p.id,w,n,k==='pos'||!!ctx.workMaterial,k==='adjust'&&!serials.length?lotCode:'',ctx.purchaseReturn||ctx.countExact27,k==='transfer'||!!ctx.interbranch,preferred,serials);
   if(k==='transfer'||ctx.interbranch)transferred.push(...allocation);
   // Remaining usable lots must preserve reservations, unless an already-expired
   // batch made the reservation unusable; do not make that shortage worse.
   const oldUsable=availableLots(sql,p.id,w)+allocation.filter(l=>(!l.expiry||l.expiry>=today())&&!held26(sql,p.id,w,l.code,l.expiry)).reduce((a,l)=>a+l.q,0);
   check(availableLots(sql,p.id,w)>=Math.min(oldUsable,reserved(p.id,w)),'Movimiento compromete reservas utilizables');
  }else{
   if(ctx.purchaseLines){const l=ctx.purchaseLines.find(l=>l.product===p.id);check(l&&l.warehouse===w,'Partida de compra inválida');allocation=l.parts28||[{code:l.lot,expiry:l.expiry,q:n}];}
   else if(ctx.incomingLots)allocation=ctx.incomingLots;
   else if(k==='transfer')allocation=transferred.splice(0);
   else if(k==='sale'&&op==='refund'){
    const original=rows(sql,"SELECT allocation FROM trace14 WHERE operation=? AND kind='pos' ORDER BY rowid",cmd.id);
    // One allocation per product even when currency rounding splits detail.
    const saved=rows(sql,"SELECT allocation, movement FROM trace14 WHERE operation=? AND kind='pos' ORDER BY rowid",cmd.id);
    const all=saved.filter(z=>get(sql,'SELECT Producto FROM move WHERE id=?',z.movement)?.Producto===p.id).flatMap(z=>JSON.parse(z.allocation));
    const offset=movements.slice(0,movements.indexOf(m)).filter(z=>z.Producto===p.id).reduce((a,z)=>a+z.Cambio,0);
    let skip=offset,left=n;allocation=[];
    for(const l of all){const q=Math.min(left,Math.max(0,l.q-skip));skip=Math.max(0,skip-l.q);if(q){allocation.push({...l,q});left-=q;}if(!left)break;}
    if(left){check(!original.length,'Trazabilidad original de devolución incompleta');allocation.push({code:'',expiry:'',q:left});}
   }else if(serialPolicy27(sql,p.id))allocation=serialCodes27(data.Series27,n).map(code=>({code,expiry,q:1}));
   else allocation=[{code:(['purchase','adjust'].includes(k)||initial)?lotCode:'',expiry:(['purchase','adjust'].includes(k)||initial)?expiry:'',q:n}];
   if(serialPolicy27(sql,p.id))serialIn27(sql,p.id,w,allocation,!!ctx.incomingLots||k==="transfer"||k==="sale"||!!ctx.countExact27);
   check(allocation.reduce((a,l)=>a+l.q,0)===n,'Lotes no cuadran con el movimiento');
   if(lotRequired26(sql,p.id)&&(k==="purchase"||k==="adjust"||initial))check(allocation.every(l=>l.code&&l.expiry),"Este producto requiere lote y vencimiento documentados");
   for(const l of allocation)lotAdd(sql,p.id,w,l.code,l.expiry,l.q);
  }
  const saldo=lotRows(sql,p.id,w).reduce((a,l)=>a+l.quantity,0);
  write(sql,'INSERT INTO trace14 VALUES(?,?,?,?,?,?,?)',m.id,result.id,ctx.purchaseReturn?'purchase-return':k,saldo,p.Costo,saldo*p.Costo,JSON.stringify(allocation));
  layerMovement27(sql,m,p,before,cmd,result,ctx,queue);
  changed.add(p.id);moved.add(p.id+'|'+w);
 }
 for(const id of changed){
  const p=product(d,id),prior=before.prod.find(x=>x.id===id);
  for(const [w] of Object.entries(p.ubicación||{})){
   const movement=moved.has(id+'|'+w);
   if(movement||prior?.Costo!==p.Costo)snapshot(sql,p,w,result.id,movements.find(m=>m.Producto===id)?.Fecha||today(),movement?'Movimiento':'Revalorización promedio sede');
  }
 }
 if(ctx.outgoingLots)ctx.outgoingLots.push(...transferred);
 return transferred;
}
export function expireReservations(sql,d,day=today()){
 const before=structuredClone(d),releases=[];
 for(const r of d.reserve)if(r.Estado==='Reservada'&&r.Vence<day){
  const p=d.prod.find(x=>x.id===r.Producto);p.Reserva-=r.Cantidad;r.Estado='Liberada';
  write(sql,'UPDATE reserve14 SET released=? WHERE reservation=?',day,r.id);
  releases.push(r.id);
 }
 if(releases.length){d.version++;save(sql,d,before);}
 return releases;
}
export function countAction(sql,d,cmd,user,post){
 const {op,id,data={}}=cmd;
 if(op==='count'){
  const p=product(d,data.Producto),w=warehouse(d,data.Almacén),latest=d.move.find(m=>m.Producto===p.id&&m.Almacén===w)?.id||'';
  check(!get(sql,"SELECT 1 FROM count14 WHERE product=? AND warehouse=? AND decision='Pendiente'",p.id,w),'Ya existe un conteo pendiente');
  const result=write(sql,'INSERT INTO count14(product,warehouse,expected,counted,latest,actor,day,note) VALUES(?,?,?,?,?,?,?,?)',p.id,w,p.ubicación?.[w]||0,integer(data.Contado),latest,user.Usuario,today(),note(data.Motivo));
  write(sql,'UPDATE control SET version=version+1 WHERE id=1');
  return String(result.lastInsertRowid);
 }
 const c=get(sql,'SELECT * FROM count14 WHERE id=?',Number(id));check(c?.decision==='Pendiente','Conteo ya resuelto o inexistente');
 const reason=note(data.Motivo);let ref=null;
 if(op==='approveCount'){
  const p=product(d,c.product), latest=d.move.find(m=>m.Producto===p.id&&m.Almacén===c.warehouse)?.id||'';
  check(latest===c.latest&&(p.ubicación?.[c.warehouse]||0)===c.expected,'Existencias cambiaron: rechaza y realiza otro conteo');
  const delta=c.counted-c.expected;
  if(delta)ref=post({k:'adjust',data:{Fecha:today(),Producto:p.id,Tipo:delta>0?'Entrada':'Salida',Cantidad:Math.abs(delta),Motivo:'Conteo #'+c.id+' · '+reason,Almacén:c.warehouse,LotePartida:data.LotePartida||'',VencePartida:data.VencePartida||''}}).id;
 }
 write(sql,'UPDATE count14 SET decision=?,reviewer=?,reviewed=?,reason=?,adjustment=? WHERE id=?',op==='approveCount'?'Aprobado':'Rechazado',user.Usuario,today(),reason,ref,c.id);
 if(!ref)write(sql,'UPDATE control SET version=version+1 WHERE id=1');
 return String(c.id);
}
export function inventoryView(sql,d,rights){
 // d.reserve may be filtered by permission: use SQL for anonymous aggregate.
 const holds=locations(sql,{...d,reserve:rows(sql,"SELECT id,Producto,Cantidad,Estado FROM reserve WHERE Estado='Reservada'")});
 for(const p of d.prod){
  p.Máximo=get(sql,'SELECT maximum FROM max14 WHERE product=?',p.id)?.maximum||0;
  p.ExistenciasLocales=Object.keys(p.ubicación||{}).concat(d.warehouse.map(w=>w.id)).filter((w,i,a)=>a.indexOf(w)===i).map(w=>{
   const físico=p.ubicación?.[w]||0, held=holds.reserved(p.id,w);
   const usable=availableLots(sql,p.id,w);
   return {Almacén:w,Físico:físico,Reservado:held,Utilizable:usable,Disponible:Math.max(0,usable-held)};
  });
  p.Partidas=rows(sql,'SELECT warehouse Almacén,code Lote,expiry Vencimiento,quantity Cantidad FROM lot14 WHERE product=? AND quantity>0 ORDER BY expiry,code',p.id);
  if(rights.move.includes('read')&&rights.journal.includes('read'))p.Valorizaciones=rows(sql,'SELECT warehouse Almacén,operation Referencia,day Fecha,kind Tipo,quantity Cantidad,cost Costo,value Valor FROM value14 WHERE product=? ORDER BY id DESC LIMIT 100',p.id);
 }
 for(const r of d.reserve){const x=get(sql,'SELECT * FROM reserve14 WHERE reservation=?',r.id);r.Almacén=x?.warehouse||main(d);r.Liberación=x?.released||'';}
 for(const r of d.sale)r.Almacén=get(sql,'SELECT warehouse FROM sale_loc14 WHERE sale=?',r.id)?.warehouse||'';
 for(const m of d.move){const v=get(sql,'SELECT * FROM trace14 WHERE movement=?',m.id);if(v){m.SaldoLocal=v.quantity;if(rights.journal.includes('read')){m.CostoLocal=v.cost;m.ValorLocal=v.value;}m.Partidas=JSON.parse(v.allocation);}}
 if(rights.stock.includes('read')&&rights.stock.includes('count'))d.Conteos=rows(sql,'SELECT * FROM count14 ORDER BY id DESC LIMIT 200');
}
export function verifyInventory(sql){
 const d=load(sql),{reserved}=locations(sql,d);
 check(!get(sql,'SELECT id FROM reserve EXCEPT SELECT reservation FROM reserve14'),'Reserva sin almacén');
 for(const p of d.prod){
  const totals=new Map(rows(sql,'SELECT warehouse,SUM(quantity) quantity FROM lot14 WHERE product=? GROUP BY warehouse',p.id).map(r=>[r.warehouse,r.quantity]));
  for(const w of d.warehouse){
   const qty=p.ubicación?.[w.id]||0;
   check((totals.get(w.id)||0)===qty&&reserved(p.id,w.id)<=qty,'Lotes o reservas no concilian con stock local');
   const last=get(sql,'SELECT * FROM value14 WHERE product=? AND warehouse=? ORDER BY id DESC LIMIT 1',p.id,w.id);
   if(last)check(last.quantity===qty&&last.cost===p.Costo&&last.value===qty*p.Costo,'Valor histórico local no concilia');
  }
 }
 for(const tr of rows(sql,'SELECT * FROM trace14')){
  const m=get(sql,'SELECT Cambio FROM move WHERE id=?',tr.movement);
  check(tr.value===tr.quantity*tr.cost&&JSON.parse(tr.allocation).reduce((n,l)=>n+l.q,0)===Math.abs(m.Cambio),'Trazabilidad inválida');
 }
}
export function branchTransfer(sql,source,target,d,cmd,user,scope,post){
 const data=cmd.data||{},p=product(d,data.Producto),w=warehouse(d,data.Origen),n=integer(data.Cantidad,1);
 const destination=load(scope(sql,target)),dest=warehouse(destination,data.Destino);
 const sku=String(p.SKU).trim().toLowerCase();
 const candidates=destination.prod.filter(a=>String(a.SKU).trim().toLowerCase()===sku&&a.Categoría===p.Categoría);
 check(candidates.length===1,'Debe existir un único producto con el mismo SKU y categoría en destino');
 const q=candidates[0],local=scope(sql,source),other=scope(sql,target);
 check(serialPolicy27(local,p.id)===serialPolicy27(other,q.id),"Política de seriales distinta");
 const unit=(s,id)=>get(s,'SELECT unit FROM catalog7 WHERE product=?',id)?.unit||'Unidad';
 check(unit(local,p.id)===unit(other,q.id),'Unidades base distintas entre sedes');
 check(get(other,'SELECT active FROM catalog7 WHERE product=?',q.id)?.active!==0,'Producto destino inactivo');
 check(get(local,'SELECT active FROM catalog7 WHERE product=?',p.id)?.active!==0,'Producto origen inactivo');
 check(get(local,'SELECT Nombre FROM chart WHERE "Código"=?','16914')?.Nombre==='Cuenta puente interna entre sedes (demo)'&&get(other,'SELECT Nombre FROM chart WHERE "Código"=?','16914')?.Nombre==='Cuenta puente interna entre sedes (demo)','Revisa la cuenta puente 16914 de ambas sedes');
 const reason=note(data.Motivo),value=p.Costo*n,allocation=[];
 check(Number.isSafeInteger(value),'Valor fuera de rango');
 const group='TS-'+crypto.randomUUID();
 // Both posts are in the same BEGIN IMMEDIATE transaction; any failure rolls back both.
 const outgoing=post(local,d,structuredClone(d),{k:'adjust',data:{Fecha:today(),Producto:p.id,Almacén:w,Tipo:'Salida',Cantidad:n,Motivo:group+' · '+reason,Series27:data.Series27}},user,{interbranch:{value},outgoingLots:allocation});
 const incoming=post(other,destination,structuredClone(destination),{k:'adjust',data:{Fecha:today(),Producto:q.id,Almacén:dest,Tipo:'Entrada',Cantidad:n,Motivo:group+' · '+reason}},user,{interbranch:{value},incomingLots:allocation});
 write(sql,'INSERT INTO branch_transfer14 VALUES(?,?,?,?,?,?,?,?,?,?,?)',group,source,target,outgoing.id,incoming.id,p.SKU,n,value,today(),user.Usuario,reason);
 return group;
}
export function installBranchTransfers(sql){
 sql.exec("CREATE TABLE branch_transfer14(id TEXT PRIMARY KEY,origin INTEGER NOT NULL REFERENCES sites(id),destination INTEGER NOT NULL REFERENCES sites(id),outgoing TEXT NOT NULL,incoming TEXT NOT NULL,sku TEXT NOT NULL,quantity INTEGER NOT NULL CHECK(quantity>0),value INTEGER NOT NULL CHECK(value>=0),day TEXT NOT NULL,actor TEXT NOT NULL,reason TEXT NOT NULL,CHECK(origin<>destination)) STRICT");
}
export function verifyBranchTransfers(sql,scope){
 for(const r of rows(sql,'SELECT * FROM branch_transfer14')){
  const a=scope(sql,r.origin),b=scope(sql,r.destination);
  for(const [s,id,side] of [[a,r.outgoing,'Debe'],[b,r.incoming,'Haber']]){
   const adjustment=get(s,'SELECT Cantidad,Tipo FROM adjust WHERE id=?',id);
   check(adjustment?.Cantidad===r.quantity&&adjustment.Tipo===(side==='Debe'?'Salida':'Entrada'),'Traslado entre sedes incompleto');
   if(r.value)check(get(s,'SELECT Total FROM journal WHERE Concepto=? AND '+side+'=?',id,'16914')?.Total===r.value,'Cuenta puente de traslado no concilia');
  }
 }
}
