// Selección operativa PCGE y analíticas internas. No redefine cuentas heredadas.
export const catalog = {
  102: "Fondos fijos",
  103: "Efectivo en tránsito",
  106: "Depósitos en instituciones financieras",
  107: "Fondos sujetos a restricción",
  1041: "Cuentas corrientes operativas",
  10411: "Cuenta corriente en soles",
  10412: "Cuenta corriente en dólares",
  1212: "Comprobantes emitidos en cartera",
  122: "Anticipos de clientes",
  123: "Letras por cobrar",
  141: "Personal",
  142: "Accionistas o socios",
  161: "Préstamos",
  162: "Reclamaciones a terceros",
  167: "Tributos por acreditar",
  181: "Costos financieros",
  182: "Seguros",
  183: "Alquileres",
  2011: "Mercaderías · costo",
  20111: "Monturas",
  20112: "Lunas",
  20113: "Accesorios",
  251: "Materiales auxiliares",
  252: "Suministros",
  253: "Repuestos",
  281: "Mercaderías por recibir",
  291: "Desvalorización de mercaderías",
  332: "Edificaciones",
  333: "Maquinaria y equipo de explotación",
  334: "Unidades de transporte",
  335: "Muebles y enseres",
  336: "Equipos diversos",
  3361: "Equipo de procesamiento de información",
  343: "Programas de computadora",
  395: "Depreciación acumulada de propiedad, planta y equipo al costo",
  396: "Amortización acumulada",
  4011: "Impuesto general a las ventas",
  40111: "IGV · cuenta propia",
  4017: "Impuesto a la renta",
  403: "Instituciones públicas",
  411: "Remuneraciones por pagar",
  415: "Beneficios sociales de los trabajadores por pagar",
  4212: "Comprobantes por pagar emitidos",
  422: "Anticipos a proveedores",
  423: "Letras por pagar",
  424: "Honorarios por pagar",
  451: "Préstamos de instituciones financieras",
  465: "Pasivos por compra de activo inmovilizado",
  469: "Otras cuentas por pagar diversas",
  522: "Capitalizaciones en trámite",
  582: "Reserva legal",
  592: "Pérdidas acumuladas",
  601: "Compras de mercaderías",
  609: "Costos vinculados con las compras",
  611: "Variación de mercaderías",
  621: "Remuneraciones",
  627: "Seguridad y previsión social",
  632: "Asesoría y consultoría",
  633: "Producción encargada a terceros",
  634: "Mantenimiento y reparaciones",
  635: "Alquileres",
  636: "Servicios básicos",
  637: "Publicidad y relaciones públicas",
  639: "Otros servicios prestados por terceros",
  641: "Tributos del gobierno nacional",
  651: "Seguros",
  656: "Suministros",
  659: "Otros gastos de gestión",
  673: "Intereses por préstamos y otras obligaciones",
  676: "Diferencia de cambio · pérdida",
  684: "Depreciación de propiedad, planta y equipo",
  692: "Costo de productos terminados",
  7011: "Venta de mercaderías",
  70111: "Venta de monturas y lentes",
  704: "Prestación de servicios",
  709: "Devoluciones sobre ventas",
  751: "Servicios en beneficio del personal",
  759: "Otros ingresos de gestión",
  772: "Rendimientos ganados",
  776: "Diferencia de cambio · ganancia",
  791: "Cargas imputables a cuentas de costos y gastos",
  891: "Utilidad",
  892: "Pérdida",
};
export const defaults = {
  goods: ["Venta de productos", "701", "701"],
  service: ["Servicios ópticos", "704", "704"],
  tax: ["IGV de ventas y compras", "401", "401"],
  cost: ["Costo de mercadería", "691", "691"],
  expense: ["Gasto general", "639", "63"],
  commission: ["Comisiones del personal", "621", "62"],
  loss: ["Pérdida cambiaria", "676", "676"],
  gain: ["Ganancia cambiaria", "776", "776"],
  depreciation: ["Gasto de depreciación", "684", "68"],
  equipment: ["Equipo adquirido", "336", "33"],
};
export const ddl = [
  "CREATE TABLE rates4(id INTEGER PRIMARY KEY,day TEXT NOT NULL,rate INTEGER NOT NULL CHECK(rate BETWEEN 10000 AND 999999),source TEXT NOT NULL,actor TEXT NOT NULL, UNIQUE(day,rate,source)) STRICT",
  'CREATE TABLE rules4(id INTEGER PRIMARY KEY,rule TEXT NOT NULL,code TEXT NOT NULL REFERENCES chart("Código"),actor TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT',
  "CREATE TABLE books4(id TEXT PRIMARY KEY,source TEXT NOT NULL,kind TEXT NOT NULL,actor TEXT NOT NULL,rate INTEGER REFERENCES rates4(id),original INTEGER,reverse_of TEXT UNIQUE REFERENCES books4(id)) STRICT",
  "CREATE TABLE parts4(jid TEXT PRIMARY KEY REFERENCES journal(id),book TEXT NOT NULL REFERENCES books4(id),foreign_amount INTEGER) STRICT",
  "CREATE TABLE foreign4(operation TEXT PRIMARY KEY REFERENCES operaciones(id),rate INTEGER NOT NULL REFERENCES rates4(id),amount INTEGER NOT NULL CHECK(amount>0),pending INTEGER NOT NULL CHECK(pending BETWEEN 0 AND amount)) STRICT",
  "CREATE TABLE settlements4(payment TEXT PRIMARY KEY REFERENCES pay(id),rate INTEGER NOT NULL REFERENCES rates4(id),amount INTEGER NOT NULL CHECK(amount>0),book_value INTEGER NOT NULL CHECK(book_value>0),gain INTEGER NOT NULL) STRICT",
  "CREATE INDEX parts_by_book ON parts4(book)",
  "CREATE INDEX book_source ON books4(source)",
  "CREATE INDEX rate_day ON rates4(day)",
];
export function installFinance(sql, qualify) {
  for (const statement of ddl) sql.exec(qualify(statement));
  const prepare = (q) => sql.prepare(qualify(q));
  const add = prepare(
    'INSERT INTO chart(id,posicion,"Código",Nombre) VALUES(?,?,?,?)',
  );
  let position = 0;
  for (const [code, name] of Object.entries(catalog)) {
    if (!prepare('SELECT 1 FROM chart WHERE "Código"=?').get(code))
      add.run("PCGE-" + code, --position, code, name);
  }
  for (const [key, [, code]] of Object.entries(defaults))
    prepare("INSERT INTO rules4(rule,code,actor) VALUES(?,?,'Sistema')").run(
      key,
      code,
    );
  for (const { id, Concepto } of prepare(
    "SELECT id,Concepto FROM journal",
  ).all()) {
    const src = Concepto.match(/\b[A-Z]+-\d{4,}\b/)?.[0] || id;
    prepare(
      "INSERT INTO books4(id,source,kind,actor) VALUES(?,?,'Histórico','Migración')",
    ).run(id, src);
    prepare("INSERT INTO parts4(jid,book) VALUES(?,?)").run(id, id);
  }
}
