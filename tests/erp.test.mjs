import test from "node:test";
import assert from "node:assert/strict";
import { seed } from "../lib/seed.mjs";
import { run } from "../lib/core.mjs";
import { today } from "../lib/catalog.mjs";
import { derive } from "../lib/views.mjs";
const initial = seed(),
  db = () => structuredClone(initial);
test("S/ 500 y adelanto. Entrega únicamente después del cobro", () => {
  const d = db(),
    a = d.sale[0],
    o = d.order[0];
  assert.equal(a.Total, 50000);
  assert.equal(a.Saldo, 30000);
  const deliver = {
    op: "state",
    k: "order",
    id: o.id,
    data: { Estado: "Entregada" },
  };
  assert.throws(() => run(d, deliver), /saldo/);
  run(d, {
    k: "sale",
    op: "pay",
    id: a.id,
    data: { Efectivo: 150, Tarjeta: 100, Plin: 50 },
  });
  run(d, deliver);
  assert.equal(a.Saldo, 0);
  assert.equal(o.Estado, "Entregada");
  assert.equal(d.cash[0].Esperado, 32000);
});
test("Rechazo de sobrepago", () =>
  assert.throws(
    () =>
      run(db(), {
        k: "sale",
        op: "pay",
        id: initial.sale[0].id,
        data: { Yape: 301 },
      }),
    /mayor/,
  ));
test("Devolución, movimiento físico y reembolso", () => {
  const d = db(),
    s = d.sale[0],
    p = d.prod.find((p) => p.id === s.Detalle[0].product),
    n = p.Stock;
  run(d, { k: "sale", op: "refund", id: s.id, data: { Medio: "Yape" } });
  assert.equal(p.Stock, n + 1);
  assert.equal(d.pay[0].Importe, -20000);
  assert.equal(d.doc[0].Total, -50000);
  assert.equal(d.order[0].Estado, "Cancelada");
});
test("Saldos contables y auxiliares", () => {
  const d = derive(db()),
    account = (c) => d.chart.find((x) => x.Código === c).Saldo;
  assert.equal(
    d.chart.reduce((s, x) => s + x.Saldo, 0),
    0,
  );
  assert.equal(
    account("121"),
    d.sale.reduce((s, x) => s + x.Saldo, 0),
  );
  assert.equal(account("421"), -76700);
  assert.equal(
    account("201"),
    d.stock.reduce((s, x) => s + x.Valor, 0),
  );
});
test("Reserva convertida en venta una sola vez", () => {
  const d = db(),
    r = d.reserve[0];
  const cmd = {
    k: "pos",
    data: {
      Paciente: r.Paciente,
      Reserva: r.id,
      Documento: "Boleta",
      Detalle: [{ product: r.Producto, q: 1 }],
      Fecha: today(),
    },
  };
  run(d, cmd);
  assert.equal(r.Estado, "Vendida");
  assert.throws(() => run(d, cmd));
});
test("Transferencia conserva unidades", () => {
  const d = db(),
    p = d.prod.at(-1),
    n = p.Stock;
  run(d, {
    k: "transfer",
    data: {
      Origen: d.warehouse[1].id,
      Destino: d.warehouse[0].id,
      Fecha: today(),
      Producto: p.id,
      Cantidad: 3,
    },
  });
  assert.equal(p.Stock, n);
  assert.equal(p.ubicación[d.warehouse[0].id], 3);
});
test("Protección de inventario", () =>
  assert.throws(
    () =>
      run(db(), {
        k: "adjust",
        data: {
          Fecha: today(),
          Producto: initial.prod.at(-1).id,
          Tipo: "Salida",
          Cantidad: 500,
          Motivo: "Conteo",
        },
      }),
    /insuficiente/,
  ));
test("Bloqueo por cierre contable", () => {
  const d = db();
  run(d, {
    k: "period",
    data: { Responsable: "Ana", Periodo: today().slice(0, 7) },
  });
  assert.throws(
    () =>
      run(d, {
        k: "journal",
        data: {
          Fecha: today(),
          Debe: "101",
          Haber: "501",
          Total: 40,
          Concepto: "Aporte",
        },
      }),
    /cerrado/,
  );
});
test("Ventas no puede crear usuarios", () =>
  assert.throws(() => run(db(), { k: "user" }, { Rol: "Ventas" }), /permiso/));
test("Recetas históricas protegidas", () =>
  assert.throws(
    () => run(db(), { k: "rx", id: initial.rx[0].id }),
    /protegido/,
  ));
test("Cotización vinculada y bloqueo de doble conversión", () => {
  const d = db(),
    q = d.quote[0],
    cmd = { k: "pos", source: q.id, data: { ...q, Documento: "Ticket" } };
  run(d, cmd);
  assert.equal(q.Estado, "Convertida");
  assert.throws(() => run(d, cmd));
});
