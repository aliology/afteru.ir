# Afteru

Afteru is a self-hosted chat platform. The production target is now the TypeScript backend with the React frontend; the PHP files remain in the repository as the legacy implementation during migration.

## Production Cutover

The Node server serves the React app, migration-compatible API routes, PWA files, legacy static assets, and compatibility endpoints for old clients/service workers.

Routes served by the new version:

| Route | Purpose |
|---|---|
| `/` | Login/auth app |
| `/home` | Recent chats |
| `/chat` | Chat screen |
| `/settings` | Settings/admin screen |
| `/api` and `/api.php` | Legacy-compatible API bridge |
| `/api/migration/*` | New migration API |
| `/health` | Process liveness |
| `/ready` | Production readiness gate; returns `503` when blocking checks fail |

Build and preflight before switching traffic:

```bash
npm install
npm run build
npm run audit:storage
npm run smoke:production
npm run preflight
npm run release:gate
```

When the Node build is inside the existing PHP project root, start it directly. It automatically uses the same `storage/` directory, JSON user mode, existing fallback key, one writer, localhost port 3000, and fail-closed production readiness:

```bash
npm start
```

Environment variables are optional overrides. They are only necessary when, for example, production uses a storage directory outside the project root or the users table is configured in `db`/`hybrid` mode.

Deployment templates are included under `deploy/`:

| File | Purpose |
|---|---|
| `deploy/CUTOVER.md` | Step-by-step PHP to Node cutover runbook |
| `deploy/PRODUCTION_ACCEPTANCE.md` | Final automated and manual parity signoff matrix |
| `deploy/ROLLBACK.md` | Emergency rollback runbook |
| `deploy/afteru.env.example` | Optional production overrides, mainly for external storage or MariaDB |
| `deploy/afteru.service` | systemd service template for the Node server |
| `deploy/install-afteru-service.sh` | Detects the deployed project/Node paths, verifies readiness as the storage owner, and installs/starts the systemd service |
| `deploy/nginx-afteru.conf` | Nginx HTTPS reverse-proxy template |
| `deploy/apache-afteru.conf` | Apache HTTPS reverse-proxy template |

## Requirements

- Node.js 20 or newer
- npm workspaces
- Existing `storage/` data from the current platform
- HTTPS in front of the Node server for production
- `ffmpeg` required for voice streaming/transcoding

## Storage

All runtime data remains under `CHAT_STORAGE_DIR`, or `storage/` in the repository root when the variable is not set.

Important paths:

| Path | Contents |
|---|---|
| `users.json` | Users, password hashes, public keys, encrypted private keys |
| `groups.json` | Group metadata and memberships |
| `messages/` | Chat thread files |
| `recent/` | Recent conversation lists |
| `read/` | Last-read markers |
| `voices/` | Voice message files and streamable voice assets |
| `uploads/` | User-uploaded media |
| `sessions/` | Node session files |
| `server_fallback.key` | Server fallback encryption key when env key is not configured |

Back up this directory before cutover. Do not expose it directly through the web server.

## Production frontend switch

The administrator settings page contains a global radio control for `React / TypeScript` and `PHP old backup`. `storage/.afteru-react-enabled` selects the React interface. The separate `storage/.afteru-node-proxy-enabled` marker is created only after Node passes readiness and is the marker checked by Apache/Nginx. If the host prevents PHP from launching background processes, React still runs through the PHP-compatible migration bridge instead of rejecting the switch or sending users to an unavailable proxy.

The same operation is available from the project root:

```bash
npm run frontend:react
npm run frontend:php
```

## Environment

