# Manual de aceptación — Óptica Mena

**Actualización F4:** consulta el [manual por perfil y módulo](MANUAL_F4.md) para la navegación y los circuitos profesionales nuevos. Esta guía conserva la aceptación histórica.

## Acceso y entorno

[Directorio de cuentas de prueba por sede y perfil](USUARIOS_DEMO.md).
1. Abre [la demo](https://contabilidad-gliwy.vercel.app/). Usa la clave privada de acceso configurada en Vercel; no la publiques. Después entra con una cuenta de la plantilla ficticia (administrador inicial: admin, contraseña ficticia indicada en F3-11-R4-VERCEL.md).
2. Selecciona la sede. La vista, almacenes, numeración y operaciones corresponden a la sede activa; los reportes consolidados sólo incluyen las sedes autorizadas.
3. No ingreses información real de clientes, recetas, trabajadores o contabilidad. La copia de SQLite de Vercel es temporal; puede desaparecer incluso antes de la expiración. Reiniciar demo descarta los cambios de esa copia. No equivale a restaurar registros reales.
4. Para uso local: Node.js 26.x, npm ci, npm run dev; consulta README y F3-02-R para la instalación de la plantilla. No se requiere MySQL.

## Recorrido funcional sugerido
Utiliza fechas habilitadas y un producto ficticio con existencias. No confirmes un cierre histórico en una copia que quieras conservar.

| Área | Qué hacer | Qué comprobar |
|---|---|---|
| Inicio | Seleccionar sede y periodo | Indicadores, tendencias y alertas correspondientes |
| Pacientes | Crear un registro ficticio; revisar duplicados y consentimiento | Permisos, expediente y trazabilidad |
| Historia visual | Cita, receta y atención | Especialista, continuidad y privacidad de la historia |
| Productos | Revisar monturas, lentes y servicios; precios y SKU | Categorías, precios y vigencia |
| Inventarios | Existencias por almacén, lote, reserva, traslado y recuento | Entrada/salida y trazabilidad de movimientos; rechazo de cantidad insuficiente |
| Compras | Proveedor, requerimiento, orden, recepción a crédito | Existencias y cuenta por pagar; pago parcial y saldo |
| Ventas | Cotización, reserva, venta con pago parcial, cobro y devolución | Documento, saldo, movimiento de stock y coste; devolución vinculada |
| Laboratorio | Orden, asignación, control de calidad, entrega y garantía | Estado, fechas, cobertura y seguimiento |
| Tesorería | Caja, bancos, billeteras, tarjeta y conciliación | Saldo por origen, anticipos, pendientes y diferencias |
| Contabilidad | Diario, mayor, balance, auxiliares y conciliación | Debe = haber; revisar cuentas 121, 421, 201 y disponibilidades |
| Contabilidad avanzada | Activos, depreciación, centros y cierre | Cronología, asiento de depreciación y rechazo en periodo cerrado |
| Tributación | Registros fiscales y propuestas ficticias, SIRE opcional | Separación de simulación y consulta oficial |
| Personal | Contrato, turnos, variables, comisión, planilla y boleta interna | Prorrateo y estado de aprobación; exclusión de datos no autorizados |
| Reportes | Periodo, sede, comparación, datos consolidados y exportación XLSX/PDF | Compras, ventas, margen, morosidad, catálogo, rotación y personal; interpretar limitaciones antes de decidir |
| Alertas | Filtrar por prioridad, marcar leído y asignar atención | No altera documentos de origen |
| Configuración | Integridad y continuidad operativa | 11 conciliaciones y comprobación básica; ante diferencia investigar antes de ajustar |
| Comprobantes | Validar expediente y descargar PDF/XML/ZIP ficticios | Marca de prueba, integridad y correspondencia; no es comprobante tributario válido |

Guías detalladas: [índice de cierre](F3-20.md) y README.

## SIRE: única excepción a datos completamente ficticios
La consulta directa oficial sólo se habilita voluntariamente con MENA_SIRE_READONLY=1; mantener la clave privada de demo. MENA_SIRE_READONLY_RUC permite limitar el RUC; vacío implica acceso con las credenciales API y SOL propias del contribuyente autorizado. Ver [F3-14-R](F3-14-R.md) y [corrección de autenticación](F3-14-R-D2.md). Ingresa credenciales exclusivamente en el formulario, nunca en GitHub, chat, variables públicas o capturas. La sesión SUNAT es temporal y separada de Mena. Consulta periodos RCE o RVIE habilitados; cero periodos no significa necesariamente fallo de autenticación. Si desconectas, las consultas y la sesión se eliminan de la vista; la sesión Mena continúa. No se promete acceso a recibos por honorarios, buzón u otros portales no implementados; los ejemplos de dichos servicios se identifican como ficticios. No presenta libros ni emite comprobantes reales.

## Revisión diaria y decisiones
Revisar ventas netas, margen, flujo y vencimientos; contrastar morosidad, stock inmovilizado, rotación, compras pendientes y cumplimiento de laboratorio. Comparar periodos equivalentes y revisar centros sin asignar. No confundir ingresos con cobros ni compras con pagos. No usar cifras ficticias para decisiones reales.

## Validación por el propietario
Probar escritorio/móvil, modo claro/oscuro, teclado, impresión y al menos un rol no administrador. Registrar sede, pantalla, acción, resultado esperado y resultado observado, sin secretos ni información personal. En local el respaldo cifrado puede ensayarse con F3-18; Vercel no conserva respaldos operativos.
