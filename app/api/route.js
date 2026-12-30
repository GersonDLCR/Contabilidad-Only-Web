import {hostedDemo,demoSirePolicy40,permitSireRuc40,demoConfig,demoDirectory,checkDemoKey,createDemo,demoCookie,destroyDemo} from "../../lib/hosted-demo.mjs";
import {sessionStatus} from "../../lib/session-status.mjs";
import {sire37} from "../../lib/sire37.mjs";
import {savePreview,readPreview} from "../../lib/bcrp-preview.mjs";
import {queryOfficial} from "../../lib/bcrp.mjs";
import {localOrigin} from "../../lib/local-http.mjs";
import { readCommand,allowRead,jsonMedia } from "../../lib/http-limit.mjs";
import { execute } from "../../lib/security.mjs";
import {openDB} from "../../lib/sites.mjs";
export const runtime = "nodejs";
const privateHeaders={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
const reject=(error,status=403)=>Response.json({error},{status,headers:privateHeaders});
const demoGate=(notice)=>Response.json({login:true,hostedDemo:true,demoGate:true,notice},{headers:privateHeaders});
const directory=req=>hostedDemo()?demoDirectory(req.cookies.get("mena_demo")?.value):"data";
function handle(req, cmd, dir="data") {
  try {
    const { body, cookie, status, purgeSire=[] } = execute(
      cmd,
      req.cookies.get("mena")?.value,dir,
    );
    for(const sid of purgeSire)sire37.purge(sid);
    const headers = {...privateHeaders};
    if (cookie !== undefined)
      headers["Set-Cookie"] =
        "mena=" +
        cookie +
        "; HttpOnly; SameSite=Strict; Path=/; Max-Age=" +
        (cookie ? 28800 : 0) +
        (hostedDemo()||req.nextUrl.protocol === "https:" ? "; Secure" : "");
    if(hostedDemo()){body.hostedDemo=true;if(body.me){body.me.hostedDemo=true;body.me.sireReadonly39=!!demoSirePolicy40()&&body.me.Rol==="Administrador";body.me.sireAny40=body.me.sireReadonly39&&!demoSirePolicy40().fixed;}}
    return Response.json(body, { headers, status });
  } catch {
    return Response.json(
      { error: "No se pudo abrir la base. Revisa npm run db:check." },
      { status: 500, headers:privateHeaders },
    );
  }
}
export function GET(req) {
  if(req.headers.get("sec-fetch-site")==="cross-site"||!localOrigin(req))return reject(hostedDemo()?"Demo no configurada o dominio no autorizado.":"Acceso local únicamente.");
  if(!allowRead(req.cookies.get("mena")?.value))return Response.json({error:"Demasiadas consultas. Espera un minuto."},{status:429,headers:{...privateHeaders,"Retry-After":"60"}});
  const dir=directory(req);
  if(req.nextUrl.searchParams.get("status")==="1"){try{return dir?sessionStatus(req,dir):Response.json({},{headers:privateHeaders});}catch{return reject("Sesión temporalmente no disponible.",503);}}
  if(!dir)return demoGate("Abre una copia temporal con tu clave de acceso demo.");
  return handle(req,undefined,dir);
}
export async function POST(req) {
  const origin = req.headers.get("origin");
  const expected=localOrigin(req);
  const sameOrigin=expected && (hostedDemo()?origin===expected:(!origin || origin===expected));
  if (
    !jsonMedia(req.headers.get("content-type")) ||
    req.headers.get("sec-fetch-site") === "cross-site" ||
    !sameOrigin
  )
    return Response.json({error:"Origen o formato de solicitud no autorizado."},{status:403,headers:privateHeaders});
  const cmd=await readCommand(req,req.cookies.get("mena")?.value);
  if(typeof cmd==="number") return Response.json({error:cmd===429?"Demasiadas solicitudes. Espera un minuto.":"Solicitud inválida o demasiado grande."},{status:cmd,headers:{...privateHeaders,...(cmd===429?{"Retry-After":"60"}:{})}});
  let dir=directory(req);
  if(hostedDemo()){
    if(!demoConfig())return reject("Demo no configurada.");
    if(cmd.op==="demoStart"){
      if(!checkDemoKey(cmd.Clave))return reject("Clave de acceso demo incorrecta.",401);
      if(dir)return handle(req,undefined,dir);
      try{
        const created=createDemo();dir=created.dir;
        const response=handle(req,undefined,dir);
        if(response.status!==200){destroyDemo(dir);return response;}
        response.headers.append("Set-Cookie",demoCookie(created.cookie));
        return response;
      }catch{return reject("No se pudo preparar la copia temporal. Comprueba la plantilla o reintenta más tarde.",503);}
    }
    if(cmd.op==="demoReset"){
      if(dir){try{const db=openDB(dir);try{for(const {sid} of db.prepare("SELECT sid FROM sessions").all())sire37.purge(sid);}finally{db.close();}}catch{/* TTL also bounds memory */}}
      destroyDemo(dir);
      const response=demoGate("Copia descartada. Puedes comenzar otra.");
      response.headers.append("Set-Cookie",demoCookie("",0));
      response.headers.append("Set-Cookie","mena=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0");
      return response;
    }
    if(!dir)return reject("La copia temporal venció o cambió de instancia. Recarga para crear otra.",409);
    if(cmd.op==="sire37"&&!demoSirePolicy40())return reject("SUNAT real no disponible en la demo pública. Usa archivos ficticios o el entorno local.");
  }
  if(cmd.op==="sire37"){
    // Never pass SOL credentials or response files to the persistence/audit pathway.
    const credential=req.cookies.get("mena")?.value;
    const authorize=()=>{const p=execute({op:"sireAuth37",sid:cmd.sid,site:cmd.site},credential,dir);return p.body.authorized?p.body:null;};
    try{
      if(!origin||origin!==expected||cmd.k!=="sire")return Response.json({error:"Origen de consulta no autorizado."},{status:403,headers:privateHeaders});
      const ctx=authorize();
      if(!ctx){return Response.json({error:"Sesión o permiso SIRE no disponible."},{status:403,headers:privateHeaders});}
      if(ctx.isolated){
        const policy=demoSirePolicy40();
        if(typeof cmd.binding!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(cmd.binding))return reject("Abre la vista privada de SIRE nuevamente.");
        ctx.binding=cmd.binding;
        if(cmd.action==="connect"){
          if(!permitSireRuc40(policy,cmd.data?.ruc)||cmd.data?.confirmed!==true)return reject("RUC no autorizado o inválido, o falta confirmación de consulta privada.");
          ctx.ruc=cmd.data.ruc;
        }else{
          // Never accept a RUC supplied by the browser after authentication.
          ctx.ruc=sire37.boundRuc(ctx.sid,ctx.site,ctx.binding);
          if(!ctx.ruc||!permitSireRuc40(policy,ctx.ruc)){if(ctx.ruc)sire37.purge(ctx.sid);if(["status","disconnect"].includes(cmd.action))return Response.json({connected:false},{headers:privateHeaders});return reject("Conecta SUNAT primero.");}
        }
      }
      const result=await sire37.run(ctx,{op:cmd.action,data:cmd.data},()=>{const p=authorize();return !!p&&p.site===ctx.site&&p.isolated===ctx.isolated&&(ctx.isolated?permitSireRuc40(demoSirePolicy40(),ctx.ruc):p.ruc===ctx.ruc);});
      if(ctx.isolated&&Buffer.byteLength(JSON.stringify(result))>3_000_000)return reject("Respuesta supera el límite de la demo. Consulta este archivo en la instalación local.",413);
      return Response.json(result,{headers:privateHeaders});
    }catch(e){return Response.json({error:e instanceof Error&&typeof e.message==="string"&&/^(SUNAT|No se pudo|Respuesta|Revisa|Sesión|La sesión|Hay|Demasiadas|Conecta|Consulta|Libro|Ticket|Archivo|Estado|El |Directorio|Datos|Entrada|ZIP|Operación)/.test(e.message)?e.message:"No fue posible completar la consulta SIRE."},{status:400,headers:privateHeaders});}
  }
  if(cmd.op==="sireAuth37")return Response.json({error:"Operación interna."},{status:400,headers:privateHeaders});
  if(["bcrpPreview23","bcrpImport23","bcrpAuth23"].includes(cmd.op)){
    if(cmd.op==="bcrpAuth23"||cmd.k!=="rates")return Response.json({error:"Solicitud inválida."},{status:400,headers:privateHeaders});
    const permission=execute({op:"bcrpAuth23",sid:cmd.sid,site:cmd.site},req.cookies.get("mena")?.value,dir);
    if(!permission.body.authorized)return Response.json({error:permission.body.error||"Inicia sesión."},{status:403,headers:privateHeaders});
    try{
      if(cmd.op==="bcrpPreview23"){
        const rows=await queryOfficial(cmd.data?.Fecha);
        const previewId=savePreview(cmd.sid,cmd.site,cmd.data.Fecha,rows);
        return Response.json({rows,previewId},{headers:privateHeaders});
      }
      const rows=readPreview(cmd.data?.previewId,cmd.sid,cmd.site,cmd.data?.Fecha,cmd.data?.expected);
      if(!rows)return Response.json({error:"La consulta venció, cambió o falta confirmar. Consulta nuevamente."},{status:409,headers:privateHeaders});
      return handle(req,{...cmd,data:{rows}},dir);
    }catch(e){return Response.json({error:e.message},{status:502,headers:privateHeaders});}
  }
  return handle(req,cmd,dir);
}
