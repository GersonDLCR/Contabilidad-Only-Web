import { recover } from "../lib/vault.mjs";
import { restorePlain } from "../lib/db-maintenance.mjs";
const [source,target,...extra]=process.argv.slice(2);
if(!source||!target||extra.length) throw Error("Uso: npm run db:restore -- respaldo.sqlite directorio-nuevo");
console.log("Restauración verificada:",source.toLowerCase().endsWith(".mena")?await recover(source,target):restorePlain(source,target));
