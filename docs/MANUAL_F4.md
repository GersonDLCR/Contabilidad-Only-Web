# Óptica Mena — Manual de usuario por puesto (F4-15)

Este manual acompaña la demo ficticia de cuatro sedes. No usar datos personales, documentos fiscales ni movimientos reales, salvo la consulta voluntaria y aislada de SIRE. No constituye una certificación contable, laboral ni tributaria.

## 1. Comenzar a trabajar

Consulta el [directorio de usuarios y credenciales ficticias](USUARIOS_DEMO.md) para ingresar directamente como cualquiera de los perfiles en las cuatro sedes.

1. Abre [Mena](https://contabilidad-gliwy.vercel.app/) y usa la clave privada de acceso a la demo que proporciona su propietario. Entra con tu cuenta ficticia; cambia la clave temporal cuando se solicite.
2. Comprueba la identidad, el perfil activo y la sede en la cabecera. Cambiar de sede no transfiere registros; cambiar el perfil (si está permitido) cambia el espacio de trabajo y los permisos. No compartas cuentas.
3. En Resumen del día revisa las tareas y los pendientes. Pulsa un pendiente para abrir el módulo con el filtro correspondiente, o su herramienta de gestión si se trata de una operación compleja.
4. El sidebar agrupa los módulos disponibles. Usa favoritos y recientes para repetir tareas: favoritos por cuenta, perfil y sede; recientes y tema en el dispositivo. El contador físico sólo dispone de su circuito ciego.
5. Dentro de un módulo usa Operaciones, Análisis y control y Registros cuando estén disponibles. El periodo general y el selector específico de algunos informes tienen alcances diferentes. Usa búsqueda, estado, orden, columnas y paginación; Limpiar restablece los filtros de la lista, no el periodo general. Antes de exportar confirma filtros, sede y autorización. El formato disponible depende del módulo.
6. Abre el detalle antes de actuar. Las transiciones permitidas dependen del estado, saldo, periodo y permisos. Si otra persona cambió el registro, actualiza y revisa antes de repetir. No dupliques una venta, pago o devolución porque una respuesta se demoró: busca primero su documento.
7. Al finalizar, desconecta SIRE si está abierto y cierra la sesión de Mena. Vercel utiliza copias temporales de SQLite: una instancia o reinicio puede perder operaciones y preferencias. No es almacenamiento empresarial permanente.

## 2. Quién hace qué

| Perfil | Trabajo diario y responsabilidad |
|---|---|
| Administrador | Configurar empresas, sedes, usuarios, permisos y parámetros; verificar alertas, controles y auditoría. No prestar su cuenta para evitar controles. |
| Gerente general | Panel ejecutivo, metas, presupuestos, comparación de sedes permitidas, rentabilidad y liquidez; coordinar responsables. |
| Administrador de sucursal | Supervisar y aprobar dentro de su sede; resolver excepciones operativas; no administrar permisos globales. |
| Ventas | Perfil comercial histórico combinado; registrar cotizaciones, ventas y operaciones autorizadas. Preferir roles separados para simular control interno. |
| Vendedor | Cotizar, reservar, vender con saldo pendiente, gestionar seguimiento; remitir cobro al cajero. |
| Cajero | Abrir turno, cobrar, calcular vuelto y cerrar caja; no sustituir al vendedor ni aprobar devoluciones. |
| Recepcionista | Agenda, llegada, contactos y seguimiento de entregas; no consultar expediente clínico. |
| Optometría | Atenciones, recetas, controles visuales y seguimiento autorizado; proteger la confidencialidad. |
| Técnico de laboratorio | Fabricación, avances y reprocesos autorizados; no resolver cobertura ni certificar por sí solo la calidad. |
| Encargado de compras | Requerimientos, ofertas, órdenes autorizadas, compromisos y recepción; no aprobar sus propias solicitudes ni pagar. |
| Encargado de almacén | Existencias, recuentos, reservas y traslados; solicitar aprobación según circuito y sede. |
| Auxiliar de almacén | Conteos ordinarios y traslados internos autorizados; no aprobar diferencias ni ajustar libremente. |
| Contador físico | Registrar conteo ciego; no consultar costo, stock teórico ni tableros. |
| Tesorero | Cobros y pagos, fondos, conciliación, liquidez y pagos de planilla aprobada; no emitir asientos manuales. |
| Asistente contable | Preparar propuestas, consultar saldos y conciliaciones; aprobación independiente por un responsable autorizado. |
| Contabilidad | Control contable y fiscal, aprobaciones permitidas, cierre, activos y estados financieros; investigar diferencias antes de cerrar. |
| Recursos humanos | Contratos, asistencia, variables y borradores de planilla; contabilidad aprueba, tesorería paga. |
| Auditor | Consultar evidencia, informes autorizados y bitácora de su sede; no modificar operaciones. |

La lista es la capacidad base, no una autorización adicional. Las denegaciones individuales prevalecen. Los perfiles compatibles se seleccionan por separado (no se suman permisos): recepción/ventas, optometría con recepción, auxiliar de almacén/técnico según las combinaciones habilitadas. [Configuración y compatibilidad](F4-03-R.md).

## 3. Directorio de módulos

Las opciones aparecen sólo si el perfil tiene permiso. No todos los módulos tienen las mismas operaciones de alta, modificación, aprobación o exportación. Las guías enlazadas desglosan herramientas, límites y fórmulas.

### Inicio, recepción y salud visual

| Módulo | Qué se puede hacer y verificar |
|---|---|
| Resumen del día | Consultar pendientes, indicadores, accesos directos y favoritos; gerencia y administración disponen del panel ejecutivo y comparación de sedes autorizadas. |
| Agenda | Programar, confirmar, reprogramar, registrar llegada/atención o cancelar citas; filtrar sala de espera y especialista. |
| Pacientes y clientes | Alta y ficha ficticia, consentimiento, duplicados, contactos y trayectoria; separar paciente y pagador. |
| Vínculos familiares | Relacionar fichas sin confundir expedientes clínicos ni documentos comerciales. |
| Historia visual y recetas | Registrar receta y parámetros de ambos ojos; comparar recetas y gestionar controles visuales. |
| Atenciones clínicas | Documentar atención autorizada, vincular cita y seguimiento; finalizar control con evidencia clínica válida. |
| Entregas | Filtrar trabajos listos, pendientes y atrasados, registrar aviso y confirmar retiro con requisitos de saldo/calidad. |

[Recepción y optometría](F4-05.md) · [Entrega y seguimiento](F4-08.md).

### Comercial y producción óptica

| Módulo | Qué se puede hacer y verificar |
|---|---|
| Órdenes de trabajo | Vincular venta/receta cuando corresponda; especificaciones, estado, compromiso y seguimiento de fabricación. |
| Laboratorios | Gestionar asignación, recepción, observaciones, calidad, consumo y servicios externos según permiso. |
| Garantías y reparaciones | Registrar reclamo, decisión de cobertura, reproceso, inspección y resolución; revisar antigüedad. |
| Punto de venta | Elegir paciente/cliente, artículos, cantidades, descuentos y documento; registrar venta con pago o pendiente según perfil. |
| Cotizaciones | Crear, revisar, reservar y convertir cotización vigente; embudo, seguimiento, próxima fecha y rechazo documentado. |
| Ventas y devoluciones | Buscar documento, consultar saldo, cobros y notas; devolver con referencia y autorización, no borrar la venta original. |
| Productos y servicios | Categorías, monturas, lentes, variantes, SKU, precios, vigencia y datos de reposición; costos sólo con permiso. |

[Comercial y caja](F4-06.md) · [Laboratorio y garantías](F4-08.md) · [Catálogo avanzado](F3-05.md).

### Logística

| Módulo | Qué se puede hacer y verificar |
|---|---|
| Existencias | Stock por almacén, disponible, reservas y alertas; informe histórico/reposición y conteo ciego cuando corresponda. |
| Reservas | Consultar y gestionar compromisos de mercadería y vencimientos; liberar sólo según circuito. |
| Almacenes | Consultar ubicaciones, partidas, recuentos y transferencias; validar sede y almacén. |
| Transferencias | Traslados internos y solicitudes entre sedes, recepción y aprobación correspondiente. |
| Kardex | Movimientos por producto, origen y cantidad; costos restringidos a perfiles autorizados. |
| Ajustes de inventario | Regularizar diferencias justificadas mediante el procedimiento autorizado; no cambiar directamente cantidades históricas. |
| Proveedores | Registrar directorio ficticio, buscar historial, calificar puntualidad con evidencia, revisar devoluciones. |
| Compras | Crear requerimiento, ofertas, aprobación, orden, compromiso de entrega, recepción parcial/completa y devolución vinculada. |

[Compras y logística](F4-07.md) · [Inventario consolidado](F3-06-R.md) · [Compras consolidadas](F3-07-R.md).

### Tesorería

| Módulo | Qué se puede hacer y verificar |
|---|---|
| Turnos de caja | Apertura, movimientos admitidos, cobranzas, arqueo y cierre; revisar diferencias y responsable. |
| Cobros y pagos | Aplicar importes parciales/totales, pagos mixtos, anticipos y saldos; consultar documento y moneda. |
| Conciliación bancaria | Registrar/importar extractos ficticios, revisar coincidencias y confirmar manualmente; candidatos ambiguos no se concilian solos. |
| Saldos de tesorería | Consultar disponibilidades por caja, banco, tarjeta o billetera; no confundir saldo libro con saldo bancario. |
| Cuentas por cobrar y pagar | Revisar cuotas, vencidos, antigüedad, deuda pendiente y acceso al documento origen. |
| Gastos | Registrar egresos documentados y su clasificación; revisar aprobación y asiento. |
| Transferencias de dinero | Traspasar fondos entre orígenes autorizados; no registrar ingreso o gasto ficticio adicional. |

[Tesorería, vencimientos y liquidez](F4-09.md) · [Tesorería consolidada](F3-08-R.md).

### Contabilidad y tributos

| Módulo | Qué se puede hacer y verificar |
|---|---|
| Presupuestos | Registrar y comparar metas/presupuestos por periodo/sede con ejecución visible. |
| Plan contable | Consultar y gestionar cuentas admitidas; verificar naturaleza, clasificación y habilitación. |
| Libro diario | Registrar propuestas/asientos permitidos, consultar origen, partida doble y reversión; otro responsable aprueba cuando se exige. |
| Asientos agrupados | Revisar comprobantes, partidas y trazabilidad; no inventar agrupación de movimientos históricos. |
| Balance de comprobación | Comparar apertura, debe, haber y saldo; revisar cuentas financieras, analíticas y de orden. |
| Tipos de cambio | Registrar o consultar tasas con referencia y fecha; no asumir que toda tasa es oficial. |
| Reglas contables | Revisar asignaciones automáticas; modificar sólo con autorización y sin reescribir el historial. |
| Control de saldos | Contrastar auxiliares y mayor, diferencias y cobertura; no ajustar para hacer coincidir cifras sin investigar. |
| Libro mayor | Consultar movimientos por cuenta y corte, saldos y origen. |
| Cierres mensuales | Revisar preparación, conciliaciones y bloqueos; cerrar/reabrir sólo según autorización. |
| Activos fijos | Alta/adquisición, depreciación, disposición y controles documentados. |
| Comprobantes simulados | Expediente ficticio, PDF A4/80 mm, XML/CDR y ZIP de demostración; no enviar ni presentar ante SUNAT. |
| Registros y SIRE | RVIE/RCE locales, control de IGV, duplicados, obligaciones, comparador temporal y consulta oficial opcional. |

[Contabilidad avanzada y estados](F4-10.md) · [Tributación](F4-11.md) · [Comprobantes](F3-19.md).

### Personal y análisis

| Módulo | Qué se puede hacer y verificar |
|---|---|
| Equipo y comisiones | Empleados ficticios, contratos, vigencias, variables, borradores de planilla y boleta interna. |
| Asistencia | Turnos, tardanzas, ausencias registradas, descansos, sobretiempo y vacaciones autorizadas. |
| Liquidar comisiones | Consultar base neta, meta, liquidación y trazabilidad; evitar contar una devolución como venta. |
| Resultados | Indicadores financieros/comerciales, inteligencia por sede, comparación, frecuencia, costo laboral y exportaciones autorizadas. |
| Flujo de caja | Revisar entradas/salidas y escenarios de liquidez; pronóstico no es saldo garantizado. |
| Ventas por vendedor | Comparar ventas documentadas, comisiones y devoluciones por periodo; revisar cobertura y sede. |
| Reposición y vencimientos | Priorizar alertas de stock y vencimientos; validar órdenes y disponibilidad antes de comprar. |
| Rentabilidad por producto | Consultar margen, clasificación ABC y concentración; diferenciar costo registrado y utilidad neta. |

[Personal y planillas](F4-12.md) · [Inteligencia empresarial](F4-13.md) · [Panel ejecutivo](F4-04.md).

### Gestión y mantenimiento

| Módulo | Qué se puede hacer y verificar |
|---|---|
| Empresa y sucursales | Administrar estructura, sedes y parámetros autorizados; confirmar la sede activa. |
| Usuarios y roles | Crear cuentas ficticias, asignar perfiles y sedes, restringir permisos, revocar sesiones. |
| Auditoría | Consultar bitácora por periodo, actor, referencia y sede; no modificar eventos. |
| Configuración | Preferencias, parámetros, diagnóstico, integridad y recuperación local; no restaurar sobre una base que se quiera conservar. |

El centro de notificaciones permite filtrar, marcar leído y gestionar atención sin modificar registros de origen. [Notificaciones](F3-17.md) · [Seguridad](F4-14.md) · [Continuidad](F3-18.md).

## 4. Recorridos entre puestos

- **Compra a crédito:** encargado solicita → supervisor aprueba → encargado emite OC y registra recepción → almacén comprueba cantidades → tesorero consulta saldo y registra pago → contabilidad concilia 201 y 421. Una solicitud no es compra, y una compra no es pago.
- **Venta de lentes:** recepción agenda → optometría registra atención y receta → vendedor cotiza y convierte con saldo pendiente → cajero cobra → laboratorio fabrica, supervisor controla calidad → recepción confirma entrega cuando saldo y trabajos lo permiten. Una devolución debe vincular el documento original, no borrarlo.
- **Conteo:** almacén prepara recuento → contador físico registra cantidades observadas sin stock teórico → responsable habilitado revisa diferencia y aprueba el ajuste → contabilidad verifica Kardex y libro. El conteo por sí solo no corrige inventario.
- **Planilla:** RR. HH. verifica contrato, asistencia y variables → genera/recalcula borrador → contabilidad revisa y aprueba → tesorero paga saldos/remisiones → auditor comprueba evidencia. Los cálculos son demostrativos.
- **Cierre:** contabilidad revisa auxiliares, comprobantes, bancos, inventario, obligaciones fiscales y activos → prepara periodo → resuelve diferencias → responsable autorizado cierra. Gerencia compara resultados y flujo, sin confundir ventas con cobros ni margen con efectivo.

## 5. SIRE oficial opcional

En Registros y SIRE pulsa el botón de inicio de sesión SUNAT y completa el modal con el RUC y credenciales API y SOL propias autorizadas para MIGE RCE/RVIE. La demo debe tener la habilitación privada correspondiente. Nunca pegues credenciales, tokens o información de consulta en chat, GitHub o capturas. Consulta los periodos habilitados; elige RCE (compras) o RVIE (ventas), periodo, propuesta/ticket, resumen o inconsistencias cuando corresponda. Una sesión abierta con cero periodos puede ser compatible con un contribuyente sin obligación SIRE; no demuestra que todas las consultas oficiales funcionen. No permite presentar registros, recuperar el buzón completo, emitir recibos por honorarios ni descargar todos los XML/CDR oficiales. Los ejemplos fiscales restantes son ficticios.

Desconectar SUNAT descarta la consulta temporal sin cerrar Mena. No se almacenan las credenciales SOL; el circuito usa memoria por instancia con expiración máxima y puede perder sesión en Vercel. No importar resultados reales a la demo contable. [Configuración y límites](F3-14-R.md) · [Autenticación](F3-14-R-D2.md).

## 6. Verificación y ayuda

Utiliza cuatro sedes y perfiles ficticios. Si una opción no aparece, comprueba perfil, permiso, sede, periodo y estado. Si la acción es rechazada, lee el motivo, actualiza y solicita autorización si corresponde; no cambies de cuenta para eludir el control. Reporta el módulo, acción, sede ficticia, resultado esperado y observado; omite secretos y datos personales. Para revisión técnica local: Node 26, SQLite, npm ci, npm run verify y npm run test:ui con Chromium instalado. El [informe F4-15](F4-15.md) distingue pruebas ejecutadas y limitaciones.
