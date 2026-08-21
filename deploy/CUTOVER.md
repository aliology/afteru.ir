# Afteru PHP to Node Cutover Runbook

This runbook installs the TypeScript backend and React frontend in the existing PHP project root. PHP and Node therefore use the same `<project>/storage` directory automatically; no env file or data copy is required for the normal JSON deployment.

## Before The Window

1. Pick a short maintenance window.
2. Back up the production storage directory.
3. Save an exact copy of the currently enabled PHP web-server configuration and record the PHP-FPM service name. Do not remove the PHP application or its configuration.
4. Deploy/build the Node application inside the existing PHP project root (shown as `/var/www/afteru` in the templates). Keep every PHP file and the existing `storage/` directory untouched as the rollback copy.
5. Do not create an env file for the normal JSON deployment. PHP and Node both default to `<project>/storage`, JSON user mode, the existing `storage/server_fallback.key`, one writer, and FFmpeg from `PATH`.
6. Only if PHP is actually configured for `db` or `hybrid`, provide the existing `AFTERU_DB_*` values through the service manager or an optional protected environment file and require the DB/JSON parity check to pass.
7. Do not use Node cluster mode, PM2 multi-instance mode, or multiple application replicas while storage is file-backed.
8. Do not generate or replace `storage/server_fallback.key`.
9. Install FFmpeg so `ffmpeg` is available in `PATH`, or optionally override its binary path with `CHAT_FFMPEG_BIN`.
10. Edit `deploy/afteru.service` so `User`, `Group`, and `ReadWritePaths` match the PHP-FPM pool user/group and the existing PHP storage directory, then install it. This keeps all files readable by the PHP rollback.
11. Prepare either `deploy/nginx-afteru.conf` or `deploy/apache-afteru.conf`, matching the web server already used by PHP, but do not switch traffic yet.

## Pre-Cutover Commands

Run these on the server:

```bash
cd /var/www/afteru
npm ci
AFTERU_RUN_SMOKE=1 npm run release:gate
```

Fix every blocker before continuing. Warnings can be accepted only if they are understood and documented.

For a code/package smoke test that uses isolated generated storage (never as a substitute for the real gate), run:

```bash
npm run smoke:fixture
```

## Start Node

Uploading or extracting the code does not start the Node backend. The checked-in
service template can be installed manually as described below, or the installer
can detect the current project path, Node binary, and storage owner and do it:

```bash
sudo bash deploy/install-afteru-service.sh
```

If the PHP-FPM identity differs from the owner of `storage/`, pass it explicitly,
for example `sudo bash deploy/install-afteru-service.sh www-data www-data`.

For a manual installation of the service template, run:

```bash
sudo systemctl daemon-reload
sudo systemctl enable afteru
sudo systemctl start afteru
sudo systemctl status afteru --no-pager
curl -i http://127.0.0.1:3000/ready
```

`/ready` must return `200` before React mode is selected. Keep Node running even when PHP mode is selected; this makes the admin radio switch immediate in either direction.

## Switch Traffic

1. Enable the prepared config for the web server already serving PHP: `deploy/nginx-afteru.conf` or `deploy/apache-afteru.conf`.
2. Test that web-server configuration:

```bash
# Nginx
sudo nginx -t

# Apache (use this instead when Apache serves PHP)
sudo apachectl configtest
```

3. Reload that web server:

```bash
# Nginx
sudo systemctl reload nginx

# Apache (use this instead when Apache serves PHP)
sudo systemctl reload apache2
```

4. Select React/TypeScript as the production version. This creates the same marker used by the admin settings radio:

```bash
npm run frontend:react
```

5. Run the external production URL check:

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
10. In admin settings, switch to PHP and back to React with the production-version radio; confirm the next page request follows the selected version.

## Monitoring During First Hour

Watch:

```bash
journalctl -u afteru -f
curl -s https://afteru.ir/health
curl -s https://afteru.ir/ready
```

Keep the PHP deployment untouched until the first production pass is accepted.
