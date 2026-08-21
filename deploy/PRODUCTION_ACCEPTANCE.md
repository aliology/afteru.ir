# Afteru Production Acceptance Matrix

This is the final signoff checklist for replacing the PHP application with the TypeScript backend and React frontend.

## Automated Gates

Run this first:

```bash
npm run release:gate
```

Optional full gate after Node can bind a local port and the public URL is routed:

```bash
AFTERU_RUN_SMOKE=1 \
AFTERU_PRODUCTION_URL=https://afteru.ir \
npm run release:gate
```

Every automated gate must pass before production traffic is accepted:

| Gate | Command | Required Result |
|---|---|---|
| Build | `npm run build` | Pass |
| Typecheck | `npm run check` | Pass |
| Migration behavior | `npm run verify:migration` | Pass, including auth, direct/group chat, media/voice transport, calls, settings, account deletion, and concurrent writes |
| Synthetic production smoke | `npm run smoke:fixture` | Pass; this validates startup/routes/PWA packaging but does not replace the real storage preflight |
| Production dependency audit | `npm audit --omit=dev` | Zero vulnerabilities |
| Storage audit | `npm run audit:storage` | Pass, or only accepted warnings |
| Preflight | `npm run preflight` | Pass |
| Local production smoke | `AFTERU_RUN_SMOKE=1 npm run release:gate` | Pass |
| External URL check | `AFTERU_PRODUCTION_URL=https://afteru.ir npm run check:production-url` | Pass |

## Feature Parity

Each row must be tested on the Node/React version before PHP is disabled.

| Area | Acceptance |
|---|---|
| Auth | Login with legacy bcrypt and PHP Argon2id accounts, registration, stay logged in, logout, invalid password rate limit |
| Session/CSRF | State-changing actions fail without a valid session/CSRF token |
| Recent chats | Direct and group threads load, unread/reaction badges update, search/create group works |
| Direct chat | Send/receive encrypted text, replies, edit own message, delete/hide for self, reactions |
| Group chat | Send/receive messages, update group name/avatar, add members, remove members, leave group, delete group as admin |
| Media | Image, video, PDF, audio upload/download/render with expiry handling |
| Voice | Record, send, play long voice messages on desktop/Android/iPhone, replay without empty audio, delete-after-play behavior |
| Calls | Start, answer, decline, end audio/video call; call notifications and media chunk cleanup |
| Notifications | Browser permission, push subscription, test notification, hidden-tab notification, notification click routing |
| PWA | Installable manifest, service worker update, build-specific old cache eviction, matching React JS/CSS pre-cache, offline shell fallback |
| Settings | Profile image/name, password change with crypto rewrap, self account deletion |
| Admin settings | Global React/PHP radio switch in both versions, user directory search, batched admin user deletion, video upload allowlist, global video toggle, storage status, old-message cleanup |
| Compatibility | `/api`, `/api.php`, `/home.php`, `/chat.php`, `/settings.php`, old service worker clients |
| Production ops | `/health`, `/ready`, systemd restart, graceful shutdown, reverse-proxy upload limits |

## Known Release Blockers

Production is not accepted while any of these are true:

1. `npm run preflight` reports a `BLOCKER`.
2. `npm run audit:storage` reports an unaccepted `BLOCKER`.
3. `/ready` returns anything other than `200` on the production server.
4. Long voice messages fail on iPhone.
5. Admin user deletion or self deletion leaves a user record behind.
6. Installed PWA keeps loading stale PHP pages after reload/update.
7. Rollback path has not been kept available for the first production window.
8. The admin production-version radio cannot switch React → PHP → React without changing the shared storage path.

## Final Signoff

Record the exact values before disabling PHP:

| Item | Value |
|---|---|
| Git commit/hash |  |
| Storage backup path |  |
| Shared storage path (`<project>/storage`) |  |
| `AFTERU_PUBLIC_ORIGIN` |  |
| `AFTERU_USER_STORAGE_MODE` and DB parity |  |
| `AFTERU_WRITER_INSTANCES=1` verified |  |
| `npm run release:gate` result |  |
| `/ready` result |  |
| Production frontend mode (`react` expected) |  |
| Manual parity tester |  |
| Cutover time |  |
| Rollback owner |  |
