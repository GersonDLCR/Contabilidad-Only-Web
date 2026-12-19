# Óptica Mena · E03 · Seguridad y administración

## Actualización desde E02

1. En la carpeta anterior detén el servidor con Ctrl+C y ejecuta npm.cmd run backup. Conserva esa carpeta y el respaldo original.
2. Extrae E03 en otra ubicación. Crea la carpeta data junto a package.json. Antes de iniciar, copia el respaldo SQLite de E02 en ella con el nombre mena.sqlite. Si prefieres usar la base original, copia el archivo data/mena.sqlite con el servidor detenido. No muevas la única copia.
3. Abre INICIAR.cmd. Mena aplica la migración a la copia en una transacción, conserva las cuentas e invalida las sesiones anteriores. Para volver a E02 usa su carpeta y su base anteriores. No abras la copia migrada con el programa antiguo.
4. Entra con tus credenciales de E02. Si usabas la clave de demostración, escríbela de nuevo y elige una contraseña distinta de al menos 12 caracteres. Si acabas de instalar sin datos anteriores, configura la contraseña inicial de admin al abrir la página.
5. Revisa ventas, pacientes, caja y existencias en la sede principal. E02 compartía los datos y no se conoce el origen por sede. Toda la actividad anterior queda en la primera sede registrada. Las demás empiezan vacías. Las empresas se agrupan por el nombre exacto de empresa de cada registro. Los administradores tienen acceso global. Los demás usuarios migrados tienen acceso inicial a la sede principal. Revisa sus asignaciones antes de compartir la demo.
6. Ejecuta npm.cmd run db:check desde E03 para verificar integridad de todas las sedes. El resumen numérico corresponde a la sede principal.

Si ya iniciaste una demo limpia de E03 por error, cierra el servidor, conserva por separado la carpeta data y coloca una copia de E02 en la ubicación indicada. No se mezclan bases automáticamente. Con una base antigua de E01, usa data/lumen.sqlite en la carpeta nueva sin mena.sqlite para ejecutar ambas migraciones.

## Cómo probar los nuevos controles

- En Administración → Empresa y sucursales elige Agregar. Puedes abrir una sede de una empresa existente o elegir Nueva empresa. Cada sede comienza con su almacén principal y plan de cuentas. El selector de arriba cambia el contexto. Guarda antes de cambiar de sede. Las pestañas del mismo navegador comparten sesión.
- En Administración → Usuarios y roles elige Agregar, introduce una contraseña temporal de al menos 12 caracteres, selecciona el rol, marca las sedes y desmarca las acciones que quieras restringir. El rol Administrador da acceso global a todas las empresas y sedes. Úsalo solo para personas que deban gestionar toda la instalación.
- Las cuatro bases son Administrador, Ventas, Optometría y Contabilidad. Los permisos limitan las acciones que incluye cada rol. Quitar Ver puede ocultar también las vistas que necesitan ese módulo. Los reportes dependen de la información visible. Exportar e imprimir son funciones locales sobre información ya visible. No existe una política independiente de exportación.
- Prueba la cuenta de Ventas en una ventana privada. En su primer ingreso deberá reemplazar la contraseña temporal. Verifica que solo aparecen las sedes autorizadas. En la sesión de administración abre su ficha para suspender, reactivar, restablecer la clave o cambiar los permisos. Los cambios de acceso cierran sus sesiones.
- Pulsa las iniciales de la cabecera para cambiar tu contraseña o cerrar sesiones. El sistema limita el ingreso tras cinco intentos fallidos durante 15 minutos. Las sesiones caducan a los 30 minutos sin solicitudes de trabajo o al cumplir 8 horas, aunque la pestaña siga abierta. Se comprueba la sesión al recuperar el foco y cada 30 segundos.
- Administración → Auditoría muestra los últimos 200 eventos globales y la actividad comercial de la sede actual. Los eventos incluyen accesos, rechazos, cambios administrativos y modificaciones. No se almacena el contenido de las contraseñas en el registro.
- Conserva la contraseña del administrador. Otra cuenta administradora puede restablecerla. La demo no envía correos de recuperación. Usa solo datos de prueba.

## Novedades de E01

