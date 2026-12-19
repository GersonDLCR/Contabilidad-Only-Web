# Óptica Mena · Continuidad E02

Base técnica Next.js 16.5.2 y Node.js 24 con node:sqlite. Las 46 vistas de E01 siguen usando el contrato de lib/core.mjs. En lib/store.mjs, connect prepara o abre la base, load reconstruye el modelo, save escribe solo filas modificadas o nuevas y verify revisa integridad, reservas, importes y depreciación. Se mantienen objetos en memoria por compatibilidad. Cada petición sigue leyendo el conjunto de datos completo. Esta arquitectura es local y exige optimización de consultas antes de un despliegue con grandes volúmenes.

## Esquema

docs/E02.sql documenta el DDL reproducible. No hace falta ejecutarlo. Hay 32 tablas de dominio, cuatro de detalle (sale_lineas, quote_lineas, existencias y depreciaciones), control, operaciones y sessions. Las fechas son ISO y los importes están en céntimos de sol. La tabla operaciones proporciona identificadores comunes a los cobros y pagos. Los totales y saldos se conservan para no recalcular la historia. El orden de los registros se conserva con posicion. El modelo actual no utiliza borrado físico. PRAGMA user_version es 2 y control.version gestiona la concurrencia.

## Siguiente etapa E03

Implementar gestión de credenciales, permisos por acción, aislamiento empresarial y por sede, gestión de sesiones y auditoría ampliada. Mantener una copia de seguridad y preparar una migración versionada nueva para los cambios de esquema. No regenerar las tablas existentes ni sustituir los usuarios que se hayan migrado. Usar las pruebas E02 antes de cada entrega.
