import { createHmac } from "node:crypto";
import { serviceKey } from "./vault.mjs";
export function seal(db, limit) {
  const end=limit ?? db.prepare("SELECT coalesce(max(id),0) n FROM events").get().n;
  const mac=createHmac("sha256",serviceKey("events",limit===undefined));
  mac.update(JSON.stringify(end));
  for(const row of db.prepare("SELECT id,at,actor,action,site,ref FROM events WHERE id<=? ORDER BY id").iterate(end))
    mac.update(JSON.stringify(row)+"\n");
  return {end,hash:mac.digest("hex")};
}
