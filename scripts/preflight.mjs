import {validateSecurityConfig} from "../lib/security-config.mjs";
import {existsSync, readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {join, resolve} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = path => JSON.parse(readFileSync(path, "utf8"));
const equalMap = (a = {}, b = {}) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every(key => a[key] === b[key]);
};

export function validateRuntime(version, expected) {
  if (!/^\d+$/.test(expected) || version.split(".")[0] !== expected)
    throw Error(`Node ${expected}.x requerido; detectado ${version}. Usa la rama .nvmrc.`);
}

export function validateLock(manifest, lock) {
  const entry = lock.packages?.[""];
  if (lock.lockfileVersion !== 3 || !entry || manifest.name !== entry.name ||
      manifest.version !== entry.version)
    throw Error("package-lock.json no corresponde al proyecto (formato 3 requerido).");
  for (const key of ["dependencies", "devDependencies", "optionalDependencies", "engines"]) {
    if (!equalMap(manifest[key], entry[key]))
      throw Error(`package.json y package-lock.json difieren: ${key}.`);
  }
  for (const name of Object.keys({...manifest.dependencies, ...manifest.devDependencies})) {
    if (!lock.packages[`node_modules/${name}`]?.version)
      throw Error(`Dependencia no resuelta en el lock: ${name}.`);
  }
}

export function validateInstalled(directory, manifest, lock) {
  const errors = [];
  for (const name of Object.keys({...manifest.dependencies, ...manifest.devDependencies})) {
    const path = join(directory, "node_modules", name, "package.json");
    const expected = lock.packages[`node_modules/${name}`].version;
    let actual;
    try { actual = read(path).version; } catch { /* ausencia o JSON corrupto */ }
    if (actual !== expected) errors.push(`${name}: esperado ${expected}, detectado ${actual ?? "ausente o ilegible"}`);
  }
  for (const bin of ["next", "eslint", "tsc", "playwright"]) {
    if (!existsSync(join(directory, "node_modules", ".bin", bin + (process.platform === "win32" ? ".cmd" : ""))))
      errors.push(`Falta ejecutable ${bin}`);
  }
  if (errors.length) throw Error(errors.join("\n") + "\nEjecuta npm ci --include=dev --include=optional.");
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length && args[0] !== "--runtime-only"))
    throw Error("Uso: node scripts/preflight.mjs [--runtime-only]");
  validateSecurityConfig();
  const expected = readFileSync(join(root, ".nvmrc"), "utf8").trim();
  validateRuntime(process.versions.node, expected);
  const manifest = read(join(root, "package.json"));
  const lockBytes = readFileSync(join(root, "package-lock.json"));
  const lock = JSON.parse(lockBytes);
  validateLock(manifest, lock);
  const {DatabaseSync} = await import("node:sqlite");
  const db = new DatabaseSync(":memory:");
  try {
    db.exec("PRAGMA foreign_keys=ON; CREATE TABLE probe(id INTEGER PRIMARY KEY); BEGIN; INSERT INTO probe VALUES(1); ROLLBACK;");
    if (db.prepare("SELECT count(*) AS n FROM probe").get().n !== 0 ||
        db.prepare("PRAGMA foreign_keys").get().foreign_keys !== 1)
      throw Error("SQLite no supera la comprobación de transacciones.");
    console.log("SQLite:", db.prepare("SELECT sqlite_version() AS v").get().v);
  } finally { db.close(); }
  if (!args.length) validateInstalled(root, manifest, lock);
  console.log("Node:", process.version, "| Plataforma:", process.platform, process.arch);
  console.log("Lock SHA-256:", createHash("sha256").update(lockBytes).digest("hex"));
  console.log(args.length ? "Entorno base correcto (sin comprobar instalación)." : "Entorno e instalación directa correctos.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => { console.error("Preflight Mena:", error.message); process.exitCode = 1; });
}
