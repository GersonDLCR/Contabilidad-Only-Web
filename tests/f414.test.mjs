import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execute} from '../lib/security.mjs';
import {openDB,scope,verifyAll} from '../lib/sites.mjs';
import {load} from '../lib/store.mjs';
import {productView} from '../lib/products.mjs';
import {permissions} from '../lib/policy.mjs';
import {today} from '../lib/catalog.mjs';
import {createLimiter,jsonMedia} from '../lib/http-limit.mjs';
const password=()=>randomBytes(24).toString('hex')+'!Aa1';
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'mena-f414-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const key=password(),call=(cmd,token='')=>execute(cmd,token,dir);assert.equal(call({op:'setup',Clave:key}).status,200);
 const login=(Usuario='admin',Clave=key,nueva)=>{const z=call({op:'login',Usuario,Clave,nueva});assert(z.body.me,z.body.error);return z;};
 function client(auth){
  let current=auth.body;
  const send=(cmd,ok=true)=>{const r=call(cmd?{site:current.me.site,sid:current.me.sid,version:current.db.version,...cmd}:null,auth.cookie);assert.equal(r.status,ok?200:400,r.body.error);if(r.body.me)current=r.body;return r;};
  send.state=()=>current;send.auth=auth;return send;
 }
 const admin=client(login());
 const role=(Rol,extra={})=>{admin(null);const Usuario='f414-'+randomBytes(6).toString('hex'),Clave=password();admin({k:'user',data:{Nombre:'Perfil ficticio',Usuario,Rol,Clave,sites:[1],...extra}});return client(login(Usuario,Clave,password()));};
 return {dir,call,login,client,admin,role,key};
}
test('F4-14: auditoría por sede, fechas Lima, paginación estable y permisos',t=>{
 const {dir,admin,role}=fixture(t);
 admin({k:'branch',data:{Nombre:admin.state().me.places[0].Nombre,Sede:'Sucursal ficticia F414'}});
 const db=openDB(dir);
 try{
  const insert=db.prepare("INSERT INTO events(at,actor,action,site,ref) VALUES(?,?,?,?,?)");
  for(let i=0;i<125;i++)insert.run('2026-12-01 12:00:00','Ficticio','Evento prueba',1,'filtro-54');
  insert.run('2026-12-02 04:59:59','Ficticio','Evento prueba',1,'filtro-54');
  insert.run('2026-12-02 05:00:00','Ficticio','Evento prueba',1,'filtro-54');
  insert.run('2026-12-01 13:00:00','Ficticio','Evento prueba',2,'filtro-54');
  insert.run('2026-12-01 14:00:00','Ficticio','Evento prueba',null,'filtro-54');
  assert.throws(()=>db.exec("DELETE FROM events"),/Historial protegido/);
 }finally{db.close();}
 const data={from:'2026-12-01',to:'2026-12-01',query:'filtro-54',scope:'site'};
 const query=(who,extra={},ok=true)=>who({op:'audit54',data:{...data,...extra}},ok).body.audit;
 const first=query(admin),second=query(admin,{before:first.next}),third=query(admin,{before:second.next});
 assert.deepEqual([first.rows.length,second.rows.length,third.rows.length],[50,50,26]);assert.equal(third.next,null);assert.equal(new Set([...first.rows,...second.rows,...third.rows].map(r=>r.id)).size,126);
 assert(first.rows.every(r=>r.site===1));assert.equal(first.rows[0].at,'2026-12-02 04:59:59');
 const all=query(admin,{scope:'all'});assert(all.rows.some(r=>r.site===2));assert(all.rows.some(r=>r.site===null));
 const auditor=role('Auditor');assert(query(auditor).rows.every(r=>r.site===1));query(auditor,{scope:'all'},false);query(auditor,{before:'invalid'},false);
 auditor({op:'audit54',site:2,data},false);
 const cashier=role('Cajero');query(cashier,{},false);
 query(admin,{from:'2024-01-01'},false);
 const verify=openDB(dir);try{verifyAll(verify);}finally{verify.close();}
});
test('F4-14: revocación confirmada, tope de sesiones y cambio de sede o perfil',t=>{
 const {call,login,client,admin,role,key}=fixture(t);
 const second=login(),sid=second.body.me.sid;
 assert.equal(call({op:'revoke',sid:admin.state().me.sid,data:{sid}}).purgeSire,undefined);
 assert.equal(admin({op:'revoke',data:{sid}}).purgeSire.includes(sid),true);
 assert(call(null,second.cookie).body.login);
 admin({k:'branch',data:{Nombre:admin.state().me.places[0].Nombre,Sede:'Sucursal sesión demo'}});
 const old=admin.state().me.sid;assert(admin({op:'switch',data:{site:2}}).purgeSire.includes(old));
 const vendor=role('Vendedor',{additionalRole:'Recepcionista',additionalDeny:[]});const prior=vendor.state().me.sid;
 assert.deepEqual(vendor({op:'switchRole42',data:{role:'Recepcionista'}}).purgeSire,[prior]);assert.notEqual(vendor.state().me.sid,prior);
 const sessions=Array.from({length:9},()=>login());const latest=sessions.at(-1);assert(latest.body.me.sessions.filter(s=>s.Usuario==='admin').length<=8);
 assert(latest.purgeSire?.length>0);assert(call(null,sessions[0].cookie).body.login);
 const auth=client(latest),sidList=auth.state().me.sessions.filter(s=>s.Usuario==='admin').map(s=>s.sid),rev=auth({op:'password',data:{actual:key,nueva:password()}});
 assert.deepEqual(new Set(rev.purgeSire),new Set(sidList));assert(call(null,latest.cookie).body.login);
});
test('F4-14: historial de precios por lote coincide con consultas individuales en dos sedes',t=>{
 const {dir,admin}=fixture(t);admin({k:'branch',data:{Nombre:admin.state().me.places[0].Nombre,Sede:'Sucursal catálogo'}});admin({op:'switch',data:{site:2}});admin({k:'prod',data:{Nombre:'Producto ficticio',SKU:'F414-1',Categoría:'Contacto',Precio:100,Costo:20,Stock:0,Mínimo:1,Máximo:15,Imagen:'Sin foto',Unidad:'Unidad',Activo:'Sí'}});
 const db=openDB(dir);
 try{
  for(const site of [1,2]){
   const s=scope(db,site),d=load(s),rights=permissions('Administrador'),p=d.prod[0];assert(p);
   for(let i=0;i<35;i++)s.prepare('INSERT INTO prices7(product,retail,wholesale,agreement,actor) VALUES(?,?,?,?,?)').run(p.id,i+1,i+1,i+1,'prueba');
   productView(s,d,rights);
   for(const x of d.prod){const expected=s.prepare('SELECT retail,wholesale,agreement,actor,created FROM prices7 WHERE product=? ORDER BY id DESC LIMIT 30').all(x.id);assert.equal(JSON.stringify(x.HistorialPrecios),JSON.stringify(expected));}
   assert.equal(p.HistorialPrecios.length,30);
  }
 }finally{db.close();}
});
test('F4-14: MIME JSON estricto y límite independiente de tráfico',()=>{
 assert(jsonMedia('Application/JSON; charset=utf-8'));assert(!jsonMedia('application/jsonx'));assert(!jsonMedia(null));
 const allow=createLimiter(3,2);assert(allow('a',1));assert(allow('a',1));assert(!allow('a',1));assert(!allow('b',1));assert(allow('b',60001));
});

