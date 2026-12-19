@echo off
setlocal
cd /d "%~dp0"
node scripts/preflight.mjs --runtime-only || goto error
call npm ci --include=dev --include=optional --no-audit --no-fund || goto error
node scripts/preflight.mjs || goto error
call npm exec -- playwright install chromium || goto error
call npm run build || goto error
set MENA_UI_EVIDENCE=%CD%\evidencia-ui
call npm run test:ui || goto error
echo Validacion en Chromium completada.
pause
exit /b 0
:error
echo Revisa Node 26, la descarga de Chromium y el mensaje anterior.
pause
exit /b 1
