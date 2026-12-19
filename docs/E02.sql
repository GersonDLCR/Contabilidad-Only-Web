CREATE TABLE control (id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL CHECK(version>=0), n INTEGER NOT NULL CHECK(n>=0), origen TEXT NOT NULL, creado TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT;
CREATE TABLE operaciones (id TEXT PRIMARY KEY, tipo TEXT NOT NULL CHECK(tipo IN ('sale','purchase','expense','commission'))) STRICT;
CREATE TABLE sessions(token TEXT PRIMARY KEY,uid TEXT NOT NULL REFERENCES user(id),expiry INTEGER NOT NULL) STRICT;
CREATE INDEX sesiones_usuario ON sessions(uid);
CREATE TABLE "agenda" (
  id TEXT PRIMARY KEY,
  posicion INTEGER UNIQUE NOT NULL,
  "Paciente" TEXT NOT NULL REFERENCES "pac"(id),
  "Fecha" TEXT NOT NULL CHECK("Fecha"='' OR ("Fecha" IS date("Fecha") AND length("Fecha")=10)),
  "Hora" TEXT NOT NULL,
  "Servicio" TEXT NOT NULL,
  "Profesional" TEXT NOT NULL,
  "Notas" TEXT NOT NULL,
  "Estado" TEXT NOT NULL
) STRICT;
CREATE INDEX "agenda_Paciente" ON "agenda"("Paciente");
CREATE INDEX agenda_fecha ON "agenda"(Fecha);
CREATE TABLE "pac" (
  id TEXT PRIMARY KEY,
  posicion INTEGER UNIQUE NOT NULL,
  "Nombre" TEXT NOT NULL,
  "Documento" TEXT NOT NULL,
  "Teléfono" TEXT NOT NULL,
  "Correo" TEXT NOT NULL,
  "Dirección" TEXT NOT NULL,
  "Tipo" TEXT NOT NULL,
  "Nacimiento" TEXT NOT NULL CHECK("Nacimiento"='' OR ("Nacimiento" IS date("Nacimiento") AND length("Nacimiento")=10)),
  "Responsable" TEXT NOT NULL,
  "Consentimiento" TEXT NOT NULL,
  "Notas" TEXT NOT NULL
) STRICT;
CREATE TABLE "rx" (
  id TEXT PRIMARY KEY,
  posicion INTEGER UNIQUE NOT NULL,
  "Paciente" TEXT NOT NULL REFERENCES "pac"(id),
  "Fecha" TEXT NOT NULL CHECK("Fecha"='' OR ("Fecha" IS date("Fecha") AND length("Fecha")=10)),
  "Profesional" TEXT NOT NULL,
  "Procedencia" TEXT NOT NULL,
  "Uso" TEXT NOT NULL,
  "OD Esfera" REAL NOT NULL,
  "OD Cilindro" TEXT NOT NULL,
  "OD Eje" INTEGER CHECK("OD Eje" BETWEEN 0 AND 180),
  "OD Adición" TEXT NOT NULL,
  "OD Prisma" TEXT NOT NULL,
  "OD Base" TEXT NOT NULL,
  "OD DNP" TEXT NOT NULL,
  "OD Altura" TEXT NOT NULL,
  "OD Agudeza" TEXT NOT NULL,
  "OI Esfera" REAL NOT NULL,
  "OI Cilindro" TEXT NOT NULL,
  "OI Eje" INTEGER CHECK("OI Eje" BETWEEN 0 AND 180),
  "OI Adición" TEXT NOT NULL,
  "OI Prisma" TEXT NOT NULL,
  "OI Base" TEXT NOT NULL,
  "OI DNP" TEXT NOT NULL,
  "OI Altura" TEXT NOT NULL,
  "OI Agudeza" TEXT NOT NULL,
  "DP" TEXT NOT NULL,
  "Control" TEXT NOT NULL CHECK("Control"='' OR ("Control" IS date("Control") AND length("Control")=10)),
  "Observaciones" TEXT NOT NULL
) STRICT;
CREATE INDEX "rx_Paciente" ON "rx"("Paciente");
CREATE INDEX rx_fecha ON "rx"(Fecha);
CREATE TABLE "order" (
  id TEXT PRIMARY KEY,
  posicion INTEGER UNIQUE NOT NULL,
  "Venta" TEXT NOT NULL REFERENCES "sale"(id),
  "Receta" TEXT REFERENCES "rx"(id),
  "Entrega" TEXT NOT NULL CHECK("Entrega"='' OR ("Entrega" IS date("Entrega") AND length("Entrega")=10)),
  "Laboratorio" TEXT,
  "Responsable" TEXT,
  "Notas" TEXT,
  "Estado" TEXT NOT NULL,
  "Paciente" TEXT NOT NULL REFERENCES "pac"(id),
  UNIQUE("Venta")
) STRICT;
CREATE INDEX "order_Venta" ON "order"("Venta");
CREATE INDEX "order_Receta" ON "order"("Receta");
CREATE INDEX "order_Paciente" ON "order"("Paciente");
CREATE TABLE "lab" (
  id TEXT PRIMARY KEY,
  posicion INTEGER UNIQUE NOT NULL,
  "Orden" TEXT NOT NULL REFERENCES "order"(id),
  "Laboratorio" TEXT NOT NULL,
  "Fecha" TEXT NOT NULL CHECK("Fecha"='' OR ("Fecha" IS date("Fecha") AND length("Fecha")=10)),
  "Costo" INTEGER NOT NULL CHECK("Costo">0),
  "Tratamiento" TEXT NOT NULL,
  "Notas" TEXT NOT NULL,
  "Estado" TEXT NOT NULL
) STRICT;
CREATE INDEX "lab_Orden" ON "lab"("Orden");
CREATE INDEX lab_fecha ON "lab"(Fecha);
CREATE TABLE "warranty" (
  id TEXT PRIMARY KEY,
  posicion INTEGER UNIQUE NOT NULL,
  "Paciente" TEXT NOT NULL REFERENCES "pac"(id),
  "Fecha" TEXT NOT NULL CHECK("Fecha"='' OR ("Fecha" IS date("Fecha") AND length("Fecha")=10)),
  "Venta" TEXT REFERENCES "sale"(id),
  "Motivo" TEXT NOT NULL,
  "Responsable" TEXT NOT NULL,
  "Costo" INTEGER NOT NULL CHECK("Costo">=0),
  "Cobertura" TEXT NOT NULL,
  "Solución" TEXT NOT NULL,
  "Estado" TEXT NOT NULL
) STRICT;
CREATE INDEX "warranty_Paciente" ON "warranty"("Paciente");
CREATE INDEX "warranty_Venta" ON "warranty"("Venta");
CREATE INDEX warranty_fecha ON "warranty"(Fecha);
CREATE TABLE "quote" (
  id TEXT PRIMARY KEY,
  posicion INTEGER UNIQUE NOT NULL,
  "Paciente" TEXT NOT NULL REFERENCES "pac"(id),
  "Responsable" TEXT REFERENCES "pac"(id),
  "Fecha" TEXT NOT NULL CHECK("Fecha"='' OR ("Fecha" IS date("Fecha") AND length("Fecha")=10)),
  "Descuento" INTEGER NOT NULL CHECK("Descuento">=0),
  "Vendedor" TEXT REFERENCES "staff"(id),
  "Observaciones" TEXT NOT NULL,
  "Vigencia" TEXT NOT NULL CHECK("Vigencia"='' OR ("Vigencia" IS date("Vigencia") AND length("Vigencia")=10)),
  "Estado" TEXT NOT NULL,
  "Total" INTEGER NOT NULL CHECK("Total">=0),
  "Costo" INTEGER NOT NULL CHECK("Costo">=0)
) STRICT;
CREATE INDEX "quote_Paciente" ON "quote"("Paciente");
CREATE INDEX "quote_Responsable" ON "quote"("Responsable");
CREATE INDEX "quote_Vendedor" ON "quote"("Vendedor");
CREATE INDEX quote_fecha ON "quote"(Fecha);
CREATE TABLE "sale" (
  id TEXT PRIMARY KEY REFERENCES operaciones(id),
  posicion INTEGER UNIQUE NOT NULL,
  "Paciente" TEXT NOT NULL REFERENCES "pac"(id),
  "Responsable" TEXT REFERENCES "pac"(id),
  "Fecha" TEXT NOT NULL CHECK("Fecha"='' OR ("Fecha" IS date("Fecha") AND length("Fecha")=10)),
  "Descuento" INTEGER NOT NULL CHECK("Descuento">=0),
  "Vendedor" TEXT REFERENCES "staff"(id),
  "Observaciones" TEXT NOT NULL,
  "Receta" TEXT REFERENCES "rx"(id),
  "Entrega" TEXT NOT NULL CHECK("Entrega"='' OR ("Entrega" IS date("Entrega") AND length("Entrega")=10)),
  "Documento" TEXT NOT NULL,
  "Efectivo" INTEGER NOT NULL CHECK("Efectivo">=0),
  "Yape" INTEGER NOT NULL CHECK("Yape">=0),
  "Plin" INTEGER NOT NULL CHECK("Plin">=0),
  "Tarjeta" INTEGER NOT NULL CHECK("Tarjeta">=0),
  "Transferencia" INTEGER NOT NULL CHECK("Transferencia">=0),
  "Total" INTEGER NOT NULL CHECK("Total">=0),
  "Costo" INTEGER NOT NULL CHECK("Costo">=0),
  "Saldo" INTEGER NOT NULL CHECK("Saldo">=0),
  "Estado" TEXT NOT NULL,
  "Reserva" TEXT REFERENCES "reserve"(id),
  CHECK(Saldo<=Total)
) STRICT;
CREATE INDEX "sale_Paciente" ON "sale"("Paciente");
CREATE INDEX "sale_Responsable" ON "sale"("Responsable");
CREATE INDEX "sale_Vendedor" ON "sale"("Vendedor");
CREATE INDEX "sale_Receta" ON "sale"("Receta");
CREATE INDEX "sale_Reserva" ON "sale"("Reserva");
CREATE INDEX sale_fecha ON "sale"(Fecha);
CREATE TABLE "prod" (
  id TEXT PRIMARY KEY,
  ubicada INTEGER NOT NULL CHECK(ubicada IN (0,1)),
  posicion INTEGER UNIQUE NOT NULL,
  "Nombre" TEXT NOT NULL,
  "SKU" TEXT NOT NULL,
  "Categoría" TEXT NOT NULL,
  "Marca" TEXT NOT NULL,
  "Modelo" TEXT NOT NULL,
  "Color" TEXT NOT NULL,
  "Material" TEXT NOT NULL,
  "Medidas" TEXT NOT NULL,
  "Tratamiento" TEXT NOT NULL,
  "Lote" TEXT NOT NULL,
  "Vencimiento" TEXT NOT NULL CHECK("Vencimiento"='' OR ("Vencimiento" IS date("Vencimiento") AND length("Vencimiento")=10)),
  "Precio" INTEGER NOT NULL CHECK("Precio">0),
  "Costo" INTEGER NOT NULL CHECK("Costo">=0),
  "Stock" INTEGER NOT NULL CHECK("Stock">=0),
  "Mínimo" INTEGER NOT NULL CHECK("Mínimo">=0),
  "Imagen" TEXT NOT NULL,
  "Código" TEXT NOT NULL,
  "Notas" TEXT NOT NULL,
  "Reserva" INTEGER NOT NULL CHECK("Reserva">=0),
  UNIQUE("SKU"),
  CHECK(Stock>=Reserva)
) STRICT;
CREATE TABLE "reserve" (
  id TEXT PRIMARY KEY,
  posicion INTEGER UNIQUE NOT NULL,
  "Paciente" TEXT NOT NULL REFERENCES "pac"(id),
  "Producto" TEXT NOT NULL REFERENCES "prod"(id),
  "Cantidad" INTEGER NOT NULL CHECK("Cantidad">0),
  "Vence" TEXT NOT NULL CHECK("Vence"='' OR ("Vence" IS date("Vence") AND length("Vence")=10)),
  "Notas" TEXT NOT NULL,
  "Estado" TEXT NOT NULL
) STRICT;
CREATE INDEX "reserve_Paciente" ON "reserve"("Paciente");
CREATE INDEX "reserve_Producto" ON "reserve"("Producto");
CREATE TABLE "warehouse" (
  id TEXT PRIMARY KEY,
  posicion INTEGER UNIQUE NOT NULL,
  "Nombre" TEXT NOT NULL,
  "Dirección" TEXT NOT NULL,
  UNIQUE("Nombre")
) STRICT;
CREATE TABLE "transfer" (
  id TEXT PRIMARY KEY,
  posicion INTEGER UNIQUE NOT NULL,
  "Fecha" TEXT NOT NULL CHECK("Fecha"='' OR ("Fecha" IS date("Fecha") AND length("Fecha")=10)),
  "Producto" TEXT NOT NULL REFERENCES "prod"(id),
  "Origen" TEXT NOT NULL REFERENCES "warehouse"(id),
  "Destino" TEXT NOT NULL REFERENCES "warehouse"(id),
  "Cantidad" INTEGER NOT NULL CHECK("Cantidad">0),
  CHECK(Origen<>Destino)
) STRICT;
CREATE INDEX "transfer_Producto" ON "transfer"("Producto");
CREATE INDEX "transfer_Origen" ON "transfer"("Origen");
CREATE INDEX "transfer_Destino" ON "transfer"("Destino");
CREATE INDEX transfer_fecha ON "transfer"(Fecha);
CREATE TABLE "move" (
  id TEXT PRIMARY KEY,
  posicion INTEGER UNIQUE NOT NULL,
  "Fecha" TEXT NOT NULL CHECK("Fecha"='' OR ("Fecha" IS date("Fecha") AND length("Fecha")=10)),
  "Almacén" TEXT NOT NULL REFERENCES "warehouse"(id),
  "Producto" TEXT NOT NULL REFERENCES "prod"(id),
  "Concepto" TEXT NOT NULL,
  "Cambio" INTEGER NOT NULL,
  "Stock" INTEGER NOT NULL CHECK("Stock">=0),
  "Valor" INTEGER NOT NULL CHECK("Valor">=0)
) STRICT;
CREATE INDEX "move_Almacén" ON "move"("Almacén");
CREATE INDEX "move_Producto" ON "move"("Producto");
CREATE INDEX move_fecha ON "move"(Fecha);
CREATE TABLE "adjust" (
  id TEXT PRIMARY KEY,
  posicion INTEGER UNIQUE NOT NULL,
  "Fecha" TEXT NOT NULL CHECK("Fecha"='' OR ("Fecha" IS date("Fecha") AND length("Fecha")=10)),
  "Producto" TEXT NOT NULL REFERENCES "prod"(id),
  "Tipo" TEXT NOT NULL,
  "Cantidad" INTEGER NOT NULL CHECK("Cantidad">0),
  "Motivo" TEXT NOT NULL
) STRICT;
CREATE INDEX "adjust_Producto" ON "adjust"("Producto");
CREATE INDEX adjust_fecha ON "adjust"(Fecha);
CREATE TABLE "vendor" (
  id TEXT PRIMARY KEY,
  posicion INTEGER UNIQUE NOT NULL,
  "Nombre" TEXT NOT NULL,
  "Documento" TEXT NOT NULL,
  "Teléfono" TEXT NOT NULL,
  "Correo" TEXT NOT NULL,
  "Dirección" TEXT NOT NULL
) STRICT;
CREATE TABLE "purchase" (
  id TEXT PRIMARY KEY REFERENCES operaciones(id),
  posicion INTEGER UNIQUE NOT NULL,
  "Proveedor" TEXT NOT NULL REFERENCES "vendor"(id),
  "Fecha" TEXT NOT NULL CHECK("Fecha"='' OR ("Fecha" IS date("Fecha") AND length("Fecha")=10)),
  "Factura" TEXT NOT NULL,
  "Producto" TEXT NOT NULL REFERENCES "prod"(id),
  "Cantidad" INTEGER NOT NULL CHECK("Cantidad">0),
  "Total" INTEGER NOT NULL CHECK("Total">0),
  "Vence" TEXT NOT NULL CHECK("Vence"='' OR ("Vence" IS date("Vence") AND length("Vence")=10)),
  "Efectivo" INTEGER NOT NULL CHECK("Efectivo">=0),
  "Yape" INTEGER NOT NULL CHECK("Yape">=0),
  "Plin" INTEGER NOT NULL CHECK("Plin">=0),
  "Tarjeta" INTEGER NOT NULL CHECK("Tarjeta">=0),
  "Transferencia" INTEGER NOT NULL CHECK("Transferencia">=0),
  "Saldo" INTEGER NOT NULL CHECK("Saldo">=0),
  "Estado" TEXT NOT NULL,
  UNIQUE("Proveedor","Factura"),
  CHECK(Saldo<=Total)
) STRICT;
CREATE INDEX "purchase_Proveedor" ON "purchase"("Proveedor");
CREATE INDEX "purchase_Producto" ON "purchase"("Producto");
CREATE INDEX purchase_fecha ON "purchase"(Fecha);
CREATE TABLE "cash" (
  id TEXT PRIMARY KEY,
  posicion INTEGER UNIQUE NOT NULL,
  "Fecha" TEXT NOT NULL CHECK("Fecha"='' OR ("Fecha" IS date("Fecha") AND length("Fecha")=10)),
  "Responsable" TEXT NOT NULL,
  "Fondo" INTEGER NOT NULL CHECK("Fondo">=0),
  "Estado" TEXT NOT NULL,
  "Esperado" INTEGER NOT NULL,
  "Conteo" INTEGER CHECK("Conteo">=0),
  "Diferencia" INTEGER
) STRICT;
CREATE INDEX cash_fecha ON "cash"(Fecha);
CREATE TABLE "pay" (
  id TEXT PRIMARY KEY,
  posicion INTEGER UNIQUE NOT NULL,
  "Fecha" TEXT NOT NULL CHECK("Fecha"='' OR ("Fecha" IS date("Fecha") AND length("Fecha")=10)),
  "Referencia" TEXT NOT NULL REFERENCES "operaciones"(id),
  "Medio" TEXT NOT NULL,
  "Importe" INTEGER NOT NULL,
  "Estado" TEXT NOT NULL,
  "Turno" TEXT REFERENCES "cash"(id),
  CHECK(Importe<>0)
) STRICT;
CREATE INDEX "pay_Referencia" ON "pay"("Referencia");
CREATE INDEX "pay_Turno" ON "pay"("Turno");
CREATE INDEX pay_fecha ON "pay"(Fecha);
CREATE TABLE "expense" (
  id TEXT PRIMARY KEY REFERENCES operaciones(id),
  posicion INTEGER UNIQUE NOT NULL,
  "Concepto" TEXT NOT NULL,
  "Fecha" TEXT NOT NULL CHECK("Fecha"='' OR ("Fecha" IS date("Fecha") AND length("Fecha")=10)),
  "Categoría" TEXT NOT NULL,
  "Importe" INTEGER NOT NULL CHECK("Importe">0),
  "Medio" TEXT NOT NULL,
  "Saldo" INTEGER NOT NULL CHECK("Saldo">=0),
  "Estado" TEXT NOT NULL
) STRICT;
CREATE INDEX expense_fecha ON "expense"(Fecha);
CREATE TABLE "fund" (
  id TEXT PRIMARY KEY,
  posicion INTEGER UNIQUE NOT NULL,
  "Fecha" TEXT NOT NULL CHECK("Fecha"='' OR ("Fecha" IS date("Fecha") AND length("Fecha")=10)),
  "Concepto" TEXT NOT NULL,
  "Origen" TEXT NOT NULL,
  "Destino" TEXT NOT NULL,
  "Importe" INTEGER NOT NULL CHECK("Importe">0)
) STRICT;
CREATE INDEX fund_fecha ON "fund"(Fecha);
CREATE TABLE "budget" (
  id TEXT PRIMARY KEY,
  posicion INTEGER UNIQUE NOT NULL,
  "Categoría" TEXT NOT NULL,
  "Periodo" TEXT NOT NULL,
  "Presupuesto" INTEGER NOT NULL CHECK("Presupuesto">0),
  UNIQUE("Categoría","Periodo")
) STRICT;
CREATE TABLE "chart" (
  id TEXT PRIMARY KEY,
  posicion INTEGER UNIQUE NOT NULL,
  "Código" TEXT NOT NULL,
  "Nombre" TEXT NOT NULL,
  UNIQUE("Código")
) STRICT;
CREATE TABLE "journal" (
  id TEXT PRIMARY KEY,
  posicion INTEGER UNIQUE NOT NULL,
  "Fecha" TEXT NOT NULL CHECK("Fecha"='' OR ("Fecha" IS date("Fecha") AND length("Fecha")=10)),
  "Concepto" TEXT NOT NULL,
  "Debe" TEXT NOT NULL REFERENCES chart("Código"),
  "Haber" TEXT NOT NULL REFERENCES chart("Código"),
  "Total" INTEGER NOT NULL CHECK("Total">0),
  "Manual" INTEGER CHECK("Manual" BETWEEN 0 AND 1),
  "Reversión" TEXT REFERENCES "journal"(id),
  CHECK(Debe<>Haber)
) STRICT;
CREATE INDEX "journal_Debe" ON "journal"("Debe");
CREATE INDEX "journal_Haber" ON "journal"("Haber");
CREATE INDEX "journal_Reversión" ON "journal"("Reversión");
CREATE INDEX journal_fecha ON "journal"(Fecha);
CREATE TABLE "period" (
  id TEXT PRIMARY KEY,
  posicion INTEGER UNIQUE NOT NULL,
  "Periodo" TEXT NOT NULL,
  "Responsable" TEXT NOT NULL,
  "Estado" TEXT NOT NULL,
  UNIQUE("Periodo")
) STRICT;
CREATE TABLE "asset" (
  id TEXT PRIMARY KEY,
  posicion INTEGER UNIQUE NOT NULL,
  "Nombre" TEXT NOT NULL,
  "Fecha" TEXT NOT NULL CHECK("Fecha"='' OR ("Fecha" IS date("Fecha") AND length("Fecha")=10)),
  "Costo" INTEGER NOT NULL CHECK("Costo">0),
  "Meses" INTEGER NOT NULL CHECK("Meses">0),
  "Ubicación" TEXT NOT NULL,
  "Serie" TEXT NOT NULL,
  "Depreciación" INTEGER NOT NULL CHECK("Depreciación">=0),
  CHECK(Depreciación<=Costo)
) STRICT;
CREATE INDEX asset_fecha ON "asset"(Fecha);
CREATE TABLE "doc" (
  id TEXT PRIMARY KEY,
  posicion INTEGER UNIQUE NOT NULL,
  "Fecha" TEXT NOT NULL CHECK("Fecha"='' OR ("Fecha" IS date("Fecha") AND length("Fecha")=10)),
  "Venta" TEXT NOT NULL REFERENCES "sale"(id),
  "Serie" TEXT NOT NULL,
  "Documento" TEXT NOT NULL,
  "Total" INTEGER NOT NULL,
  "Estado" TEXT NOT NULL,
  UNIQUE("Serie")
) STRICT;
CREATE INDEX "doc_Venta" ON "doc"("Venta");
CREATE INDEX doc_fecha ON "doc"(Fecha);
CREATE TABLE "staff" (
  id TEXT PRIMARY KEY,
  posicion INTEGER UNIQUE NOT NULL,
  "Nombre" TEXT NOT NULL,
  "Documento" TEXT NOT NULL,
  "Teléfono" TEXT NOT NULL,
  "Correo" TEXT NOT NULL,
  "Dirección" TEXT NOT NULL,
  "Cargo" TEXT NOT NULL,
  "Tasa" REAL NOT NULL CHECK("Tasa" BETWEEN 0 AND 100),
  "Meta" INTEGER NOT NULL CHECK("Meta">=0)
) STRICT;
CREATE TABLE "attendance" (
  id TEXT PRIMARY KEY,
  posicion INTEGER UNIQUE NOT NULL,
  "Empleado" TEXT NOT NULL REFERENCES "staff"(id),
  "Fecha" TEXT NOT NULL CHECK("Fecha"='' OR ("Fecha" IS date("Fecha") AND length("Fecha")=10)),
  "Entrada" TEXT NOT NULL,
  "Salida" TEXT NOT NULL
) STRICT;
CREATE INDEX "attendance_Empleado" ON "attendance"("Empleado");
CREATE INDEX attendance_fecha ON "attendance"(Fecha);
CREATE TABLE "branch" (
  id TEXT PRIMARY KEY,
  posicion INTEGER UNIQUE NOT NULL,
  "Nombre" TEXT NOT NULL,
  "Documento" TEXT NOT NULL,
  "Teléfono" TEXT NOT NULL,
  "Correo" TEXT NOT NULL,
  "Dirección" TEXT NOT NULL,
  "Sede" TEXT NOT NULL
) STRICT;
CREATE TABLE "user" (
  id TEXT PRIMARY KEY,
  posicion INTEGER UNIQUE NOT NULL,
  "Nombre" TEXT NOT NULL,
  "Usuario" TEXT NOT NULL,
  "Rol" TEXT NOT NULL,
  "hash" TEXT NOT NULL,
  "salt" TEXT NOT NULL,
  "Estado" TEXT NOT NULL,
  UNIQUE("Usuario")
) STRICT;
CREATE TABLE "audit" (
  id TEXT PRIMARY KEY,
  posicion INTEGER UNIQUE NOT NULL,
  "Fecha" TEXT NOT NULL CHECK("Fecha"='' OR ("Fecha" IS date("Fecha") AND length("Fecha")=10)),
  "Hora" TEXT NOT NULL,
  "Usuario" TEXT NOT NULL,
  "Acción" TEXT NOT NULL,
  "Referencia" TEXT NOT NULL
) STRICT;
CREATE INDEX audit_fecha ON "audit"(Fecha);
CREATE TABLE "commission" (
  id TEXT PRIMARY KEY REFERENCES operaciones(id),
  posicion INTEGER UNIQUE NOT NULL,
  "Empleado" TEXT NOT NULL REFERENCES "staff"(id),
  "Periodo" TEXT NOT NULL,
  "Medio" TEXT NOT NULL,
  "Base" INTEGER NOT NULL CHECK("Base">=0),
  "Comisión" INTEGER NOT NULL CHECK("Comisión">=0),
  "Saldo" INTEGER NOT NULL CHECK("Saldo">=0),
  "Estado" TEXT NOT NULL,
  "Fecha" TEXT NOT NULL CHECK("Fecha"='' OR ("Fecha" IS date("Fecha") AND length("Fecha")=10)),
  UNIQUE("Empleado","Periodo")
) STRICT;
CREATE INDEX "commission_Empleado" ON "commission"("Empleado");
CREATE INDEX commission_fecha ON "commission"(Fecha);
CREATE TABLE sale_lineas (cabecera TEXT NOT NULL REFERENCES sale(id), linea INTEGER NOT NULL, product TEXT NOT NULL REFERENCES prod(id), q INTEGER NOT NULL CHECK(q>0), Nombre TEXT NOT NULL, Precio INTEGER NOT NULL CHECK(Precio>0), Costo INTEGER NOT NULL CHECK(Costo>=0), PRIMARY KEY(cabecera,linea)) STRICT;
CREATE INDEX sale_producto ON sale_lineas(product);
CREATE TABLE quote_lineas (cabecera TEXT NOT NULL REFERENCES quote(id), linea INTEGER NOT NULL, product TEXT NOT NULL REFERENCES prod(id), q INTEGER NOT NULL CHECK(q>0), Nombre TEXT NOT NULL, Precio INTEGER NOT NULL CHECK(Precio>0), Costo INTEGER NOT NULL CHECK(Costo>=0), PRIMARY KEY(cabecera,linea)) STRICT;
CREATE INDEX quote_producto ON quote_lineas(product);
CREATE UNIQUE INDEX turno_abierto ON cash(Estado) WHERE Estado='Abierto';
CREATE TABLE existencias (producto TEXT NOT NULL REFERENCES prod(id), almacen TEXT NOT NULL REFERENCES warehouse(id), cantidad INTEGER NOT NULL CHECK(cantidad>=0), PRIMARY KEY(producto,almacen)) STRICT;
CREATE INDEX almacen_stock ON existencias(almacen);
CREATE TABLE depreciaciones (activo TEXT NOT NULL REFERENCES asset(id), periodo TEXT NOT NULL, importe INTEGER NOT NULL CHECK(importe>0), PRIMARY KEY(activo,periodo)) STRICT;
PRAGMA user_version=2;
