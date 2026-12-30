import { roles } from "./policy.mjs";
import { isAbsolute, relative, resolve } from "node:path";
import { statSync, realpathSync, readFileSync } from "node:fs";

export const realMode=()=>process.env.MENA_MODE==="real";
export const demoPasswords=["Mena2026!","Lumen2026!","Mena-Demo-2026!","Mena-Temporal-2026!"];
export function requiredMfa(role){
  const config=process.env.MENA_MFA_ROLES;
  const selected=config===undefined?(realMode()?roles:[]):config.split(",").map(x=>x.trim()).filter(Boolean);
  if(selected.some(r=>!roles.includes(r)))throw Error("MENA_MFA_ROLES contiene un rol desconocido.");
  // In real mode the privileged roles cannot be excluded.
  return selected.includes(role)||(realMode()&&["Administrador","Contabilidad","Optometría"].includes(role));
}
export function sessionModeValid(sid){
  return realMode()?sid.startsWith("real-"):!sid.startsWith("real-");
}
export function validateExternalKey(path,root=process.cwd()){
  if(!path||!isAbsolute(path))throw Error("Configura una ruta absoluta de clave externa.");
  const actual=realpathSync(/* turbopackIgnore: true */ path),base=realpathSync(/* turbopackIgnore: true */ resolve(/* turbopackIgnore: true */ root)),rel=relative(base,actual);
  if(rel===""||(!rel.startsWith(".."+(process.platform==="win32"?"\\":"/"))&&rel!==".."&&!isAbsolute(rel)))throw Error("La clave debe estar fuera del proyecto.");
  const stat=statSync(actual);
  if(!stat.isFile()||stat.size!==32)throw Error("La clave debe ser un archivo de 32 bytes.");
  if(process.platform!=="win32"&&(stat.mode&0o077))throw Error("La clave debe tener permisos 0600 o más restrictivos.");
  return actual;
}
export function validateSecurityConfig(){
  if(![undefined,"demo","real"].includes(process.env.MENA_MODE))throw Error("MENA_MODE debe ser demo o real.");
  roles.forEach(requiredMfa);
  if(realMode()){
    const a=validateExternalKey(process.env.MENA_KEY_FILE),b=validateExternalKey(process.env.MENA_AUDIT_KEY_FILE);
    if(a===b||readFileSync(a).equals(readFileSync(b)))throw Error("Las claves de respaldo y auditoría deben ser independientes.");
  }
}
