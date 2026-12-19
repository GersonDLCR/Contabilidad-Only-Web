import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connect, load, save, verify } from "../lib/store.mjs";
import { run } from "../lib/core.mjs";
import { today } from "../lib/catalog.mjs";
import { seed } from "../lib/seed.mjs";
import { schema } from "../lib/schema.mjs";
function temp(t) {
  const path = mkdtempSync(join(tmpdir(), "mena-"));
  t.after(() => rmSync(path, { recursive: true, force: true }));
  return path;
}
function old(path, d) {
  const file = join(path, "lumen.sqlite");
  const sql = new DatabaseSync(file);
  sql.exec("CREATE TABLE state(id INTEGER PRIMARY KEY,body TEXT)");
  sql.prepare("INSERT INTO state VALUES(1,?)").run(JSON.stringify(d));
  sql.close();
  return file;
}
function mutate(s, k, data, op = "save", id) {
  const before = load(s),
    after = structuredClone(before);
  s.exec("BEGIN IMMEDIATE");
  try {
    const r = run(after, { k, data, op, id });
    save(s, after, before);
    verify(s);
    assert.deepEqual(load(s), after);
    s.exec("COMMIT");
    return r;
  } catch (e) {
    s.exec("ROLLBACK");
    throw e;
  }
}
test("E02 · esquema reproducible, 39 tablas, claves externas activas", (t) => {
  assert.equal(
    readFileSync(new URL("../docs/E02.sql", import.meta.url), "utf8"),
    schema,
  );
  const s = connect(temp(t));
  try {
    assert.equal(
      s.prepare("SELECT count(*) n FROM sqlite_master WHERE type='table'").get()
        .n,
      39,
    );
    assert.throws(
      () => s.exec("UPDATE agenda SET Paciente='ausente'"),
      /FOREIGN KEY/,
    );
    assert.throws(() => s.exec("UPDATE prod SET Stock=-1"), /CHECK/);
    assert.throws(() => s.exec("UPDATE journal SET Debe=Haber"), /CHECK/);
    assert.throws(() => s.exec("UPDATE prod SET SKU='UNO'"), /UNIQUE/);
    verify(s);
  } finally {
    s.close();
  }
});
test("E02 · migración sin alterar el archivo ni repetir semillas", (t) => {
  const path = temp(t),
    d = seed();
  d.branch[0].Nombre = "Óptica Lumen";
  const file = old(path, d),
    buf = readFileSync(file);
  d.branch[0].Nombre = "Óptica Mena";
  for (let i = 0; i < 2; i++) {
    const s = connect(path);
    try {
      assert.deepEqual(load(s), d);
      verify(s);
    } finally {
      s.close();
    }
  }
  assert.deepEqual(readFileSync(file), buf);
});
test("E02 · no se importan datos huérfanos ni se inicia una demo encima", (t) => {
  const path = temp(t),
    d = seed();
  d.agenda[0].Paciente = "inexistente";
  old(path, d);
  assert.throws(() => connect(path), /referencias/);
  const s = new DatabaseSync(join(path, "mena.sqlite"));
  assert.equal(s.prepare("PRAGMA user_version").get().user_version, 0);
  s.close();
  assert.throws(() => connect(path));
});
test("E02 · cobro, devolución, reserva, ajustes, transferencia y orden", (t) => {
  const s = connect(temp(t)),
    d = load(s),
    Fecha = today();
  try {
    mutate(s, "sale", { Efectivo: 200, Yape: 100 }, "pay", d.sale[0].id);
    mutate(s, "order", { Estado: "Entregada" }, "state", d.order[0].id);
    mutate(s, "sale", { Medio: "Tarjeta" }, "refund", d.sale[0].id);
    const a = d.reserve[0];
    mutate(s, "pos", {
      Fecha,
      Paciente: a.Paciente,
      Documento: "Boleta",
      Reserva: a.id,
      Detalle: [{ product: a.Producto, q: 1 }],
    });
    mutate(s, "transfer", {
      Fecha,
      Producto: a.Producto,
      Origen: d.warehouse[1].id,
      Destino: d.warehouse[0].id,
      Cantidad: 1,
    });
    const p = mutate(s, "prod", {
      Nombre: "Montura nueva",
      Categoría: "Montura",
      SKU: "TEST",
      Precio: 250,
      Costo: 80,
      Stock: 1,
      Imagen: "Sin foto",
    });
    mutate(s, "adjust", {
      Fecha,
      Producto: p.id,
      Tipo: "Salida",
      Cantidad: 1,
      Motivo: "Baja",
    });
    mutate(s, "purchase", {
      Fecha,
      Vence: Fecha,
      Proveedor: d.vendor[0].id,
      Factura: "F-TEST",
      Producto: p.id,
      Total: 150,
      Cantidad: 2,
      Plin: 100,
    });
  } finally {
    s.close();
  }
});
test("E02 · activo, comisión, reversión y cierre de caja", (t) => {
  const s = connect(temp(t)),
    d = load(s),
    Fecha = today();
  try {
    const a = mutate(s, "asset", {
      Nombre: "Equipo",
      Ubicación: "Sede",
      Costo: 4000,
      Meses: 36,
      Fecha,
    });
    mutate(s, "asset", {}, "toggle", a.id);
    mutate(s, "commission", {
      Periodo: Fecha.slice(0, 7),
      Empleado: d.staff[0].id,
      Medio: "Yape",
    });
    const j = mutate(s, "journal", {
      Fecha,
      Debe: "101",
      Haber: "501",
      Total: 100,
      Concepto: "Prueba",
    });
    mutate(s, "journal", {}, "toggle", j.id);
    mutate(s, "cash", { Conteo: 170 }, "toggle", d.cash[0].id);
  } finally {
    s.close();
  }
});
