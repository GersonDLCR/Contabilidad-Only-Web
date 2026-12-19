# Plan de entregas acumulativas

E00 prototipo; E01–E18 abordadas parcialmente. E18 valida regresión de núcleo y consolida pendientes; no autoriza producción. Segunda fase: revisar y priorizar el registro vivo en [mejoras](mejoras/README.md).

|Etapa|Alcance|
|---|---|
|01|Navegación, tableros, tablas, formularios, accesibilidad de teclado y adaptación móvil|
|02|SQLite normalizado, esquema relacional, migraciones y conservación de datos|
|03|Autenticación, permisos y aislamiento empresarial|
|04|Núcleo contable y moneda extranjera|
|05|Clientes, pacientes y relaciones familiares|
|06|Historia visual, citas y documentación clínica|
|07|Productos, variantes, precios y servicios|
|08|Almacenes, reservas y kardex|
|09|Compras, recepciones y proveedores|
|10|Caja, tesorería y bancos|
|11|Ventas, POS, crédito y cobranzas|
|12|Órdenes, fabricación, laboratorio y garantías|
|13|SUNAT, comprobantes y registros electrónicos|
|14|Contabilidad avanzada, activos, presupuestos y estados financieros|
|15|Personal, remuneraciones y comisiones|
|16|Indicadores, reportes, PDF y Excel|
|17|Notificaciones, configuración, impresión y recuperación|
|18|Pruebas integrales, documentación y preparación del despliegue|

Cada entrega debe conservar los flujos anteriores, verificar los cambios y documentar dependencias reales. Los módulos de demostración no sustituyen la validación de producción.
