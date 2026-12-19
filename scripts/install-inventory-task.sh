#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
node="$(command -v node)"
[[ "$("$node" --version)" == v26.* ]] || { echo 'Se requiere Node 26'; exit 1; }
[[ -f "$root/data/mena.sqlite" ]] || { echo 'Primero crea o restaura la base de Mena'; exit 1; }
command -v systemctl >/dev/null
# Refuse paths with characters that systemd would interpret.
[[ "$root$node" != *$'\n'* && "$root$node" != *'"'* && "$root$node" != *'%'* && "$root$node" != *'\'* && "$root$node" != *'$'* ]] || { echo 'Ruta incompatible con el instalador'; exit 1; }
name="mena-inventory-$(printf '%s' "$root" | sha256sum | cut -c1-12)"
dest="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
mkdir -p "$dest"
cat > "$dest/$name.service" <<UNIT
[Unit]
Description=Mena inventory control
[Service]
Type=oneshot
WorkingDirectory="$root"
ExecStart="$node" "$root/scripts/inventory-expire.mjs" "$root/data" --replenish
UNIT
cat > "$dest/$name.timer" <<UNIT
[Unit]
Description=Mena hourly inventory
[Timer]
OnCalendar=hourly
Persistent=true
[Install]
WantedBy=timers.target
UNIT
systemctl --user daemon-reload
systemctl --user enable --now "$name.timer"
echo "Tarea instalada: $name.timer. Para desactivar: systemctl --user disable --now $name.timer"
