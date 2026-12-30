import {localOrigin} from "../../../lib/local-http.mjs";
import {hostedDemo} from "../../../lib/hosted-demo.mjs";
import {sessionStatus} from "../../../lib/session-status.mjs";
import {allowRead} from "../../../lib/http-limit.mjs";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
export const runtime = "nodejs";
export function GET(req) {
  if(req.headers.get("sec-fetch-site")==="cross-site"||!localOrigin(req)||hostedDemo())return Response.json({error:"Utiliza la API de sesión autorizada."},{status:403,headers});
  if(!allowRead(req.cookies.get("mena")?.value))return Response.json({error:"Demasiadas consultas. Espera un minuto."},{status:429,headers:{...headers,"Retry-After":"60"}});
  try{return sessionStatus(req);}catch{return Response.json({error:"Sesión temporalmente no disponible."},{status:503,headers});}
}
