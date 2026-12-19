import {requiredMfa,sessionModeValid,validateSecurityConfig} from "../../../lib/security-config.mjs";
import {localOrigin} from "../../../lib/local-http.mjs";
import { createHash } from "node:crypto";
import { openDB } from "../../../lib/sites.mjs";
export const runtime = "nodejs";
export function GET(req) {
  if(!localOrigin(req))return Response.json({error:"Acceso local únicamente."},{status:403,headers:{"Cache-Control":"private, no-store"}});
  validateSecurityConfig();
  const sql = openDB();
  try {
    const now = Date.now(),
      key = createHash("sha256")
        .update(req.cookies.get("mena")?.value || "")
        .digest("hex");
    const session = sql
      .prepare(
        "SELECT sid,site,Rol,EXISTS(SELECT 1 FROM factors WHERE factors.uid=user.id) mfa FROM sessions JOIN user ON uid=user.id WHERE token=? AND expiry>? AND last>? AND Estado='Activo' AND (Rol='Administrador' OR EXISTS(SELECT 1 FROM access a WHERE a.uid=user.id AND a.site=sessions.site))",
      )
      .get(key, now, now - 1800000);
    return Response.json(session && sessionModeValid(session.sid) && (!requiredMfa(session.Rol)||session.mfa) ? {sid:session.sid,site:session.site} : {}, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } finally {
    sql.close();
  }
}
