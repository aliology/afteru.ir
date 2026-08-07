# Afteru PHP to Node Cutover Runbook

This runbook assumes the TypeScript backend and React frontend are built from this repository, and the existing production storage directory is reused through `CHAT_STORAGE_DIR`.

## Before The Window

1. Pick a short maintenance window.
2. Back up the production storage directory.
3. Deploy the repository to `/opt/afteru`.
4. Copy `deploy/afteru.env.example` to `/etc/afteru/afteru.env` and edit every path/domain.
5. Set `AFTERU_USER_STORAGE_MODE` to the PHP production mode. Stop here if it is `db` or `hybrid`; those modes are not yet supported by the Node backend.
6. Put the server fallback key in `CHAT_ENCRYPTION_KEY_FILE`, or set `CHAT_ENCRYPTION_KEY`.
7. Install `deploy/afteru.service` as the systemd service.
8. Prepare the Nginx config from `deploy/nginx-afteru.conf`, but do not switch traffic yet.

## Pre-Cutover Commands

Run these on the server:

```bash
cd /opt/afteru
npm install
npm run build
CHAT_STORAGE_DIR=/var/lib/afteru/storage npm run audit:storage
CHAT_STORAGE_DIR=/var/lib/afteru/storage npm run preflight
AFTERU_SMOKE_PORT=3210 npm run smoke:production
```

Fix every blocker before continuing. Warnings can be accepted only if they are understood and documented.

## Start Node

```bash
sudo systemctl daemon-reload
sudo systemctl enable afteru
sudo systemctl start afteru
sudo systemctl status afteru --no-pager
curl -i http://127.0.0.1:3000/ready
```

`/ready` must return `200` before traffic is switched.

## Switch Traffic

1. Enable the Nginx config that proxies to Node.
2. Test Nginx:

```bash
sudo nginx -t
```

3. Reload Nginx:

```bash
sudo systemctl reload nginx
```

4. Run the external production URL check:

```bash
AFTERU_PRODUCTION_URL=https://afteru.ir npm run check:production-url
```

## Acceptance Checks

Verify these manually after the automated URL check:

1. Login and registration.
2. Recent chats load.
3. Direct chat send/receive.
4. Group chat send/receive and group member removal.
5. Image, video, PDF, audio, and voice message send/playback.
6. iPhone voice playback for a long message.
7. Notification permission, test push, and installed PWA update behavior.
8. Settings profile/password/account deletion.
9. Admin user directory, admin user deletion, video allowlist, storage status, and cleanup actions.

## Monitoring During First Hour

Watch:

```bash
journalctl -u afteru -f
curl -s https://afteru.ir/health
curl -s https://afteru.ir/ready
```

Keep the PHP deployment untouched until the first production pass is accepted.
