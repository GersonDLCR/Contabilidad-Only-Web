import {check} from "./core.mjs";
import {today} from "./catalog.mjs";
import {date32} from "./sales32.mjs";
const one=(s,q,...a)=>s.prepare(q).get(...a),all=(s,q,...a)=>s.prepare(q).all(...a);
export function installDelivery47(sql){
 sql.exec(`CREATE TABLE IF NOT EXISTS delivery_order47(id INTEGER PRIMARY KEY,site INTEGER NOT NULL REFERENCES sites(id),order_id INTEGER NOT NULL,promise TEXT NOT NULL,reason TEXT NOT NULL,actor TEXT NOT NULL REFERENCES user(id),day TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT;
 CREATE INDEX IF NOT EXISTS delivery_order47_scope ON delivery_order47(site,order_id,id);
 CREATE TRIGGER IF NOT EXISTS delivery_order47_no_update BEFORE UPDATE ON delivery_order47 BEGIN SELECT RAISE(ABORT,'Historial protegido'); END;
 CREATE TRIGGER IF NOT EXISTS delivery_order47_no_delete BEFORE DELETE ON delivery_order47 BEGIN SELECT RAISE(ABORT,'Historial protegido'); END;`);
}
const canRead=rights=>["purchase","vendor","prod"].every(k=>rights[k].includes("read"));
export function deliveryView47(sql,site,d,rights){
 if(canRead(rights))d.EntregasCompra47=all(sql,"SELECT id,order_id,promise,reason,day,stamp FROM delivery_order47 WHERE site=? ORDER BY id DESC",site);
}
export function saveDelivery47(sql,local,site,u,rights,data){
 check(canRead(rights)&&rights.purchase.includes("requestPurchase"),"Sin permiso para negociar la entrega");
 check(Number.isSafeInteger(data.order)&&data.order>0,"Orden inválida");
 const o=one(local,"SELECT * FROM purchase_order15 WHERE id=?",data.order);
 check(o&&!o.cancelled&&!one(local,"SELECT purchase_order FROM order_close28 WHERE purchase_order=?",o.id),"Orden cerrada o inexistente");
 const ordered=one(local,"SELECT SUM(quantity) n FROM request_line15 WHERE request=?",o.request).n;
 const received=all(local,"SELECT purchase FROM receipt15 WHERE purchase_order=?",o.id).reduce((n,r)=>n+one(local,"SELECT COALESCE(SUM(quantity),0) n FROM receipt_line15 WHERE purchase=?",r.purchase).n,0);
 check(received<ordered,"Orden recibida completamente");
 const previous=one(sql,"SELECT id,promise FROM delivery_order47 WHERE site=? AND order_id=? ORDER BY id DESC LIMIT 1",site,o.id);
 check((previous?.id??null)===data.revision,"El compromiso cambió; recarga la página");
 check(previous||received===0,"La primera promesa debe registrarse antes de cualquier recepción");
 const day=today(),promise=date32(data.promise),reason=String(data.reason||"").trim();
 check(promise>=day&&promise<=new Date(Date.parse(day)+365*86400000).toISOString().slice(0,10),"Fecha de entrega fuera de los próximos 365 días");
 check(reason.length>=5&&reason.length<=200,"Motivo de 5 a 200 caracteres requerido");
 check(previous?.promise!==promise,"La fecha de entrega no cambió");
 sql.prepare("INSERT INTO delivery_order47(site,order_id,promise,reason,actor,day) VALUES(?,?,?,?,?,?)").run(site,o.id,promise,reason,u.id,day);
}
export function verifyDelivery47(sql,scope){
 for(const e of all(sql,"SELECT * FROM delivery_order47")){
  check(one(scope(sql,e.site),"SELECT id FROM purchase_order15 WHERE id=?",e.order_id),"Orden de entrega inexistente");
  check(date32(e.promise)>=date32(e.day)&&e.reason.length>=5&&e.reason.length<=200,"Compromiso de entrega inconsistente");
 }
}
