// Vercel demo only. Each browser gets a disposable fictional database.
// A deployment secret gates allocation; the cookie is an opaque capability.
import {rucChecksum} from "./people-helpers.mjs";
import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {mkdirSync,copyFileSync,existsSync,statSync,readdirSync,rmSync,readFileSync,chmodSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
export const hostedDemo=()=>process.env.VERCEL==='1';
export const demoTTL=7200;
const root=()=>join(tmpdir(),'mena-vercel-demo-v1');
const templateHash='dfdae02b714d42c7e6a3d6fb682cc816e8af769d5b779576f2dfdd028cf39aed';
const validId=id=>typeof id==='string'&&/^[a-f0-9]{64}$/.test(id);
const digest=s=>createHash('sha256').update(s).digest();
export function demoConfig(){
 const key=process.env.MENA_DEMO_ACCESS_KEY,raw=process.env.MENA_DEMO_ORIGIN;
 if(!hostedDemo()||process.env.MENA_MODE==='real'||typeof key!=='string'||key.length<24||key.length>256)return null;
 try{const url=new URL(raw);if(url.protocol!=='https:'||url.origin!==raw||url.port||url.username||url.password)return null;return {key,origin:url.origin,host:url.host};}catch{return null;}
}
// Explicit private deployment opt-in: never expose the real RUC in fictional profiles.
export const validSireRuc= ruc=>typeof ruc==="string"&&/^(10|15|16|17|20)\d{9}$/.test(ruc)&&rucChecksum(ruc);
export function demoSirePolicy40(){
 if(!demoConfig()||process.env.MENA_SIRE_READONLY!=="1")return null;
 const ruc=process.env.MENA_SIRE_READONLY_RUC;
 if(ruc===undefined||ruc==="")return {fixed:null};
 return validSireRuc(ruc)?{fixed:ruc}:null;
}
export const permitSireRuc40=(policy,ruc)=>!!policy&&validSireRuc(ruc)&&(!policy.fixed||policy.fixed===ruc);
export function demoOrigin(req){
 const c=demoConfig();if(!c||req.headers.get('host')!==c.host)return null;
 if(req.nextUrl.protocol!=='https:'&&req.headers.get('x-forwarded-proto')!=='https')return null;
 return c.origin;
}
export function checkDemoKey(input){
 const c=demoConfig();return !!c&&typeof input==='string'&&input.length<=256&&timingSafeEqual(digest(input),digest(c.key));
}
const sign=(id,key)=>createHmac('sha256',key).update('mena-demo:'+id).digest('hex');
export function demoDirectory(value,now=Date.now()){
 const c=demoConfig();if(!c||typeof value!=='string')return null;
 const [id,mac,...rest]=value.split('.');
 if(rest.length||!validId(id)||!validId(mac)||!timingSafeEqual(Buffer.from(mac,'hex'),Buffer.from(sign(id,c.key),'hex')))return null;
 const dir=join(root(),id);
 try{const marker=statSync(join(dir,'created'));if(now-marker.mtimeMs>=demoTTL*1000||!existsSync(join(dir,'mena.sqlite')))return null;return dir;}catch{return null;}
}
export function createDemo(now=Date.now()){
 const c=demoConfig();if(!c)throw Error('Demo no configurada.');
 mkdirSync(root(),{recursive:true,mode:0o700});
 let count=0;
 for(const id of readdirSync(root())){
  if(!validId(id))continue;
  const dir=join(root(),id);
  try{const created=statSync(join(dir,'created')).mtimeMs;if(now-created>=demoTTL*1000){rmSync(dir,{recursive:true,force:true});continue;}}catch{/* count partial allocations */}
  count++;
 }
 if(count>=8)throw Error('Capacidad temporal de la demo alcanzada. Intenta más tarde.');
 const source=resolve('demo','mena.sqlite');
 if(createHash('sha256').update(readFileSync(source)).digest('hex')!==templateHash)throw Error('Plantilla demo no verificada.');
 const id=randomBytes(32).toString('hex'),dir=join(root(),id);
 mkdirSync(dir,{mode:0o700});
 try{copyFileSync(source,join(dir,'mena.sqlite'));chmodSync(join(dir,'mena.sqlite'),0o600);writeFileSync(join(dir,'created'),'',{mode:0o600});
  return {dir,cookie:id+'.'+sign(id,c.key)};
 }catch(e){rmSync(dir,{recursive:true,force:true});throw e;}
}
export function demoCookie(value,maxAge=demoTTL){return 'mena_demo='+value+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age='+maxAge;}
export function destroyDemo(dir){if(dir&&resolve(dir).startsWith(root()+'/')&&validId(dir.split('/').at(-1)))rmSync(dir,{recursive:true,force:true});}
export function isDemoDirectory(dir){return hostedDemo()&&typeof dir==='string'&&resolve(dir).startsWith(root()+'/')&&validId(dir.split('/').at(-1));}
