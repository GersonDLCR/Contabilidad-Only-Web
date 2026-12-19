// E02. Do not change these definitions in place after deployment.
// The persisted SQL snapshot is checked in tests before a new migration.
import { modules as M } from "./catalog.mjs";
export const quote = (s) => '"' + s.replaceAll('"', '""') + '"';
const extra = {
  sale: {
    Total: "$",
    Costo: "$",
    Saldo: "$",
    Estado: "text",
    Reserva: "@reserve",
  },
  quote: { Total: "$", Costo: "$" },
  order: { Paciente: "@pac" },
  prod: { Reserva: "qty?" },
  reserve: { Estado: "text" },
  move: {
    Fecha: "date",
    Almacén: "@warehouse",
    Producto: "@prod",
    Concepto: "text",
    Cambio: "int",
    Stock: "qty?",
    Valor: "$",
  },
  purchase: { Saldo: "$", Estado: "text" },
  cash: { Estado: "text", Esperado: "int", Conteo: "$", Diferencia: "int" },
  pay: {
    Fecha: "date",
    Referencia: "@operaciones",
    Medio: "text",
    Importe: "int",
    Estado: "text",
    Turno: "@cash?",
  },
  expense: { Saldo: "$", Estado: "text" },
  journal: { Manual: "bool", Reversión: "@journal" },
  period: { Estado: "text" },
  asset: { Depreciación: "$" },
  doc: {
    Fecha: "date",
    Venta: "@sale",
    Serie: "text",
    Documento: "text",
    Total: "int",
    Estado: "text",
  },
  user: { hash: "text", salt: "text", Estado: "text" },
  audit: {
    Fecha: "date",
    Hora: "text",
    Usuario: "text",
    Acción: "text",
    Referencia: "text",
  },
  commission: {
    Base: "$",
    Comisión: "$",
    Saldo: "$",
    Estado: "text",
    Fecha: "date",
  },
};
export const fields = {};
for (const [k, m] of Object.entries(M)) {
  if (k === "clinical" || k === "pos" || (!m.fields && !extra[k])) continue;
  const f = {
    ...(k === "sale" ? M.pos.fields : m.fields),
    ...(m.states.length ? { Estado: "text" } : {}),
    ...extra[k],
  };
  delete f.Detalle;
  delete f.Clave;
  fields[k] = f;
}
export const opKeys = ["sale", "purchase", "expense", "commission"];
const unique = {
  chart: ["Código"],
  user: ["Usuario"],
  prod: ["SKU"],
  warehouse: ["Nombre"],
  period: ["Periodo"],
  purchase: ["Proveedor", "Factura"],
  order: ["Venta"],
  doc: ["Serie"],
  budget: ["Categoría", "Periodo"],
  commission: ["Empleado", "Periodo"],
};
const checks = {
  prod: "Stock>=Reserva",
  journal: "Debe<>Haber",
  transfer: "Origen<>Destino",
  asset: "Depreciación<=Costo",
  purchase: "Saldo<=Total",
  sale: "Saldo<=Total",
  pay: "Importe<>0",
};
const nullable = new Set([
  "sale.Reserva",
  "journal.Manual",
  "journal.Reversión",
  "cash.Conteo",
  "cash.Diferencia",
  "order.Responsable",
  "order.Laboratorio",
  "order.Notas",
]);
export const sqlParts = [
  "CREATE TABLE control (id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL CHECK(version>=0), n INTEGER NOT NULL CHECK(n>=0), origen TEXT NOT NULL, creado TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT",
  "CREATE TABLE operaciones (id TEXT PRIMARY KEY, tipo TEXT NOT NULL CHECK(tipo IN ('sale','purchase','expense','commission'))) STRICT",
  "CREATE TABLE sessions(token TEXT PRIMARY KEY,uid TEXT NOT NULL REFERENCES user(id),expiry INTEGER NOT NULL) STRICT",
  "CREATE INDEX sesiones_usuario ON sessions(uid)",
];
for (const [k, f] of Object.entries(fields)) {
  const cols = ["id TEXT PRIMARY KEY", "posicion INTEGER UNIQUE NOT NULL"];
  const indexes = [];
  if (opKeys.includes(k)) cols[0] += " REFERENCES operaciones(id)";
  for (const [key, spec] of Object.entries(f)) {
    const name = quote(key),
      type = spec.replace("?", "");
    const optional =
      nullable.has(k + "." + key) ||
      (spec.endsWith("?") && (type.startsWith("@") || type === "axis"));
    let def = ["qty", "int", "$", "positive", "axis", "bool"].includes(type)
      ? "INTEGER"
      : ["decimal", "percent"].includes(type)
        ? "REAL"
        : "TEXT";
    if (!optional) def += " NOT NULL";
    if (type.startsWith("@") || type === "account") {
      def +=
        " REFERENCES " +
        (type === "account"
          ? 'chart("Código")'
          : quote(type.slice(1)) + "(id)");
      indexes.push(
        "CREATE INDEX " +
          quote(k + "_" + key) +
          " ON " +
          quote(k) +
          "(" +
          name +
          ")",
      );
    }
    if (type === "positive" || spec === "qty") def += " CHECK(" + name + ">0)";
    if (type === "$" || (type === "qty" && spec !== "qty"))
      def += " CHECK(" + name + ">=0)";
    if (type === "axis" || type === "percent" || type === "bool")
      def +=
        " CHECK(" +
        name +
        " BETWEEN 0 AND " +
        { axis: 180, percent: 100, bool: 1 }[type] +
        ")";
    if (type === "date")
      def +=
        " CHECK(" +
        name +
        "='' OR (" +
        name +
        " IS date(" +
        name +
        ") AND length(" +
        name +
        ")=10))";
    cols.push(name + " " + def);
  }
  if (unique[k]) cols.push("UNIQUE(" + unique[k].map(quote).join(",") + ")");
  if (checks[k]) cols.push("CHECK(" + checks[k] + ")");
  if (k === "prod")
    cols.splice(1, 0, "ubicada INTEGER NOT NULL CHECK(ubicada IN (0,1))");
  sqlParts.push(
    "CREATE TABLE " + quote(k) + " (\n  " + cols.join(",\n  ") + "\n) STRICT",
    ...indexes,
  );
  if (f.Fecha)
    sqlParts.push("CREATE INDEX " + k + "_fecha ON " + quote(k) + "(Fecha)");
}
for (const k of ["sale", "quote"]) {
  sqlParts.push(
    "CREATE TABLE " +
      k +
      "_lineas (cabecera TEXT NOT NULL REFERENCES " +
      k +
      "(id), linea INTEGER NOT NULL, product TEXT NOT NULL REFERENCES prod(id), q INTEGER NOT NULL CHECK(q>0), Nombre TEXT NOT NULL, Precio INTEGER NOT NULL CHECK(Precio>0), Costo INTEGER NOT NULL CHECK(Costo>=0), PRIMARY KEY(cabecera,linea)) STRICT",
    "CREATE INDEX " + k + "_producto ON " + k + "_lineas(product)",
  );
}
sqlParts.push(
  "CREATE UNIQUE INDEX turno_abierto ON cash(Estado) WHERE Estado='Abierto'",
  "CREATE TABLE existencias (producto TEXT NOT NULL REFERENCES prod(id), almacen TEXT NOT NULL REFERENCES warehouse(id), cantidad INTEGER NOT NULL CHECK(cantidad>=0), PRIMARY KEY(producto,almacen)) STRICT",
  "CREATE INDEX almacen_stock ON existencias(almacen)",
  "CREATE TABLE depreciaciones (activo TEXT NOT NULL REFERENCES asset(id), periodo TEXT NOT NULL, importe INTEGER NOT NULL CHECK(importe>0), PRIMARY KEY(activo,periodo)) STRICT",
  "PRAGMA user_version=2",
);
export const schema = sqlParts.join(";\n") + ";\n";
