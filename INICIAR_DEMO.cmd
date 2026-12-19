@echo off
setlocal
cd /d "%~dp0"
node scripts/preflight.mjs --runtime-only || goto error
node scripts/demo-install.mjs || goto error
call INICIAR.cmd
exit /b %ERRORLEVEL%
:error
echo No se instalo la demo. Conserva los datos existentes y usa una carpeta nueva.
pause
exit /b 1
