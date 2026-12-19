import { run, initial } from "./core.mjs";
import { today } from "./catalog.mjs";
export function seed() {
  const db = initial(),
    create = (k, data) => run(db, { k, data }),
    Fecha = today();
  create("user", {
    Nombre: "Andrea Vega",
    Usuario: "admin",
    Rol: "Administrador",
    Clave: "Mena2026!",
  });
  create("branch", {
    Nombre: "Óptica Mena",
    Sede: "Trujillo Centro",
    Dirección: "Trujillo, La Libertad",
  });
  create("warehouse", { Nombre: "Principal", Dirección: "Trujillo Centro" });
  create("warehouse", { Nombre: "Depósito", Dirección: "Trujillo" });
  create("cash", { Fecha, Responsable: "Andrea Vega", Fondo: 200 });
  const Vendedor = create("staff", {
    Nombre: "Lucía Díaz",
    Cargo: "Ventas",
    Tasa: 2,
    Meta: 15000,
  }).id;
  const Proveedor = create("vendor", { Nombre: "Prisma Lab" }).id;
  const patients = [
    "Ana Ríos",
    "Luis Vera",
    "Eva Paz",
    "José León",
    "Elena Rey",
    "Sara Luna",
    "Julia Mora",
    "Juan Cano",
  ].map((Nombre, i) => {
    const Paciente = create("pac", {
      Nombre,
      Documento: "DEMO-00" + i,
      Tipo: "Paciente",
      Consentimiento: "Registrado",
    }).id;
    create("agenda", {
      Paciente,
      Fecha,
      Hora: 10 + i + ":30",
      Profesional: "Clara Vega",
      Servicio: i % 2 ? "Control" : "Evaluación",
    });
    return Paciente;
  });
  const Receta = create("rx", {
    Paciente: patients[0],
    Fecha,
    Profesional: "Clara Vega",
    Procedencia: "Interna",
    Uso: "Lejos",
    "OD Esfera": -2,
    "OI Esfera": -1.75,
    "OD Cilindro": "-0.50",
    "OI Cilindro": "-0.75",
    "OD Eje": 90,
    "OI Eje": 85,
    DP: "63 mm",
  }).id;
  const items = [
    "Nilo negro",
    "Duna miel",
    "Alba oro",
    "Rosa cristal",
    "Sol humo",
    "Mar azul",
    "Lunas 1.56",
    "Antirreflejo",
  ].map((Nombre, i) => ({
    product: create("prod", {
      Nombre,
      SKU: "OP-00" + (i + 1),
      Categoría:
        i === 7 ? "Servicio" : i === 6 ? "Lunas" : i === 4 ? "Sol" : "Montura",
      Precio: [180, 220, 180, 165, 350, 205, 250, 70][i],
      Costo: [65, 80, 62, 75, 140, 95, 90, 0][i],
      Stock: i === 7 ? 0 : i === 2 ? 3 : 24,
      Mínimo: 3,
      Imagen: i < 6 ? String(i + 1) : "Sin foto",
    }).id,
    q: 1,
  }));
  for (let i = 7; i >= 0; i--) {
    const day = new Date(Fecha + "T12:00Z");
    day.setUTCDate(day.getUTCDate() - Math.max(0, i - 1));
    create("pos", {
      Paciente: patients[i],
      Vendedor,
      Fecha: day.toISOString().slice(0, 10),
      Documento: "Boleta",
      Detalle: i ? [items[i % 6]] : [items[0], items[6], items[7]],
      Yape: i ? 100 : 200,
      Entrega: i < 5 ? Fecha : "",
      Receta: i ? "" : Receta,
    });
  }
  db.order.forEach((o, i) => {
    for (let j = 1; j <= 4 - i; j++)
      run(db, {
        k: "order",
        op: "state",
        id: o.id,
        data: {
          Estado: [
            "",
            "En laboratorio",
            "En montaje",
            "Control de calidad",
            "Lista",
          ][j],
        },
      });
  });
  create("lab", {
    Orden: db.order[3].id,
    Laboratorio: "Prisma Lab",
    Fecha,
    Costo: 90,
    Tratamiento: "Antirreflejo",
  });
  create("purchase", {
    Proveedor,
    Factura: "F002-184",
    Producto: items[0].product,
    Cantidad: 10,
    Total: 767,
    Fecha,
    Vence: Fecha,
  });
  create("transfer", {
    Fecha,
    Origen: db.warehouse[1].id,
    Destino: db.warehouse[0].id,
    Producto: items[1].product,
    Cantidad: 4,
  });
  create("reserve", {
    Paciente: patients[2],
    Producto: items[0].product,
    Cantidad: 1,
    Vence: Fecha,
  });
  create("budget", {
    Periodo: Fecha.slice(0, 7),
    Categoría: "Movilidad",
    Presupuesto: 400,
  });
  create("expense", {
    Fecha,
    Concepto: "Traslado al laboratorio",
    Categoría: "Movilidad",
    Importe: 30,
    Medio: "Efectivo",
  });
  create("quote", {
    Paciente: patients[3],
    Fecha,
    Vigencia: Fecha,
    Detalle: [items[4]],
  });
  return db;
}
