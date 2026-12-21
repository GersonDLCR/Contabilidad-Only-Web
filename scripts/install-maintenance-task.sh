#!/usr/bin/env bash
set -euo pipefail
# Opt-in on a local Linux desktop; never run automatically during build/deploy.
[[ "${1:-}" == "--install" && $# -eq 1 ]] || { echo 'Uso: bash scripts/install-maintenance-task.sh --install'; exit 1; }
[[ "${VERCEL:-}" != "1" ]] || { echo 'Sólo modo local'; exit 1; }
root="$(cd "$(dirname "$0")/.." && pwd)"
node="$(command -v node)"
[[ "$("$node" --version)" == v26.* ]] || { echo 'Se requiere Node 26'; exit 1; }
[[ -f "$root/data/mena.sqlite" ]] || { echo 'Primero crea o restaura la base local'; exit 1; }
[[ -z "${MENA_KEY_FILE:-}" ]] || { echo 'Configura manualmente el servicio con la ruta privada de clave externa; no se copiará al script.'; exit 1; }
[[ -f "$HOME/.mena/backup.key" ]] || { echo 'Primero ejecuta npm run automation:daily y custodia la clave.'; exit 1; }
command -v systemctl >/dev/null
[[ "$root$node" != *$'\n'* && "$root$node" != *'"'* && "$root$node" != *'%'* && "$root$node" != *'\'* && "$root$node" != *'$'* ]] || { echo 'Ruta incompatible'; exit 1; }
name="mena-backup-$(printf '%s' "$root" | sha256sum | cut -c1-12)"
dest="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
mkdir -p "$dest"
cat > "$dest/$name.service" <<UNIT
[Unit]
Description=Mena daily verified encrypted backup
[Service]
Type=oneshot
WorkingDirectory="$root"
ExecStart="$node" "$root/scripts/automate.mjs"
UMask=0077
UNIT
cat > "$dest/$name.timer" <<UNIT
[Unit]
Description=Mena daily backup timer
[Timer]
OnCalendar=*-*-* 03:00:00 America/Lima
Persistent=true
[Install]
WantedBy=timers.target
UNIT
systemctl --user daemon-reload
systemctl --user enable --now "$name.timer"
echo "Tarea instalada: $name.timer. Estado: systemctl --user status $name.timer. Desactivar: systemctl --user disable --now $name.timer"
