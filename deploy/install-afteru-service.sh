#!/usr/bin/env bash
set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run this installer as root: sudo bash deploy/install-afteru-service.sh [php-user] [php-group]" >&2
  exit 1
fi

script_dir="$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
project_root="$(CDPATH= cd -- "${script_dir}/.." && pwd -P)"
storage_root="${project_root}/storage"

if [[ ! -d "${storage_root}" ]]; then
  echo "Missing existing PHP storage directory: ${storage_root}" >&2
  exit 1
fi

node_bin="$(command -v node || true)"
if [[ -z "${node_bin}" ]]; then
  echo "Node.js is not installed or is not available in PATH." >&2
  exit 1
fi

if [[ ! -f "${project_root}/backend/dist/server.js" || ! -f "${project_root}/frontend/dist/index.html" ]]; then
  echo "The production build is missing. Run 'npm ci && npm run build' from ${project_root} first." >&2
  exit 1
fi

storage_user="$(stat -c '%U' "${storage_root}" 2>/dev/null || true)"
storage_group="$(stat -c '%G' "${storage_root}" 2>/dev/null || true)"
service_user="${1:-${storage_user}}"
service_group="${2:-${storage_group}}"

if [[ "${service_user}" == "root" && -z "${1:-}" ]]; then
  if id www-data >/dev/null 2>&1; then
    service_user="www-data"
    service_group="www-data"
  else
    echo "The storage directory is owned by root. For safety, pass the actual PHP-FPM user and group explicitly." >&2
    exit 1
  fi
fi
if [[ -z "${service_user}" || "${service_user}" == "UNKNOWN" ]] || ! id "${service_user}" >/dev/null 2>&1; then
  echo "Could not detect the PHP/storage Unix user. Pass it explicitly as the first argument." >&2
  exit 1
fi
if [[ -z "${service_group}" || "${service_group}" == "UNKNOWN" ]] || ! getent group "${service_group}" >/dev/null 2>&1; then
  echo "Could not detect the PHP/storage Unix group. Pass it explicitly as the second argument." >&2
  exit 1
fi

if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "FFmpeg is required for voice messages but was not found in PATH." >&2
  exit 1
fi
if ! command -v runuser >/dev/null 2>&1; then
  echo "The runuser command is required to verify storage access as the PHP service account." >&2
  exit 1
fi

echo "Running readiness checks as ${service_user}:${service_group}..."
runuser -u "${service_user}" -- env \
  NODE_ENV=production \
  PATH="$(dirname -- "${node_bin}"):/usr/local/bin:/usr/bin:/bin" \
  "${node_bin}" "${project_root}/backend/dist/preflight.js"

unit_tmp="$(mktemp)"
cleanup() {
  rm -f -- "${unit_tmp}"
}
trap cleanup EXIT

cat >"${unit_tmp}" <<EOF
[Unit]
Description=Afteru TypeScript production server
After=network.target

[Service]
Type=simple
WorkingDirectory=${project_root}
Environment=NODE_ENV=production
Environment=PATH=$(dirname -- "${node_bin}"):/usr/local/bin:/usr/bin:/bin
ExecStart=${node_bin} ${project_root}/backend/dist/server.js
Restart=on-failure
RestartSec=5
TimeoutStopSec=30
KillSignal=SIGTERM
User=${service_user}
Group=${service_group}
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full
ProtectHome=true
PrivateDevices=true
ProtectKernelTunables=true
ProtectKernelModules=true
ProtectControlGroups=true
RestrictSUIDSGID=true
UMask=0077
ReadWritePaths=${storage_root}

[Install]
WantedBy=multi-user.target
EOF

install -m 0644 "${unit_tmp}" /etc/systemd/system/afteru.service
systemctl daemon-reload
systemctl enable afteru.service >/dev/null
systemctl restart afteru.service

for attempt in 1 2 3 4 5; do
  if curl --fail --silent --show-error --max-time 3 http://127.0.0.1:3000/ready; then
    echo
    echo "Afteru Node is running and ready. You can now select React / TypeScript in the admin settings page."
    exit 0
  fi
  sleep 1
done

echo "The service did not become ready. Recent service logs:" >&2
journalctl -u afteru.service -n 80 --no-pager >&2
exit 1
