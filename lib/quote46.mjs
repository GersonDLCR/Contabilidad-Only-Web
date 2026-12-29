import {check} from "./core.mjs";
import {today} from "./catalog.mjs";
import {date32} from "./sales32.mjs";
import {followKinds46,lossReasons46} from "./commercial46.mjs";
const one=(s,q,...a)=>s.prepare(q).get(...a),all=(s,q,...a)=>s.prepare(q).all(...a);
export function installQuote46(sql){
 sql.exec(`CREATE TABLE IF NOT EXISTS quote_followup46 (id INTEGER PRIMARY KEY,site INTEGER NOT NULL REFERENCES sites(id),quote TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('Sin respuesta','Contactado','En negociación','Interesado','Rechazada')),next TEXT,reason TEXT NOT NULL,actor TEXT NOT NULL REFERENCES user(id),day TEXT NOT NULL,created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT;
 CREATE INDEX IF NOT EXISTS quote_followup46_scope ON quote_followup46(site,quote,id DESC);
 CREATE TRIGGER IF NOT EXISTS quote_followup46_no_update BEFORE UPDATE ON quote_followup46 BEGIN SELECT RAISE(ABORT,'Historial protegido'); END;
 CREATE TRIGGER IF NOT EXISTS quote_followup46_no_delete BEFORE DELETE ON quote_followup46 BEGIN SELECT RAISE(ABORT,'Historial protegido'); END;`);
}
export function quoteFollowup46(sql,local,site,user,rights,data){
 check(rights.quote.includes("read")&&rights.quote.includes("state")&&rights.pac.includes("read"),"Sin permiso para seguimiento comercial");
 const q=one(local,"SELECT * FROM quote WHERE id=?",String(data.quote||""));
 check(q?.Estado==="Vigente","La cotización ya se procesó");
 check(followKinds46.includes(data.kind),"Resultado de contacto inválido");
 const prior=one(sql,"SELECT id FROM quote_followup46 WHERE site=? AND quote=? ORDER BY id DESC LIMIT 1",site,q.id);
 check((prior?.id??null)===data.revision,"El seguimiento cambió; recarga la página");
 const reason=String(data.reason||"").trim();check(reason.length>=5&&reason.length<=200,"Registra una nota comercial de 5 a 200 caracteres");
 const day=today(),next=data.next?date32(data.next):null;
 if(next)check(next>=day&&next<=new Date(Date.parse(day)+365*86400000).toISOString().slice(0,10),"Fecha de seguimiento fuera de los próximos 365 días");
 sql.prepare("INSERT INTO quote_followup46(site,quote,kind,next,reason,actor,day) VALUES(?,?,?,?,?,?,?)").run(site,q.id,data.kind,next,reason,user.id,day);
}
export function quoteRejection46(sql,site,user,cmd,result){
 if(cmd.k!=="quote"||cmd.op!=="state"||cmd.data.Estado!=="Rechazada")return;
 const reason=cmd.data.Motivo46||"Sin especificar";
 check(lossReasons46.includes(reason),"Motivo de rechazo inválido");
 sql.prepare("INSERT INTO quote_followup46(site,quote,kind,next,reason,actor,day) VALUES(?,?,'Rechazada',NULL,?,?,?)").run(site,result.id,reason,user.id,today());
}
export function quoteView46(sql,site,d,rights){
 if(!rights.quote.includes("read")||!rights.pac.includes("read"))return;
 d.SeguimientoCotizaciones46=all(sql,"SELECT id,quote,kind,next,reason,day,created FROM quote_followup46 WHERE site=? ORDER BY id DESC",site);
}
export function verifyQuote46(sql,scope){
 for(const e of all(sql,"SELECT * FROM quote_followup46")){
  const q=one(scope(sql,e.site),"SELECT Estado FROM quote WHERE id=?",e.quote);
  check(q,"Cotización de seguimiento inexistente");
  if(e.kind==="Rechazada")check(q.Estado==="Rechazada"&&lossReasons46.includes(e.reason)&&!e.next,"Motivo de rechazo inconsistente");
  else check(followKinds46.includes(e.kind)&&e.reason.length>=5&&e.reason.length<=200&&(!e.next||date32(e.next)>=date32(e.day)),"Seguimiento comercial inconsistente");
 }
}
