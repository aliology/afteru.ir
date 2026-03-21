# Simple PHP Chat

A lightweight, self-hosted one-on-one chat application written in plain PHP with browser-side message encryption. The server stores ciphertext, encrypted private keys, and public keys, and it can fall back to server-side encrypted storage until a recipient has created their browser key.

## Features

- One-on-one private messaging between registered users
- Browser-side encryption for message bodies using Web Crypto
- Per-user public/private key pairs with password-encrypted private keys
- Automatic fallback to server-side encrypted storage until the recipient activates browser keys
- In-app settings page for updating display name and password
- CSRF protection on all state-changing requests
- Rate-limited login to prevent brute-force attacks
- Session-secured with HttpOnly, SameSite=Strict cookies
- No database required — file-based storage
- RTL (Persian/Farsi) UI out of the box

## Requirements

- PHP 7.4 or higher
- A modern browser with Web Crypto support
- Apache web server with `.htaccess` support enabled (`AllowOverride All`)  
  *(or configure equivalent deny rules in Nginx — see below)*

## Installation

1. **Upload** all files to your web server's document root (or a subdirectory).

2. **Verify permissions** on the `storage/` directory. It must be writable by the web server process:
   ```
   chmod 700 storage/
   ```

3. Open the app in a browser. The first time you enter an email and password, an account is created automatically.

4. On first successful login, the browser generates the user's encryption key pair. The private key is encrypted locally with the account password before it is uploaded to the server.

## Third-party assets

The current UI loads these assets from third-party CDNs at runtime:

- Google Fonts (`Vazirmatn`)
- jsDelivr (`particles.js`)

If you do not want browsers to contact third-party services, self-host these assets locally before deployment.

## Storage

All data is stored under `storage/`:

| Path | Contents |
|---|---|
| `storage/users.json` | Registered users, bcrypt-hashed passwords, public keys, and password-encrypted private keys |
| `storage/messages/` | Message files containing either browser-encrypted envelopes or server-encrypted fallback messages |
| `storage/recent/` | Recent conversation lists per user |
| `storage/read/` | Last-read timestamps for unread badges |
| `storage/ratelimits/` | Login rate-limit counters |
| `storage/server_fallback.key` | Auto-generated server key for fallback message encryption (ignored by Git) |

The `storage/.htaccess` file blocks direct HTTP access to this directory on Apache. **Back up and never expose the storage directory publicly.**

## Nginx configuration

If you use Nginx, add this block to your server config to deny access to the storage directory (`.htaccess` is Apache-only):

```nginx
location ^~ /storage/ {
    deny all;
    return 403;
}
```

## Configuration reference

| Environment variable | Description |
|---|---|
| `CHAT_STORAGE_DIR` | Absolute path to the storage directory (default: `<app-root>/storage`) |

## Automated users backup

The app can create a ZIP backup of `storage/users.json` every 3 hours. Backup archives are written into the same directory as `users.json`, for example:

- `storage/users-backup-20260321-120000.zip`

There are two ways to trigger it:

1. Opportunistically from normal app traffic. `api.php` now checks whether a backup is due and creates it if needed.
2. From cron, which is more reliable when the site has low traffic.

Example cron entry:

```cron
0 */3 * * * /usr/bin/php /path/to/your/app/cron_users_backup.php >/dev/null 2>&1
```

The helper only backs up `users.json`, and it skips creating another ZIP until 3 hours have passed since the last successful backup.

## Security notes

- There is no email verification. Anyone who knows a user's email can register before them and claim the account. Only deploy this for a closed group of known users.
- There is no password recovery. Users must remember their password.
- Emails are still stored in plaintext in `storage/users.json`.
- Message bodies are encrypted in the browser whenever the recipient already has a public key.
- If the recipient has not created a browser key yet, messages are temporarily stored with server-side encryption so users can still chat immediately.
- User private keys are encrypted locally with the user's password before they are stored on the server.
- This design protects stored chat files from simple server-side file inspection, but it does **not** protect against a malicious server administrator who can change the JavaScript delivered to users or capture credentials during login.
- Always run this application over HTTPS. The `Strict-Transport-Security` header is set automatically when HTTPS is detected.

## License

MIT