| Variable | Description |
|---|---|
| `HOST` | Bind host for the Node server. Default: `127.0.0.1` |
| `PORT` | Bind port for the Node server. Default: `3000` |
| `AFTERU_PUBLIC_ORIGIN` | Optional public HTTPS origin override. Production default: `https://afteru.ir` |
| `AFTERU_TRUST_PROXY` | Optional proxy-trust override. Enabled by default in production for Nginx/Apache/Cloudflare forwarded HTTPS headers |
| `AFTERU_SECURE_COOKIES` | `auto`, `always`, or `never`. Use `auto` behind a trusted HTTPS proxy, `always` for strict production |
| `AFTERU_BODY_LIMIT_BYTES` | Maximum request body size. Default: 256 MiB, needed for voice/media uploads |
| `CHAT_STORAGE_DIR` | Optional storage override; default is the same repository `storage/` used by PHP |
| `AFTERU_LEGACY_STORAGE_DIR` | Optional PHP storage override used to verify both stacks resolve the same physical directory |
| `AFTERU_USER_STORAGE_MODE` | Optional user-store override: `json` (default), `db`, or `hybrid` |
| `AFTERU_DB_HOST`, `AFTERU_DB_PORT`, `AFTERU_DB_NAME`, `AFTERU_DB_USER`, `AFTERU_DB_PASSWORD`, `AFTERU_DB_TABLE` | Existing MariaDB connection/schema used for `db` or `hybrid` mode. Readiness requires parity with `users.json`. |
| `AFTERU_WRITER_INSTANCES` | Defaults to `1` and must remain `1` for file-backed production. |
| `CHAT_ENCRYPTION_KEY` | Production server fallback encryption key |
| `CHAT_ENCRYPTION_KEY_FILE` | File containing the fallback encryption key |
| `CHAT_FFMPEG_BIN` | ffmpeg binary path. Default: `ffmpeg` |
| `LEGACY_WEB_BASE_URL` | Optional legacy/PHP base URL for fallback links during migration |
| `AFTERU_REQUIRE_READY_ON_START` | Defaults to enabled for `npm start`; set to `0` only for diagnostics |
| `AFTERU_ENV_FILE` | Optional release-gate-only path to an override file |
| `AFTERU_MAINTENANCE_DISABLED` | Set to `1` to disable background cleanup loops |
| `AFTERU_MAINTENANCE_INTERVAL_MS` | Default maintenance loop interval |
| `AFTERU_UPLOAD_CLEANUP_INTERVAL_SECONDS` | Expired upload cleanup interval |
| `AFTERU_CHAT_CLEANUP_INTERVAL_SECONDS` | Old chat retention cleanup interval |
| `AFTERU_CALL_MEDIA_CLEANUP_INTERVAL_SECONDS` | Stale call media cleanup interval |

## Deployment Checklist

1. Back up the current production storage directory.
2. Confirm the PHP user-storage mode. JSON needs no configuration; for `db`/`hybrid`, provide the existing MariaDB settings and require JSON/DB parity.
3. Install dependencies with `npm install`.
4. Build everything with `npm run build`.
5. Run `npm run audit:storage` from the existing project root to scan users, groups, thread files, and media references.
6. Run `npm run smoke:production` to boot the built server and check production routes.
7. Run `npm run preflight`.
8. Run `npm run release:gate`.
9. Fix every `BLOCKER` printed by preflight, storage audit, or release gate.
10. Install `deploy/afteru.service` and the Nginx or Apache proxy template, changing `/var/www/afteru` only if the current PHP root differs.
11. Start Node; production readiness is enabled by default.
12. Point the reverse proxy to the Node server.
13. Run `AFTERU_PRODUCTION_URL=https://afteru.ir npm run check:production-url`.
14. Complete `deploy/PRODUCTION_ACCEPTANCE.md` before disabling PHP.

Uploading the built files does not start a Node process. On a Linux server using
systemd, the following installs and starts the persistent service after the build:

```bash
sudo bash deploy/install-afteru-service.sh
```

The installer defaults to the Unix owner/group of the existing `storage/`
directory. If PHP-FPM runs under a different identity, pass it explicitly, for
example `sudo bash deploy/install-afteru-service.sh www-data www-data`.

## Legacy PHP

The old PHP app is still present for reference and emergency rollback while migration is ongoing. Once the TypeScript/React version is fully accepted in production, keep a storage backup, remove public PHP routing, and let the Node server own the production routes.
