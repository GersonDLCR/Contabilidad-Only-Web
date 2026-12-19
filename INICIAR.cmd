@echo off
setlocal
cd /d "%~dp0"
node scripts/preflight.mjs --runtime-only || goto error
node scripts/preflight.mjs
if errorlevel 1 (
 echo Instalando las dependencias del lock. Necesitas internet.
 call npm ci --include=dev --include=optional --no-audit --no-fund
 if errorlevel 1 goto error
)
node scripts/preflight.mjs || goto error
echo Iniciando Mena. Conserva esta ventana abierta.
start "" /b powershell.exe -NoProfile -Command "for ($i=0; $i -lt 60; $i++) {try {Invoke-WebRequest -UseBasicParsing -Uri http://127.0.0.1:3000/api -TimeoutSec 3 | Out-Null; Start-Process 'http://127.0.0.1:3000'; break} catch {Start-Sleep 1}}"
call npm run dev -- --port 3000
if errorlevel 1 goto error
exit /b
:error
echo Revisa Node 26, npm y el mensaje anterior. Si el puerto 3000 esta ocupado, cierra el otro servidor.
pause
exit /b 1
