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

Start the production server only with the fail-closed production settings:

```bash
NODE_ENV=production \
HOST=127.0.0.1 \
PORT=3000 \
CHAT_STORAGE_DIR=/absolute/path/to/storage \
CHAT_ENCRYPTION_KEY_FILE=/absolute/path/to/server_fallback.key \
CHAT_FFMPEG_BIN=/usr/bin/ffmpeg \
AFTERU_USER_STORAGE_MODE=json \
AFTERU_WRITER_INSTANCES=1 \
AFTERU_PUBLIC_ORIGIN=https://afteru.ir \
AFTERU_TRUST_PROXY=1 \
AFTERU_SECURE_COOKIES=auto \
AFTERU_REQUIRE_READY_ON_START=1 \
npm start
```

Deployment templates are included under `deploy/`:

| File | Purpose |
|---|---|
| `deploy/CUTOVER.md` | Step-by-step PHP to Node cutover runbook |
| `deploy/PRODUCTION_ACCEPTANCE.md` | Final automated and manual parity signoff matrix |
| `deploy/ROLLBACK.md` | Emergency rollback runbook |
| `deploy/afteru.env.example` | Production environment template for `/etc/afteru/afteru.env` |
| `deploy/afteru.service` | systemd service template for the Node server |
| `deploy/nginx-afteru.conf` | Nginx HTTPS reverse-proxy template |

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

## Environment

| Variable | Description |
|---|---|
| `HOST` | Bind host for the Node server. Default: `127.0.0.1` |
| `PORT` | Bind port for the Node server. Default: `3000` |
| `AFTERU_PUBLIC_ORIGIN` | Public HTTPS origin, for example `https://afteru.ir` |
| `AFTERU_TRUST_PROXY` | Set to `1` when Node runs behind Nginx/Apache/Cloudflare and receives forwarded HTTPS headers |
| `AFTERU_SECURE_COOKIES` | `auto`, `always`, or `never`. Use `auto` behind a trusted HTTPS proxy, `always` for strict production |
| `AFTERU_BODY_LIMIT_BYTES` | Maximum request body size. Default: 256 MiB, needed for voice/media uploads |
| `CHAT_STORAGE_DIR` | Absolute path to the storage directory |
| `AFTERU_USER_STORAGE_MODE` | Required cutover declaration matching PHP: `json`, `db`, or `hybrid` |
| `AFTERU_DB_HOST`, `AFTERU_DB_PORT`, `AFTERU_DB_NAME`, `AFTERU_DB_USER`, `AFTERU_DB_PASSWORD`, `AFTERU_DB_TABLE` | Existing MariaDB connection/schema used for `db` or `hybrid` mode. Readiness requires parity with `users.json`. |
| `AFTERU_WRITER_INSTANCES` | Must be `1` for file-backed production. The mutation lock is process-local, so clustering or multiple replicas is unsafe. |
| `CHAT_ENCRYPTION_KEY` | Production server fallback encryption key |
| `CHAT_ENCRYPTION_KEY_FILE` | File containing the fallback encryption key |
| `CHAT_FFMPEG_BIN` | ffmpeg binary path. Default: `ffmpeg` |
| `LEGACY_WEB_BASE_URL` | Optional legacy/PHP base URL for fallback links during migration |
| `AFTERU_REQUIRE_READY_ON_START` | Set to `1` to fail startup when `/ready` would fail |
| `AFTERU_ENV_FILE` | Release-gate-only path to the production environment file, normally `/etc/afteru/afteru.env` |
| `AFTERU_MAINTENANCE_DISABLED` | Set to `1` to disable background cleanup loops |
| `AFTERU_MAINTENANCE_INTERVAL_MS` | Default maintenance loop interval |
| `AFTERU_UPLOAD_CLEANUP_INTERVAL_SECONDS` | Expired upload cleanup interval |
| `AFTERU_CHAT_CLEANUP_INTERVAL_SECONDS` | Old chat retention cleanup interval |
| `AFTERU_CALL_MEDIA_CLEANUP_INTERVAL_SECONDS` | Stale call media cleanup interval |

## Deployment Checklist

1. Back up the current production storage directory.
2. Confirm the PHP user-storage mode and configure the matching Node environment. For `db`/`hybrid`, readiness must confirm MariaDB and `users.json` parity.
3. Install dependencies with `npm install`.
4. Build everything with `npm run build`.
5. Run `CHAT_STORAGE_DIR=/absolute/path/to/storage npm run audit:storage` to scan users, groups, thread files, and media references.
6. Run `npm run smoke:production` to boot the built server and check production routes.
7. Run `CHAT_STORAGE_DIR=/absolute/path/to/storage npm run preflight`.
8. Run `CHAT_STORAGE_DIR=/absolute/path/to/storage npm run release:gate`.
9. Fix every `BLOCKER` printed by preflight, storage audit, or release gate.
10. Install and edit `deploy/afteru.env.example`, `deploy/afteru.service`, and `deploy/nginx-afteru.conf` for the server paths/domain.
11. Start Node with `AFTERU_REQUIRE_READY_ON_START=1`.
12. Point the reverse proxy to the Node server.
13. Run `AFTERU_PRODUCTION_URL=https://afteru.ir npm run check:production-url`.
14. Complete `deploy/PRODUCTION_ACCEPTANCE.md` before disabling PHP.

## Legacy PHP

The old PHP app is still present for reference and emergency rollback while migration is ongoing. Once the TypeScript/React version is fully accepted in production, keep a storage backup, remove public PHP routing, and let the Node server own the production routes.
