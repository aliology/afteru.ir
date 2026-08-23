<?php

define('APP_STORAGE_DIR', rtrim((string) (getenv('CHAT_STORAGE_DIR') ?: (__DIR__ . '/storage')), '/'));
define('APP_USERS_FILE', APP_STORAGE_DIR . '/users.json');
define('APP_GROUPS_FILE', APP_STORAGE_DIR . '/groups.json');
define('APP_SITE_FLAGS_FILE', APP_STORAGE_DIR . '/site-flags.json');
define('APP_VIDEO_UPLOAD_ALLOWED_EMAILS_FILE', APP_STORAGE_DIR . '/video-upload-allowed-emails.json');
define('APP_MESSAGE_MAX_LENGTH', 4000);
define('APP_NAME_MAX_LENGTH', 80);
define('APP_GROUP_NAME_MAX_LENGTH', 120);
define('APP_LOGIN_ATTEMPT_LIMIT', 8);
define('APP_LOGIN_ATTEMPT_WINDOW', 900);
define('APP_PASSWORD_MIN_LENGTH', 6);
define('APP_SESSION_LIFETIME', 2592000);
define('APP_REMEMBER_LOGIN_LIFETIME', 7776000);
define('APP_LOGIN_BRIDGE_LIFETIME', 600);
define('APP_REMEMBER_LOGIN_COOKIE', 'afteru_remember');
define('APP_SESSION_SAVE_PATH', APP_STORAGE_DIR . '/sessions');
define('APP_REMEMBER_TOKENS_FILE', APP_STORAGE_DIR . '/remember-tokens.json');
define('APP_PUSH_SUBSCRIPTIONS_FILE', APP_STORAGE_DIR . '/push-subscriptions.json');
define('APP_PUSH_VAPID_FILE', APP_STORAGE_DIR . '/push-vapid.json');
define('APP_PUSH_QUEUE_DIR', APP_STORAGE_DIR . '/push-queue');
define('APP_CHAT_VISIBILITY_DIR', APP_STORAGE_DIR . '/visibility');
define('APP_MEDIA_UPLOAD_RESOURCE_DIR', APP_STORAGE_DIR . '/media-upload-slots');
define('APP_UPLOAD_DIR', APP_STORAGE_DIR . '/uploads');
define('APP_VIDEO_DIR', APP_STORAGE_DIR . '/videos');
define('APP_PDF_DIR', APP_STORAGE_DIR . '/pdfs');
define('APP_AUDIO_DIR', APP_STORAGE_DIR . '/audios');
define('APP_PDF_UPLOAD_MAX_BYTES', 20971520); // 20 MB
define('APP_AUDIO_UPLOAD_MAX_BYTES', 20971520); // 20 MB
define('APP_PROFILE_IMAGE_DIR', APP_STORAGE_DIR . '/profiles');
define('APP_GROUP_IMAGE_DIR', APP_STORAGE_DIR . '/group-profiles');
define('APP_SITE_NOTICE_ADMIN_AVATAR_FILE', '4e2f08166937d9e2ae7afc9c34ac1174.jpg');
define('APP_VOICE_DIR', APP_STORAGE_DIR . '/voices');
define('APP_CALL_AUDIO_DIR', APP_STORAGE_DIR . '/call-audio');
define('APP_CALL_VIDEO_DIR', APP_STORAGE_DIR . '/call-video');
//define('APP_IMAGE_UPLOAD_MAX_BYTES', 5242880);
define('APP_IMAGE_UPLOAD_MAX_BYTES', 20971520);
//define('APP_VIDEO_UPLOAD_MAX_BYTES', 52428800);
define('APP_VIDEO_UPLOAD_MAX_BYTES', 209715200);
define('APP_ELEVATED_MEDIA_UPLOAD_MULTIPLIER', 5);
define('APP_PROFILE_IMAGE_MAX_BYTES', 3145728);
define('APP_IMAGE_TTL_SECONDS', 86400);
define('APP_VIDEO_TTL_SECONDS', 43200);
// Upload cleanup runs opportunistically during API traffic, not via a dedicated
// cron. Stretching this interval reduces repeated directory scans under load at
// the cost of allowing expired media to remain on disk longer.
define('APP_MEDIA_UPLOAD_CLEANUP_INTERVAL', 21600); // 6 hours
// Call-media cleanup uses a shorter interval so temporary voice/video call
// files do not linger too long after they expire.
define('APP_CALL_MEDIA_CLEANUP_INTERVAL', 300); // 5 minutes
// Atomic JSON writes use temp files. If PHP is interrupted mid-request, those
// temp files can survive, so we opportunistically remove stale leftovers.
define('APP_ATOMIC_WRITE_TEMP_FILE_STALE_SECONDS', 86400); // 24 hours
//define('APP_IMAGE_MAX_DIMENSION', 1920);
define('APP_IMAGE_MAX_DIMENSION', 1600);
//define('APP_VIDEO_MAX_DIMENSION', 1280);
define('APP_VIDEO_MAX_DIMENSION', 960);
//define('APP_VIDEO_FFMPEG_PRESET', 'veryfast');
define('APP_VIDEO_FFMPEG_PRESET', 'veryfast');
//define('APP_VIDEO_FFMPEG_CRF', 30);
define('APP_VIDEO_FFMPEG_CRF', 33);
//define('APP_VIDEO_AUDIO_BITRATE', '96k');
define('APP_VIDEO_AUDIO_BITRATE', '64k');
define('APP_FFMPEG_LOGLEVEL', 'error');
define('APP_FFMPEG_THREADS', 1);
define('APP_PROFILE_IMAGE_MAX_DIMENSION', 1024);
//define('APP_IMAGE_JPEG_QUALITY', 82);
define('APP_IMAGE_JPEG_QUALITY', 76);
//define('APP_IMAGE_WEBP_QUALITY', 80);
define('APP_IMAGE_WEBP_QUALITY', 72);
//define('APP_IMAGE_PNG_COMPRESSION', 6);
define('APP_IMAGE_PNG_COMPRESSION', 9);
define('APP_VOICE_UPLOAD_MAX_BYTES', 2097152);
define('APP_VOICE_DELETE_AFTER_PLAY_SECONDS', 21600);
define('APP_VOICE_TTL_SECONDS', 86400);
define('APP_CHAT_MESSAGE_RETENTION_SECONDS', 604800); // 7 days
define('APP_CHAT_RETENTION_CLEANUP_INTERVAL', 86400); // once per day
define('APP_CHAT_RETENTION_BATCH_SIZE', 200);
define('APP_CHAT_RETENTION_CLEANUP_TIME_BUDGET_SECONDS', 6);
define('APP_CHAT_RETENTION_CLEANUP_STALE_SECONDS', 900);
define('APP_CHAT_RETENTION_CLEANUP_CHECKPOINT_FILES', 10);
define('APP_VOICE_MAX_DURATION_SECONDS', 90);
define('APP_VOICE_RECORDING_BITS_PER_SECOND', 24000);
define('APP_VOICE_AUDIO_BITRATE', '64k');
define('APP_CALL_AUDIO_MAX_BYTES', 1572864);
define('APP_CALL_AUDIO_MAX_DURATION_SECONDS', 20);
define('APP_CALL_AUDIO_TTL_SECONDS', 1800);
define('APP_CALL_VIDEO_MAX_BYTES', 3145728);
define('APP_CALL_VIDEO_MAX_DURATION_SECONDS', 4);
define('APP_CALL_VIDEO_TTL_SECONDS', 1800);
define('APP_EXTENDED_MEDIA_TTL_SECONDS', 259200);
define('APP_MEDIA_EXPIRY_MARKER_OFFSET', 315360000);
define('APP_JSON_STORAGE_FLAGS', JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

require_once __DIR__ . '/user-storage.php';
require_once __DIR__ . '/message-storage.php';

function app_users_file_log_path() {
    return APP_STORAGE_DIR . '/logs/users-file-events.log';
}

function app_storage_file_log_path() {
    return APP_STORAGE_DIR . '/logs/storage-file-events.log';
}

function app_push_delivery_log_path() {
    return APP_STORAGE_DIR . '/logs/push-delivery.log';
}

function app_users_file_backup_dir() {
    return APP_STORAGE_DIR . '/backup';
}

function app_log_file_event($logPath, $event, $details = []) {
    ensure_directory(dirname($logPath));
    $entry = [
        'timestamp' => time(),
        'event' => (string) $event,
        'ip' => client_ip_address(),
        'details' => is_array($details) ? $details : [],
    ];
    file_put_contents($logPath, json_encode($entry, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n", FILE_APPEND | LOCK_EX);
}

function app_log_users_file_event($event, $details = []) {
    app_log_file_event(app_users_file_log_path(), $event, $details);
}

function app_log_storage_file_event($event, $details = []) {
    app_log_file_event(app_storage_file_log_path(), $event, $details);
}

function app_log_push_delivery_event($event, $details = []) {
    app_log_file_event(app_push_delivery_log_path(), $event, $details);
}

function app_users_zip_backup_dir() {
    return dirname(APP_USERS_FILE);
}

function app_is_https() {
    if (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') {
        return true;
    }

    if (!empty($_SERVER['HTTP_X_FORWARDED_PROTO'])) {
        $forwardedProto = strtolower(trim((string) $_SERVER['HTTP_X_FORWARDED_PROTO']));
        if ($forwardedProto === 'https') {
            return true;
        }
    }

    if (!empty($_SERVER['REQUEST_SCHEME']) && strtolower((string) $_SERVER['REQUEST_SCHEME']) === 'https') {
        return true;
    }

    if (!empty($_SERVER['HTTP_CF_VISITOR'])) {
        $cfVisitor = json_decode((string) $_SERVER['HTTP_CF_VISITOR'], true);
        if (is_array($cfVisitor) && strtolower((string) ($cfVisitor['scheme'] ?? '')) === 'https') {
            return true;
        }
    }

    return isset($_SERVER['SERVER_PORT']) && (string) $_SERVER['SERVER_PORT'] === '443';
}

function app_disabled_php_functions() {
    static $disabled = null;
    if ($disabled !== null) {
        return $disabled;
    }

    $disabled = array_filter(array_map('trim', explode(',', (string) ini_get('disable_functions'))));
    return $disabled;
}

function app_can_call_php_function($name) {
    return function_exists($name) && !in_array((string) $name, app_disabled_php_functions(), true);
}

function app_run_process($command, &$combinedOutput = '') {
    $combinedOutput = '';

    if (app_can_call_php_function('proc_open')) {
        $descriptors = [
            0 => ['pipe', 'r'],
            1 => ['pipe', 'w'],
            2 => ['pipe', 'w'],
        ];

        $process = @proc_open($command, $descriptors, $pipes);
        if (is_resource($process)) {
            fclose($pipes[0]);
            $stdout = stream_get_contents($pipes[1]);
            fclose($pipes[1]);
            $stderr = stream_get_contents($pipes[2]);
            fclose($pipes[2]);
            $exitCode = proc_close($process);
            $combinedOutput = trim($stdout . "\n" . $stderr);
            return is_int($exitCode) ? $exitCode : 1;
        }
    }

    if (app_can_call_php_function('exec')) {
        $escaped = [];
        foreach ((array) $command as $part) {
            $escaped[] = escapeshellarg((string) $part);
        }
        $lines = [];
        $exitCode = 1;
        @exec(implode(' ', $escaped) . ' 2>&1', $lines, $exitCode);
        $combinedOutput = trim(implode("\n", $lines));
        return $exitCode;
    }

    return null;
}

function app_enable_output_compression() {
    static $started = false;

    if ($started || PHP_SAPI === 'cli') {
        return;
    }

    if (headers_sent() || ini_get('zlib.output_compression')) {
        return;
    }

    if (!extension_loaded('zlib')) {
        return;
    }

    $acceptEncoding = strtolower((string) ($_SERVER['HTTP_ACCEPT_ENCODING'] ?? ''));
    if (strpos($acceptEncoding, 'gzip') === false) {
        return;
    }

    if (ob_get_level() > 0) {
        return;
    }

    ob_start('ob_gzhandler');
    $started = true;
}

function app_csp_nonce() {
    static $nonce = '';
    if ($nonce === '') {
        $nonce = base64_encode(random_bytes(18));
    }
    return $nonce;
}

function app_send_security_headers() {
    if (PHP_SAPI === 'cli' || headers_sent()) {
        return;
    }

    header('X-Frame-Options: DENY');
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: no-referrer');
    header('Cross-Origin-Opener-Policy: same-origin');
    header('Cross-Origin-Resource-Policy: same-origin');
    header('X-Permitted-Cross-Domain-Policies: none');
    header("Permissions-Policy: camera=(self), microphone=(self), geolocation=()");

    $nonce = app_csp_nonce();
    header("Content-Security-Policy: default-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'; manifest-src 'self'; script-src 'self' 'nonce-{$nonce}'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; media-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self'");

    if (app_is_https()) {
        header('Strict-Transport-Security: max-age=31536000; includeSubDomains');
    }
}

function app_send_no_cache_headers() {
    if (PHP_SAPI === 'cli' || headers_sent()) {
        return;
    }

    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
    header('Pragma: no-cache');
}

function app_password_hash_algo() {
    return defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_DEFAULT;
}

function app_password_hash_options() {
    if (defined('PASSWORD_ARGON2ID') && app_password_hash_algo() === PASSWORD_ARGON2ID) {
        return [
            'memory_cost' => 1 << 16,
            'time_cost' => 4,
            'threads' => 2,
        ];
    }

    return [];
}

function app_hash_password($password) {
    $options = app_password_hash_options();
    if (!empty($options)) {
        return password_hash((string) $password, app_password_hash_algo(), $options);
    }

    return password_hash((string) $password, app_password_hash_algo());
}

function app_password_needs_rehash_value($hash) {
    $options = app_password_hash_options();
    if (!empty($options)) {
        return password_needs_rehash((string) $hash, app_password_hash_algo(), $options);
    }

    return password_needs_rehash((string) $hash, app_password_hash_algo());
}

function app_password_validation_error($password) {
    $password = (string) $password;
    if ($password === '') {
        return 'لطفاً رمز عبور را وارد کنید.';
    }

    if (strlen($password) > 255) {
        return 'رمز عبور نامعتبر است.';
    }

    if (strlen($password) < APP_PASSWORD_MIN_LENGTH) {
        return 'رمز عبور باید حداقل ' . APP_PASSWORD_MIN_LENGTH . ' کاراکتر باشد.';
    }

    return '';
}

function app_auth_hash_salt_for_email($email) {
    return 'afteru-auth-v1:' . normalize_email($email);
}

function app_normalize_client_auth_hash($value) {
    $value = trim((string) $value);
    if ($value === '' || !app_is_valid_base64($value, 128)) {
        return '';
    }

    $decoded = base64_decode($value, true);
    if (!is_string($decoded) || strlen($decoded) !== 32) {
        return '';
    }

    return $value;
}

function app_derive_client_auth_hash($password, $email) {
    $password = (string) $password;
    $email = normalize_email($email);
    if ($password === '' || $email === '') {
        return '';
    }

    $raw = hash_pbkdf2('sha256', $password, app_auth_hash_salt_for_email($email), 210000, 32, true);
    return is_string($raw) && strlen($raw) === 32 ? base64_encode($raw) : '';
}

function app_user_auth_hash_value($user) {
    if (!is_array($user)) {
        return '';
    }

    $value = trim((string) ($user['auth_hash'] ?? ''));
    return $value !== '' ? $value : '';
}

function app_user_has_auth_hash($user) {
    return app_user_auth_hash_value($user) !== '';
}

function app_verify_user_auth_hash($user, $authHash) {
    $storedHash = app_user_auth_hash_value($user);
    $authHash = app_normalize_client_auth_hash($authHash);
    if ($storedHash === '' || $authHash === '') {
        return false;
    }

    return password_verify($authHash, $storedHash);
}

function app_hash_client_auth_hash($authHash) {
    $authHash = app_normalize_client_auth_hash($authHash);
    if ($authHash === '') {
        return '';
    }

    return app_hash_password($authHash);
}

function app_issue_auth_hash_for_password($password, $email) {
    $authHash = app_derive_client_auth_hash($password, $email);
    return $authHash === '' ? '' : app_hash_client_auth_hash($authHash);
}

function app_webrtc_default_ice_servers() {
    return [
        [
            'urls' => [
                'stun:stun.l.google.com:19302',
                'stun:stun1.l.google.com:19302',
            ],
        ],
    ];
}

function app_parse_webrtc_ice_servers($value) {
    if (!is_string($value) || trim($value) === '') {
        return [];
    }

    $decoded = json_decode($value, true);
    if (!is_array($decoded)) {
        return [];
    }

    $servers = [];
    foreach ($decoded as $server) {
        if (!is_array($server)) {
            continue;
        }

        $urls = $server['urls'] ?? [];
        if (is_string($urls)) {
            $urls = [trim($urls)];
        }
        if (!is_array($urls)) {
            continue;
        }

        $normalizedUrls = array_values(array_filter(array_map(function ($url) {
            return trim((string) $url);
        }, $urls), function ($url) {
            return $url !== '';
        }));

        if (empty($normalizedUrls)) {
            continue;
        }

        $normalizedServer = [
            'urls' => $normalizedUrls,
        ];

        $username = trim((string) ($server['username'] ?? ''));
        $credential = trim((string) ($server['credential'] ?? ''));
        if ($username !== '') {
            $normalizedServer['username'] = $username;
        }
        if ($credential !== '') {
            $normalizedServer['credential'] = $credential;
        }

        $servers[] = $normalizedServer;
    }

    return $servers;
}

function app_split_ice_url_list($value) {
    $value = trim((string) $value);
    if ($value === '') {
        return [];
    }

    $parts = preg_split('/[\s,]+/', $value) ?: [];
    return array_values(array_filter(array_map('trim', $parts), function ($part) {
        return $part !== '';
    }));
}

function app_webrtc_ice_servers() {
    static $servers = null;
    if ($servers !== null) {
        return $servers;
    }

    $configured = app_parse_webrtc_ice_servers((string) getenv('CHAT_WEBRTC_ICE_SERVERS_JSON'));
    if (!empty($configured)) {
        $servers = $configured;
        return $servers;
    }

    $servers = app_webrtc_default_ice_servers();

    $stunUrls = app_split_ice_url_list((string) getenv('CHAT_STUN_URLS'));
    if (!empty($stunUrls)) {
        $servers[0]['urls'] = $stunUrls;
    }

    $turnUrls = app_split_ice_url_list((string) getenv('CHAT_TURN_URLS'));
    if (!empty($turnUrls)) {
        $turnServer = [
            'urls' => $turnUrls,
        ];

        $turnUsername = trim((string) getenv('CHAT_TURN_USERNAME'));
        $turnCredential = trim((string) getenv('CHAT_TURN_CREDENTIAL'));
        if ($turnUsername !== '') {
            $turnServer['username'] = $turnUsername;
        }
        if ($turnCredential !== '') {
            $turnServer['credential'] = $turnCredential;
        }

        $servers[] = $turnServer;
    }

    return $servers;
}

function app_webrtc_has_turn_server() {
    foreach (app_webrtc_ice_servers() as $server) {
        $urls = $server['urls'] ?? [];
        if (is_string($urls)) {
            $urls = [$urls];
        }
        foreach ((array) $urls as $url) {
            $normalizedUrl = strtolower(trim((string) $url));
            if (strpos($normalizedUrl, 'turn:') === 0 || strpos($normalizedUrl, 'turns:') === 0) {
                return true;
            }
        }
    }

    return false;
}

function app_send_json_headers() {
    app_enable_output_compression();
    app_send_security_headers();
    app_send_no_cache_headers();
    if (PHP_SAPI !== 'cli' && !headers_sent()) {
        header('Content-Type: application/json; charset=utf-8');
    }
}

function app_start_session() {
    if (session_status() === PHP_SESSION_ACTIVE || PHP_SAPI === 'cli') {
        return;
    }

    ensure_directory(APP_SESSION_SAVE_PATH);

    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    ini_set('session.cookie_httponly', '1');
    ini_set('session.cookie_samesite', 'Lax');
    ini_set('session.gc_maxlifetime', (string) APP_SESSION_LIFETIME);
    ini_set('session.cookie_lifetime', (string) APP_SESSION_LIFETIME);
    session_save_path(APP_SESSION_SAVE_PATH);

    session_set_cookie_params([
        'lifetime' => APP_SESSION_LIFETIME,
        'path' => '/',
        'domain' => '',
        'secure' => app_is_https(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);

    session_start();
    if (empty($_SESSION['user']) || !is_string($_SESSION['user'])) {
        app_restore_persistent_login();
    }
    app_refresh_session_cookie();
}

function app_refresh_session_cookie() {
    if (PHP_SAPI === 'cli' || session_status() !== PHP_SESSION_ACTIVE || headers_sent()) {
        return;
    }

    $params = session_get_cookie_params();
    setcookie(session_name(), session_id(), [
        'expires' => time() + APP_SESSION_LIFETIME,
        'path' => $params['path'] ?? '/',
        'domain' => $params['domain'] ?? '',
        'secure' => !empty($params['secure']),
        'httponly' => !empty($params['httponly']),
        'samesite' => $params['samesite'] ?? 'Lax',
    ]);
}

function app_persistent_login_cookie_params($lifetime = null) {
    $params = session_get_cookie_params();
    $lifetime = $lifetime === null ? APP_REMEMBER_LOGIN_LIFETIME : max(60, (int) $lifetime);
    return [
        'expires' => time() + $lifetime,
        'path' => $params['path'] ?? '/',
        'domain' => $params['domain'] ?? '',
        'secure' => !empty($params['secure']),
        'httponly' => true,
        'samesite' => $params['samesite'] ?? 'Lax',
    ];
}

function app_clear_cookie($name, $params = null) {
    if (PHP_SAPI === 'cli' || headers_sent()) {
        return;
    }

    $params = is_array($params) ? $params : session_get_cookie_params();
    setcookie((string) $name, '', [
        'expires' => time() - 42000,
        'path' => $params['path'] ?? '/',
        'domain' => $params['domain'] ?? '',
        'secure' => !empty($params['secure']),
        'httponly' => !empty($params['httponly']),
        'samesite' => $params['samesite'] ?? 'Lax',
    ]);
}

function app_remember_token_components($cookieValue) {
    $cookieValue = trim((string) $cookieValue);
    if ($cookieValue === '' || strpos($cookieValue, ':') === false) {
        return null;
    }

    [$selector, $validator] = explode(':', $cookieValue, 2);
    $selector = strtolower(trim((string) $selector));
    $validator = strtolower(trim((string) $validator));

    if (
        preg_match('/^[a-f0-9]{24}$/', $selector) !== 1
        || preg_match('/^[a-f0-9]{64}$/', $validator) !== 1
    ) {
        return null;
    }

    return [
        'selector' => $selector,
        'validator' => $validator,
    ];
}

function app_forget_persistent_login($cookieValue = null) {
    $components = app_remember_token_components($cookieValue ?? ($_COOKIE[APP_REMEMBER_LOGIN_COOKIE] ?? ''));
    if ($components !== null) {
        json_update_file(APP_REMEMBER_TOKENS_FILE, [], function ($tokens) use ($components) {
            $tokens = is_array($tokens) ? $tokens : [];
            unset($tokens[$components['selector']]);
            return $tokens;
        });
    }

    if (isset($_COOKIE[APP_REMEMBER_LOGIN_COOKIE])) {
        unset($_COOKIE[APP_REMEMBER_LOGIN_COOKIE]);
    }
    app_clear_cookie(APP_REMEMBER_LOGIN_COOKIE, app_persistent_login_cookie_params());
}

function app_issue_persistent_login($email, $lifetime = null, $kind = 'remember') {
    $email = normalize_email($email);
    if ($email === '') {
        return false;
    }

    $lifetime = $lifetime === null ? APP_REMEMBER_LOGIN_LIFETIME : max(60, (int) $lifetime);
    $kind = strtolower(trim((string) $kind)) === 'bridge' ? 'bridge' : 'remember';
    $selector = bin2hex(random_bytes(12));
    $validator = bin2hex(random_bytes(32));
    $expiresAt = time() + $lifetime;

    json_update_file(APP_REMEMBER_TOKENS_FILE, [], function ($tokens) use ($selector, $validator, $email, $expiresAt, $kind) {
        $tokens = is_array($tokens) ? $tokens : [];
        $now = time();

        foreach ($tokens as $tokenSelector => $tokenRow) {
            $tokenEmail = normalize_email($tokenRow['email'] ?? '');
            $tokenExpiresAt = max(0, (int) ($tokenRow['expires_at'] ?? 0));
            if ($tokenExpiresAt <= $now || $tokenEmail === $email) {
                unset($tokens[$tokenSelector]);
            }
        }

        $tokens[$selector] = [
            'email' => $email,
            'validator_hash' => hash('sha256', $validator),
            'expires_at' => $expiresAt,
            'created_at' => $now,
            'kind' => $kind,
        ];

        return $tokens;
    });

    $cookieValue = $selector . ':' . $validator;
    setcookie(APP_REMEMBER_LOGIN_COOKIE, $cookieValue, app_persistent_login_cookie_params($lifetime));
    $_COOKIE[APP_REMEMBER_LOGIN_COOKIE] = $cookieValue;
    return true;
}

function app_restore_persistent_login() {
    if (session_status() !== PHP_SESSION_ACTIVE) {
        return '';
    }

    $components = app_remember_token_components($_COOKIE[APP_REMEMBER_LOGIN_COOKIE] ?? '');
    if ($components === null) {
        return '';
    }

    $selector = $components['selector'];
    $validatorHash = hash('sha256', $components['validator']);
    $tokens = json_read_file(APP_REMEMBER_TOKENS_FILE, []);
    $tokenRow = is_array($tokens) ? ($tokens[$selector] ?? null) : null;
    $email = normalize_email($tokenRow['email'] ?? '');
    $storedHash = strtolower(trim((string) ($tokenRow['validator_hash'] ?? '')));
    $expiresAt = max(0, (int) ($tokenRow['expires_at'] ?? 0));
    $kind = strtolower(trim((string) ($tokenRow['kind'] ?? 'remember'))) === 'bridge' ? 'bridge' : 'remember';

    if (
        !is_array($tokenRow)
        || $email === ''
        || $storedHash === ''
        || $expiresAt <= time()
        || !hash_equals($storedHash, $validatorHash)
        || !app_user_exists($email)
    ) {
        app_forget_persistent_login($_COOKIE[APP_REMEMBER_LOGIN_COOKIE] ?? '');
        return '';
    }

    session_regenerate_id(true);
    $_SESSION['user'] = $email;
    $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    app_issue_persistent_login($email, max(60, $expiresAt - time()), $kind);
    return $email;
}

function app_establish_authenticated_session($email, $rememberLogin = false) {
    $email = normalize_email($email);
    if ($email === '') {
        return false;
    }

    if (session_status() !== PHP_SESSION_ACTIVE) {
        app_start_session();
    }

    session_regenerate_id(true);
    $_SESSION['user'] = $email;
    $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    app_refresh_session_cookie();

    if ($rememberLogin) {
        app_issue_persistent_login($email, APP_REMEMBER_LOGIN_LIFETIME, 'remember');
    } else {
        app_issue_persistent_login($email, APP_LOGIN_BRIDGE_LIFETIME, 'bridge');
    }

    return true;
}

function app_complete_login($email, $rememberLogin = false, $route = 'home', $params = []) {
    if (!app_establish_authenticated_session($email, $rememberLogin)) {
        return;
    }

    session_write_close();
    app_redirect($route, $params);
}

function app_close_session_readonly() {
    if (PHP_SAPI === 'cli' || session_status() !== PHP_SESSION_ACTIVE) {
        return;
    }

    if (empty($_SESSION['csrf_token']) || !is_string($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }

    session_write_close();
}

function app_bootstrap() {
    app_enable_output_compression();
    app_send_security_headers();
}

function app_bootstrap_session() {
    app_enable_output_compression();
    app_send_security_headers();
    app_send_no_cache_headers();
    app_start_session();
}

function app_route_path($route) {
    $route = trim((string) $route);
    $routes = [
        'index' => './',
        'home' => 'home',
        'chat' => 'chat',
        'settings' => 'settings',
        'api' => 'api',
        'recent-chats' => 'recent-chats',
        'react-recent-preview' => 'react-recent-preview',
        'react-chat-preview' => 'react-chat-preview',
    ];

    return $routes[$route] ?? $route;
}

function app_url($route, $params = []) {
    $url = app_route_path($route);
    $params = is_array($params) ? array_filter($params, function ($value) {
        return $value !== null && $value !== '';
    }) : [];

    if (!empty($params)) {
        $url .= (strpos($url, '?') === false ? '?' : '&') . http_build_query($params, '', '&', PHP_QUERY_RFC3986);
    }

    return $url;
}

function app_react_recent_url($params = []) {
    return app_url('home', $params);
}

function app_preview_recent_url($params = []) {
    return app_url('react-recent-preview', $params);
}

function app_legacy_home_url($params = []) {
    $params = is_array($params) ? $params : [];
    $params['legacy'] = '1';
    return app_url('home', $params);
}

function app_react_chat_url($params = []) {
    return app_url('chat', $params);
}

function app_preview_chat_url($params = []) {
    return app_url('react-chat-preview', $params);
}

function app_production_frontend_mode_marker_path() {
    return APP_STORAGE_DIR . '/.afteru-react-enabled';
}

function app_production_node_proxy_marker_path() {
    return APP_STORAGE_DIR . '/.afteru-node-proxy-enabled';
}

function app_production_node_proxy_enabled() {
    return is_file(app_production_node_proxy_marker_path());
}

function app_production_frontend_mode() {
    return is_file(app_production_frontend_mode_marker_path()) ? 'react' : 'php';
}

function app_set_production_frontend_mode($mode, $enableNodeProxy = false) {
    $mode = strtolower(trim((string) $mode));
    if ($mode === 'php') {
        foreach ([app_production_frontend_mode_marker_path(), app_production_node_proxy_marker_path()] as $path) {
            if (is_file($path) && !@unlink($path)) {
                return false;
            }
            clearstatcache(true, $path);
        }
        return true;
    }

    if ($mode !== 'react') {
        return false;
    }

    json_write_file(app_production_frontend_mode_marker_path(), [
        'mode' => 'react',
        'updated_at' => time(),
    ]);
    clearstatcache(true, app_production_frontend_mode_marker_path());
    if (!is_file(app_production_frontend_mode_marker_path())) {
        return false;
    }

    $proxyPath = app_production_node_proxy_marker_path();
    if ($enableNodeProxy) {
        json_write_file($proxyPath, [
            'enabled' => true,
            'updated_at' => time(),
        ]);
        clearstatcache(true, $proxyPath);
        return is_file($proxyPath);
    }

    if (is_file($proxyPath) && !@unlink($proxyPath)) {
        return false;
    }
    clearstatcache(true, $proxyPath);
    return true;
}

function app_node_production_readiness_status($forceRefresh = false) {
    static $cached = null;
    if (!$forceRefresh && is_array($cached)) {
        return $cached;
    }

    $url = 'http://127.0.0.1:3000/ready';
    $payload = false;
    $statusCode = 0;
    $transportError = '';

    if (function_exists('curl_init')) {
        $curl = curl_init($url);
        if ($curl !== false) {
            curl_setopt_array($curl, [
                CURLOPT_CONNECTTIMEOUT_MS => 800,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT_MS => 1800,
            ]);
            $payload = curl_exec($curl);
            $statusCode = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
            if ($payload === false) {
                $transportError = trim((string) curl_error($curl));
            }
            curl_close($curl);
        }
    } elseif ((bool) ini_get('allow_url_fopen')) {
        $context = stream_context_create([
            'http' => [
                'ignore_errors' => true,
                'timeout' => 1.8,
            ],
        ]);
        $payload = @file_get_contents($url, false, $context);
        $responseHeaders = isset($http_response_header) && is_array($http_response_header)
            ? $http_response_header
            : [];
        foreach ($responseHeaders as $responseHeader) {
            if (preg_match('/^HTTP\/\S+\s+(\d{3})\b/i', (string) $responseHeader, $matches)) {
                $statusCode = (int) $matches[1];
                break;
            }
        }
        if ($payload === false) {
            $transportError = 'Node readiness endpoint is unreachable.';
        }
    } else {
        $transportError = 'PHP has neither cURL nor allow_url_fopen enabled.';
    }

    $decoded = is_string($payload) ? json_decode($payload, true) : null;
    $blockingFailures = [];
    if (is_array($decoded) && isset($decoded['blockingFailures']) && is_array($decoded['blockingFailures'])) {
        foreach ($decoded['blockingFailures'] as $failure) {
            $failure = trim((string) $failure);
            if ($failure !== '' && preg_match('/^[A-Za-z0-9_.:\/-]+$/', $failure)) {
                $blockingFailures[] = $failure;
            }
        }
    }

    $cached = [
        'ready' => $statusCode === 200 && is_array($decoded) && ($decoded['ok'] ?? false) === true,
        'reachable' => $statusCode > 0 || is_array($decoded),
        'status_code' => $statusCode,
        'blocking_failures' => array_values(array_unique($blockingFailures)),
        'transport_error' => $transportError,
    ];
    return $cached;
}

function app_node_production_is_ready() {
    $status = app_node_production_readiness_status();
    return ($status['ready'] ?? false) === true;
}

function app_node_production_autostart_log_path() {
    return APP_STORAGE_DIR . '/logs/node-autostart.log';
}

function app_node_production_autostart() {
    $status = app_node_production_readiness_status(true);
    if (($status['ready'] ?? false) === true) {
        return [
            'started' => false,
            'ready' => true,
            'error' => '',
        ];
    }

    $launcherPath = __DIR__ . '/deploy/start-afteru-node.sh';
    if (!is_file($launcherPath)) {
        return [
            'started' => false,
            'ready' => false,
            'error' => 'فایل راه‌انداز Node در deploy/start-afteru-node.sh پیدا نشد.',
        ];
    }

    $disabledFunctions = array_filter(array_map('trim', explode(',', (string) ini_get('disable_functions'))));
    $canShellExec = function_exists('shell_exec') && !in_array('shell_exec', $disabledFunctions, true);
    $canExec = function_exists('exec') && !in_array('exec', $disabledFunctions, true);
    $canProcOpen = function_exists('proc_open') && !in_array('proc_open', $disabledFunctions, true);
    $canPopen = function_exists('popen') && !in_array('popen', $disabledFunctions, true);
    if (!$canShellExec && !$canExec && !$canProcOpen && !$canPopen) {
        return [
            'started' => false,
            'ready' => false,
            'error' => 'میزبان اجرای هر نوع پردازش پس‌زمینه را در PHP غیرفعال کرده است.',
        ];
    }

    $logPath = app_node_production_autostart_log_path();
    $logDir = dirname($logPath);
    if (!is_dir($logDir) && !@mkdir($logDir, 0700, true) && !is_dir($logDir)) {
        return [
            'started' => false,
            'ready' => false,
            'error' => 'پوشه لاگ Node قابل ایجاد نیست.',
        ];
    }

    $bashPath = is_executable('/bin/bash') ? '/bin/bash' : '/usr/bin/bash';
    if (!is_executable($bashPath)) {
        return [
            'started' => false,
            'ready' => false,
            'error' => 'برنامه Bash برای اجرای خودکار Node پیدا نشد.',
        ];
    }
    $command = 'nohup ' . escapeshellarg($bashPath) . ' ' . escapeshellarg($launcherPath)
        . ' >> ' . escapeshellarg($logPath)
        . ' 2>&1 < /dev/null & echo $!';
    @file_put_contents($logPath, '');
    $output = '';
    if ($canShellExec) {
        $output = (string) @shell_exec($command);
    } elseif ($canExec) {
        $outputLines = [];
        $exitCode = 1;
        @exec($command, $outputLines, $exitCode);
        $output = implode("\n", $outputLines);
    } elseif ($canProcOpen) {
        $descriptorSpec = [
            0 => ['file', '/dev/null', 'r'],
            1 => ['pipe', 'w'],
            2 => ['file', $logPath, 'a'],
        ];
        $pipes = [];
        $process = @proc_open([$bashPath, '-c', $command], $descriptorSpec, $pipes, __DIR__);
        if (is_resource($process)) {
            if (isset($pipes[1]) && is_resource($pipes[1])) {
                $output = (string) stream_get_contents($pipes[1]);
                fclose($pipes[1]);
            }
            @proc_close($process);
        }
    } elseif ($canPopen) {
        $pipe = @popen($command, 'r');
        if (is_resource($pipe)) {
            $output = (string) stream_get_contents($pipe);
            @pclose($pipe);
        }
    }
    $pid = trim((string) $output);
    if ($pid === '' || !ctype_digit($pid)) {
        return [
            'started' => false,
            'ready' => false,
            'error' => 'شروع خودکار Node توسط PHP انجام نشد.',
        ];
    }

    try {
        json_write_file(APP_STORAGE_DIR . '/.afteru-node-launch.json', [
            'pid' => (int) $pid,
            'requested_at' => time(),
        ]);
    } catch (RuntimeException $error) {
        // The launch record is diagnostic only; a healthy Node process must not
        // be rejected just because this optional file could not be persisted.
    }

    if (function_exists('set_time_limit') && !in_array('set_time_limit', $disabledFunctions, true)) {
        @set_time_limit(35);
    }
    for ($attempt = 0; $attempt < 60; $attempt++) {
        usleep(500000);
        $status = app_node_production_readiness_status(true);
        if (($status['ready'] ?? false) === true) {
            return [
                'started' => true,
                'ready' => true,
                'error' => '',
            ];
        }
        if ($attempt >= 3 && is_file($logPath)) {
            $currentLog = (string) @file_get_contents($logPath);
            if (stripos($currentLog, 'exited before becoming ready') !== false
                || stripos($currentLog, 'Node.js was not found') !== false
                || stripos($currentLog, 'Production readiness gate failed') !== false
                || stripos($currentLog, 'EADDRINUSE') !== false) {
                break;
            }
        }
    }

    $lastLog = '';
    if (is_file($logPath) && is_readable($logPath)) {
        $logSize = (int) @filesize($logPath);
        $readLength = min(4096, max(0, $logSize));
        if ($readLength > 0) {
            $handle = @fopen($logPath, 'rb');
            if (is_resource($handle)) {
                @fseek($handle, -$readLength, SEEK_END);
                $lastLog = trim((string) @fread($handle, $readLength));
                fclose($handle);
            }
        }
    }
    $error = 'راه‌اندازی خودکار Node آغاز شد اما هنوز آماده نشده است. این صفحه را چند لحظه دیگر باز کنید.';
    if (stripos($lastLog, 'Node.js was not found') !== false) {
        $error = 'برنامه Node.js روی سرور پیدا نشد.';
    } elseif (stripos($lastLog, 'cannot prepare missing dependencies') !== false) {
        $error = 'فایل‌های build یا وابستگی‌ها ناقص‌اند و کاربر PHP اجازه تکمیل خودکار آن‌ها را ندارد.';
    } elseif (stripos($lastLog, 'Production readiness gate failed') !== false) {
        $error = 'Node اجرا شد اما کنترل سلامت داده‌های فعلی ناموفق بود. جزئیات در storage/logs/node-autostart.log ثبت شده است.';
    } elseif (stripos($lastLog, 'EADDRINUSE') !== false) {
        $error = 'پورت داخلی Node در حال استفاده است اما سرویس موجود پاسخ آماده نمی‌دهد.';
    }

    return [
        'started' => true,
        'ready' => false,
        'error' => $error,
    ];
}

function app_node_production_readiness_error_message() {
    $status = app_node_production_readiness_status();
    if (($status['ready'] ?? false) === true) {
        return '';
    }

    if (($status['reachable'] ?? false) !== true) {
        return 'پردازش Node در دسترس نیست. با انتخاب نسخه React، راه‌اندازی خودکار دوباره انجام می‌شود.';
    }

    $failureLabels = [
        'nodeEnvironmentIsProduction' => 'حالت production برای Node',
        'nodeAndPhpUseSameStorageRoot' => 'یکسان بودن پوشه storage در PHP و Node',
        'startupReadinessGateEnabled' => 'فعال بودن کنترل آماده‌سازی هنگام شروع',
        'storageRootReadable' => 'دسترسی خواندن پوشه storage',
        'usersFileReadable' => 'فایل users.json',
        'userStorageModeResolved' => 'تنظیم حالت ذخیره‌سازی کاربران',
        'userStorageBackendReady' => 'آماده بودن منبع کاربران',
        'singleFlatFileWriterConfigured' => 'اجرای تنها یک نمونه Node',
        'groupsFileReadable' => 'فایل groups.json',
        'serverEncryptionKeyAvailable' => 'کلید رمزنگاری سرور',
        'storageIntegrityHasNoBlockingErrors' => 'سلامت فایل‌های فعلی گفتگو',
        'bodyLimitAllowsVoiceAndMediaUploads' => 'حد مجاز آپلود رسانه',
        'publicOriginConfigured' => 'آدرس عمومی سایت',
        'proxyTrustConfiguredForHttpsCookies' => 'تنظیم پراکسی و کوکی امن',
        'ffmpegAvailableForVoiceStreaming' => 'نصب و دسترسی FFmpeg',
    ];
    $labels = [];
    foreach (($status['blocking_failures'] ?? []) as $failure) {
        if (strpos($failure, 'static:') === 0) {
            $labels[] = 'فایل‌های build شده React';
        } elseif (strpos($failure, 'storage:') === 0 || strpos($failure, 'writable:') === 0) {
            $labels[] = 'پوشه‌های لازم و قابل‌نوشتن storage';
        } else {
            $labels[] = $failureLabels[$failure] ?? $failure;
        }
    }
    $labels = array_values(array_unique($labels));
    if (!empty($labels)) {
        return 'سرویس Node اجرا شده اما هنوز آماده نیست. موارد مسدودکننده: ' . implode('، ', $labels) . '.';
    }

    $statusCode = (int) ($status['status_code'] ?? 0);
    return $statusCode > 0
        ? 'سرویس Node پاسخ نامعتبر با کد HTTP ' . $statusCode . ' برگرداند. گزارش سرویس afteru را بررسی کنید.'
        : 'سرویس Node هنوز آماده نیست. گزارش سرویس afteru را بررسی کنید.';
}

function app_legacy_chat_url($params = []) {
    $params = is_array($params) ? $params : [];
    $params['legacy'] = '1';
    return app_url('chat', $params);
}

function app_migration_backend_api_url() {
    return rtrim(trim((string) getenv('AFTERU_MIGRATION_API_URL')), '/');
}

function app_migration_backend_kind_from_request() {
    return strtolower(trim((string) ($_GET['backend'] ?? ''))) === 'api' && app_migration_backend_api_url() !== ''
        ? 'api'
        : 'php';
}

function app_migration_page_backend_config() {
    $backendKind = app_migration_backend_kind_from_request();
    return [
        'backendKind' => $backendKind,
        'backendApiUrl' => $backendKind === 'api' ? app_migration_backend_api_url() : '',
    ];
}

function app_migration_backend_diagnostics_url($params = []) {
    $apiUrl = app_migration_backend_api_url();
    $params = is_array($params) ? array_filter($params, function ($value) {
        return $value !== null && $value !== '';
    }) : [];
    $queryString = empty($params) ? '' : '?' . http_build_query($params, '', '&', PHP_QUERY_RFC3986);
    return $apiUrl === '' ? '' : $apiUrl . '/api/migration/diagnostics' . $queryString;
}

function app_frontend_build_entry($entryName = 'index.html') {
    $entryName = trim((string) $entryName);
    if ($entryName === '') {
        $entryName = 'index.html';
    }

    $manifestPath = __DIR__ . '/frontend/dist/manifest.json';
    $manifest = is_file($manifestPath) ? json_read_file($manifestPath, []) : [];
    $entry = is_array($manifest) ? ($manifest[$entryName] ?? null) : null;

    $scriptPath = is_array($entry) ? trim((string) ($entry['file'] ?? '')) : '';
    $stylePaths = is_array($entry) && is_array($entry['css'] ?? null) ? $entry['css'] : [];

    return [
        'asset_base_path' => 'frontend/dist/',
        'script_path' => $scriptPath,
        'style_paths' => array_values(array_filter($stylePaths, function ($path) {
            return is_string($path) && trim($path) !== '';
        })),
    ];
}

function app_redirect($route, $params = [], $statusCode = null) {
    $statusCode = is_int($statusCode)
        ? $statusCode
        : (in_array(strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET')), ['GET', 'HEAD'], true) ? 302 : 303);

    header('Location: ' . app_url($route, $params), true, $statusCode);
    exit;
}

function app_render_site_notice($updatedDate = '', $latestAppUpdateDate = '', $adminAvatarUrl = '', $adminChatUrl = '') {
    $updatedDate = (string) $updatedDate;
    $latestAppUpdateDate = (string) $latestAppUpdateDate;
    $adminAvatarUrl = (string) $adminAvatarUrl;
    $adminChatUrl = (string) $adminChatUrl;

    ob_start();
    ?>
    <details class="site-notice">
        <summary class="site-notice-summary">
            <span class="site-notice-summary-main">
                <span class="site-notice-summary-title">اطلاعیه</span>
                <?php if ($updatedDate !== ''): ?>
                    <span class="site-notice-summary-date">آخرین آپدیت: <?=htmlspecialchars($updatedDate)?></span>
                <?php endif; ?>
                <span class="site-notice-summary-hint">برای دیدن جزئیات بزنید</span>
            </span>
            <span class="site-notice-summary-icon" aria-hidden="true">
                <svg viewBox="0 0 20 20" fill="currentColor">
                    <path d="M5.3 7.8a1 1 0 0 1 1.4 0L10 11l3.3-3.2a1 1 0 1 1 1.4 1.4l-4 3.9a1 1 0 0 1-1.4 0l-4-3.9a1 1 0 0 1 0-1.4z"/>
                </svg>
            </span>
        </summary>
        <div class="site-notice-panel">
            <div class="site-notice-action-row">
                <a href="<?=htmlspecialchars($adminChatUrl)?>" class="site-notice-download-button site-notice-admin-button">
                    <?php if ($adminAvatarUrl !== ''): ?>
                        <span class="site-notice-admin-avatar" aria-hidden="true">
                            <img src="<?=htmlspecialchars($adminAvatarUrl)?>" alt="" class="site-notice-admin-avatar-image">
                        </span>
                    <?php endif; ?>
                    <span>ارتباط با ادمین</span>
                </a>
                <a href="https://t.me/afteruapp" class="site-notice-download-button site-notice-telegram-button" target="_blank" rel="noopener noreferrer">
                    <span class="site-notice-telegram-icon" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="currentColor">
                            <path d="M21.4 4.6a1.7 1.7 0 0 0-1.8-.2L3.2 11a1.5 1.5 0 0 0 .1 2.8l4.1 1.4 1.6 4.7a1.5 1.5 0 0 0 2.7.4l2.4-3.3 4.6 3.4a1.7 1.7 0 0 0 2.7-1l2.3-13.2a1.7 1.7 0 0 0-.6-1.6Zm-3.1 3.4-7.1 6.7a1 1 0 0 0-.3.5l-.4 2.5-.9-2.7a1 1 0 0 0-.6-.6l-2.6-.9 11.9-4.7Z"/>
                        </svg>
                    </span>
                    <span>گروه تلگرام</span>
                </a>
            </div>
            <p class="site-notice-text">
                <?=nl2br(htmlspecialchars(app_site_notice_primary_text()))?>
            </p>
            <p class="site-notice-text">
                نسخه اپلیکیشن را به‌روز نگه دارید تا از آخرین امکانات سایت استفاده کنید
                <?php if ($latestAppUpdateDate !== ''): ?>
                    <span class="site-notice-inline-update">
                        آخرین به روز رسانی اپلیکیشن:
                        <?=htmlspecialchars($latestAppUpdateDate)?>
                    </span>
                <?php endif; ?>
            </p>

            <?php if (!app_is_ios_request()): ?>
                <div class="site-notice-update">
                    <a href="<?=htmlspecialchars(app_download_url())?>" class="site-notice-download-button" download>دانلود آخرین نسخه</a>
                </div>
            <?php endif; ?>

            <ul class="site-notice-list">
                <?php foreach (app_site_notice_items() as $noticeItem): ?>
                    <li><?=htmlspecialchars($noticeItem)?></li>
                <?php endforeach; ?>
            </ul>
        </div>
    </details>
    <?php

    return (string) ob_get_clean();
}

function app_help_guide_sections() {
    return [
        [
            'id' => 'guide-start',
            'eyebrow' => 'شروع سریع',
            'title' => '🕊️ چطور afteru را نصب کنیم؟',
            'paragraphs' => [
                'اگر گوشی‌تان اندروید است، خیلی ساده است. وارد سایت afteru.ir شوید و روی گزینه دانلود اپلیکیشن بزنید.',
                'اگر گوشی‌تان آیفون است، برای استفاده از afteru نیازی به نصب از App Store ندارید. می‌توانید سایت را به صفحه اصلی گوشی اضافه کنید تا مثل اپ از آن استفاده کنید.',
            ],
            'steps' => [
                'وارد سایت afteru.ir شوید.',
                'در مرورگر Safari، پایین صفحه روی آیکون Share بزنید. (همان مربع با فلش رو به بالا)',
                'کمی به پایین اسکرول کنید.',
                'گزینه Add to Home Screen را انتخاب کنید.',
                'تمام — حالا آیکون afteru روی صفحه اصلی گوشی شماست.',
            ],
        ],
        [
            'id' => 'guide-account',
            'eyebrow' => 'حساب کاربری',
            'title' => '✍️ چطور در afteru ثبت‌نام یا وارد شویم؟',
            'paragraphs' => [
                'اگر اینجایید یعنی نصب را عالی انجام داده‌اید 🎉',
                'برای ثبت‌نام فقط کافی است اطلاعات خواسته‌شده را وارد کنید. اما یک نکته خیلی مهم وجود دارد: حتماً اطلاعاتی که وارد می‌کنید را برای خودتان جایی یادداشت کنید.',
                'چون afteru برای امنیت و سادگی، ایمیل‌ها را احراز نمی‌کند. یعنی شما می‌توانید هر ایمیلی که خواستید وارد کنید، حتی اگر واقعی نباشد.',
            ],
            'bullets' => [
                'امکان بازیابی رمز عبور وجود ندارد.',
                'اگر اطلاعات‌تان را فراموش کنید، ما نمی‌توانیم حساب را برگردانیم.',
                'در این حالت باید یک حساب جدید بسازید.',
            ],
        ],
        [
            'id' => 'guide-email',
            'eyebrow' => 'ایمیل',
            'title' => '📧 آیا ایمیلی که وارد می‌کنیم باید واقعی باشد؟',
            'paragraphs' => [
                'نه. هیچ نیازی نیست ایمیل واقعی باشد.',
                'شما می‌توانید هر ایمیلی که دوست دارید وارد کنید، مثلاً: Darammirambetehran@gmail.com',
                'فقط خیلی مهم است که همان ایمیلی که وارد کرده‌اید را برای خودتان نگه دارید، چون برای ورود دوباره و پیدا کردن شما توسط دیگران لازم می‌شود.',
            ],
        ],
        [
            'id' => 'guide-password',
            'eyebrow' => 'رمز عبور',
            'title' => '🔐 برای رمز عبور چه چیزی وارد کنیم؟',
            'paragraphs' => [
                'رمز عبور می‌تواند هر چیزی باشد که خودتان انتخاب می‌کنید. فقط حتماً آن را جایی امن یادداشت کنید.',
                'چون اگر رمز را فراموش کنید، باید دوباره حساب جدید بسازید.',
            ],
            'bullets' => [
                'امکان بازیابی رمز وجود ندارد.',
                'ما هم نمی‌توانیم کمکی به برگرداندن آن بکنیم.',
                'بهتر است اطلاعات ورود را در یک جای امن برای خودتان نگه دارید.',
            ],
        ],
        [
            'id' => 'guide-display-name',
            'eyebrow' => 'نام نمایشی',
            'title' => '👤 اسم حساب چه باشد؟',
            'paragraphs' => [
                'در قسمت نام، هر اسمی که دوست دارید وارد کنید.',
                'طرف مقابل شما را با همان نام می‌بیند.',
            ],
        ],
        [
            'id' => 'guide-connections',
            'eyebrow' => 'ارتباط با دیگران',
            'title' => '👨‍👩‍👧‍👦 چطور با خانواده یا دوستانم ارتباط بگیرم؟',
            'paragraphs' => [
                'برای اینکه بتوانید با کسی در afteru صحبت کنید، او هم باید در afteru ثبت‌نام کرده باشد.',
                'بعد از ثبت‌نام، لازم است ایمیلی را که با آن حساب ساخته به شما بگوید. شما آن ایمیل را در قسمت جستجو وارد می‌کنید، و اگر حسابی با آن ایمیل وجود داشته باشد، وارد گفت‌وگوی خصوصی با او می‌شوید.',
            ],
            'bullets' => [
                'طرف مقابل باید عضو afteru باشد.',
                'باید ایمیلی که با آن ثبت‌نام کرده را به شما بدهد.',
                'شما همان ایمیل را جستجو می‌کنید.',
                'گفت‌وگو شروع می‌شود 🎉',
            ],
        ],
        [
            'id' => 'guide-features',
            'eyebrow' => 'امکانات',
            'title' => 'امکانات afteru',
            'feature_blocks' => [
                [
                    'id' => 'guide-microphone',
                    'title' => '🎙️ میکروفون چه کاری انجام می‌دهد؟',
                    'paragraphs' => [
                        'با زدن روی علامت میکروفون، مرورگر از شما اجازه دسترسی به میکروفون می‌خواهد. بعد از اینکه اجازه بدهید، می‌توانید صدا ضبط و ارسال کنید.',
                        'بهتر است ویس‌ها را کوتاه بفرستید، مثلاً حداکثر حدود ۱ دقیقه. اینطوری ارسال‌شان سریع‌تر و راحت‌تر انجام می‌شود.',
                        'نکته مهم: ویس‌ها بعد از ۲۴ ساعت پاک می‌شوند.',
                    ],
                ],
                [
                    'id' => 'guide-attachment',
                    'title' => '📎 علامت گیره چیست؟',
                    'paragraphs' => [
                        'با علامت گیره می‌توانید عکس ارسال کنید.',
                        'نکته مهم: عکس‌ها هم دائمی نیستند و بعد از ۱۲ ساعت پاک می‌شوند.',
                    ],
                ],
                [
                    'id' => 'guide-calls',
                    'title' => '📞 تماس صوتی و تصویری چطور کار می‌کند؟',
                    'paragraphs' => [
                        'afteru امکان تماس صوتی و تصویری دارد، اما لازم است یک نکته مهم را بدانید: به خاطر محدودیت‌های فنی سرور، تماس‌ها مثل تماس‌های عادی در واتساپ، فیس‌تایم یا گوگل میت زنده و لحظه‌ای نیستند.',
                        'تماس صوتی حالت نیمه‌دوطرفه دارد، شبیه بی‌سیم یا واکی‌تاکی.',
                    ],
                    'bullets' => [
                        'وقتی شما دکمه سبز را نگه می‌دارید و صحبت می‌کنید، طرف مقابل فقط می‌شنود.',
                        'در همان لحظه اگر او صحبت کند، صدایش برای شما ارسال نمی‌شود.',
                        'وقتی نوبت او شد، او باید دکمه سبز را بزند و صحبت کند تا شما شنونده شوید.',
                    ],
                    'extra_title' => 'تماس تصویری',
                    'extra_bullets' => [
                        '۳ ثانیه از تصویر شما ضبط و ارسال می‌شود.',
                        'بعد ۳ ثانیه از تصویر طرف مقابل ضبط و ارسال می‌شود.',
                        'این روند تا وقتی تماس برقرار است ادامه پیدا می‌کند.',
                    ],
                    'note' => 'اگر تاخیر دیدید یا کیفیت تماس مثل اپ‌های بزرگ نبود، این رفتار طبیعی است و به محدودیت‌های فعلی سرور برمی‌گردد.',
                ],
                [
                    'id' => 'guide-notifications',
                    'title' => '🔔 چطور نوتیفیکیشن را فعال کنیم؟',
                    'bullets' => [
                        'وارد تنظیمات شوید.',
                        'به پایین صفحه اسکرول کنید.',
                        'گزینه اعلان مرورگر را فعال کنید.',
                    ],
                    'note' => 'بعد از فعال شدن، پیام‌های جدید را راحت‌تر متوجه می‌شوید.',
                ],
            ],
        ],
    ];
}

function app_render_help_guide($context = 'home', $id = 'app-guide') {
    $context = $context === 'login' ? 'login' : 'home';
    $id = trim((string) $id);
    if ($id === '') {
        $id = 'app-guide';
    }

    $sections = app_help_guide_sections();
    $guideNavItems = [
        ['label' => 'شروع سریع', 'target' => 'guide-start'],
        ['label' => 'حساب کاربری', 'target' => 'guide-account'],
        ['label' => 'ایمیل', 'target' => 'guide-email'],
        ['label' => 'رمز عبور', 'target' => 'guide-password'],
        ['label' => 'نام نمایشی', 'target' => 'guide-display-name'],
        ['label' => 'ارتباط با دیگران', 'target' => 'guide-connections'],
        ['label' => 'امکانات', 'target' => 'guide-features'],
        ['label' => 'علامت گیره', 'target' => 'guide-attachment'],
        ['label' => 'تماس', 'target' => 'guide-calls'],
        ['label' => 'نوتیفیکیشن', 'target' => 'guide-notifications'],
    ];
    ob_start();
    ?>
    <details id="<?=htmlspecialchars($id)?>" class="app-guide app-guide-<?=htmlspecialchars($context)?>">
        <summary class="app-guide-summary">
            <span class="app-guide-summary-copy">
                <span class="app-guide-summary-badge">راهنما</span>
                <span class="app-guide-summary-title">شروع، ثبت‌نام و استفاده از afteru</span>
                <span class="app-guide-summary-hint">برای دیدن توضیحات کامل بزنید</span>
            </span>
            <span class="app-guide-summary-icon" aria-hidden="true">
                <svg viewBox="0 0 20 20" fill="currentColor">
                    <path d="M5.3 7.8a1 1 0 0 1 1.4 0L10 11l3.3-3.2a1 1 0 1 1 1.4 1.4l-4 3.9a1 1 0 0 1-1.4 0l-4-3.9a1 1 0 0 1 0-1.4z"/>
                </svg>
            </span>
        </summary>
        <div class="app-guide-panel">
            <div class="app-guide-hero">
                <div class="app-guide-hero-copy">
                    <span class="app-guide-hero-label">راهنمای استفاده</span>
                    <h2 class="app-guide-hero-title">همه چیز برای شروع سریع و بدون سردرگمی</h2>
                    <p class="app-guide-hero-text">
                        این راهنما کمک می‌کند afteru را راحت‌تر نصب کنید، حساب بسازید و بدانید هر قابلیت دقیقاً چه‌طور کار می‌کند.
                    </p>
                </div>
                <div class="app-guide-hero-tags">
                    <?php foreach ($guideNavItems as $navItem): ?>
                        <a href="#<?=htmlspecialchars((string) $navItem['target'])?>" class="app-guide-hero-tag"><?=htmlspecialchars((string) $navItem['label'])?></a>
                    <?php endforeach; ?>
                </div>
            </div>
            <div class="app-guide-grid">
                <?php foreach ($sections as $section): ?>
                    <section id="<?=htmlspecialchars((string) ($section['id'] ?? ''))?>" class="app-guide-card">
                        <?php if (!empty($section['eyebrow'])): ?>
                            <div class="app-guide-card-eyebrow"><?=htmlspecialchars((string) $section['eyebrow'])?></div>
                        <?php endif; ?>
                        <h3 class="app-guide-card-title"><?=htmlspecialchars((string) ($section['title'] ?? ''))?></h3>
                        <?php foreach ((array) ($section['paragraphs'] ?? []) as $paragraph): ?>
                            <p class="app-guide-card-text"><?=htmlspecialchars((string) $paragraph)?></p>
                        <?php endforeach; ?>
                        <?php if (!empty($section['steps'])): ?>
                            <ol class="app-guide-card-list app-guide-card-list-numbered">
                                <?php foreach ((array) $section['steps'] as $step): ?>
                                    <li><?=htmlspecialchars((string) $step)?></li>
                                <?php endforeach; ?>
                            </ol>
                        <?php endif; ?>
                        <?php if (!empty($section['bullets'])): ?>
                            <ul class="app-guide-card-list">
                                <?php foreach ((array) $section['bullets'] as $bullet): ?>
                                    <li><?=htmlspecialchars((string) $bullet)?></li>
                                <?php endforeach; ?>
                            </ul>
                        <?php endif; ?>
                        <?php if (!empty($section['feature_blocks'])): ?>
                            <div class="app-guide-feature-stack">
                                <?php foreach ((array) $section['feature_blocks'] as $featureBlock): ?>
                                    <article id="<?=htmlspecialchars((string) ($featureBlock['id'] ?? ''))?>" class="app-guide-feature-block">
                                        <h4 class="app-guide-feature-title"><?=htmlspecialchars((string) ($featureBlock['title'] ?? ''))?></h4>
                                        <?php foreach ((array) ($featureBlock['paragraphs'] ?? []) as $paragraph): ?>
                                            <p class="app-guide-card-text"><?=htmlspecialchars((string) $paragraph)?></p>
                                        <?php endforeach; ?>
                                        <?php if (!empty($featureBlock['bullets'])): ?>
                                            <ul class="app-guide-card-list">
                                                <?php foreach ((array) $featureBlock['bullets'] as $bullet): ?>
                                                    <li><?=htmlspecialchars((string) $bullet)?></li>
                                                <?php endforeach; ?>
                                            </ul>
                                        <?php endif; ?>
                                        <?php if (!empty($featureBlock['extra_title'])): ?>
                                            <div class="app-guide-feature-subtitle"><?=htmlspecialchars((string) $featureBlock['extra_title'])?></div>
                                        <?php endif; ?>
                                        <?php if (!empty($featureBlock['extra_bullets'])): ?>
                                            <ul class="app-guide-card-list">
                                                <?php foreach ((array) $featureBlock['extra_bullets'] as $bullet): ?>
                                                    <li><?=htmlspecialchars((string) $bullet)?></li>
                                                <?php endforeach; ?>
                                            </ul>
                                        <?php endif; ?>
                                        <?php if (!empty($featureBlock['note'])): ?>
                                            <div class="app-guide-note"><?=htmlspecialchars((string) $featureBlock['note'])?></div>
                                        <?php endif; ?>
                                    </article>
                                <?php endforeach; ?>
                            </div>
                        <?php endif; ?>
                    </section>
                <?php endforeach; ?>
            </div>
        </div>
    </details>
    <?php

    return (string) ob_get_clean();
}

function app_render_critical_startup_style() {
    static $cached = null;
    if ($cached !== null) {
        return $cached;
    }

    $cached = <<<'HTML'
<style>
html,body{margin:0;padding:0;min-height:100%;background:#f4f4f4}
html.login-page,body.login-page{background:linear-gradient(135deg,#6b21a8,#9333ea,#a855f7)}
html.home-page,body.home-page,html.chat-page,body.chat-page{background:linear-gradient(180deg,#0d1722 0%,#13202d 50%,#172635 100%)}
#app-page-loader.app-page-loader{position:fixed;inset:0;z-index:5000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;box-sizing:border-box;background:linear-gradient(180deg,rgba(244,244,244,.98),rgba(238,242,247,.96));color:#17324f;text-align:center;opacity:1;visibility:visible;transition:opacity .22s ease,visibility .22s ease}
.login-page #app-page-loader.app-page-loader{background:linear-gradient(135deg,rgba(107,33,168,.96),rgba(147,51,234,.94),rgba(168,85,247,.92));color:#fff}
.home-page #app-page-loader.app-page-loader,.chat-page #app-page-loader.app-page-loader{background:radial-gradient(circle at top left,rgba(71,111,156,.22),transparent 28%),radial-gradient(circle at top right,rgba(48,85,128,.16),transparent 30%),linear-gradient(180deg,rgba(13,23,34,.98) 0%,rgba(19,32,45,.97) 50%,rgba(23,38,53,.96) 100%);color:#f7f1e6}
#app-page-loader.app-page-loader.is-hidden{opacity:0;visibility:hidden;pointer-events:none}
#app-page-loader .app-page-loader-spinner{width:3rem;height:3rem;border-radius:50%;border:3px solid rgba(23,50,79,.14);border-top-color:#2563eb;animation:app-page-loader-spin .85s linear infinite}
.login-page #app-page-loader .app-page-loader-spinner,.home-page #app-page-loader .app-page-loader-spinner,.chat-page #app-page-loader .app-page-loader-spinner{border-color:rgba(255,255,255,.18);border-top-color:#fff}
#app-page-loader .app-page-loader-text{font-size:.95rem;font-weight:700;line-height:1.6}
@keyframes app-page-loader-spin{to{transform:rotate(360deg)}}
</style>
HTML;

    return $cached;
}

function app_render_pwa_head_tags() {
    static $cached = null;
    if ($cached !== null) {
        return $cached;
    }

    $manifestVersion = 0;
    $manifestPath = __DIR__ . '/manifest.webmanifest';
    if (is_file($manifestPath)) {
        $manifestVersion = max(0, (int) @filemtime($manifestPath));
    }

    $iconVersion = 0;
    $iconPath = __DIR__ . '/icon.png';
    if (is_file($iconPath)) {
        $iconVersion = max(0, (int) @filemtime($iconPath));
    }

    $appleTouchIconVersion = 0;
    $appleTouchIconPath = __DIR__ . '/apple-touch-icon.png';
    if (is_file($appleTouchIconPath)) {
        $appleTouchIconVersion = max(0, (int) @filemtime($appleTouchIconPath));
    }

    $manifestUrl = app_url('manifest.webmanifest');
    if ($manifestVersion > 0) {
        $manifestUrl .= '?v=' . $manifestVersion;
    }

    $iconUrl = app_url('icon.png');
    if ($iconVersion > 0) {
        $iconUrl .= '?v=' . $iconVersion;
    }

    $appleTouchIconUrl = app_url('apple-touch-icon.png');
    if ($appleTouchIconVersion > 0) {
        $appleTouchIconUrl .= '?v=' . $appleTouchIconVersion;
    }

    $cached = implode("\n", [
        '<meta name="application-name" content="Afteru">',
        '<meta name="theme-color" content="#0f172a">',
        '<meta name="mobile-web-app-capable" content="yes">',
        '<meta name="apple-mobile-web-app-capable" content="yes">',
        '<meta name="apple-mobile-web-app-status-bar-style" content="default">',
        '<meta name="apple-mobile-web-app-title" content="Afteru">',
        '<link rel="manifest" href="' . htmlspecialchars($manifestUrl) . '">',
        '<link rel="icon" href="' . htmlspecialchars($iconUrl) . '">',
        '<link rel="apple-touch-icon" sizes="180x180" href="' . htmlspecialchars($appleTouchIconUrl) . '">',
        app_render_critical_startup_style(),
    ]);

    return $cached;
}

function app_render_page_loader($message = 'در حال بارگذاری...') {
    $label = trim((string) $message);
    if ($label === '') {
        $label = 'در حال بارگذاری...';
    }

    ob_start();
    ?>
    <div id="app-page-loader" class="app-page-loader" aria-live="polite" aria-label="<?=htmlspecialchars($label)?>">
        <div class="app-page-loader-spinner" aria-hidden="true"></div>
        <div class="app-page-loader-text"><?=htmlspecialchars($label)?></div>
    </div>
    <?php

    return (string) ob_get_clean();
}

function app_render_page_loader_script() {
    $nonce = app_csp_nonce();

    return '<script nonce="' . htmlspecialchars($nonce) . '">(function(){var startedAt=Date.now();var queued=false;var hidden=false;function finishHide(){var loader=document.getElementById("app-page-loader");if(!loader){return;}loader.classList.add("is-hidden");window.setTimeout(function(){if(loader&&loader.parentNode){loader.parentNode.removeChild(loader);}},260);}function hideLoader(){if(hidden){return;}hidden=true;var remaining=Math.max(0,280-(Date.now()-startedAt));window.setTimeout(finishHide,remaining);}function queueHide(){if(queued||hidden){return;}queued=true;var raf=window.requestAnimationFrame||function(cb){return window.setTimeout(cb,16);};raf(function(){raf(hideLoader);});}document.addEventListener("DOMContentLoaded",function(){window.setTimeout(queueHide,140);});window.addEventListener("load",queueHide,{once:true});window.addEventListener("pageshow",queueHide);window.setTimeout(queueHide,7000);})();</script>';
}

function app_flash_set($key, $message) {
    if ($key === '') {
        return;
    }

    if (!isset($_SESSION['app_flash']) || !is_array($_SESSION['app_flash'])) {
        $_SESSION['app_flash'] = [];
    }

    $_SESSION['app_flash'][(string) $key] = (string) $message;
}

function app_flash_pull($key, $default = '') {
    $key = (string) $key;
    if ($key === '' || !isset($_SESSION['app_flash']) || !is_array($_SESSION['app_flash'])) {
        return $default;
    }

    if (!array_key_exists($key, $_SESSION['app_flash'])) {
        return $default;
    }

    $value = $_SESSION['app_flash'][$key];
    unset($_SESSION['app_flash'][$key]);
    if (empty($_SESSION['app_flash'])) {
        unset($_SESSION['app_flash']);
    }

    return is_string($value) ? $value : $default;
}

function app_user_agent() {
    return (string) ($_SERVER['HTTP_USER_AGENT'] ?? '');
}

function app_is_ios_request() {
    $userAgent = app_user_agent();
    if ($userAgent === '') {
        return false;
    }

    if (preg_match('/\b(iPhone|iPad|iPod)\b/i', $userAgent) === 1) {
        return true;
    }

    return stripos($userAgent, 'Macintosh') !== false && stripos($userAgent, 'Mobile/') !== false;
}

function app_is_android_request() {
    $userAgent = app_user_agent();
    if ($userAgent === '') {
        return false;
    }

    return stripos($userAgent, 'Android') !== false;
}

function app_video_upload_allowed_emails_file() {
    return APP_VIDEO_UPLOAD_ALLOWED_EMAILS_FILE;
}

function app_default_video_upload_allowed_emails() {
    return [];
}

function app_normalize_admin_note($value, $maxLength = 160) {
    $value = trim((string) $value);
    if ($value === '') {
        return '';
    }

    $value = preg_replace('/\s+/u', ' ', $value);
    if (function_exists('mb_substr')) {
        return mb_substr($value, 0, max(1, (int) $maxLength));
    }

    return substr($value, 0, max(1, (int) $maxLength));
}

function app_default_video_upload_allowed_email_entries() {
    $entries = [];
    foreach (app_default_video_upload_allowed_emails() as $email) {
        $normalizedEmail = normalize_email($email);
        if ($normalizedEmail === '') {
            continue;
        }

        $entries[] = [
            'email' => $normalizedEmail,
            'note' => '',
        ];
    }

    return $entries;
}

function app_normalize_managed_email_entries($items) {
    $items = is_array($items) ? $items : [];
    $entries = [];
    $seen = [];

    foreach ($items as $item) {
        $email = '';
        $note = '';

        if (is_array($item)) {
            $email = normalize_email($item['email'] ?? '');
            $note = app_normalize_admin_note($item['note'] ?? '');
        } else {
            $email = normalize_email($item);
        }

        if ($email === '' || isset($seen[$email])) {
            continue;
        }

        $entries[] = [
            'email' => $email,
            'note' => $note,
        ];
        $seen[$email] = true;
    }

    usort($entries, function ($left, $right) {
        return strcmp((string) ($left['email'] ?? ''), (string) ($right['email'] ?? ''));
    });

    return $entries;
}

function app_managed_email_entries($path, $defaultEntries = []) {
    $state = app_json_file_state($path);
    if (($state['state'] ?? '') === 'ok') {
        return app_normalize_managed_email_entries($state['data'] ?? []);
    }

    return app_normalize_managed_email_entries($defaultEntries);
}

function app_store_managed_email_entries($path, $entries) {
    json_write_file((string) $path, app_normalize_managed_email_entries($entries));
}

function app_video_upload_allowed_email_entries() {
    return app_managed_email_entries(
        app_video_upload_allowed_emails_file(),
        app_default_video_upload_allowed_email_entries()
    );
}

function app_set_video_upload_allowed_email_entries($entries) {
    app_store_managed_email_entries(app_video_upload_allowed_emails_file(), $entries);
}

function app_set_video_upload_allowed_emails($emails) {
    $entries = [];
    foreach (normalize_email_list($emails) as $email) {
        $entries[] = [
            'email' => $email,
            'note' => '',
        ];
    }

    app_set_video_upload_allowed_email_entries($entries);
}

function app_add_video_upload_allowed_email($email, $note = '') {
    $email = normalize_email($email);
    $note = app_normalize_admin_note($note);
    if ($email === '') {
        return false;
    }

    $entries = app_video_upload_allowed_email_entries();
    foreach ($entries as $entry) {
        if (($entry['email'] ?? '') === $email) {
            return false;
        }
    }

    $entries[] = [
        'email' => $email,
        'note' => $note,
    ];
    app_set_video_upload_allowed_email_entries($entries);
    return true;
}

function app_video_upload_allowed_email_note($email) {
    $email = normalize_email($email);
    if ($email === '') {
        return '';
    }

    foreach (app_video_upload_allowed_email_entries() as $entry) {
        if (($entry['email'] ?? '') === $email) {
            return (string) ($entry['note'] ?? '');
        }
    }

    return '';
}

function app_update_video_upload_allowed_email_note($email, $note) {
    $email = normalize_email($email);
    $note = app_normalize_admin_note($note);
    if ($email === '') {
        return false;
    }

    $entries = app_video_upload_allowed_email_entries();
    $updated = false;

    foreach ($entries as &$entry) {
        if (normalize_email($entry['email'] ?? '') !== $email) {
            continue;
        }

        $entry['note'] = $note;
        $updated = true;
        break;
    }
    unset($entry);

    if (!$updated) {
        return false;
    }

    app_set_video_upload_allowed_email_entries($entries);
    return true;
}

function app_remove_video_upload_allowed_email($email) {
    $email = normalize_email($email);
    if ($email === '') {
        return false;
    }

    $entries = array_values(array_filter(app_video_upload_allowed_email_entries(), function ($entry) use ($email) {
        return normalize_email($entry['email'] ?? '') !== $email;
    }));

    app_set_video_upload_allowed_email_entries($entries);
    return true;
}

function app_video_upload_allowed_emails() {
    $emails = [];
    foreach (app_video_upload_allowed_email_entries() as $entry) {
        $email = normalize_email($entry['email'] ?? '');
        if ($email !== '') {
            $emails[] = $email;
        }
    }

    return $emails;
}

function app_settings_admin_emails() {
    return [
        normalize_email('aliologys@gmail.com'),
        normalize_email('admin@afteru.ir'),
    ];
}

function app_can_access_settings_admin_panel($email) {
    $email = normalize_email($email);
    return $email !== '' && in_array($email, app_settings_admin_emails(), true);
}

function app_admin_user_directory_page($viewerEmail, $users, $search = '', $page = 1, $perPage = 10) {
    if (!app_can_access_settings_admin_panel($viewerEmail)) {
        return null;
    }

    if (app_user_storage_mode() !== 'json') {
        try {
            return app_user_storage_db_fetch_user_directory_page($search, $page, $perPage);
        } catch (Throwable $error) {
            if (app_user_storage_mode() !== 'hybrid') {
                throw $error;
            }
        }
    }

    $search = strtolower(trim((string) $search));
    $page = max(1, (int) $page);
    $perPage = max(1, min(100, (int) $perPage));
    $rows = [];

    foreach ((is_array($users) ? $users : []) as $user) {
        if (!is_array($user)) {
            continue;
        }

        $email = normalize_email($user['email'] ?? '');
        if ($email === '') {
            continue;
        }

        if ($search !== '' && strpos($email, $search) === false) {
            continue;
        }

        $name = normalize_name($user['name'] ?? '');
        $displayLabel = $name !== '' ? $name : $email;
        $rows[] = [
            'email' => $email,
            'name' => $name,
            'avatar_url' => app_user_profile_image_url($user),
            'avatar_initial' => app_avatar_initial($displayLabel),
        ];
    }

    usort($rows, function ($left, $right) {
        return strcmp((string) ($left['email'] ?? ''), (string) ($right['email'] ?? ''));
    });

    $total = count($rows);
    $totalPages = max(1, (int) ceil($total / $perPage));
    $page = min($page, $totalPages);
    $offset = ($page - 1) * $perPage;

    return [
        'users' => array_slice($rows, $offset, $perPage),
        'pagination' => [
            'page' => $page,
            'per_page' => $perPage,
            'total' => $total,
            'total_pages' => $totalPages,
            'query' => $search,
        ],
    ];
}

function app_admin_managed_email_entries_page($viewerEmail, $entries, $search = '', $page = 1, $perPage = 5) {
    if (!app_can_access_settings_admin_panel($viewerEmail)) {
        return null;
    }

    $search = strtolower(trim((string) $search));
    $page = max(1, (int) $page);
    $perPage = max(1, min(100, (int) $perPage));
    $rows = [];

    foreach (app_normalize_managed_email_entries($entries) as $entry) {
        $email = normalize_email($entry['email'] ?? '');
        if ($email === '') {
            continue;
        }

        $note = app_normalize_admin_note($entry['note'] ?? '');
        $emailSearch = strtolower($email);
        $noteSearch = strtolower($note);
        if ($search !== '' && strpos($emailSearch, $search) === false && strpos($noteSearch, $search) === false) {
            continue;
        }

        $rows[] = [
            'email' => $email,
            'note' => $note,
        ];
    }

    $total = count($rows);
    $totalPages = max(1, (int) ceil($total / $perPage));
    $page = min($page, $totalPages);
    $offset = ($page - 1) * $perPage;

    return [
        'entries' => array_slice($rows, $offset, $perPage),
        'pagination' => [
            'page' => $page,
            'per_page' => $perPage,
            'total' => $total,
            'total_pages' => $totalPages,
            'query' => $search,
        ],
    ];
}

function app_site_flags() {
    return json_read_file(APP_SITE_FLAGS_FILE, []);
}

function app_global_video_upload_enabled() {
    $flags = app_site_flags();
    return !empty($flags['global_video_upload_enabled']);
}

function app_set_global_video_upload_enabled($enabled) {
    json_update_file(APP_SITE_FLAGS_FILE, [], function ($flags) use ($enabled) {
        $flags = is_array($flags) ? $flags : [];
        $flags['global_video_upload_enabled'] = (bool) $enabled;
        return $flags;
    });
}

function app_elevated_media_upload_allowed_emails() {
    return app_video_upload_allowed_emails();
}

function app_extended_media_retention_allowed_emails() {
    return app_video_upload_allowed_emails();
}

function app_can_user_upload_video($email) {
    $email = normalize_email($email);
    if ($email === '') {
        return false;
    }

    if (app_global_video_upload_enabled()) {
        return true;
    }

    return in_array($email, normalize_email_list(app_video_upload_allowed_emails()), true);
}

function app_media_upload_resource_limit_exempt_emails() {
    return app_video_upload_allowed_emails();
}

function app_is_media_upload_resource_limit_exempt($email) {
    $email = normalize_email($email);
    return $email !== '' && in_array($email, normalize_email_list(app_media_upload_resource_limit_exempt_emails()), true);
}

function app_media_upload_resource_user_key($email) {
    $email = normalize_email($email);
    return $email === '' ? '' : sha1($email);
}

function app_media_upload_resource_lock_path($email) {
    $userKey = app_media_upload_resource_user_key($email);
    if ($userKey === '') {
        return '';
    }

    return APP_MEDIA_UPLOAD_RESOURCE_DIR . '/' . $userKey . '.lock';
}

function app_acquire_media_upload_resource_slot($email) {
    $email = normalize_email($email);
    if ($email === '' || app_is_media_upload_resource_limit_exempt($email)) {
        return null;
    }

    ensure_directory(APP_MEDIA_UPLOAD_RESOURCE_DIR);
    $lockPath = app_media_upload_resource_lock_path($email);
    if ($lockPath === '') {
        return null;
    }

    $lockHandle = fopen($lockPath, 'c+');
    if ($lockHandle === false) {
        throw new RuntimeException('بررسی محدودیت آپلود انجام نشد.');
    }

    try {
        if (!flock($lockHandle, LOCK_EX)) {
            throw new RuntimeException('بررسی محدودیت آپلود انجام نشد.');
        }
        return [
            'lock_handle' => $lockHandle,
        ];
    } catch (Throwable $error) {
        flock($lockHandle, LOCK_UN);
        fclose($lockHandle);
        throw $error;
    }
}

function app_release_media_upload_resource_slot($slot) {
    if (!is_array($slot)) {
        return;
    }

    $lockHandle = $slot['lock_handle'] ?? null;

    if (is_resource($lockHandle)) {
        flock($lockHandle, LOCK_UN);
        fclose($lockHandle);
    }
}

function app_has_elevated_media_upload_limits($email) {
    $email = normalize_email($email);
    return $email !== '' && in_array($email, normalize_email_list(app_elevated_media_upload_allowed_emails()), true);
}

function app_has_extended_media_retention($email) {
    $email = normalize_email($email);
    return $email !== '' && in_array($email, normalize_email_list(app_extended_media_retention_allowed_emails()), true);
}

function app_effective_media_ttl_seconds($email = '') {
    return app_has_extended_media_retention($email) ? APP_EXTENDED_MEDIA_TTL_SECONDS : APP_IMAGE_TTL_SECONDS;
}

function app_effective_voice_ttl_seconds($email = '') {
    return app_has_extended_media_retention($email) ? APP_EXTENDED_MEDIA_TTL_SECONDS : APP_VOICE_TTL_SECONDS;
}

function app_effective_media_retention_hours($email = '') {
    return (int) round(app_effective_media_ttl_seconds($email) / 3600);
}

function app_media_expiration_index_path() {
    return APP_STORAGE_DIR . '/media-expirations.json';
}

function app_media_expiration_index_entries() {
    $entries = json_read_file(app_media_expiration_index_path(), []);
    if (!is_array($entries)) {
        return [];
    }

    $normalized = [];
    foreach ($entries as $path => $expiresAt) {
        $path = (string) $path;
        $expiresAt = max(0, (int) $expiresAt);
        if ($path === '' || $expiresAt <= 0) {
            continue;
        }
        $normalized[$path] = $expiresAt;
    }

    return $normalized;
}

function app_store_media_expiration_index_entries($entries) {
    $entries = is_array($entries) ? $entries : [];
    ksort($entries, SORT_STRING);

    $currentEntries = app_media_expiration_index_entries();
    ksort($currentEntries, SORT_STRING);
    if ($currentEntries === $entries) {
        return;
    }

    json_write_file(app_media_expiration_index_path(), $entries);
}

function app_register_media_expiration($path, $expiresAt) {
    $path = (string) $path;
    $expiresAt = max(0, (int) $expiresAt);
    if ($path === '' || $expiresAt <= 0) {
        return;
    }

    try {
        json_update_file(app_media_expiration_index_path(), [], function ($entries) use ($path, $expiresAt) {
            $entries = is_array($entries) ? $entries : [];
            $entries[$path] = $expiresAt;
            return $entries;
        });
    } catch (RuntimeException $exception) {
        // Media expiry tracking is best-effort. If storage is temporarily full,
        // keep the upload readable instead of failing the request here.
    }
}

function app_unregister_media_expiration($path) {
    $path = (string) $path;
    if ($path === '') {
        return;
    }

    try {
        json_update_file(app_media_expiration_index_path(), [], function ($entries) use ($path) {
            $entries = is_array($entries) ? $entries : [];
            unset($entries[$path]);
            return $entries;
        });
    } catch (RuntimeException $exception) {
        // Cleanup bookkeeping should never turn read/delete paths into fatals.
    }
}

function app_media_expiry_sidecar_path($path) {
    return (string) $path . '.xpr';
}

function app_media_file_explicit_expiration_timestamp($path, $now = null) {
    $path = (string) $path;
    if ($path === '' || !is_file($path)) {
        return 0;
    }

    // New method: read expiry from sidecar file (preserves real mtime).
    $sidecarPath = app_media_expiry_sidecar_path($path);
    if (is_file($sidecarPath)) {
        $raw = @file_get_contents($sidecarPath);
        if ($raw !== false) {
            $expiry = max(0, (int) trim($raw));
            if ($expiry > 0) {
                return $expiry;
            }
        }
    }

    // Backward compat: fall back to the old mtime-offset trick for files
    // that were marked before the sidecar method was introduced.
    $now = $now === null ? time() : max(0, (int) $now);
    $modifiedAt = @filemtime($path);
    if ($modifiedAt === false) {
        return 0;
    }

    $threshold = $now + 31536000;
    if ($modifiedAt > $threshold) {
        return max(0, (int) $modifiedAt - APP_MEDIA_EXPIRY_MARKER_OFFSET);
    }

    return 0;
}

function app_mark_media_file_expiration($path, $expiresAt) {
    $path = (string) $path;
    $expiresAt = max(0, (int) $expiresAt);
    if ($path === '' || !is_file($path) || $expiresAt <= 0) {
        return;
    }

    // Keep expiry in a single shared index instead of creating one sidecar
    // file per upload.
    app_register_media_expiration($path, $expiresAt);
}

function app_media_file_should_be_deleted_by_cleanup($path, $defaultTtlSeconds, $now = null) {
    $path = (string) $path;
    $defaultTtlSeconds = max(1, (int) $defaultTtlSeconds);
    $now = $now === null ? time() : max(0, (int) $now);
    if ($path === '' || !is_file($path)) {
        return false;
    }

    $explicitExpiresAt = app_media_file_explicit_expiration_timestamp($path, $now);
    if ($explicitExpiresAt > 0) {
        return $explicitExpiresAt <= $now;
    }

    $modifiedAt = @filemtime($path);
    if ($modifiedAt === false) {
        return false;
    }

    return $modifiedAt <= ($now - $defaultTtlSeconds);
}

function app_effective_image_upload_max_bytes($email = '') {
    return APP_IMAGE_UPLOAD_MAX_BYTES * (app_has_elevated_media_upload_limits($email) ? APP_ELEVATED_MEDIA_UPLOAD_MULTIPLIER : 1);
}

function app_effective_video_upload_max_bytes($email = '') {
    return APP_VIDEO_UPLOAD_MAX_BYTES * (app_has_elevated_media_upload_limits($email) ? APP_ELEVATED_MEDIA_UPLOAD_MULTIPLIER : 1);
}

function app_supported_image_upload_max_bytes() {
    return APP_IMAGE_UPLOAD_MAX_BYTES * APP_ELEVATED_MEDIA_UPLOAD_MULTIPLIER;
}

function app_supported_video_upload_max_bytes() {
    return APP_VIDEO_UPLOAD_MAX_BYTES * APP_ELEVATED_MEDIA_UPLOAD_MULTIPLIER;
}

function app_format_upload_limit_label($bytes) {
    $megabytes = max(0, (float) $bytes) / 1048576;
    if ($megabytes <= 0) {
        return '0MB';
    }

    if (round($megabytes) === $megabytes) {
        return (string) round($megabytes) . 'MB';
    }

    return number_format($megabytes, 1, '.', '') . 'MB';
}

function app_is_embedded_app_request() {
    $userAgent = app_user_agent();
    if ($userAgent === '') {
        return false;
    }

    if (stripos($userAgent, 'AfteruAppWebView') !== false) {
        return true;
    }

    return preg_match('/(?:;\\s*wv\\)|\\bwv\\b)/i', $userAgent) === 1;
}

function app_download_url() {
    return 'https://afteru.ir/app.apk';
}

function app_download_meta_cache_path() {
    return APP_STORAGE_DIR . '/.app-download-meta.json';
}

function app_site_notice_updated_timestamp() {
    return (new DateTimeImmutable('2026-05-26 19:15:02', new DateTimeZone('Europe/Berlin')))->getTimestamp();
}

function app_site_notice_primary_text() {
    return "این پلتفرم از اولین روز تا امروز، بدون هیچ تیمی و به\u{200c} صورت کاملاً مستقل توسط من توسعه داده و نگهداری شده است.\nنه تیم توسعه\u{200c}ای در کار است، نه طراح و نه حمایت مالی و این مسیر را به\u{200c}تنهایی پیش برده\u{200c}ام، با امید به اینکه بتواند برای دیگران مفید باشد.\nباور عمیقی به دسترسی آزاد دارم؛ به همین دلیل این سرویس همیشه رایگان خواهد ماند و هیچ برنامه\u{200c}ای برای پریمیوم کردن یا جذب حمایت مالی ندارم و نخواهم داشت.\nهمچنین تأکید می‌کنم که این پروژه هرگز برای کسب شهرت، درآمد یا هیچ منفعت شخصی دیگری استفاده نخواهد شد. این صرفاً یک راه‌حل موقتی برای شرایط فعلی محدودیت اینترنت است و به محض بازگشت اینترنت آزاد، این سرویس نیز متوقف خواهد شد.\nتمام امکانات فعلی و هر آنچه در آینده اضافه شود، بدون هیچ هزینه\u{200c}ای در اختیار همه خواهد بود.\nاین پروژه برای من یک سرویس نیست، بلکه کاری است که با علاقه و برای استفاده همه ساخته شده است💛";
}

function app_site_notice_items() {
    return [
        'آپدیت مهم: برای حفظ امنیت و حریم خصوصی شما، تمامی پیام‌ها (شامل متن، تصویر، فایل‌های PDF و پیام‌های صوتی) و هر نوع فایل ارسالی، در ۳ مرحله رمزنگاری می‌شوند تا اطلاعات شما کاملاً محافظت شود. همچنین یک سیستم هوشمند محافظتی در نظر گرفته شده است: اگر سیستم هرگونه دسترسی غیرمجاز یا رفتار مشکوک را تشخیص دهد، به‌صورت خودکار پروفایل و تمام اطلاعات مرتبط با آن را حذف می‌کند. به زبان ساده، این یعنی اگر کسی بخواهد به حساب شما دسترسی غیرمجاز پیدا کند، سیستم قبل از هرگونه سوءاستفاده، اطلاعات را پاک می‌کند تا از شما محافظت شود.',
        'تصاویر، فایل‌های PDF، فایل‌های صوتی و پیام‌های صوتی پس از ۲۴ ساعت به‌صورت خودکار حذف می‌شوند. این کار برای آزادسازی منابع سرور و حفظ پایداری و رایگان ماندن سرویس انجام می‌شود.',
        'برای سبک نگه داشتن سرویس و کاهش فشار روی سرور، تاریخچه چت‌های خصوصی و گروهی فقط تا ۷ روز نگهداری می‌شود و پیام‌ها و فایل‌های قدیمی‌تر به‌صورت خودکار هر روز پاک خواهند شد.',
    ];
}

function app_site_notice_admin_avatar_path() {
    $filename = trim((string) APP_SITE_NOTICE_ADMIN_AVATAR_FILE);
    if ($filename === '' || preg_match('/^[a-z0-9._-]+$/i', $filename) !== 1) {
        return '';
    }

    $path = APP_PROFILE_IMAGE_DIR . '/' . $filename;
    return is_file($path) ? $path : '';
}

function app_site_notice_admin_avatar_mime() {
    $path = app_site_notice_admin_avatar_path();
    if ($path === '') {
        return '';
    }

    if (class_exists('finfo')) {
        $finfo = new finfo(FILEINFO_MIME_TYPE);
        $mime = (string) $finfo->file($path);
        if ($mime !== '') {
            return $mime;
        }
    }

    $ext = strtolower((string) pathinfo($path, PATHINFO_EXTENSION));
    $fallbackMap = [
        'jpg' => 'image/jpeg',
        'jpeg' => 'image/jpeg',
        'png' => 'image/png',
        'webp' => 'image/webp',
        'gif' => 'image/gif',
    ];

    return $fallbackMap[$ext] ?? 'application/octet-stream';
}

function app_site_notice_admin_avatar_url() {
    $path = app_site_notice_admin_avatar_path();
    if ($path === '') {
        return '';
    }

    return app_url('api', [
        'action' => 'site_notice_admin_avatar',
        'v' => (string) max(0, (int) @filemtime($path)),
    ]);
}

function app_parse_http_date_to_timestamp($value) {
    if (!is_string($value) || trim($value) === '') {
        return 0;
    }

    $timestamp = strtotime($value);
    return $timestamp === false ? 0 : (int) $timestamp;
}

function app_fetch_remote_last_modified_timestamp($url) {
    if (!is_string($url) || $url === '') {
        return 0;
    }

    $context = stream_context_create([
        'http' => [
            'method' => 'HEAD',
            'timeout' => 4,
            'ignore_errors' => true,
            'header' => "User-Agent: AfteruServer/1.0\r\n",
        ],
        'ssl' => [
            'verify_peer' => true,
            'verify_peer_name' => true,
        ],
    ]);

    $headers = @get_headers($url, true, $context);
    if (!is_array($headers)) {
        return 0;
    }

    $lastModified = $headers['Last-Modified'] ?? $headers['last-modified'] ?? '';
    if (is_array($lastModified)) {
        $lastModified = end($lastModified);
    }

    return app_parse_http_date_to_timestamp((string) $lastModified);
}

function app_latest_app_update_timestamp() {
    static $resolvedTimestamp = null;
    if ($resolvedTimestamp !== null) {
        return $resolvedTimestamp;
    }

    $localTimestamp = 0;
    foreach ([
        __DIR__ . '/app.apk',
        __DIR__ . '/android-app/app/build/outputs/apk/debug/app-debug.apk',
    ] as $localApkPath) {
        if (!is_file($localApkPath)) {
            continue;
        }

        $localTimestamp = max($localTimestamp, max(0, (int) @filemtime($localApkPath)));
    }

    $cachePath = app_download_meta_cache_path();
    $cached = json_read_file($cachePath, []);
    $cachedTimestamp = max(0, (int) ($cached['last_modified'] ?? 0));
    $cachedFetchedAt = max(0, (int) ($cached['fetched_at'] ?? 0));
    $now = time();

    if ($localTimestamp > 0) {
        if ($cachedTimestamp !== $localTimestamp) {
            json_write_file($cachePath, [
                'last_modified' => $localTimestamp,
                'fetched_at' => $now,
            ]);
        }
        $resolvedTimestamp = $localTimestamp;
        return $resolvedTimestamp;
    }

    if ($cachedTimestamp > 0 && ($now - $cachedFetchedAt) < 900) {
        $resolvedTimestamp = $cachedTimestamp;
        return $resolvedTimestamp;
    }

    if ($cachedTimestamp > 0) {
        $resolvedTimestamp = $cachedTimestamp;
        return $resolvedTimestamp;
    }

    // Avoid outbound network calls during page rendering.
    // This timestamp is informational only, so returning a stale-or-empty value is preferable
    // to blocking the request on a remote HEAD probe.
    $resolvedTimestamp = 0;
    return $resolvedTimestamp;
}

function app_format_persian_datetime($timestamp) {
    $timestamp = max(0, (int) $timestamp);
    if ($timestamp <= 0) {
        return '';
    }

    if (class_exists('IntlDateFormatter')) {
        $formatter = new IntlDateFormatter(
            'fa_IR@calendar=persian',
            IntlDateFormatter::NONE,
            IntlDateFormatter::NONE,
            'Asia/Tehran',
            IntlDateFormatter::TRADITIONAL,
            'yyyy/MM/dd HH:mm'
        );
        if ($formatter) {
            $formatted = $formatter->format($timestamp);
            if (is_string($formatted) && $formatted !== '') {
                return $formatted;
            }
        }
    }

    $date = new DateTime('@' . $timestamp);
    $date->setTimezone(new DateTimeZone('Asia/Tehran'));
    return $date->format('Y/m/d H:i');
}

function ensure_directory($dir) {
    if (!is_dir($dir)) {
        mkdir($dir, 0700, true);
    }
}

function json_decode_array($json, $default) {
    if (!is_string($json) || $json === '') {
        return $default;
    }

    $decoded = json_decode($json, true);
    return is_array($decoded) ? $decoded : $default;
}

function &app_json_read_cache() {
    static $cache = [];
    return $cache;
}

function app_clear_json_read_cache($path = null) {
    $cache = &app_json_read_cache();
    if ($path === null) {
        $cache = [];
        return;
    }

    unset($cache[(string) $path]);
}

function app_guarded_json_file_label($path) {
    $path = (string) $path;
    $labels = [
        APP_USERS_FILE => 'users',
        APP_GROUPS_FILE => 'groups',
        APP_SITE_FLAGS_FILE => 'site-flags',
    ];

    return $labels[$path] ?? '';
}

function app_log_guarded_json_event($path, $event, $details = []) {
    $path = (string) $path;
    $label = app_guarded_json_file_label($path);
    $details = is_array($details) ? $details : [];
    $details['path'] = $path;

    if ($label === 'users') {
        app_log_users_file_event($event, $details);
        return;
    }

    if ($label !== '') {
        $details['file'] = $label;
    }
    app_log_storage_file_event($event, $details);
}

function app_json_file_state($path) {
    $path = (string) $path;
    clearstatcache(false, $path);
    static $stateCache = [];

    if (!is_file($path)) {
        $stateCache[$path] = [
            'mtime' => null,
            'size' => null,
            'state' => [
                'state' => 'missing',
                'data' => [],
            ],
        ];
        return [
            'state' => 'missing',
            'data' => [],
        ];
    }

    $mtime = @filemtime($path);
    $size = @filesize($path);
    if (
        isset($stateCache[$path])
        && $stateCache[$path]['mtime'] === $mtime
        && $stateCache[$path]['size'] === $size
    ) {
        return $stateCache[$path]['state'];
    }

    $contents = @file_get_contents($path);
    if (!is_string($contents)) {
        $state = [
            'state' => 'unreadable',
            'data' => [],
        ];
        $stateCache[$path] = [
            'mtime' => $mtime,
            'size' => $size,
            'state' => $state,
        ];
        return $state;
    }

    $decoded = json_decode($contents, true);
    if (!is_array($decoded)) {
        $state = [
            'state' => 'invalid',
            'data' => [],
        ];
        $stateCache[$path] = [
            'mtime' => $mtime,
            'size' => $size,
            'state' => $state,
        ];
        return $state;
    }

    $state = [
        'state' => 'ok',
        'data' => $decoded,
    ];
    $stateCache[$path] = [
        'mtime' => $mtime,
        'size' => $size,
        'state' => $state,
    ];
    return $state;
}

function app_groups_cache_path() {
    return APP_STORAGE_DIR . '/cache/groups-index.json';
}

function app_groups_cache_version_path() {
    return APP_STORAGE_DIR . '/cache/groups-version.json';
}

function app_groups_cache_version_now() {
    return max(1, (int) floor(microtime(true) * 1000));
}

function app_groups_cache_current_version() {
    static $cachedVersion = null;
    static $cachedMtime = null;
    static $cachedSize = null;

    $path = app_groups_cache_version_path();
    if (!is_file($path)) {
        $cachedVersion = 0;
        $cachedMtime = null;
        $cachedSize = null;
        return 0;
    }

    clearstatcache(false, $path);
    $mtime = @filemtime($path);
    $size = @filesize($path);
    if ($cachedVersion !== null && $cachedMtime === $mtime && $cachedSize === $size) {
        return $cachedVersion;
    }

    $payload = json_read_file($path, []);
    $cachedVersion = max(0, (int) ($payload['version'] ?? 0));
    $cachedMtime = $mtime;
    $cachedSize = $size;
    return $cachedVersion;
}

function app_touch_groups_cache_version($version = 0) {
    $path = app_groups_cache_version_path();
    $nextVersion = max((int) $version, app_groups_cache_version_now());
    $storedVersion = 0;

    try {
        json_update_file($path, [], function ($payload) use ($nextVersion, &$storedVersion) {
            $payload = is_array($payload) ? $payload : [];
            $currentVersion = max(0, (int) ($payload['version'] ?? 0));
            $storedVersion = max($currentVersion, $nextVersion);
            $payload['version'] = $storedVersion;
            return $payload;
        });
    } catch (RuntimeException $exception) {
        return app_groups_cache_current_version();
    }

    return $storedVersion;
}

function app_groups_cache_signature_for_paths($paths) {
    $paths = is_array($paths) ? $paths : [];
    $parts = [];
    foreach ($paths as $path) {
        $path = (string) $path;
        if ($path === '' || !is_file($path)) {
            continue;
        }

        clearstatcache(false, $path);
        $parts[] = basename($path) . ':' . max(0, (int) @filesize($path)) . ':' . max(0, (int) @filemtime($path));
    }

    sort($parts, SORT_STRING);
    return hash('sha256', implode('|', $parts));
}

function app_groups_cache_signature() {
    $groupsFileSignature = 'missing';
    if (is_file(APP_GROUPS_FILE)) {
        clearstatcache(false, APP_GROUPS_FILE);
        $groupsFileSignature = max(0, (int) @filesize(APP_GROUPS_FILE)) . ':' . max(0, (int) @filemtime(APP_GROUPS_FILE));
    }

    return hash('sha256', implode('|', [
        'groups:' . $groupsFileSignature,
        'version:' . app_groups_cache_current_version(),
    ]));
}

function &app_groups_request_cache() {
    static $cache = [
        'signature' => '',
        'groups' => null,
    ];
    return $cache;
}

function app_clear_groups_cache() {
    $cache = &app_groups_request_cache();
    $cache = [
        'signature' => '',
        'groups' => null,
    ];
}

function app_users_file_state() {
    return app_json_file_state(APP_USERS_FILE);
}

function app_has_nonempty_json_backup($path = '') {
    $path = (string) $path;

    if ($path === APP_USERS_FILE) {
        foreach (glob(app_users_file_backup_dir() . '/users-*.json') ?: [] as $backupPath) {
            if (is_file($backupPath) && max(0, (int) @filesize($backupPath)) > 0) {
                return true;
            }
        }

        foreach (glob(app_users_zip_backup_dir() . '/users-backup-*.zip') ?: [] as $backupPath) {
            if (is_file($backupPath) && max(0, (int) @filesize($backupPath)) > 0) {
                return true;
            }
        }
    }

    return false;
}

function app_has_nonempty_users_backup() {
    return app_has_nonempty_json_backup(APP_USERS_FILE);
}

function app_backup_guarded_json_file($path) {
    return;
}

function app_assert_guarded_json_file_safe_to_modify($path, $operation) {
    $path = (string) $path;
    $label = app_guarded_json_file_label($path);
    if ($label === '') {
        return;
    }

    $state = app_json_file_state($path);
    $hasBackup = app_has_nonempty_json_backup($path);
    if (($state['state'] ?? '') === 'ok') {
        if (!empty($state['data']) || !$hasBackup) {
            return;
        }

        app_log_guarded_json_event($path, 'mutation-blocked', [
            'operation' => (string) $operation,
            'reason' => 'suspicious-empty-file',
        ]);

        throw new RuntimeException('Refusing to modify guarded JSON file because it is unexpectedly empty while backups exist.');
    }

    if (($state['state'] ?? '') === 'missing' && !$hasBackup) {
        return;
    }

    app_log_guarded_json_event($path, 'mutation-blocked', [
        'operation' => (string) $operation,
        'reason' => (string) ($state['state'] ?? 'unknown'),
    ]);

    throw new RuntimeException('Refusing to modify guarded JSON file because it is missing or invalid.');
}

function app_assert_users_file_safe_to_modify($operation) {
    app_assert_guarded_json_file_safe_to_modify(APP_USERS_FILE, $operation);
}

function app_json_lock_path($path) {
    $path = (string) $path;
    return dirname($path) . '/.' . basename($path) . '.lock';
}

function app_json_encode_for_storage($data) {
    $encoded = json_encode($data, APP_JSON_STORAGE_FLAGS);
    if (!is_string($encoded)) {
        throw new RuntimeException('Unable to encode JSON data.');
    }

    return $encoded;
}

function app_write_json_file_atomically($path, $encodedContents) {
    $path = (string) $path;
    $encodedContents = (string) $encodedContents;
    ensure_directory(dirname($path));
    app_cleanup_stale_atomic_write_temp_files($path);

    $tempPath = tempnam(dirname($path), basename($path) . '.tmp.');
    if ($tempPath === false) {
        throw new RuntimeException('Unable to create temporary file.');
    }

    $existingMode = is_file($path) ? (@fileperms($path) & 0777) : 0600;

    try {
        $handle = fopen($tempPath, 'wb');
        if ($handle === false) {
            throw new RuntimeException('Unable to open temporary file.');
        }

        try {
            $totalBytes = strlen($encodedContents);
            $offset = 0;
            while ($offset < $totalBytes) {
                $bytesWritten = @fwrite($handle, substr($encodedContents, $offset));
                if ($bytesWritten === false || $bytesWritten <= 0) {
                    throw new RuntimeException('Unable to fully write JSON data.');
                }
                $offset += $bytesWritten;
            }

            fflush($handle);
            if (function_exists('fsync')) {
                @fsync($handle);
            }
        } finally {
            fclose($handle);
        }

        @chmod($tempPath, $existingMode);
        ensure_directory(dirname($path));
        if (!rename($tempPath, $path)) {
            clearstatcache(false, dirname($path));
            ensure_directory(dirname($path));
            if (!rename($tempPath, $path)) {
                throw new RuntimeException('Unable to replace JSON file atomically.');
            }
        }
    } finally {
        if (is_file($tempPath)) {
            @unlink($tempPath);
        }
    }

    clearstatcache(false, $path);
    app_clear_json_read_cache($path);
}

function json_read_file($path, $default = []) {
    if (!file_exists($path)) {
        return $default;
    }

    $cache = &app_json_read_cache();
    clearstatcache(false, $path);
    $mtime = @filemtime($path);
    $size = @filesize($path);

    if (isset($cache[$path]) && $cache[$path]['mtime'] === $mtime && $cache[$path]['size'] === $size) {
        if ($cache[$path]['is_valid']) {
            return $cache[$path]['data'];
        }

        return $default;
    }

    $contents = @file_get_contents($path);
    if (!is_string($contents)) {
        $cache[$path] = [
            'mtime' => $mtime,
            'size' => $size,
            'is_valid' => false,
            'data' => null,
        ];

        return $default;
    }
    $decoded = json_decode($contents, true);
    $isValid = is_array($decoded);

    $cache[$path] = [
        'mtime' => $mtime,
        'size' => $size,
        'is_valid' => $isValid,
        'data' => $isValid ? $decoded : null,
    ];

    return $isValid ? $decoded : $default;
}

function json_write_file($path, $data) {
    ensure_directory(dirname($path));
    $lockHandle = fopen(app_json_lock_path($path), 'c+');
    if ($lockHandle === false) {
        throw new RuntimeException('Unable to open file lock.');
    }

    try {
        if (!flock($lockHandle, LOCK_EX)) {
            throw new RuntimeException('Unable to lock file.');
        }

        if (app_guarded_json_file_label($path) !== '') {
            app_assert_guarded_json_file_safe_to_modify($path, 'write');
            app_log_guarded_json_event($path, 'write-start', [
                'existing_file' => is_file($path),
                'existing_size' => is_file($path) ? filesize($path) : 0,
            ]);
            app_backup_guarded_json_file($path);
        }

        app_write_json_file_atomically($path, app_json_encode_for_storage($data));
        if ($path === APP_GROUPS_FILE) {
            app_touch_groups_cache_version();
        }

        if (app_guarded_json_file_label($path) !== '') {
            app_log_guarded_json_event($path, 'write-end', [
                'new_size' => is_file($path) ? filesize($path) : 0,
            ]);
        }

        json_read_file($path, []);
    } finally {
        flock($lockHandle, LOCK_UN);
        fclose($lockHandle);
    }
}

function app_cleanup_stale_atomic_write_temp_files($path, $maxAgeSeconds = APP_ATOMIC_WRITE_TEMP_FILE_STALE_SECONDS) {
    $path = (string) $path;
    $maxAgeSeconds = max(60, (int) $maxAgeSeconds);
    if ($path === '') {
        return;
    }

    $dir = dirname($path);
    $prefix = basename($path) . '.tmp.';
    $pattern = $dir . '/' . $prefix . '*';
    $now = time();

    foreach (glob($pattern) ?: [] as $candidatePath) {
        if (!is_file($candidatePath)) {
            continue;
        }

        $modifiedAt = @filemtime($candidatePath);
        if ($modifiedAt !== false && $modifiedAt > ($now - $maxAgeSeconds)) {
            continue;
        }

        @unlink($candidatePath);
    }
}

function json_update_file($path, $default, callable $mutator) {
    ensure_directory(dirname($path));
    $lockHandle = fopen(app_json_lock_path($path), 'c+');
    if ($lockHandle === false) {
        throw new RuntimeException('Unable to open file lock.');
    }

    try {
        if (!flock($lockHandle, LOCK_EX)) {
            throw new RuntimeException('Unable to lock file.');
        }

        if (app_guarded_json_file_label($path) !== '') {
            app_assert_guarded_json_file_safe_to_modify($path, 'update');
            app_log_guarded_json_event($path, 'update-start', [
                'existing_file' => is_file($path),
                'existing_size' => is_file($path) ? filesize($path) : 0,
            ]);
            app_backup_guarded_json_file($path);
        }

        $contents = is_file($path) ? @file_get_contents($path) : '';
        $data = json_decode_array($contents, $default);
        $updated = $mutator($data);
        if ($updated !== null) {
            $data = $updated;
        }

        app_write_json_file_atomically($path, app_json_encode_for_storage($data));
        if ($path === APP_GROUPS_FILE) {
            app_touch_groups_cache_version();
        }

        if (app_guarded_json_file_label($path) !== '') {
            app_log_guarded_json_event($path, 'update-end', [
                'updated_size' => is_file($path) ? filesize($path) : 0,
            ]);
        }

        json_read_file($path, []);
        return $data;
    } finally {
        flock($lockHandle, LOCK_UN);
        fclose($lockHandle);
    }
}

function app_base64url_encode($value) {
    $encoded = base64_encode((string) $value);
    return rtrim(strtr($encoded, '+/', '-_'), '=');
}

function app_base64url_decode($value) {
    $value = strtr((string) $value, '-_', '+/');
    $padding = strlen($value) % 4;
    if ($padding > 0) {
        $value .= str_repeat('=', 4 - $padding);
    }

    return base64_decode($value, true);
}

function app_push_vapid_subject() {
    $subject = trim((string) getenv('CHAT_PUSH_VAPID_SUBJECT'));
    return $subject !== '' ? $subject : 'mailto:admin@afteru.ir';
}

function app_push_queue_path($endpointHash) {
    $endpointHash = strtolower(trim((string) $endpointHash));
    if (!preg_match('/^[a-f0-9]{64}$/', $endpointHash)) {
        return '';
    }

    ensure_directory(APP_PUSH_QUEUE_DIR);
    return APP_PUSH_QUEUE_DIR . '/' . $endpointHash . '.json';
}

function app_push_subscription_endpoint_hash($endpoint) {
    $endpoint = trim((string) $endpoint);
    return $endpoint !== '' ? hash('sha256', $endpoint) : '';
}

function app_push_normalize_subscription($subscription) {
    if (!is_array($subscription)) {
        return null;
    }

    $endpoint = trim((string) ($subscription['endpoint'] ?? ''));
    $keys = is_array($subscription['keys'] ?? null) ? $subscription['keys'] : [];
    $p256dh = trim((string) ($keys['p256dh'] ?? ''));
    $auth = trim((string) ($keys['auth'] ?? ''));
    $expirationTime = $subscription['expirationTime'] ?? null;

    if (
        $endpoint === ''
        || !preg_match('#^https://#i', $endpoint)
        || !app_is_valid_base64url($p256dh, 512)
        || !app_is_valid_base64url($auth, 256)
    ) {
        return null;
    }

    return [
        'endpoint' => $endpoint,
        'endpoint_hash' => app_push_subscription_endpoint_hash($endpoint),
        'keys' => [
            'p256dh' => $p256dh,
            'auth' => $auth,
        ],
        'expirationTime' => is_numeric($expirationTime) ? (int) $expirationTime : null,
    ];
}

function app_push_vapid_keypair() {
    static $cached = null;
    if ($cached !== null) {
        return $cached;
    }

    $stored = json_read_file(APP_PUSH_VAPID_FILE, []);
    $publicKey = trim((string) ($stored['public_key'] ?? ''));
    $privatePem = trim((string) ($stored['private_pem'] ?? ''));
    if ($publicKey !== '' && $privatePem !== '') {
        $cached = [
            'public_key' => $publicKey,
            'private_pem' => $privatePem,
        ];
        return $cached;
    }

    $resource = openssl_pkey_new([
        'private_key_type' => OPENSSL_KEYTYPE_EC,
        'curve_name' => 'prime256v1',
    ]);
    if ($resource === false) {
        return null;
    }

    $privatePemOut = '';
    if (!openssl_pkey_export($resource, $privatePemOut)) {
        return null;
    }

    $details = openssl_pkey_get_details($resource);
    $x = $details['ec']['x'] ?? '';
    $y = $details['ec']['y'] ?? '';
    if (!is_string($x) || !is_string($y) || $x === '' || $y === '') {
        return null;
    }

    $pair = [
        'public_key' => app_base64url_encode("\x04" . $x . $y),
        'private_pem' => trim($privatePemOut),
    ];

    json_write_file(APP_PUSH_VAPID_FILE, $pair);
    @chmod(APP_PUSH_VAPID_FILE, 0600);
    $cached = $pair;
    return $cached;
}

function app_push_public_key() {
    $pair = app_push_vapid_keypair();
    return is_array($pair) ? (string) ($pair['public_key'] ?? '') : '';
}

function app_push_safe_topic($topic) {
    $topic = trim((string) $topic);
    if ($topic === '') {
        return '';
    }

    $digest = hash('sha256', $topic, true);
    $encoded = app_base64url_encode(substr($digest, 0, 24));
    if (strlen($encoded) < 32) {
        $encoded = str_pad($encoded, 32, '0');
    }

    return substr($encoded, 0, 32);
}

function app_push_http_version_label($value) {
    $value = (int) $value;
    $labels = [
        0 => 'none',
        1 => '1.0',
        2 => '1.1',
        3 => '2',
        30 => '3',
    ];

    return $labels[$value] ?? (string) $value;
}

function app_push_der_signature_to_jose($derSignature, $partLength = 32) {
    if (!is_string($derSignature) || strlen($derSignature) < 8) {
        return null;
    }

    $offset = 0;
    if (ord($derSignature[$offset]) !== 0x30) {
        return null;
    }
    $offset += 1;

    $sequenceLength = ord($derSignature[$offset]);
    $offset += 1;
    if ($sequenceLength & 0x80) {
        $lengthBytes = $sequenceLength & 0x7f;
        if ($lengthBytes < 1 || $lengthBytes > 2 || strlen($derSignature) < $offset + $lengthBytes) {
            return null;
        }
        $sequenceLength = 0;
        for ($i = 0; $i < $lengthBytes; $i += 1) {
            $sequenceLength = ($sequenceLength << 8) | ord($derSignature[$offset + $i]);
        }
        $offset += $lengthBytes;
    }

    if (strlen($derSignature) < $offset + $sequenceLength) {
        return null;
    }

    $parts = [];
    for ($partIndex = 0; $partIndex < 2; $partIndex += 1) {
        if (ord($derSignature[$offset]) !== 0x02) {
            return null;
        }
        $offset += 1;
        $length = ord($derSignature[$offset]);
        $offset += 1;
        if ($length & 0x80) {
            $lengthBytes = $length & 0x7f;
            if ($lengthBytes < 1 || $lengthBytes > 2 || strlen($derSignature) < $offset + $lengthBytes) {
                return null;
            }
            $length = 0;
            for ($i = 0; $i < $lengthBytes; $i += 1) {
                $length = ($length << 8) | ord($derSignature[$offset + $i]);
            }
            $offset += $lengthBytes;
        }

        $value = substr($derSignature, $offset, $length);
        $offset += $length;
        if ($value === false) {
            return null;
        }

        $value = ltrim($value, "\x00");
        if (strlen($value) > $partLength) {
            return null;
        }

        $parts[] = str_pad($value, $partLength, "\x00", STR_PAD_LEFT);
    }

    return implode('', $parts);
}

function app_push_create_vapid_jwt($audienceOrigin) {
    $pair = app_push_vapid_keypair();
    if (!is_array($pair)) {
        return null;
    }

    $header = app_base64url_encode(json_encode(['alg' => 'ES256', 'typ' => 'JWT'], JSON_UNESCAPED_SLASHES));
    $payload = app_base64url_encode(json_encode([
        'aud' => (string) $audienceOrigin,
        'exp' => time() + 43200,
        'sub' => app_push_vapid_subject(),
    ], JSON_UNESCAPED_SLASHES));
    $signingInput = $header . '.' . $payload;

    $derSignature = '';
    if (!openssl_sign($signingInput, $derSignature, $pair['private_pem'], OPENSSL_ALGO_SHA256)) {
        return null;
    }

    $joseSignature = app_push_der_signature_to_jose($derSignature);
    if (!is_string($joseSignature)) {
        return null;
    }

    return [
        'jwt' => $signingInput . '.' . app_base64url_encode($joseSignature),
        'public_key' => $pair['public_key'],
    ];
}

function app_push_hkdf_extract($salt, $inputKeyMaterial) {
    return hash_hmac('sha256', (string) $inputKeyMaterial, (string) $salt, true);
}

function app_push_hkdf_expand($pseudoRandomKey, $info, $length) {
    $length = max(0, (int) $length);
    if ($length === 0) {
        return '';
    }

    $currentBlock = '';
    $output = '';
    $counter = 1;
    while (strlen($output) < $length) {
        $currentBlock = hash_hmac('sha256', $currentBlock . (string) $info . chr($counter), (string) $pseudoRandomKey, true);
        $output .= $currentBlock;
        $counter += 1;
    }

    return substr($output, 0, $length);
}

function app_push_raw_public_key_to_pem($rawPublicKey) {
    $rawPublicKey = (string) $rawPublicKey;
    if (strlen($rawPublicKey) !== 65 || ord($rawPublicKey[0]) !== 0x04) {
        return '';
    }

    $der = hex2bin('3059301306072A8648CE3D020106082A8648CE3D030107034200') . $rawPublicKey;
    if ($der === false) {
        return '';
    }

    return "-----BEGIN PUBLIC KEY-----\n"
        . chunk_split(base64_encode($der), 64, "\n")
        . "-----END PUBLIC KEY-----\n";
}

function app_push_encrypt_payload_for_subscription($subscription, $payloadJson) {
    $subscription = app_push_normalize_subscription($subscription);
    $payloadJson = (string) $payloadJson;
    if ($subscription === null || $payloadJson === '') {
        return null;
    }

    $clientPublicKey = app_base64url_decode($subscription['keys']['p256dh'] ?? '');
    $authSecret = app_base64url_decode($subscription['keys']['auth'] ?? '');
    if ($clientPublicKey === '' || $authSecret === '' || strlen($clientPublicKey) !== 65) {
        return null;
    }

    $clientPublicPem = app_push_raw_public_key_to_pem($clientPublicKey);
    if ($clientPublicPem === '') {
        return null;
    }

    $serverKey = openssl_pkey_new([
        'private_key_type' => OPENSSL_KEYTYPE_EC,
        'curve_name' => 'prime256v1',
    ]);
    if ($serverKey === false) {
        return null;
    }

    $serverDetails = openssl_pkey_get_details($serverKey);
    if (
        !is_array($serverDetails)
        || !isset($serverDetails['ec']['x'], $serverDetails['ec']['y'])
        || strlen((string) $serverDetails['ec']['x']) !== 32
        || strlen((string) $serverDetails['ec']['y']) !== 32
    ) {
        return null;
    }

    $serverPublicKey = "\x04" . $serverDetails['ec']['x'] . $serverDetails['ec']['y'];
    $sharedSecret = openssl_pkey_derive($clientPublicPem, $serverKey, 32);
    if (!is_string($sharedSecret) || strlen($sharedSecret) !== 32) {
        return null;
    }

    $keyInfo = "WebPush: info\x00" . $clientPublicKey . $serverPublicKey;
    $inputKeyMaterial = app_push_hkdf_expand(app_push_hkdf_extract($authSecret, $sharedSecret), $keyInfo, 32);
    $salt = random_bytes(16);
    $contentPrk = app_push_hkdf_extract($salt, $inputKeyMaterial);
    $contentEncryptionKey = app_push_hkdf_expand($contentPrk, "Content-Encoding: aes128gcm\x00", 16);
    $nonce = app_push_hkdf_expand($contentPrk, "Content-Encoding: nonce\x00", 12);

    $tag = '';
    $ciphertext = openssl_encrypt($payloadJson . "\x02", 'aes-128-gcm', $contentEncryptionKey, OPENSSL_RAW_DATA, $nonce, $tag);
    if (!is_string($ciphertext) || !is_string($tag) || strlen($tag) !== 16) {
        return null;
    }

    $recordSize = 4096;
    return [
        'body' => $salt . pack('N', $recordSize) . chr(strlen($serverPublicKey)) . $serverPublicKey . $ciphertext . $tag,
        'headers' => [
            'Content-Encoding: aes128gcm',
            'Content-Type: application/octet-stream',
        ],
    ];
}

function app_push_send_signal_to_subscription($subscription, $urgency = 'normal', $topic = '', $payloadJson = '') {
    $subscription = app_push_normalize_subscription($subscription);
    if ($subscription === null) {
        return ['ok' => false, 'status' => 0];
    }

    $endpointParts = parse_url($subscription['endpoint']);
    $scheme = strtolower((string) ($endpointParts['scheme'] ?? ''));
    $host = (string) ($endpointParts['host'] ?? '');
    if ($scheme !== 'https' || $host === '') {
        return ['ok' => false, 'status' => 0];
    }

    $audienceOrigin = $scheme . '://' . $host;
    if (!empty($endpointParts['port'])) {
        $audienceOrigin .= ':' . (int) $endpointParts['port'];
    }

    $jwtBundle = app_push_create_vapid_jwt($audienceOrigin);
    if (!is_array($jwtBundle)) {
        return ['ok' => false, 'status' => 0];
    }

    $headers = [
        'Authorization: vapid t=' . $jwtBundle['jwt'] . ', k=' . $jwtBundle['public_key'],
        'TTL: 60',
        'Urgency: ' . preg_replace('/[^a-z]/i', '', (string) $urgency),
    ];

    $body = '';
    $payloadJson = trim((string) $payloadJson);
    if ($payloadJson !== '') {
        $encryptedPayload = app_push_encrypt_payload_for_subscription($subscription, $payloadJson);
        if (is_array($encryptedPayload)) {
            $body = (string) ($encryptedPayload['body'] ?? '');
            foreach ((array) ($encryptedPayload['headers'] ?? []) as $headerLine) {
                $headers[] = (string) $headerLine;
            }
        }
    }
    $headers[] = 'Content-Length: ' . strlen($body);

    $originalTopic = trim((string) $topic);
    $topic = app_push_safe_topic($originalTopic);
    if ($topic !== '') {
        $headers[] = 'Topic: ' . $topic;
    }

    $ch = curl_init($subscription['endpoint']);
    $curlOptions = [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $body,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HEADER => false,
        CURLOPT_TIMEOUT => 15,
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_SSL_VERIFYHOST => 2,
    ];
    if (defined('CURL_HTTP_VERSION_2TLS')) {
        $curlOptions[CURLOPT_HTTP_VERSION] = CURL_HTTP_VERSION_2TLS;
    } elseif (defined('CURL_HTTP_VERSION_2_0')) {
        $curlOptions[CURLOPT_HTTP_VERSION] = CURL_HTTP_VERSION_2_0;
    }

    curl_setopt_array($ch, $curlOptions);
    $responseBody = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    $httpVersion = app_push_http_version_label((int) curl_getinfo($ch, CURLINFO_HTTP_VERSION));
    $error = curl_error($ch);
    curl_close($ch);

    $result = [
        'ok' => in_array($status, [200, 201, 202, 204], true),
        'status' => $status,
        'error' => $error,
    ];

    $hostLower = strtolower($host);
    $shouldLogAttempt = !$result['ok']
        || $topic === 'afteru-test'
        || strpos($hostLower, 'push.apple.com') !== false;

    if ($shouldLogAttempt) {
        app_log_push_delivery_event('push-send', [
            'endpoint_hash' => (string) ($subscription['endpoint_hash'] ?? ''),
            'host' => $host,
            'ok' => $result['ok'],
            'status' => $status,
            'error' => $error,
            'http_version' => $httpVersion,
            'urgency' => (string) $urgency,
            'topic' => (string) $topic,
            'topic_original' => (string) $originalTopic,
            'has_payload' => $body !== '',
            'payload_bytes' => strlen($body),
            'response_sample' => is_string($responseBody) ? substr($responseBody, 0, 200) : '',
        ]);
    }

    return $result;
}

function app_push_remove_subscription_by_hash($endpointHash) {
    $endpointHash = strtolower(trim((string) $endpointHash));
    if (!preg_match('/^[a-f0-9]{64}$/', $endpointHash)) {
        return false;
    }

    $changed = false;
    json_update_file(APP_PUSH_SUBSCRIPTIONS_FILE, [], function ($subscriptions) use ($endpointHash, &$changed) {
        $subscriptions = is_array($subscriptions) ? $subscriptions : [];
        if (isset($subscriptions[$endpointHash])) {
            unset($subscriptions[$endpointHash]);
            $changed = true;
        }
        return $subscriptions;
    });

    $queuePath = app_push_queue_path($endpointHash);
    if ($queuePath !== '' && is_file($queuePath)) {
        @unlink($queuePath);
    }

    return $changed;
}

function app_push_unsubscribe_user($email, $subscription) {
    $email = normalize_email($email);
    $subscription = app_push_normalize_subscription($subscription);
    if ($email === '' || $subscription === null) {
        return false;
    }

    $endpointHash = (string) ($subscription['endpoint_hash'] ?? '');
    if ($endpointHash === '') {
        return false;
    }

    $changed = false;
    json_update_file(APP_PUSH_SUBSCRIPTIONS_FILE, [], function ($subscriptions) use ($email, $endpointHash, &$changed) {
        $subscriptions = is_array($subscriptions) ? $subscriptions : [];
        if (isset($subscriptions[$endpointHash]) && normalize_email($subscriptions[$endpointHash]['email'] ?? '') === $email) {
            unset($subscriptions[$endpointHash]);
            $changed = true;
        }
        return $subscriptions;
    });

    $queuePath = app_push_queue_path($endpointHash);
    if ($queuePath !== '' && is_file($queuePath)) {
        @unlink($queuePath);
    }

    return $changed;
}

function app_push_unsubscribe_all_for_user($email) {
    $email = normalize_email($email);
    if ($email === '') {
        return 0;
    }

    $removed = [];
    json_update_file(APP_PUSH_SUBSCRIPTIONS_FILE, [], function ($subscriptions) use ($email, &$removed) {
        $subscriptions = is_array($subscriptions) ? $subscriptions : [];
        foreach ($subscriptions as $endpointHash => $row) {
            if (normalize_email($row['email'] ?? '') !== $email) {
                continue;
            }

            $hash = strtolower(trim((string) $endpointHash));
            if (preg_match('/^[a-f0-9]{64}$/', $hash)) {
                $removed[] = $hash;
            }
            unset($subscriptions[$endpointHash]);
        }
        return $subscriptions;
    });

    foreach ($removed as $endpointHash) {
        $queuePath = app_push_queue_path($endpointHash);
        if ($queuePath !== '' && is_file($queuePath)) {
            @unlink($queuePath);
        }
    }

    return count($removed);
}

function app_push_subscribe_user($email, $subscription, $userAgent = '') {
    $email = normalize_email($email);
    $subscription = app_push_normalize_subscription($subscription);
    if ($email === '' || $subscription === null) {
        return false;
    }

    json_update_file(APP_PUSH_SUBSCRIPTIONS_FILE, [], function ($subscriptions) use ($email, $subscription, $userAgent) {
        $subscriptions = is_array($subscriptions) ? $subscriptions : [];
        $subscriptions[$subscription['endpoint_hash']] = [
            'email' => $email,
            'endpoint' => $subscription['endpoint'],
            'keys' => $subscription['keys'],
            'expirationTime' => $subscription['expirationTime'],
            'user_agent' => trim((string) $userAgent),
            'updated_at' => time(),
        ];
        return $subscriptions;
    });

    return true;
}

function app_push_subscriptions_for_user($email) {
    $email = normalize_email($email);
    if ($email === '') {
        return [];
    }

    $subscriptions = json_read_file(APP_PUSH_SUBSCRIPTIONS_FILE, []);
    $result = [];
    foreach ((is_array($subscriptions) ? $subscriptions : []) as $endpointHash => $row) {
        if (normalize_email($row['email'] ?? '') !== $email) {
            continue;
        }

        $normalized = app_push_normalize_subscription($row);
        if ($normalized === null) {
            continue;
        }

        $normalized['endpoint_hash'] = preg_match('/^[a-f0-9]{64}$/', (string) $endpointHash) ? (string) $endpointHash : $normalized['endpoint_hash'];
        $result[] = $normalized;
    }

    return $result;
}

function app_push_notification_event($title, $body, $url, $tag, $type = 'message') {
    return [
        'id' => bin2hex(random_bytes(12)),
        'type' => trim((string) $type),
        'title' => trim((string) $title),
        'body' => trim((string) $body),
        'url' => trim((string) $url),
        'tag' => trim((string) $tag),
        'created_at' => time(),
    ];
}

function app_push_enqueue_event_for_subscription_hash($endpointHash, $event) {
    $endpointHash = strtolower(trim((string) $endpointHash));
    if (!preg_match('/^[a-f0-9]{64}$/', $endpointHash) || !is_array($event)) {
        return false;
    }

    $queuePath = app_push_queue_path($endpointHash);
    if ($queuePath === '') {
        return false;
    }

    json_update_file($queuePath, ['events' => []], function ($payload) use ($event) {
        $payload = is_array($payload) ? $payload : ['events' => []];
        $events = is_array($payload['events'] ?? null) ? $payload['events'] : [];
        $events[] = $event;
        $payload['events'] = array_slice($events, -50);
        return $payload;
    });

    return true;
}

function app_push_pull_events_for_subscription($endpointHash) {
    $endpointHash = strtolower(trim((string) $endpointHash));
    if (!preg_match('/^[a-f0-9]{64}$/', $endpointHash)) {
        return [];
    }

    $subscriptions = json_read_file(APP_PUSH_SUBSCRIPTIONS_FILE, []);
    $row = is_array($subscriptions) ? ($subscriptions[$endpointHash] ?? null) : null;
    if (!is_array($row)) {
        return [];
    }

    $queuePath = app_push_queue_path($endpointHash);
    if ($queuePath === '' || !is_file($queuePath)) {
        return [];
    }

    $events = [];
    json_update_file($queuePath, ['events' => []], function ($payload) use (&$events) {
        $payload = is_array($payload) ? $payload : ['events' => []];
        $events = array_values(array_filter($payload['events'] ?? [], 'is_array'));
        $payload['events'] = [];
        return $payload;
    });

    return $events;
}

function app_push_ack_events_for_subscription($endpointHash, $eventIds) {
    $endpointHash = strtolower(trim((string) $endpointHash));
    if (!preg_match('/^[a-f0-9]{64}$/', $endpointHash)) {
        return 0;
    }

    $eventIds = array_values(array_filter(array_map(function ($value) {
        $value = trim((string) $value);
        return preg_match('/^[a-f0-9]{24}$/', $value) ? $value : '';
    }, (array) $eventIds)));
    if (empty($eventIds)) {
        return 0;
    }

    $queuePath = app_push_queue_path($endpointHash);
    if ($queuePath === '' || !is_file($queuePath)) {
        return 0;
    }

    $removed = 0;
    json_update_file($queuePath, ['events' => []], function ($payload) use ($eventIds, &$removed) {
        $payload = is_array($payload) ? $payload : ['events' => []];
        $events = array_values(array_filter($payload['events'] ?? [], 'is_array'));
        $payload['events'] = array_values(array_filter($events, function ($event) use ($eventIds, &$removed) {
            $eventId = trim((string) ($event['id'] ?? ''));
            if ($eventId !== '' && in_array($eventId, $eventIds, true)) {
                $removed += 1;
                return false;
            }
            return true;
        }));
        return $payload;
    });

    return $removed;
}

function app_push_build_signal_payload($events) {
    $normalizedEvents = [];
    foreach (array_slice(array_values(array_filter((array) $events, 'is_array')), -3) as $event) {
        $normalizedEvents[] = [
            'id' => trim((string) ($event['id'] ?? '')),
            'type' => trim((string) ($event['type'] ?? 'message')),
            'title' => trim((string) ($event['title'] ?? '')),
            'body' => trim((string) ($event['body'] ?? '')),
            'url' => trim((string) ($event['url'] ?? '')),
            'tag' => trim((string) ($event['tag'] ?? '')),
        ];
    }

    if (empty($normalizedEvents)) {
        return '';
    }

    return json_encode([
        'type' => 'afteru-push',
        'events' => $normalizedEvents,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
}

function app_push_dispatch_events_to_user($email, $events, $urgency = 'normal', $topic = 'afteru') {
    $email = normalize_email($email);
    $events = array_values(array_filter((array) $events, 'is_array'));
    if ($email === '' || empty($events)) {
        return 0;
    }

    $subscriptions = app_push_subscriptions_for_user($email);
    if (empty($subscriptions)) {
        return 0;
    }

    $signalPayload = app_push_build_signal_payload($events);
    $sentCount = 0;
    foreach ($subscriptions as $subscription) {
        foreach ($events as $event) {
            app_push_enqueue_event_for_subscription_hash($subscription['endpoint_hash'], $event);
        }

        $result = app_push_send_signal_to_subscription($subscription, $urgency, $topic, $signalPayload);
        if (!empty($result['ok'])) {
            $sentCount += 1;
            continue;
        }

        if (in_array((int) ($result['status'] ?? 0), [404, 410], true)) {
            app_push_remove_subscription_by_hash($subscription['endpoint_hash']);
        }
    }

    return $sentCount;
}

function email_local_part($email) {
    $at = strpos((string) $email, '@');
    return $at !== false ? substr((string) $email, 0, $at) : (string) $email;
}

function normalize_email($value) {
    $value = strtolower(trim((string) $value));
    if ($value === '' || !filter_var($value, FILTER_VALIDATE_EMAIL)) {
        return '';
    }

    return $value;
}

function normalize_name($value) {
    $value = trim((string) $value);
    if ($value === '') {
        return '';
    }

    $value = preg_replace('/\s+/u', ' ', $value);
    if (function_exists('mb_substr')) {
        return mb_substr($value, 0, APP_NAME_MAX_LENGTH);
    }

    return substr($value, 0, APP_NAME_MAX_LENGTH);
}

function normalize_group_name($value) {
    $value = trim((string) $value);
    if ($value === '') {
        return '';
    }

    $value = preg_replace('/\s+/u', ' ', $value);
    if (function_exists('mb_substr')) {
        return mb_substr($value, 0, APP_GROUP_NAME_MAX_LENGTH);
    }

    return substr($value, 0, APP_GROUP_NAME_MAX_LENGTH);
}

function normalize_message($value) {
    $value = trim((string) $value);
    if ($value === '') {
        return '';
    }

    if (function_exists('mb_substr')) {
        return mb_substr($value, 0, APP_MESSAGE_MAX_LENGTH);
    }

    return substr($value, 0, APP_MESSAGE_MAX_LENGTH);
}

function app_avatar_initial($value, $fallback = '؟') {
    $value = trim((string) $value);
    if ($value === '') {
        return $fallback;
    }

    if (strpos($value, '@') !== false) {
        $value = strstr($value, '@', true);
    }

    $value = preg_replace('/^[^\p{L}\p{N}]+/u', '', $value);
    if (!is_string($value) || $value === '') {
        return $fallback;
    }

    if (function_exists('mb_substr')) {
        return mb_substr($value, 0, 1);
    }

    return substr($value, 0, 1);
}

function app_allowed_image_upload_types() {
    return [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
        'image/gif' => 'gif',
        'image/heic' => 'heic',
        'image/heif' => 'heif',
    ];
}

function app_browser_safe_image_upload_types() {
    return [
        'image/jpeg',
        'image/png',
        'image/webp',
        'image/gif',
    ];
}

function app_is_browser_safe_image_upload_type($mime) {
    return in_array(strtolower(trim((string) $mime)), app_browser_safe_image_upload_types(), true);
}

function app_is_heic_image_upload_type($mime) {
    return in_array(strtolower(trim((string) $mime)), ['image/heic', 'image/heif'], true);
}

function app_allowed_video_upload_types() {
    return [
        'video/mp4' => 'mp4',
        'video/x-m4v' => 'm4v',
        'video/webm' => 'webm',
        'video/ogg' => 'ogv',
        'application/ogg' => 'ogv',
        'video/quicktime' => 'mov',
        'video/3gpp' => '3gp',
        'video/3gpp2' => '3g2',
        'video/x-matroska' => 'mkv',
        'video/x-msvideo' => 'avi',
        'video/x-ms-wmv' => 'wmv',
        'video/mpeg' => 'mpeg',
        'video/mp2t' => 'ts',
    ];
}

function app_allowed_audio_upload_types() {
    return [
        'audio/mpeg' => 'mp3',
        'audio/mp3' => 'mp3',
        'audio/mp4' => 'm4a',
        'audio/x-m4a' => 'm4a',
        'video/mp4' => 'm4a',
        'audio/aac' => 'm4a',
    ];
}

function app_ffmpeg_binary() {
    $binary = trim((string) getenv('CHAT_FFMPEG_BIN'));
    return $binary !== '' ? $binary : 'ffmpeg';
}

function app_acquire_ffmpeg_transcode_lock($waitTimeoutMs = 0) {
    return app_acquire_maintenance_lock('ffmpeg-transcode', max(0, (int) $waitTimeoutMs));
}

function app_release_ffmpeg_transcode_lock($handle) {
    app_release_maintenance_lock($handle);
}

function app_optimize_uploaded_video($sourcePath, $destinationPath) {
    $sourcePath = (string) $sourcePath;
    $destinationPath = (string) $destinationPath;
    if ($sourcePath === '' || $destinationPath === '') {
        return false;
    }

    $command = [
        app_ffmpeg_binary(),
        '-y',
        '-hide_banner',
        '-loglevel',
        APP_FFMPEG_LOGLEVEL,
        '-nostats',
        '-threads',
        (string) APP_FFMPEG_THREADS,
        '-i',
        $sourcePath,
        '-map',
        '0:v:0',
        '-map',
        '0:a:0?',
        '-vf',
        'scale=\'min(' . APP_VIDEO_MAX_DIMENSION . ',iw)\':-2',
        '-c:v',
        'libx264',
        '-preset',
        APP_VIDEO_FFMPEG_PRESET,
        '-crf',
        (string) APP_VIDEO_FFMPEG_CRF,
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        '-c:a',
        'aac',
        '-b:a',
        APP_VIDEO_AUDIO_BITRATE,
        '-ac',
        '2',
        $destinationPath,
    ];

    $output = '';
    $exitCode = app_run_process($command, $output);
    if ($exitCode !== 0 || !is_file($destinationPath)) {
        if (is_file($destinationPath)) {
            @unlink($destinationPath);
        }
        return false;
    }

    @chmod($destinationPath, 0600);
    return true;
}

function app_should_optimize_uploaded_voice($mime) {
    $mime = strtolower(trim((string) $mime));
    return $mime !== '' && isset(app_allowed_voice_upload_types()[$mime]);
}

function app_optimize_uploaded_voice($sourcePath, $destinationPath) {
    $sourcePath = (string) $sourcePath;
    $destinationPath = (string) $destinationPath;
    if ($sourcePath === '' || $destinationPath === '') {
        return false;
    }

    $command = [
        app_ffmpeg_binary(),
        '-y',
        '-hide_banner',
        '-loglevel',
        APP_FFMPEG_LOGLEVEL,
        '-nostats',
        '-threads',
        (string) APP_FFMPEG_THREADS,
        '-i',
        $sourcePath,
        '-map',
        '0:a:0',
        '-vn',
        '-c:a',
        'aac',
        '-b:a',
        APP_VOICE_AUDIO_BITRATE,
        '-ac',
        '1',
        '-movflags',
        '+faststart',
        $destinationPath,
    ];

    $output = '';
    $exitCode = app_run_process($command, $output);
    if ($exitCode !== 0 || !is_file($destinationPath)) {
        if (is_file($destinationPath)) {
            @unlink($destinationPath);
        }
        return false;
    }

    @chmod($destinationPath, 0600);
    return true;
}

function app_allowed_voice_upload_types() {
    return [
        'audio/webm' => 'webm',
        'video/webm' => 'webm',
        'audio/ogg' => 'ogg',
        'application/ogg' => 'ogg',
        'audio/mp4' => 'm4a',
        'video/mp4' => 'm4a',
        'audio/x-m4a' => 'm4a',
        'audio/aac' => 'aac',
        'audio/mpeg' => 'mp3',
        'audio/mp3' => 'mp3',
    ];
}

function app_upload_cleanup_stamp_path() {
    return APP_STORAGE_DIR . '/.upload-cleanup.json';
}

function app_chat_retention_cleanup_stamp_path() {
    return APP_STORAGE_DIR . '/.chat-retention-cleanup.json';
}

function app_chat_retention_cleanup_state_path() {
    return APP_STORAGE_DIR . '/.chat-retention-cleanup-state.json';
}

function app_chat_retention_message_files() {
    $files = glob(APP_STORAGE_DIR . '/messages/*.json') ?: [];
    $normalizedFiles = [];
    foreach ($files as $path) {
        if (is_file($path)) {
            $normalizedFiles[] = basename((string) $path);
        }
    }

    sort($normalizedFiles, SORT_STRING);
    return array_values($normalizedFiles);
}

function app_chat_retention_cleanup_status() {
    $stamp = json_read_file(app_chat_retention_cleanup_stamp_path(), ['last_run' => 0, 'summary' => []]);
    $state = json_read_file(app_chat_retention_cleanup_state_path(), []);
    $status = [
        'is_running' => false,
        'completed' => false,
        'trigger' => '',
        'cutoff' => 0,
        'processed_files' => 0,
        'total_files' => 0,
        'remaining_files' => 0,
        'messages_removed' => 0,
        'threads_changed' => 0,
        'threads_deleted' => 0,
        'last_run' => max(0, (int) ($stamp['last_run'] ?? 0)),
        'last_summary' => is_array($stamp['summary'] ?? null) ? $stamp['summary'] : [],
    ];

    if (!is_array($state) || empty($state['is_running']) || app_chat_retention_cleanup_state_is_stale($state)) {
        return $status;
    }

    $processedFiles = max(0, (int) ($state['processed_files'] ?? 0));
    $totalFiles = max(0, (int) ($state['total_files'] ?? 0));
    $status['is_running'] = true;
    $status['trigger'] = trim((string) ($state['trigger'] ?? ''));
    $status['cutoff'] = max(0, (int) ($state['cutoff'] ?? 0));
    $status['processed_files'] = $processedFiles;
    $status['total_files'] = $totalFiles;
    $status['remaining_files'] = max(0, $totalFiles - $processedFiles);
    $status['messages_removed'] = max(0, (int) ($state['messages_removed'] ?? 0));
    $status['threads_changed'] = max(0, (int) ($state['threads_changed'] ?? 0));
    $status['threads_deleted'] = max(0, (int) ($state['threads_deleted'] ?? 0));
    return $status;
}

function app_chat_retention_cleanup_state_is_stale($state, $now = null) {
    $state = is_array($state) ? $state : [];
    if (empty($state['is_running'])) {
        return false;
    }

    $now = $now === null ? time() : max(0, (int) $now);
    $updatedAt = max(
        0,
        (int) ($state['updated_at'] ?? 0),
        (int) ($state['started_at'] ?? 0)
    );

    if ($updatedAt <= 0) {
        return true;
    }

    return $updatedAt <= ($now - APP_CHAT_RETENTION_CLEANUP_STALE_SECONDS);
}

function app_chat_retention_cleanup_group_audience_map($groups = null) {
    $groups = is_array($groups) ? $groups : app_groups();
    $audienceMap = [];

    foreach ($groups as $groupRow) {
        $group = app_normalize_group_record($groupRow);
        if (!is_array($group)) {
            continue;
        }

        $audienceMap[$group['id']] = app_group_member_emails($group);
    }

    return $audienceMap;
}

function app_chat_retention_cleanup_direct_thread_audience($descriptor, $path) {
    $descriptor = is_array($descriptor) ? $descriptor : null;
    $path = (string) $path;
    if (!is_array($descriptor) || $path === '') {
        return [];
    }

    $threadAudience = [];
    $threadMeta = app_message_storage_read_meta($descriptor);
    if (!empty($threadMeta['direct_users']) && is_array($threadMeta['direct_users'])) {
        $threadAudience = normalize_email_list($threadMeta['direct_users']);
    }

    if (empty($threadAudience)) {
        $threadAudience = app_message_storage_thread_participants_from_path($path);
    }

    $directKey = (string) ($descriptor['direct_key'] ?? '');
    if ($directKey !== '') {
        foreach (app_chat_retention_exempt_emails() as $exemptEmail) {
            if ($exemptEmail === '' || in_array($exemptEmail, $threadAudience, true)) {
                continue;
            }

            $strippedExempt = preg_replace('/[^a-z0-9]/i', '', $exemptEmail);
            if ($strippedExempt === '') {
                continue;
            }

            $exemptLen = strlen($strippedExempt);
            if (
                strncmp($directKey, $strippedExempt, $exemptLen) === 0 ||
                substr($directKey, -$exemptLen) === $strippedExempt
            ) {
                $threadAudience[] = $exemptEmail;
            }
        }
    }

    return normalize_email_list($threadAudience);
}

function app_chat_retention_exempt_emails() {
    return [
        normalize_email('admin@afteru.ir'),
    ];
}

function app_chat_retention_thread_is_exempt($emails) {
    $emails = normalize_email_list($emails);
    if (empty($emails)) {
        return false;
    }

    foreach (app_chat_retention_exempt_emails() as $exemptEmail) {
        if ($exemptEmail !== '' && in_array($exemptEmail, $emails, true)) {
            return true;
        }
    }

    return false;
}

function app_chat_retention_initialize_cleanup_state($cutoff, $trigger = 'auto') {
    $files = app_chat_retention_message_files();
    $state = [
        'is_running' => true,
        'trigger' => trim((string) $trigger),
        'cutoff' => max(0, (int) $cutoff),
        'files' => $files,
        'next_index' => 0,
        'processed_files' => 0,
        'total_files' => count($files),
        'messages_removed' => 0,
        'threads_changed' => 0,
        'threads_deleted' => 0,
        'started_at' => time(),
        'updated_at' => time(),
    ];
    json_write_file(app_chat_retention_cleanup_state_path(), $state);
    return $state;
}

function app_chat_retention_finish_cleanup_state($state, $completedAt) {
    $completedAt = max(0, (int) $completedAt);
    $state = is_array($state) ? $state : [];
    $summary = [
        'ran' => true,
        'completed' => true,
        'trigger' => trim((string) ($state['trigger'] ?? '')),
        'cutoff' => max(0, (int) ($state['cutoff'] ?? 0)),
        'messages_removed' => max(0, (int) ($state['messages_removed'] ?? 0)),
        'threads_changed' => max(0, (int) ($state['threads_changed'] ?? 0)),
        'threads_deleted' => max(0, (int) ($state['threads_deleted'] ?? 0)),
        'processed_files' => max(0, (int) ($state['processed_files'] ?? 0)),
        'total_files' => max(0, (int) ($state['total_files'] ?? 0)),
        'remaining_files' => 0,
        'run_at' => $completedAt,
    ];

    json_write_file(app_chat_retention_cleanup_stamp_path(), [
        'last_run' => $completedAt,
        'last_cutoff' => max(0, (int) ($state['cutoff'] ?? 0)),
        'summary' => $summary,
    ]);
    app_delete_file_if_exists(app_chat_retention_cleanup_state_path());

    return $summary;
}

function app_normalize_upload_token($value) {
    $value = strtolower(trim((string) $value));
    if ($value === '' || preg_match('/^[a-f0-9]{32}$/', $value) !== 1) {
        return '';
    }

    return $value;
}

function app_maintenance_lock_path($name) {
    $name = preg_replace('/[^a-z0-9_-]/i', '', (string) $name);
    if ($name === '') {
        return '';
    }

    $directory = APP_STORAGE_DIR . '/locks';
    ensure_directory($directory);
    return $directory . '/' . $name . '.lock';
}

function app_acquire_maintenance_lock($name, $waitTimeoutMs = 0, $retryIntervalUs = 100000) {
    $path = app_maintenance_lock_path($name);
    if ($path === '') {
        return null;
    }

    $handle = @fopen($path, 'c+');
    if ($handle === false) {
        return null;
    }

    $waitTimeoutMs = max(0, (int) $waitTimeoutMs);
    $retryIntervalUs = max(10000, (int) $retryIntervalUs);
    $deadline = microtime(true) + ($waitTimeoutMs / 1000);

    while (!@flock($handle, LOCK_EX | LOCK_NB)) {
        if ($waitTimeoutMs <= 0) {
            fclose($handle);
            return null;
        }

        $remainingUs = (int) round(($deadline - microtime(true)) * 1000000);
        if ($remainingUs <= 0) {
            fclose($handle);
            return null;
        }

        usleep(min($retryIntervalUs, $remainingUs));
    }

    return $handle;
}

function app_release_maintenance_lock($handle) {
    if (!is_resource($handle)) {
        return;
    }

    @flock($handle, LOCK_UN);
    fclose($handle);
}

function app_cleanup_expired_uploads_if_due() {
    ensure_directory(APP_UPLOAD_DIR);
    ensure_directory(APP_VIDEO_DIR);
    ensure_directory(APP_VOICE_DIR);
    ensure_directory(APP_PDF_DIR);
    ensure_directory(APP_AUDIO_DIR);

    $stampPath = app_upload_cleanup_stamp_path();
    $stamp = json_read_file($stampPath, ['last_run' => 0]);
    $lastRun = max(0, (int) ($stamp['last_run'] ?? 0));
    $now = time();
    if (($now - $lastRun) < APP_MEDIA_UPLOAD_CLEANUP_INTERVAL) {
        return;
    }

    $lockHandle = app_acquire_maintenance_lock('upload-cleanup');
    if (!is_resource($lockHandle)) {
        return;
    }

    try {
        $stamp = json_read_file($stampPath, ['last_run' => 0]);
        $lastRun = max(0, (int) ($stamp['last_run'] ?? 0));
        $now = time();
        if (($now - $lastRun) < APP_MEDIA_UPLOAD_CLEANUP_INTERVAL) {
            return;
        }

        $indexedExpirations = app_media_expiration_index_entries();
        $activeExpirations = [];

        foreach ($indexedExpirations as $path => $expiresAt) {
            if (!is_file($path)) {
                continue;
            }

            if ($expiresAt <= $now) {
                @unlink(app_media_expiry_sidecar_path($path));
                @unlink($path);
                continue;
            }

            $activeExpirations[$path] = $expiresAt;
        }

        foreach ([APP_UPLOAD_DIR, APP_VIDEO_DIR, APP_VOICE_DIR, APP_PDF_DIR, APP_AUDIO_DIR] as $dir) {
            foreach (glob($dir . '/*.*') ?: [] as $path) {
                if (!is_file($path) || substr($path, -4) === '.xpr' || isset($activeExpirations[$path])) {
                    continue;
                }

                $legacyExpiresAt = app_media_file_explicit_expiration_timestamp($path, $now);
                if ($legacyExpiresAt > 0) {
                    if ($legacyExpiresAt <= $now) {
                        @unlink($path);
                        continue;
                    }

                    $activeExpirations[$path] = $legacyExpiresAt;
                    continue;
                }

                $modifiedAt = @filemtime($path);
                if ($modifiedAt !== false && $modifiedAt <= ($now - APP_EXTENDED_MEDIA_TTL_SECONDS)) {
                    @unlink($path);
                }
            }

            foreach (glob($dir . '/*.xpr') ?: [] as $sidecar) {
                if (is_file($sidecar)) {
                    @unlink($sidecar);
                }
            }
        }

        app_store_media_expiration_index_entries($activeExpirations);
        json_write_file($stampPath, ['last_run' => $now]);
    } finally {
        app_release_maintenance_lock($lockHandle);
    }
}

function app_cleanup_expired_chat_messages_if_due($force = false) {
    ensure_directory(APP_STORAGE_DIR . '/messages');

    $stampPath = app_chat_retention_cleanup_stamp_path();
    $stamp = json_read_file($stampPath, ['last_run' => 0]);
    $lastRun = max(0, (int) ($stamp['last_run'] ?? 0));
    $now = time();
    $cutoff = max(0, $now - APP_CHAT_MESSAGE_RETENTION_SECONDS);
    $statePath = app_chat_retention_cleanup_state_path();
    $state = json_read_file($statePath, []);
    $hasActiveRun = is_array($state) && !empty($state['is_running']);

    if (!$force && !$hasActiveRun && ($now - $lastRun) < APP_CHAT_RETENTION_CLEANUP_INTERVAL) {
        return [
            'ran' => false,
            'completed' => false,
            'skip_reason' => 'interval',
            'messages_removed' => 0,
            'threads_changed' => 0,
            'threads_deleted' => 0,
            'processed_files' => 0,
            'total_files' => 0,
            'remaining_files' => 0,
            'cutoff' => $cutoff,
        ];
    }

    $lockHandle = app_acquire_maintenance_lock('chat-retention-cleanup', $force ? 5000 : 0);
    if (!is_resource($lockHandle)) {
        $status = app_chat_retention_cleanup_status();
        return [
            'ran' => false,
            'completed' => false,
            'skip_reason' => !empty($status['is_running']) ? 'already_running' : 'busy',
            'messages_removed' => 0,
            'threads_changed' => 0,
            'threads_deleted' => 0,
            'processed_files' => max(0, (int) ($status['processed_files'] ?? 0)),
            'total_files' => max(0, (int) ($status['total_files'] ?? 0)),
            'remaining_files' => max(0, (int) ($status['remaining_files'] ?? 0)),
            'cutoff' => max($cutoff, max(0, (int) ($status['cutoff'] ?? 0))),
        ];
    }

    try {
        $stamp = json_read_file($stampPath, ['last_run' => 0]);
        $lastRun = max(0, (int) ($stamp['last_run'] ?? 0));
        $state = json_read_file($statePath, []);
        $now = time();
        $cutoff = max(0, $now - APP_CHAT_MESSAGE_RETENTION_SECONDS);
        $stateIsStale = app_chat_retention_cleanup_state_is_stale($state, $now);
        if ($stateIsStale) {
            $state = [];
        }
        $hasActiveRun = is_array($state) && !empty($state['is_running']);

        if (!$force && !$hasActiveRun && ($now - $lastRun) < APP_CHAT_RETENTION_CLEANUP_INTERVAL) {
            return [
                'ran' => false,
                'completed' => false,
                'skip_reason' => 'interval',
                'messages_removed' => 0,
                'threads_changed' => 0,
                'threads_deleted' => 0,
                'processed_files' => 0,
                'total_files' => 0,
                'remaining_files' => 0,
                'cutoff' => $cutoff,
            ];
        }

        if (
            !$hasActiveRun
            || !is_array($state['files'] ?? null)
        ) {
            $state = app_chat_retention_initialize_cleanup_state($cutoff, $force ? 'manual' : 'auto');
        }

        $runCutoff = max(0, (int) ($state['cutoff'] ?? 0));
        if ($runCutoff <= 0) {
            $runCutoff = $cutoff;
            $state['cutoff'] = $runCutoff;
        }

        $files = array_values(array_filter((array) ($state['files'] ?? []), 'is_string'));
        $totalFiles = count($files);
        if ($totalFiles <= 0) {
            return app_chat_retention_finish_cleanup_state($state, $now);
        }

        $batchStart = max(0, (int) ($state['next_index'] ?? 0));
        $processedThisBatch = 0;
        $affectedEmails = [];
        $groupAudienceMap = app_chat_retention_cleanup_group_audience_map();
        $runStartedAt = microtime(true);
        $lastCheckpointAt = $runStartedAt;
        $checkpointEvery = max(1, (int) APP_CHAT_RETENTION_CLEANUP_CHECKPOINT_FILES);
        $timeBudget = max(1, (int) APP_CHAT_RETENTION_CLEANUP_TIME_BUDGET_SECONDS);
        $batchSizeLimit = $force ? $totalFiles : APP_CHAT_RETENTION_BATCH_SIZE;
        $batchLimit = min($totalFiles, $batchStart + max(1, (int) $batchSizeLimit));
        $processedBase = max($batchStart, max(0, (int) ($state['processed_files'] ?? 0)));

        $checkpointState = function () use (&$state, $statePath, &$lastCheckpointAt) {
            $state['updated_at'] = time();
            json_write_file($statePath, $state);
            $lastCheckpointAt = microtime(true);
        };

        for ($fileIndex = $batchStart; $fileIndex < $batchLimit; $fileIndex += 1) {
            $basename = $files[$fileIndex];
            $path = APP_STORAGE_DIR . '/messages/' . basename($basename);
            if (is_file($path)) {
                $descriptor = app_message_storage_descriptor_from_path($path);
                if (is_array($descriptor)) {
                    $threadAudience = [];
                    if (($descriptor['thread_type'] ?? '') === 'group') {
                        $groupId = normalize_group_id($descriptor['group_id'] ?? '');
                        $threadAudience = $groupAudienceMap[$groupId] ?? app_message_storage_thread_participants_from_path($path);
                    } else {
                        $threadAudience = app_chat_retention_cleanup_direct_thread_audience($descriptor, $path);
                    }

                    if (!app_chat_retention_thread_is_exempt($threadAudience)) {
                        $result = app_message_storage_prune_thread_before_time($descriptor, $runCutoff);
                        $removedRows = is_array($result['removed_rows'] ?? null) ? $result['removed_rows'] : [];
                        if (!empty($removedRows)) {
                            app_delete_images_from_messages($removedRows);
                            app_delete_videos_from_messages($removedRows);
                            app_delete_voices_from_messages($removedRows);
                            app_delete_pdfs_from_messages($removedRows);
                            app_delete_audios_from_messages($removedRows);

                            $state['messages_removed'] = max(0, (int) ($state['messages_removed'] ?? 0)) + max(0, (int) ($result['removed'] ?? 0));
                            $state['threads_changed'] = max(0, (int) ($state['threads_changed'] ?? 0)) + 1;
                            if (!empty($result['thread_deleted'])) {
                                $state['threads_deleted'] = max(0, (int) ($state['threads_deleted'] ?? 0)) + 1;
                            }

                            foreach (normalize_email_list($threadAudience) as $email) {
                                $affectedEmails[$email] = true;
                            }
                        }
                    }
                }
            }

            $processedThisBatch += 1;
            $state['next_index'] = $batchStart + $processedThisBatch;
            $state['processed_files'] = $processedBase + $processedThisBatch;
            $state['total_files'] = $totalFiles;
            $state['updated_at'] = time();

            $shouldCheckpoint = ($processedThisBatch % $checkpointEvery) === 0
                || (microtime(true) - $lastCheckpointAt) >= 1.0;
            if ($shouldCheckpoint) {
                $checkpointState();
            }

            if ((microtime(true) - $runStartedAt) >= $timeBudget) {
                break;
            }
        }

        if (!empty($affectedEmails)) {
            app_invalidate_recent_thread_items_cache_for_emails(array_keys($affectedEmails));
        }

        $state['next_index'] = $batchStart + $processedThisBatch;
        $state['processed_files'] = $processedBase + $processedThisBatch;
        $state['total_files'] = $totalFiles;
        $state['updated_at'] = time();

        if ($state['next_index'] >= $totalFiles) {
            return app_chat_retention_finish_cleanup_state($state, $now);
        }

        $checkpointState();

        return [
            'ran' => true,
            'completed' => false,
            'trigger' => trim((string) ($state['trigger'] ?? '')),
            'messages_removed' => max(0, (int) ($state['messages_removed'] ?? 0)),
            'threads_changed' => max(0, (int) ($state['threads_changed'] ?? 0)),
            'threads_deleted' => max(0, (int) ($state['threads_deleted'] ?? 0)),
            'processed_files' => max(0, (int) ($state['processed_files'] ?? 0)),
            'total_files' => max(0, (int) ($state['total_files'] ?? 0)),
            'remaining_files' => max(0, $totalFiles - max(0, (int) ($state['processed_files'] ?? 0))),
            'processed_this_batch' => $processedThisBatch,
            'cutoff' => $runCutoff,
            'run_at' => $now,
        ];
    } finally {
        app_release_maintenance_lock($lockHandle);
    }
}

function app_normalize_message_image($image) {
    if (!is_array($image)) {
        return null;
    }

    $allowedTypes = app_allowed_image_upload_types();
    $token = app_normalize_upload_token($image['token'] ?? '');
    $mime = (string) ($image['mime'] ?? '');
    $ext = strtolower(trim((string) ($image['ext'] ?? '')));
    $size = max(0, (int) ($image['size'] ?? 0));
    $uploadedAt = max(0, (int) ($image['uploaded_at'] ?? 0));
    $expiresAt = max(0, (int) ($image['expires_at'] ?? 0));
    $readers = normalize_email_list($image['readers'] ?? []);

    if (
        $token === '' ||
        !isset($allowedTypes[$mime]) ||
        $allowedTypes[$mime] !== $ext ||
        $size <= 0 ||
        $size > app_supported_image_upload_max_bytes() ||
        $uploadedAt <= 0 ||
        $expiresAt <= $uploadedAt ||
        empty($readers)
    ) {
        return null;
    }

    return [
        'token' => $token,
        'mime' => $mime,
        'ext' => $ext,
        'size' => $size,
        'uploaded_at' => $uploadedAt,
        'expires_at' => $expiresAt,
        'readers' => $readers,
    ];
}

function app_message_image_path($image) {
    $image = app_normalize_message_image($image);
    if ($image === null) {
        return '';
    }

    return APP_UPLOAD_DIR . '/' . $image['token'] . '.' . $image['ext'];
}

function app_message_image_download_name($image) {
    $image = app_normalize_message_image($image);
    if ($image === null) {
        return '';
    }

    return substr($image['token'], 0, 8) . '.' . $image['ext'];
}

function app_message_image_is_visible_to($image, $readerEmail) {
    $image = app_normalize_message_image($image);
    $readerEmail = normalize_email($readerEmail);
    if ($image === null || $readerEmail === '') {
        return false;
    }

    return in_array($readerEmail, $image['readers'], true);
}

function app_delete_message_image_file($image) {
    $path = app_message_image_path($image);
    if ($path !== '') {
        app_unregister_media_expiration($path);
    }
    if ($path !== '' && is_file($path)) {
        @unlink(app_media_expiry_sidecar_path($path));
        @unlink($path);
    }
}

function app_message_image_is_available($image, $readerEmail = '') {
    $image = app_normalize_message_image($image);
    if ($image === null) {
        return false;
    }

    if ($readerEmail !== '' && !app_message_image_is_visible_to($image, $readerEmail)) {
        return false;
    }

    if ($image['expires_at'] <= time()) {
        app_delete_message_image_file($image);
        return false;
    }

    return is_file(app_message_image_path($image));
}

function app_normalize_message_video($video) {
    if (!is_array($video)) {
        return null;
    }

    $allowedTypes = app_allowed_video_upload_types();
    $token = app_normalize_upload_token($video['token'] ?? '');
    $mime = strtolower(trim((string) ($video['mime'] ?? '')));
    $ext = strtolower(trim((string) ($video['ext'] ?? '')));
    $size = max(0, (int) ($video['size'] ?? 0));
    $uploadedAt = max(0, (int) ($video['uploaded_at'] ?? 0));
    $expiresAt = max(0, (int) ($video['expires_at'] ?? 0));
    $readers = normalize_email_list($video['readers'] ?? []);

    if (
        $token === '' ||
        !isset($allowedTypes[$mime]) ||
        $allowedTypes[$mime] !== $ext ||
        $size <= 0 ||
        $size > app_supported_video_upload_max_bytes() ||
        $uploadedAt <= 0 ||
        $expiresAt <= $uploadedAt ||
        empty($readers)
    ) {
        return null;
    }

    return [
        'token' => $token,
        'mime' => $mime,
        'ext' => $ext,
        'size' => $size,
        'uploaded_at' => $uploadedAt,
        'expires_at' => $expiresAt,
        'readers' => $readers,
    ];
}

function app_message_video_path($video) {
    $video = app_normalize_message_video($video);
    if ($video === null) {
        return '';
    }

    return APP_VIDEO_DIR . '/' . $video['token'] . '.' . $video['ext'];
}

function app_message_video_download_name($video) {
    $video = app_normalize_message_video($video);
    if ($video === null) {
        return '';
    }

    return substr($video['token'], 0, 8) . '.' . $video['ext'];
}

function app_message_video_is_visible_to($video, $readerEmail) {
    $video = app_normalize_message_video($video);
    $readerEmail = normalize_email($readerEmail);
    if ($video === null || $readerEmail === '') {
        return false;
    }

    return in_array($readerEmail, $video['readers'], true);
}

function app_delete_message_video_file($video) {
    $path = app_message_video_path($video);
    if ($path !== '') {
        app_unregister_media_expiration($path);
    }
    if ($path !== '' && is_file($path)) {
        @unlink(app_media_expiry_sidecar_path($path));
        @unlink($path);
    }
}

function app_message_video_is_available($video, $readerEmail = '') {
    $video = app_normalize_message_video($video);
    if ($video === null) {
        return false;
    }

    if ($readerEmail !== '' && !app_message_video_is_visible_to($video, $readerEmail)) {
        return false;
    }

    if ($video['expires_at'] <= time()) {
        app_delete_message_video_file($video);
        return false;
    }

    return is_file(app_message_video_path($video));
}

function app_gif_is_animated($path) {
    $handle = @fopen($path, 'rb');
    if ($handle === false) {
        return false;
    }

    $chunk = '';
    $frames = 0;
    while (!feof($handle) && $frames < 2) {
        $chunk = substr($chunk, -20) . fread($handle, 1024 * 100);
        $frames += preg_match_all('/\x00\x21\xF9\x04.{4}\x00[\x2C\x21]/s', $chunk, $matches);
    }

    fclose($handle);
    return $frames > 1;
}

function app_can_process_image_with_gd($mime, $path) {
    if (!function_exists('imagecreatetruecolor') || !function_exists('imagecopyresampled')) {
        return false;
    }

    if ($mime === 'image/jpeg') {
        return function_exists('imagecreatefromjpeg') && function_exists('imagejpeg');
    }

    if ($mime === 'image/png') {
        return function_exists('imagecreatefrompng') && function_exists('imagepng');
    }

    if ($mime === 'image/webp') {
        return function_exists('imagecreatefromwebp') && function_exists('imagewebp');
    }

    if ($mime === 'image/gif') {
        return !app_gif_is_animated($path) && function_exists('imagecreatefromgif') && function_exists('imagegif');
    }

    return false;
}

function app_load_image_resource($path, $mime) {
    if ($mime === 'image/jpeg' && function_exists('imagecreatefromjpeg')) {
        return @imagecreatefromjpeg($path);
    }

    if ($mime === 'image/png' && function_exists('imagecreatefrompng')) {
        return @imagecreatefrompng($path);
    }

    if ($mime === 'image/webp' && function_exists('imagecreatefromwebp')) {
        return @imagecreatefromwebp($path);
    }

    if ($mime === 'image/gif' && function_exists('imagecreatefromgif')) {
        return @imagecreatefromgif($path);
    }

    return false;
}

function app_apply_jpeg_orientation($image, $path) {
    if (!is_resource($image) && !($image instanceof GdImage) || !function_exists('exif_read_data')) {
        return $image;
    }

    $exif = @exif_read_data($path);
    $orientation = (int) ($exif['Orientation'] ?? 1);
    if ($orientation === 3) {
        return imagerotate($image, 180, 0);
    }
    if ($orientation === 6) {
        return imagerotate($image, -90, 0);
    }
    if ($orientation === 8) {
        return imagerotate($image, 90, 0);
    }

    return $image;
}

function app_build_resampled_image($sourceImage, $sourceWidth, $sourceHeight, $targetWidth, $targetHeight, $preserveAlpha) {
    $canvas = imagecreatetruecolor($targetWidth, $targetHeight);
    if ($canvas === false) {
        return false;
    }

    if ($preserveAlpha) {
        imagealphablending($canvas, false);
        imagesavealpha($canvas, true);
        $transparent = imagecolorallocatealpha($canvas, 0, 0, 0, 127);
        imagefilledrectangle($canvas, 0, 0, $targetWidth, $targetHeight, $transparent);
    } else {
        $background = imagecolorallocate($canvas, 255, 255, 255);
        imagefilledrectangle($canvas, 0, 0, $targetWidth, $targetHeight, $background);
    }

    if (!imagecopyresampled($canvas, $sourceImage, 0, 0, 0, 0, $targetWidth, $targetHeight, $sourceWidth, $sourceHeight)) {
        imagedestroy($canvas);
        return false;
    }

    return $canvas;
}

function app_write_processed_image($image, $mime, $path) {
    if ($mime === 'image/jpeg') {
        return imagejpeg($image, $path, APP_IMAGE_JPEG_QUALITY);
    }

    if ($mime === 'image/png') {
        imagealphablending($image, false);
        imagesavealpha($image, true);
        return imagepng($image, $path, APP_IMAGE_PNG_COMPRESSION);
    }

    if ($mime === 'image/webp') {
        imagealphablending($image, true);
        imagesavealpha($image, true);
        return imagewebp($image, $path, APP_IMAGE_WEBP_QUALITY);
    }

    if ($mime === 'image/gif') {
        return imagegif($image, $path);
    }

    return false;
}

function app_process_uploaded_image($tmpName, $mime, $destinationPath, $imageInfo, $maxDimension = APP_IMAGE_MAX_DIMENSION) {
    if (!app_can_process_image_with_gd($mime, $tmpName)) {
        return false;
    }

    $sourceWidth = max(1, (int) ($imageInfo[0] ?? 0));
    $sourceHeight = max(1, (int) ($imageInfo[1] ?? 0));
    $sourceImage = app_load_image_resource($tmpName, $mime);
    if ($sourceImage === false) {
        return false;
    }

    if ($mime === 'image/jpeg') {
        $rotated = app_apply_jpeg_orientation($sourceImage, $tmpName);
        if ($rotated !== $sourceImage) {
            imagedestroy($sourceImage);
            $sourceImage = $rotated;
            $sourceWidth = imagesx($sourceImage);
            $sourceHeight = imagesy($sourceImage);
        }
    }

    $maxDimension = max(1, (int) $maxDimension);
    $scale = min(
        1,
        $maxDimension / max(1, $sourceWidth),
        $maxDimension / max(1, $sourceHeight)
    );
    $targetWidth = max(1, (int) round($sourceWidth * $scale));
    $targetHeight = max(1, (int) round($sourceHeight * $scale));

    $outputImage = $sourceImage;
    if ($targetWidth !== $sourceWidth || $targetHeight !== $sourceHeight) {
        $resampled = app_build_resampled_image(
            $sourceImage,
            $sourceWidth,
            $sourceHeight,
            $targetWidth,
            $targetHeight,
            $mime !== 'image/jpeg'
        );
        imagedestroy($sourceImage);
        if ($resampled === false) {
            return false;
        }
        $outputImage = $resampled;
    }

    $written = app_write_processed_image($outputImage, $mime, $destinationPath);
    imagedestroy($outputImage);

    return $written;
}

function app_normalize_profile_image($image) {
    if (!is_array($image)) {
        return null;
    }

    $allowedTypes = app_allowed_image_upload_types();
    $token = app_normalize_upload_token($image['token'] ?? '');
    $mime = (string) ($image['mime'] ?? '');
    $ext = strtolower(trim((string) ($image['ext'] ?? '')));
    $size = max(0, (int) ($image['size'] ?? 0));
    $uploadedAt = max(0, (int) ($image['uploaded_at'] ?? 0));

    if (
        $token === '' ||
        !isset($allowedTypes[$mime]) ||
        $allowedTypes[$mime] !== $ext ||
        $size <= 0 ||
        $size > APP_PROFILE_IMAGE_MAX_BYTES ||
        $uploadedAt <= 0
    ) {
        return null;
    }

    return [
        'token' => $token,
        'mime' => $mime,
        'ext' => $ext,
        'size' => $size,
        'uploaded_at' => $uploadedAt,
    ];
}

function app_profile_image_path($image) {
    $image = app_normalize_profile_image($image);
    if ($image === null) {
        return '';
    }

    return APP_PROFILE_IMAGE_DIR . '/' . $image['token'] . '.' . $image['ext'];
}

function app_profile_image_is_available($image) {
    $path = app_profile_image_path($image);
    return $path !== '' && is_file($path);
}

function app_delete_profile_image_file($image) {
    $path = app_profile_image_path($image);
    if ($path !== '' && is_file($path)) {
        @unlink($path);
    }
}

function app_normalize_group_avatar($image) {
    if (!is_array($image)) {
        return null;
    }

    $allowedTypes = app_allowed_image_upload_types();
    $token = app_normalize_upload_token($image['token'] ?? '');
    $mime = (string) ($image['mime'] ?? '');
    $ext = strtolower(trim((string) ($image['ext'] ?? '')));
    $size = max(0, (int) ($image['size'] ?? 0));
    $uploadedAt = max(0, (int) ($image['uploaded_at'] ?? 0));

    if (
        $token === '' ||
        !isset($allowedTypes[$mime]) ||
        $allowedTypes[$mime] !== $ext ||
        $size <= 0 ||
        $size > APP_PROFILE_IMAGE_MAX_BYTES ||
        $uploadedAt <= 0
    ) {
        return null;
    }

    return [
        'token' => $token,
        'mime' => $mime,
        'ext' => $ext,
        'size' => $size,
        'uploaded_at' => $uploadedAt,
    ];
}

function app_group_avatar_path($image) {
    $image = app_normalize_group_avatar($image);
    if ($image === null) {
        return '';
    }

    return APP_GROUP_IMAGE_DIR . '/' . $image['token'] . '.' . $image['ext'];
}

function app_group_avatar_is_available($image) {
    $path = app_group_avatar_path($image);
    return $path !== '' && is_file($path);
}

function app_delete_group_avatar_file($image) {
    $path = app_group_avatar_path($image);
    if ($path !== '' && is_file($path)) {
        @unlink($path);
    }
}

function app_store_uploaded_group_avatar($file) {
    if (!is_array($file)) {
        return null;
    }

    $error = (int) ($file['error'] ?? UPLOAD_ERR_NO_FILE);
    if ($error === UPLOAD_ERR_NO_FILE) {
        return null;
    }

    if ($error !== UPLOAD_ERR_OK) {
        throw new RuntimeException('آپلود تصویر گروه انجام نشد.');
    }

    $size = max(0, (int) ($file['size'] ?? 0));
    if ($size <= 0 || $size > APP_PROFILE_IMAGE_MAX_BYTES) {
        throw new RuntimeException('حجم تصویر گروه بیشتر از حد مجاز است.');
    }

    $tmpName = (string) ($file['tmp_name'] ?? '');
    if ($tmpName === '' || !is_uploaded_file($tmpName)) {
        throw new RuntimeException('فایل تصویر گروه معتبر نیست.');
    }

    $allowedTypes = app_allowed_image_upload_types();
    $mime = app_resolve_uploaded_mime($file, $allowedTypes);
    if ($mime === '') {
        throw new RuntimeException('فرمت تصویر گروه پشتیبانی نمی‌شود.');
    }

    $imageInfo = @getimagesize($tmpName);
    if ($imageInfo === false) {
        throw new RuntimeException('فایل انتخاب‌شده تصویر معتبر نیست.');
    }

    ensure_directory(APP_GROUP_IMAGE_DIR);
    $token = bin2hex(random_bytes(16));
    $ext = $allowedTypes[$mime];
    $path = APP_GROUP_IMAGE_DIR . '/' . $token . '.' . $ext;
    $stored = app_process_uploaded_image($tmpName, $mime, $path, $imageInfo, APP_PROFILE_IMAGE_MAX_DIMENSION);
    if ($stored === false && !move_uploaded_file($tmpName, $path)) {
        throw new RuntimeException('ذخیره تصویر گروه انجام نشد.');
    }

    @chmod($path, 0600);

    $storedSize = @filesize($path);
    if ($storedSize === false || $storedSize <= 0 || $storedSize > APP_PROFILE_IMAGE_MAX_BYTES) {
        @unlink($path);
        throw new RuntimeException('ذخیره تصویر گروه انجام نشد.');
    }

    return [
        'token' => $token,
        'mime' => $mime,
        'ext' => $ext,
        'size' => (int) $storedSize,
        'uploaded_at' => time(),
    ];
}

function app_group_avatar_url($groupOrId, $groups = null) {
    $group = null;
    $groupId = '';

    if (is_array($groupOrId)) {
        $group = $groupOrId;
        $groupId = normalize_group_id($group['id'] ?? '');
    } else {
        $groupId = normalize_group_id($groupOrId);
        if ($groupId !== '') {
            $group = app_group_record($groupId, $groups);
        }
    }

    if (!is_array($group) || $groupId === '') {
        return '';
    }

    $image = app_normalize_group_avatar($group['avatar'] ?? null);
    if ($image === null || !app_group_avatar_is_available($image)) {
        return '';
    }

    return app_url('api', [
        'action' => 'group_avatar',
        'gid' => $groupId,
        'v' => $image['uploaded_at'],
    ]);
}

function app_store_uploaded_profile_image($file) {
    if (!is_array($file)) {
        return null;
    }

    $error = (int) ($file['error'] ?? UPLOAD_ERR_NO_FILE);
    if ($error === UPLOAD_ERR_NO_FILE) {
        return null;
    }

    if ($error !== UPLOAD_ERR_OK) {
        throw new RuntimeException('آپلود عکس پروفایل انجام نشد.');
    }

    $size = max(0, (int) ($file['size'] ?? 0));
    if ($size <= 0 || $size > APP_PROFILE_IMAGE_MAX_BYTES) {
        throw new RuntimeException('حجم عکس پروفایل بیشتر از حد مجاز است.');
    }

    $tmpName = (string) ($file['tmp_name'] ?? '');
    if ($tmpName === '' || !is_uploaded_file($tmpName)) {
        throw new RuntimeException('فایل عکس پروفایل معتبر نیست.');
    }

    $allowedTypes = app_allowed_image_upload_types();
    $mime = app_resolve_uploaded_mime($file, $allowedTypes);
    if ($mime === '') {
        throw new RuntimeException('فرمت عکس پروفایل پشتیبانی نمی‌شود.');
    }

    $imageInfo = @getimagesize($tmpName);
    if ($imageInfo === false) {
        throw new RuntimeException('فایل انتخاب‌شده تصویر معتبر نیست.');
    }

    ensure_directory(APP_PROFILE_IMAGE_DIR);
    $token = bin2hex(random_bytes(16));
    $ext = $allowedTypes[$mime];
    $path = APP_PROFILE_IMAGE_DIR . '/' . $token . '.' . $ext;
    $stored = app_process_uploaded_image($tmpName, $mime, $path, $imageInfo, APP_PROFILE_IMAGE_MAX_DIMENSION);
    if ($stored === false && !move_uploaded_file($tmpName, $path)) {
        throw new RuntimeException('ذخیره عکس پروفایل انجام نشد.');
    }

    @chmod($path, 0600);

    $storedSize = @filesize($path);
    if ($storedSize === false || $storedSize <= 0 || $storedSize > APP_PROFILE_IMAGE_MAX_BYTES) {
        @unlink($path);
        throw new RuntimeException('ذخیره عکس پروفایل انجام نشد.');
    }

    return [
        'token' => $token,
        'mime' => $mime,
        'ext' => $ext,
        'size' => (int) $storedSize,
        'uploaded_at' => time(),
    ];
}

function app_store_uploaded_image($file, $readers, $uploaderEmail = '') {
    $readers = normalize_email_list($readers);
    if (!is_array($file) || empty($readers)) {
        return null;
    }

    $error = (int) ($file['error'] ?? UPLOAD_ERR_NO_FILE);
    if ($error === UPLOAD_ERR_NO_FILE) {
        return null;
    }

    if ($error !== UPLOAD_ERR_OK) {
        throw new RuntimeException('آپلود تصویر انجام نشد.');
    }

    $maxBytes = app_effective_image_upload_max_bytes($uploaderEmail);
    $size = max(0, (int) ($file['size'] ?? 0));
    if ($size <= 0 || $size > $maxBytes) {
        throw new RuntimeException('حجم تصویر بیشتر از حد مجاز است. حداکثر ' . app_format_upload_limit_label($maxBytes) . '.');
    }

    $tmpName = (string) ($file['tmp_name'] ?? '');
    if ($tmpName === '' || !is_uploaded_file($tmpName)) {
        throw new RuntimeException('فایل تصویر معتبر نیست.');
    }

    $allowedTypes = app_allowed_image_upload_types();
    $mime = app_resolve_uploaded_mime($file, $allowedTypes);
    if ($mime === '') {
        throw new RuntimeException('فرمت تصویر پشتیبانی نمی‌شود.');
    }

    if (!app_is_browser_safe_image_upload_type($mime) && !app_is_heic_image_upload_type($mime) && !app_can_process_image_with_gd($mime, $tmpName)) {
        throw new RuntimeException('این فرمت تصویر در بیشتر دستگاه‌ها به‌درستی نمایش داده نمی‌شود. لطفاً تصویر را به JPG، PNG یا WebP تبدیل کرده و دوباره ارسال کنید.');
    }

    $sourceHash = (string) @hash_file('sha256', $tmpName);
    if ($sourceHash !== '') {
        $reusable = app_find_reusable_uploaded_media('image', $uploaderEmail, $sourceHash, $size);
        $cloned = app_clone_reusable_uploaded_media('image', $reusable, $readers, $uploaderEmail);
        if ($cloned !== null) {
            app_remember_reusable_uploaded_media('image', $uploaderEmail, $sourceHash, $size, $cloned);
            return $cloned;
        }
    }

    $resourceSlot = app_acquire_media_upload_resource_slot($uploaderEmail);

    try {
        $imageInfo = null;
        if (!app_is_heic_image_upload_type($mime) && app_can_process_image_with_gd($mime, $tmpName)) {
            $imageInfo = @getimagesize($tmpName);
            if ($imageInfo === false) {
                throw new RuntimeException('فایل انتخاب‌شده تصویر معتبر نیست.');
            }
        }

        ensure_directory(APP_UPLOAD_DIR);
        $token = bin2hex(random_bytes(16));
        $ext = $allowedTypes[$mime];
        $path = APP_UPLOAD_DIR . '/' . $token . '.' . $ext;
        $stored = is_array($imageInfo) ? app_process_uploaded_image($tmpName, $mime, $path, $imageInfo) : false;
        if ($stored === false && !move_uploaded_file($tmpName, $path)) {
            throw new RuntimeException('ذخیره تصویر انجام نشد.');
        }

        @chmod($path, 0600);

        $storedSize = @filesize($path);
        if ($storedSize === false || $storedSize <= 0 || $storedSize > $maxBytes) {
            @unlink($path);
            throw new RuntimeException('ذخیره تصویر انجام نشد.');
        }

        $uploadedAt = time();
        $expiresAt = $uploadedAt + app_effective_media_ttl_seconds($uploaderEmail);
        app_mark_media_file_expiration($path, $expiresAt);
        $record = [
            'token' => $token,
            'mime' => $mime,
            'ext' => $ext,
            'size' => (int) $storedSize,
            'uploaded_at' => $uploadedAt,
            'expires_at' => $expiresAt,
            'readers' => $readers,
        ];
        if ($sourceHash !== '') {
            app_remember_reusable_uploaded_media('image', $uploaderEmail, $sourceHash, $size, $record);
        }
        return $record;
    } finally {
        app_release_media_upload_resource_slot($resourceSlot);
    }
}

function app_store_uploaded_video($file, $readers, $uploaderEmail = '') {
    $readers = normalize_email_list($readers);
    if (!is_array($file) || empty($readers)) {
        return null;
    }

    $error = (int) ($file['error'] ?? UPLOAD_ERR_NO_FILE);
    if ($error === UPLOAD_ERR_NO_FILE) {
        return null;
    }

    if ($error !== UPLOAD_ERR_OK) {
        throw new RuntimeException('آپلود ویدیو انجام نشد.');
    }

    $maxBytes = app_effective_video_upload_max_bytes($uploaderEmail);
    $size = max(0, (int) ($file['size'] ?? 0));
    if ($size <= 0 || $size > $maxBytes) {
        throw new RuntimeException('حجم ویدیو بیشتر از حد مجاز است. حداکثر ' . app_format_upload_limit_label($maxBytes) . '.');
    }

    $tmpName = (string) ($file['tmp_name'] ?? '');
    if ($tmpName === '' || !is_uploaded_file($tmpName)) {
        throw new RuntimeException('فایل ویدیو معتبر نیست.');
    }

    $allowedTypes = app_allowed_video_upload_types();
    $mime = app_resolve_uploaded_mime($file, $allowedTypes);
    if ($mime === '') {
        throw new RuntimeException('فرمت ویدیو پشتیبانی نمی‌شود.');
    }

    $sourceHash = (string) @hash_file('sha256', $tmpName);
    if ($sourceHash !== '') {
        $reusable = app_find_reusable_uploaded_media('video', $uploaderEmail, $sourceHash, $size);
        $cloned = app_clone_reusable_uploaded_media('video', $reusable, $readers, $uploaderEmail);
        if ($cloned !== null) {
            app_remember_reusable_uploaded_media('video', $uploaderEmail, $sourceHash, $size, $cloned);
            return $cloned;
        }
    }

    $resourceSlot = app_acquire_media_upload_resource_slot($uploaderEmail);

    try {
        ensure_directory(APP_VIDEO_DIR);
        $token = bin2hex(random_bytes(16));
        $ext = 'mp4';
        $mime = 'video/mp4';
        $path = APP_VIDEO_DIR . '/' . $token . '.' . $ext;

        $optimized = false;
        $transcodeLock = app_acquire_ffmpeg_transcode_lock();
        if (is_resource($transcodeLock)) {
            try {
                $optimized = app_optimize_uploaded_video($tmpName, $path);
            } finally {
                app_release_ffmpeg_transcode_lock($transcodeLock);
            }
        }

        if (!$optimized) {
            $mime = app_resolve_uploaded_mime($file, $allowedTypes);
            if ($mime === '') {
                throw new RuntimeException('فرمت ویدیو پشتیبانی نمی‌شود.');
            }

            $ext = $allowedTypes[$mime];
            $path = APP_VIDEO_DIR . '/' . $token . '.' . $ext;
            if (!move_uploaded_file($tmpName, $path)) {
                throw new RuntimeException('ذخیره ویدیو انجام نشد.');
            }
            @chmod($path, 0600);
        }

        $storedSize = @filesize($path);
        if ($storedSize === false || $storedSize <= 0 || $storedSize > $maxBytes) {
            @unlink($path);
            throw new RuntimeException('ذخیره ویدیو انجام نشد.');
        }

        $uploadedAt = time();
        $expiresAt = $uploadedAt + app_effective_media_ttl_seconds($uploaderEmail);
        app_mark_media_file_expiration($path, $expiresAt);
        $record = [
            'token' => $token,
            'mime' => $mime,
            'ext' => $ext,
            'size' => (int) $storedSize,
            'uploaded_at' => $uploadedAt,
            'expires_at' => $expiresAt,
            'readers' => $readers,
        ];
        if ($sourceHash !== '') {
            app_remember_reusable_uploaded_media('video', $uploaderEmail, $sourceHash, $size, $record);
        }
        return $record;
    } finally {
        app_release_media_upload_resource_slot($resourceSlot);
    }
}

function app_resolve_uploaded_mime($file, $allowedTypes) {
    $candidates = [];
    $tmpName = (string) ($file['tmp_name'] ?? '');

    if ($tmpName !== '') {
        if (class_exists('finfo')) {
            $finfo = new finfo(FILEINFO_MIME_TYPE);
            $detected = (string) $finfo->file($tmpName);
            if ($detected !== '') {
                $candidates[] = $detected;
            }
        } elseif (function_exists('mime_content_type')) {
            $detected = (string) mime_content_type($tmpName);
            if ($detected !== '') {
                $candidates[] = $detected;
            }
        }
    }

    foreach ($candidates as $candidate) {
        if (isset($allowedTypes[$candidate])) {
            return $candidate;
        }
    }

    $originalName = (string) ($file['name'] ?? '');
    $originalExt = strtolower(trim((string) pathinfo($originalName, PATHINFO_EXTENSION)));
    $extensionAliases = [
        'jpeg' => 'jpg',
        'mpg' => 'mpeg',
        'm2ts' => 'ts',
    ];
    if ($originalExt !== '' && isset($extensionAliases[$originalExt])) {
        $originalExt = $extensionAliases[$originalExt];
    }
    if ($originalExt !== '') {
        foreach ($allowedTypes as $candidateMime => $candidateExt) {
            if (strtolower((string) $candidateExt) === $originalExt) {
                return (string) $candidateMime;
            }
        }
    }

    return '';
}

function app_media_dedup_index_path() {
    return APP_STORAGE_DIR . '/media-dedup-index.json';
}

function app_media_dedup_key($kind, $uploaderEmail, $sourceHash, $sourceSize) {
    $kind = strtolower(trim((string) $kind));
    $uploaderEmail = normalize_email($uploaderEmail);
    $sourceHash = strtolower(trim((string) $sourceHash));
    $sourceSize = max(0, (int) $sourceSize);
    if ($kind === '' || $uploaderEmail === '' || !preg_match('/^[a-f0-9]{64}$/', $sourceHash) || $sourceSize <= 0) {
        return '';
    }

    return hash('sha256', $uploaderEmail) . ':' . $kind . ':' . $sourceHash . ':' . $sourceSize;
}

function app_uploaded_media_path_for_kind($kind, $record) {
    $record = is_array($record) ? $record : [];
    $kind = strtolower(trim((string) $kind));
    if ($kind === 'image') {
        return app_message_image_path($record);
    }
    if ($kind === 'video') {
        return app_message_video_path($record);
    }

    return '';
}

function app_normalize_uploaded_media_for_kind($kind, $record) {
    $kind = strtolower(trim((string) $kind));
    if ($kind === 'image') {
        return app_normalize_message_image($record);
    }
    if ($kind === 'video') {
        return app_normalize_message_video($record);
    }

    return null;
}

function app_find_reusable_uploaded_media($kind, $uploaderEmail, $sourceHash, $sourceSize) {
    $key = app_media_dedup_key($kind, $uploaderEmail, $sourceHash, $sourceSize);
    if ($key === '') {
        return null;
    }

    $index = json_read_file(app_media_dedup_index_path(), []);
    $entry = is_array($index) && is_array($index[$key] ?? null) ? $index[$key] : null;
    $record = is_array($entry['record'] ?? null) ? $entry['record'] : null;
    $record = app_normalize_uploaded_media_for_kind($kind, $record);
    if ($record === null || (int) ($record['expires_at'] ?? 0) <= time()) {
        return null;
    }

    $path = app_uploaded_media_path_for_kind($kind, $record);
    if ($path === '' || !is_file($path)) {
        return null;
    }

    return $record;
}

function app_clone_reusable_uploaded_media($kind, $existingRecord, $readers, $uploaderEmail = '') {
    $existingRecord = app_normalize_uploaded_media_for_kind($kind, $existingRecord);
    $readers = normalize_email_list($readers);
    if ($existingRecord === null || empty($readers)) {
        return null;
    }

    $sourcePath = app_uploaded_media_path_for_kind($kind, $existingRecord);
    if ($sourcePath === '' || !is_file($sourcePath)) {
        return null;
    }

    $kind = strtolower(trim((string) $kind));
    $directory = $kind === 'video' ? APP_VIDEO_DIR : APP_UPLOAD_DIR;
    ensure_directory($directory);

    $token = bin2hex(random_bytes(16));
    $ext = strtolower(trim((string) ($existingRecord['ext'] ?? '')));
    $path = $directory . '/' . $token . '.' . $ext;
    if (!@link($sourcePath, $path)) {
        return null;
    }

    @chmod($path, 0600);
    $uploadedAt = time();
    $expiresAt = $uploadedAt + app_effective_media_ttl_seconds($uploaderEmail);
    app_mark_media_file_expiration($path, $expiresAt);

    return [
        'token' => $token,
        'mime' => $existingRecord['mime'],
        'ext' => $ext,
        'size' => (int) $existingRecord['size'],
        'uploaded_at' => $uploadedAt,
        'expires_at' => $expiresAt,
        'readers' => $readers,
    ];
}

function app_remember_reusable_uploaded_media($kind, $uploaderEmail, $sourceHash, $sourceSize, $record) {
    $key = app_media_dedup_key($kind, $uploaderEmail, $sourceHash, $sourceSize);
    $record = app_normalize_uploaded_media_for_kind($kind, $record);
    if ($key === '' || $record === null) {
        return;
    }

    $path = app_uploaded_media_path_for_kind($kind, $record);
    if ($path === '' || !is_file($path)) {
        return;
    }

    $lockHandle = app_acquire_maintenance_lock('media-dedup-index', 500);
    if (!is_resource($lockHandle)) {
        return;
    }

    try {
        $index = json_read_file(app_media_dedup_index_path(), []);
        $index = is_array($index) ? $index : [];
        $index[$key] = [
            'kind' => strtolower(trim((string) $kind)),
            'record' => $record,
            'updated_at' => time(),
        ];
        json_write_file(app_media_dedup_index_path(), $index);
    } catch (RuntimeException $exception) {
        // Dedup is an optimization only; media delivery must not depend on this index.
    } finally {
        app_release_maintenance_lock($lockHandle);
    }
}

function app_normalize_message_voice($voice) {
    if (!is_array($voice)) {
        return null;
    }

    $allowedTypes = app_allowed_voice_upload_types();
    $token = app_normalize_upload_token($voice['token'] ?? '');
    $mime = strtolower(trim((string) ($voice['mime'] ?? '')));
    $ext = strtolower(trim((string) ($voice['ext'] ?? '')));
    $size = max(0, (int) ($voice['size'] ?? 0));
    $uploadedAt = max(0, (int) ($voice['uploaded_at'] ?? 0));
    $durationMs = max(0, (int) ($voice['duration_ms'] ?? 0));
    $readers = normalize_email_list($voice['readers'] ?? []);
    $recipientEmail = normalize_email($voice['recipient_email'] ?? '');
    $recipientSeenAt = max(0, (int) ($voice['recipient_seen_at'] ?? 0));
    $recipientPlayedAt = max(0, (int) ($voice['recipient_played_at'] ?? 0));
    $deleteAfter = max(0, (int) ($voice['delete_after'] ?? 0));
    $expiresAt = max(0, (int) ($voice['expires_at'] ?? 0));

    if (
        $token === '' ||
        !isset($allowedTypes[$mime]) ||
        $allowedTypes[$mime] !== $ext ||
        $size <= 0 ||
        $size > APP_VOICE_UPLOAD_MAX_BYTES ||
        $uploadedAt <= 0 ||
        $durationMs <= 0 ||
        $durationMs > (APP_VOICE_MAX_DURATION_SECONDS * 1000) ||
        count($readers) < 2
    ) {
        return null;
    }

    if ($recipientEmail !== '' && !in_array($recipientEmail, $readers, true)) {
        return null;
    }

    if ($recipientPlayedAt > 0 && $recipientSeenAt === 0) {
        $recipientSeenAt = $uploadedAt;
    }

    if ($expiresAt > 0 && $expiresAt <= $uploadedAt) {
        return null;
    }

    if ($deleteAfter > 0 && $recipientPlayedAt === 0) {
        $deleteAfter = 0;
    }

    return [
        'token' => $token,
        'mime' => $mime,
        'ext' => $ext,
        'size' => $size,
        'uploaded_at' => $uploadedAt,
        'duration_ms' => $durationMs,
        'readers' => $readers,
        'recipient_email' => $recipientEmail,
        'recipient_seen_at' => $recipientSeenAt,
        'recipient_played_at' => $recipientPlayedAt,
        'delete_after' => $deleteAfter,
        'expires_at' => $expiresAt,
    ];
}

function app_message_voice_path($voice) {
    $voice = app_normalize_message_voice($voice);
    if ($voice === null) {
        return '';
    }

    return APP_VOICE_DIR . '/' . $voice['token'] . '.' . $voice['ext'];
}

function app_message_voice_stream_cache_path($voice) {
    $voice = app_normalize_message_voice($voice);
    if ($voice === null) {
        return '';
    }

    return APP_VOICE_DIR . '/' . $voice['token'] . '.stream.m4a';
}

function app_message_voice_is_visible_to($voice, $readerEmail) {
    $voice = app_normalize_message_voice($voice);
    $readerEmail = normalize_email($readerEmail);
    if ($voice === null || $readerEmail === '') {
        return false;
    }

    return in_array($readerEmail, $voice['readers'], true);
}

function app_message_voice_is_recipient($voice, $readerEmail) {
    $voice = app_normalize_message_voice($voice);
    $readerEmail = normalize_email($readerEmail);
    if ($voice === null || $readerEmail === '') {
        return false;
    }

    return $voice['recipient_email'] !== '' && $voice['recipient_email'] === $readerEmail;
}

function app_delete_message_voice_file($voice) {
    $path = app_message_voice_path($voice);
    if ($path !== '') {
        app_unregister_media_expiration($path);
    }
    if ($path !== '' && is_file($path)) {
        @unlink(app_media_expiry_sidecar_path($path));
        @unlink($path);
    }

    $cachePath = app_message_voice_stream_cache_path($voice);
    if ($cachePath !== '' && $cachePath !== $path) {
        app_unregister_media_expiration($cachePath);
        @unlink(app_media_expiry_sidecar_path($cachePath));
        if (is_file($cachePath)) {
            @unlink($cachePath);
        }
    }
}

function app_message_voice_is_available($voice, $readerEmail = '') {
    $voice = app_normalize_message_voice($voice);
    if ($voice === null) {
        return false;
    }

    if ($readerEmail !== '' && !app_message_voice_is_visible_to($voice, $readerEmail)) {
        return false;
    }

    if ($voice['expires_at'] > 0 && $voice['expires_at'] <= time()) {
        app_delete_message_voice_file($voice);
        return false;
    }

    if ($voice['delete_after'] > 0 && $voice['delete_after'] <= time()) {
        app_delete_message_voice_file($voice);
        return false;
    }

    return is_file(app_message_voice_path($voice));
}

function app_message_voice_mark_seen($voice, $readerEmail) {
    $voice = app_normalize_message_voice($voice);
    $readerEmail = normalize_email($readerEmail);
    if ($voice === null || !app_message_voice_is_recipient($voice, $readerEmail) || $voice['recipient_seen_at'] > 0) {
        return $voice;
    }

    $voice['recipient_seen_at'] = time();
    return $voice;
}

function app_message_voice_mark_played($voice, $readerEmail) {
    $voice = app_normalize_message_voice($voice);
    $readerEmail = normalize_email($readerEmail);
    if ($voice === null || !app_message_voice_is_recipient($voice, $readerEmail)) {
        return $voice;
    }

    $now = time();
    if ($voice['recipient_seen_at'] === 0) {
        $voice['recipient_seen_at'] = $now;
    }
    if ($voice['recipient_played_at'] === 0) {
        $voice['recipient_played_at'] = $now;
        if ($voice['expires_at'] <= 0) {
            $voice['delete_after'] = $now + APP_VOICE_DELETE_AFTER_PLAY_SECONDS;
        }
    }

    return $voice;
}

function app_store_uploaded_voice($file, $readers, $recipientEmail, $durationMs, $uploaderEmail = '') {
    $readers = normalize_email_list($readers);
    $recipientEmail = normalize_email($recipientEmail);
    $durationMs = max(0, (int) $durationMs);
    if (!is_array($file) || count($readers) < 2) {
        return null;
    }

    if ($recipientEmail !== '' && !in_array($recipientEmail, $readers, true)) {
        return null;
    }

    $error = (int) ($file['error'] ?? UPLOAD_ERR_NO_FILE);
    if ($error === UPLOAD_ERR_NO_FILE) {
        return null;
    }

    if ($error !== UPLOAD_ERR_OK) {
        throw new RuntimeException('آپلود پیام صوتی انجام نشد.');
    }

    $size = max(0, (int) ($file['size'] ?? 0));
    if ($size <= 0 || $size > APP_VOICE_UPLOAD_MAX_BYTES) {
        throw new RuntimeException('حجم پیام صوتی بیشتر از حد مجاز است.');
    }

    if ($durationMs <= 0 || $durationMs > (APP_VOICE_MAX_DURATION_SECONDS * 1000)) {
        throw new RuntimeException('مدت پیام صوتی معتبر نیست.');
    }

    $tmpName = (string) ($file['tmp_name'] ?? '');
    if ($tmpName === '' || !is_uploaded_file($tmpName)) {
        throw new RuntimeException('فایل پیام صوتی معتبر نیست.');
    }

    $allowedTypes = app_allowed_voice_upload_types();
    $mime = app_resolve_uploaded_mime($file, $allowedTypes);
    if ($mime === '') {
        throw new RuntimeException('فرمت پیام صوتی پشتیبانی نمی‌شود.');
    }

    $resourceSlot = app_acquire_media_upload_resource_slot($uploaderEmail);

    try {
        ensure_directory(APP_VOICE_DIR);
        $token = bin2hex(random_bytes(16));
        $storedMime = $mime;
        $storedExt = $allowedTypes[$mime];
        $path = APP_VOICE_DIR . '/' . $token . '.' . $storedExt;

        $optimized = false;
        if (app_should_optimize_uploaded_voice($mime)) {
            $optimizedPath = APP_VOICE_DIR . '/' . $token . '.m4a';
            $transcodeLock = app_acquire_ffmpeg_transcode_lock(12000);
            if (is_resource($transcodeLock)) {
                try {
                    if (app_optimize_uploaded_voice($tmpName, $optimizedPath)) {
                        $path = $optimizedPath;
                        $storedMime = 'audio/mp4';
                        $storedExt = 'm4a';
                        $optimized = true;
                    }
                } finally {
                    app_release_ffmpeg_transcode_lock($transcodeLock);
                }
            }
        }

        if (!$optimized && !move_uploaded_file($tmpName, $path)) {
            throw new RuntimeException('ذخیره پیام صوتی انجام نشد.');
        }

        @chmod($path, 0600);

        $storedSize = @filesize($path);
        if ($storedSize === false || $storedSize <= 0 || $storedSize > APP_VOICE_UPLOAD_MAX_BYTES) {
            @unlink($path);
            throw new RuntimeException('ذخیره پیام صوتی انجام نشد.');
        }

        $uploadedAt = time();
        $expiresAt = $uploadedAt + app_effective_voice_ttl_seconds($uploaderEmail);
        app_mark_media_file_expiration($path, $expiresAt);
        return [
            'token' => $token,
            'mime' => $storedMime,
            'ext' => $storedExt,
            'size' => (int) $storedSize,
            'uploaded_at' => $uploadedAt,
            'duration_ms' => $durationMs,
            'readers' => $readers,
            'recipient_email' => $recipientEmail,
            'recipient_seen_at' => 0,
            'recipient_played_at' => 0,
            'delete_after' => 0,
            'expires_at' => $expiresAt,
        ];
    } finally {
        app_release_media_upload_resource_slot($resourceSlot);
    }
}

function app_normalize_message_pdf($pdf) {
    if (!is_array($pdf)) {
        return null;
    }

    $token = app_normalize_upload_token($pdf['token'] ?? '');
    $mime = strtolower(trim((string) ($pdf['mime'] ?? '')));
    $ext = strtolower(trim((string) ($pdf['ext'] ?? '')));
    $size = max(0, (int) ($pdf['size'] ?? 0));
    $uploadedAt = max(0, (int) ($pdf['uploaded_at'] ?? 0));
    $expiresAt = max(0, (int) ($pdf['expires_at'] ?? 0));
    $readers = normalize_email_list($pdf['readers'] ?? []);
    $name = trim((string) ($pdf['name'] ?? ''));

    if (
        $token === '' ||
        $mime !== 'application/pdf' ||
        $ext !== 'pdf' ||
        $size <= 0 ||
        $size > APP_PDF_UPLOAD_MAX_BYTES * 5 ||
        $uploadedAt <= 0 ||
        $expiresAt <= $uploadedAt ||
        empty($readers)
    ) {
        return null;
    }

    return [
        'token' => $token,
        'mime' => $mime,
        'ext' => $ext,
        'size' => $size,
        'name' => $name,
        'uploaded_at' => $uploadedAt,
        'expires_at' => $expiresAt,
        'readers' => $readers,
    ];
}

function app_message_pdf_path($pdf) {
    $pdf = app_normalize_message_pdf($pdf);
    if ($pdf === null) {
        return '';
    }

    return APP_PDF_DIR . '/' . $pdf['token'] . '.pdf';
}

function app_message_pdf_download_name($pdf) {
    $pdf = app_normalize_message_pdf($pdf);
    if ($pdf === null) {
        return '';
    }

    $name = trim($pdf['name'] ?? '');
    if ($name !== '' && preg_match('/^[\w\s\-\.()]+$/u', $name) === 1 && mb_strlen($name) <= 100) {
        $safe = preg_replace('/[^\w\s\-\.()]/u', '', $name);
        if (!preg_match('/\.pdf$/i', $safe)) {
            $safe .= '.pdf';
        }
        return $safe;
    }

    return substr($pdf['token'], 0, 8) . '.pdf';
}

function app_message_pdf_is_visible_to($pdf, $readerEmail) {
    $pdf = app_normalize_message_pdf($pdf);
    $readerEmail = normalize_email($readerEmail);
    if ($pdf === null || $readerEmail === '') {
        return false;
    }

    return in_array($readerEmail, $pdf['readers'], true);
}

function app_delete_message_pdf_file($pdf) {
    $path = app_message_pdf_path($pdf);
    if ($path !== '') {
        app_unregister_media_expiration($path);
    }
    if ($path !== '' && is_file($path)) {
        @unlink(app_media_expiry_sidecar_path($path));
        @unlink($path);
    }
}

function app_message_pdf_is_available($pdf, $readerEmail = '') {
    $pdf = app_normalize_message_pdf($pdf);
    if ($pdf === null) {
        return false;
    }

    if ($readerEmail !== '' && !app_message_pdf_is_visible_to($pdf, $readerEmail)) {
        return false;
    }

    if ($pdf['expires_at'] <= time()) {
        app_delete_message_pdf_file($pdf);
        return false;
    }

    return is_file(app_message_pdf_path($pdf));
}

function app_store_uploaded_pdf($file, $readers, $uploaderEmail = '') {
    $readers = normalize_email_list($readers);
    if (!is_array($file) || empty($readers)) {
        return null;
    }

    $error = (int) ($file['error'] ?? UPLOAD_ERR_NO_FILE);
    if ($error === UPLOAD_ERR_NO_FILE) {
        return null;
    }

    if ($error !== UPLOAD_ERR_OK) {
        throw new RuntimeException('آپلود فایل PDF انجام نشد.');
    }

    $maxBytes = APP_PDF_UPLOAD_MAX_BYTES;
    $size = max(0, (int) ($file['size'] ?? 0));
    if ($size <= 0 || $size > $maxBytes) {
        throw new RuntimeException('حجم فایل PDF بیشتر از حد مجاز است. حداکثر ' . app_format_upload_limit_label($maxBytes) . '.');
    }

    $tmpName = (string) ($file['tmp_name'] ?? '');
    if ($tmpName === '' || !is_uploaded_file($tmpName)) {
        throw new RuntimeException('فایل PDF معتبر نیست.');
    }

    $mime = '';
    if (class_exists('finfo')) {
        $finfo = new finfo(FILEINFO_MIME_TYPE);
        $mime = (string) $finfo->file($tmpName);
    } elseif (function_exists('mime_content_type')) {
        $mime = (string) mime_content_type($tmpName);
    }

    if ($mime !== 'application/pdf') {
        // Fallback: check first bytes for PDF magic
        $fh = @fopen($tmpName, 'rb');
        $header = $fh ? fread($fh, 4) : '';
        if ($fh) fclose($fh);
        if ($header !== '%PDF') {
            throw new RuntimeException('فرمت فایل پشتیبانی نمی‌شود. فقط فایل PDF مجاز است.');
        }
        $mime = 'application/pdf';
    }

    $originalName = trim(basename((string) ($file['name'] ?? '')));

    $resourceSlot = app_acquire_media_upload_resource_slot($uploaderEmail);

    try {
        ensure_directory(APP_PDF_DIR);
        $token = bin2hex(random_bytes(16));
        $path = APP_PDF_DIR . '/' . $token . '.pdf';

        if (!move_uploaded_file($tmpName, $path)) {
            throw new RuntimeException('ذخیره فایل PDF انجام نشد.');
        }

        @chmod($path, 0600);

        $storedSize = @filesize($path);
        if ($storedSize === false || $storedSize <= 0 || $storedSize > $maxBytes) {
            @unlink($path);
            throw new RuntimeException('ذخیره فایل PDF انجام نشد.');
        }

        $uploadedAt = time();
        $expiresAt = $uploadedAt + app_effective_media_ttl_seconds($uploaderEmail);
        app_mark_media_file_expiration($path, $expiresAt);

        return [
            'token' => $token,
            'mime' => 'application/pdf',
            'ext' => 'pdf',
            'size' => (int) $storedSize,
            'name' => $originalName,
            'uploaded_at' => $uploadedAt,
            'expires_at' => $expiresAt,
            'readers' => $readers,
        ];
    } finally {
        app_release_media_upload_resource_slot($resourceSlot);
    }
}

function app_normalize_message_audio($audio) {
    if (!is_array($audio)) {
        return null;
    }

    $allowedTypes = app_allowed_audio_upload_types();
    $token = app_normalize_upload_token($audio['token'] ?? '');
    $mime = strtolower(trim((string) ($audio['mime'] ?? '')));
    $ext = strtolower(trim((string) ($audio['ext'] ?? '')));
    $size = max(0, (int) ($audio['size'] ?? 0));
    $uploadedAt = max(0, (int) ($audio['uploaded_at'] ?? 0));
    $expiresAt = max(0, (int) ($audio['expires_at'] ?? 0));
    $readers = normalize_email_list($audio['readers'] ?? []);
    $name = trim((string) ($audio['name'] ?? ''));

    if (
        $token === '' ||
        !isset($allowedTypes[$mime]) ||
        $allowedTypes[$mime] !== $ext ||
        $size <= 0 ||
        $size > APP_AUDIO_UPLOAD_MAX_BYTES ||
        $uploadedAt <= 0 ||
        $expiresAt <= $uploadedAt ||
        empty($readers)
    ) {
        return null;
    }

    return [
        'token' => $token,
        'mime' => $mime,
        'ext' => $ext,
        'size' => $size,
        'name' => $name,
        'uploaded_at' => $uploadedAt,
        'expires_at' => $expiresAt,
        'readers' => $readers,
    ];
}

function app_message_audio_path($audio) {
    $audio = app_normalize_message_audio($audio);
    if ($audio === null) {
        return '';
    }

    return APP_AUDIO_DIR . '/' . $audio['token'] . '.' . $audio['ext'];
}

function app_message_audio_download_name($audio) {
    $audio = app_normalize_message_audio($audio);
    if ($audio === null) {
        return '';
    }

    $name = trim($audio['name'] ?? '');
    $expectedExtension = '.' . $audio['ext'];
    if ($name !== '' && preg_match('/^[\w\s\-\.()]+$/u', $name) === 1 && mb_strlen($name) <= 100) {
        $safe = preg_replace('/[^\w\s\-\.()]/u', '', $name);
        if (!preg_match('/' . preg_quote($expectedExtension, '/') . '$/i', $safe)) {
            $safe .= $expectedExtension;
        }
        return $safe;
    }

    return substr($audio['token'], 0, 8) . $expectedExtension;
}

function app_message_audio_is_visible_to($audio, $readerEmail) {
    $audio = app_normalize_message_audio($audio);
    $readerEmail = normalize_email($readerEmail);
    if ($audio === null || $readerEmail === '') {
        return false;
    }

    return in_array($readerEmail, $audio['readers'], true);
}

function app_delete_message_audio_file($audio) {
    $path = app_message_audio_path($audio);
    if ($path !== '') {
        app_unregister_media_expiration($path);
    }
    if ($path !== '' && is_file($path)) {
        @unlink(app_media_expiry_sidecar_path($path));
        @unlink($path);
    }
}

function app_message_audio_is_available($audio, $readerEmail = '') {
    $audio = app_normalize_message_audio($audio);
    if ($audio === null) {
        return false;
    }

    if ($readerEmail !== '' && !app_message_audio_is_visible_to($audio, $readerEmail)) {
        return false;
    }

    if ($audio['expires_at'] <= time()) {
        app_delete_message_audio_file($audio);
        return false;
    }

    return is_file(app_message_audio_path($audio));
}

function app_store_uploaded_audio($file, $readers, $uploaderEmail = '') {
    $readers = normalize_email_list($readers);
    if (!is_array($file) || empty($readers)) {
        return null;
    }

    $error = (int) ($file['error'] ?? UPLOAD_ERR_NO_FILE);
    if ($error === UPLOAD_ERR_NO_FILE) {
        return null;
    }

    if ($error !== UPLOAD_ERR_OK) {
        throw new RuntimeException('آپلود فایل صوتی انجام نشد.');
    }

    $maxBytes = APP_AUDIO_UPLOAD_MAX_BYTES;
    $size = max(0, (int) ($file['size'] ?? 0));
    if ($size <= 0 || $size > $maxBytes) {
        throw new RuntimeException('حجم فایل صوتی بیشتر از حد مجاز است. حداکثر ' . app_format_upload_limit_label($maxBytes) . '.');
    }

    $tmpName = (string) ($file['tmp_name'] ?? '');
    if ($tmpName === '' || !is_uploaded_file($tmpName)) {
        throw new RuntimeException('فایل صوتی معتبر نیست.');
    }

    $allowedTypes = app_allowed_audio_upload_types();
    $mime = app_resolve_uploaded_mime($file, $allowedTypes);
    if ($mime === '') {
        throw new RuntimeException('فرمت فایل پشتیبانی نمی‌شود. فقط فایل‌های MP3 و M4A مجاز هستند.');
    }

    $originalName = trim(basename((string) ($file['name'] ?? '')));
    $resourceSlot = app_acquire_media_upload_resource_slot($uploaderEmail);

    try {
        ensure_directory(APP_AUDIO_DIR);
        $token = bin2hex(random_bytes(16));
        $ext = $allowedTypes[$mime];
        $path = APP_AUDIO_DIR . '/' . $token . '.' . $ext;

        if (!move_uploaded_file($tmpName, $path)) {
            throw new RuntimeException('ذخیره فایل صوتی انجام نشد.');
        }

        @chmod($path, 0600);

        $storedSize = @filesize($path);
        if ($storedSize === false || $storedSize <= 0 || $storedSize > $maxBytes) {
            @unlink($path);
            throw new RuntimeException('ذخیره فایل صوتی انجام نشد.');
        }

        $uploadedAt = time();
        $expiresAt = $uploadedAt + app_effective_media_ttl_seconds($uploaderEmail);
        app_mark_media_file_expiration($path, $expiresAt);

        return [
            'token' => $token,
            'mime' => $mime,
            'ext' => $ext,
            'size' => (int) $storedSize,
            'name' => $originalName,
            'uploaded_at' => $uploadedAt,
            'expires_at' => $expiresAt,
            'readers' => $readers,
        ];
    } finally {
        app_release_media_upload_resource_slot($resourceSlot);
    }
}

function normalize_chat_pair_from_cid($cid) {
    $decoded = base64_decode((string) $cid, true);
    if ($decoded === false) {
        return null;
    }

    $parts = explode('|', $decoded);
    if (count($parts) !== 2) {
        return null;
    }

    $user1 = normalize_email($parts[0]);
    $user2 = normalize_email($parts[1]);
    if ($user1 === '' || $user2 === '' || $user1 === $user2) {
        return null;
    }

    $pair = [$user1, $user2];
    sort($pair, SORT_STRING);
    return $pair;
}

function build_cid($user1, $user2) {
    $pair = [normalize_email($user1), normalize_email($user2)];
    sort($pair, SORT_STRING);
    return base64_encode($pair[0] . '|' . $pair[1]);
}

function conversation_storage_key($user1, $user2) {
    $pair = [normalize_email($user1), normalize_email($user2)];
    sort($pair, SORT_STRING);
    return preg_replace('/[^a-z0-9]/i', '', $pair[0] . $pair[1]);
}

function conversation_storage_path($user1, $user2) {
    return APP_STORAGE_DIR . '/messages/' . conversation_storage_key($user1, $user2) . '.json';
}

function app_direct_chat_has_storage($chatPair) {
    if (!is_array($chatPair) || count($chatPair) !== 2) {
        return false;
    }

    return app_message_storage_direct_has_storage($chatPair);
}

function app_direct_chat_is_accessible($chatPair, $users = null) {
    if (!is_array($chatPair) || count($chatPair) !== 2) {
        return false;
    }

    $users = is_array($users) ? $users : app_users();
    if (app_user_exists($chatPair[0], $users) && app_user_exists($chatPair[1], $users)) {
        return true;
    }

    return app_direct_chat_has_storage($chatPair);
}

function direct_thread_read_key($user1, $user2) {
    $pair = [normalize_email($user1), normalize_email($user2)];
    sort($pair, SORT_STRING);
    return $pair[0] . '|' . $pair[1];
}

function normalize_message_id($value) {
    $value = strtolower(trim((string) $value));
    if ($value === '' || preg_match('/^[a-f0-9]{16,64}$/', $value) !== 1) {
        return '';
    }

    return $value;
}

function create_message_id() {
    return bin2hex(random_bytes(8));
}

function app_message_id($messageRow, $index = null) {
    if (is_array($messageRow)) {
        $existing = normalize_message_id($messageRow['id'] ?? '');
        if ($existing !== '') {
            return $existing;
        }
    }

    $seed = [
        'index' => (int) $index,
        'from' => normalize_email($messageRow['from'] ?? ''),
        'time' => isset($messageRow['time']) ? (int) $messageRow['time'] : 0,
        'version' => (string) ($messageRow['version'] ?? ''),
        'msg' => (string) ($messageRow['msg'] ?? ''),
        'ciphertext' => (string) ($messageRow['ciphertext'] ?? ''),
    ];

    return substr(hash('sha256', json_encode($seed, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)), 0, 32);
}

function app_chat_visibility_path($email) {
    $email = normalize_email($email);
    if ($email === '') {
        return APP_CHAT_VISIBILITY_DIR . '/guest.json';
    }

    return APP_CHAT_VISIBILITY_DIR . '/' . md5($email) . '.json';
}

function app_chat_visibility_map($email) {
    ensure_directory(APP_CHAT_VISIBILITY_DIR);
    return json_read_file(app_chat_visibility_path($email), []);
}

function app_normalize_chat_visibility_state($visibility) {
    $visibility = is_array($visibility) ? $visibility : [];
    $clearBefore = max(0, (int) ($visibility['clear_before'] ?? 0));
    $hiddenIds = [];

    foreach ((array) ($visibility['hidden_ids'] ?? []) as $messageId) {
        $normalizedMessageId = normalize_message_id($messageId);
        if ($normalizedMessageId !== '' && !in_array($normalizedMessageId, $hiddenIds, true)) {
            $hiddenIds[] = $normalizedMessageId;
        }
    }

    return [
        'clear_before' => $clearBefore,
        'hidden_ids' => $hiddenIds,
    ];
}

function app_chat_visibility_state_is_empty($visibility) {
    $visibility = app_normalize_chat_visibility_state($visibility);
    return $visibility['clear_before'] <= 0 && empty($visibility['hidden_ids']);
}

function app_chat_visibility_for_thread($email, $threadKey) {
    $email = normalize_email($email);
    $threadKey = trim((string) $threadKey);
    if ($email === '' || $threadKey === '') {
        return app_normalize_chat_visibility_state([]);
    }

    $visibilityMap = app_chat_visibility_map($email);
    return app_normalize_chat_visibility_state($visibilityMap[$threadKey] ?? []);
}

function app_update_chat_visibility($email, $threadKey, callable $mutator) {
    $email = normalize_email($email);
    $threadKey = trim((string) $threadKey);
    if ($email === '' || $threadKey === '') {
        return app_normalize_chat_visibility_state([]);
    }

    $path = app_chat_visibility_path($email);
    $updatedVisibility = app_normalize_chat_visibility_state([]);
    json_update_file($path, [], function ($visibilityMap) use ($threadKey, $mutator, &$updatedVisibility) {
        $visibilityMap = is_array($visibilityMap) ? $visibilityMap : [];
        $currentVisibility = app_normalize_chat_visibility_state($visibilityMap[$threadKey] ?? []);
        $nextVisibility = $mutator($currentVisibility);
        $updatedVisibility = app_normalize_chat_visibility_state(is_array($nextVisibility) ? $nextVisibility : $currentVisibility);

        if (app_chat_visibility_state_is_empty($updatedVisibility)) {
            unset($visibilityMap[$threadKey]);
        } else {
            $visibilityMap[$threadKey] = $updatedVisibility;
        }

        return $visibilityMap;
    });

    return $updatedVisibility;
}

function app_is_message_visible_for_thread($visibility, $messageId, $messageTime) {
    $visibility = app_normalize_chat_visibility_state($visibility);
    $messageId = normalize_message_id($messageId);
    $messageTime = max(0, (int) $messageTime);

    if ($messageId !== '' && in_array($messageId, $visibility['hidden_ids'], true)) {
        return false;
    }

    if ($visibility['clear_before'] > 0 && $messageTime > 0 && $messageTime <= $visibility['clear_before']) {
        return false;
    }

    return true;
}

function normalize_group_id($value) {
    $value = trim((string) $value);
    if ($value === '' || preg_match('/^[a-f0-9]{16}$/', $value) !== 1) {
        return '';
    }

    return $value;
}

function create_group_id() {
    return bin2hex(random_bytes(8));
}

function normalize_email_list($values) {
    if (!is_array($values)) {
        $values = preg_split('/[\s,;]+/u', (string) $values);
    }

    $result = [];
    foreach ($values as $value) {
        $email = normalize_email($value);
        if ($email !== '' && !in_array($email, $result, true)) {
            $result[] = $email;
        }
    }

    sort($result, SORT_STRING);
    return $result;
}

function app_extract_message_participants($messageRow) {
    if (!is_array($messageRow)) {
        return [];
    }

    $participants = [];

    $from = normalize_email($messageRow['from'] ?? '');
    if ($from !== '' && !in_array($from, $participants, true)) {
        $participants[] = $from;
    }

    $keys = $messageRow['keys'] ?? null;
    if (is_array($keys)) {
        foreach (array_keys($keys) as $email) {
            $normalized = normalize_email($email);
            if ($normalized !== '' && !in_array($normalized, $participants, true)) {
                $participants[] = $normalized;
            }
        }
    }

    foreach (['image', 'video', 'voice', 'pdf', 'audio'] as $attachmentKey) {
        $attachment = $messageRow[$attachmentKey] ?? null;
        if (!is_array($attachment)) {
            continue;
        }

        foreach (normalize_email_list($attachment['readers'] ?? []) as $readerEmail) {
            if (!in_array($readerEmail, $participants, true)) {
                $participants[] = $readerEmail;
            }
        }

        $recipientEmail = normalize_email($attachment['recipient_email'] ?? '');
        if ($recipientEmail !== '' && !in_array($recipientEmail, $participants, true)) {
            $participants[] = $recipientEmail;
        }
    }

    return $participants;
}

function app_group_record_from_backups($groupId) {
    return null;
}

function app_partial_group_record($group) {
    if (!is_array($group)) {
        return null;
    }

    $id = normalize_group_id($group['id'] ?? '');
    if ($id === '') {
        return null;
    }

    return [
        'id' => $id,
        'name' => normalize_group_name($group['name'] ?? ''),
        'members' => normalize_email_list($group['members'] ?? []),
        'admins' => normalize_email_list($group['admins'] ?? []),
        'created_by' => normalize_email($group['created_by'] ?? ''),
        'created_at' => max(0, (int) ($group['created_at'] ?? 0)),
        'updated_at' => max(0, (int) ($group['updated_at'] ?? 0)),
        'avatar' => app_normalize_group_avatar($group['avatar'] ?? null),
    ];
}

function app_groups() {
    $signature = app_groups_cache_signature();
    $requestCache = &app_groups_request_cache();
    if ($requestCache['signature'] === $signature && is_array($requestCache['groups'])) {
        return $requestCache['groups'];
    }

    $cachePath = app_groups_cache_path();
    $cachedPayload = json_read_file($cachePath, []);
    if (
        is_array($cachedPayload)
        && (string) ($cachedPayload['signature'] ?? '') === $signature
        && is_array($cachedPayload['groups'] ?? null)
    ) {
        $requestCache = [
            'signature' => $signature,
            'groups' => $cachedPayload['groups'],
        ];
        return $requestCache['groups'];
    }

    $groups = json_read_file(APP_GROUPS_FILE, []);
    $normalizedGroups = [];
    $knownGroupIds = [];
    $partialGroups = [];

    foreach ($groups as $groupRow) {
        $partialGroup = app_partial_group_record($groupRow);
        if (is_array($partialGroup)) {
            $partialGroups[$partialGroup['id']] = $partialGroup;
        }

        $group = app_normalize_group_record($groupRow);
        if (!is_array($group)) {
            continue;
        }

        $normalizedGroups[] = $group;
        $knownGroupIds[$group['id']] = true;
    }

    foreach (glob(APP_STORAGE_DIR . '/messages/group_*.json') ?: [] as $path) {
            if (!is_file($path)) {
                continue;
            }

            $groupId = normalize_group_id(substr(basename($path, '.json'), 6));
            if ($groupId === '' || isset($knownGroupIds[$groupId])) {
                continue;
            }

            $partialGroup = $partialGroups[$groupId] ?? null;
            $backupGroup = app_group_record_from_backups($groupId);
            if (is_array($backupGroup) && !is_array($partialGroup)) {
                $normalizedGroups[] = $backupGroup;
                $knownGroupIds[$groupId] = true;
                continue;
            }

            $members = [];
            $createdBy = '';
            $fallbackCreatedBy = '';
            $createdAt = 0;
            $updatedAt = 0;

            app_message_storage_stream_thread_rows_from_path($path, function ($messageRow) use (&$members, &$createdBy, &$fallbackCreatedBy, &$createdAt, &$updatedAt) {
                foreach (app_extract_message_participants($messageRow) as $participantEmail) {
                    if (!in_array($participantEmail, $members, true)) {
                        $members[] = $participantEmail;
                    }
                }

                $messageFrom = normalize_email($messageRow['from'] ?? '');
                $messageTime = max(0, (int) ($messageRow['time'] ?? 0));
                if ($fallbackCreatedBy === '' && $messageFrom !== '') {
                    $fallbackCreatedBy = $messageFrom;
                }
                if ($messageFrom !== '' && $messageTime > 0 && ($createdAt === 0 || $messageTime < $createdAt)) {
                    $createdAt = $messageTime;
                    $createdBy = $messageFrom;
                }
                if ($messageTime > $updatedAt) {
                    $updatedAt = $messageTime;
                }

                return true;
            });

            if (empty($members)) {
                continue;
            }

            $members = normalize_email_list($members);
            if (count($members) < 2) {
                continue;
            }

            if (is_array($backupGroup)) {
                $members = normalize_email_list(array_merge($members, $backupGroup['members'] ?? []));
            }
            if (is_array($partialGroup)) {
                $members = normalize_email_list(array_merge($members, $partialGroup['members'] ?? []));
            }

            $groupName = '';
            if (is_array($partialGroup) && ($partialGroup['name'] ?? '') !== '') {
                $groupName = $partialGroup['name'];
            } elseif (is_array($backupGroup) && ($backupGroup['name'] ?? '') !== '') {
                $groupName = $backupGroup['name'];
            } else {
                $groupName = 'گروه بازیابی‌شده ' . substr($groupId, 0, 6);
            }

            $candidateCreatedBy = '';
            if (is_array($partialGroup)) {
                $candidateCreatedBy = normalize_email($partialGroup['created_by'] ?? '');
            }
            if ($candidateCreatedBy === '' && is_array($backupGroup)) {
                $candidateCreatedBy = normalize_email($backupGroup['created_by'] ?? '');
            }
            if ($candidateCreatedBy !== '' && in_array($candidateCreatedBy, $members, true)) {
                $createdBy = $candidateCreatedBy;
            }
            if ($createdBy === '') {
                $createdBy = $fallbackCreatedBy;
            }
            if ($createdBy === '' || !in_array($createdBy, $members, true)) {
                $createdBy = $members[0];
            }

            $admins = [];
            if (is_array($partialGroup)) {
                $admins = array_values(array_intersect(normalize_email_list($partialGroup['admins'] ?? []), $members));
            }
            if (empty($admins) && is_array($backupGroup)) {
                $admins = array_values(array_intersect(normalize_email_list($backupGroup['admins'] ?? []), $members));
            }
            if (empty($admins)) {
                $admins = [$createdBy];
            }

            $candidateCreatedAt = 0;
            if (is_array($partialGroup)) {
                $candidateCreatedAt = max($candidateCreatedAt, (int) ($partialGroup['created_at'] ?? 0));
            }
            if (is_array($backupGroup)) {
                $candidateCreatedAt = max($candidateCreatedAt, (int) ($backupGroup['created_at'] ?? 0));
            }
            if ($createdAt <= 0) {
                $createdAt = $candidateCreatedAt;
            }
            if ($createdAt <= 0) {
                $createdAt = $updatedAt > 0 ? $updatedAt : time();
            }

            $candidateUpdatedAt = 0;
            if (is_array($partialGroup)) {
                $candidateUpdatedAt = max($candidateUpdatedAt, (int) ($partialGroup['updated_at'] ?? 0));
            }
            if (is_array($backupGroup)) {
                $candidateUpdatedAt = max($candidateUpdatedAt, (int) ($backupGroup['updated_at'] ?? 0));
            }
            $updatedAt = max($updatedAt, $candidateUpdatedAt, $createdAt);

            $avatar = null;
            if (is_array($partialGroup) && app_normalize_group_avatar($partialGroup['avatar'] ?? null) !== null) {
                $avatar = app_normalize_group_avatar($partialGroup['avatar'] ?? null);
            } elseif (is_array($backupGroup) && app_normalize_group_avatar($backupGroup['avatar'] ?? null) !== null) {
                $avatar = app_normalize_group_avatar($backupGroup['avatar'] ?? null);
            }

            $normalizedGroups[] = [
                'id' => $groupId,
                'name' => $groupName,
                'members' => $members,
                'admins' => $admins,
                'created_by' => $createdBy,
                'created_at' => $createdAt,
                'updated_at' => $updatedAt,
                'avatar' => $avatar,
            ];
            $knownGroupIds[$groupId] = true;
        }

    $requestCache = [
        'signature' => $signature,
        'groups' => $normalizedGroups,
    ];

    $cacheDir = dirname($cachePath);
    ensure_directory($cacheDir);
    try {
        json_write_file($cachePath, [
            'signature' => $signature,
            'groups' => $normalizedGroups,
            'cached_at' => time(),
        ]);
    } catch (RuntimeException $exception) {
        // Group-cache persistence is best-effort.
    }

    return $normalizedGroups;
}

function app_group_record($groupId, $groups = null) {
    $groupId = normalize_group_id($groupId);
    if ($groupId === '') {
        return null;
    }

    $groups = is_array($groups) ? $groups : app_groups();
    foreach ($groups as $group) {
        if (normalize_group_id($group['id'] ?? '') === $groupId) {
            return app_normalize_group_record($group);
        }
    }

    return null;
}

function app_upsert_group_record($group) {
    $normalizedGroup = app_normalize_group_record($group);
    if (!is_array($normalizedGroup)) {
        throw new RuntimeException('Invalid group record.');
    }

    return json_update_file(APP_GROUPS_FILE, [], function ($groups) use ($normalizedGroup) {
        $groups = is_array($groups) ? $groups : [];
        foreach ($groups as $index => $storedGroup) {
            if (normalize_group_id($storedGroup['id'] ?? '') !== $normalizedGroup['id']) {
                continue;
            }

            $groups[$index] = $normalizedGroup;
            return array_values($groups);
        }

        $groups[] = $normalizedGroup;
        return array_values($groups);
    });
}

function app_group_storage_path($groupId) {
    return APP_STORAGE_DIR . '/messages/group_' . normalize_group_id($groupId) . '.json';
}

function group_thread_read_key($groupId) {
    $groupId = normalize_group_id($groupId);
    return $groupId === '' ? '' : 'group:' . $groupId;
}

function app_recent_direct_emails_for_user($myEmail, $users = null) {
    $myEmail = normalize_email($myEmail);
    if ($myEmail === '') {
        return [];
    }

    $users = is_array($users) ? $users : app_users();
    $recentDirectEmails = [];
    $recentFile = APP_STORAGE_DIR . '/recent/' . md5($myEmail) . '.json';
    if (file_exists($recentFile)) {
        $recentDirectEmails = json_read_file($recentFile, []);
        $normalizedRecentDirectEmails = normalize_email_list($recentDirectEmails);
        if (!empty($normalizedRecentDirectEmails)) {
            $activeRecentDirectEmails = [];
            foreach ($normalizedRecentDirectEmails as $candidateEmail) {
                if (app_user_exists($candidateEmail, $users) || app_message_storage_direct_has_storage([$myEmail, $candidateEmail])) {
                    $activeRecentDirectEmails[] = $candidateEmail;
                }
            }

            if (!empty($activeRecentDirectEmails)) {
                return $activeRecentDirectEmails;
            }
        }
    }

    $recentDir = APP_STORAGE_DIR . '/recent/';
    if (is_dir($recentDir)) {
        foreach (glob($recentDir . '*.json') as $file) {
            $other = basename($file, '.json');
            if ($other === md5($myEmail)) {
                continue;
            }

            foreach (json_read_file($file, []) as $candidateMember) {
                if (normalize_email($candidateMember) !== $myEmail) {
                    continue;
                }

                foreach ($users as $user) {
                    $candidateEmail = normalize_email($user['email'] ?? '');
                    if (
                        $candidateEmail !== ''
                        && md5($candidateEmail) === $other
                        && !in_array($candidateEmail, $recentDirectEmails, true)
                    ) {
                        $recentDirectEmails[] = $candidateEmail;
                        break;
                    }
                }
            }
        }
    }

    foreach (glob(APP_STORAGE_DIR . '/messages/*.json') ?: [] as $path) {
        if (!is_file($path) || strpos(basename($path), 'group_') === 0) {
            continue;
        }

        $participants = app_message_storage_thread_participants_from_path($path);
        if (empty($participants)) {
            continue;
        }

        if (!in_array($myEmail, $participants, true)) {
            continue;
        }

        $otherParticipants = array_values(array_filter($participants, function ($participantEmail) use ($myEmail) {
            return $participantEmail !== $myEmail;
        }));
        if (count($otherParticipants) === 1 && !in_array($otherParticipants[0], $recentDirectEmails, true)) {
            $recentDirectEmails[] = $otherParticipants[0];
        }
    }

    return normalize_email_list($recentDirectEmails);
}

function app_message_notification_preview($messageRow, $readerEmail) {
    if (!is_array($messageRow)) {
        return 'پیام جدید';
    }

    $image = app_normalize_message_image($messageRow['image'] ?? null);
    if ($image !== null && app_message_image_is_visible_to($image, $readerEmail)) {
        return 'تصویر';
    }

    $video = app_normalize_message_video($messageRow['video'] ?? null);
    if ($video !== null && app_message_video_is_visible_to($video, $readerEmail)) {
        return 'ویدیو';
    }

    $pdf = app_normalize_message_pdf($messageRow['pdf'] ?? null);
    if ($pdf !== null && app_message_pdf_is_visible_to($pdf, $readerEmail)) {
        return 'PDF';
    }

    $audio = app_normalize_message_audio($messageRow['audio'] ?? null);
    if ($audio !== null && app_message_audio_is_visible_to($audio, $readerEmail)) {
        return 'فایل صوتی';
    }

    $voice = app_normalize_message_voice($messageRow['voice'] ?? null);
    if ($voice !== null && app_message_voice_is_visible_to($voice, $readerEmail)) {
        return 'پیام صوتی';
    }

    $legacyCiphertext = (string) ($messageRow['msg'] ?? '');
    if ($legacyCiphertext !== '') {
        $text = decrypt_message_value($legacyCiphertext, encryption_secret());
        $text = trim((string) $text);
        if ($text !== '') {
            return $text;
        }
    }

    return 'پیام جدید';
}

function app_push_direct_message_event($senderEmail, $recipientEmail, $messageRow, $users = null) {
    $senderEmail = normalize_email($senderEmail);
    $recipientEmail = normalize_email($recipientEmail);
    if ($senderEmail === '' || $recipientEmail === '') {
        return null;
    }

    $emailMap = app_email_name_map_for_emails([$senderEmail], $users);
    $senderLabel = $emailMap[$senderEmail] ?? email_local_part($senderEmail);
    $preview = app_message_notification_preview($messageRow, $recipientEmail);

    return app_push_notification_event(
        'پیام جدید از ' . $senderLabel,
        $preview,
        app_react_chat_url(['cid' => build_cid($recipientEmail, $senderEmail)]),
        'direct:' . $senderEmail,
        'message'
    );
}

function app_push_group_message_event($senderEmail, $recipientEmail, $group, $messageRow, $users = null) {
    $senderEmail = normalize_email($senderEmail);
    $recipientEmail = normalize_email($recipientEmail);
    $group = app_normalize_group_record($group);
    if ($senderEmail === '' || $recipientEmail === '' || !is_array($group)) {
        return null;
    }

    $emailMap = app_email_name_map_for_emails([$senderEmail], $users);
    $senderLabel = $emailMap[$senderEmail] ?? email_local_part($senderEmail);
    $preview = app_message_notification_preview($messageRow, $recipientEmail);

    return app_push_notification_event(
        'پیام جدید در ' . $group['name'],
        $senderLabel . ': ' . $preview,
        app_react_chat_url(['gid' => $group['id']]),
        'group:' . $group['id'],
        'message'
    );
}

function app_push_call_event($callerEmail, $recipientEmail, $cid, $sessionId, $mediaMode, $users = null) {
    $callerEmail = normalize_email($callerEmail);
    $recipientEmail = normalize_email($recipientEmail);
    $sessionId = strtolower(trim((string) $sessionId));
    $mediaMode = trim((string) $mediaMode);
    if ($callerEmail === '' || $recipientEmail === '' || $sessionId === '' || $mediaMode === '') {
        return null;
    }

    $emailMap = app_email_name_map_for_emails([$callerEmail], $users);
    $callerLabel = $emailMap[$callerEmail] ?? email_local_part($callerEmail);
    $isVideo = in_array($mediaMode, ['video_relay', 'video_webrtc', 'special_video'], true);

    return app_push_notification_event(
        $isVideo ? 'تماس تصویری ورودی' : 'تماس صوتی ورودی',
        $callerLabel . ' در حال تماس با شماست.',
        app_react_chat_url(['cid' => $cid, 'answer_call' => $sessionId]),
        'call:' . $sessionId,
        'call'
    );
}

function app_recent_thread_items_cache_path($myEmail) {
    $myEmail = normalize_email($myEmail);
    if ($myEmail === '') {
        return '';
    }

    return APP_STORAGE_DIR . '/cache/recent-threads-' . md5($myEmail) . '.json';
}

function app_recent_thread_items_version_path($myEmail) {
    $myEmail = normalize_email($myEmail);
    if ($myEmail === '') {
        return '';
    }

    return APP_STORAGE_DIR . '/cache/recent-threads-version-' . md5($myEmail) . '.json';
}

function app_recent_thread_items_version_now() {
    return max(1, (int) floor(microtime(true) * 1000));
}

function app_recent_thread_items_current_version($myEmail) {
    $versionPath = app_recent_thread_items_version_path($myEmail);
    if ($versionPath === '' || !is_file($versionPath)) {
        return 0;
    }

    $payload = json_read_file($versionPath, []);
    return max(0, (int) ($payload['version'] ?? 0));
}

function app_touch_recent_thread_items_version($myEmail, $version = 0) {
    $myEmail = normalize_email($myEmail);
    if ($myEmail === '') {
        return 0;
    }

    $versionPath = app_recent_thread_items_version_path($myEmail);
    if ($versionPath === '') {
        return 0;
    }

    $nextVersion = max((int) $version, app_recent_thread_items_version_now());
    $storedVersion = 0;

    try {
        json_update_file($versionPath, [], function ($payload) use ($nextVersion, &$storedVersion) {
            $payload = is_array($payload) ? $payload : [];
            $currentVersion = max(0, (int) ($payload['version'] ?? 0));
            $storedVersion = max($currentVersion, $nextVersion);
            $payload['version'] = $storedVersion;
            return $payload;
        });
    } catch (RuntimeException $exception) {
        return app_recent_thread_items_current_version($myEmail);
    }

    return $storedVersion;
}

function app_invalidate_recent_thread_items_cache($myEmail) {
    app_touch_recent_thread_items_version($myEmail);
}

function app_invalidate_recent_thread_items_cache_for_emails($emails) {
    foreach (normalize_email_list($emails) as $email) {
        app_invalidate_recent_thread_items_cache($email);
    }
}

function app_clear_recent_thread_items_cache($myEmail) {
    $cachePath = app_recent_thread_items_cache_path($myEmail);
    if ($cachePath === '') {
        return;
    }

    app_clear_json_read_cache($cachePath);
    if (is_file($cachePath)) {
        @unlink($cachePath);
    }
}

function app_clear_recent_thread_items_cache_for_emails($emails) {
    foreach (normalize_email_list($emails) as $email) {
        app_clear_recent_thread_items_cache($email);
    }
}

function app_recent_thread_item_cache_audience_for_user_identity($email, $users = null, $groups = null) {
    $email = normalize_email($email);
    if ($email === '') {
        return [];
    }

    $users = is_array($users) ? $users : app_users();
    $groups = is_array($groups) ? $groups : app_groups();
    $affectedEmails = [$email => true];

    foreach ($groups as $groupRow) {
        $group = app_normalize_group_record($groupRow);
        if (!is_array($group) || !app_group_has_member($group, $email)) {
            continue;
        }

        foreach (app_group_member_emails($group) as $memberEmail) {
            $affectedEmails[$memberEmail] = true;
        }
    }

    $recentDir = APP_STORAGE_DIR . '/recent/';
    if (is_dir($recentDir)) {
        $emailByHash = [];
        foreach ($users as $userRow) {
            $userEmail = normalize_email($userRow['email'] ?? '');
            if ($userEmail !== '') {
                $emailByHash[md5($userEmail)] = $userEmail;
            }
        }

        foreach (glob($recentDir . '*.json') ?: [] as $path) {
            $ownerEmail = $emailByHash[basename($path, '.json')] ?? '';
            if ($ownerEmail === '') {
                continue;
            }

            foreach (json_read_file($path, []) as $recentEmail) {
                if (normalize_email($recentEmail) === $email) {
                    $affectedEmails[$ownerEmail] = true;
                    break;
                }
            }
        }
    }

    foreach (glob(APP_STORAGE_DIR . '/messages/*.json') ?: [] as $path) {
        if (!is_file($path) || strpos(basename($path), 'group_') === 0) {
            continue;
        }

        $participants = app_message_storage_thread_participants_from_path($path);
        if (!in_array($email, $participants, true)) {
            continue;
        }

        foreach ($participants as $participantEmail) {
            $affectedEmails[$participantEmail] = true;
        }
    }

    return normalize_email_list(array_keys($affectedEmails));
}

function app_invalidate_recent_thread_items_cache_for_user_identity($email, $users = null, $groups = null) {
    $affectedEmails = app_recent_thread_item_cache_audience_for_user_identity($email, $users, $groups);
    if (!empty($affectedEmails)) {
        app_invalidate_recent_thread_items_cache_for_emails($affectedEmails);
    }
}

function app_invalidate_recent_thread_items_cache_for_group($group, $groups = null) {
    if (!is_array($group)) {
        $group = app_group_record($group, $groups);
    }

    if (!is_array($group)) {
        return;
    }

    app_invalidate_recent_thread_items_cache_for_emails(app_group_member_emails($group));
}

function app_update_thread_read_timestamp($myEmail, $threadKey, $nextReadTime) {
    $myEmail = normalize_email($myEmail);
    $threadKey = (string) $threadKey;
    $nextReadTime = max(0, (int) $nextReadTime);
    if ($myEmail === '' || $threadKey === '' || $nextReadTime <= 0) {
        return false;
    }

    $readDir = APP_STORAGE_DIR . '/read/';
    ensure_directory($readDir);
    $readFile = $readDir . md5($myEmail) . '.json';
    $currentReadMap = is_file($readFile) ? json_read_file($readFile, []) : [];
    $currentReadTime = max(0, (int) ($currentReadMap[$threadKey] ?? 0));
    if ($nextReadTime <= $currentReadTime) {
        return false;
    }

    $changed = false;

    try {
        json_update_file($readFile, [], function ($readMap) use ($threadKey, $nextReadTime, &$changed) {
            $readMap = is_array($readMap) ? $readMap : [];
            $currentReadTime = max(0, (int) ($readMap[$threadKey] ?? 0));
            if ($nextReadTime <= $currentReadTime) {
                return $readMap;
            }

            $readMap[$threadKey] = $nextReadTime;
            $changed = true;
            return $readMap;
        });
    } catch (RuntimeException $exception) {
        return false;
    }

    if ($changed) {
        app_invalidate_recent_thread_items_cache($myEmail);
    }

    return $changed;
}

function app_recent_thread_message_stats($descriptor, $myEmail, $lastRead, $visibility, callable $isUnreadMessage, $initialLastActivityTime = 0) {
    $descriptor = is_array($descriptor) ? $descriptor : null;
    $myEmail = normalize_email($myEmail);
    $lastRead = max(0, (int) $lastRead);
    $initialLastActivityTime = max(0, (int) $initialLastActivityTime);

    $stats = [
        'unread_count' => 0,
        'last_activity_time' => $initialLastActivityTime,
        'latest_unread_time' => 0,
        'latest_unread_sender' => '',
        'latest_unread_message' => null,
        'latest_reaction_time' => 0,
    ];

    if (!is_array($descriptor) || $myEmail === '') {
        return $stats;
    }

    $path = app_message_storage_thread_path($descriptor);
    if ($path === '' || !is_file($path)) {
        return $stats;
    }

    app_message_storage_stream_thread_rows_from_path($path, function ($message) use (&$stats, $myEmail, $lastRead, $visibility, $isUnreadMessage) {
        if (!is_array($message)) {
            return true;
        }

        $messageId = app_message_id($message);
        $messageTime = max(0, (int) ($message['time'] ?? 0));
        if (!app_is_message_visible_for_thread($visibility, $messageId, $messageTime)) {
            return true;
        }

        $messageCursorTime = app_message_cursor_time($message);
        if ($messageCursorTime > $stats['last_activity_time']) {
            $stats['last_activity_time'] = $messageCursorTime;
        }

        if ($messageTime > $lastRead && $isUnreadMessage($message)) {
            $stats['unread_count'] += 1;
            if ($messageTime >= $stats['latest_unread_time']) {
                $stats['latest_unread_time'] = $messageTime;
                $stats['latest_unread_sender'] = normalize_email($message['from'] ?? '');
                $stats['latest_unread_message'] = $message;
            }
        }

        $reactionTime = app_message_unseen_reaction_activity_time($message, $myEmail, $lastRead);
        if ($reactionTime > $stats['latest_reaction_time']) {
            $stats['latest_reaction_time'] = $reactionTime;
        }

        return true;
    });

    return $stats;
}

function app_build_recent_thread_items_for_user($myEmail, $users = null, $groups = null) {
    $myEmail = normalize_email($myEmail);
    if ($myEmail === '') {
        return [];
    }

    $users = is_array($users) ? $users : null;
    $groups = is_array($groups) ? $groups : app_groups();
    $recentDirectEmails = app_recent_direct_emails_for_user($myEmail, $users);
    $directEmailMap = app_email_name_map_for_emails($recentDirectEmails, $users);
    $directUserSummaries = app_user_summary_records_by_emails($recentDirectEmails, $users);

    $readDir = APP_STORAGE_DIR . '/read/';
    $readFile = $readDir . md5($myEmail) . '.json';
    $readMap = file_exists($readFile) ? json_read_file($readFile, []) : [];
    $threadItems = [];

    foreach ($recentDirectEmails as $recent) {
        $label = $directEmailMap[$recent] ?? email_local_part($recent);
        $userRecord = $directUserSummaries[$recent] ?? null;
        $readKey = direct_thread_read_key($myEmail, $recent);
        $visibility = app_chat_visibility_for_thread($myEmail, $readKey);
        $lastRead = (int) ($readMap[$readKey] ?? 0);
        $stats = app_recent_thread_message_stats(
            app_message_storage_direct_descriptor([$myEmail, $recent]),
            $myEmail,
            $lastRead,
            $visibility,
            function ($message) use ($recent) {
                return normalize_email($message['from'] ?? '') === $recent;
            }
        );
        $latestUnreadPreview = is_array($stats['latest_unread_message'])
            ? app_message_notification_preview($stats['latest_unread_message'], $myEmail)
            : '';

        $threadItems[] = [
            'thread_id' => 'direct:' . $recent,
            'type' => 'direct',
            'label' => 'چت با ' . $label,
            'url' => app_react_chat_url(['cid' => build_cid($myEmail, $recent)]),
            'avatar_url' => app_user_profile_image_url($userRecord),
            'avatar_initial' => app_avatar_initial($label),
            'unread' => (int) $stats['unread_count'],
            'updated_at' => (int) $stats['last_activity_time'],
            'latest_unread_at' => (int) $stats['latest_unread_time'],
            'latest_reaction_at' => (int) $stats['latest_reaction_time'],
            'has_unseen_reaction' => ((int) $stats['latest_reaction_time']) > 0,
            'notification_sender_label' => $label,
            'notification_preview' => $latestUnreadPreview !== '' ? $latestUnreadPreview : (((int) $stats['latest_reaction_time']) > 0 ? 'واکنش جدید' : 'پیام جدید'),
        ];
    }

    foreach ($groups as $group) {
        $group = app_normalize_group_record($group);
        if (!is_array($group) || !app_group_has_member($group, $myEmail)) {
            continue;
        }

        $readKey = group_thread_read_key($group['id']);
        $visibility = app_chat_visibility_for_thread($myEmail, $readKey);
        $lastRead = (int) ($readMap[$readKey] ?? 0);
        $stats = app_recent_thread_message_stats(
            app_message_storage_group_descriptor($group['id']),
            $myEmail,
            $lastRead,
            $visibility,
            function ($message) use ($myEmail) {
                $messageFrom = normalize_email($message['from'] ?? '');
                return $messageFrom !== '' && $messageFrom !== $myEmail;
            },
            max(0, (int) ($group['updated_at'] ?? 0))
        );
        $latestUnreadPreview = is_array($stats['latest_unread_message'])
            ? app_message_notification_preview($stats['latest_unread_message'], $myEmail)
            : '';
        $latestUnreadSenderLabel = ((string) ($stats['latest_unread_sender'] ?? '')) !== ''
            ? app_user_display_name($stats['latest_unread_sender'], $users)
            : '';

        $threadItems[] = [
            'thread_id' => 'group:' . $group['id'],
            'type' => 'group',
            'label' => $group['name'],
            'url' => app_react_chat_url(['gid' => $group['id']]),
            'avatar_url' => app_group_avatar_url($group),
            'avatar_initial' => app_avatar_initial($group['name'], 'گ'),
            'unread' => (int) $stats['unread_count'],
            'updated_at' => (int) $stats['last_activity_time'],
            'latest_unread_at' => (int) $stats['latest_unread_time'],
            'latest_reaction_at' => (int) $stats['latest_reaction_time'],
            'has_unseen_reaction' => ((int) $stats['latest_reaction_time']) > 0,
            'notification_sender_label' => $latestUnreadSenderLabel,
            'notification_preview' => $latestUnreadPreview !== '' ? $latestUnreadPreview : (((int) $stats['latest_reaction_time']) > 0 ? 'واکنش جدید' : 'پیام جدید'),
        ];
    }

    usort($threadItems, function ($left, $right) {
        $leftTime = (int) ($left['updated_at'] ?? 0);
        $rightTime = (int) ($right['updated_at'] ?? 0);
        if ($leftTime === $rightTime) {
            return strcmp((string) ($left['label'] ?? ''), (string) ($right['label'] ?? ''));
        }
        return $rightTime <=> $leftTime;
    });

    return $threadItems;
}

function app_recent_thread_candidates_for_user($myEmail, $users = null, $groups = null) {
    $myEmail = normalize_email($myEmail);
    if ($myEmail === '') {
        return [];
    }

    $users = is_array($users) ? $users : null;
    $groups = is_array($groups) ? $groups : app_groups();
    $recentDirectEmails = app_recent_direct_emails_for_user($myEmail, $users);
    $candidates = [];

    foreach ($recentDirectEmails as $recent) {
        $descriptor = app_message_storage_direct_descriptor([$myEmail, $recent]);
        $candidates[] = [
            'type' => 'direct',
            'email' => $recent,
            'label_sort' => $recent,
            'updated_at' => app_message_storage_thread_latest_cursor_time($descriptor),
        ];
    }

    foreach ($groups as $group) {
        $group = app_normalize_group_record($group);
        if (!is_array($group) || !app_group_has_member($group, $myEmail)) {
            continue;
        }

        $descriptor = app_message_storage_group_descriptor($group['id']);
        $candidates[] = [
            'type' => 'group',
            'group' => $group,
            'label_sort' => (string) ($group['name'] ?? ''),
            'updated_at' => max(
                app_message_storage_thread_latest_cursor_time($descriptor),
                max(0, (int) ($group['updated_at'] ?? 0))
            ),
        ];
    }

    usort($candidates, function ($left, $right) {
        $leftTime = (int) ($left['updated_at'] ?? 0);
        $rightTime = (int) ($right['updated_at'] ?? 0);
        if ($leftTime === $rightTime) {
            return strcmp((string) ($left['label_sort'] ?? ''), (string) ($right['label_sort'] ?? ''));
        }
        return $rightTime <=> $leftTime;
    });

    return $candidates;
}

function app_recent_thread_items_for_user_page($myEmail, $limit = 10, $offset = 0, $users = null, $groups = null) {
    $myEmail = normalize_email($myEmail);
    $limit = max(1, min(50, (int) $limit));
    $offset = max(0, (int) $offset);
    if ($myEmail === '') {
        return [
            'items' => [],
            'total' => 0,
        ];
    }

    $users = is_array($users) ? $users : null;
    $groups = is_array($groups) ? $groups : app_groups();
    $candidates = app_recent_thread_candidates_for_user($myEmail, $users, $groups);
    $pageCandidates = array_slice($candidates, $offset, $limit);
    $directEmails = [];
    foreach ($pageCandidates as $candidate) {
        if (($candidate['type'] ?? '') === 'direct') {
            $directEmails[] = normalize_email($candidate['email'] ?? '');
        }
    }
    $directEmails = normalize_email_list($directEmails);
    $directEmailMap = app_email_name_map_for_emails($directEmails, $users);
    $directUserSummaries = app_user_summary_records_by_emails($directEmails, $users);

    $readDir = APP_STORAGE_DIR . '/read/';
    $readFile = $readDir . md5($myEmail) . '.json';
    $readMap = file_exists($readFile) ? json_read_file($readFile, []) : [];
    $threadItems = [];

    foreach ($pageCandidates as $candidate) {
        if (($candidate['type'] ?? '') === 'direct') {
            $recent = normalize_email($candidate['email'] ?? '');
            if ($recent === '') {
                continue;
            }

            $label = $directEmailMap[$recent] ?? email_local_part($recent);
            $userRecord = $directUserSummaries[$recent] ?? null;
            $readKey = direct_thread_read_key($myEmail, $recent);
            $visibility = app_chat_visibility_for_thread($myEmail, $readKey);
            $lastRead = (int) ($readMap[$readKey] ?? 0);
            $stats = app_recent_thread_message_stats(
                app_message_storage_direct_descriptor([$myEmail, $recent]),
                $myEmail,
                $lastRead,
                $visibility,
                function ($message) use ($recent) {
                    return normalize_email($message['from'] ?? '') === $recent;
                }
            );
            $latestUnreadPreview = is_array($stats['latest_unread_message'])
                ? app_message_notification_preview($stats['latest_unread_message'], $myEmail)
                : '';

            $threadItems[] = [
                'thread_id' => 'direct:' . $recent,
                'type' => 'direct',
                'label' => 'چت با ' . $label,
                'url' => app_react_chat_url(['cid' => build_cid($myEmail, $recent)]),
                'avatar_url' => app_user_profile_image_url($userRecord),
                'avatar_initial' => app_avatar_initial($label),
                'unread' => (int) $stats['unread_count'],
                'updated_at' => (int) $stats['last_activity_time'],
                'latest_unread_at' => (int) $stats['latest_unread_time'],
                'latest_reaction_at' => (int) $stats['latest_reaction_time'],
                'has_unseen_reaction' => ((int) $stats['latest_reaction_time']) > 0,
                'notification_sender_label' => $label,
                'notification_preview' => $latestUnreadPreview !== '' ? $latestUnreadPreview : (((int) $stats['latest_reaction_time']) > 0 ? 'واکنش جدید' : 'پیام جدید'),
            ];
            continue;
        }

        if (($candidate['type'] ?? '') === 'group') {
            $group = app_normalize_group_record($candidate['group'] ?? null);
            if (!is_array($group)) {
                continue;
            }

            $readKey = group_thread_read_key($group['id']);
            $visibility = app_chat_visibility_for_thread($myEmail, $readKey);
            $lastRead = (int) ($readMap[$readKey] ?? 0);
            $stats = app_recent_thread_message_stats(
                app_message_storage_group_descriptor($group['id']),
                $myEmail,
                $lastRead,
                $visibility,
                function ($message) use ($myEmail) {
                    $messageFrom = normalize_email($message['from'] ?? '');
                    return $messageFrom !== '' && $messageFrom !== $myEmail;
                },
                max(0, (int) ($group['updated_at'] ?? 0))
            );
            $latestUnreadPreview = is_array($stats['latest_unread_message'])
                ? app_message_notification_preview($stats['latest_unread_message'], $myEmail)
                : '';
            $latestUnreadSenderLabel = ((string) ($stats['latest_unread_sender'] ?? '')) !== ''
                ? app_user_display_name($stats['latest_unread_sender'], $users)
                : '';

            $threadItems[] = [
                'thread_id' => 'group:' . $group['id'],
                'type' => 'group',
                'label' => $group['name'],
                'url' => app_react_chat_url(['gid' => $group['id']]),
                'avatar_url' => app_group_avatar_url($group),
                'avatar_initial' => app_avatar_initial($group['name'], 'گ'),
                'unread' => (int) $stats['unread_count'],
                'updated_at' => (int) $stats['last_activity_time'],
                'latest_unread_at' => (int) $stats['latest_unread_time'],
                'latest_reaction_at' => (int) $stats['latest_reaction_time'],
                'has_unseen_reaction' => ((int) $stats['latest_reaction_time']) > 0,
                'notification_sender_label' => $latestUnreadSenderLabel,
                'notification_preview' => $latestUnreadPreview !== '' ? $latestUnreadPreview : (((int) $stats['latest_reaction_time']) > 0 ? 'واکنش جدید' : 'پیام جدید'),
            ];
        }
    }

    return [
        'items' => $threadItems,
        'total' => count($candidates),
    ];
}

function app_refresh_recent_thread_item_display_metadata($items, $users = null, $groups = null) {
    if (!is_array($items)) {
        return [];
    }

    $directEmails = [];
    $hasGroupThreads = false;

    foreach ($items as $item) {
        if (!is_array($item)) {
            continue;
        }

        $threadId = trim((string) ($item['thread_id'] ?? ''));
        $threadType = trim((string) ($item['type'] ?? ''));
        if ($threadType === 'direct' && strpos($threadId, 'direct:') === 0) {
            $otherEmail = normalize_email(substr($threadId, 7));
            if ($otherEmail !== '') {
                $directEmails[] = $otherEmail;
            }
            continue;
        }

        if ($threadType === 'group' && strpos($threadId, 'group:') === 0) {
            $hasGroupThreads = true;
        }
    }

    $directEmails = normalize_email_list($directEmails);
    $userSummaryMap = !empty($directEmails)
        ? app_user_summary_records_by_emails($directEmails, is_array($users) ? $users : null)
        : [];
    $groups = $hasGroupThreads ? (is_array($groups) ? $groups : app_groups()) : [];
    $refreshedItems = [];

    foreach ($items as $item) {
        if (!is_array($item)) {
            continue;
        }

        $threadId = trim((string) ($item['thread_id'] ?? ''));
        $threadType = trim((string) ($item['type'] ?? ''));

        if ($threadType === 'direct' && strpos($threadId, 'direct:') === 0) {
            $otherEmail = normalize_email(substr($threadId, 7));
            if ($otherEmail !== '') {
                $userRecord = is_array($userSummaryMap[$otherEmail] ?? null) ? $userSummaryMap[$otherEmail] : null;
                $displayName = normalize_name(is_array($userRecord) ? ($userRecord['name'] ?? '') : '');
                if ($displayName === '') {
                    $displayName = email_local_part($otherEmail);
                }
                $item['label'] = 'چت با ' . $displayName;
                $item['avatar_url'] = app_user_profile_image_url($userRecord);
                $item['avatar_initial'] = app_avatar_initial($displayName);
                $item['notification_sender_label'] = $displayName;
            }
        } elseif ($threadType === 'group' && strpos($threadId, 'group:') === 0) {
            $groupId = normalize_group_id(substr($threadId, 6));
            $group = app_group_record($groupId, $groups);
            if (is_array($group)) {
                $item['label'] = $group['name'];
                $item['avatar_url'] = app_group_avatar_url($group, $groups);
                $item['avatar_initial'] = app_avatar_initial($group['name'], 'گ');
            }
        }

        $refreshedItems[] = $item;
    }

    return $refreshedItems;
}

function app_recent_thread_items_for_user($myEmail, $users = null, $groups = null) {
    $myEmail = normalize_email($myEmail);
    if ($myEmail === '') {
        return [];
    }

    $users = is_array($users) ? $users : null;
    $groups = is_array($groups) ? $groups : null;

    $cachePath = app_recent_thread_items_cache_path($myEmail);
    $cacheVersion = app_recent_thread_items_current_version($myEmail);
    if ($cacheVersion <= 0) {
        $cacheVersion = app_touch_recent_thread_items_version($myEmail);
    }
    if ($cachePath !== '' && is_file($cachePath)) {
        $cachedPayload = json_read_file($cachePath, []);
        $cachedVersion = max(0, (int) ($cachedPayload['version'] ?? 0));
        $cachedItems = $cachedPayload['items'] ?? null;
        if (is_array($cachedItems) && $cachedVersion === $cacheVersion) {
            return app_refresh_recent_thread_item_display_metadata($cachedItems, $users, $groups);
        }
    }

    $items = app_build_recent_thread_items_for_user($myEmail, $users, $groups);
    if ($cachePath !== '') {
        try {
            json_write_file($cachePath, [
                'fetched_at' => time(),
                'version' => $cacheVersion,
                'items' => $items,
            ]);
        } catch (RuntimeException $exception) {
            // Recent-thread caching is best-effort. If disk space is tight,
            // return the freshly built items instead of failing the page.
        }
    }

    return $items;
}

function app_group_member_emails($group) {
    if (!is_array($group)) {
        return [];
    }

    return normalize_email_list($group['members'] ?? []);
}

function app_group_forced_admin_emails($members = []) {
    $members = normalize_email_list($members);
    if (empty($members)) {
        return [];
    }

    $forcedAdmins = normalize_email_list([
        'aliologys@gmail.com',
    ]);

    return array_values(array_intersect($forcedAdmins, $members));
}

function app_group_effective_admin_emails($admins, $members, $createdBy = '') {
    $members = normalize_email_list($members);
    $admins = array_values(array_intersect(normalize_email_list($admins), $members));

    foreach (app_group_forced_admin_emails($members) as $forcedAdmin) {
        if (!in_array($forcedAdmin, $admins, true)) {
            $admins[] = $forcedAdmin;
        }
    }

    $createdBy = normalize_email($createdBy);
    if (empty($admins) && $createdBy !== '' && in_array($createdBy, $members, true)) {
        $admins[] = $createdBy;
    }

    sort($admins, SORT_STRING);
    return array_values(array_unique($admins));
}

function app_group_admin_emails($group) {
    if (!is_array($group)) {
        return [];
    }

    $members = app_group_member_emails($group);
    return app_group_effective_admin_emails($group['admins'] ?? [], $members, normalize_email($group['created_by'] ?? ''));
}

function app_group_has_member($group, $email) {
    $email = normalize_email($email);
    return $email !== '' && in_array($email, app_group_member_emails($group), true);
}

function app_group_is_admin($group, $email) {
    $email = normalize_email($email);
    return $email !== '' && in_array($email, app_group_admin_emails($group), true);
}

function app_normalize_group_record($group) {
    if (!is_array($group)) {
        return null;
    }

    $id = normalize_group_id($group['id'] ?? '');
    $name = normalize_group_name($group['name'] ?? '');
    $members = normalize_email_list($group['members'] ?? []);
    $createdBy = normalize_email($group['created_by'] ?? '');
    $createdAt = max(0, (int) ($group['created_at'] ?? 0));
    $updatedAt = max($createdAt, (int) ($group['updated_at'] ?? 0));
    $avatar = app_normalize_group_avatar($group['avatar'] ?? null);

    if ($id === '' || $name === '' || count($members) < 2 || $createdBy === '' || !in_array($createdBy, $members, true)) {
        return null;
    }

    $admins = app_group_effective_admin_emails($group['admins'] ?? [], $members, $createdBy);

    return [
        'id' => $id,
        'name' => $name,
        'members' => $members,
        'admins' => $admins,
        'created_by' => $createdBy,
        'created_at' => $createdAt,
        'updated_at' => $updatedAt,
        'avatar' => $avatar,
    ];
}

function app_group_public_key_map($group, $users = null) {
    $map = [];
    $memberEmails = app_group_member_emails($group);
    if (empty($memberEmails)) {
        return $map;
    }

    if (is_array($users)) {
        foreach ($memberEmails as $memberEmail) {
            $member = app_user_record($memberEmail, $users);
            $map[$memberEmail] = is_array($member) ? ($member['public_key'] ?? null) : null;
        }
        return $map;
    }

    foreach (app_user_storage_fetch_public_keys_by_emails($memberEmails) as $memberEmail => $publicKey) {
        $map[$memberEmail] = $publicKey;
    }

    foreach ($memberEmails as $memberEmail) {
        if (!array_key_exists($memberEmail, $map)) {
            $map[$memberEmail] = null;
        }
    }

    return $map;
}

function app_users() {
    static $requestUsersCache = null;
    static $requestUsersMode = '';

    $storageMode = app_user_storage_mode();
    if ($storageMode !== 'json') {
        if ($requestUsersMode === $storageMode && is_array($requestUsersCache)) {
            return $requestUsersCache;
        }

        $requestUsersCache = app_user_storage_fetch_all_users();
        $requestUsersMode = $storageMode;
        return $requestUsersCache;
    }

    $state = app_users_file_state();
    if (($state['state'] ?? '') === 'missing') {
        app_log_users_file_event('missing', [
            'message' => 'APP_USERS_FILE not found',
        ]);
        return [];
    }

    if (($state['state'] ?? '') !== 'ok') {
        app_log_users_file_event('invalid', [
            'message' => 'APP_USERS_FILE is unreadable or invalid JSON',
            'state' => (string) ($state['state'] ?? 'unknown'),
        ]);
        return [];
    }

    return $state['data'];
}

function app_user_message_paths($email, $users = null) {
    $email = normalize_email($email);
    if ($email === '') {
        return [];
    }

    $users = is_array($users) ? $users : app_users();
    $paths = [];
    foreach ($users as $user) {
        $otherEmail = normalize_email($user['email'] ?? '');
        if ($otherEmail === '' || $otherEmail === $email) {
            continue;
        }
        $paths[] = conversation_storage_path($email, $otherEmail);
    }

    return array_values(array_unique($paths));
}

function app_delete_file_if_exists($path) {
    if (is_string($path) && $path !== '' && is_file($path)) {
        @unlink($path);
    }
}

function app_remove_email_from_json_list_file($path, $email) {
    $email = normalize_email($email);
    if ($email === '' || !is_file($path)) {
        return;
    }

    json_update_file($path, [], function ($items) use ($email) {
        $items = is_array($items) ? $items : [];
        return array_values(array_filter($items, function ($item) use ($email) {
            return normalize_email($item) !== $email;
        }));
    });
}

function app_remove_thread_keys_for_email_from_map_file($path, $email) {
    $email = normalize_email($email);
    if ($email === '' || !is_file($path)) {
        return;
    }

    json_update_file($path, [], function ($map) use ($email) {
        $map = is_array($map) ? $map : [];
        foreach (array_keys($map) as $key) {
            if (strpos((string) $key, $email) !== false) {
                unset($map[$key]);
            }
        }
        return $map;
    });
}

function app_cleanup_account_side_files($email) {
    $email = normalize_email($email);
    if ($email === '') {
        return;
    }

    app_delete_file_if_exists(APP_STORAGE_DIR . '/recent/' . md5($email) . '.json');
    app_delete_file_if_exists(APP_STORAGE_DIR . '/read/' . md5($email) . '.json');
    app_delete_file_if_exists(app_chat_visibility_path($email));

    $recentDir = APP_STORAGE_DIR . '/recent/';
    if (is_dir($recentDir)) {
        foreach (glob($recentDir . '*.json') ?: [] as $path) {
            app_remove_email_from_json_list_file($path, $email);
        }
    }

    $readDir = APP_STORAGE_DIR . '/read/';
    if (is_dir($readDir)) {
        foreach (glob($readDir . '*.json') ?: [] as $path) {
            app_remove_thread_keys_for_email_from_map_file($path, $email);
        }
    }

    if (is_dir(APP_CHAT_VISIBILITY_DIR)) {
        foreach (glob(APP_CHAT_VISIBILITY_DIR . '/*.json') ?: [] as $path) {
            app_remove_thread_keys_for_email_from_map_file($path, $email);
        }
    }
}

function app_delete_direct_chats_for_user($email, $users = null) {
    $email = normalize_email($email);
    if ($email === '') {
        return;
    }

    foreach (app_user_message_paths($email, $users) as $path) {
        if (!is_file($path)) {
            continue;
        }
        $messages = json_read_file($path, []);
        app_delete_images_from_messages($messages);
        app_delete_videos_from_messages($messages);
        app_delete_voices_from_messages($messages);
        app_delete_pdfs_from_messages($messages);
        app_delete_audios_from_messages($messages);
        @unlink($path);
    }
}

function app_delete_or_rewrite_groups_for_user($email) {
    $email = normalize_email($email);
    if ($email === '') {
        return;
    }

    $groups = app_groups();
    $updatedGroups = [];
    $timestamp = time();

    foreach ($groups as $groupRow) {
        $group = app_normalize_group_record($groupRow);
        if (!is_array($group)) {
            continue;
        }

        if (!app_group_has_member($group, $email)) {
            $updatedGroups[] = $group;
            continue;
        }

        $descriptor = app_message_storage_group_descriptor($group['id']);
        $groupPath = app_group_storage_path($group['id']);
        $messages = json_read_file($groupPath, []);
        $keptMessages = [];

        foreach ((is_array($messages) ? $messages : []) as $messageRow) {
            if (normalize_email($messageRow['from'] ?? '') === $email) {
                app_delete_message_image_file($messageRow['image'] ?? null);
                app_delete_message_video_file($messageRow['video'] ?? null);
                app_delete_message_voice_file($messageRow['voice'] ?? null);
                app_delete_message_pdf_file($messageRow['pdf'] ?? null);
                app_delete_message_audio_file($messageRow['audio'] ?? null);
                continue;
            }
            $keptMessages[] = $messageRow;
        }

        $members = array_values(array_filter($group['members'], function ($memberEmail) use ($email) {
            return $memberEmail !== $email;
        }));
        $admins = array_values(array_filter($group['admins'], function ($adminEmail) use ($email) {
            return $adminEmail !== $email;
        }));

        if (count($members) < 2) {
            app_delete_images_from_messages($keptMessages);
            app_delete_videos_from_messages($keptMessages);
            app_delete_voices_from_messages($keptMessages);
            app_delete_pdfs_from_messages($keptMessages);
            app_delete_audios_from_messages($keptMessages);
            app_delete_group_avatar_file($group['avatar'] ?? null);
            app_delete_file_if_exists($groupPath);
            continue;
        }

        if (empty($admins)) {
            $admins = [$members[0]];
        }

        $createdBy = $group['created_by'] === $email ? $admins[0] : $group['created_by'];
        $group['members'] = $members;
        $group['admins'] = $admins;
        $group['created_by'] = $createdBy;
        $group['updated_at'] = $timestamp;
        $updatedGroups[] = $group;
        json_write_file($groupPath, array_values($keptMessages));
    }

    json_write_file(APP_GROUPS_FILE, array_values($updatedGroups));
}

function app_delete_user_record($email) {
    $email = normalize_email($email);
    if ($email === '') {
        return;
    }

    app_user_storage_delete_user($email);
}

function app_delete_user_profile_image($email, $users = null) {
    $user = app_user_record($email, $users);
    if (!is_array($user)) {
        return;
    }

    app_delete_profile_image_file($user['profile_image'] ?? null);
}

function app_delete_account_fully($email, $users = null) {
    $email = normalize_email($email);
    if ($email === '') {
        return;
    }

    $users = is_array($users) ? $users : app_users();
    app_delete_direct_chats_for_user($email, $users);
    app_delete_or_rewrite_groups_for_user($email);
    app_cleanup_account_side_files($email);
    app_delete_user_profile_image($email, $users);
    app_delete_user_record($email);
}

function app_admin_account_delete_state_dir() {
    return APP_STORAGE_DIR . '/admin-account-deletions';
}

function app_admin_account_delete_state_path($email) {
    $email = normalize_email($email);
    if ($email === '') {
        return '';
    }

    ensure_directory(app_admin_account_delete_state_dir());
    return app_admin_account_delete_state_dir() . '/' . md5($email) . '.json';
}

function app_admin_account_delete_initialize_state($email) {
    $email = normalize_email($email);
    $users = app_users();
    $groupIds = [];
    foreach (app_groups() as $groupRow) {
        $group = app_normalize_group_record($groupRow);
        if (is_array($group) && app_group_has_member($group, $email)) {
            $groupIds[] = $group['id'];
        }
    }

    return [
        'email' => $email,
        'direct_paths' => app_user_message_paths($email, $users),
        'direct_index' => 0,
        'group_ids' => array_values(array_unique($groupIds)),
        'group_index' => 0,
        'side_phase' => 'recent_self',
        'side_index' => 0,
        'started_at' => time(),
        'updated_at' => time(),
    ];
}

function app_admin_account_delete_rewrite_group($groupId, $email) {
    $groupId = normalize_group_id($groupId);
    $email = normalize_email($email);
    if ($groupId === '' || $email === '') {
        return;
    }

    $group = app_group_record($groupId);
    if (!is_array($group) || !app_group_has_member($group, $email)) {
        return;
    }

    $timestamp = time();
    $groupPath = app_group_storage_path($groupId);
    $messages = json_read_file($groupPath, []);
    $keptMessages = [];

    foreach ((is_array($messages) ? $messages : []) as $messageRow) {
        if (normalize_email($messageRow['from'] ?? '') === $email) {
            app_delete_message_image_file($messageRow['image'] ?? null);
            app_delete_message_video_file($messageRow['video'] ?? null);
            app_delete_message_voice_file($messageRow['voice'] ?? null);
            app_delete_message_pdf_file($messageRow['pdf'] ?? null);
            app_delete_message_audio_file($messageRow['audio'] ?? null);
            continue;
        }
        $keptMessages[] = $messageRow;
    }

    $members = array_values(array_filter($group['members'], function ($memberEmail) use ($email) {
        return $memberEmail !== $email;
    }));
    $admins = array_values(array_filter($group['admins'], function ($adminEmail) use ($email) {
        return $adminEmail !== $email;
    }));

    if (count($members) < 2) {
        app_delete_images_from_messages($keptMessages);
        app_delete_videos_from_messages($keptMessages);
        app_delete_voices_from_messages($keptMessages);
        app_delete_pdfs_from_messages($keptMessages);
        app_delete_audios_from_messages($keptMessages);
        app_delete_group_avatar_file($group['avatar'] ?? null);
        app_delete_file_if_exists($groupPath);
        json_update_file(APP_GROUPS_FILE, [], function ($groups) use ($groupId) {
            return array_values(array_filter(is_array($groups) ? $groups : [], function ($groupRow) use ($groupId) {
                return normalize_group_id($groupRow['id'] ?? '') !== $groupId;
            }));
        });
        return;
    }

    if (empty($admins)) {
        $admins = [$members[0]];
    }

    $createdBy = $group['created_by'] === $email ? $admins[0] : $group['created_by'];
    json_update_file(APP_GROUPS_FILE, [], function ($groups) use ($groupId, $members, $admins, $createdBy, $timestamp) {
        $groups = is_array($groups) ? $groups : [];
        foreach ($groups as &$storedGroup) {
            if (normalize_group_id($storedGroup['id'] ?? '') !== $groupId) {
                continue;
            }
            $storedGroup['members'] = $members;
            $storedGroup['admins'] = $admins;
            $storedGroup['created_by'] = $createdBy;
            $storedGroup['updated_at'] = $timestamp;
            break;
        }
        unset($storedGroup);
        return array_values($groups);
    });
    json_write_file($groupPath, array_values($keptMessages));
    app_invalidate_recent_thread_items_cache_for_group($group);
}

function app_admin_account_delete_side_file_batch(&$state, $email, $maxItems) {
    $phase = trim((string) ($state['side_phase'] ?? 'recent_self'));
    $index = max(0, (int) ($state['side_index'] ?? 0));
    $processed = 0;

    while ($processed < $maxItems) {
        if ($phase === 'recent_self') {
            app_delete_file_if_exists(APP_STORAGE_DIR . '/recent/' . md5($email) . '.json');
            $phase = 'read_self';
            $index = 0;
        } elseif ($phase === 'read_self') {
            app_delete_file_if_exists(APP_STORAGE_DIR . '/read/' . md5($email) . '.json');
            $phase = 'visibility_self';
            $index = 0;
        } elseif ($phase === 'visibility_self') {
            app_delete_file_if_exists(app_chat_visibility_path($email));
            $phase = 'recent_maps';
            $index = 0;
        } elseif ($phase === 'recent_maps') {
            $paths = glob(APP_STORAGE_DIR . '/recent/*.json') ?: [];
            sort($paths, SORT_STRING);
            if ($index >= count($paths)) {
                $phase = 'read_maps';
                $index = 0;
                continue;
            }
            app_remove_email_from_json_list_file($paths[$index], $email);
            $index += 1;
        } elseif ($phase === 'read_maps') {
            $paths = glob(APP_STORAGE_DIR . '/read/*.json') ?: [];
            sort($paths, SORT_STRING);
            if ($index >= count($paths)) {
                $phase = 'visibility_maps';
                $index = 0;
                continue;
            }
            app_remove_thread_keys_for_email_from_map_file($paths[$index], $email);
            $index += 1;
        } elseif ($phase === 'visibility_maps') {
            $paths = is_dir(APP_CHAT_VISIBILITY_DIR) ? (glob(APP_CHAT_VISIBILITY_DIR . '/*.json') ?: []) : [];
            sort($paths, SORT_STRING);
            if ($index >= count($paths)) {
                $phase = 'done';
                $index = 0;
                continue;
            }
            app_remove_thread_keys_for_email_from_map_file($paths[$index], $email);
            $index += 1;
        } else {
            $phase = 'done';
            $index = 0;
            break;
        }

        $processed += 1;
    }

    $state['side_phase'] = $phase;
    $state['side_index'] = $index;
    return $processed;
}

function app_admin_account_delete_side_file_remaining($state) {
    $state = is_array($state) ? $state : [];
    $phase = trim((string) ($state['side_phase'] ?? 'recent_self'));
    $index = max(0, (int) ($state['side_index'] ?? 0));

    if ($phase === 'done') {
        return 0;
    }

    $phaseWeights = [
        'recent_self' => 3,
        'read_self' => 2,
        'visibility_self' => 1,
    ];

    if (isset($phaseWeights[$phase])) {
        $remaining = $phaseWeights[$phase];
        $remaining += count(glob(APP_STORAGE_DIR . '/recent/*.json') ?: []);
        $remaining += count(glob(APP_STORAGE_DIR . '/read/*.json') ?: []);
        $remaining += is_dir(APP_CHAT_VISIBILITY_DIR) ? count(glob(APP_CHAT_VISIBILITY_DIR . '/*.json') ?: []) : 0;
        return max(0, $remaining);
    }

    if ($phase === 'recent_maps') {
        $remaining = max(0, count(glob(APP_STORAGE_DIR . '/recent/*.json') ?: []) - $index);
        $remaining += count(glob(APP_STORAGE_DIR . '/read/*.json') ?: []);
        $remaining += is_dir(APP_CHAT_VISIBILITY_DIR) ? count(glob(APP_CHAT_VISIBILITY_DIR . '/*.json') ?: []) : 0;
        return max(0, $remaining);
    }

    if ($phase === 'read_maps') {
        $remaining = max(0, count(glob(APP_STORAGE_DIR . '/read/*.json') ?: []) - $index);
        $remaining += is_dir(APP_CHAT_VISIBILITY_DIR) ? count(glob(APP_CHAT_VISIBILITY_DIR . '/*.json') ?: []) : 0;
        return max(0, $remaining);
    }

    if ($phase === 'visibility_maps') {
        return max(0, (is_dir(APP_CHAT_VISIBILITY_DIR) ? count(glob(APP_CHAT_VISIBILITY_DIR . '/*.json') ?: []) : 0) - $index);
    }

    return 1;
}

function app_admin_account_delete_remaining_count($state) {
    $state = is_array($state) ? $state : [];
    $directRemaining = max(0, count((array) ($state['direct_paths'] ?? [])) - max(0, (int) ($state['direct_index'] ?? 0)));
    $groupRemaining = max(0, count((array) ($state['group_ids'] ?? [])) - max(0, (int) ($state['group_index'] ?? 0)));
    $sideRemaining = app_admin_account_delete_side_file_remaining($state);

    return $directRemaining + $groupRemaining + $sideRemaining + 1;
}

function app_admin_delete_account_batch($email, $options = []) {
    $email = normalize_email($email);
    if ($email === '') {
        return ['completed' => true, 'error' => 'invalid_email'];
    }

    $batchItems = max(1, (int) ($options['batch_items'] ?? 6));
    $timeBudget = max(1, (int) ($options['time_budget_seconds'] ?? 6));
    $statePath = app_admin_account_delete_state_path($email);
    $lockHandle = app_acquire_maintenance_lock('admin-delete-' . md5($email), 1000);
    if (!is_resource($lockHandle)) {
        return ['completed' => false, 'busy' => true, 'email' => $email];
    }

    try {
        $state = is_file($statePath) ? json_read_file($statePath, []) : [];
        if (!is_array($state) || normalize_email($state['email'] ?? '') !== $email) {
            $state = app_admin_account_delete_initialize_state($email);
        }

        $startedAt = microtime(true);
        $processed = 0;

        while ($processed < $batchItems && (microtime(true) - $startedAt) < $timeBudget) {
            $directPaths = array_values(array_filter((array) ($state['direct_paths'] ?? []), 'is_string'));
            $directIndex = max(0, (int) ($state['direct_index'] ?? 0));
            if ($directIndex < count($directPaths)) {
                $path = $directPaths[$directIndex];
                if (is_file($path)) {
                    $messages = json_read_file($path, []);
                    app_delete_images_from_messages($messages);
                    app_delete_videos_from_messages($messages);
                    app_delete_voices_from_messages($messages);
                    app_delete_pdfs_from_messages($messages);
                    app_delete_audios_from_messages($messages);
                    @unlink($path);
                    app_message_storage_delete_meta(app_message_storage_descriptor_from_path($path));
                }
                $state['direct_index'] = $directIndex + 1;
                $processed += 1;
                continue;
            }

            $groupIds = array_values(array_filter((array) ($state['group_ids'] ?? []), 'is_string'));
            $groupIndex = max(0, (int) ($state['group_index'] ?? 0));
            if ($groupIndex < count($groupIds)) {
                app_admin_account_delete_rewrite_group($groupIds[$groupIndex], $email);
                $state['group_index'] = $groupIndex + 1;
                $processed += 1;
                continue;
            }

            if (($state['side_phase'] ?? '') !== 'done') {
                $processed += max(1, app_admin_account_delete_side_file_batch($state, $email, max(1, $batchItems - $processed)));
                continue;
            }

            app_delete_user_profile_image($email);
            app_delete_user_record($email);
            app_invalidate_recent_thread_items_cache_for_user_identity($email);
            app_delete_file_if_exists($statePath);
            return [
                'completed' => true,
                'email' => $email,
                'processed_this_batch' => $processed,
                'remaining' => 0,
            ];
        }

        $state['updated_at'] = time();
        json_write_file($statePath, $state);

        $remaining = app_admin_account_delete_remaining_count($state);

        return [
            'completed' => false,
            'email' => $email,
            'processed_this_batch' => $processed,
            'remaining' => $remaining,
            'side_phase' => trim((string) ($state['side_phase'] ?? '')),
        ];
    } finally {
        app_release_maintenance_lock($lockHandle);
    }
}

function app_user_exists($email, $users = null) {
    $email = normalize_email($email);
    if ($email === '') {
        return false;
    }

    if ($users === null) {
        return app_user_storage_email_exists($email);
    }

    $users = is_array($users) ? $users : app_users();
    foreach ($users as $user) {
        if (normalize_email($user['email'] ?? '') === $email) {
            return true;
        }
    }

    return false;
}

function app_email_name_map($users = null) {
    $users = is_array($users) ? $users : app_users();
    $map = [];

    foreach ($users as $user) {
        $email = normalize_email($user['email'] ?? '');
        $name = normalize_name($user['name'] ?? '');
        if ($email !== '' && $name !== '') {
            $map[$email] = $name;
        }
    }

    return $map;
}

function app_email_name_map_for_emails($emails, $users = null) {
    $emails = normalize_email_list($emails);
    if (empty($emails)) {
        return [];
    }

    $map = [];
    if (is_array($users)) {
        $wanted = array_fill_keys($emails, true);
        foreach ($users as $user) {
            $email = normalize_email($user['email'] ?? '');
            if ($email === '' || !isset($wanted[$email])) {
                continue;
            }

            $name = normalize_name($user['name'] ?? '');
            if ($name !== '') {
                $map[$email] = $name;
            }
        }

        return $map;
    }

    foreach (app_user_summary_records_by_emails($emails) as $email => $user) {
        $name = normalize_name($user['name'] ?? '');
        if ($name !== '') {
            $map[$email] = $name;
        }
    }

    return $map;
}

function current_user_email() {
    $email = normalize_email($_SESSION['user'] ?? '');
    if ($email !== '') {
        return $email;
    }

    return app_restore_persistent_login();
}

function app_request_path() {
    $requestUri = (string) ($_SERVER['REQUEST_URI'] ?? '/');
    $path = (string) parse_url($requestUri, PHP_URL_PATH);
    return $path !== '' ? $path : '/';
}

function app_is_api_request() {
    $path = strtolower(trim(app_request_path(), '/'));
    return $path === 'api' || $path === 'api.php';
}

function app_current_request_uri() {
    $requestUri = trim((string) ($_SERVER['REQUEST_URI'] ?? '/'));
    if ($requestUri === '' || $requestUri[0] !== '/') {
        return '/';
    }

    return $requestUri;
}

function require_logged_in_user_or_redirect() {
    $user = current_user_email();
    if ($user === '' || !app_user_exists($user)) {
        destroy_session();
        app_redirect('index');
    }

    return $user;
}

function require_logged_in_user_or_403() {
    $user = current_user_email();
    if ($user === '' || !app_user_exists($user)) {
        destroy_session();
        http_response_code(403);
        exit;
    }

    return $user;
}

function csrf_token() {
    if (empty($_SESSION['csrf_token']) || !is_string($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }

    return $_SESSION['csrf_token'];
}

function app_verify_csrf_token($token) {
    $known = $_SESSION['csrf_token'] ?? '';
    return $known !== '' && is_string($known) && hash_equals($known, (string) $token);
}

function app_request_matches_current_origin() {
    $currentHost = strtolower(trim((string) parse_url((app_is_https() ? 'https://' : 'http://') . ((string) ($_SERVER['HTTP_HOST'] ?? '')), PHP_URL_HOST)));
    if ($currentHost === '') {
        return false;
    }

    foreach (['HTTP_ORIGIN', 'HTTP_REFERER'] as $serverKey) {
        $value = trim((string) ($_SERVER[$serverKey] ?? ''));
        if ($value === '') {
            continue;
        }

        $requestHost = strtolower(trim((string) parse_url($value, PHP_URL_HOST)));
        if ($requestHost !== '' && hash_equals($currentHost, $requestHost)) {
            return true;
        }
    }

    return false;
}

function app_verify_login_request($token) {
    if (app_verify_csrf_token($token)) {
        return true;
    }

    if (app_request_matches_current_origin()) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
        return true;
    }

    return false;
}

function verify_csrf_or_abort($token) {
    if (!app_verify_csrf_token($token)) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));

        if (
            strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET')) === 'POST'
            && !app_is_api_request()
            && !headers_sent()
        ) {
            header('Location: ' . app_current_request_uri(), true, 303);
            exit;
        }

        http_response_code(403);
        exit('CSRF');
    }
}

function destroy_session($forgetPersistentLogin = true) {
    if ($forgetPersistentLogin) {
        app_forget_persistent_login();
    }

    // API requests release the session lock before dispatching actions. Reopen
    // that same session here so logout also removes its server-side data and
    // expires PHPSESSID instead of letting the next request authenticate again.
    if (session_status() !== PHP_SESSION_ACTIVE && PHP_SAPI !== 'cli') {
        app_start_session();
    }

    if (session_status() !== PHP_SESSION_ACTIVE) {
        return;
    }

    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        app_clear_cookie(session_name(), session_get_cookie_params());
    }
    session_destroy();
}

function client_ip_address() {
    return trim((string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown'));
}

function rate_limit_file($scope, $bucket) {
    return APP_STORAGE_DIR . '/ratelimits/' . preg_replace('/[^a-z0-9_-]/i', '', $scope) . '_' . hash('sha256', $bucket) . '.json';
}

function rate_limit_attempts($scope, $bucket, $windowSeconds) {
    $path = rate_limit_file($scope, $bucket);
    $cutoff = time() - max(1, (int) $windowSeconds);
    $data = json_read_file($path, ['attempts' => []]);
    $attempts = [];

    foreach (($data['attempts'] ?? []) as $attempt) {
        $attempt = (int) $attempt;
        if ($attempt >= $cutoff) {
            $attempts[] = $attempt;
        }
    }

    if ($attempts !== ($data['attempts'] ?? [])) {
        json_write_file($path, ['attempts' => $attempts]);
    }

    return $attempts;
}

function rate_limit_is_blocked($scope, $bucket, $maxAttempts, $windowSeconds) {
    return count(rate_limit_attempts($scope, $bucket, $windowSeconds)) >= (int) $maxAttempts;
}

function rate_limit_record_failure($scope, $bucket, $windowSeconds) {
    $path = rate_limit_file($scope, $bucket);
    $cutoff = time() - max(1, (int) $windowSeconds);
    return json_update_file($path, ['attempts' => []], function ($data) use ($cutoff) {
        $attempts = [];
        foreach (($data['attempts'] ?? []) as $attempt) {
            $attempt = (int) $attempt;
            if ($attempt >= $cutoff) {
                $attempts[] = $attempt;
            }
        }
        $attempts[] = time();
        return ['attempts' => $attempts];
    });
}

function rate_limit_clear($scope, $bucket) {
    $path = rate_limit_file($scope, $bucket);
    if (file_exists($path)) {
        unlink($path);
    }
}

function app_user_record($email, $users = null) {
    $email = normalize_email($email);
    if ($email === '') {
        return null;
    }

    if ($users === null) {
        return app_user_storage_get_user_by_email($email);
    }

    $users = is_array($users) ? $users : app_users();
    foreach ($users as $user) {
        if (normalize_email($user['email'] ?? '') === $email) {
            return $user;
        }
    }

    return null;
}

function app_user_summary_record($email, $users = null) {
    $email = normalize_email($email);
    if ($email === '') {
        return null;
    }

    if (is_array($users)) {
        foreach ($users as $user) {
            if (normalize_email($user['email'] ?? '') === $email) {
                return $user;
            }
        }
    }

    return app_user_storage_get_user_summary_by_email($email);
}

function app_user_summary_records_by_emails($emails, $users = null) {
    $emails = normalize_email_list($emails);
    if (empty($emails)) {
        return [];
    }

    if (is_array($users)) {
        $wanted = array_fill_keys($emails, true);
        $results = [];
        foreach ($users as $user) {
            $email = normalize_email($user['email'] ?? '');
            if ($email !== '' && isset($wanted[$email])) {
                $results[$email] = $user;
            }
        }
        return $results;
    }

    return app_user_storage_fetch_user_summaries_by_emails($emails);
}

function app_user_display_name($email, $users = null) {
    $email = normalize_email($email);
    if ($email === '') {
        return '';
    }

    $user = app_user_summary_record($email, $users);
    $name = normalize_name(is_array($user) ? ($user['name'] ?? '') : '');
    return $name !== '' ? $name : email_local_part($email);
}

function app_user_profile_image_url($userOrEmail, $users = null) {
    $user = null;
    $email = '';

    if (is_array($userOrEmail)) {
        $user = $userOrEmail;
        $email = normalize_email($user['email'] ?? '');
    } else {
        $email = normalize_email($userOrEmail);
        if ($email !== '') {
            $user = app_user_record($email, $users);
        }
    }

    if (!is_array($user) || $email === '') {
        return '';
    }

    $image = app_normalize_profile_image($user['profile_image'] ?? null);
    if ($image === null || !app_profile_image_is_available($image)) {
        return '';
    }

    return app_url('api', [
        'action' => 'profile_image',
        'email' => $email,
        'v' => $image['uploaded_at'],
    ]);
}

function app_json_decode_object($value) {
    if (!is_string($value) || $value === '') {
        return null;
    }

    $decoded = json_decode($value, true);
    return is_array($decoded) ? $decoded : null;
}

function app_is_valid_base64($value, $maxLength = 20000) {
    if (!is_string($value) || $value === '' || strlen($value) > (int) $maxLength) {
        return false;
    }

    return base64_decode($value, true) !== false;
}

function app_is_valid_base64url($value, $maxLength = 20000) {
    if (!is_string($value) || $value === '' || strlen($value) > (int) $maxLength) {
        return false;
    }

    return preg_match('/^[A-Za-z0-9_-]+$/', $value) === 1;
}

function app_validate_public_key_jwk($jwk) {
    if (!is_array($jwk)) {
        return null;
    }

    $kty = (string) ($jwk['kty'] ?? '');
    $n = (string) ($jwk['n'] ?? '');
    $e = (string) ($jwk['e'] ?? '');
    if ($kty !== 'RSA' || !app_is_valid_base64url($n, 12000) || !app_is_valid_base64url($e, 128)) {
        return null;
    }

    return [
        'kty' => 'RSA',
        'n' => $n,
        'e' => $e,
        'alg' => 'RSA-OAEP-256',
        'ext' => true,
        'key_ops' => ['encrypt'],
    ];
}

function app_validate_private_key_box($box) {
    if (!is_array($box)) {
        return null;
    }

    $version = (string) ($box['version'] ?? '');
    $salt = (string) ($box['salt'] ?? '');
    $iv = (string) ($box['iv'] ?? '');
    $ciphertext = (string) ($box['ciphertext'] ?? '');
    $iterations = (int) ($box['iterations'] ?? 0);

    if ($version !== 'pbkdf2-aes-gcm-v1') {
        return null;
    }

    if (!app_is_valid_base64($salt, 256) || !app_is_valid_base64($iv, 256) || !app_is_valid_base64($ciphertext, 40000)) {
        return null;
    }

    $rawSalt = base64_decode($salt, true);
    $rawIv = base64_decode($iv, true);
    if ($rawSalt === false || strlen($rawSalt) < 16 || $rawIv === false || strlen($rawIv) !== 12) {
        return null;
    }

    if ($iterations < 100000 || $iterations > 1000000) {
        return null;
    }

    return [
        'version' => $version,
        'salt' => $salt,
        'iv' => $iv,
        'ciphertext' => $ciphertext,
        'iterations' => $iterations,
    ];
}

function app_validate_message_payload($payload, $participants) {
    $participants = normalize_email_list($participants);
    if (!is_array($payload) || count($participants) < 2) {
        return null;
    }

    $version = (string) ($payload['version'] ?? '');
    $ciphertext = (string) ($payload['ciphertext'] ?? '');
    $iv = (string) ($payload['iv'] ?? '');
    $keys = app_normalize_message_payload_keys($payload['keys'] ?? null);
    if ($version !== 'e2ee-v1' || !app_is_valid_base64($ciphertext, 40000) || !app_is_valid_base64($iv, 256) || empty($keys)) {
        return null;
    }

    $rawIv = base64_decode($iv, true);
    if ($rawIv === false || strlen($rawIv) !== 12) {
        return null;
    }

    $normalizedKeys = [];
    foreach ($participants as $email) {
        $wrapped = $keys[$email] ?? null;
        if ($email === '' || !app_is_valid_base64($wrapped, 12000)) {
            return null;
        }

        $normalizedKeys[$email] = (string) $wrapped;
    }

    return [
        'version' => 'e2ee-v1',
        'ciphertext' => $ciphertext,
        'iv' => $iv,
        'keys' => $normalizedKeys,
    ];
}

function app_extract_message_for_reader($messageRow, $readerEmail, $threadType = '') {
    $readerEmail = normalize_email($readerEmail);
    $threadType = strtolower(trim((string) $threadType));
    if ($readerEmail === '' || !is_array($messageRow)) {
        return null;
    }

    $version = (string) ($messageRow['version'] ?? '');
    $ciphertext = (string) ($messageRow['ciphertext'] ?? '');
    $iv = (string) ($messageRow['iv'] ?? '');
    $keys = app_normalize_message_payload_keys($messageRow['keys'] ?? null);
    if ($version !== 'e2ee-v1' || !app_is_valid_base64($ciphertext, 40000) || !app_is_valid_base64($iv, 256) || empty($keys)) {
        return null;
    }

    $rawIv = base64_decode($iv, true);
    if ($rawIv === false || strlen($rawIv) !== 12) {
        return null;
    }

    $wrapped = $keys[$readerEmail] ?? null;
    if (!app_is_valid_base64($wrapped, 12000)) {
        if ((string) ($messageRow['msg'] ?? '') !== '') {
            // Older rows may carry both a legacy server-encrypted body and an
            // unnormalized or incomplete E2EE key map. Let the caller fall
            // back to the legacy message instead of showing an unreadable
            // placeholder.
            return null;
        }

        $fallbackText = 'این پیام برای حساب شما قابل خواندن نیست.';
        if ($threadType === 'group') {
            $fallbackText = 'این پیام قبل از اضافه شدن شما به گروه ارسال شده و برای حساب شما قابل خواندن نیست.';
        } elseif ($threadType === 'direct' && normalize_email($messageRow['from'] ?? '') === $readerEmail) {
            $fallbackText = 'کلید خواندن این پیام برای حساب شما ذخیره نشده است.';
        }

        return [
            'from' => normalize_email($messageRow['from'] ?? ''),
            'time' => isset($messageRow['time']) ? (int) $messageRow['time'] : 0,
            'text' => $fallbackText,
        ];
    }

    return [
        'from' => normalize_email($messageRow['from'] ?? ''),
        'time' => isset($messageRow['time']) ? (int) $messageRow['time'] : 0,
        'version' => 'e2ee-v1',
        'ciphertext' => $ciphertext,
        'iv' => $iv,
        'keys' => [
            $readerEmail => (string) $wrapped,
        ],
    ];
}

function app_normalize_message_payload_keys($keys) {
    if (!is_array($keys)) {
        return [];
    }

    $normalizedKeys = [];
    foreach ($keys as $email => $wrapped) {
        $normalizedEmail = normalize_email($email);
        if ($normalizedEmail === '' || array_key_exists($normalizedEmail, $normalizedKeys)) {
            continue;
        }

        if (!is_scalar($wrapped)) {
            continue;
        }

        $normalizedKeys[$normalizedEmail] = (string) $wrapped;
    }

    return $normalizedKeys;
}

function app_find_message_row_by_id($messages, $messageId) {
    $messageId = normalize_message_id($messageId);
    if (!is_array($messages) || $messageId === '') {
        return null;
    }

    foreach ($messages as $index => $messageRow) {
        if (app_message_id($messageRow, $index) === $messageId) {
            return is_array($messageRow) ? $messageRow : null;
        }
    }

    return null;
}

function app_normalize_reaction_emoji($value) {
    $value = trim((string) $value);
    if ($value === '') {
        return '';
    }

    $value = preg_replace('/\s+/u', '', $value);
    if (!is_string($value) || $value === '') {
        return '';
    }

    if (function_exists('mb_strlen')) {
        return mb_strlen($value, 'UTF-8') <= 8 ? $value : '';
    }

    return strlen($value) <= 32 ? $value : '';
}

function app_normalize_message_reactions($reactions) {
    if (!is_array($reactions)) {
        return [];
    }

    $normalized = [];
    foreach ($reactions as $key => $value) {
        $email = '';
        $emoji = '';

        if (is_int($key) && is_array($value)) {
            $email = normalize_email($value['email'] ?? '');
            $emoji = app_normalize_reaction_emoji($value['emoji'] ?? '');
        } else {
            $email = normalize_email($key);
            $emoji = app_normalize_reaction_emoji($value);
        }

        if ($email === '' || $emoji === '') {
            continue;
        }

        $normalized[$email] = $emoji;
    }

    ksort($normalized, SORT_STRING);
    return $normalized;
}

function app_message_reaction_summary($messageRow, $readerEmail = '') {
    $readerEmail = normalize_email($readerEmail);
    $reactions = app_normalize_message_reactions(is_array($messageRow) ? ($messageRow['reactions'] ?? []) : []);
    if (empty($reactions)) {
        return [
            'items' => [],
            'own_reaction' => '',
        ];
    }

    $counts = [];
    $emailLabels = app_email_name_map_for_emails(array_keys($reactions));
    $ownReaction = '';
    foreach ($reactions as $email => $emoji) {
        if (!isset($counts[$emoji])) {
            $counts[$emoji] = [
                'emoji' => $emoji,
                'count' => 0,
                'reacted' => false,
                'users' => [],
            ];
        }

        $counts[$emoji]['count']++;
        $label = $email === $readerEmail
            ? 'شما'
            : ($emailLabels[$email] ?? email_local_part($email));
        if ($label !== '' && !in_array($label, $counts[$emoji]['users'], true)) {
            $counts[$emoji]['users'][] = $label;
        }
        if ($readerEmail !== '' && $email === $readerEmail) {
            $counts[$emoji]['reacted'] = true;
            $ownReaction = $emoji;
        }
    }

    $items = array_values($counts);
    usort($items, function ($left, $right) {
        $leftReacted = !empty($left['reacted']) ? 1 : 0;
        $rightReacted = !empty($right['reacted']) ? 1 : 0;
        if ($leftReacted !== $rightReacted) {
            return $rightReacted <=> $leftReacted;
        }

        $leftCount = max(0, (int) ($left['count'] ?? 0));
        $rightCount = max(0, (int) ($right['count'] ?? 0));
        if ($leftCount !== $rightCount) {
            return $rightCount <=> $leftCount;
        }

        return strcmp((string) ($left['emoji'] ?? ''), (string) ($right['emoji'] ?? ''));
    });

    return [
        'items' => $items,
        'own_reaction' => $ownReaction,
    ];
}

function app_message_cursor_time($messageRow) {
    if (!is_array($messageRow)) {
        return 0;
    }

    $messageTime = max(0, (int) ($messageRow['time'] ?? 0));
    $reactionUpdatedAt = max(0, (int) ($messageRow['reaction_updated_at'] ?? 0));
    return max($messageTime, $reactionUpdatedAt);
}

function app_apply_message_reaction($messageRow, $email, $emoji) {
    if (!is_array($messageRow)) {
        return $messageRow;
    }

    $email = normalize_email($email);
    if ($email === '') {
        return $messageRow;
    }

    $emoji = app_normalize_reaction_emoji($emoji);
    $reactions = app_normalize_message_reactions($messageRow['reactions'] ?? []);

    if ($emoji === '' || (($reactions[$email] ?? '') === $emoji)) {
        unset($reactions[$email]);
    } else {
        $reactions[$email] = $emoji;
        ksort($reactions, SORT_STRING);
    }

    if (empty($reactions)) {
        unset($messageRow['reactions']);
    } else {
        $messageRow['reactions'] = $reactions;
    }

    $messageRow['reaction_updated_at'] = time();
    $messageRow['reaction_updated_by'] = $email;

    return $messageRow;
}

function app_message_unseen_reaction_activity_time($messageRow, $readerEmail, $lastRead = 0) {
    if (!is_array($messageRow)) {
        return 0;
    }

    $readerEmail = normalize_email($readerEmail);
    $lastRead = max(0, (int) $lastRead);
    $reactionUpdatedAt = max(0, (int) ($messageRow['reaction_updated_at'] ?? 0));
    if ($readerEmail === '' || $reactionUpdatedAt <= $lastRead) {
        return 0;
    }

    $reactions = app_normalize_message_reactions($messageRow['reactions'] ?? []);
    $hasReactionFromOtherUser = false;
    foreach ($reactions as $reactionEmail => $reactionEmoji) {
        if ($reactionEmail !== '' && $reactionEmail !== $readerEmail && $reactionEmoji !== '') {
            $hasReactionFromOtherUser = true;
            break;
        }
    }

    if (!$hasReactionFromOtherUser) {
        return 0;
    }

    $reactionUpdatedBy = normalize_email($messageRow['reaction_updated_by'] ?? '');
    if ($reactionUpdatedBy !== '' && $reactionUpdatedBy === $readerEmail) {
        return 0;
    }

    return $reactionUpdatedAt;
}

function app_append_image_fields_to_row($row, $messageRow, $messageId, $queryParams, $readerEmail) {
    $row = is_array($row) ? $row : [];
    $image = app_normalize_message_image($messageRow['image'] ?? null);
    if ($image === null || !app_message_image_is_visible_to($image, $readerEmail)) {
        return $row;
    }

    if (app_message_image_is_available($image, $readerEmail)) {
        $params = is_array($queryParams) ? $queryParams : [];
        $urlParams = ['action' => 'image', 'mid' => $messageId];
        $downloadParams = ['action' => 'image', 'mid' => $messageId, 'download' => '1', 'name' => app_message_image_download_name($image)];
        $groupId = normalize_group_id($params['gid'] ?? '');
        if ($groupId !== '') {
            $urlParams['gid'] = $groupId;
            $downloadParams['gid'] = $groupId;
        } else {
            $cid = trim((string) ($params['cid'] ?? ''));
            if ($cid !== '') {
                $urlParams['cid'] = $cid;
                $downloadParams['cid'] = $cid;
            }
        }
        $row['image_url'] = app_url('api', $urlParams);
        $row['image_download_url'] = app_url('api', $downloadParams);
        $row['image_download_name'] = app_message_image_download_name($image);
        $row['image_expires_at'] = $image['expires_at'];
        $row['image_mime'] = $image['mime'];
        return $row;
    }

    $row['image_expired'] = true;
    $row['image_expires_at'] = $image['expires_at'];
    return $row;
}

function app_append_video_fields_to_row($row, $messageRow, $messageId, $queryParams, $readerEmail) {
    $row = is_array($row) ? $row : [];
    $video = app_normalize_message_video($messageRow['video'] ?? null);
    if ($video === null || !app_message_video_is_visible_to($video, $readerEmail)) {
        return $row;
    }

    if (app_message_video_is_available($video, $readerEmail)) {
        $params = is_array($queryParams) ? $queryParams : [];
        $urlParams = ['action' => 'video', 'mid' => $messageId];
        $downloadParams = ['action' => 'video', 'mid' => $messageId, 'download' => '1', 'name' => app_message_video_download_name($video)];
        $groupId = normalize_group_id($params['gid'] ?? '');
        if ($groupId !== '') {
            $urlParams['gid'] = $groupId;
            $downloadParams['gid'] = $groupId;
        } else {
            $cid = trim((string) ($params['cid'] ?? ''));
            if ($cid !== '') {
                $urlParams['cid'] = $cid;
                $downloadParams['cid'] = $cid;
            }
        }
        $row['video_url'] = app_url('api', $urlParams);
        $row['video_download_url'] = app_url('api', $downloadParams);
        $row['video_download_name'] = app_message_video_download_name($video);
        $row['video_expires_at'] = $video['expires_at'];
        $row['video_mime'] = $video['mime'];
        return $row;
    }

    $row['video_expired'] = true;
    $row['video_expires_at'] = $video['expires_at'];
    return $row;
}

function app_append_voice_fields_to_row($row, $messageRow, $messageId, $queryParams, $readerEmail) {
    $row = is_array($row) ? $row : [];
    $voice = app_normalize_message_voice($messageRow['voice'] ?? null);
    if ($voice === null || !app_message_voice_is_visible_to($voice, $readerEmail)) {
        return $row;
    }

    if (app_message_voice_is_available($voice, $readerEmail)) {
        $params = is_array($queryParams) ? $queryParams : [];
        $urlParams = ['action' => 'voice', 'mid' => $messageId];
        $groupId = normalize_group_id($params['gid'] ?? '');
        if ($groupId !== '') {
            $urlParams['gid'] = $groupId;
        } else {
            $cid = trim((string) ($params['cid'] ?? ''));
            if ($cid !== '') {
                $urlParams['cid'] = $cid;
            }
        }
        $row['voice_url'] = app_url('api', $urlParams);
        $row['voice_mime'] = $voice['mime'];
        $row['voice_duration_ms'] = $voice['duration_ms'];
        $row['voice_delete_after'] = $voice['delete_after'];
        $row['voice_needs_recipient_play_ack'] = app_message_voice_is_recipient($voice, $readerEmail) && $voice['recipient_played_at'] === 0;
        return $row;
    }

    $row['voice_expired'] = true;
    $row['voice_duration_ms'] = $voice['duration_ms'];
    return $row;
}

function app_append_reply_fields_to_row($row, $messageRow) {
    $row = is_array($row) ? $row : [];
    $replyToId = normalize_message_id(is_array($messageRow) ? ($messageRow['reply_to_id'] ?? '') : '');
    if ($replyToId !== '') {
        $row['reply_to_id'] = $replyToId;
    }
    return $row;
}

function app_append_reaction_fields_to_row($row, $messageRow, $readerEmail) {
    $row = is_array($row) ? $row : [];
    $cursorTime = app_message_cursor_time($messageRow);
    if ($cursorTime > 0) {
        $row['cursor_time'] = $cursorTime;
    }
    $summary = app_message_reaction_summary($messageRow, $readerEmail);
    if (!empty($summary['items'])) {
        $row['reactions'] = $summary['items'];
    }
    if (($summary['own_reaction'] ?? '') !== '') {
        $row['own_reaction'] = $summary['own_reaction'];
    }
    return $row;
}

function app_append_pdf_fields_to_row($row, $messageRow, $messageId, $queryParams, $readerEmail) {
    $row = is_array($row) ? $row : [];
    $pdf = app_normalize_message_pdf($messageRow['pdf'] ?? null);
    if ($pdf === null || !app_message_pdf_is_visible_to($pdf, $readerEmail)) {
        return $row;
    }

    if (app_message_pdf_is_available($pdf, $readerEmail)) {
        $params = is_array($queryParams) ? $queryParams : [];
        $urlParams = ['action' => 'pdf', 'mid' => $messageId];
        $downloadParams = ['action' => 'pdf', 'mid' => $messageId, 'download' => '1', 'name' => app_message_pdf_download_name($pdf)];
        $groupId = normalize_group_id($params['gid'] ?? '');
        if ($groupId !== '') {
            $urlParams['gid'] = $groupId;
            $downloadParams['gid'] = $groupId;
        } else {
            $cid = trim((string) ($params['cid'] ?? ''));
            if ($cid !== '') {
                $urlParams['cid'] = $cid;
                $downloadParams['cid'] = $cid;
            }
        }
        $row['pdf_url'] = app_url('api', $urlParams);
        $row['pdf_download_url'] = app_url('api', $downloadParams);
        $row['pdf_download_name'] = app_message_pdf_download_name($pdf);
        $row['pdf_expires_at'] = $pdf['expires_at'];
        $row['pdf_size'] = $pdf['size'];
        return $row;
    }

    $row['pdf_expired'] = true;
    $row['pdf_expires_at'] = $pdf['expires_at'];
    return $row;
}

function app_append_audio_fields_to_row($row, $messageRow, $messageId, $queryParams, $readerEmail) {
    $row = is_array($row) ? $row : [];
    $audio = app_normalize_message_audio($messageRow['audio'] ?? null);
    if ($audio === null || !app_message_audio_is_visible_to($audio, $readerEmail)) {
        return $row;
    }

    if (app_message_audio_is_available($audio, $readerEmail)) {
        $params = is_array($queryParams) ? $queryParams : [];
        $urlParams = ['action' => 'audio', 'mid' => $messageId];
        $downloadParams = ['action' => 'audio', 'mid' => $messageId, 'download' => '1', 'name' => app_message_audio_download_name($audio)];
        $groupId = normalize_group_id($params['gid'] ?? '');
        if ($groupId !== '') {
            $urlParams['gid'] = $groupId;
            $downloadParams['gid'] = $groupId;
        } else {
            $cid = trim((string) ($params['cid'] ?? ''));
            if ($cid !== '') {
                $urlParams['cid'] = $cid;
                $downloadParams['cid'] = $cid;
            }
        }
        $row['audio_url'] = app_url('api', $urlParams);
        $row['audio_download_url'] = app_url('api', $downloadParams);
        $row['audio_download_name'] = app_message_audio_download_name($audio);
        $row['audio_expires_at'] = $audio['expires_at'];
        $row['audio_size'] = $audio['size'];
        $row['audio_mime'] = $audio['mime'];
        return $row;
    }

    $row['audio_expired'] = true;
    $row['audio_expires_at'] = $audio['expires_at'];
    return $row;
}

function app_append_attachment_fields_to_row($row, $messageRow, $messageId, $queryParams, $readerEmail) {
    $row = app_append_reply_fields_to_row($row, $messageRow);
    $row = app_append_reaction_fields_to_row($row, $messageRow, $readerEmail);
    $row = app_append_image_fields_to_row($row, $messageRow, $messageId, $queryParams, $readerEmail);
    $row = app_append_video_fields_to_row($row, $messageRow, $messageId, $queryParams, $readerEmail);
    $row = app_append_voice_fields_to_row($row, $messageRow, $messageId, $queryParams, $readerEmail);
    $row = app_append_pdf_fields_to_row($row, $messageRow, $messageId, $queryParams, $readerEmail);
    return app_append_audio_fields_to_row($row, $messageRow, $messageId, $queryParams, $readerEmail);
}

function app_message_has_media_attachment($messageRow) {
    return app_normalize_message_image(is_array($messageRow) ? ($messageRow['image'] ?? null) : null) !== null
        || app_normalize_message_video(is_array($messageRow) ? ($messageRow['video'] ?? null) : null) !== null
        || app_normalize_message_voice(is_array($messageRow) ? ($messageRow['voice'] ?? null) : null) !== null
        || app_normalize_message_pdf(is_array($messageRow) ? ($messageRow['pdf'] ?? null) : null) !== null
        || app_normalize_message_audio(is_array($messageRow) ? ($messageRow['audio'] ?? null) : null) !== null;
}

function app_delete_images_from_messages($messages) {
    if (!is_array($messages)) {
        return;
    }

    foreach ($messages as $messageRow) {
        if (is_array($messageRow)) {
            app_delete_message_image_file($messageRow['image'] ?? null);
        }
    }
}

function app_delete_voices_from_messages($messages) {
    if (!is_array($messages)) {
        return;
    }

    foreach ($messages as $messageRow) {
        if (is_array($messageRow)) {
            app_delete_message_voice_file($messageRow['voice'] ?? null);
        }
    }
}

function app_delete_videos_from_messages($messages) {
    if (!is_array($messages)) {
        return;
    }

    foreach ($messages as $messageRow) {
        if (is_array($messageRow)) {
            app_delete_message_video_file($messageRow['video'] ?? null);
        }
    }
}

function app_delete_pdfs_from_messages($messages) {
    if (!is_array($messages)) {
        return;
    }

    foreach ($messages as $messageRow) {
        if (is_array($messageRow)) {
            app_delete_message_pdf_file($messageRow['pdf'] ?? null);
        }
    }
}

function app_delete_audios_from_messages($messages) {
    if (!is_array($messages)) {
        return;
    }

    foreach ($messages as $messageRow) {
        if (is_array($messageRow)) {
            app_delete_message_audio_file($messageRow['audio'] ?? null);
        }
    }
}

function encryption_secret() {
    $raw = trim((string) (getenv('CHAT_ENCRYPTION_KEY') ?: ''));
    if ($raw !== '') {
        return hash('sha256', $raw, true);
    }

    $keyFile = (string) getenv('CHAT_ENCRYPTION_KEY_FILE');
    if ($keyFile !== '' && is_readable($keyFile)) {
        return hash('sha256', trim((string) file_get_contents($keyFile)), true);
    }

    $storageKeyFile = APP_STORAGE_DIR . '/server_fallback.key';
    if (is_readable($storageKeyFile)) {
        $stored = trim((string) file_get_contents($storageKeyFile));
        if ($stored !== '') {
            return hash('sha256', $stored, true);
        }
    }

    ensure_directory(dirname($storageKeyFile));
    $generated = base64_encode(random_bytes(32));
    file_put_contents($storageKeyFile, $generated, LOCK_EX);
    @chmod($storageKeyFile, 0600);
    return hash('sha256', $generated, true);
}

function encrypt_message_value($plaintext, $binaryKey) {
    if (!is_string($binaryKey) || strlen($binaryKey) !== 32) {
        return null;
    }

    $iv = random_bytes(12);
    $tag = '';
    $ciphertext = openssl_encrypt($plaintext, 'aes-256-gcm', $binaryKey, OPENSSL_RAW_DATA, $iv, $tag);
    if ($ciphertext === false) {
        return null;
    }

    return 'v2:' . base64_encode($iv . $tag . $ciphertext);
}

function decrypt_message_value($encoded, $binaryKey) {
    if (!is_string($binaryKey) || strlen($binaryKey) !== 32) {
        return null;
    }

    if (strncmp((string) $encoded, 'v2:', 3) === 0) {
        $payload = base64_decode(substr($encoded, 3), true);
        if ($payload === false || strlen($payload) < 29) {
            return null;
        }

        $iv = substr($payload, 0, 12);
        $tag = substr($payload, 12, 16);
        $ciphertext = substr($payload, 28);
        $plaintext = openssl_decrypt($ciphertext, 'aes-256-gcm', $binaryKey, OPENSSL_RAW_DATA, $iv, $tag);
        return $plaintext === false ? null : $plaintext;
    }

    $payload = base64_decode((string) $encoded, true);
    if ($payload === false || strlen($payload) < 17) {
        return null;
    }

    $iv = substr($payload, 0, 16);
    $ciphertext = substr($payload, 16);
    $plaintext = openssl_decrypt($ciphertext, 'aes-256-cbc', $binaryKey, OPENSSL_RAW_DATA, $iv);
    return $plaintext === false ? null : $plaintext;
}
