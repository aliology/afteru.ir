#!/usr/bin/env bash
set -euo pipefail

script_dir="$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
project_root="$(CDPATH= cd -- "${script_dir}/.." && pwd -P)"
storage_root="${project_root}/storage"
log_dir="${storage_root}/logs"
process_lock="${storage_root}/.afteru-node-process.lock"
react_marker="${storage_root}/.afteru-react-enabled"
node_proxy_marker="${storage_root}/.afteru-node-proxy-enabled"
build_stamp="${storage_root}/.afteru-node-build.stamp"
fallback_lock_dir=""
activated_by_launcher=0
node_pid=""

mkdir -p -- "${log_dir}"

cleanup() {
  if [[ "${activated_by_launcher}" -eq 1 ]]; then
    rm -f -- "${node_proxy_marker}"
  fi
  if [[ -n "${node_pid}" ]] && kill -0 "${node_pid}" 2>/dev/null; then
    kill "${node_pid}" 2>/dev/null || true
  fi
  if [[ -n "${fallback_lock_dir}" ]]; then
    rmdir -- "${fallback_lock_dir}" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

if command -v flock >/dev/null 2>&1; then
  exec 9>"${process_lock}"
  if ! flock -n 9; then
    echo "An Afteru Node launcher is already active." >&2
    exit 0
  fi
else
  fallback_lock_dir="${process_lock}.d"
  if ! mkdir -- "${fallback_lock_dir}" 2>/dev/null; then
    echo "An Afteru Node launcher is already active." >&2
    exit 0
  fi
fi

node_bin="$(command -v node || true)"
npm_bin="$(command -v npm || true)"
if [[ -z "${node_bin}" ]]; then
  echo "Node.js was not found in the PHP service PATH." >&2
  exit 1
fi

needs_dependencies=0
for required_path in \
  "${project_root}/node_modules/fastify" \
  "${project_root}/node_modules/argon2" \
  "${project_root}/node_modules/@afteru/shared"; do
  if [[ ! -e "${required_path}" ]]; then
    needs_dependencies=1
  fi
done

needs_build=0
for build_path in \
  "${project_root}/backend/dist/server.js" \
  "${project_root}/shared/dist/index.js" \
  "${project_root}/frontend/dist/index.html"; do
  if [[ ! -f "${build_path}" ]]; then
    needs_build=1
  fi
done

if [[ "${needs_build}" -eq 0 && ! -f "${build_stamp}" ]]; then
  needs_build=1
fi

if [[ "${needs_build}" -eq 0 ]]; then
  for source_root in backend/src shared/src frontend/src; do
    if find "${project_root}/${source_root}" -type f -newer "${build_stamp}" -print -quit 2>/dev/null | grep -q .; then
      needs_build=1
      break
    fi
  done
fi
if [[ "${needs_build}" -eq 0 ]]; then
  for build_input in package.json package-lock.json backend/package.json shared/package.json frontend/package.json; do
    if [[ "${project_root}/${build_input}" -nt "${build_stamp}" ]]; then
      needs_build=1
      break
    fi
  done
fi

if [[ "${needs_dependencies}" -eq 1 || "${needs_build}" -eq 1 ]]; then
  if [[ -z "${npm_bin}" ]]; then
    echo "npm is required because the deployed dependencies or production build are missing." >&2
    exit 1
  fi
  if [[ ! -w "${project_root}" ]]; then
    echo "The PHP service user cannot prepare missing dependencies/build files in ${project_root}." >&2
    exit 1
  fi

  cd -- "${project_root}"
  "${npm_bin}" ci --no-audit --no-fund
  "${npm_bin}" run build
  printf '%s\n' "$(date +%s)" >"${build_stamp}"
fi

cd -- "${project_root}"
export NODE_ENV=production
export HOST=127.0.0.1
export PORT=3000
export AFTERU_WRITER_INSTANCES=1

# Keep Node on the same code-managed MariaDB connection as PHP. Environment
# values, when supplied by the host, retain precedence over these defaults.
php_bin="$(command -v php || true)"
if [[ -n "${php_bin}" && -f "${project_root}/config.user-storage.php" ]]; then
  afteru_db_values=()
  while IFS= read -r afteru_db_value; do
    afteru_db_values+=("${afteru_db_value}")
  done < <("${php_bin}" -r '
    $config = require $argv[1];
    $db = is_array($config["db"] ?? null) ? $config["db"] : [];
    foreach (["host", "port", "name", "user", "pass", "table"] as $key) {
        echo str_replace(["\r", "\n"], "", (string) ($db[$key] ?? "")), PHP_EOL;
    }
  ' "${project_root}/config.user-storage.php")
  if [[ "${#afteru_db_values[@]}" -ge 6 ]]; then
    export AFTERU_DB_HOST="${AFTERU_DB_HOST:-${afteru_db_values[0]}}"
    export AFTERU_DB_PORT="${AFTERU_DB_PORT:-${afteru_db_values[1]}}"
    export AFTERU_DB_NAME="${AFTERU_DB_NAME:-${afteru_db_values[2]}}"
    export AFTERU_DB_USER="${AFTERU_DB_USER:-${afteru_db_values[3]}}"
    export AFTERU_DB_PASSWORD="${AFTERU_DB_PASSWORD:-${afteru_db_values[4]}}"
    export AFTERU_DB_TABLE="${AFTERU_DB_TABLE:-${afteru_db_values[5]}}"
  fi
fi

"${node_bin}" "${project_root}/backend/dist/server.js" &
node_pid=$!

for attempt in $(seq 1 120); do
  if ! kill -0 "${node_pid}" 2>/dev/null; then
    wait "${node_pid}" || true
    echo "Afteru Node exited before becoming ready." >&2
    exit 1
  fi

  if command -v curl >/dev/null 2>&1 && curl --fail --silent --max-time 2 http://127.0.0.1:3000/ready >/dev/null; then
    marker_tmp="${react_marker}.tmp.$$"
    proxy_marker_tmp="${node_proxy_marker}.tmp.$$"
    printf '{"mode":"react","started_automatically":true,"updated_at":%s}\n' "$(date +%s)" >"${marker_tmp}"
    printf '{"enabled":true,"started_automatically":true,"updated_at":%s}\n' "$(date +%s)" >"${proxy_marker_tmp}"
    chmod 0600 "${marker_tmp}"
    chmod 0600 "${proxy_marker_tmp}"
    mv -f -- "${marker_tmp}" "${react_marker}"
    mv -f -- "${proxy_marker_tmp}" "${node_proxy_marker}"
    activated_by_launcher=1
    echo "Afteru Node is ready; React production mode was activated."
    wait "${node_pid}"
    exit $?
  fi
  sleep 1
done

echo "Afteru Node did not become ready within 120 seconds." >&2
exit 1
