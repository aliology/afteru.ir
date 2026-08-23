# PHP to Node/React Migration Audit

Audit date: 2026-08-21

## Decision

Do not switch production traffic from this checkout yet. The application code now clears the identified automated compatibility gates, but the checked-in storage copy is not a complete production snapshot and no production MariaDB/staging/device acceptance result is available here. PHP remains the active, untouched rollback version.

## Closed Code-Level Gaps

- Node supports the PHP `json`, `db`, and `hybrid` user modes using the existing `afteru_users` schema. DB/hybrid startup fails unless MariaDB and `users.json` are in parity, and mutations keep the JSON rollback mirror synchronized.
- Node and PHP use the same storage contract and in-place directory. With no environment overrides both resolve `<project>/storage`; if either path is overridden, production readiness still requires the Node and declared PHP roots to resolve to the same physical directory.
- The service template runs Node as the PHP-FPM Unix identity and grants writes to the existing PHP storage path, so files created after cutover remain readable by the untouched PHP rollback.
- Both admin settings implementations expose a global React/PHP radio. `storage/.afteru-react-enabled` selects the interface, while Apache/Nginx reads the separate `storage/.afteru-node-proxy-enabled` marker. The proxy marker is written only after Node `/ready` is healthy; otherwise the React interface uses the PHP-compatible bridge without exposing a dead Node upstream.
- Anonymous PHP-compatible sessions, auth/logout CSRF checks, `afteru_remember` issuance, restoration, rotation, expiry, and logout clearing are implemented.
- Password and derived authentication hashes verify both legacy bcrypt and PHP Argon2id; new Node registrations/password changes use PHP's Argon2id parameter profile.
- React loads the legacy crypto compatibility runtime before rendering and preserves the just-entered password only through the existing short-lived handoff.
- Notification disable/unsubscribe exists in React and removes the authenticated browser subscription and queued events.
- Group administration now includes avatar upload/update with content-signature validation, atomic metadata replacement, previous-avatar cleanup, and React controls matching the PHP page.
- Legacy `/api` and `/api.php` multipart requests are parsed before dispatch, so already-open PHP/service-worker clients can continue sending attachments and audio/video call chunks during the cutover.
- Image/profile/group-avatar uploads are validated from their actual file signatures instead of trusting the browser-provided MIME type.
- Detailed diagnostics require an authenticated settings administrator. Public health/readiness payloads do not expose filesystem paths or internal failure details.
- Node sends the stricter CSP, frame, referrer, permissions, and cross-origin headers used for the replacement surface.
- Read-modify-write mutations are serialized within the Node process. Read-state and voice-seen updates re-read under the lock. Readiness requires `AFTERU_WRITER_INSTANCES=1`; clustered/multi-replica operation remains intentionally unsupported while storage is file-backed.
- The PHP fallback and Node server now take database credentials from environment variables. No current source file contains the removed database password.
- The automated behavior check covers the React shell/security headers, anonymous session issuance, CSRF rejection, bcrypt/Argon2 login, persistent-session restoration/rotation, direct and group messages, image/video/PDF/audio/voice upload and recipient streaming, invalid-image rejection, edit/reaction/delete, concurrent sends, group creation/rename/avatar/member/leave/delete lifecycles, audio/video call start/answer/media-stream/end, push subscribe/queue/ack/test/poll/unsubscribe, profile image/password update, the admin-only React/PHP switch in both directions, admin directory/video/storage/cleanup actions, logout, registration, concurrent registrations, admin deletion, and self-account deletion. It also exercises legacy search and multipart send/call routes.
- The production smoke test now verifies that the served service worker contains the exact hashed React JavaScript/CSS assets and a build-specific cache version, preventing installed/offline clients from receiving a new HTML shell without its matching bundle.
- Maintenance starts only after the startup readiness gate and listening socket succeed. Production smoke and external checks now require `/ready` HTTP 200 with `ok=true`.
- Readiness validates the shared PHP-compatible storage root, production runtime, startup gating, public origin/proxy cookie safety, FFmpeg, storage integrity, and exactly one file writer.
- Production dependencies report zero known vulnerabilities with `npm audit --omit=dev` (verified again on 2026-08-21).

## Remaining Release Blockers

### 1. The storage copy in this checkout is incomplete

The current audit finds 822 valid users, but no `messages/`, `recent/`, or `groups.json`, and 35 referenced profile images are absent. It therefore cannot prove historical messages, groups, recents, media, calls, or deletion behavior. Missing referenced media is a blocking integrity error because the React replacement must render the same user data as PHP.

Required on the server or a consistent staging clone:

1. Run the Node build from the existing PHP project root so both stacks use its complete `storage/` tree automatically. Only when storage lives elsewhere, point both `CHAT_STORAGE_DIR` and `AFTERU_LEGACY_STORAGE_DIR` at that same existing directory; never copy it into an empty replacement.
2. Run `npm run audit:storage` and resolve every blocker.
3. Run `npm run preflight`. Its no-env defaults use JSON users, `storage/server_fallback.key`, and one writer; provide overrides only if the live PHP installation actually uses DB/hybrid users or an external key.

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
- Synthetic production startup/smoke: PASS (including readiness, security headers, legacy redirects, static assets, and PWA asset pre-cache)
- Production dependency audit: PASS (zero known production vulnerabilities)
- Storage audit on checked-in copy: FAIL (missing storage tree and referenced profiles)
- Production preflight on checked-in copy: FAIL (`messages/`, `recent/`, `groups.json`, storage integrity, and no FFmpeg at the configured local path)
- External Node production check: FAIL as expected on 2026-08-21; the public site still redirects protected PHP routes and is not serving the Node readiness endpoints

## Cutover Rule

Traffic may switch only after:

1. `AFTERU_RUN_SMOKE=1 npm run release:gate` passes against the real production storage mode and complete storage tree;
2. the MariaDB/JSON parity check passes when mode is `db` or `hybrid`;
3. the acceptance matrix is signed off on staging;
4. the exposed database credential is rotated and a fresh storage/database backup exists;
5. Node starts through the production entrypoint (which enables startup readiness by default) and `/ready` returns `200`;
6. rollback to the untouched PHP application has been rehearsed.
7. `npm run frontend:react` (or the admin radio) selects React after all earlier checks pass.
