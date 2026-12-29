import {check} from "./core.mjs";
import {options,permissions} from "./policy.mjs";
import {compatibleRole} from "./role-combinations-f403r.mjs";
import {requiredMfa} from "./security-config.mjs";
import {cleanNavigation} from "./role-workspace-f403.mjs";

const get=(sql,q,...p)=>sql.prepare(q).get(...p);
const all=(sql,q,...p)=>sql.prepare(q).all(...p);
const run=(sql,q,...p)=>sql.prepare(q).run(...p);
export function installRoles42(sql){
 sql.exec(`CREATE TABLE IF NOT EXISTS additional_role42(uid TEXT PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE,role TEXT NOT NULL,deny TEXT NOT NULL CHECK(json_valid(deny) AND json_type(deny)='array')) STRICT;
 CREATE TABLE IF NOT EXISTS active_role42(token TEXT PRIMARY KEY REFERENCES sessions(token) ON DELETE CASCADE,role TEXT NOT NULL) STRICT;
 CREATE TABLE IF NOT EXISTS workspace_pref42(uid TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,site INTEGER NOT NULL REFERENCES sites(id),role TEXT NOT NULL,fav TEXT NOT NULL CHECK(json_valid(fav) AND json_type(fav)='array'),PRIMARY KEY(uid,site,role)) STRICT;`);
}
export function additionalRole42(sql,uid){
 const r=get(sql,"SELECT role,deny FROM additional_role42 WHERE uid=?",uid);
 return r?{role:r.role,deny:JSON.parse(r.deny)}:null;
}
export function accountRoles42(sql,user){
 const base=user.baseRole||user.Rol,additional=additionalRole42(sql,user.id);
 return [base,...(additional&&compatibleRole(base,additional.role)?[additional.role]:[])];
}
export function accountMfa42(sql,user){return accountRoles42(sql,user).some(requiredMfa);}
export function effectiveUser42(sql,user,session){
 if(!user||!session)return null;
 const chosen=get(sql,"SELECT role FROM active_role42 WHERE token=?",session.token)?.role;
 if(!chosen)return user;
 if(!accountRoles42(sql,user).includes(chosen))return null;
 return {...user,baseRole:user.Rol,Rol:chosen};
}
export function secondaryDenials42(sql,user){
 return user.baseRole&&user.baseRole!==user.Rol?additionalRole42(sql,user.id)?.deny||[]:null;
}
function validDeny(role,deny){
 check(Array.isArray(deny)&&deny.every(code=>typeof code==="string"&&code.split(".").length===2&&options(role,code.split(".")[0]).includes(code.split(".")[1])),"Restricción de perfil adicional inválida");
 check(Object.entries(permissions(role,deny)).some(([k,a])=>k!=="home"&&a.includes("read")),"Habilita una vista del perfil adicional");
 return [...new Set(deny)];
}
export function assignAdditional42(sql,target,data){
 const role=data.additionalRole||"";
 check(typeof role==="string","Perfil adicional inválido");
 let deny=[];
 if(role){check(compatibleRole(target.Rol,role),"Perfiles incompatibles por separación de funciones");deny=validDeny(role,data.additionalDeny||[]);}
 else check(!data.additionalDeny?.length,"No hay perfil adicional para restringir");
 run(sql,"DELETE FROM additional_role42 WHERE uid=?",target.id);
 if(role)run(sql,"INSERT INTO additional_role42 VALUES(?,?,?)",target.id,role,JSON.stringify(deny));
 // Remove saved favorites for roles that are no longer assigned.
 const allowed=role?[target.Rol,role]:[target.Rol];
 for(const p of all(sql,"SELECT site,role FROM workspace_pref42 WHERE uid=?",target.id))if(!allowed.includes(p.role))run(sql,"DELETE FROM workspace_pref42 WHERE uid=? AND site=? AND role=?",target.id,p.site,p.role);
}
export function chooseRole42(sql,user,session,role){
 check(typeof role==="string"&&accountRoles42(sql,user).includes(role),"Perfil no asignado");
 const base=user.baseRole||user.Rol;
 run(sql,"DELETE FROM active_role42 WHERE token=?",session.token);
 if(role!==base)run(sql,"INSERT INTO active_role42 VALUES(?,?)",session.token,role);
 return {...user,baseRole:base,Rol:role};
}
export function workspacePref42(sql,user,site,rights){
 const row=get(sql,"SELECT fav FROM workspace_pref42 WHERE uid=? AND site=? AND role=?",user.id,site,user.Rol);
 return {fav:cleanNavigation({fav:row?JSON.parse(row.fav):[]},{...user,rights}).fav};
}
export function saveWorkspacePref42(sql,user,site,rights,data){
 check(user.Rol!=="Contador físico"&&Array.isArray(data.fav)&&data.fav.length<=8&&data.fav.every(k=>typeof k==="string"),"Preferencias no válidas");
 const fav=cleanNavigation({fav:data.fav},{...user,rights}).fav;
 check(fav.length===data.fav.length,"Favorito duplicado o módulo no autorizado");
 run(sql,"INSERT INTO workspace_pref42(uid,site,role,fav) VALUES(?,?,?,?) ON CONFLICT(uid,site,role) DO UPDATE SET fav=excluded.fav",user.id,site,user.Rol,JSON.stringify(fav));
 return {fav};
}
export function verifyRoles42(sql){
 for(const r of all(sql,"SELECT a.*,u.Rol base FROM additional_role42 a JOIN user u ON u.id=a.uid")){
  check(compatibleRole(r.base,r.role),"Combinación de perfiles incoherente");
  validDeny(r.role,JSON.parse(r.deny));
 }
 for(const r of all(sql,"SELECT a.role,u.* FROM active_role42 a JOIN sessions s ON s.token=a.token JOIN user u ON u.id=s.uid"))
  check(accountRoles42(sql,r).includes(r.role),"Sesión con perfil no asignado");
 for(const r of all(sql,"SELECT p.*,u.Rol base FROM workspace_pref42 p JOIN user u ON u.id=p.uid")){
  const values=JSON.parse(r.fav);
  check(accountRoles42(sql,{id:r.uid,Rol:r.base}).includes(r.role)&&Array.isArray(values)&&values.length<=8&&values.every(k=>typeof k==="string"),"Preferencias incoherentes");
 }
}
