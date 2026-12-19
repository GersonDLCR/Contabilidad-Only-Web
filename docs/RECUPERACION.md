# E05 · Continuidad del proyecto

Base acumulativa Optica_Mena_E04_Contabilidad.zip. Interfaz de administración en app/access.jsx, navegación en app/page.jsx y controles del servidor en lib/security.mjs. La política por rol se calcula en lib/policy.mjs. El servidor filtra el contenido de la respuesta y valida las acciones de escritura. Las funciones internas de lib/core.mjs por sí solas no sustituyen la autorización.

## Datos y migraciones

Ejecuta openDB desde lib/sites.mjs para abrir el archivo, aplicar las migraciones y activar las claves externas. La migración reproducible docs/E03.sql registra la estructura adicional. No ejecutar manualmente. Las tablas centrales son compartidas para el directorio, usuarios, sedes, restricciones y eventos. El esquema inicial corresponde a la primera sede. Las demás se crean con nombres prefijados por su identificador numérico a partir del DDL de E02. Usa scope(sql,id) al leer y guardar operaciones. No consultes las tablas sin contexto de sede. Los identificadores de operaciones pueden repetirse en distintas sedes. Al ampliar plantillas SQL hay que probar su calificación en sedes secundarias. Para operaciones nuevas de alcance global no mezcles la autorización de sede con la administración de cuentas.

El esquema v3 invalida las sesiones antiguas. La cookie usa un identificador aleatorio y el servidor conserva su resumen SHA-256. Las claves utilizan scrypt con sal independiente. La base local no está cifrada. El servidor valida la identidad de sesión y sede de cada modificación y la versión de datos en operaciones del negocio. Los eventos no admiten edición ni eliminación ordinaria mediante SQL, sin protección frente a un administrador externo del archivo.

## Contabilidad E04

SQLite v4 incorpora seis tablas por sede. El DDL de referencia está en docs/E04.sql. lib/finance-schema.mjs instala la selección de cuentas y migra el diario. lib/finance.mjs aplica reglas, vincula cobros y registra los grupos en la misma transacción. lib/money.mjs opera con céntimos y cotizaciones de cuatro decimales. app/accounting.jsx contiene los formularios. Al ampliar el modelo conserva el esquema de E02 para las migraciones. Valida siempre la sede principal y una secundaria.

## E05

SQLite v5 añade profiles5 y links5 por sede. lib/people.mjs aplica validaciones antes de guardar y enriquece las respuestas después de filtrar los permisos. La ficha se presenta en app/people.jsx y app/page.jsx. El contacto habitual se propone al elegir paciente y la venta guarda el responsable elegido. Mantener el esquema de E02 congelado al añadir campos. Estas tablas se respaldan junto a las demás mediante npm run backup.

## Próximo entregable

E06 · Historia visual, citas y documentación clínica. Mantener la separación entre pagador y paciente, proteger las notas y comprobar el acceso por sede y rol.

## E06
SQLite v6 incorpora clinical6 por sede, sin alterar las tablas E02. La migración instala la tabla dentro de la transacción existente. Los registros se consultan y crean por lib/clinical.mjs; el acceso se filtra por permisos. Para volver a E05 se requiere el respaldo anterior a la migración.
