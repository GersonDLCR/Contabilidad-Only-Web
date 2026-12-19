$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$node = (Get-Command node.exe -ErrorAction Stop).Source
if ((& $node --version) -notmatch '^v26\.') { throw 'Se requiere Node 26.' }
$data = Join-Path $root 'data'
if (!(Test-Path (Join-Path $data 'mena.sqlite'))) { throw 'Primero inicia Mena y crea o restaura su base.' }
$sha = [Security.Cryptography.SHA256]::Create()
$name = 'MenaInventario-' + ([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($root))).Replace('-','').Substring(0,12))

$script = Join-Path $root 'scripts\inventory-expire.mjs'
$action = New-ScheduledTaskAction -Execute $node -Argument ('"'+$script+'" "'+$data+'" --replenish') -WorkingDirectory $root
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Hours 1)
$settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 30)
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Description 'Mena: libera reservas vencidas y prepara propuestas de reposición. No realiza compras.' -Force | Out-Null
Write-Host "Tarea instalada: $name (cada hora). Elimina desde Programador de tareas para deshabilitarla."