- En la cabecera, pliega el menú lateral, guarda la vista actual con la estrella, regresa a las vistas recientes con el reloj o consulta avisos con la campana. Ctrl+K lleva al buscador global. Esc cierra la ventana actual y descarta los cambios aún sin guardar.
- La luna cambia a la paleta nocturna. El navegador recuerda el tema, el menú, las vistas favoritas, las recientes y las preferencias de tabla. Si varias personas usan el mismo navegador comparten estas preferencias. Los permisos siguen controlando el acceso.
- El gráfico compara 7, 14 o 30 días con el periodo anterior. Selecciona un punto para consultar las ventas de ese día. Los indicadores abren módulos relacionados. El listado puede incluir estados adicionales como devoluciones.
- En Atención óptica → Órdenes de trabajo elige Tablero y abre una tarjeta para cambiar la etapa. El tablero agrupa las órdenes por estado. Se avanza desde la ficha para respetar las validaciones. En la historia visual, compara OD y OI en paralelo. Abre la ficha de un paciente para filtrar su historial por tipo de registro.
- En Inventario → Productos y servicios o Existencias selecciona Galería. En Lista usa Columnas, pulsa los encabezados para ordenar y elige el tamaño de página. Imprimir incluye todas las filas filtradas con las columnas visibles. CSV conserva los campos predeterminados.
- En el punto de venta, escribe el SKU completo, por ejemplo OP-001, y pulsa Enter. Para una venta de S/ 180, escribe 80 en Yape y pulsa Completar · Efectivo para asignar los S/ 100 restantes. Verifica los medios y guarda. Esta acción registra el pago en la demo sin mover dinero real.


Aplicación local para recorrer procesos de una óptica peruana. Usa únicamente datos ficticios. El archivo SQLite y los respaldos no se cifran. La sesión protege el acceso web, no el acceso físico a los archivos. No publiques esta versión en internet ni ingreses historias clínicas reales.

## Inicio en Windows

