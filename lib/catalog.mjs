import {allRoles, roleActions} from "./roles-f401.mjs";
export const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Lima" }).format(
    new Date(),
  );
export const money = (n) =>
  "S/ " +
  (Number(n || 0) / 100).toLocaleString("es-PE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
export const methods = ["Efectivo", "Yape", "Plin", "Tarjeta", "Transferencia"];
export const areas = [
  "Inicio",
  "Atención óptica",
  "Ventas",
  "Inventario",
  "Compras",
  "Finanzas",
  "Contabilidad",
  "Tributación",
  "Personal",
  "Reportes",
  "Administración",
];
export const stages = [
  "Confirmada",
  "En laboratorio",
  "En montaje",
  "Control de calidad",
  "Lista",
  "Entregada",
];
export const accounts = {
  101: "Caja",
  104: "Bancos",
  105: "Billeteras",
  121: "Clientes",
  168: "Tarjetas",
  201: "Mercadería",
  331: "Equipos",
  391: "Depreciación acumulada",
  401: "IGV",
  421: "Proveedores",
  461: "Reembolsos pendientes",
  501: "Capital",
  591: "Acumulados",
  631: "Servicios y gastos",
  681: "Depreciación",
  691: "Costo de ventas",
  701: "Ventas",
};
export const payments = Object.fromEntries(methods.map((m) => [m, "$?"]));
const opt = "text?",
  link = "@pac",
  total = "positive",
  name = "text",
  date = "date";
const base = { Paciente: link, Fecha: date },
  person = {
    Nombre: name,
    Documento: opt,
    Teléfono: opt,
    Correo: opt,
    Dirección: opt,
  };
const rx = {};
for (const side of ["OD", "OI"])
  for (const key of [
    "Esfera",
    "Cilindro",
    "Eje",
    "Adición",
    "Prisma",
    "Base",
    "DNP",
    "Altura",
    "Agudeza",
  ])
    rx[side + " " + key] =
      key === "Esfera" ? "decimal" : key === "Eje" ? "axis?" : opt;
const trade = {
  Paciente: link,
  Responsable: "@pac?",
  Fecha: date,
  Detalle: "items",
  Descuento: "$?",
  Vendedor: "@staff?",
  Observaciones: opt,
};
export const modules = {};
function add(k, g, t, cols, fields, states = [], editable = true) {
  modules[k] = { g, t, cols: cols.split("|"), fields, states, editable };
}
add("home", 0, "Resumen del día", "");
add(
  "agenda",
  1,
  "Agenda",
  "Fecha|Hora|Duración|Paciente|Servicio|Profesional|Estado",
  { ...base, Hora: "time", Servicio: name, Profesional: name, Notas: opt },
  ["Programada", "Confirmada", "En sala", "Atendida", "Cancelada"],
);
add(
  "pac",
  1,
  "Pacientes y clientes",
  "Nombre|Identificación|Documento|Teléfono|Tipo|Estado",
  {
    ...person,
    Tipo: "Paciente/Cliente/Empresa/Apoderado",
    Nacimiento: "date?",
    Responsable: opt,
    Consentimiento: "Pendiente/Registrado",
    Notas: opt,
  },
);
export const kin = [
  "Madre",
  "Padre",
  "Apoderado",
  "Hijo/a",
  "Hermano/a",
  "Cónyuge",
  "Abuelo/a",
  "Tutor/a",
  "Empresa",
  "Otro",
];
add(
  "family",
  1,
  "Vínculos familiares",
  "Paciente|Contacto|Vínculo|Pagador|Estado",
);
add(
  "rx",
  1,
  "Historia visual y recetas",
  "Paciente|Fecha|OD Esfera|OI Esfera|Profesional",
  {
    ...base,
    Profesional: name,
    Procedencia: "Interna/Externa",
    Uso: "Lejos/Cerca/Intermedio/Progresivo",
    ...rx,
    DP: opt,
    Control: "date?",
    Observaciones: opt,
  },
  [],
  false,
);
add("clinical", 1, "Atenciones clínicas", "Fecha|Paciente|Profesional|Motivo|Control", { ...base, Profesional: name, Cita: "@agenda?", Receta: "@rx?", Motivo: name, Antecedentes: opt, Hallazgos: name, Evaluación: opt, Plan: name, Control: "date?" }, [], false);
add("delivery", 1, "Entregas", "Paciente|Entrega|Total|Saldo|Estado");
add(
  "order",
  1,
  "Órdenes de trabajo",
  "Paciente|Entrega|Total|Saldo|Estado",
  {
    Venta: "@sale",
    Receta: "@rx?",
    Entrega: date,
    Laboratorio: opt,
    Responsable: opt,
    Notas: opt,
  },
  stages,
);
add(
  "lab",
  1,
  "Laboratorios",
  "Orden|Laboratorio|Fecha|Costo|Estado",
  {
    Orden: "@order",
    Laboratorio: name,
    Fecha: date,
    Costo: total,
    Tratamiento: name,
    Notas: opt,
  },
  ["Enviado", "En fabricación", "Observado", "Recibido"],
);
add(
  "warranty",
  1,
  "Garantías y reparaciones",
  "Paciente|Fecha|Motivo|Estado",
  {
    ...base,
    Venta: "@sale?",
    Motivo: name,
    Responsable: name,
    Costo: "$?",
    Cobertura: opt,
    Solución: opt,
  },
  ["Recibida", "En revisión", "Reproceso", "Resuelta"],
);
add("pos", 2, "Punto de venta", "", {
  ...trade,
  Receta: "@rx?",
  Entrega: "date?",
  Documento: "Boleta/Factura/Ticket",
  ...payments,
});
add(
  "quote",
  2,
  "Cotizaciones",
  "Paciente|Fecha|Vigencia|Total|Situación",
  { ...trade, Vigencia: date },
  ["Vigente", "Rechazada"],
  false,
);
add(
  "sale",
  2,
  "Ventas y devoluciones",
  "Paciente|Responsable|Fecha|Moneda|Total|TotalVigente|Cobrado|Saldo|Vence|Vencido|Cobranza|Estado",
);
add(
  "prod",
  3,
  "Productos y servicios",
  "Nombre|SKU|Categoría|Precio|Disponible",
  {
    Nombre: name,
    SKU: name,
    Categoría: "Montura/Lunas/Contacto/Sol/Accesorio/Servicio",
    Marca: opt,
    Modelo: opt,
    Color: opt,
    Material: opt,
    Medidas: opt,
    Tratamiento: opt,
    Lote: opt,
    Vencimiento: "date?",
    Precio: total,
    Costo: "$?",
    Stock: "qty?",
    Mínimo: "qty?",
    Imagen: "Sin foto/1/2/3/4/5/6",
    Código: opt,
    Notas: opt,
  },
);
add("stock", 3, "Existencias", "Nombre|Stock|Reserva|Disponible|DisponibleTotal|Máximo|PromedioUnidades|SalidasNetas|Rotación|DíasInventario|Valor");
add(
  "reserve",
  3,
  "Reservas",
  "Paciente|Producto|Almacén|Cantidad|Vence|Estado|Vigencia",
  {
    Paciente: link,
    Producto: "@prod",
    Cantidad: "qty",
    Vence: date,
    Notas: opt,
  },
  [],
  false,
);
add("warehouse", 3, "Almacenes", "Nombre|Dirección|Unidades|Reservadas|Disponibles|ValorActual", {
  Nombre: name,
  Dirección: opt,
});
add(
  "transfer",
  3,
  "Transferencias",
  "Fecha|Producto|Origen|Destino|Cantidad",
  {
    Fecha: date,
    Producto: "@prod",
    Origen: "@warehouse",
    Destino: "@warehouse",
    Cantidad: "qty",
  },
  [],
  false,
);
add("move", 3, "Kardex", "Fecha|Producto|Almacén|Concepto|Cambio|SaldoLocal|CostoLocal|ValorLocal|Stock|Valor");
add(
  "adjust",
  3,
  "Ajustes de inventario",
  "Fecha|Producto|Tipo|Cantidad|Motivo",
  {
    Fecha: date,
    Producto: "@prod",
    Tipo: "Entrada/Salida",
    Cantidad: "qty",
    Motivo: name,
  },
  [],
  false,
);
add("vendor", 4, "Proveedores", "Nombre|Documento|Teléfono|Correo|Compras|Saldo", person);
add(
  "purchase",
  4,
  "Compras",
  "Proveedor|Factura|Fecha|Almacén|Moneda|Total|Saldo|Vencimiento|Estado",
  {
    Proveedor: "@vendor",
    Fecha: date,
    Factura: name,
    Producto: "@prod",
    Cantidad: "qty",
    Total: total,
    Vence: date,
    ...payments,
  },
  [],
  false,
);
add(
  "cash",
  5,
  "Turnos de caja",
  "Fecha|Responsable|Fondo|Esperado|Conteo|Diferencia|Estado",
  { Fecha: date, Responsable: name, Fondo: "$?" },
  [],
  false,
);
add("pay", 5, "Cobros y pagos", "Fecha|Referencia|Medio|Importe|Estado");
add(
  "bank",
  5,
  "Conciliación bancaria",
  "Fecha|Referencia|Medio|Importe|Estado",
);
add("treasury", 5, "Saldos de tesorería", "Cuenta|Concepto|Saldo|PendienteConciliar|Conciliado");
add("due", 5, "Cuentas por cobrar y pagar", "Contacto|Tipo|Fecha|Total|Saldo");
add(
  "expense",
  5,
  "Gastos",
  "Concepto|Fecha|Categoría|Importe|Medio",
  {
    Concepto: name,
    Fecha: date,
    Categoría: name,
    Importe: total,
    Medio: methods.join("/"),
  },
  [],
  false,
);
add(
  "fund",
  5,
  "Transferencias de dinero",
  "Fecha|Concepto|Origen|Destino|Importe",
  {
    Fecha: date,
    Concepto: name,
    Origen: methods.join("/"),
    Destino: methods.join("/"),
    Importe: total,
  },
  [],
  false,
);
add(
  "budget",
  5,
  "Presupuestos",
  "Categoría|Periodo|Presupuesto|Gastado|Disponible",
  { Categoría: name, Periodo: "month", Presupuesto: total },
);
add(
  "chart",
  6,
  "Plan contable",
  "Código|Nombre|Debe|Haber|Saldo",
  { Código: name, Nombre: name },
  [],
  false,
);
add(
  "journal",
  6,
  "Libro diario",
  "Fecha|Comprobante|Concepto|Debe|Haber|Total",
  {
    Fecha: date,
    Concepto: name,
    Debe: "account",
    Haber: "account",
    Total: total,
  },
  [],
  false,
);
add(
  "books",
  6,
  "Asientos agrupados",
  "Fecha|Comprobante|Origen|Tipo|Moneda|Total",
);
add(
  "trial",
  6,
  "Balance de comprobación",
  "Código|Nombre|Apertura|Debe|Haber|Deudor|Acreedor",
);
add("rates", 6, "Tipos de cambio", "Fecha|Cambio|Tipo|Fuente|Usuario");
add("rules", 6, "Reglas contables", "Regla|Cuenta|Usuario|Vigencia");
add(
  "review",
  6,
  "Control de saldos",
  "Concepto|Auxiliar|Contable|Diferencia|Estado",
);
add("ledger", 6, "Libro mayor", "Cuenta|Fecha|Concepto|Debe|Haber|Saldo");
add(
  "period",
  6,
  "Cierres mensuales",
  "Periodo|Responsable|Estado",
  { Periodo: "month", Responsable: name },
  [],
  false,
);
add(
  "asset",
  6,
  "Activos fijos",
  "Nombre|Fecha|Costo|Depreciación|Valor",
  {
    Nombre: name,
    Fecha: date,
    Costo: total,
    Meses: "qty",
    Ubicación: name,
    Serie: opt,
  },
  [],
  false,
);
add("doc", 7, "Comprobantes simulados", "Serie|Fecha|Documento|Base|IGV|Total|Estado|EstadoFiscal|SeriePrueba|Referencia|Validez");
add("sire", 7, "Registros y SIRE", "Tipo|Fecha|Base|IGV|Total|Validez");
add("staff", 8, "Equipo y comisiones", "Nombre|Cargo|Ventas|Comisión", {
  ...person,
  Cargo: name,
  Tasa: "percent",
  Meta: "$?",
});
add("attendance", 8, "Asistencia", "Empleado|Fecha|Entrada|Salida|Duración|Situación", {
  Empleado: "@staff",
  Fecha: date,
  Entrada: "time",
  Salida: "time?",
});
add("report", 9, "Resultados", "Concepto|Importe");
add("flow", 9, "Flujo de caja", "Medio|Ingresos|Egresos|Neto");
add("analysis", 9, "Ventas por vendedor", "Nombre|Operaciones|Ventas|Promedio");
add(
  "alerts",
  9,
  "Reposición y vencimientos",
  "Nombre|Disponible|Mínimo|Vencimiento|Estado",
);
add(
  "margin",
  9,
  "Rentabilidad por producto",
  "Producto|Unidades|Base|Costo|Margen",
);
add(
  "branch",
  10,
  "Empresa y sucursales",
  "Nombre|Documento|Dirección|Teléfono",
  { ...person, Sede: name },
);
add(
  "user",
  10,
  "Usuarios y roles",
  "Nombre|Usuario|Rol|Estado",
  {
    Nombre: name,
    Usuario: name,
    Rol: allRoles.join("/"),
    Clave: "password",
  },
  [],
  false,
);
add("audit", 10, "Auditoría", "Fecha|Hora|Usuario|Acción|Referencia");
add(
  "commission",
  8,
  "Liquidar comisiones",
  "Empleado|Periodo|Base|Comisión|Estado",
  { Empleado: "@staff", Periodo: "month", Medio: methods.join("/") },
  [],
  false,
);
add("config", 10, "Configuración", "Empresa|Sede|Moneda|Entorno");
export const computed = [
  "home",
  "stock",
  "bank",
  "treasury",
  "due",
  "ledger",
  "sire",
  "report",
  "margin",
  "config",
  "pos",
];
export function allowed(role, k) {
  const actions=roleActions(role,k);
  if(actions!==null)return actions.includes("read");
  if(k==="home"&&allRoles.includes(role)&&role!=="Contador físico")return true;
  return (
    role === "Administrador" ||
    (
      {
        Ventas:
          "agenda pac family order delivery lab warranty pos quote sale prod stock reserve cash pay due staff doc",
        Optometría: "agenda pac family rx clinical order lab warranty",
        "Contador físico":"stock",
        Contabilidad:
          "sale prod stock move vendor purchase fund cash pay bank treasury due expense budget chart journal ledger books trial rates rules review period asset doc sire report flow analysis alerts margin staff attendance commission",
      }[role] || ""
    )
      .split(" ")
      .includes(k)
  );
}
export function value(row) {
  return row.Nombre || row.Concepto || row.Serie || row.id;
}
export const cents = (x) => Math.round(Number(x) * 100);
