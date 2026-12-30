import {accountMfa42,effectiveUser42} from "./roles42.mjs";
import {sessionModeValid,validateSecurityConfig} from "./security-config.mjs";
import { createHash } from "node:crypto";
import { openDB } from "./sites.mjs";
export function sessionStatus(req,dir="data") {
  validateSecurityConfig();
  const sql = openDB(dir);
  try {
    const now = Date.now(),
      key = createHash("sha256")
        .update(req.cookies.get("mena")?.value || "")
        .digest("hex");
    const session = sql
      .prepare(
        "SELECT sessions.*,user.id,user.Rol,user.Estado,EXISTS(SELECT 1 FROM factors WHERE factors.uid=user.id) mfa FROM sessions JOIN user ON uid=user.id WHERE token=? AND expiry>? AND last>? AND Estado='Activo' AND (Rol='Administrador' OR EXISTS(SELECT 1 FROM access a WHERE a.uid=user.id AND a.site=sessions.site))",
      )
      .get(key, now, now - 1800000);
    const effective=session&&effectiveUser42(sql,session,session);
    return Response.json(effective && sessionModeValid(session.sid) && (!accountMfa42(sql,effective)||session.mfa) ? {sid:session.sid,site:session.site} : {}, {
      headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options":"nosniff", "Referrer-Policy":"no-referrer" },
    });
  } finally {
    sql.close();
  }
}