1. Instala [Node.js 24 LTS de 64 bits](https://nodejs.org/) con npm. Reinicia la terminal si estaba abierta.
2. Extrae todo el ZIP en una ruta corta y con permisos de escritura, por ejemplo C:\Mena. No la ejecutes desde el archivo comprimido.
3. Abre INICIAR.cmd. El primer inicio necesita internet para instalar dependencias. Espera a que se abra [la aplicación local](http://127.0.0.1:3000). Mantén abierta la consola.
4. En una base nueva crea tu propia contraseña para **admin** e ingresa con ella. Usa la flecha de salida en la cabecera para cerrar sesión.
5. Para detener el servidor pulsa Ctrl+C en la consola. En las siguientes sesiones vuelve a abrir INICIAR.cmd.

Alternativa desde PowerShell en la carpeta que contiene package.json

~~~powershell
npm.cmd ci --no-audit --no-fund
npm.cmd run dev
~~~

Si el puerto 3000 está ocupado, detén la otra instancia o ejecuta npm.cmd run dev -- --port 3001 y abre http://127.0.0.1:3001. Si Windows bloquea archivos descargados puedes usar la alternativa manual. Los avisos de dependencias opcionales de ESLint no impiden iniciar si npm finaliza correctamente.

## Prueba de cinco minutos

- **Inicio**. Busca a Ana Ríos en Próximas entregas. Abre la fila y elige Cobrar saldo. Ingresa 300 en Efectivo o combina 150 en Efectivo y 150 en Yape. Guarda. Vuelve a abrir la orden y elige Entregada. El registro permanece en Atención óptica → Entregas.
- **Ventas**. Abre Nueva venta. Pulsa Nilo negro, elige paciente y registra 80 en Yape. Puedes dejar la diferencia a crédito. Si seleccionas una fecha de entrega se creará también una orden. El precio incluye IGV. Selecciona una receta del mismo paciente.
- **Finanzas**. Abre Cuentas por cobrar y pagar y selecciona la venta para cancelar el resto. Revisa los movimientos del turno y los medios digitales. Un turno debe estar abierto para cobrar o pagar en efectivo.
- **Inventario**. Comprueba el movimiento en Kardex. Una reserva bloquea unidades en el almacén principal. Puedes venderla desde su fila o liberarla. El vencimiento es informativo. Una venta descuenta existencias al guardarse, incluso si la entrega es posterior. Una devolución completa registra el reembolso y repone productos.
- **Contabilidad**. Revisa el diario, el mayor y Resultados. Las sumas de débitos y créditos deben coincidir. Solo se revierten directamente los asientos manuales. Para corregir una venta usa Devolver venta completa. Prueba cerrar el mes después de los ejemplos. Un administrador puede reabrirlo desde el mismo registro.
- **Atención óptica**. Registra un paciente y abre su ficha para crear una cita o receta. Nueva versión conserva la receta anterior. En órdenes, pulsa el siguiente estado para avanzar. Las recepciones de laboratorio y las garantías tienen seguimiento propio.
- **Compras**. Registra primero el proveedor y el producto. Cada compra de esta versión recibe un producto por factura. Puedes registrar una parte del pago y liquidar el saldo más adelante.
- **Personal**. Registra vendedor, meta y porcentaje. Asigna el vendedor a la venta. Liquidar comisiones registra un pago por empleado y mes según las ventas brutas vigentes. Realiza esta operación al final del periodo.
- **Administración**. Puedes modificar el nombre y la sede principal, crear otros usuarios y consultar la auditoría. Los roles base admiten restricciones por módulo y acción. Las sucursales mantienen sus operaciones separadas.
- **Tablas**. Pulsa una fila para ver sus acciones. Pulsa el encabezado para ordenar. CSV descarga las filas filtradas. Imprimir permite guardar PDF desde el navegador. La impresión respeta los filtros de la tabla.

## Persistencia y copias

El primer acceso crea data/mena.sqlite con productos, pacientes y movimientos ficticios generados en lib/seed.mjs. Las fechas se calculan para Lima. La aplicación guarda las operaciones en tablas relacionales de SQLite. Cada operación de escritura comprueba la versión del estado y se confirma dentro de una transacción. Si otra pestaña modificó los datos, vuelve a cargar y revisa antes de reintentar.

- Ejecuta npm.cmd run backup para guardar una copia fechada sin sesiones en data/respaldos.
- Para restaurar detén el servidor, conserva la base actual con otro nombre y copia un respaldo como data/mena.sqlite.
- Para volver al ejemplo inicial detén el servidor y mueve tanto data/mena.sqlite como data/lumen.sqlite, si existe, a otra carpeta segura. Al reiniciar se creará otra base. No borres la anterior si contiene datos que quieres conservar.
- Para trasladar la demo a otro equipo lleva también el respaldo. No compartas una copia con datos confidenciales.

## Desarrollo y validación

Node.js 24, Next.js 16.5.2, React 19.3.1 y node:sqlite. El proyecto combina TypeScript en la estructura y configuración, JSX para la interfaz y módulos JavaScript para reglas y datos. No se necesita instalar un motor de base de datos separado. El diseño adaptable usa CSS, iconos Lucide, fotografías ilustrativas generadas y tipografía Inter local.

~~~powershell
npm.cmd test
npm.cmd run lint
npm.cmd run build
npm.cmd start
~~~

Cierra antes el servidor de desarrollo para no ocupar el puerto. Las pruebas usan memoria y carpetas temporales. La base de trabajo no se modifica.

## Alcance

Esta versión es un prototipo operativo local. Incluye 46 vistas, con listados derivados, formularios, acciones y reportes. No equivale a la totalidad del ERP de producción descrito en el plan original.

- Moneda PEN, IGV fijo del 18 %, plan contable reducido y asientos simplificados. Las ventas se reconocen al registrarlas. Los adelantos se representan como pagos parciales. Las reservas no generan ingresos. El costo de laboratorio registrado sirve para seguimiento y no se contabiliza automáticamente. Los reportes son orientativos. La conciliación manual marca movimientos sin acceder a bancos.
- Los documentos y el registro SIRE son simulaciones sin valor fiscal. No hay envío, consulta oficial de RUC o DNI, firma, CDR, XML tributario, pagos reales ni mensajes externos.
- Una caja abierta y varios almacenes por sede. Todavía quedan fuera la consolidación entre sedes, multimoneda, nómina legal, recepciones parciales, devoluciones parciales, importación bancaria, adjuntos clínicos y formatos oficiales.
- La autenticación y los roles son de demostración. Para un uso empresarial se requieren revisión de seguridad, protección de datos sensibles, pruebas de carga y validación contable y tributaria profesional.
