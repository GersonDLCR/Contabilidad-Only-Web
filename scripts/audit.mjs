import { DatabaseSync } from "node:sqlite";
import { writeFileSync, readFileSync } from "node:fs";
import { seal } from "../lib/seal.mjs";
import assert from "node:assert/strict";
const [mode,file]=process.argv.slice(2);
if(!file || !["create","check"].includes(mode)) throw Error("Usa npm run audit:seal -- create o check seguido del archivo");
const db=new DatabaseSync("data/mena.sqlite",{readOnly:true});
try {
  db.exec("BEGIN");
  if(mode==="create") writeFileSync(file,JSON.stringify(seal(db)),{flag:"wx",mode:0o600});
  else {
    const expected=JSON.parse(readFileSync(file,"utf8"));
    assert(Number.isSafeInteger(expected.end) && expected.end>=0);
    assert.deepEqual(seal(db,expected.end),expected,"Historial alterado o clave incorrecta");
  }
  console.log("Sello de auditoría correcto");
} finally {db.close();}
