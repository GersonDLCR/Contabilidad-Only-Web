import {check} from "./core.mjs";
import {today} from "./catalog.mjs";
import {load} from "./store.mjs";
import {rotation} from "./views.mjs";
const all=(s,q,...v)=>s.prepare(q).all(...v),get=(s,q,...v)=>s.prepare(q).get(...v),put=(s,q,...v)=>s.prepare(q).run(...v);
const ddl=[
 "CREATE TABLE count_session26(id TEXT PRIMARY KEY,warehouse TEXT NOT NULL REFERENCES warehouse(id),actor TEXT NOT NULL,day TEXT NOT NULL,reason TEXT NOT NULL,state TEXT NOT NULL CHECK(state IN ('Captura','Pendiente','Aprobada','Rechazada')),reviewer TEXT,reviewed TEXT,decision TEXT) WITHOUT ROWID, STRICT",
 "CREATE TABLE count_line26(session TEXT NOT NULL REFERENCES count_session26(id),product TEXT NOT NULL REFERENCES prod(id),expected INTEGER NOT NULL,counted INTEGER,latest TEXT NOT NULL,lot TEXT NOT NULL DEFAULT '',expiry TEXT NOT NULL DEFAULT '',adjustment TEXT REFERENCES adjust(id),PRIMARY KEY(session,product)) WITHOUT ROWID, STRICT",
 "CREATE TABLE lot_policy26(product TEXT PRIMARY KEY REFERENCES prod(id),required INTEGER NOT NULL CHECK(required IN (0,1)),actor TEXT NOT NULL,reason TEXT NOT NULL) WITHOUT ROWID, STRICT",
 "CREATE TABLE lot_hold26(id INTEGER PRIMARY KEY,product TEXT NOT NULL REFERENCES prod(id),warehouse TEXT NOT NULL REFERENCES warehouse(id),code TEXT NOT NULL,expiry TEXT NOT NULL,actor TEXT NOT NULL,reason TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,released TEXT,reviewer TEXT,release_reason TEXT) STRICT",
 "CREATE TABLE reorder26(id INTEGER PRIMARY KEY,product TEXT NOT NULL REFERENCES prod(id),warehouse TEXT NOT NULL REFERENCES warehouse(id),start TEXT NOT NULL,finish TEXT NOT NULL,minimum INTEGER NOT NULL,maximum INTEGER NOT NULL,lead INTEGER NOT NULL,safety INTEGER NOT NULL,actor TEXT NOT NULL,reason TEXT NOT NULL,revoked TEXT,reviewer TEXT) STRICT"
];
export const inventoryTables26=["count_line26","count_session26","lot_hold26","lot_policy26","reorder26"];
export function installInventory26(sql,q){for(const x of ddl)sql.exec(q(x));}
export function installTransfer26(sql){sql.exec("CREATE TABLE transfer_request26(id TEXT PRIMARY KEY,origin INTEGER NOT NULL REFERENCES sites(id),destination INTEGER NOT NULL REFERENCES sites(id),command TEXT NOT NULL,actor TEXT NOT NULL REFERENCES user(id),state TEXT NOT NULL CHECK(state IN ('Pendiente','Aprobada','Rechazada')),created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,reviewer TEXT REFERENCES user(id),resolved TEXT,reason TEXT NOT NULL DEFAULT '',transfer TEXT REFERENCES branch_transfer14(id),CHECK(origin<>destination),CHECK(reviewer IS NULL OR reviewer<>actor)) WITHOUT ROWID, STRICT");}
const text=(v,min=5)=>{const x=String(v??"").trim();check(x.length>=min&&x.length<=200,"Indica motivo de "+min+" a 200 caracteres");return x;};
const num=(v,min=0,max=1000000)=>{const n=Number(v);check(v!==""&&v!=null&&Number.isInteger(n)&&n>=min&&n<=max,"Cantidad entera fuera de rango");return n;};
const day=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const touch=s=>put(s,"UPDATE control SET version=version+1 WHERE id=1");
const product=(d,id)=>{const p=d.prod.find(x=>x.id===id);check(p&&p.Categoría!=="Servicio","Producto físico requerido");return p;};
const loc=(d,id)=>{check(d.warehouse.some(w=>w.id===id),"Almacén inválido");return id;};
const latest=(d,p,w)=>d.move.find(m=>m.Producto===p&&m.Almacén===w)?.id||"";
export function held26(s,p,w,code,expiry){return !!get(s,"SELECT id FROM lot_hold26 WHERE product=? AND warehouse=? AND code=? AND expiry=? AND released IS NULL",p,w,code,expiry);}
export function lotRequired26(s,p){return get(s,"SELECT required FROM lot_policy26 WHERE product=?",p)?.required===1;}
export const stockOps26=["openCount26","recordCount26","submitCount26","reviewCount26","lotPolicy26","holdLot26","releaseLot26","reorder26","revokeReorder26"];
export function stockAction26(s,d,cmd,u,rights,post){
 const {op,id,data:a={}}=cmd,can=rights.stock.includes("count"),review=rights.stock.includes("approveCount");
 if(op==="openCount26"){
  check(can,"Sin permiso para contar");const w=loc(d,a.Almacén),reason=text(a.Motivo);
  const ids=Array.isArray(a.Productos)?a.Productos:d.prod.filter(p=>p.Categoría!=="Servicio"&&(p.ubicación?.[w]||0)>0).map(p=>p.id);
  check(ids.length>0&&ids.length<=500&&new Set(ids).size===ids.length,"Selecciona entre 1 y 500 productos distintos");
  check(!get(s,"SELECT id FROM count_session26 WHERE warehouse=? AND state IN ('Captura','Pendiente')",w),"Ya existe una sesión abierta en el almacén");
  const ref=crypto.randomUUID();put(s,"INSERT INTO count_session26(id,warehouse,actor,day,reason,state) VALUES(?,?,?,?,?,'Captura')",ref,w,u.Usuario,today(),reason);
  for(const id of ids){const p=product(d,id);put(s,"INSERT INTO count_line26(session,product,expected,latest) VALUES(?,?,?,?)",ref,p.id,p.ubicación?.[w]||0,latest(d,p.id,w));}
  touch(s);return ref;
 }
 if(["recordCount26","submitCount26","reviewCount26"].includes(op)){
  const h=get(s,"SELECT * FROM count_session26 WHERE id=?",String(id));check(h,"Sesión no disponible");
  if(op==="recordCount26"){
   check(can&&h.actor===u.Usuario&&h.state==="Captura","Solo el responsable puede capturar el conteo abierto");
   const line=get(s,"SELECT product FROM count_line26 WHERE session=? AND product=?",h.id,a.Producto);check(line,"Producto no incluido");
   const n=num(a.Contado),lot=String(a.Lote||"").trim(),expiry=String(a.Vence||"");
   check(lot.length<=100&&(!expiry||lot&&day(expiry)),"Lote/vencimiento inválidos");
   put(s,"UPDATE count_line26 SET counted=?,lot=?,expiry=? WHERE session=? AND product=?",n,lot,expiry,h.id,line.product);
  }else if(op==="submitCount26"){
   check(can&&h.actor===u.Usuario&&h.state==="Captura","Solo el responsable puede enviar");
   check(!get(s,"SELECT product FROM count_line26 WHERE session=? AND counted IS NULL",h.id),"Completa todos los conteos");
   put(s,"UPDATE count_session26 SET state='Pendiente' WHERE id=?",h.id);
  }else{
   check(review&&h.actor!==u.Usuario&&["Captura","Pendiente"].includes(h.state),"Se requiere otro usuario autorizado para resolver");
   check(["Aprobada","Rechazada"].includes(a.Decisión),"Decisión inválida");const reason=text(a.Motivo,10);
   if(a.Decisión==="Aprobada"){
    check(h.state==="Pendiente","Envía primero el conteo");
    const lines=all(s,"SELECT * FROM count_line26 WHERE session=?",h.id);
    for(const l of lines){const p=product(d,l.product);check(l.counted!==null&&latest(d,l.product,h.warehouse)===l.latest&&(p.ubicación?.[h.warehouse]||0)===l.expected,"Hay movimientos posteriores: rechaza y realiza un nuevo conteo");}
    for(const l of lines){
     const delta=l.counted-l.expected;if(!delta)continue;
     if(delta<0)check(!l.expiry,"Vencimiento solo en entrada");
     const ref=post({k:"adjust",data:{Fecha:today(),Producto:l.product,Almacén:h.warehouse,Tipo:delta>0?"Entrada":"Salida",Cantidad:Math.abs(delta),Motivo:"Conteo "+h.id.slice(0,8)+" · "+reason,LotePartida:l.lot,VencePartida:l.expiry}}).id;
     put(s,"UPDATE count_line26 SET adjustment=? WHERE session=? AND product=?",ref,h.id,l.product);
    }
   }
   put(s,"UPDATE count_session26 SET state=?,reviewer=?,reviewed=CURRENT_TIMESTAMP,decision=? WHERE id=?",a.Decisión,u.Usuario,reason,h.id);
  }
  touch(s);return h.id;
 }
 check(rights.stock.includes("manageInventory26"),"Sin permiso para configurar inventario");
 if(op==="lotPolicy26"){
  const p=product(d,a.Producto);check(["Sí","No"].includes(a.Obligatorio),"Política inválida");
  put(s,"INSERT INTO lot_policy26(product,required,actor,reason) VALUES(?,?,?,?) ON CONFLICT(product) DO UPDATE SET required=excluded.required,actor=excluded.actor,reason=excluded.reason",p.id,+(a.Obligatorio==="Sí"),u.Usuario,text(a.Motivo));touch(s);return p.id;
 }
 if(op==="holdLot26"){
  const p=product(d,a.Producto),w=loc(d,a.Almacén),code=String(a.Lote||""),expiry=String(a.Vence||"");
  check(get(s,"SELECT quantity FROM lot14 WHERE product=? AND warehouse=? AND code=? AND expiry=?",p.id,w,code,expiry)?.quantity>0&&!held26(s,p.id,w,code,expiry),"Partida no disponible o ya en cuarentena");
  const ref=put(s,"INSERT INTO lot_hold26(product,warehouse,code,expiry,actor,reason) VALUES(?,?,?,?,?,?)",p.id,w,code,expiry,u.Usuario,text(a.Motivo)).lastInsertRowid;touch(s);return String(ref);
 }
 if(op==="releaseLot26"){
  const h=get(s,"SELECT * FROM lot_hold26 WHERE id=? AND released IS NULL",Number(id));check(h,"Cuarentena no disponible");
  put(s,"UPDATE lot_hold26 SET released=CURRENT_TIMESTAMP,reviewer=?,release_reason=? WHERE id=?",u.Usuario,text(a.Motivo,10),h.id);touch(s);return String(id);
 }
 if(op==="reorder26"){
  const p=product(d,a.Producto),w=loc(d,a.Almacén),min=num(a.Mínimo),max=num(a.Máximo),lead=num(a.Plazo,0,365),safety=num(a.Seguridad);
  check(max>=min&&day(a.Desde)&&day(a.Hasta)&&a.Desde<=a.Hasta&&a.Hasta>=today(),"Rango de stock o vigencia inválidos");
  check(!all(s,"SELECT * FROM reorder26 WHERE product=? AND warehouse=?",p.id,w).some(r=>!r.revoked&&r.start<=a.Hasta&&r.finish>=a.Desde),"Ya existe una regla superpuesta");
  const ref=put(s,"INSERT INTO reorder26(product,warehouse,start,finish,minimum,maximum,lead,safety,actor,reason) VALUES(?,?,?,?,?,?,?,?,?,?)",p.id,w,a.Desde,a.Hasta,min,max,lead,safety,u.Usuario,text(a.Motivo)).lastInsertRowid;touch(s);return String(ref);
 }
 if(op==="revokeReorder26"){
  check(get(s,"SELECT id FROM reorder26 WHERE id=? AND revoked IS NULL",Number(id)),"Regla no disponible");
  put(s,"UPDATE reorder26 SET revoked=CURRENT_TIMESTAMP,reviewer=? WHERE id=?",u.Usuario,Number(id));touch(s);return String(id);
 }
 check(false,"Operación desconocida");
}
export function transferRequest26(sql,session,d,cmd,u,rights,places,scope,branchTransfer,post,log){
 check(rights.transfer.includes("interbranch"),"Sin permiso para traslado");
 const {op,id,data:a={}}=cmd,site=session.site;
 if(op==="requestTransfer26"){
  const target=num(a.SedeDestino,1),origin=places.find(p=>p.id===site),dest=places.find(p=>p.id===target);
  check(dest&&origin&&dest.company===origin.company&&site!==target,"Destino debe ser otra sede de la empresa");
  const p=product(d,a.Producto),w=loc(d,a.Origen),dst=load(scope(sql,target));loc(dst,a.Destino);const quantity=num(a.Cantidad,1);
  check((p.ubicación?.[w]||0)>=quantity,"Stock físico insuficiente");
  const q={Producto:p.id,Origen:w,SedeDestino:target,Destino:a.Destino,Cantidad:quantity,Motivo:text(a.Motivo)};
  const ref=crypto.randomUUID();put(sql,"INSERT INTO transfer_request26(id,origin,destination,command,actor,state) VALUES(?,?,?,?,?,'Pendiente')",ref,site,target,JSON.stringify(q),u.id);touch(scope(sql,site));log(sql,u.Usuario,"Inventario · solicitud traslado",site,ref);return;
 }
 const r=get(sql,"SELECT * FROM transfer_request26 WHERE id=? AND destination=?",String(id),site);
 check(r&&r.state==="Pendiente"&&r.actor!==u.id&&places.some(p=>p.id===r.origin),"Requiere otro usuario autorizado en sede destino");
 check(["Aprobada","Rechazada"].includes(a.Decisión),"Decisión inválida");const reason=text(a.Motivo,10);
 let ref=null;if(a.Decisión==="Aprobada"){
  const origin=places.find(p=>p.id===r.origin),dest=places.find(p=>p.id===site);check(origin?.company===dest?.company,"Sedes de distinta empresa");
  ref=branchTransfer(sql,r.origin,site,load(scope(sql,r.origin)),{data:JSON.parse(r.command)},u,scope,post);
  log(sql,u.Usuario,"Inventario · salida autorizada",r.origin,ref);log(sql,u.Usuario,"Inventario · recepción autorizada",site,ref);
 }
 put(sql,"UPDATE transfer_request26 SET state=?,reviewer=?,resolved=CURRENT_TIMESTAMP,reason=?,transfer=? WHERE id=?",a.Decisión,u.id,reason,ref,r.id);touch(scope(sql,site));touch(scope(sql,r.origin));log(sql,u.Usuario,"Inventario · decisión traslado",site,r.id);
}
export function inventory26View(s,d,rights,u){
 if(!rights.stock.includes("read")&&!rights.prod.includes("read"))return;
 const holds=all(s,"SELECT * FROM lot_hold26"),rules=all(s,"SELECT * FROM reorder26");
 for(const p of d.prod){
  p.LoteObligatorio26=lotRequired26(s,p.id);
  for(const l of p.Partidas||[])l.Cuarentena=holds.some(h=>h.product===p.id&&h.warehouse===l.Almacén&&h.code===l.Lote&&h.expiry===l.Vencimiento&&!h.released);
 }
 if(rights.stock.includes("read")){
  d.Cuarentenas26=holds;d.Reposicion26=rules;
  if(rights.stock.includes("count")){
   d.SesionesConteo26=all(s,"SELECT * FROM count_session26 ORDER BY day DESC LIMIT 50").map(h=>({...h,lines:all(s,"SELECT * FROM count_line26 WHERE session=?",h.id).map(l=>h.state==="Captura"&&h.actor===u.Usuario?{product:l.product,counted:l.counted,lot:l.lot,expiry:l.expiry}:l)}));
  }
 }
}
export function inventoryReport26(s,d,date,warehouse,canValue){
 check(day(date)&&date<=today()&&d.warehouse.some(w=>w.id===warehouse),"Corte o almacén inválido");
 const values=all(s,"SELECT * FROM value14 WHERE warehouse=? ORDER BY id",warehouse),moves=d.move.filter(m=>m.Almacén===warehouse),rules=all(s,"SELECT * FROM reorder26 WHERE warehouse=?",warehouse);
 const start=new Date(Date.parse(date)-29*86400000).toISOString().slice(0,10);
 const result=d.prod.filter(p=>p.Categoría!=="Servicio").map(p=>{
  const qty=p.ubicación?.[warehouse]||0,ms=moves.filter(m=>m.Producto===p.id),physical=qty-ms.filter(m=>m.Fecha>date).reduce((n,m)=>n+m.Cambio,0);
  const snapshots=values.filter(v=>v.product===p.id),eligible=snapshots.filter(v=>v.day<=date),last=eligible.at(-1),ambiguous=!!last&&snapshots.some(v=>v.id<last.id&&v.day>date);
  const metrics=rotation({...p,Stock:qty},ms,start,date,today());
  const rule=rules.find(r=>r.product===p.id&&!r.revoked&&r.start<=date&&r.finish>=date);
  const current=date===today(),lots=current?all(s,"SELECT * FROM lot14 WHERE product=? AND warehouse=? AND quantity>0",p.id,warehouse):[];
  const usable=current?lots.filter(l=>(!l.expiry||l.expiry>=date)&&!held26(s,p.id,warehouse,l.code,l.expiry)).reduce((n,l)=>n+l.quantity,0):null;
  const reserved=current?all(s,"SELECT reservation FROM reserve14 WHERE warehouse=?",warehouse).reduce((n,l)=>n+(d.reserve.find(r=>r.id===l.reservation&&r.Producto===p.id&&r.Estado==="Reservada")?.Cantidad||0),0):null;
  const available=current?Math.max(0,usable-reserved):null, demand=Math.max(0,metrics.SalidasNetas||0)/30;
  const reorder=rule?Math.max(rule.minimum,Math.ceil(demand*rule.lead)+rule.safety):null;
  const proposal=current&&rule&&available<=reorder?Math.max(0,rule.maximum-available):0;
  const reservationShortfall=current?Math.max(0,reserved-usable):null;
  const warning=physical<0||ambiguous||(!last&&physical!==0)||(last&&last.quantity!==physical);
  const value=canValue&&!warning?(last?.value||0):null;
  return {id:p.id,name:p.Nombre,family:get(s,"SELECT family FROM catalog7 WHERE product=?",p.id)?.family||"",physical,available,reservationShortfall,metrics,reorder,proposal,maximum:rule?.maximum??null,value,warning:Boolean(warning),expiring:current?lots.filter(l=>l.expiry&&l.expiry>=date&&l.expiry<=new Date(Date.parse(date)+30*86400000).toISOString().slice(0,10)).reduce((n,l)=>n+l.quantity,0):null};
 });
 if(canValue){const sorted=result.filter(r=>r.value>0).sort((a,b)=>b.value-a.value),sum=sorted.reduce((n,r)=>n+r.value,0);let cumulative=0;for(const r of sorted){r.abc=cumulative/sum<.8?"A":cumulative/sum<.95?"B":"C";cumulative+=r.value;}}
 return {date,warehouse,rows:result};
}
export function verifyInventory26(s){
 for(const h of all(s,"SELECT * FROM count_session26")){
  const lines=all(s,"SELECT * FROM count_line26 WHERE session=?",h.id);check(lines.length&&(!["Aprobada","Rechazada"].includes(h.state)||h.reviewer&&h.reviewer!==h.actor),"Sesión de conteo inconsistente");
  if(h.state==="Aprobada")for(const l of lines)check(l.counted!==null&&(l.counted===l.expected||l.adjustment),"Conteo aprobado sin ajuste");
 }
}

export function verifyTransfer26(sql){for(const r of all(sql,"SELECT * FROM transfer_request26")){const t=r.transfer?get(sql,"SELECT origin,destination FROM branch_transfer14 WHERE id=?",r.transfer):null;check(r.state==="Pendiente"?(!r.reviewer&&!r.transfer):r.reviewer&&r.reviewer!==r.actor&&r.resolved&&(r.state==="Aprobada"?t&&t.origin===r.origin&&t.destination===r.destination:!r.transfer),"Solicitud de traslado inconsistente");}}
