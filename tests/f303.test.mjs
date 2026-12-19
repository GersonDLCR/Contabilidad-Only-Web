import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync,writeFileSync,chmodSync,readFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {execute} from "../lib/security.mjs";
import {otp} from "../lib/factors.mjs";
import {openDB,log} from "../lib/sites.mjs";
import {seal} from "../lib/seal.mjs";
import {restorePlain} from "../lib/db-maintenance.mjs";
import {createLimiter} from "../lib/http-limit.mjs";
import {validateSecurityConfig} from "../lib/security-config.mjs";
import {modules} from "../lib/catalog.mjs";
const seed="GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",rescue="a".repeat(48),fresh="b".repeat(48),Clave="Clave-segura-2026!";
function fixture(t){
 const root=mkdtempSync(join(tmpdir(),"mena-f303-")),dir=join(root,"data");
 const old={...process.env};
 process.env.MENA_KEY_FILE=join(root,"key");
 process.env.MENA_AUDIT_KEY_FILE=join(root,"audit");
 writeFileSync(process.env.MENA_KEY_FILE,Buffer.alloc(32,3),{mode:0o600});
 writeFileSync(process.env.MENA_AUDIT_KEY_FILE,Buffer.alloc(32,4),{mode:0o600});
 t.after(()=>{for(const k of ["MENA_KEY_FILE","MENA_AUDIT_KEY_FILE","MENA_MODE","MENA_MFA_ROLES"]){if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];}rmSync(root,{recursive:true,force:true});});
 const call=(cmd,step=100,token="")=>execute(cmd,token,dir,step*30000);
 const login={op:"login",Usuario:"admin",Clave};
 return {root,dir,call,login};
}
const command=(r,op,data)=>({op,data,sid:r.body.me.sid,site:r.body.me.site,version:r.body.db.version});
test("F3-03: MFA obligatorio por rol, sin acceso anterior y sin desactivación",t=>{
 const {call,login}=fixture(t);call({op:"setup",Clave});
 const old=call(login);assert(old.cookie);
 process.env.MENA_MFA_ROLES="Administrador";
 assert(call(null,101,old.cookie).body.login);
 const pending=call(login,102);assert.equal(pending.body.enroll,true);assert(!pending.body.db);assert(!pending.cookie);
 const wrong=call({...login,enrollment:{seed,rescue,code:"wrong"}},102);assert.equal(wrong.status,400);
 const enrolled=call({...login,enrollment:{seed,rescue,code:otp(seed,102)}},102);
 assert(enrolled.body.login);assert(!enrolled.cookie);
 assert.equal(call({...login,code:otp(seed,102)},102).status,401);
 const auth=call({...login,code:otp(seed,103)},103);assert(auth.body.me.mfaRequired);
 assert.equal(call(command(auth,"factor",{actual:Clave,code:otp(seed,104)}),104,auth.cookie).status,400);
 assert(call(null,104,auth.cookie).body.me.mfa);
 // Recovery without device cannot yield a business session before re-enrollment.
 assert(call({...login,rescue},105).body.login);
 assert(call(null,106,auth.cookie).body.login);
 assert(call(login,106).body.enroll);
});
test("F3-03: renovar reserva sin revincular; consumo, revocación y secreto intacto",t=>{
 const {call,login,dir}=fixture(t);call({op:"setup",Clave});
 const a=call(login);
 assert(call(command(a,"factor",{actual:Clave,seed,rescue,code:otp(seed,100)}),100,a.cookie).body.login);
 const b=call({...login,code:otp(seed,101)},101);
 const before=openDB(dir);const stored=before.prepare("SELECT secret FROM factors").get().secret;before.close();
 assert(call(command(b,"renewRescue",{actual:Clave,code:otp(seed,102),rescue:fresh}),102,b.cookie).body.login);
 assert(call(null,102,b.cookie).body.login);
 assert.equal(call({...login,rescue},103).status,401);
 const after=openDB(dir);assert.deepEqual(after.prepare("SELECT secret FROM factors").get().secret,stored);after.close();
 assert(call({...login,rescue:fresh},103).body.login);
 assert(!call(login,104).body.me.mfa);
});
test("F3-03: configuración real, claves independientes, contraseñas y sesiones demo rechazadas",t=>{
 const {call,login,root}=fixture(t);
 call({op:"setup",Clave});const demo=call(login);assert(demo.cookie);
 process.env.MENA_MODE="real";validateSecurityConfig();
 assert(call(null,101,demo.cookie).body.login);
 assert(call(login,101).body.enroll);
 const reject=call({...login,Clave:"Mena-Demo-2026!"},102);assert.equal(reject.status,401);
 writeFileSync(process.env.MENA_AUDIT_KEY_FILE,readFileSync(process.env.MENA_KEY_FILE));
 assert.throws(validateSecurityConfig,/independientes/);
 writeFileSync(process.env.MENA_AUDIT_KEY_FILE,Buffer.alloc(32,4));
 if(process.platform!=="win32"){chmodSync(process.env.MENA_AUDIT_KEY_FILE,0o644);assert.throws(validateSecurityConfig,/0600/);chmodSync(process.env.MENA_AUDIT_KEY_FILE,0o600);}
 process.env.MENA_AUDIT_KEY_FILE=join(root,"missing");
 assert.throws(validateSecurityConfig);
});
test("F3-03: demo real rechaza una contraseña conocida incluso cuando coincide con el hash",t=>{
 const {call,dir}=fixture(t);restorePlain(fileURLToPath(new URL("../demo/mena.sqlite",import.meta.url)),dir);
 process.env.MENA_MODE="real";
 assert.equal(call({op:"login",Usuario:"admin",Clave:"Mena-Demo-2026!"}).status,401);
 assert.equal(call({op:"login",Usuario:"demo1-1",Clave:"Mena-Temporal-2026!",nueva:Clave}).status,401);
});
test("F3-03: auditoría con clave externa independiente y alteración detectada",t=>{
 const {dir,call,root}=fixture(t);call({op:"setup",Clave});
 const sql=openDB(dir);
 try{
  const saved=seal(sql);log(sql,"prueba","nuevo");assert.deepEqual(seal(sql,saved.end),saved);
  writeFileSync(join(root,"audit"),Buffer.alloc(32,5));
  assert.notDeepEqual(seal(sql,saved.end),saved);
  writeFileSync(join(root,"audit"),Buffer.alloc(32,4));
  sql.exec("DROP TRIGGER no_edit_events;UPDATE events SET ref='alterado'");
  assert.notDeepEqual(seal(sql,saved.end),saved);
 }finally{sql.close();}
});
test("F3-03: cuotas independientes y techo compartido contra cookies aleatorias",()=>{
 const limit=createLimiter();
 for(let i=0;i<300;i++)assert(limit("a",60000));
 assert(!limit("a",60000));assert(limit("b",60000));
 for(let i=302;i<3000;i++)assert(limit("other"+i,60000));
 assert(!limit("overflow",60000));assert(limit("a",120000));
});
test("F3-03: cada módulo de cuatro roles, permisos, dos sedes, secretos y revocación",t=>{
 const {dir,call}=fixture(t);restorePlain(fileURLToPath(new URL("../demo/mena.sqlite",import.meta.url)),dir);
 const admin=call({op:"login",Usuario:"admin",Clave:"Mena-Demo-2026!"});assert(admin.body.me);
 const auth=(name)=>call({op:"login",Usuario:name,Clave:"Mena-Temporal-2026!",nueva:Clave});
 const a=auth("demo1-1"),b=auth("demo2-1"),c=auth("demo1-4"),d=auth("demo1-5");
 for(const r of [a,b,c,d]){
  assert(r.body.me,r.body.error);assert.equal(r.body.me.places.length,1);
  assert.deepEqual(r.body.me.events,[]);assert.deepEqual(r.body.db.user,[]);
  for(const k of Object.keys(modules))if(!r.body.me.rights[k].includes("read")&&k!=="rates"&&Object.hasOwn(r.body.db,k))assert.deepEqual(r.body.db[k],[],k);
  assert(!JSON.stringify(r.body).includes("Mena-Temporal-2026!"));
  if(!r.body.me.rights.journal.length){for(const row of [...r.body.db.prod,...r.body.db.sale,...r.body.db.quote,...r.body.db.lab,...r.body.db.warranty]){assert(!Object.hasOwn(row,"Costo"));for(const line of row.Detalle||[])assert(!Object.hasOwn(line,"Costo"));}}
 }
 assert.equal(a.body.me.site,1);assert.equal(b.body.me.site,2);
 assert.notDeepEqual(a.body.db.pac,b.body.db.pac);
 assert.equal(call(command(a,"switch",{site:2}),101,a.cookie).status,400);
 assert.equal(call({...command(a,"switch",{site:1}),sid:b.body.me.sid},101,a.cookie).status,400);
 assert.equal(call({...command(a,"save",{}),k:"journal"},101,a.cookie).status,400);
 assert.equal(call(command(a,"report22",{kind:"balance",format:"pdf"}),101,a.cookie).status,400);
 assert(a.body.db.pac.every(p=>!Object.hasOwn(p,"Notas")));
 assert(a.body.db.staff.every(p=>Object.keys(p).every(k=>["id","Nombre","Cargo"].includes(k))));
 assert(a.body.db.SobresFiscales19.every(p=>!Object.hasOwn(p,"xml")));
 assert(admin.body.db.user.every(u=>!Object.hasOwn(u,"hash")&&!Object.hasOwn(u,"salt")));
 const user=admin.body.db.user.find(u=>u.Usuario==="demo1-1");
 const grant={...command(admin,"grant",{Rol:"Ventas",sites:[1],deny:["prod.export"]}),id:user.id};
 assert.equal(call(grant,102,admin.cookie).status,200);
 assert(call(null,102,a.cookie).body.login);
 const changed=call({op:"login",Usuario:"demo1-1",Clave},103);assert(changed.body.me.rights.prod.includes("read"));assert(!changed.body.me.rights.prod.includes("export"));
});
