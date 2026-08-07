# PHP to Node/React Migration Audit

Audit date: 2026-08-07

## Decision

Do not switch production traffic yet. The legacy PHP application must remain the production entrypoint until every blocker below is closed and the production storage/database are tested through the full acceptance matrix.

## Verified

- Shared, backend, and frontend production builds complete.
- TypeScript type checks complete.
- The built Node server serves the React shell, PWA files, legacy crypto asset, clean routes, and PHP-route redirects.
- The React shell now loads the compatibility crypto runtime before the application bundle.
- The React auth flow now preserves the just-entered password in the existing short-lived compatibility mechanism so the user's private key can be unlocked or created after navigation.
- The PHP implementation and all PHP source files remain in place.
- Public production still serves the PHP application; `/ready` is not currently routed to Node.

## Release Blockers

### 1. Production user database is unsupported

The PHP user repository supports `json`, `db`, and `hybrid`. The Node implementation currently reads and writes only `storage/users.json` in authentication, key storage, chat lookups, settings, profile/password changes, registration, and account deletion.

Cutting over a MariaDB/hybrid production would create split-brain user state: Node mutations would update JSON while PHP rollback would continue reading MariaDB. The readiness gate now refuses `db` and `hybrid`, and requires `AFTERU_USER_STORAGE_MODE` to be declared explicitly.

Required resolution:

1. Implement a Node user repository compatible with the existing `afteru_users` schema.
2. Preserve the PHP dual-write/rollback semantics, or formally choose a single source of truth with a tested migration.
3. Test registration, login, key updates, profile/password changes, self deletion, and admin deletion against a disposable copy of the production database.

### 2. Production flat-file snapshot is incomplete in this checkout

The storage audit found 822 user records but no `messages/`, `recent/`, or `groups.json`. It also found missing profile files referenced by user records. This checkout cannot validate historical messages, recents, groups, media, encryption, calls, or deletion behavior.

Required resolution:

1. Take a consistent, read-only production snapshot containing the entire storage tree.
2. Run `npm run audit:storage`, `npm run preflight`, and parity diagnostics against that snapshot.
3. Do not manufacture empty directories to make the gate pass.

### 3. Persistent login/session parity is incomplete

PHP supports `afteru_remember` tokens, rotates them, restores sessions, and clears them on logout. Node currently creates only `PHPSESSID`; it neither restores nor rotates existing remember tokens. Users relying on “stay logged in” can be logged out during cutover, and rollback/session behavior has not been proven.

Required resolution: implement and test byte-compatible remember-token restore, rotation, expiry, logout, and PHP-to-Node/Node-to-PHP rollback behavior.

### 4. Authentication/CSRF parity is incomplete

The PHP auth page establishes an anonymous session and validates its login CSRF token. The Node auth submission currently does not validate a CSRF token, and the dedicated Node logout route does not validate the token sent by React.

Required resolution: add anonymous-session issuance plus auth/logout CSRF validation, then test rejected missing/invalid tokens.

### 5. Notification settings parity is incomplete

PHP exposes notification disable/unsubscribe behavior. The React settings UI does not offer the same enabled/disabled toggle, and the Node legacy API bridge does not implement `push_unsubscribe`.

Required resolution: implement unsubscribe storage mutation, expose the React toggle, and test browser/PWA/native flows.

### 6. Functional and device acceptance is incomplete

The automated smoke test checks route/status/header availability. It does not prove encrypted send/decrypt, concurrent flat-file writes, group membership mutations, media retention, long iPhone voice playback, calls, push delivery, PWA upgrade, or account deletion.

Required resolution: complete every row in `deploy/PRODUCTION_ACCEPTANCE.md` against a staging clone, including two-user and real-device tests.

### 7. Production security parity needs review

The PHP deployment currently sends a stricter CSP and additional browser isolation headers. The Node application exposes detailed readiness/diagnostic payloads containing internal paths unless protected by the reverse proxy.

Required resolution: match the production security headers and restrict detailed readiness/diagnostics to local/admin access before exposing Node publicly.

## Current Gate Result

- Build: PASS
- Typecheck: PASS
- Storage audit: FAIL (`messages/` missing; referenced media missing)
- Production preflight: FAIL (`messages/`, `recent/`, storage integrity; explicit user-store declaration when absent)
- Local HTTP route checks: static/HTML/redirect checks PASS; overall smoke FAIL because readiness correctly reports the incomplete storage
- External Node production check: not applicable; production still routes to PHP

## Cutover Rule

Traffic may switch only after:

1. all automated gates pass against the real production storage mode and a complete storage snapshot;
2. the acceptance matrix is signed off on staging;
3. a fresh storage/database backup exists;
4. Node starts with `AFTERU_REQUIRE_READY_ON_START=1`;
5. rollback to untouched PHP has been rehearsed.
