param([switch]$Install)
$ErrorActionPreference = 'Stop'
if (!$Install) { throw 'Uso: powershell -File scripts/install-maintenance-task.ps1 -Install' }
if ($env:VERCEL -eq '1') { throw 'Sólo modo local.' }
$root = Split-Path -Parent $PSScriptRoot
$node = (Get-Command node.exe -ErrorAction Stop).Source
if ((& $node --version) -notmatch '^v26\.') { throw 'Se requiere Node 26.' }
if (!(Test-Path (Join-Path $root 'data\mena.sqlite'))) { throw 'Primero crea o restaura la base.' }
if ($env:MENA_KEY_FILE) { throw 'Configura manualmente la tarea con acceso a la clave externa privada.' }
if (!(Test-Path (Join-Path $HOME '.mena\backup.key'))) { throw 'Primero ejecuta npm run automation:daily y custodia la clave.' }
$sha = [Security.Cryptography.SHA256]::Create()
$name = 'MenaRespaldo-' + ([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($root))).Replace('-','').Substring(0,12))
$script = Join-Path $root 'scripts\automate.mjs'
$action = New-ScheduledTaskAction -Execute $node -Argument ('"'+$script+'"') -WorkingDirectory $root
$trigger = New-ScheduledTaskTrigger -Daily -At 3am
$settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 1)
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Description 'Mena: respaldo cifrado verificado; no elimina copias.' -Force | Out-Null
Write-Host "Tarea instalada: $name (03:00 hora local). Deshabilita desde Programador de tareas."
