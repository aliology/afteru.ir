# PHP to Node/React Migration Audit

Audit date: 2026-08-08

## Decision

Do not switch production traffic from this checkout yet. The application code now clears the identified automated compatibility gates, but the checked-in storage copy is not a complete production snapshot and no production MariaDB/staging/device acceptance result is available here. PHP remains the active, untouched rollback version.

## Closed Code-Level Gaps

- Node supports the PHP `json`, `db`, and `hybrid` user modes using the existing `afteru_users` schema. DB/hybrid startup fails unless MariaDB and `users.json` are in parity, and mutations keep the JSON rollback mirror synchronized.
- Anonymous PHP-compatible sessions, auth/logout CSRF checks, `afteru_remember` issuance, restoration, rotation, expiry, and logout clearing are implemented.
- Password and derived authentication hashes verify both legacy bcrypt and PHP Argon2id; new Node registrations/password changes use PHP's Argon2id parameter profile.
- React loads the legacy crypto compatibility runtime before rendering and preserves the just-entered password only through the existing short-lived handoff.
- Notification disable/unsubscribe exists in React and removes the authenticated browser subscription and queued events.
- Detailed diagnostics require an authenticated settings administrator. Public health/readiness payloads do not expose filesystem paths or internal failure details.
- Node sends the stricter CSP, frame, referrer, permissions, and cross-origin headers used for the replacement surface.
- Read-modify-write mutations are serialized within the Node process. Read-state and voice-seen updates re-read under the lock. Readiness requires `AFTERU_WRITER_INSTANCES=1`; clustered/multi-replica operation remains intentionally unsupported while storage is file-backed.
- The PHP fallback and Node server now take database credentials from environment variables. No current source file contains the removed database password.
- The automated behavior check covers the React shell/security headers, anonymous session issuance, CSRF rejection, bcrypt/Argon2 login, persistent-session restoration/rotation, direct and group messages, image/PDF/audio/voice upload and recipient streaming, edit/reaction/delete, concurrent sends, group creation/rename, call start/answer/end, profile update, notification unsubscribe, logout, registration, concurrent registrations, and self-account deletion.
- Maintenance starts only after the startup readiness gate and listening socket succeed. Production smoke and external checks now require `/ready` HTTP 200 with `ok=true`.
- Readiness blocks non-production runtime, implicit storage, disabled startup gating, missing public origin/proxy cookie safety, missing FFmpeg, or more than one file writer.
- Production dependencies report zero known vulnerabilities with `npm audit --omit=dev`.

## Remaining Release Blockers

### 1. The storage copy in this checkout is incomplete

The current audit finds 822 valid users, but no `messages/`, `recent/`, or `groups.json`, and 35 referenced profile images are absent. It therefore cannot prove historical messages, groups, recents, media, calls, or deletion behavior. Missing referenced media is a blocking integrity error because the React replacement must render the same user data as PHP.

Required on the server or a consistent staging clone:

1. Point `CHAT_STORAGE_DIR` at the complete production storage tree; do not create empty placeholders.
2. Run `npm run audit:storage` and resolve every blocker.
3. Run `npm run preflight` with the real user-storage mode, encryption key, and `AFTERU_WRITER_INSTANCES=1`.

### 2. Production DB/rollback parity has not been exercised here

The adapter and readiness checks compile and are fail-closed, but this workspace has no production MariaDB connection. Before cutover, configure the real `AFTERU_DB_*` values when mode is `db` or `hybrid`, verify exact JSON/DB parity, and test registration, key update, profile/password update, self deletion, and admin deletion against a disposable production clone. The same environment values must be available to PHP-FPM for rollback.

The database password that was previously present in source must also be rotated before production deployment because removing it from the current file does not remove it from Git history or any earlier copies.

### 3. Staging and real-device acceptance is not signed off

Automated checks cannot establish visual parity, real push delivery, browser media permissions, or iPhone long-voice playback. Complete every row in `deploy/PRODUCTION_ACCEPTANCE.md` using two test users and the supported desktop/Android/iPhone devices.

### 4. This workspace has no production deployment access

The replacement Nginx and systemd files are prepared, but no server/SSH deployment target is configured in this workspace. Traffic must not be changed until the server-side gate returns green, FFmpeg is installed at the configured path, and a fresh backup exists.

## Current Gate Result

- Build: PASS
- Typecheck: PASS
- Migration behavior: PASS
- Production dependency audit: PASS (zero known production vulnerabilities)
- Storage audit on checked-in copy: FAIL (missing storage tree and referenced profiles)
- Production preflight on checked-in copy: FAIL (`messages/`, `recent/`, `groups.json`, storage integrity, and no FFmpeg at the configured local path)
- External Node production check: FAIL as expected; the public site still redirects protected PHP routes and is not serving the Node readiness endpoints

## Cutover Rule

Traffic may switch only after:

1. `AFTERU_RUN_SMOKE=1 npm run release:gate` passes against the real production storage mode and complete storage tree;
2. the MariaDB/JSON parity check passes when mode is `db` or `hybrid`;
3. the acceptance matrix is signed off on staging;
4. the exposed database credential is rotated and a fresh storage/database backup exists;
5. Node starts with `AFTERU_REQUIRE_READY_ON_START=1` and `/ready` returns `200`;
6. rollback to the untouched PHP application has been rehearsed.
