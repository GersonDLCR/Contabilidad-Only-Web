import {hostedDemo,demoConfig} from "./hosted-demo.mjs";
import { hkdfSync, createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { readdirSync, createReadStream, createWriteStream, existsSync, linkSync, mkdirSync,
  mkdtempSync, openSync, closeSync, readSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { pipeline } from "node:stream/promises";
import { join, dirname, resolve } from "node:path";
import { homedir } from "node:os";
import {validateExternalKey} from "./security-config.mjs";
import { snapshot, restorePlain } from "./db-maintenance.mjs";

export const keyPath = () => resolve(/* turbopackIgnore: true */ process.env.MENA_KEY_FILE || join(homedir(), ".mena", "backup.key"));
function key(create) {
  const path = keyPath();
  if (create && !existsSync(/* turbopackIgnore: true */ path) && !process.env.MENA_KEY_FILE) {
    mkdirSync(dirname(path), {recursive:true, mode:0o700});
    try {
      writeFileSync(path, randomBytes(32), {flag:"wx", mode:0o600});
      console.log("Guarda una copia segura y separada de la clave:", path);
    } catch(e) { if(e.code!=="EEXIST") throw e; }
  }
  const bytes = readFileSync(/* turbopackIgnore: true */ path);
  if (bytes.length !== 32) throw Error("Clave de respaldo inválida");
  return bytes;
}

export async function protect(source, output) {
  const secret = key(!existsSync(dirname(output)) || !readdirSync(dirname(output)).some(f => f.endsWith(".mena")));
  mkdirSync(dirname(output), {recursive:true, mode:0o700});
  const dir = mkdtempSync(join(dirname(output), ".mena-"));
  try {
    const plain = snapshot(source, join(dir,"copy.sqlite"));
    const file = join(dir,"copy.mena");
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", secret, iv);
    writeFileSync(file, Buffer.concat([Buffer.from("MNA1"),iv]), {mode:0o600});
    await pipeline(createReadStream(plain), cipher, createWriteStream(file,{flags:"a"}));
    writeFileSync(file,cipher.getAuthTag(),{flag:"a"});
    linkSync(file,output);
    return output;
  } finally { rmSync(dir,{recursive:true,force:true}); }
}

export async function recover(source,target) {
  const size = statSync(source).size;
  if (size <= 32) throw Error("Respaldo incompleto");
  const header = Buffer.alloc(16), tag = Buffer.alloc(16);
  const fd = openSync(source,"r");
  try {
    readSync(fd,header,0,16,0);
    readSync(fd,tag,0,16,size-16);
  } finally { closeSync(fd); }
  if (header.toString("latin1",0,4) !== "MNA1") throw Error("Formato desconocido");
  const decipher = createDecipheriv("aes-256-gcm",key(false),header.subarray(4));
  decipher.setAuthTag(tag);
  const dir = mkdtempSync(join(dirname(resolve(target)), ".restore-"));
  try {
    const plain = join(dir,"copy.sqlite");
    await pipeline(createReadStream(source,{start:16,end:size-17}),decipher,
      createWriteStream(plain,{flags:"wx",mode:0o600}));
    return restorePlain(plain,target);
  } finally { rmSync(dir,{recursive:true,force:true}); }
}

export function serviceKey(label, create=false) {
  if(hostedDemo()){
    const config=demoConfig();if(!config)throw Error("Demo no configurada.");
    return Buffer.from(hkdfSync("sha256",Buffer.from(config.key),"Mena-demo-service-v1",label,32));
  }
  const material=label==="events"&&process.env.MENA_AUDIT_KEY_FILE?readFileSync(validateExternalKey(process.env.MENA_AUDIT_KEY_FILE)):key(create);
  return Buffer.from(hkdfSync("sha256",material,"Mena-v9",label,32));
}
