@echo off
setlocal
cd /d "%~dp0"
node scripts/preflight.mjs --runtime-only || goto error
call npm ci --include=dev --include=optional --no-audit --no-fund || goto error
call npm run verify || goto error
echo Validacion completada.
pause
exit /b 0
:error
echo Revisa Node 26, tu conexion y el mensaje anterior.
pause
exit /b 1
