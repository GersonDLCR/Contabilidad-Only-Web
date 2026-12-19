import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync, mkdirSync, writeFileSync, rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {validateRuntime, validateLock, validateInstalled} from "../scripts/preflight.mjs";

const manifest = {name:"demo", version:"0.1", dependencies:{demo:"^1"}, devDependencies:{dev:"2"}, engines:{node:">=26.0.0 <27.0.0"}};
const lock = {lockfileVersion:3, packages:{"":structuredClone(manifest),"node_modules/demo":{version:"1.2.3"},"node_modules/dev":{version:"2.0.0"}}};

test("F3-01 acepta Node 26 y rechaza ramas no homologadas", () => {
  validateRuntime("26.15.1", "26");
  for (const version of ["22.16.0","24.24.0","25.0.0","27.0.0"]) assert.throws(() => validateRuntime(version,"26"), /Node 26/);
});

test("F3-01 detecta manifiesto y lock desincronizados", () => {
  validateLock(manifest, lock);
  for (const changed of [{...manifest, name:"otro"}, {...manifest, dependencies:{demo:"^2"}}, {...manifest, devDependencies:{}}, {...manifest, engines:{node:">=22"}}])
    assert.throws(() => validateLock(changed,lock), /lock.json/);
  const incomplete = structuredClone(lock);
  delete incomplete.packages["node_modules/demo"];
  assert.throws(() => validateLock(manifest,incomplete), /no resuelta/);
});

test("F3-01 detecta instalación ausente, alterada o sin ejecutables", () => {
  const dir = mkdtempSync(join(tmpdir(),"mena-preflight-"));
  try {
    assert.throws(() => validateInstalled(dir,manifest,lock), /ausente/);
    for (const [name, version] of [["demo","1.2.3"],["dev","2.0.0"]]) {
      const path = join(dir,"node_modules",name);
      mkdirSync(path,{recursive:true});
      writeFileSync(join(path,"package.json"),JSON.stringify({version}));
    }
    assert.throws(() => validateInstalled(dir,manifest,lock), /Falta ejecutable/);
    const bin = join(dir,"node_modules",".bin");
    mkdirSync(bin);
    for (const name of ["next","eslint","tsc","playwright"])
      writeFileSync(join(bin,name+(process.platform === "win32" ? ".cmd" : "")),"");
    validateInstalled(dir,manifest,lock);
    writeFileSync(join(dir,"node_modules","demo","package.json"),'{"version":"1.2.4"}');
    assert.throws(() => validateInstalled(dir,manifest,lock), /esperado 1.2.3/);
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
