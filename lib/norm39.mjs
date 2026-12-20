import {check} from './core.mjs';
import {isDay} from './people-helpers.mjs';
import {decimal} from './money.mjs';
const all=(s,q,...a)=>s.prepare(q).all(...a),get=(s,q,...a)=>s.prepare(q).get(...a);
const regimes=['NRUS','RER','RMT','General'];
const validPeriod=p=>typeof p==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(p);
const txt=(x,min,max)=>{const v=String(x??'').trim();check(v.length>=min&&v.length<=max&&!/[\u0000-\u001f\u007f]/.test(v),'Referencia inválida');return v;};
const officialUrl=x=>{try{const u=new URL(x);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&['sunat.gob.pe','gob.pe','mef.gob.pe','elperuano.pe'].some(d=>u.hostname===d||u.hostname.endsWith('.'+d));}catch{return false;}};
export function installNorm39(s,q){
 for(const stmt of [
  "CREATE TABLE norm39(id INTEGER PRIMARY KEY,regime TEXT NOT NULL,period TEXT NOT NULL,kind TEXT NOT NULL,uit INTEGER NOT NULL CHECK(uit>0),due TEXT NOT NULL,source TEXT NOT NULL,ref TEXT NOT NULL,created_by TEXT NOT NULL,created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,status TEXT NOT NULL DEFAULT 'Borrador' CHECK(status IN ('Borrador','Aprobada','Retirada')),reviewer TEXT,reviewed TEXT,decision TEXT) STRICT",
  "CREATE TABLE norm_obligation39(obligation INTEGER PRIMARY KEY REFERENCES obligation19(id),norm INTEGER NOT NULL REFERENCES norm39(id),actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT",
  "CREATE TABLE fiscal_check39(id INTEGER PRIMARY KEY,profile INTEGER NOT NULL REFERENCES fiscal_profile19(id),state TEXT NOT NULL,condition TEXT NOT NULL,name TEXT NOT NULL,address TEXT NOT NULL,source TEXT NOT NULL,ref TEXT NOT NULL,actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT"
 ])s.exec(q(stmt));
}
export const normOps39=['normDraft39','normApprove39','normRetire39','normObligation39','profileReview39'];
export function normAction39(s,d,cmd,user,rights){
 const {op,id,data={}}=cmd;check((op==='profileReview39'?cmd.k==='doc':cmd.k==='sire')&&rights[cmd.k].includes('manageTax'),'Sin permiso para la revisión fiscal');
 const done=x=>{s.prepare('UPDATE control SET version=version+1 WHERE id=1').run();return String(x);};
 if(op==='normDraft39'){
  check(regimes.includes(data.Regimen)&&validPeriod(data.Periodo)&&isDay(data.Vence)&&data.Vence.slice(0,7)>=data.Periodo,'Régimen, periodo o vencimiento inválidos');
  const uit=decimal(data.UIT),source=txt(data.Fuente,10,400),kind=txt(data.Obligacion,3,120);
  check(uit>0&&uit<=10000000&&officialUrl(source),'UIT o URL de fuente oficial inválida');
  return done(s.prepare('INSERT INTO norm39(regime,period,kind,uit,due,source,ref,created_by) VALUES(?,?,?,?,?,?,?,?)').run(data.Regimen,data.Periodo,kind,uit,data.Vence,source,txt(data.Referencia,5,200),user.Usuario).lastInsertRowid);
 }
 if(op==='profileReview39'){
  const p=get(s,'SELECT * FROM fiscal_profile19 WHERE id=?',Number(id));
  check(p&&p.id===get(s,'SELECT id FROM fiscal_profile19 ORDER BY id DESC LIMIT 1')?.id,'Revisa el perfil fiscal vigente');
  check(['Activo','Suspensión temporal','Baja','Por revisar'].includes(data.Estado)&&['Habido','No habido','No hallado','Por revisar'].includes(data.Condicion),'Estado o condición inválidos');
  const source=txt(data.Fuente,10,400);check(officialUrl(source),'Indica una URL oficial');
  return done(s.prepare('INSERT INTO fiscal_check39(profile,state,condition,name,address,source,ref,actor) VALUES(?,?,?,?,?,?,?,?)').run(p.id,data.Estado,data.Condicion,txt(data.RazonSocial,3,200),txt(data.Direccion,3,250),source,txt(data.Referencia,5,200),user.Usuario).lastInsertRowid);
 }
 const row=get(s,'SELECT * FROM norm39 WHERE id=?',Number(id));check(row,'Norma inexistente');
 if(op==='normApprove39'){
  check(row.status==='Borrador'&&data.Confirmar===true,'Confirma una norma en borrador');
  check(!get(s,"SELECT id FROM norm39 WHERE regime=? AND period=? AND lower(kind)=lower(?) AND status='Aprobada'",row.regime,row.period,row.kind),'Retira primero la norma vigente para esta obligación');
  s.prepare("UPDATE norm39 SET status='Aprobada',reviewer=?,reviewed=CURRENT_TIMESTAMP,decision=? WHERE id=?").run(user.Usuario,txt(data.Referencia,5,200),row.id);
 }else if(op==='normRetire39'){
  check(row.status==='Aprobada','Norma aprobada requerida');
  s.prepare("UPDATE norm39 SET status='Retirada',decision=decision||' | Retiro: '||?,reviewer=reviewer||' / '||? WHERE id=?").run(txt(data.Referencia,5,200),user.Usuario,row.id);
 }else if(op==='normObligation39'){
  const p=get(s,'SELECT * FROM fiscal_profile19 ORDER BY id DESC LIMIT 1');
  check(row.status==='Aprobada'&&p?.regime===row.regime&&data.Periodo===row.period,'No extrapoles periodos; requiere norma aprobada y régimen del perfil vigente');
  check(!get(s,'SELECT id FROM obligation19 WHERE profile=? AND period=? AND lower(kind)=lower(?)',p.id,row.period,row.kind),'Obligación ya registrada');
  const o=s.prepare('INSERT INTO obligation19(profile,period,kind,due,source,actor) VALUES(?,?,?,?,?,?)').run(p.id,row.period,row.kind,row.due,row.source,user.Usuario);
  s.prepare('INSERT INTO norm_obligation39(obligation,norm,actor) VALUES(?,?,?)').run(o.lastInsertRowid,row.id,user.Usuario);return done(o.lastInsertRowid);
 }else check(false,'Acción normativa inválida');
 return done(row.id);
}
export function normView39(s,d,rights){
 if(rights.sire.includes('manageTax')){d.Normas39=all(s,'SELECT * FROM norm39 ORDER BY period DESC,id DESC');d.NormObligaciones39=all(s,'SELECT * FROM norm_obligation39');}
 if(rights.doc.includes('manageTax'))d.RevisionFiscal39=all(s,'SELECT * FROM fiscal_check39 ORDER BY id DESC');
}
export function verifyNorm39(s){
 for(const n of all(s,'SELECT * FROM norm39'))check(validPeriod(n.period)&&isDay(n.due)&&regimes.includes(n.regime)&&officialUrl(n.source)&&n.due.slice(0,7)>=n.period&&(!['Aprobada','Retirada'].includes(n.status)||n.reviewed&&n.reviewer),'Normativa de prueba incoherente');
 for(const link of all(s,'SELECT * FROM norm_obligation39')){const n=get(s,'SELECT * FROM norm39 WHERE id=?',link.norm),o=get(s,'SELECT * FROM obligation19 WHERE id=?',link.obligation);check(n&&o&&n.period===o.period&&n.kind===o.kind&&n.due===o.due&&n.source===o.source&&n.status!=='Borrador','Obligación normativa incoherente');}
}
