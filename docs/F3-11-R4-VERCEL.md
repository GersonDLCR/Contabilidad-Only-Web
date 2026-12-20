# F3-11-R4 — Demo temporal en Vercel (sin servicios externos)

**Actualización F3-14:** desde esta etapa existe una excepción optativa para SIRE real de sólo consulta en Vercel privado; se mantiene desactivada por defecto. Ver [F3-14](F3-14.md). El contenido anterior/posterior sobre bloqueo absoluto en Vercel es histórico.

No es producción. Mantiene Node.js 26 y SQLite local normal. Vercel no debe recibir datos reales, copias de clientes, claves SOL ni secretos de API SUNAT.

## Publicar la demo
1. Reemplaza/actualiza los archivos del repositorio con esta versión, conservando .git y sin subir .env, data/ ni node_modules. La plantilla versionada demo/mena.sqlite contiene datos ficticios y es necesaria.
2. Vercel → proyecto → Settings → Environment Variables (Production):
   - MENA_DEMO_ORIGIN = https://contabilidad-gliwy.vercel.app (sin barra final).
   - MENA_DEMO_ACCESS_KEY = una clave aleatoria privada de 32 bytes (64 caracteres hex). En PowerShell: node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))".
   - MENA_MODE = demo (opcional, nunca real).
   No uses NEXT_PUBLIC_ ni compartas la clave. VERCEL=1 se inyecta automáticamente en Vercel.
3. Confirma que Settings → General → Node.js Version admite 26.x. No se cambia la versión del proyecto; si no está disponible, comparte el log para decidir.
4. Redeploy y abre el dominio exacto. Ingresa la clave de acceso demo y después admin / Mena-Demo-2026! (cuenta ficticia inicial). Cambia únicamente contraseñas ficticias.
5. Prueba los módulos. El botón Reiniciar demo descarta la copia y solicita la clave nuevamente. La URL pública puede registrarse en SUNAT; la prueba real de SIRE se realiza en localhost con el proyecto local, nunca ingresando SOL en la demo.

## Diseño y límites
- GET no crea una base; la clave aleatoria del entorno autoriza crear una copia ficticia. La copia va a /tmp y se identifica con cookie firmada, HttpOnly, Secure, SameSite=Strict. Se comprueba dominio, HTTPS y Origin en cada POST.
- Hasta ocho copias por instancia, máximo dos horas, limpieza oportunista al crear una nueva; 8192 páginas SQLite por copia, 4 MiB de objetivo del journal, sin garantía sobre el tamaño transitorio del WAL. La plantilla se valida con SHA-256 antes de copiar. Si cambia la plantilla, actualiza el hash y repite pruebas.
- /api?status=1 utiliza la misma ruta que las operaciones para reducir divergencias de función. Vercel puede cambiar de instancia en cualquier momento: /tmp y sesiones no se comparten, y cualquier modificación puede perderse antes de dos horas. No se garantiza afinidad, continuidad, recuperación ni respaldos. Las cuotas son por instancia, no globales. La clave interna de cifrado TOTP de prueba se deriva de la clave de acceso del despliegue; no escribe en el directorio home.
- La operación real SIRE está bloqueada en servidor y oculta en la UI pública; la conciliación manual con archivos ficticios sigue disponible y hay una propuesta de ejemplo generada localmente (no oficial). La conexión oficial se conserva localmente. No se envían ni persisten credenciales SOL en la demo.
- No usar para datos clínicos, tributarios o contables reales. No expone la base SQLite local.
- La demo no necesita una BD externa, pero para producción sí se requiere persistencia y revisión de seguridad antes de habilitar acceso real.

## Actualizar el repositorio con el parche (opcional)
Descarga el parche de esta entrega en una ruta fuera del repositorio. Desde la raíz de tu copia de GitHub, comprueba que git status esté limpio y que ya tienes la versión F3-11-R3. Ejecuta git apply --check RUTA-AL-PARCHE, luego git apply RUTA-AL-PARCHE. Revisa git diff y git status. Solo si estás conforme, git add -A, git commit -m "F3-11-R4: demo Vercel aislada" y git push. Si falla la comprobación no fuerces el parche; usa la entrega completa sin eliminar .git ni sobreescribir datos locales.
