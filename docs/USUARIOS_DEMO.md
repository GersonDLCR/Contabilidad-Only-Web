# Usuarios de demostración — Óptica Mena

**Sólo datos y credenciales ficticios.** Estas contraseñas están publicadas intencionalmente para la plantilla de prueba, no deben utilizarse en una instalación real. Vercel exige además la clave privada de acceso general que configuró el propietario; no se publica, sustituye ni desactiva. No se requieren credenciales SUNAT para recorrer los módulos ficticios.

## Entrar en cada puesto

1. Abre [Mena](https://contabilidad-gliwy.vercel.app/), supera la puerta privada de demo y entra con una de las cuentas de esta guía.
2. Administrador global: usuario `admin`, contraseña inicial `Mena-Demo-2026!`.
3. Las demás cuentas tienen la contraseña temporal inicial `Mena-Temporal-2026!`. En su primer acceso se solicita una contraseña nueva. El cambio sólo afecta a la copia temporal actual. No reutilices una contraseña personal.
4. Selecciona la sede y revisa el perfil activo. Cada cuenta local tiene exclusivamente su sede; gerente, auditor y encargado de almacén corporativos tienen las cuatro sedes. Cierra la sesión antes de cambiar de usuario. No prestes cuentas.
5. Si ya habías abierto una copia anterior al despliegue, las nuevas cuentas no se incorporan automáticamente a esa copia. Si quieres descartarla, utiliza **Reiniciar demo**, vuelve a ingresar con la clave privada y entra con los usuarios nuevos. Reiniciar elimina los cambios de esa copia. No hace falta reiniciar si quieres conservar una sesión existente.

## Directorio por sucursal

El sufijo identifica la sede: s1 Centro, s2 Norte, s3 Este, s4 Sur. Las cuentas se crean con el mismo perfil base de la tabla. Los nombres de ejemplo son artificiales y no representan a personas reales.

| Perfil | Centro | Norte | Este | Sur |
|---|---|---|---|---|
| Ventas | ventas.s1 | ventas.s2 | ventas.s3 | ventas.s4 |
| Optometría | optometria.s1 | optometria.s2 | optometria.s3 | optometria.s4 |
| Contabilidad | contabilidad.s1 | contabilidad.s2 | contabilidad.s3 | contabilidad.s4 |
| Contador físico (1) | conteo.s1 | conteo.s2 | conteo.s3 | conteo.s4 |
| Contador físico (2) | conteo2.s1 | conteo2.s2 | conteo2.s3 | conteo2.s4 |
| Gerente general local | gerencia.s1 | gerencia.s2 | gerencia.s3 | gerencia.s4 |
| Administrador de sucursal | supervisor.s1 | supervisor.s2 | supervisor.s3 | supervisor.s4 |
| Asistente contable | asistente.s1 | asistente.s2 | asistente.s3 | asistente.s4 |
| Tesorero | tesoreria.s1 | tesoreria.s2 | tesoreria.s3 | tesoreria.s4 |
| Cajero | caja.s1 | caja.s2 | caja.s3 | caja.s4 |
| Recursos humanos | rrhh.s1 | rrhh.s2 | rrhh.s3 | rrhh.s4 |
| Encargado de compras | compras.s1 | compras.s2 | compras.s3 | compras.s4 |
| Encargado de almacén | almacen.s1 | almacen.s2 | almacen.s3 | almacen.s4 |
| Auxiliar de almacén | auxiliar.s1 | auxiliar.s2 | auxiliar.s3 | auxiliar.s4 |
| Recepcionista | recepcion.s1 | recepcion.s2 | recepcion.s3 | recepcion.s4 |
| Técnico de laboratorio | laboratorio.s1 | laboratorio.s2 | laboratorio.s3 | laboratorio.s4 |
| Auditor | auditoria.s1 | auditoria.s2 | auditoria.s3 | auditoria.s4 |
| Vendedor | vendedor.s1 | vendedor.s2 | vendedor.s3 | vendedor.s4 |

## Cuentas consolidadas

| Usuario | Perfil | Alcance |
|---|---|---|
| admin | Administrador | Global, configuración y usuarios |
| gerencia.general | Gerente general | Cuatro sedes, gestión y análisis autorizados |
| auditoria.general | Auditor | Cuatro sedes, consulta autorizada sin registrar operaciones |
| almacen.general | Encargado de almacén | Cuatro sedes, revisión independiente de traslados |

Se conservan además las 20 cuentas originales: `demo1-1` a `demo4-5`, con el primer dígito para la sede y el segundo 1–3 Ventas, 4 Contabilidad, 5 Optometría. Misma contraseña temporal inicial.

## Recorrido para evaluar los roles

- Recepción: agenda, citas y contactos; optometría: recetas y controles; vendedor: seguimiento y venta pendiente; caja: cobro y cierre.
- Compras: requerimientos y pedidos; supervisor: aprobación; almacén: traslados; contador físico: conteo pendiente sin existencias teóricas. Usa las dos cuentas de conteo para comparar capturas independientes.
- RR. HH.: nómina, contratos y asistencia; contabilidad: aprobación y diario; tesorería: cobros, pagos, extractos y liquidez.
- Gerencia: objetivos y comparación de sedes; auditoría: consultar evidencia.
- SUNAT: los comprobantes, libros y obligaciones ficticios no son oficiales. La consulta real SIRE conserva su acceso separado y opcional; no utilizar tu clave SOL para acceder a Mena.

Consulta el [manual por módulos y perfiles](MANUAL_F4.md) para el procedimiento de cada operación.
