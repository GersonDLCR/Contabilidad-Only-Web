# Empresa ficticia de demostración — Mena

Plantilla de escenarios para Centro, Norte, Este y Sur. No contiene información obtenida de SUNAT, pacientes reales, cuentas reales ni secretos de despliegue. Los nombres, correos `example.invalid`, operaciones y valores clínicos son ejemplos. Los importes y parámetros laborales no constituyen una declaración tributaria ni una recomendación legal vigente.

## Cómo recorrerla

- [Usuarios por puesto y sede](USUARIOS_DEMO.md).
- [Manual funcional por módulos](MANUAL_F4.md).
- El administrador global puede comparar las cuatro sedes. Inicia sesión como cada perfil para comprobar las funciones autorizadas y los pendientes. Las cuentas locales no pueden entrar a otra sucursal.
- En Vercel la plantilla se usa al crear una copia nueva tras la puerta privada. Una copia antigua no se reemplaza automáticamente. **Reiniciar demo** descarta las operaciones de esa copia, incluidos cambios de clave. No es una base de datos persistente de producción.

## Casos de uso reproducibles

| Área | Casos disponibles para recorrer |
|---|---|
| Pacientes y atención | Pacientes y clientes, familias, consentimiento pendiente/autorizado, citas futuras y pasadas, confirmadas y canceladas, recetas, atenciones y control. |
| Catálogo y logística | Monturas, lunas, lentes de contacto, gafas solares, accesorios; lotes con vencimientos, múltiples almacenes, reservas y conteos independientes. |
| Compras | Necesidades de reposición, solicitud, aprobación, ofertas, órdenes pendientes, recepciones parciales y totales, devoluciones, pagos y vencimientos. |
| Ventas y caja | Venta histórica, efectivo, transferencias, Yape y pagos combinados; cuotas, abonos, devoluciones, cotizaciones y seguimiento comercial; arqueo y apertura. |
| Laboratorio y garantías | Órdenes de trabajo, fabricación, calidad, aviso de retiro, revisión de garantía y reproceso. |
| Recursos humanos | Empleados por sede, contratos, vencimientos, asistencia, ausencias, tardanzas, bonos, metas, planillas en borrador, aprobadas y pagadas parcialmente. |
| Tesorería y contabilidad | Cuentas pendientes, gastos, extractos por conciliar, asientos generados por cada operación y activos fijos con depreciación. |
| Dirección | Metas por sede, presupuestos, ventas históricas y comparación de resultados. |
| Tributación y documentos | Obligaciones ficticias, comprobantes aceptados/rechazados en simulación, contingencias y reintento; ningún registro se envía a SUNAT. |
| Seguridad y alertas | Perfiles por sucursal, perfiles consolidados (gerencia, auditoría y almacén), auditoría y pendientes derivados de los datos. |

## Construcción y verificación

El script `scripts/demo-professional.mjs` crea exclusivamente un directorio nuevo, a partir de la plantilla histórica intacta, y registra las operaciones con las reglas del sistema. El empaquetador `scripts/pack-professional-demo.mjs` comprime la copia verificada y escribe fragmentos y manifiesto de integridad. `scripts/check-professional-demo.mjs` valida la plantilla, las cuentas, permisos y conciliaciones. Los datos históricos dependen de la fecha de generación; la plantilla entregada es fija y las alertas temporales evolucionan con el calendario.

Son escenarios representativos, no una promesa de cubrir todas las combinaciones posibles. Los servicios reales SUNAT/SIRE mantienen su configuración separada y se usan únicamente mediante la opción previamente autorizada.

## Inventario de la plantilla validada (30 de diciembre de 2026)

| Registro | Centro | Norte | Este | Sur | Total |
|---|---:|---:|---:|---:|---:|
| Pacientes y clientes | 97 | 89 | 89 | 89 | 364 |
| Productos por sede | 48 | 40 | 40 | 40 | 168 |
| Personal | 14 | 13 | 13 | 13 | 53 |
| Proveedores por sede | 10 | 9 | 9 | 9 | 37 |
| Citas | 40 | 32 | 32 | 32 | 136 |
| Recetas | 27 | 26 | 26 | 26 | 105 |
| Ventas | 164 | 156 | 156 | 156 | 632 |
| Cotizaciones | 21 | 20 | 20 | 20 | 81 |
| Compras | 44 | 43 | 43 | 43 | 173 |
| Movimientos de inventario | 242 | 223 | 223 | 224 | 912 |
| Registros del diario | 837 | 795 | 795 | 796 | 3223 |
| Cobros y pagos | 141 | 132 | 132 | 132 | 537 |
| Documentos | 169 | 161 | 161 | 161 | 652 |
| Planillas | 12 | 12 | 12 | 12 | 48 |
| Activos fijos | 3 | 3 | 3 | 3 | 12 |

96 cuentas activas, 18 perfiles y cuatro traslados en estados Solicitado, En tránsito, Parcial y Recibido. La prueba integral ingresó con las 96 cuentas y comprobó sus permisos y sedes, además de 44 conciliaciones sin diferencias. SQLite verificó integridad y claves foráneas; el conjunto original de regresión mantuvo 335 pruebas aprobadas y la comprobación adicional de plantilla también pasó.
