import {check,net} from "./core.mjs";
import {today} from "./catalog.mjs";
import {load,save} from "./store.mjs";
import {held26,inventoryReport26} from "./inventory26.mjs";
const all=(s,q,...a)=>s.prepare(q).all(...a),get=(s,q,...a)=>s.prepare(q).get(...a),put=(s,q,...a)=>s.prepare(q).run(...a);
const num=(x,min=1,max=1000000)=>{const v=Number(x);check(x!==""&&x!=null&&Number.isInteger(v)&&v>=min&&v<=max,"Cantidad inválida");return v;};
const note=x=>{const v=String(x||"").trim();check(v.length>=5&&v.length<=140,"Motivo de 5 a 140 caracteres");return v;};
const touch=s=>put(s,"UPDATE control SET version=version+1 WHERE id=1");
const physical=(d,p)=>{const x=d.prod.find(x=>x.id===p&&x.Categoría!=="Servicio");check(x,"Producto físico inválido");return x;};
const warehouse=(d,w)=>{check(d.warehouse.some(x=>x.id===w),"Almacén inválido");return w;};
const lotRows=(s,p,w)=>all(s,"SELECT * FROM lot14 WHERE product=? AND warehouse=? AND quantity>0 ORDER BY CASE WHEN expiry='' THEN 1 ELSE 0 END,expiry,code",p,w);
const usable=(s,p,w,l)=> (!l.expiry||l.expiry>=today())&&!held26(s,p,w,l.code,l.expiry);
const same=(a,b)=>a.code===b.code&&a.expiry===b.expiry;
const sum=a=>a.reduce((n,x)=>n+x.q,0);
const ddl=[
"CREATE TABLE reserve_lot27(reservation TEXT NOT NULL REFERENCES reserve(id),product TEXT NOT NULL REFERENCES prod(id),warehouse TEXT NOT NULL REFERENCES warehouse(id),code TEXT NOT NULL,expiry TEXT NOT NULL,q INTEGER NOT NULL CHECK(q>0),PRIMARY KEY(reservation,code,expiry)) WITHOUT ROWID, STRICT",
"CREATE TABLE reservation_event27(id INTEGER PRIMARY KEY,reservation TEXT NOT NULL REFERENCES reserve(id),actor TEXT NOT NULL,action TEXT NOT NULL,detail TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT",
"CREATE TABLE serial_policy27(product TEXT PRIMARY KEY REFERENCES prod(id),actor TEXT NOT NULL,reason TEXT NOT NULL) WITHOUT ROWID, STRICT",
"CREATE TABLE cost_layer27(id INTEGER PRIMARY KEY,product TEXT NOT NULL REFERENCES prod(id),warehouse TEXT NOT NULL REFERENCES warehouse(id),day TEXT NOT NULL,source TEXT NOT NULL,initial_q INTEGER NOT NULL CHECK(initial_q>0),initial_value INTEGER NOT NULL CHECK(initial_value>=0),quantity INTEGER NOT NULL CHECK(quantity>=0 AND quantity<=initial_q),value INTEGER NOT NULL CHECK(value>=0)) STRICT",
"CREATE TABLE cost_average27(product TEXT NOT NULL REFERENCES prod(id),warehouse TEXT NOT NULL REFERENCES warehouse(id),quantity INTEGER NOT NULL CHECK(quantity>=0),value INTEGER NOT NULL CHECK(value>=0),PRIMARY KEY(product,warehouse)) WITHOUT ROWID, STRICT",
"CREATE TABLE cost_move27(movement TEXT PRIMARY KEY REFERENCES move(id),product TEXT NOT NULL REFERENCES prod(id),warehouse TEXT NOT NULL REFERENCES warehouse(id),day TEXT NOT NULL,quantity INTEGER NOT NULL,value INTEGER NOT NULL CHECK(value>=0),average_value INTEGER NOT NULL CHECK(average_value>=0),remaining INTEGER NOT NULL CHECK(remaining>=0),remaining_value INTEGER NOT NULL CHECK(remaining_value>=0),layers TEXT NOT NULL CHECK(json_valid(layers))) WITHOUT ROWID, STRICT",
"CREATE TABLE count_job27(id TEXT PRIMARY KEY,warehouse TEXT NOT NULL REFERENCES warehouse(id),product TEXT NOT NULL REFERENCES prod(id),first_user TEXT NOT NULL,second_user TEXT NOT NULL,creator TEXT NOT NULL,day TEXT NOT NULL,latest TEXT NOT NULL,expected TEXT NOT NULL CHECK(json_valid(expected)),first_count TEXT,second_count TEXT,state TEXT NOT NULL CHECK(state IN ('Captura','Revisión','Aprobada','Rechazada')),reason TEXT NOT NULL,reviewer TEXT,decision TEXT,CHECK(first_user<>second_user)) WITHOUT ROWID, STRICT",
"CREATE TABLE reorder_proposal27(id INTEGER PRIMARY KEY,product TEXT NOT NULL REFERENCES prod(id),warehouse TEXT NOT NULL REFERENCES warehouse(id),day TEXT NOT NULL,quantity INTEGER NOT NULL CHECK(quantity>0),forecast REAL NOT NULL,state TEXT NOT NULL CHECK(state IN ('Pendiente','Solicitada','Descartada')),request INTEGER REFERENCES request15(id),actor TEXT,reason TEXT,UNIQUE(product,warehouse,day)) STRICT"
];
export function installInventory27(s,q){
 for(const sql of ddl)s.exec(q(sql));
 const local={prepare:x=>s.prepare(q(x))};
 for(const p of load(local).prod)for(const [w,n] of Object.entries(p.ubicación||{}))if(n){put(local,"INSERT INTO cost_layer27(product,warehouse,day,source,initial_q,initial_value,quantity,value) VALUES(?,?,?,?,?,?,?,?)",p.id,w,today(),"Apertura v27 (promedio contable)",n,n*p.Costo,n,n*p.Costo);put(local,"INSERT INTO cost_average27 VALUES(?,?,?,?)",p.id,w,n,n*p.Costo);}
}
export function installTransit27(s){
 s.exec("CREATE TABLE transit27(id TEXT PRIMARY KEY,origin INTEGER NOT NULL REFERENCES sites(id),destination INTEGER NOT NULL REFERENCES sites(id),product TEXT NOT NULL,target_product TEXT NOT NULL,sku TEXT NOT NULL,warehouse TEXT NOT NULL,target_warehouse TEXT NOT NULL,quantity INTEGER NOT NULL CHECK(quantity>0),status TEXT NOT NULL CHECK(status IN ('Solicitado','Autorizado','En tránsito','Parcial','Recibido','Devuelto','Rechazado')),proposer TEXT NOT NULL REFERENCES user(id),reviewer TEXT REFERENCES user(id),reason TEXT NOT NULL,created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,dispatch TEXT,unit_cost INTEGER,allocation TEXT,remaining TEXT,document TEXT, CHECK(origin<>destination)) WITHOUT ROWID, STRICT");
 s.exec("CREATE TABLE transit_event27(id INTEGER PRIMARY KEY,transit TEXT NOT NULL REFERENCES transit27(id),site INTEGER NOT NULL REFERENCES sites(id),actor TEXT NOT NULL REFERENCES user(id),action TEXT NOT NULL,quantity INTEGER NOT NULL,ref TEXT,reason TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT");
}
export function reservedLot27(s,p,w,l,except=""){
 let n=0;for(const a of all(s,"SELECT * FROM reserve_lot27 WHERE product=? AND warehouse=? AND code=? AND expiry=?",p,w,l.code,l.expiry))if(a.reservation!==except&&get(s,"SELECT Estado FROM reserve WHERE id=?",a.reservation)?.Estado==="Reservada")n+=a.q;return n;
}
export function reservationPlan27(s,p,w,n,code="",except=""){
 let remaining=n;const found=[];
 for(const l of lotRows(s,p,w)){if(!usable(s,p,w,l)||(code&&l.code!==code))continue;const q=Math.min(remaining,Math.max(0,l.quantity-reservedLot27(s,p,w,l,except)));if(q){found.push({code:l.code,expiry:l.expiry,q});remaining-=q;}if(!remaining)break;}
 check(!remaining,"No hay disponibilidad en las partidas seleccionadas");return found;
}
export function assigned27(s,id){return id?all(s,"SELECT code,expiry,q FROM reserve_lot27 WHERE reservation=?",id):[];}
export function recordReserve27(s,r,w,plan){for(const l of plan)put(s,"INSERT INTO reserve_lot27(reservation,product,warehouse,code,expiry,q) VALUES(?,?,?,?,?,?)",r.id,r.Producto,w,l.code,l.expiry,l.q);}
export function reservationOp27(s,d,cmd,u,rights,post){
 check(rights.reserve.includes("toggle")&&rights.reserve.includes("create"),"Sin permiso de gestión de reservas");
 const r=d.reserve.find(x=>x.id===cmd.id&&x.Estado==="Reservada");check(r,"Reserva activa requerida");
 const w=get(s,"SELECT warehouse FROM reserve14 WHERE reservation=?",r.id).warehouse,a=cmd.data||{},reason=note(a.Motivo);
 if(cmd.op==="reassignReserve27"){
  const plan=reservationPlan27(s,r.Producto,w,r.Cantidad,String(a.LoteReserva||""),r.id);
  put(s,"DELETE FROM reserve_lot27 WHERE reservation=?",r.id);recordReserve27(s,r,w,plan);touch(s);
  put(s,"INSERT INTO reservation_event27(reservation,actor,action,detail) VALUES(?,?,?,?)",r.id,u.Usuario,"Reasignación",JSON.stringify({reason,plan}));return r.id;
 }
 const q=num(a.Cantidad,1,r.Cantidad-1),prior=structuredClone(d),p=physical(d,r.Producto);
 const plan=assigned27(s,r.id);let selected=[];
 if(plan.length){selected=takePlan(plan,q);put(s,"DELETE FROM reserve_lot27 WHERE reservation=?",r.id);recordReserve27(s,r,w,plan);}
 r.Cantidad-=q;p.Reserva-=q;d.version++;save(s,d,prior);
 const child=post({k:"reserve",data:{Paciente:r.Paciente,Producto:r.Producto,Cantidad:q,Vence:r.Vence,Almacén:w}},{reservePlan27:selected.length?selected:undefined});
 put(s,"INSERT INTO reservation_event27(reservation,actor,action,detail) VALUES(?,?,?,?)",r.id,u.Usuario,"División",JSON.stringify({reason,child:child.id,quantity:q}));return child.id;
}
export function takePlan(plan,n){
 const taken=[];let left=n;
 for(const l of plan){const q=Math.min(left,l.q);if(q){taken.push({...l,q});l.q-=q;left-=q;}if(!left)break;}
 check(!left,"Cantidad en tránsito o reserva insuficiente");for(let i=plan.length-1;i>=0;i--)if(!plan[i].q)plan.splice(i,1);return taken;
}
export const serialPolicy27=(s,p)=>!!get(s,"SELECT product FROM serial_policy27 WHERE product=?",p);
export function serialCodes27(raw,n){
 const a=Array.isArray(raw)?raw:String(raw||"").split(/[;,\n]+/);const codes=a.map(x=>String(x).trim()).filter(Boolean).map(x=>x.startsWith("SER:")?x:"SER:"+x);
 check(codes.length===n&&new Set(codes).size===n&&codes.every(x=>/^SER:[A-Za-z0-9._/-]{1,90}$/.test(x)),"Registra un número de serie único por unidad (alfanumérico)");
 return codes;
}
export function serialIn27(s,p,w,allocation,allowExisting){
 if(!serialPolicy27(s,p))return;
 for(const l of allocation){check(l.q===1&&/^SER:[A-Za-z0-9._/-]{1,90}$/.test(l.code),"Producto seriado: una serie por unidad");
  const existing=all(s,"SELECT * FROM lot14 WHERE product=? AND code=?",p,l.code);
  check(!existing.some(x=>x.quantity>0)&&(!existing.length||allowExisting),"Serie ya registrada o en existencia");}
 check(new Set(allocation.map(l=>l.code)).size===allocation.length,"Serie duplicada en la operación");
}
export function layerMovement27(s,m,p,before,cmd,result,ctx,queue){
 const n=Math.abs(m.Cambio),w=m.Almacén,source=result.id;let pieces=[],value=0,averageIncoming=0;
 const avg=get(s,"SELECT quantity,value FROM cost_average27 WHERE product=? AND warehouse=?",p.id,w)||{quantity:0,value:0};
 const averageOutgoing=m.Cambio<0?(n===avg.quantity?avg.value:Math.round(avg.value*n/avg.quantity)):0;
 const current=all(s,"SELECT * FROM cost_layer27 WHERE product=? AND warehouse=? AND quantity>0 ORDER BY id",p.id,w);
 if(m.Cambio<0){let left=n;for(const l of current){const q=Math.min(left,l.quantity);if(!q)break;const cost=q===l.quantity?l.value:Math.round(l.value*q/l.quantity);put(s,"UPDATE cost_layer27 SET quantity=quantity-?,value=value-? WHERE id=?",q,cost,l.id);pieces.push({layer:l.id,q,value:cost,day:l.day,source:l.source});value+=cost;left-=q;}check(!left,"Capas PEPS insuficientes");if(cmd.k==="transfer"){queue.push(...pieces);queue.avg=averageOutgoing;}}
 else {
  if(cmd.k==="transfer"){pieces=queue.splice(0);averageIncoming=queue.avg;check(sum(pieces)===n,"Capas de transferencia incompletas");}
  else{
   const purchased=ctx.purchaseLines?.find(l=>l.product===p.id&&l.warehouse===w);
   const cost=ctx.interbranch?.value??(cmd.k==="purchase"?(purchased?.base??net(result.Total)):n*(before.prod.find(x=>x.id===p.id)?.Costo??p.Costo));
   pieces=[{q:n,value:cost,day:m.Fecha,source}];averageIncoming=cost;
  }
  for(const l of pieces){put(s,"INSERT INTO cost_layer27(product,warehouse,day,source,initial_q,initial_value,quantity,value) VALUES(?,?,?,?,?,?,?,?)",p.id,w,l.day,l.source,l.q,l.value,l.q,l.value);value+=l.value;}
 }
 put(s,"INSERT INTO cost_average27(product,warehouse,quantity,value) VALUES(?,?,?,?) ON CONFLICT(product,warehouse) DO UPDATE SET quantity=excluded.quantity,value=excluded.value",p.id,w,avg.quantity+m.Cambio,avg.value+averageIncoming-averageOutgoing);
 const totals=get(s,"SELECT COALESCE(SUM(quantity),0) q, COALESCE(SUM(value),0) v FROM cost_layer27 WHERE product=? AND warehouse=?",p.id,w);
 put(s,"INSERT INTO cost_move27 VALUES(?,?,?,?,?,?,?,?,?,?)",m.id,p.id,w,m.Fecha,m.Cambio,value,Math.abs(m.Cambio)*(before.prod.find(x=>x.id===p.id)?.Costo??p.Costo),totals.q,totals.v,JSON.stringify(pieces));
}
const canonical=a=>JSON.stringify(a.slice().sort((x,y)=>x.code.localeCompare(y.code)||x.expiry.localeCompare(y.expiry)));
function parseCount(raw){
 const list=Array.isArray(raw)?raw:String(raw||"").split(/\n/).filter(x=>x.trim()).map(x=>{const [code,expiry,q]=x.split("|");return {code:code?.trim(),expiry:expiry?.trim(),q:q?.trim()};});
 check(list.length<=500,"Máximo 500 partidas");const result=list.map(l=>{const code=String(l.code||""),expiry=String(l.expiry||""),q=num(l.q,0);check(code.length<=100&&(!expiry||code&&/^\d{4}-\d{2}-\d{2}$/.test(expiry)&&Number.isFinite(Date.parse(expiry))&&new Date(expiry).toISOString().slice(0,10)===expiry),"Lote/fecha inválido");return {code,expiry,q};}).filter(l=>l.q);
 check(new Set(result.map(l=>l.code+"|"+l.expiry)).size===result.length,"Partida repetida");return result;
}
export const stockOps27=["serialPolicy27","categoryLot27","openBlind27","captureBlind27","reviewBlind27","replenish27","dismissProposal27"];
export function stockAction27(s,d,cmd,u,rights,post,users,purchase){
 const a=cmd.data||{},op=cmd.op,id=cmd.id,admin=rights.stock.includes("manageInventory26");
 if(op==="captureBlind27"){
  const h=get(s,"SELECT * FROM count_job27 WHERE id=?",id);check(rights.stock.includes("count")&&h?.state==="Captura"&&(h.first_user===u.Usuario||h.second_user===u.Usuario),"Conteo no asignado");
  const first=h.first_user===u.Usuario;check(!(first?h.first_count:h.second_count),"Captura ya enviada");
  const c=canonical(parseCount(a.Partidas));put(s,first?"UPDATE count_job27 SET first_count=? WHERE id=?":"UPDATE count_job27 SET second_count=? WHERE id=?",c,id);
  const updated=get(s,"SELECT * FROM count_job27 WHERE id=?",id);if(updated.first_count&&updated.second_count)put(s,"UPDATE count_job27 SET state='Revisión' WHERE id=?",id);touch(s);return id;
 }
 check(admin,"Sin permiso de administración de inventario");
 if(op==="serialPolicy27"){const p=physical(d,a.Producto);check(p.Stock===0&&!serialPolicy27(s,p.id),"Activa serialización solo en producto sin existencias ni política previa");put(s,"INSERT INTO serial_policy27 VALUES(?,?,?)",p.id,u.Usuario,note(a.Motivo));touch(s);return p.id;}
 if(op==="categoryLot27"){const ps=d.prod.filter(p=>p.Categoría===a.Categoría&&p.Categoría!=="Servicio");check(ps.length&&["Sí","No"].includes(a.Obligatorio),"Categoría o política inválida");const reason=note(a.Motivo);for(const p of ps)put(s,"INSERT INTO lot_policy26(product,required,actor,reason) VALUES(?,?,?,?) ON CONFLICT(product) DO UPDATE SET required=excluded.required,actor=excluded.actor,reason=excluded.reason",p.id,+(a.Obligatorio==="Sí"),u.Usuario,reason);touch(s);return a.Categoría;}
 if(op==="openBlind27"){
  const p=physical(d,a.Producto),w=warehouse(d,a.Almacén),first=String(a.Primero),second=String(a.Segundo);
  check(first!==second&&users.includes(first)&&users.includes(second),"Selecciona dos contadores físicos distintos autorizados");
  check(!get(s,"SELECT id FROM count_job27 WHERE product=? AND warehouse=? AND state IN ('Captura','Revisión')",p.id,w),"Ya existe conteo independiente");
  const ref=crypto.randomUUID(),expected=canonical(lotRows(s,p.id,w).map(l=>({code:l.code,expiry:l.expiry,q:l.quantity}))),latest=d.move.find(m=>m.Producto===p.id&&m.Almacén===w)?.id||"";
  put(s,"INSERT INTO count_job27(id,warehouse,product,first_user,second_user,creator,day,latest,expected,state,reason) VALUES(?,?,?,?,?,?,?,?,?,'Captura',?)",ref,w,p.id,first,second,u.Usuario,today(),latest,expected,note(a.Motivo));touch(s);return ref;
 }
 if(op==="reviewBlind27"){
  const h=get(s,"SELECT * FROM count_job27 WHERE id=?",id);check(h&&["Captura","Revisión"].includes(h.state)&&u.Usuario!==h.first_user&&u.Usuario!==h.second_user,"Tercera persona requerida");
  check(["Aprobada","Rechazada"].includes(a.Decisión),"Decisión inválida");const reason=note(a.Motivo);
  if(a.Decisión==="Aprobada"){
   check(h.state==="Revisión"&&h.first_count===h.second_count,"Recuentos no coinciden; rechaza y repite");
   check((d.move.find(m=>m.Producto===h.product&&m.Almacén===h.warehouse)?.id||"")===h.latest,"Hubo movimientos; repite conteo");
   const old=JSON.parse(h.expected),next=JSON.parse(h.first_count);check(canonical(lotRows(s,h.product,h.warehouse).map(l=>({code:l.code,expiry:l.expiry,q:l.quantity})))===h.expected,"Partidas cambiaron");
   const changes=[...old.map(l=>({...l,delta:(next.find(x=>same(x,l))?.q||0)-l.q})),...next.filter(l=>!old.some(x=>same(x,l))).map(l=>({...l,delta:l.q}))].filter(l=>l.delta);
   for(const l of changes.sort((a,b)=>a.delta-b.delta))post({k:"adjust",data:{Fecha:today(),Producto:h.product,Almacén:h.warehouse,Tipo:l.delta>0?"Entrada":"Salida",Cantidad:Math.abs(l.delta),LotePartida:l.code,VencePartida:l.delta>0?l.expiry:"",Motivo:"Conteo doble "+id.slice(0,8)+" · "+reason,Series27:l.code.startsWith("SER:")?l.code:""}},{countExact27:l});
  }
  put(s,"UPDATE count_job27 SET state=?,reviewer=?,decision=? WHERE id=?",a.Decisión,u.Usuario,reason,id);touch(s);return id;
 }
 const r=get(s,"SELECT * FROM reorder_proposal27 WHERE id=?",Number(id));check(r&&(r.state==="Pendiente"||(op==="dismissProposal27"&&r.state==="Solicitada")),"Propuesta no pendiente");const reason=note(a.Motivo);
 let ref=null;if(op==="replenish27"){check(rights.purchase.includes("requestPurchase"),"Sin permiso de solicitud de compra");const now=proposalRows27(s,d,r.warehouse).find(x=>x.id===r.product);check(now?.proposal>0,"La necesidad de reposición ya no está vigente");ref=purchase({k:"purchase",op:"request15",data:{Lineas:[{Producto:r.product,Cantidad:Math.min(r.quantity,now.proposal)}],Motivo:"Reposición "+r.warehouse+" · "+reason}});}
 put(s,"UPDATE reorder_proposal27 SET state=?,request=?,actor=?,reason=? WHERE id=?",ref?"Solicitada":"Descartada",ref?Number(ref):r.request,u.Usuario,reason,r.id);touch(s);return String(id);
}
export function countView27(s,d,u,rights){
 if(u.Rol==="Contador físico"){
  d.prod=all(s,"SELECT id,Nombre,SKU,Código,Categoría FROM prod");d.warehouse=all(s,"SELECT id,Nombre FROM warehouse");d.AlmacenesInventario=d.warehouse;
  d.Controles27=all(s,"SELECT id,warehouse,product,first_user,second_user,state,reason,first_count,second_count FROM count_job27 WHERE first_user=? OR second_user=?",u.Usuario,u.Usuario).map(h=>({id:h.id,warehouse:h.warehouse,product:h.product,state:h.state,reason:h.reason,submitted:!!(h.first_user===u.Usuario?h.first_count:h.second_count)}));
 }else if(rights.stock.includes("manageInventory26")){d.Controles27=all(s,"SELECT * FROM count_job27 ORDER BY day DESC LIMIT 200");d.Propuestas27=all(s,"SELECT * FROM reorder_proposal27 ORDER BY id DESC LIMIT 200");}
 for(const p of d.prod)if(u.Rol!=="Contador físico")p.Seriado27=serialPolicy27(s,p.id);
 for(const r of d.reserve)r.Partidas27=assigned27(s,r.id);
}
export function forecast27(s,d,w,date){
 const cutoff=n=>new Date(Date.parse(date)-n*86400000).toISOString().slice(0,10),start=cutoff(89),recent=cutoff(29);
 return d.prod.filter(p=>p.Categoría!=="Servicio").map(p=>{
  const ms=d.move.filter(m=>m.Producto===p.id&&m.Almacén===w&&m.Fecha>=start&&m.Fecha<=date&&(/^(Venta · |Devolución |NCC17-)/.test(m.Concepto)));
  const demand=xs=>Math.max(0,-xs.reduce((n,m)=>n+m.Cambio,0)),last=demand(ms.filter(m=>m.Fecha>=recent)),older=demand(ms.filter(m=>m.Fecha<recent));
  const forecast=0.7*last/30+0.3*older/60;
  const layers=all(s,"SELECT * FROM cost_layer27 WHERE product=? AND warehouse=? AND quantity>0 ORDER BY id",p.id,w),moves=all(s,"SELECT * FROM cost_move27 WHERE product=? AND warehouse=? AND day>=? AND day<=?",p.id,w,recent,date);
  const cogs=moves.filter(m=>m.quantity<0&&d.move.some(x=>x.id===m.movement&&x.Concepto.startsWith("Venta · "))).reduce((n,m)=>n+m.average_value,0);
  const returns=moves.filter(m=>m.quantity>0).reduce((n,m)=>{const movement=d.move.find(x=>x.id===m.movement);if(!movement)return n;const partial=get(s,"SELECT cost FROM sale_note17 WHERE id=?",movement.Concepto);if(partial)return n+partial.cost;if(movement.Concepto.startsWith("Devolución ")){const sale=d.sale.find(x=>x.id===movement.Concepto.slice("Devolución ".length));return n+(sale?.Detalle.find(l=>l.product===p.id)?.Costo||0)*m.quantity;}return n;},0);
  const snapshots=all(s,"SELECT * FROM value14 WHERE product=? AND warehouse=? ORDER BY id",p.id,w);let daily=0,covered=true;for(let i=0;i<30;i++){const cut=cutoff(i),valid=snapshots.filter(v=>v.day<=cut),last=valid.at(-1);if(!last||snapshots.some(v=>v.id<last.id&&v.day>cut)){covered=false;break;}daily+=last.value;}
  const first=all(s,"SELECT day FROM cost_layer27 WHERE product=? AND warehouse=? ORDER BY id LIMIT 1",p.id,w)[0];
  const rotationCost=covered&&first?.day<=recent&&daily>0?Math.max(0,cogs-returns)/(daily/30):null;
  return {id:p.id,forecast,localAverage:get(s,"SELECT value FROM cost_average27 WHERE product=? AND warehouse=?",p.id,w)?.value||0,days:forecast>0?(p.ubicación?.[w]||0)/forecast:null,fifo:layers.reduce((n,l)=>n+l.value,0),layers,average:p.Costo*(p.ubicación?.[w]||0),cogs,returns,rotationCost};
 });
}
function proposalRows27(s,d,w){
 const rules=all(s,"SELECT * FROM reorder26 WHERE warehouse=? AND revoked IS NULL AND start<=? AND finish>=?",w,today(),today());if(!rules.length)return [];
 const enabled=new Set(rules.map(r=>r.product)),filtered={...d,prod:d.prod.filter(p=>enabled.has(p.id))};
 const report=inventoryReport26(s,filtered,today(),w,false),pred=forecast27(s,filtered,w,today());
 return report.rows.map(r=>{const rule=rules.find(x=>x.product===r.id);const forecast=pred.find(p=>p.id===r.id)?.forecast||0;
  const point=rule?Math.max(rule.minimum,Math.ceil(forecast*rule.lead)+rule.safety):null;
  return {...r,forecast,proposal:rule&&r.available<=point?Math.max(0,rule.maximum-r.available):0};
 });
}
export function refreshReplenishment27(s,d){
 let n=0;for(const w of d.warehouse)for(const r of proposalRows27(s,d,w.id).filter(r=>r.proposal>0)){
  if(get(s,"SELECT id FROM reorder_proposal27 WHERE product=? AND warehouse=? AND state IN ('Pendiente','Solicitada')",r.id,w.id))continue;
  const x=put(s,"INSERT INTO reorder_proposal27(product,warehouse,day,quantity,forecast,state) VALUES(?,?,?,?,?,'Pendiente') ON CONFLICT(product,warehouse,day) DO NOTHING",r.id,w.id,today(),r.proposal,r.forecast);n+=Number(x.changes);
 }if(n)touch(s);return n;
}
export function verifyInventory27(s){
 const d=load(s);for(const p of d.prod)for(const w of d.warehouse){const v=get(s,"SELECT COALESCE(SUM(quantity),0) q,COALESCE(SUM(value),0) v FROM cost_layer27 WHERE product=? AND warehouse=?",p.id,w.id);check(v.q===(p.ubicación?.[w.id]||0),"Capas PEPS no concilian");check((get(s,"SELECT quantity FROM cost_average27 WHERE product=? AND warehouse=?",p.id,w.id)?.quantity||0)===v.q,"Promedio auxiliar no concilia");}
 for(const r of d.reserve.filter(r=>r.Estado==="Reservada")){const a=assigned27(s,r.id);check(!a.length||sum(a)===r.Cantidad,"Asignación de reserva inconsistente");for(const l of a){const w=get(s,"SELECT warehouse FROM reserve14 WHERE reservation=?",r.id).warehouse;check((get(s,"SELECT quantity FROM lot14 WHERE product=? AND warehouse=? AND code=? AND expiry=?",r.Producto,w,l.code,l.expiry)?.quantity||0)>=reservedLot27(s,r.Producto,w,l),"Reserva asignada sin partida");}}
 for(const l of all(s,"SELECT * FROM lot14 WHERE quantity>0")){check(reservedLot27(s,l.product,l.warehouse,l)<=l.quantity,"Partida comprometida por encima de existencia");if(serialPolicy27(s,l.product))check(l.quantity===1&&l.code.startsWith("SER:"),"Serial no unitario");}
 for(const p of d.prod.filter(p=>serialPolicy27(s,p.id))){const ls=all(s,"SELECT code FROM lot14 WHERE product=? AND quantity>0",p.id);check(new Set(ls.map(l=>l.code)).size===ls.length,"Serie duplicada");}
}
export const transitOps27=["requestTransit27","authorizeTransit27","dispatchTransit27","receiveTransit27","returnTransit27"];
export function transitAction27(s,session,d,cmd,u,rights,places,scope,post,log){
 check(rights.transfer.includes("interbranch"),"Sin permiso para traslados");const a=cmd.data||{},site=session.site,op=cmd.op,reason=note(a.Motivo);
 const local=scope(s,site);
 const event=(id,action,q,ref)=>{put(s,"INSERT INTO transit_event27(transit,site,actor,action,quantity,ref,reason) VALUES(?,?,?,?,?,?,?)",id,site,u.id,action,q,ref||null,reason);log(s,u.Usuario,"Traslado en tránsito · "+action,site,id);};
 if(op==="requestTransit27"){
  const to=num(a.SedeDestino),origin=places.find(p=>p.id===site),dest=places.find(p=>p.id===to);check(origin&&dest&&origin.company===dest.company&&site!==to,"Destino inválido");
  const p=physical(d,a.Producto),w=warehouse(d,a.Origen),q=num(a.Cantidad),other=scope(s,to),dd=load(other),dw=warehouse(dd,a.Destino);
  const matches=dd.prod.filter(x=>x.SKU.trim().toLowerCase()===p.SKU.trim().toLowerCase()&&x.Categoría===p.Categoría);check(matches.length===1,"SKU destino no único");const target=matches[0];
  check(get(local,"SELECT unit FROM catalog7 WHERE product=?",p.id)?.unit===get(other,"SELECT unit FROM catalog7 WHERE product=?",target.id)?.unit,"Unidad base incompatible");
  check(serialPolicy27(local,p.id)===serialPolicy27(other,target.id),"Política de series distinta en destino");
  check((p.ubicación?.[w]||0)>=q,"Existencia insuficiente");
  const id=crypto.randomUUID();put(s,"INSERT INTO transit27(id,origin,destination,product,target_product,sku,warehouse,target_warehouse,quantity,status,proposer,reason) VALUES(?,?,?,?,?,?,?,?,?,'Solicitado',?,?)",id,site,to,p.id,target.id,p.SKU,w,dw,q,u.id,reason);event(id,"Solicitud",q);touch(local);return;
 }
 const r=get(s,"SELECT * FROM transit27 WHERE id=?",String(cmd.id));check(r&&places.some(p=>p.id===r.origin)&&places.some(p=>p.id===r.destination)&&places.find(p=>p.id===r.origin)?.company===places.find(p=>p.id===r.destination)?.company,"Traslado fuera de acceso");
 if(op==="authorizeTransit27"){check(site===r.destination&&r.status==="Solicitado"&&r.proposer!==u.id,"Revisión independiente en destino requerida");check(["Autorizar","Rechazar"].includes(a.Decisión),"Decisión inválida");put(s,"UPDATE transit27 SET status=?,reviewer=? WHERE id=?",a.Decisión==="Autorizar"?"Autorizado":"Rechazado",u.id,r.id);event(r.id,a.Decisión,0);touch(local);return;}
 if(op==="dispatchTransit27"){
  check(site===r.origin&&r.status==="Autorizado","Traslado no autorizado para despacho");const p=physical(d,r.product);
  const other=scope(s,r.destination),target=physical(load(other),r.target_product);check(p.SKU===r.sku&&target.SKU.trim().toLowerCase()===r.sku.trim().toLowerCase(),"SKU cambió");
  check(serialPolicy27(local,p.id)===serialPolicy27(other,target.id),"Política de series cambió");
  check(get(local,"SELECT active FROM catalog7 WHERE product=?",p.id)?.active!==0&&get(other,"SELECT active FROM catalog7 WHERE product=?",target.id)?.active!==0,"Producto inactivo");
  const document=String(a.Documento||"").trim();check(document.length>=3&&document.length<=100,"Referencia interna o guía requerida");
  const allocation=[],value=p.Costo*r.quantity;
  const out=post(local,d,structuredClone(d),{k:"adjust",data:{Fecha:today(),Producto:p.id,Almacén:r.warehouse,Tipo:"Salida",Cantidad:r.quantity,Motivo:"Despacho "+r.id.slice(0,8)+" · "+reason,Series27:a.Series27} },u,{interbranch:{value},outgoingLots:allocation});
  put(s,"UPDATE transit27 SET status='En tránsito',dispatch=?,unit_cost=?,allocation=?,remaining=?,document=? WHERE id=?",out.id,p.Costo,JSON.stringify(allocation),JSON.stringify(allocation),document,r.id);event(r.id,"Despacho",r.quantity,out.id);return;
 }
 check(["En tránsito","Parcial"].includes(r.status),"No existen unidades en tránsito");
 const plan=JSON.parse(r.remaining),n=num(a.Cantidad,1,sum(plan)),back=op==="returnTransit27";
 check(site===(back?r.origin:r.destination),"Opera desde sede correspondiente");
 if(!back)check(r.proposer!==u.id,"Otro usuario debe confirmar recepción");
 const p=physical(d,back?r.product:r.target_product),w=back?r.warehouse:r.target_warehouse;
 const chosen=takePlan(plan,n);
 const incoming=post(local,d,structuredClone(d),{k:"adjust",data:{Fecha:today(),Producto:p.id,Almacén:w,Tipo:"Entrada",Cantidad:n,Motivo:(back?"Devolución tránsito ":"Recepción tránsito ")+r.id.slice(0,8)+" · "+reason}},u,{interbranch:{value:n*r.unit_cost},incomingLots:chosen});
 const status=plan.length?"Parcial":back?"Devuelto":"Recibido";
 put(s,"UPDATE transit27 SET status=?,remaining=? WHERE id=?",status,JSON.stringify(plan),r.id);event(r.id,back?"Devolución":"Recepción",n,incoming.id);
}
export function transitView27(s,site){return all(s,"SELECT * FROM transit27 WHERE origin=? OR destination=? ORDER BY created DESC LIMIT 200",site,site).map(r=>{const x={...r};delete x.unit_cost;return {...x,pending:r.remaining?sum(JSON.parse(r.remaining)):r.status==="Rechazado"?0:r.quantity,events:all(s,"SELECT id,action,quantity,site,stamp,reason,ref FROM transit_event27 WHERE transit=? ORDER BY id",r.id)};});}
export function verifyTransit27(s,scope){
 for(const r of all(s,"SELECT * FROM transit27")){
  const ev=all(s,"SELECT * FROM transit_event27 WHERE transit=?",r.id);
  if(!r.dispatch){check(!ev.some(e=>["Despacho","Recepción","Devolución"].includes(e.action)),"Traslado no despachado tiene movimientos");continue;}
  const outbound=ev.find(e=>e.action==="Despacho"),received=ev.filter(e=>["Recepción","Devolución"].includes(e.action));
  check(outbound?.quantity===r.quantity&&sum(JSON.parse(r.allocation))===r.quantity&&received.reduce((n,x)=>n+x.quantity,0)+sum(JSON.parse(r.remaining))===r.quantity,"Traslado no concilia físicamente");
  for(const e of [outbound,...received]){const local=scope(s,e.site),a=get(local,"SELECT Cantidad,Tipo FROM adjust WHERE id=?",e.ref),side=e.action==="Despacho"?"Debe":"Haber";check(a?.Cantidad===e.quantity&&a.Tipo===(e.action==="Despacho"?"Salida":"Entrada"),"Ajuste de tránsito inconsistente");if(r.unit_cost)check(get(local,"SELECT Total FROM journal WHERE Concepto=? AND "+side+"=?",e.ref,"16914")?.Total===r.unit_cost*e.quantity,"Cuenta puente no concilia");}
 }
}
export function verifyCompanySerial27(s,scope){
 const seen=new Set(),sites=all(s,"SELECT id,company FROM sites");
 const add=(company,sku,code)=>{const key=JSON.stringify([company,sku.trim().toLowerCase(),code]);check(!seen.has(key),"Serie duplicada en otra sede o en tránsito");seen.add(key);};
 for(const {id,company} of sites){const local=scope(s,id);for(const {product} of all(local,"SELECT product FROM serial_policy27")){const p=get(local,"SELECT SKU FROM prod WHERE id=?",product);for(const l of all(local,"SELECT code FROM lot14 WHERE product=? AND quantity>0",product))add(company,p.SKU,l.code);}}
 for(const r of all(s,"SELECT * FROM transit27 WHERE status IN ('En tránsito','Parcial')"))if(serialPolicy27(scope(s,r.origin),r.product)){const company=sites.find(x=>x.id===r.origin).company;for(const l of JSON.parse(r.remaining))add(company,r.sku,l.code);}
}
