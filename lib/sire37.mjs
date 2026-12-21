// Direct official SIRE read-only transport. No writes to disk, no raw error bodies.
import {inflateRawSync,crc32} from 'node:zlib';
const API='https://api-sire.sunat.gob.pe/v1/contribuyente/migeigv/libros/';
const MAX=8_000_000,TTL=10*60*1000;
const books={RCE:'080000',RVIE:'140000'};
const reject=m=>{throw Error(m);};
const bounded=(x,n)=>typeof x==='string'&&x.length>0&&x.length<=n&&!/[\u0000-\u001f\u007f]/.test(x);
const periodOK=p=>/^\d{4}-(0[1-9]|1[0-2])$/.test(p)&&p>='2023-01'&&p<=new Date().toISOString().slice(0,7);
const ticketOK=t=>typeof t==='string'&&/^\d{12,14}$/.test(t);
const query=(path,params)=>API+path+'?'+new URLSearchParams(params);
export function periodsUrl39(kind){
 if(!Object.hasOwn(books,kind))reject('Libro inválido.');
 return API+'rvierce/padron/web/omisos/'+books[kind]+'/periodos';
}
export function summaryUrl39(kind,period,type){
 if(!Object.hasOwn(books,kind)||!periodOK(period)||!['1','2','3','4','5','6',...(kind==='RCE'?['7']:[])].includes(type))reject('Libro, periodo o tipo de resumen inválido.');
 return query('rvierce/resumen/web/resumencomprobantes/'+period.replace('-','')+'/'+type+'/0/exporta',{codLibro:books[kind]});
}
export function inconsistencyUrl39(kind,period,type){
 if(!Object.hasOwn(books,kind)||!periodOK(period)||!['1','2','3','4',...(kind==='RCE'?['5','6']:[])].includes(type))reject('Libro, periodo o tipo de inconsistencia inválido.');
 return query('rvierce/resumen/web/resumeninconsistencias/'+period.replace('-',''),{codTipoResumen:type,codLibro:books[kind]});
}
export function readPeriods39(response){
 // Manual describes an array of exercises, each containing lisPeriodos; reject unknown envelopes.
 const years=Array.isArray(response)?response:Array.isArray(response?.lisEjercicios)?response.lisEjercicios:response?.numEjercicio&&Array.isArray(response?.lisPeriodos)?[response]:null;
 if(!Array.isArray(years)||years.length>100)reject('Respuesta de periodos no reconocida.');
 const rows=[],seen=new Set();
 for(const y of years){
  const year=String(y.numEjercicio??'');if(!/^\d{4}$/.test(year)||!Array.isArray(y.lisPeriodos)||y.lisPeriodos.length>12)reject('Respuesta de ejercicio no reconocida.');
  for(const x of y.lisPeriodos){const p=String(x.perTributario??'');if(!new RegExp('^'+year+'(0[1-9]|1[0-2])$').test(p)||seen.has(p)||!bounded(String(x.codEstado??''),20)||!bounded(String(x.desEstado??''),180))reject('Respuesta de periodo no reconocida.');seen.add(p);rows.push({period:p.slice(0,4)+'-'+p.slice(4),code:String(x.codEstado),state:String(x.desEstado)});}
 }
 return rows.sort((a,b)=>b.period.localeCompare(a.period));
}
function readSummary39(b,kind,period,type){
 if(b.subarray(0,4).equals(Buffer.from('504b0304','hex')))return unzip37(b);
 if(!b.length||b.length>MAX||b.includes(0))reject('Archivo de resumen no reconocido.');
 let str;try{str=new TextDecoder('utf-8',{fatal:true}).decode(b);}catch{str=new TextDecoder('windows-1252').decode(b);}
 if(/^\s*(?:<|\{|\[)/.test(str)||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(str))reject('Archivo de resumen no reconocido.');
 return [{name:'resumen-'+kind+'-'+period+'-'+type+'.txt',text:str}];
}
export function readInconsistency39(response,ctx,period,type){
 if(String(response?.numRuc)!==ctx.ruc||String(response?.perTributario)!==period.replace('-','')||String(response?.codTipoResumen)!==type)reject('Respuesta de inconsistencias no corresponde a la consulta.');
 return Object.fromEntries(['cantidad','monto'].map(k=>{const row=response[k],keys=['porcentajeRelFiscal','porcentajeNoRelFiscal','porcentajeSinValidaciones','total'];if(!row||keys.some(x=>typeof row[x]!=='number'||!Number.isFinite(row[x])||row[x]<0||(x!=='total'&&row[x]>100)))reject('Respuesta de inconsistencias no reconocida.');return [k,Object.fromEntries(keys.map(x=>[x,row[x]]))];}));
}
export function proposalUrl37(kind,period){
 if(!Object.hasOwn(books,kind)||!periodOK(period))reject('Libro o periodo inválido.');
 const p=period.replace('-','');
 return kind==='RCE'?query('rce/propuesta/web/propuesta/'+p+'/exportacioncomprobantepropuesta',{codTipoArchivo:'0',codOrigenEnvio:'2'}):query('rvie/propuesta/web/propuesta/'+p+'/exportapropuesta',{codTipoArchivo:'0'});
}
export function ticketUrl37(kind,period,ticket){
 if(!Object.hasOwn(books,kind)||!periodOK(period)||!ticketOK(ticket))reject('Ticket inválido.');
 const p=period.replace('-','');
 return query('rvierce/gestionprocesosmasivos/web/masivo/consultaestadotickets',{perIni:p,perFin:p,page:'1',perPage:'20',numTicket:ticket,codLibro:books[kind],codOrigenEnvio:'2'});
}
export function reportUrl37(job,report){
 return query('rvierce/gestionprocesosmasivos/web/masivo/archivoreporte',{nomArchivoReporte:report.name,codTipoArchivoReporte:report.type,perTributario:job.period.replace('-',''),codProceso:job.process,numTicket:job.ticket,codLibro:books[job.kind]});
}
async function bytes(res,limit){
 if(!res.body)reject('Respuesta vacía de SUNAT.');
 if(Number(res.headers.get('content-length'))>limit){await res.body.cancel();reject('Respuesta supera el límite de consulta.');}
 const r=res.body.getReader();let size=0;const chunks=[];
 try{while(true){const x=await r.read();if(x.done)break;size+=x.value.length;if(size>limit){await r.cancel();reject('Respuesta supera el límite de consulta.');}chunks.push(x.value);}return Buffer.concat(chunks);}
 finally{r.releaseLock();}
}
const oauthErrors=new Set(['invalid_request','invalid_client','invalid_grant','unauthorized_client','unsupported_grant_type','invalid_scope','server_error','temporarily_unavailable']);
function oauthCode(body){return typeof body?.error==='string'&&oauthErrors.has(body.error)?body.error:null;}
async function call(fetcher,url,options={},binary=false,auth=false){
 let res;try{res=await fetcher(url,{...options,redirect:'error',cache:'no-store',signal:options.signal?AbortSignal.any([options.signal,AbortSignal.timeout(30000)]):AbortSignal.timeout(30000)});}catch{reject('No se pudo conectar con SUNAT o la consulta fue cancelada.');}
 if(!res.ok){
  let codes=[],oauth=null;try{const body=JSON.parse((await bytes(res,32000)).toString());codes=[body?.cod,...(Array.isArray(body?.errors)?body.errors.map(e=>e?.cod):[])].filter(c=>/^\d{3,6}$/.test(String(c))).slice(0,8);if(auth)oauth=oauthCode(body);}catch{/* never return raw errors */}
  const err=Error('SUNAT respondió HTTP '+res.status+(codes.length?' · códigos '+codes.join(', '):'')+(oauth?' · OAuth '+oauth:'')+'.');err.status=res.status;throw err;
 }
 const data=await bytes(res,binary?MAX:1_000_000);
 if(binary)return data;
 try{return JSON.parse(data.toString('utf8'));}catch{reject(auth?'Respuesta de autenticación no reconocida [AUTH-01]: SUNAT no devolvió JSON válido.':'Respuesta JSON de SUNAT no reconocida.');}
}
// JWT shape is only a compatibility prerequisite, never proof of validity.
function signedJwtShape42(token){
 const parts=token.split('.');
 if(parts.length!==3||parts.some(p=>!p||!/^[A-Za-z0-9_-]+$/.test(p)))return false;
 try{
  const header=JSON.parse(Buffer.from(parts[0],'base64url').toString('utf8'));
  const payload=JSON.parse(Buffer.from(parts[1],'base64url').toString('utf8'));
  return !!header&&typeof header.alg==='string'&&/^(?:HS|RS|ES|PS)(?:256|384|512)$|^EdDSA$/.test(header.alg)&&!!payload&&typeof payload==='object'&&!Array.isArray(payload)&&Buffer.from(parts[2],'base64url').length>=16;
 }catch{return false;}
}
// Fixed diagnostic strings only: never return values, keys outside this schema, body, token or credentials.
export function parseAuth41(response,now=Date.now()){
 const fail=(code,detail)=>reject('Respuesta de autenticación no reconocida ['+code+']: '+detail+'.');
 if(!response||typeof response!=='object'||Array.isArray(response))fail('AUTH-02','estructura JSON de autenticación distinta del objeto esperado');
 if(Object.hasOwn(response,'error')){
  const code=oauthCode(response);
  fail('AUTH-03',code?'SUNAT devolvió un error OAuth permitido: '+code:'SUNAT devolvió un campo de error no reconocido');
 }
 if(!Object.hasOwn(response,'access_token'))fail('AUTH-04','falta el campo access_token');
 const token=response.access_token;
 if(typeof token!=='string'||!token.length)fail('AUTH-05','access_token no es texto no vacío');
 if(token.length>16000)fail('AUTH-06','access_token supera el límite de seguridad');
 if(!/^[A-Za-z0-9._~+/-]+=*$/.test(token))fail('AUTH-07','access_token tiene caracteres no admitidos en un token Bearer');
 let probe=false;
 if(Object.hasOwn(response,'token_type')){
  const type=typeof response.token_type==='string'?response.token_type.trim().toLowerCase():null;
  if(type!=='bearer'){
   // Official SIRE endpoints require Bearer. Never reinterpret a proof-bound or Basic/MAC scheme.
   if(type!==null&&/^(?:dpop|basic|mac|digest|negotiate|ntlm)(?:$|[ -])/.test(type))fail('AUTH-08','tipo de autenticación incompatible');
   if(!signedJwtShape42(token))fail('AUTH-08',type==='jwt'?'SUNAT indicó JWT, pero el token no tiene estructura JWT firmada':type===null?'tipo de token no textual y token no compatible con JWT':'tipo no estándar y token no compatible con JWT');
   probe=true;
  }
 }
 // RFC 6749 makes expires_in recommended rather than mandatory. If absent, keep only a five-minute local maximum.
 let seconds=300;
 if(Object.hasOwn(response,'expires_in')){
  const value=response.expires_in;
  if((typeof value!=='number'&&(typeof value!=='string'||!/^\d+(?:\.\d+)?$/.test(value)))||!Number.isFinite(Number(value))||Number(value)<=0)fail('AUTH-09','expires_in no es una duración positiva en segundos');
  seconds=Number(value);
 }
 return {token,expires:now+Math.min(TTL,seconds*1000),...(probe?{probe:true}:{})};
}
export async function authenticate37(fetcher,ruc,data,signal){
 const {clientId,clientSecret,user,password}=data||{};
 if(!/^\d{11}$/.test(ruc)||!bounded(clientId,100)||! /^[a-zA-Z0-9-]+$/.test(clientId)||!bounded(clientSecret,512)||!bounded(user,80)||!/^[A-Za-z0-9_.-]+$/.test(user)||!bounded(password,256))reject('Revisa las credenciales. Ingresa el usuario SOL sin anteponer el RUC.');
 const body=new URLSearchParams({grant_type:'password',scope:'https://api-sire.sunat.gob.pe',client_id:clientId,client_secret:clientSecret,username:ruc+user,password});
 const response=await call(fetcher,'https://api-seguridad.sunat.gob.pe/v1/clientessol/'+encodeURIComponent(clientId)+'/oauth2/token/',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded',Accept:'application/json'},body,signal},false,true);
 const parsed=parseAuth41(response);
 if(!parsed.probe)return parsed;
 // Non-standard token_type: never declare a session authenticated until SUNAT itself
 // accepts the documented Authorization: Bearer on a read-only SIRE periods endpoint.
 const {token,expires}=parsed;
 let denied=false;
 for(const kind of ['RCE','RVIE']){
  if(signal?.aborted||Date.now()>=expires)reject('Respuesta de autenticación no reconocida [AUTH-10]: consulta de verificación cancelada o vencida.');
  let payload;
  try{payload=await call(fetcher,periodsUrl39(kind),{method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json','Content-Type':'application/json'},signal});}
  catch(e){
   if(e.status===403){denied=true;continue;}
   if(e.status===401)reject('Respuesta de autenticación no reconocida [AUTH-10]: SUNAT rechazó el token en la consulta de periodos (HTTP 401).');
   reject('Respuesta de autenticación no reconocida [AUTH-11]: no se pudo verificar el token en SIRE'+(Number.isInteger(e.status)?' (HTTP '+e.status+')':'')+'.');
  }
  try{const periods=readPeriods39(payload);if(signal?.aborted||Date.now()>=expires)reject('Vencida');return {token,expires,initialPeriods:periods,verifiedBook:kind};}
  catch{reject('Respuesta de autenticación no reconocida [AUTH-12]: SUNAT respondió a la consulta protegida, pero el formato de periodos no pudo verificarse.');}
 }
 if(denied)reject('Respuesta de autenticación no reconocida [AUTH-10]: SUNAT no autorizó los periodos de compras ni ventas (HTTP 403).');
 reject('Respuesta de autenticación no reconocida [AUTH-11]: no se pudo verificar el token en SIRE.');
}
// Only stored/deflated, non-encrypted ZIP entries; bounded decompression, no extraction to filesystem.
export function unzip37(buffer){
 const b=Buffer.from(buffer),out=[];let total=0;
 if(b.length<22||b.length>MAX)reject('ZIP inválido.');
 let end=-1;for(let i=b.length-22;i>=Math.max(0,b.length-65557);i--)if(b.readUInt32LE(i)===0x06054b50&&i+22+b.readUInt16LE(i+20)===b.length){end=i;break;}
 if(end<0||b.readUInt16LE(end+4)||b.readUInt16LE(end+6))reject('ZIP no compatible.');
 const count=b.readUInt16LE(end+10),cd=b.readUInt32LE(end+16),cdSize=b.readUInt32LE(end+12);
 if(!count||count>30||count!==b.readUInt16LE(end+8)||cd+cdSize!==end)reject('Directorio ZIP inválido.');
 let pos=cd;
 for(let i=0;i<count;i++){
  if(pos+46>end||b.readUInt32LE(pos)!==0x02014b50)reject('Directorio ZIP inválido.');
  const flags=b.readUInt16LE(pos+8),method=b.readUInt16LE(pos+10),crc=b.readUInt32LE(pos+16),compressed=b.readUInt32LE(pos+20),size=b.readUInt32LE(pos+24),n=b.readUInt16LE(pos+28),extra=b.readUInt16LE(pos+30),comment=b.readUInt16LE(pos+32),loc=b.readUInt32LE(pos+42);
  if(pos+46+n+extra+comment>end||!n||(flags&1)||![0,8].includes(method)||size>MAX||total+size>MAX||loc+30>cd||b.readUInt32LE(loc)!==0x04034b50)reject('Entrada ZIP no compatible o demasiado grande.');
  const name=b.subarray(pos+46,pos+46+n).toString('utf8');pos+=46+n+extra+comment;
  if(!/^[A-Za-z0-9_.-]{1,180}\.(txt|csv)$/i.test(name)||name.includes('..'))reject('El ZIP contiene archivos no admitidos.');
  const begin=loc+30+b.readUInt16LE(loc+26)+b.readUInt16LE(loc+28);
  if(begin+compressed>cd||b.readUInt16LE(loc+8)!==method)reject('Datos ZIP inválidos.');
  const raw=b.subarray(begin,begin+compressed);let file;try{file=method===0?raw:inflateRawSync(raw,{maxOutputLength:Math.max(1,size)});}catch{reject('No se pudo descomprimir el archivo.');}
  if(file.length!==size||crc32(file)!==crc)reject('El archivo ZIP no pasó la comprobación de integridad.');
  total+=size;let str;try{str=new TextDecoder('utf-8',{fatal:true}).decode(file);}catch{str=new TextDecoder('windows-1252').decode(file);}
  out.push({name,text:str});
 }
 if(pos!==end)reject('Directorio ZIP inconsistente.');
 return out;
}
export function readTicket37(response,job){
 if(!Array.isArray(response.registros))reject('Respuesta de ticket inesperada.');
 const rows=response.registros.filter(r=>String(r.numTicket)===job.ticket&&String(r.perTributario)===job.period.replace('-',''));
 if(!rows.length)return {state:'pending'};
 if(rows.length!==1)reject('Ticket ambiguo.');
 const r=rows[0],state=String(r.codEstadoProceso);
 if(state==='03')reject('SUNAT procesó el ticket con errores.');
 if(!['04','06'].includes(state)){if(['01','02','05'].includes(state))return {state:'pending'};reject('Estado de ticket desconocido.');}
 if(String(r.codProceso)!=='10')reject('El ticket no corresponde a exportar propuesta.');
 const reports=r.archivoReporte;
 if(!Array.isArray(reports)||!reports.length||reports.length>30)reject('Ticket terminado sin archivos identificados. Comprueba SUNAT; no se considera periodo vacío.');
 const files=reports.map(f=>{
  const name=f.nomArchivoReporte,type=f.codTipoArchivoReporte??f.codTipoAchivoReporte??null;
  if(!bounded(name,240)||!/^[A-Za-z0-9_.-]+\.zip$/i.test(name)||name.includes('..')||(type!==null&&!/^\d{1,4}$/.test(String(type))))reject('Archivo de reporte no admitido.');
  return {name,type:String(type)};
 });
 if(new Set(files.map(f=>f.name)).size!==files.length)reject('Archivos de ticket duplicados.');
 return {state:'ready',process:'10',files};
}
// Per-process transient session; one active request/job per local session.
export function createSire37(fetcher=fetch,clock=Date.now){
 const sessions=new Map();
 const purge=sid=>{const item=sessions.get(sid);if(item){item.controller.abort();clearTimeout(item.timer);sessions.delete(sid);}};
 const valid=(ctx)=>{const s=sessions.get(ctx.sid);if(s&&(s.site!==ctx.site||s.ruc!==ctx.ruc||s.expires<=clock()))purge(ctx.sid);return sessions.get(ctx.sid);};
 const boundRuc=(sid,site,binding)=>{const s=sessions.get(sid);if(!s||s.binding!==binding)return null;if(s.site!==site||s.expires<=clock()){purge(sid);return null;}return s.ruc;};
 const status=ctx=>{const s=valid(ctx);return {connected:!!s?.token,...(ctx.isolated&&s?.token?{ruc:s.ruc}:{}),expires:s?.token?s.expires:null,job:s?.job?{kind:s.job.kind,period:s.job.period,ticket:s.job.ticket,state:s.job.state,files:s.job.files?.map((x,i)=>({index:i,name:x.name}))||[]}:null};};
 async function run(ctx,cmd,authorize=()=>true){
  const op=cmd.op,data=cmd.data||{};
  if(op==='disconnect'){purge(ctx.sid);return {connected:false};}
  if(op==='status')return status(ctx);
  if(op==='connect'){
   if(valid(ctx)?.busy)reject('Hay una consulta en curso.');
   purge(ctx.sid);if(sessions.size>=100)reject('Demasiadas sesiones temporales.');
   const s={site:ctx.site,ruc:ctx.ruc,binding:ctx.binding,controller:new AbortController(),expires:clock()+TTL,busy:true,token:null};sessions.set(ctx.sid,s);s.timer=setTimeout(()=>purge(ctx.sid),TTL);s.timer.unref?.();
   try{const token=await authenticate37(fetcher,ctx.ruc,data,s.controller.signal);if(sessions.get(ctx.sid)!==s||!authorize())reject('Sesión Mena cambió.');const {initialPeriods,verifiedBook,...secret}=token;Object.assign(s,secret);clearTimeout(s.timer);s.timer=setTimeout(()=>purge(ctx.sid),Math.max(1,s.expires-clock()));s.timer.unref?.();s.busy=false;return {...status(ctx),...(initialPeriods?{periods:initialPeriods,verifiedBook}:{})};}catch(e){if(sessions.get(ctx.sid)===s)purge(ctx.sid);throw e;}
  }
  const s=valid(ctx);if(!s?.token)reject('Conecta SUNAT primero.');if(s.busy)reject('Hay una consulta en curso.');
  s.busy=true;const get=async(url,binary=false,method='GET')=>{const r=await call(fetcher,url,{method,headers:{Authorization:'Bearer '+s.token,Accept:binary?'application/octet-stream':'application/json','Content-Type':'application/json'},signal:s.controller.signal},binary);if(sessions.get(ctx.sid)!==s||valid(ctx)!==s||!authorize())reject('La sesión cambió o expiró.');return r;};
  try{
   if(op==='proposal'){
    if(s.job?.state==='pending')reject('Consulta el ticket pendiente antes de solicitar otro.');
    const result=await get(proposalUrl37(data.kind,data.period));if(!ticketOK(result.numTicket))reject('SUNAT no devolvió un ticket válido.');
    s.job={kind:data.kind,period:data.period,ticket:result.numTicket,state:'pending'};
   }else if(op==='periods'){
    return {...status(ctx),periods:readPeriods39(await get(periodsUrl39(data.kind)))};
   }else if(op==='summary'){
    const files=readSummary39(await get(summaryUrl39(data.kind,data.period,data.type),true),data.kind,data.period,data.type);
    return {...status(ctx),files,summary:{kind:data.kind,period:data.period,type:data.type}};
   }else if(op==='inconsistencies'){
    return {...status(ctx),inconsistencies:readInconsistency39(await get(inconsistencyUrl39(data.kind,data.period,data.type),false,data.kind==='RCE'?'POST':'GET'),ctx,data.period,data.type)};
   }else if(op==='poll'){
    if(!s.job)reject('No hay ticket activo.');const job=s.job;
    Object.assign(job,readTicket37(await get(ticketUrl37(job.kind,job.period,job.ticket)),job));
   }else if(op==='file'){
    const job=s.job;if(job?.state!=='ready'||!Number.isInteger(data.index)||!job.files[data.index])reject('Archivo no disponible.');
    const files=unzip37(await get(reportUrl37(job,job.files[data.index]),true));return {...status(ctx),files};
   }else reject('Operación SIRE no admitida.');
   return status(ctx);
  }catch(e){if(sessions.get(ctx.sid)===s&&(e.status===401||e.status===403||!authorize()))purge(ctx.sid);throw e;}finally{s.busy=false;}
 }
 return {run,purge,status,boundRuc};
}
export const sire37=createSire37();
