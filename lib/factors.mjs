import { createHmac,createCipheriv,createDecipheriv,randomBytes } from "node:crypto";
import { serviceKey } from "./vault.mjs";
import { check } from "./core.mjs";

export function otp(seed,step) {
  const bits = Array.from(seed,c=>"ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5,"0")).join("");
  const bytes = Buffer.from(bits.match(/.{8}/g).map(s=>parseInt(s,2)));
  const counter=Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hash=createHmac("sha1",bytes).update(counter).digest();
  return String((hash.readUInt32BE(hash[19]&15)&0x7fffffff)%1000000).padStart(6,"0");
}
export function enroll(uid,seed,code,now) {
  check(typeof seed==="string" && /^[A-Z2-7]{32}$/.test(seed),"Clave de autenticador inválida");
  const step=Math.floor(now/30000);
  check(code===otp(seed,step),"Revisa el código y la hora del dispositivo");
  const iv=randomBytes(12);
  const cipher=createCipheriv("aes-256-gcm",serviceKey("totp",true),iv);
  cipher.setAAD(Buffer.from(uid));
  return [Buffer.concat([iv,cipher.update(seed),cipher.final(),cipher.getAuthTag()]),step];
}
export function validate(factor,code,now) {
  if(typeof code!=="string" || !/^\d{6}$/.test(code)) return false;
  const blob=Buffer.from(factor.secret);
  const cipher=createDecipheriv("aes-256-gcm",serviceKey("totp"),blob.subarray(0,12));
  cipher.setAAD(Buffer.from(factor.uid));
  cipher.setAuthTag(blob.subarray(-16));
  const seed=Buffer.concat([cipher.update(blob.subarray(12,-16)),cipher.final()]).toString();
  const current=Math.floor(now/30000);
  return [current,current-1,current+1].find(step=>step>factor.last && otp(seed,step)===code) ?? false;
}
