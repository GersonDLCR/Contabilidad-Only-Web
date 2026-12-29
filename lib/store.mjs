import {isDemoDirectory} from "./hosted-demo.mjs";
import { DatabaseSync } from "node:sqlite";
import { isDeepStrictEqual } from "node:util";
import { join } from "node:path";
import { existsSync, mkdirSync } from "node:fs";
import { schema, fields, quote, opKeys } from "./schema.mjs";
import { seed } from "./seed.mjs";
import { initial, check } from "./core.mjs";

const keys = Object.keys(fields);
export function load(sql) {
  const state = initial();
  Object.assign(
    state,
    sql.prepare("SELECT version,n FROM control WHERE id=1").get(),
  );
  const index = {};
  for (const k of keys) {
    index[k] = new Map();
    state[k] = sql
      .prepare("SELECT * FROM " + quote(k) + " ORDER BY posicion DESC")
      .all()
      .map((rec) => {
        const row = { id: rec.id };
        for (const [name, type] of Object.entries(fields[k])) {
          const value = rec[name];
          if (value !== null)
            row[name] = type === "bool" ? Boolean(value) : value;
          else if (
            type.endsWith("?") &&
            (type.startsWith("@") || type === "axis?")
          )
            row[name] = "";
        }
        if (k === "prod" && rec.ubicada) row.ubicación = {};
        if (["sale", "quote"].includes(k)) row.Detalle = [];
        index[k].set(row.id, row);
        return row;
      });
  }
  for (const k of ["sale", "quote"])
    for (const { cabecera, product, q, Nombre, Precio, Costo } of sql
      .prepare("SELECT * FROM " + k + "_lineas ORDER BY linea")
      .all())
      index[k]
        .get(cabecera)
        .Detalle.push({ product, q, Nombre, Precio, Costo });
  for (const { producto, almacen, cantidad } of sql
    .prepare("SELECT * FROM existencias")
    .all())
    index.prod.get(producto).ubicación[almacen] = cantidad;
  for (const { activo, periodo, importe } of sql
    .prepare("SELECT * FROM depreciaciones")
    .all())
    index.asset.get(activo)[periodo] = importe;
  return state;
}
function encode(r, f, type) {
  const v = r[f];
  if (
    v === undefined ||
    (v === "" && (type.startsWith("@") || type === "axis?"))
  )
    return null;
  return type === "bool" ? Number(v) : v;
}
export function save(sql, db, previous = {}) {
  sql.exec("PRAGMA defer_foreign_keys=ON");
  const execute = (stmt, ...values) => sql.prepare(stmt).run(...values);
  execute("UPDATE control SET version=?, n=? WHERE id=1", db.version, db.n);
  for (const k of keys) {
    const before = new Map((previous[k] || []).map((r) => [r.id, r]));
    const cols = Object.keys(fields[k]);
    if (k === "prod") cols.push("ubicada");
    const names = cols.map(quote);
    let add, update;
    for (const [idx, r] of db[k].entries()) {
      const prior = before.get(r.id);
      if (prior && isDeepStrictEqual(prior, r)) continue;
      const values = cols.map((f) =>
        f === "ubicada" ? Number(!!r.ubicación) : encode(r, f, fields[k][f]),
      );
      if (prior) {
        update ??= sql.prepare(
          "UPDATE " +
            quote(k) +
            " SET " +
            names.map((n) => n + "=?").join(",") +
            " WHERE id=?",
        );
        update.run(...values, r.id);
      } else {
        if (opKeys.includes(k))
          execute("INSERT INTO operaciones VALUES(?,?)", r.id, k);
        add ??= sql.prepare(
          "INSERT INTO " +
            quote(k) +
            "(id,posicion," +
            names.join(",") +
            ") VALUES(?,?," +
            cols.map(() => "?").join(",") +
            ")",
        );
        add.run(r.id, db[k].length - idx, ...values);
      }
      if (k === "prod")
        for (const [loc, num] of Object.entries(r.ubicación || {}))
          if (num !== prior?.ubicación?.[loc])
            execute(
              "INSERT INTO existencias VALUES(?,?,?) ON CONFLICT(producto,almacen) DO UPDATE SET cantidad=excluded.cantidad",
              r.id,
              loc,
              num,
            );
      if (k === "asset")
        for (const month of Object.keys(r))
          if (/^\d{4}-\d{2}$/.test(month) && !prior?.[month])
            execute(
              "INSERT INTO depreciaciones VALUES(?,?,?)",
              r.id,
              month,
              r[month],
            );
      if (!prior && ["sale", "quote"].includes(k))
        r.Detalle.forEach(({ product, q, Nombre, Precio, Costo }, i) =>
          execute(
            "INSERT INTO " + k + "_lineas VALUES(?,?,?,?,?,?,?)",
            r.id,
            i,
            product,
            q,
            Nombre,
            Precio,
            Costo,
          ),
        );
    }
  }
}
export function verifyPhysical(sql) {
  check(
    sql.prepare("PRAGMA integrity_check").get().integrity_check === "ok",
    "Error de integridad SQLite",
  );
  check(
    !sql.prepare("PRAGMA foreign_key_check").get(),
    "Existen referencias inválidas",
  );
}
export function verify(sql, physical = true) {
  if (physical) verifyPhysical(sql);
  check(
    !sql
      .prepare(
        "SELECT id FROM prod p WHERE Stock<>COALESCE((SELECT SUM(cantidad) FROM existencias WHERE producto=p.id),0) OR Reserva<>COALESCE((SELECT SUM(Cantidad) FROM reserve WHERE Producto=p.id AND Estado='Reservada'),0)",
      )
      .get(),
    "Revisa existencias y reservas",
  );
  check(
    !sql
      .prepare(
        "SELECT id FROM asset a WHERE Depreciación<>COALESCE((SELECT SUM(importe) FROM depreciaciones WHERE activo=a.id),0)",
      )
      .get(),
    "Depreciación inconsistente",
  );
  for (const k of ["sale", "quote"])
    check(
      !sql
        .prepare(
          "SELECT id FROM " +
            k +
            " h WHERE Total+Descuento<>COALESCE((SELECT SUM(q*Precio) FROM " +
            k +
            "_lineas WHERE cabecera=h.id),0)",
        )
        .get(),
      "Revisa los importes por línea",
    );
}
function legacy(path) {
  const source = new DatabaseSync(path, { readOnly: true });
  try {
    const db = JSON.parse(
      source.prepare("SELECT body FROM state WHERE id=1").get().body,
    );
    for (const b of db.branch)
      if (["Óptica Lumen", "Lumen"].includes(b.Nombre))
        b.Nombre = "Óptica Mena";
    return db;
  } finally {
    source.close();
  }
}
export function connect(dir = "data", upgrade) {
  if(isDemoDirectory(dir)&&!existsSync(join(dir,"mena.sqlite")))throw Error("Copia de demo caducada.");
  mkdirSync(dir, { recursive: true, mode:0o700 });
  const path = join(dir, "mena.sqlite"),
    old = join(dir, "lumen.sqlite");
  const sql = new DatabaseSync(path);
  try {
    sql.exec("PRAGMA busy_timeout=15000; PRAGMA foreign_keys=ON");
    if(isDemoDirectory(dir))sql.exec("PRAGMA max_page_count=8192; PRAGMA journal_size_limit=4194304;");
    const observed=sql.prepare("PRAGMA user_version").get().user_version;
    check(observed===0||(observed>=2&&observed<=46),"Versión de base incompatible");
    if(observed===0) check(!sql.prepare("SELECT 1 FROM sqlite_master WHERE type='table'").get(),
      "Archivo no reconocido. La base anterior debe llamarse lumen.sqlite");
    // WAL is local-file only. Avoid acquiring a writer lock on every current-schema open.
    if(sql.prepare("PRAGMA journal_mode").get().journal_mode!=="wal")
      sql.exec("PRAGMA journal_mode=WAL");
    if(observed===46) return sql;
    sql.exec("BEGIN IMMEDIATE");
    // Another process may have migrated while this connection waited.
    const version = sql.prepare("PRAGMA user_version").get().user_version;
    if (version === 0) {
      check(
        !sql.prepare("SELECT 1 FROM sqlite_master WHERE type='table'").get(),
        "Archivo no reconocido. La base anterior debe llamarse lumen.sqlite",
      );
      const migrate = existsSync(old);
      const db = migrate ? legacy(old) : seed();
      for (const key of [
        "trial",
        "rates",
        "rules",
        "review",
        "books",
        "family",
        "clinical",
      ])
        db[key] ??= [];
      sql.exec(schema);
      sql
        .prepare("INSERT INTO control(id,version,n,origen) VALUES(1,0,0,?)")
        .run(migrate ? "E01" : "Demo");
      save(sql, db);
      verify(sql);
      check(
        isDeepStrictEqual(load(sql), db),
        "La migración no coincide con los registros originales. Se canceló la importación.",
      );
    } else
      check([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46].includes(version), "Versión de base incompatible");
    if (upgrade && version < 46)
      upgrade(sql, version === 0 && !existsSync(old), version);
    sql.exec("COMMIT");
    return sql;
  } catch (e) {
    sql.close();
    throw e;
  }
}
