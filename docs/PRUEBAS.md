# E05 · Verificación local

Node.js 24 y Chromium en Linux. Compilación y ESLint correctos. 30 pruebas automatizadas. Migración de una copia E04 y comparación de tablas anteriores salvo sesiones y eventos. Recorrido de 52 vistas, alta de una apoderada, vínculo con paciente, selección automática en venta y verificación de saldo en la ficha. Vista móvil simulada de 390 px. No se probó Windows nativo ni se certificó la seguridad para datos reales. Las capturas NuevaFicha, Vinculo, Familia, Perfil, Pagador, Cuenta y FichaMovil son de E05. Las demás proceden de etapas anteriores.

# E04 · Verificación local

Node.js 24, Linux, Chromium. Compilación, ESLint, 26 pruebas automatizadas, comprobación de integridad y respaldo. Migración de una copia E03 con dos sedes. Recorrido de 51 vistas, alta de cotización manual, asiento de tres líneas, venta USD con pago parcial, cobro y entrega de orden de prueba. Las capturas Asiento, Diario, Reglas, Balance y Dolares corresponden a E04. Las restantes ilustran etapas previas. No se probó Windows nativo ni se realizó una auditoría fiscal o de seguridad.

# E03 · Comprobaciones

- Node.js 24, Chromium y Linux. Compilación y ESLint correctos. npm test completó 22 pruebas, incluidas las 16 anteriores.
- Pruebas de migración E02 con cuentas, cambio de contraseña de demostración, invalidación de sesiones y conservación de operaciones. No se tuvo acceso al equipo del propietario.
- Pruebas de dos empresas y tres sedes, autorizaciones, restricciones de lectura y escritura, descuentos, sesión vencida, revocación, suspensión, clave temporal y bloqueo por fallos.
- Recorrido de 46 vistas en navegador, formulario de alta, venta mixta, entrega, consulta de sesiones y cambio de sede. Alta de Ventas limitada a una sede y verificación del menú. Se probó un respaldo de dos sedes con comparación del contenido restaurado sin sesiones.
- No se verificaron todas las combinaciones de roles, dispositivos físicos, instalación nativa en Windows ni seguridad para exposición pública.

# E02 · Verificaciones

- Node 24 y Next.js 16.5.2. npm run lint y npm run build completados.
- npm test pasó 16 de 16 comprobaciones, incluidas reservas, cobros, devoluciones, permisos y cierre.
- Chromium en Linux. Inicio de sesión y recorrido de las 46 vistas. Se abrieron los formularios de alta disponibles y registros de ejemplo. No se verificaron todas las combinaciones de cada campo.
- Se cobró el saldo de Ana Ríos y se marcó la orden como entregada. Se verificó que dejó de figurar entre las próximas entregas.
- Se probó una venta con Yape y efectivo, paginación, selección de columnas, favoritos, cambio de tema, galería, tablero y menú plegable. Anchos de ventana comprobados de 1440 y 390 píxeles en inicio y POS.
- Se probó una migración desde un archivo de pruebas E01 y otra con fixture automatizado. Se comparó la totalidad del estado reconstruido en memoria y se comprobó que el origen permanece intacto. Las referencias inválidas hacen fallar la operación.
- Verificadas restricciones, reintento de apertura, duplicidad concurrente, devolución, disponibilidad, depreciación, comisión, reversión y caja. Se restauró una copia y se verificó igualdad de registros y ausencia de sesiones.
- Las pruebas se hicieron en Linux. No se probó el lanzador en Windows ni se tuvo acceso a la base que mantienes en tu equipo.

## E06
31 pruebas aprobadas, 0 fallos (Node 22.16.0). No se ejecutó build, lint ni prueba visual de Next.js. Las capturas existentes corresponden a etapas anteriores.
