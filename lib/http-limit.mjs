import {createHash} from "node:crypto";
const max=1024*1024;
const windowMs=60000;
export function createLimiter(maxTotal=3000,maxClient=300){
  let start=0,total=0;
  const clients=new Map();
  return (client="",now=Date.now())=>{
    if(now-start>=windowMs){start=now;total=0;clients.clear();}
    if(++total>maxTotal)return false;
    const count=(clients.get(client)||0)+1;
    clients.set(client,count);
    return count<=maxClient;
  };
}
const allow=createLimiter();
const authAllow=createLimiter(120,120);
const readAllow=createLimiter(1500,180);
const bucket=token=>typeof token==="string"&&/^[a-f0-9]{64}$/.test(token)?createHash("sha256").update(token).digest("hex"):"anonymous";
export const allowRead=token=>readAllow(bucket(token));
export const jsonMedia=header=>typeof header==="string"&&header.split(";")[0].trim().toLowerCase()==="application/json";
let sireStart=0,sireTotal=0;const sireClients=new Map();
function allowSireAuth(client,now=Date.now()){if(now-sireStart>=windowMs){sireStart=now;sireTotal=0;sireClients.clear();}if(++sireTotal>60)return false;const n=(sireClients.get(client)||0)+1;sireClients.set(client,n);return n<=6;}
export async function readCommand(req,token="") {
  // Cookie buckets bound independently; a global ceiling limits random-cookie abuse.
  // Forwarded addresses are deliberately ignored. This is loopback, not an Internet proxy.
  const client=bucket(token);
  if(!allow(client))return 429;
  if(Number(req.headers.get("content-length"))>max) return 413;
  if(!req.body) return 400;
  const reader=req.body.getReader(),chunks=[];
  let size=0;
  try {
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.length;
      if(size>max){await reader.cancel();return 413;}
      chunks.push(value);
    }
    const cmd=JSON.parse(Buffer.concat(chunks).toString());
    if(!cmd||typeof cmd!=="object"||Array.isArray(cmd))return 400;
    if(["login","recover","setup","demoStart"].includes(cmd.op)&&!authAllow("credentials"))return 429;
    if(cmd.op==="sire37"&&cmd.action==="connect"&&!allowSireAuth(client))return 429;
    return cmd;
  } catch{return 400;}
  finally{reader.releaseLock();}
}
