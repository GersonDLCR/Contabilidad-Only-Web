import {localOrigin} from "../../../lib/local-http.mjs";
import {hostedDemo} from "../../../lib/hosted-demo.mjs";
import {sessionStatus} from "../../../lib/session-status.mjs";
export const runtime = "nodejs";
export function GET(req) {
  if(!localOrigin(req)||hostedDemo())return Response.json({error:"Utiliza la API de sesión autorizada."},{status:403,headers:{"Cache-Control":"private, no-store"}});
  return sessionStatus(req);
}
