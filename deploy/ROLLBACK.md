# Afteru Rollback Runbook

Rollback keeps the existing storage backup and returns traffic to the PHP deployment.

## Immediate Rollback

1. Stop Node:

```bash
sudo systemctl stop afteru
```

2. Restore the previous Nginx/Apache config that served PHP.
3. Test web server config:

```bash
sudo nginx -t
```

4. Reload web server:

```bash
sudo systemctl reload nginx
```

5. Verify PHP routes:

```bash
curl -I https://afteru.ir/index.php
curl -I https://afteru.ir/home.php
curl -I https://afteru.ir/chat.php
curl -I https://afteru.ir/settings.php
```

## Storage Rollback

Use this only if the Node version wrote bad data and the issue cannot be corrected in-place.

1. Stop all writers: Node, PHP-FPM, and background workers.
2. Move the current storage aside with a timestamp.
3. Restore the pre-cutover storage backup.
4. Start PHP-FPM/web server.
5. Verify login, recent chats, and chat send.

## After Rollback

1. Save Node logs:

```bash
journalctl -u afteru --since "2 hours ago" > afteru-rollback-node.log
```

2. Do not delete the failed storage snapshot until the bug is understood.
3. Re-run `npm run audit:storage` against the failed snapshot before the next cutover attempt.