test('F4-14: vencimiento automático conserva versión, stock y bitácora al consultar',t=>{
 const {dir,admin}=fixture(t),d=admin.state().db,p=d.prod.find(x=>x.Stock>(x.Reserva||0)+1),w=d.principal;assert(p);
 const tomorrow=new Date(Date.parse(today())+86400000).toISOString().slice(0,10);
 const r=admin({k:'reserve',data:{Paciente:d.pac[0].id,Producto:p.id,Cantidad:1,Vence:tomorrow,Almacén:w}}).body.db;
 const id=r.reserve[0].id,version=r.version,held=r.prod.find(x=>x.id===p.id).Reserva;
 const sql=openDB(dir);try{sql.prepare('UPDATE reserve SET Vence=? WHERE id=?').run('2000-01-01',id);}finally{sql.close();}
 const after=admin(null).body.db;assert.equal(after.reserve.find(x=>x.id===id).Estado,'Liberada');assert.equal(after.version,version+1);assert.equal(after.prod.find(x=>x.id===p.id).Reserva,held-1);
 assert.equal(admin(null).body.db.version,after.version);
 const check=openDB(dir);try{assert.equal(check.prepare("SELECT count(*) n FROM events WHERE action='Reserva vencida · liberación automática' AND ref=?").get(id).n,1);verifyAll(check);}finally{check.close();}
});
