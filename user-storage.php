<?php

if (!defined('APP_USER_STORAGE_CONFIG_FILE')) {
    define('APP_USER_STORAGE_CONFIG_FILE', __DIR__ . '/config.user-storage.php');
}

function app_user_storage_default_config() {
    return [
        'mode' => 'json',
        'mode_override_enabled' => true,
        'migration_secret' => '',
        'db' => [
            'host' => 'localhost',
            'port' => 3306,
            'name' => '',
            'user' => '',
            'pass' => '',
            'charset' => 'utf8mb4',
            'table' => 'afteru_users',
        ],
    ];
}

function app_user_storage_merge_config($base, $override) {
    if (!is_array($base)) {
        $base = [];
    }
    if (!is_array($override)) {
        return $base;
    }

    foreach ($override as $key => $value) {
        if (is_array($value) && is_array($base[$key] ?? null)) {
            $base[$key] = app_user_storage_merge_config($base[$key], $value);
            continue;
        }

        $base[$key] = $value;
    }

    return $base;
}

function app_user_storage_valid_modes() {
    return ['json', 'db', 'hybrid'];
}

function app_user_storage_normalize_mode($mode) {
    $mode = strtolower(trim((string) $mode));
    return in_array($mode, app_user_storage_valid_modes(), true) ? $mode : 'json';
}

function app_user_storage_config() {
    static $config = null;
    if ($config !== null) {
        return $config;
    }

    $config = app_user_storage_default_config();
    if (is_file(APP_USER_STORAGE_CONFIG_FILE)) {
        $loaded = require APP_USER_STORAGE_CONFIG_FILE;
        if (is_array($loaded)) {
            $config = app_user_storage_merge_config($config, $loaded);
        }
    }

    $config['mode'] = app_user_storage_normalize_mode($config['mode'] ?? 'json');
    $config['mode_override_enabled'] = !empty($config['mode_override_enabled']);
    $config['migration_secret'] = trim((string) ($config['migration_secret'] ?? ''));
    $config['db'] = is_array($config['db'] ?? null) ? $config['db'] : [];
    $config['db']['host'] = trim((string) ($config['db']['host'] ?? 'localhost'));
    $config['db']['port'] = max(0, (int) ($config['db']['port'] ?? 3306));
    $config['db']['name'] = trim((string) ($config['db']['name'] ?? ''));
    $config['db']['user'] = trim((string) ($config['db']['user'] ?? ''));
    $config['db']['pass'] = (string) ($config['db']['pass'] ?? '');
    $config['db']['charset'] = trim((string) ($config['db']['charset'] ?? 'utf8mb4'));

    $table = preg_replace('/[^a-z0-9_]/i', '', (string) ($config['db']['table'] ?? 'afteru_users'));
    $config['db']['table'] = $table !== '' ? $table : 'afteru_users';

    return $config;
}

function app_user_storage_mode_state_path() {
    return APP_STORAGE_DIR . '/user-storage-mode.json';
}

function app_user_storage_mode_override() {
    $config = app_user_storage_config();
    if (empty($config['mode_override_enabled'])) {
        return '';
    }

    $state = json_read_file(app_user_storage_mode_state_path(), []);
    $mode = app_user_storage_normalize_mode($state['mode'] ?? '');
    return $mode !== 'json' || (($state['mode'] ?? '') === 'json') ? $mode : '';
}

function app_user_storage_mode() {
    $config = app_user_storage_config();
    if (!empty($config['mode_override_enabled'])) {
        $state = json_read_file(app_user_storage_mode_state_path(), []);
        if (isset($state['mode'])) {
            return app_user_storage_normalize_mode($state['mode']);
        }
    }

    return app_user_storage_normalize_mode($config['mode'] ?? 'json');
}

function app_user_storage_mode_label($mode = '') {
    $mode = $mode === '' ? app_user_storage_mode() : app_user_storage_normalize_mode($mode);
    $labels = [
        'json' => 'JSON',
        'db' => 'MariaDB',
        'hybrid' => 'Hybrid',
    ];

    return $labels[$mode] ?? strtoupper($mode);
}

function app_user_storage_set_mode_override($mode) {
    $config = app_user_storage_config();
    if (empty($config['mode_override_enabled'])) {
        return false;
    }

    $mode = app_user_storage_normalize_mode($mode);
    json_write_file(app_user_storage_mode_state_path(), [
        'mode' => $mode,
        'updated_at' => time(),
    ]);
    return true;
}

function app_user_storage_clear_mode_override() {
    $path = app_user_storage_mode_state_path();
    if (is_file($path)) {
        @unlink($path);
    }
}

function app_user_storage_db_config() {
    return app_user_storage_config()['db'] ?? [];
}

function app_user_storage_db_table() {
    return (string) (app_user_storage_db_config()['table'] ?? 'afteru_users');
}

function app_user_storage_db_is_configured() {
    $db = app_user_storage_db_config();
    return trim((string) ($db['host'] ?? '')) !== ''
        && trim((string) ($db['name'] ?? '')) !== ''
        && trim((string) ($db['user'] ?? '')) !== '';
}

function app_user_storage_db_pdo() {
    static $pdo = null;
    static $signature = '';

    if (!app_user_storage_db_is_configured()) {
        throw new RuntimeException('تنظیمات پایگاه داده کاربران کامل نیست.');
    }

    if (!class_exists('PDO')) {
        throw new RuntimeException('PDO روی این سرور فعال نیست.');
    }

    $db = app_user_storage_db_config();
    $nextSignature = json_encode([
        'host' => (string) ($db['host'] ?? ''),
        'port' => (int) ($db['port'] ?? 0),
        'name' => (string) ($db['name'] ?? ''),
        'user' => (string) ($db['user'] ?? ''),
        'charset' => (string) ($db['charset'] ?? 'utf8mb4'),
    ], JSON_UNESCAPED_SLASHES);

    if ($pdo instanceof PDO && $signature === $nextSignature) {
        return $pdo;
    }

    $charset = trim((string) ($db['charset'] ?? 'utf8mb4'));
    if ($charset === '') {
        $charset = 'utf8mb4';
    }

    $dsn = 'mysql:host=' . $db['host'] . ';dbname=' . $db['name'] . ';charset=' . $charset;
    if ((int) ($db['port'] ?? 0) > 0) {
        $dsn .= ';port=' . (int) $db['port'];
    }

    $pdo = new PDO($dsn, (string) ($db['user'] ?? ''), (string) ($db['pass'] ?? ''), [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    $pdo->exec("SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci");
    $signature = $nextSignature;

    return $pdo;
}

function app_user_storage_known_fields() {
    return [
        'email',
        'password',
        'name',
        'crypto_version',
        'public_key',
        'private_key_box',
        'profile_image',
    ];
}

function app_user_storage_json_users() {
    $users = json_read_file(APP_USERS_FILE, []);
    return is_array($users) ? $users : [];
}

function app_user_storage_json_user_by_email($email) {
    $email = normalize_email($email);
    if ($email === '') {
        return null;
    }

    foreach (app_user_storage_json_users() as $user) {
        if (normalize_email($user['email'] ?? '') === $email) {
            return is_array($user) ? $user : null;
        }
    }

    return null;
}

function app_user_storage_json_insert_user($user) {
    $user = is_array($user) ? $user : [];
    $email = normalize_email($user['email'] ?? '');
    if ($email === '') {
        throw new RuntimeException('ایمیل کاربر معتبر نیست.');
    }

    $created = false;
    json_update_file(APP_USERS_FILE, [], function ($users) use ($user, $email, &$created) {
        $users = is_array($users) ? $users : [];
        foreach ($users as $storedUser) {
            if (normalize_email($storedUser['email'] ?? '') === $email) {
                return $users;
            }
        }

        $users[] = $user;
        $created = true;
        return $users;
    });

    return $created ? app_user_storage_json_user_by_email($email) : null;
}

function app_user_storage_json_upsert_user($user) {
    $user = is_array($user) ? $user : [];
    $email = normalize_email($user['email'] ?? '');
    if ($email === '') {
        throw new RuntimeException('ایمیل کاربر معتبر نیست.');
    }

    $stored = false;
    json_update_file(APP_USERS_FILE, [], function ($users) use ($user, $email, &$stored) {
        $users = is_array($users) ? $users : [];
        foreach ($users as $index => $storedUser) {
            if (normalize_email($storedUser['email'] ?? '') !== $email) {
                continue;
            }

            $users[$index] = $user;
            $stored = true;
            return $users;
        }

        $users[] = $user;
        $stored = true;
        return $users;
    });

    return $stored ? app_user_storage_json_user_by_email($email) : null;
}

function app_user_storage_json_update_user($email, callable $mutator) {
    $email = normalize_email($email);
    if ($email === '') {
        return null;
    }

    $updatedUser = null;
    json_update_file(APP_USERS_FILE, [], function ($users) use ($email, $mutator, &$updatedUser) {
        $users = is_array($users) ? $users : [];
        foreach ($users as $index => $user) {
            if (normalize_email($user['email'] ?? '') !== $email) {
                continue;
            }

            $nextUser = $mutator($user);
            if (is_array($nextUser)) {
                $user = $nextUser;
            }

            $users[$index] = $user;
            $updatedUser = $user;
            return $users;
        }

        return $users;
    });

    return $updatedUser;
}

function app_user_storage_json_delete_user($email) {
    $email = normalize_email($email);
    if ($email === '') {
        return false;
    }

    $deleted = false;
    json_update_file(APP_USERS_FILE, [], function ($users) use ($email, &$deleted) {
        $users = is_array($users) ? $users : [];
        $filtered = array_values(array_filter($users, function ($user) use ($email, &$deleted) {
            $match = normalize_email($user['email'] ?? '') === $email;
            if ($match) {
                $deleted = true;
                return false;
            }

            return true;
        }));

        return $filtered;
    });

    return $deleted;
}

function app_user_storage_encode_json_field($value) {
    if ($value === null) {
        return null;
    }

    $encoded = json_encode($value, APP_JSON_STORAGE_FLAGS);
    if (!is_string($encoded)) {
        throw new RuntimeException('ذخیره‌سازی JSON کاربر انجام نشد.');
    }

    return $encoded;
}

function app_user_storage_decode_json_field($value) {
    if (!is_string($value) || trim($value) === '') {
        return null;
    }

    $decoded = json_decode($value, true);
    return is_array($decoded) ? $decoded : null;
}

function app_user_storage_row_to_user($row) {
    if (!is_array($row)) {
        return null;
    }

    $email = normalize_email($row['email'] ?? '');
    $password = (string) ($row['password_hash'] ?? '');
    if ($email === '' || $password === '') {
        return null;
    }

    $user = [
        'email' => $email,
        'password' => $password,
    ];

    $name = normalize_name($row['name'] ?? '');
    if ($name !== '') {
        $user['name'] = $name;
    }

    $cryptoVersion = trim((string) ($row['crypto_version'] ?? ''));
    if ($cryptoVersion !== '') {
        $user['crypto_version'] = $cryptoVersion;
    }

    $publicKey = app_validate_public_key_jwk(app_user_storage_decode_json_field($row['public_key_json'] ?? ''));
    if ($publicKey !== null) {
        $user['public_key'] = $publicKey;
    }

    $privateKeyBox = app_validate_private_key_box(app_user_storage_decode_json_field($row['private_key_box_json'] ?? ''));
    if ($privateKeyBox !== null) {
        $user['private_key_box'] = $privateKeyBox;
    }

    $profileImage = app_normalize_profile_image(app_user_storage_decode_json_field($row['profile_image_json'] ?? ''));
    if ($profileImage !== null) {
        $user['profile_image'] = $profileImage;
    }

    $extra = app_user_storage_decode_json_field($row['extra_json'] ?? '');
    if (is_array($extra)) {
        foreach ($extra as $key => $value) {
            if (!in_array((string) $key, app_user_storage_known_fields(), true) && !array_key_exists($key, $user)) {
                $user[$key] = $value;
            }
        }
    }

    return $user;
}

function app_user_storage_auth_row_to_user($row) {
    if (!is_array($row)) {
        return null;
    }

    $email = normalize_email($row['email'] ?? '');
    $password = (string) ($row['password_hash'] ?? '');
    if ($email === '' || $password === '') {
        return null;
    }

    $user = [
        'email' => $email,
        'password' => $password,
    ];

    $name = normalize_name($row['name'] ?? '');
    if ($name !== '') {
        $user['name'] = $name;
    }

    $extra = app_user_storage_decode_json_field($row['extra_json'] ?? '');
    $authHash = trim((string) (is_array($extra) ? ($extra['auth_hash'] ?? '') : ''));
    if ($authHash !== '') {
        $user['auth_hash'] = $authHash;
    }

    return $user;
}

function app_user_storage_summary_row_to_user($row) {
    if (!is_array($row)) {
        return null;
    }

    $email = normalize_email($row['email'] ?? '');
    if ($email === '') {
        return null;
    }

    $user = [
        'email' => $email,
    ];

    $name = normalize_name($row['name'] ?? '');
    if ($name !== '') {
        $user['name'] = $name;
    }

    $profileImage = app_normalize_profile_image(app_user_storage_decode_json_field($row['profile_image_json'] ?? ''));
    if ($profileImage !== null) {
        $user['profile_image'] = $profileImage;
    }

    return $user;
}

function app_user_storage_public_key_from_row($row) {
    if (!is_array($row)) {
        return null;
    }

    return app_validate_public_key_jwk(app_user_storage_decode_json_field($row['public_key_json'] ?? ''));
}

function app_user_storage_user_to_db_payload($user) {
    if (!is_array($user)) {
        throw new RuntimeException('رکورد کاربر نامعتبر است.');
    }

    $email = normalize_email($user['email'] ?? '');
    $password = (string) ($user['password'] ?? '');
    if ($email === '' || $password === '') {
        throw new RuntimeException('ایمیل یا رمز عبور کاربر معتبر نیست.');
    }

    $name = normalize_name($user['name'] ?? '');
    $cryptoVersion = trim((string) ($user['crypto_version'] ?? ''));
    $publicKey = app_validate_public_key_jwk($user['public_key'] ?? null);
    $privateKeyBox = app_validate_private_key_box($user['private_key_box'] ?? null);
    $profileImage = app_normalize_profile_image($user['profile_image'] ?? null);

    $extra = [];
    foreach ($user as $key => $value) {
        if (!in_array((string) $key, app_user_storage_known_fields(), true)) {
            $extra[$key] = $value;
        }
    }

    return [
        'email' => $email,
        'password_hash' => $password,
        'name' => $name !== '' ? $name : null,
        'crypto_version' => $cryptoVersion !== '' ? $cryptoVersion : null,
        'public_key_json' => $publicKey !== null ? app_user_storage_encode_json_field($publicKey) : null,
        'private_key_box_json' => $privateKeyBox !== null ? app_user_storage_encode_json_field($privateKeyBox) : null,
        'profile_image_json' => $profileImage !== null ? app_user_storage_encode_json_field($profileImage) : null,
        'extra_json' => !empty($extra) ? app_user_storage_encode_json_field($extra) : null,
        'source_json_hash' => hash('sha256', json_encode($user, APP_JSON_STORAGE_FLAGS)),
    ];
}

function app_user_storage_db_get_user_by_email($email) {
    $email = normalize_email($email);
    if ($email === '') {
        return null;
    }

    $table = app_user_storage_db_table();
    $statement = app_user_storage_db_pdo()->prepare(
        "SELECT email, password_hash, name, crypto_version, public_key_json, private_key_box_json, profile_image_json, extra_json
         FROM `{$table}`
         WHERE email = :email
         LIMIT 1"
    );
    $statement->execute(['email' => $email]);
    $row = $statement->fetch();

    return app_user_storage_row_to_user($row ?: null);
}

function app_user_storage_db_get_auth_user_by_email($email) {
    $email = normalize_email($email);
    if ($email === '') {
        return null;
    }

    $table = app_user_storage_db_table();
    $statement = app_user_storage_db_pdo()->prepare(
        "SELECT email, password_hash, name, extra_json
         FROM `{$table}`
         WHERE email = :email
         LIMIT 1"
    );
    $statement->execute(['email' => $email]);
    $row = $statement->fetch();

    return app_user_storage_auth_row_to_user($row ?: null);
}

function app_user_storage_db_fetch_all_users() {
    $table = app_user_storage_db_table();
    $statement = app_user_storage_db_pdo()->query(
        "SELECT email, password_hash, name, crypto_version, public_key_json, private_key_box_json, profile_image_json, extra_json
         FROM `{$table}`
         ORDER BY email ASC"
    );

    $users = [];
    foreach ($statement->fetchAll() as $row) {
        $user = app_user_storage_row_to_user($row);
        if (is_array($user)) {
            $users[] = $user;
        }
    }

    return $users;
}

function app_user_storage_db_fetch_all_user_summaries() {
    $table = app_user_storage_db_table();
    $statement = app_user_storage_db_pdo()->query(
        "SELECT email, name, profile_image_json
         FROM `{$table}`
         ORDER BY email ASC"
    );

    $users = [];
    foreach ($statement->fetchAll() as $row) {
        $user = app_user_storage_summary_row_to_user($row);
        if (is_array($user)) {
            $users[] = $user;
        }
    }

    return $users;
}

function app_user_storage_db_count_users() {
    $table = app_user_storage_db_table();
    $statement = app_user_storage_db_pdo()->query("SELECT COUNT(*) FROM `{$table}`");
    return max(0, (int) $statement->fetchColumn());
}

function app_user_storage_db_email_exists($email) {
    $email = normalize_email($email);
    if ($email === '') {
        return false;
    }

    $table = app_user_storage_db_table();
    $statement = app_user_storage_db_pdo()->prepare(
        "SELECT 1 FROM `{$table}` WHERE email = :email LIMIT 1"
    );
    $statement->execute(['email' => $email]);

    return $statement->fetchColumn() !== false;
}

function app_user_storage_db_fetch_user_summaries_by_emails($emails) {
    $emails = normalize_email_list($emails);
    if (empty($emails)) {
        return [];
    }

    $table = app_user_storage_db_table();
    $placeholders = [];
    $params = [];
    foreach ($emails as $index => $email) {
        $placeholder = ':email_' . $index;
        $placeholders[] = $placeholder;
        $params['email_' . $index] = $email;
    }

    $statement = app_user_storage_db_pdo()->prepare(
        "SELECT email, name, profile_image_json
         FROM `{$table}`
         WHERE email IN (" . implode(', ', $placeholders) . ')'
    );
    $statement->execute($params);

    $users = [];
    foreach ($statement->fetchAll() as $row) {
        $user = app_user_storage_summary_row_to_user($row);
        if (!is_array($user)) {
            continue;
        }

        $email = normalize_email($user['email'] ?? '');
        if ($email !== '') {
            $users[$email] = $user;
        }
    }

    return $users;
}

function app_user_storage_db_fetch_public_keys_by_emails($emails) {
    $emails = normalize_email_list($emails);
    if (empty($emails)) {
        return [];
    }

    $table = app_user_storage_db_table();
    $placeholders = [];
    $params = [];
    foreach ($emails as $index => $email) {
        $placeholder = ':email_' . $index;
        $placeholders[] = $placeholder;
        $params['email_' . $index] = $email;
    }

    $statement = app_user_storage_db_pdo()->prepare(
        "SELECT email, public_key_json
         FROM `{$table}`
         WHERE email IN (" . implode(', ', $placeholders) . ')'
    );
    $statement->execute($params);

    $keys = [];
    foreach ($statement->fetchAll() as $row) {
        $email = normalize_email($row['email'] ?? '');
        if ($email === '') {
            continue;
        }

        $keys[$email] = app_user_storage_public_key_from_row($row);
    }

    return $keys;
}

function app_user_storage_json_fetch_user_summaries_by_emails($emails) {
    $emails = normalize_email_list($emails);
    if (empty($emails)) {
        return [];
    }

    $wanted = array_fill_keys($emails, true);
    $users = [];

    foreach (app_user_storage_json_users() as $row) {
        if (!is_array($row)) {
            continue;
        }

        $email = normalize_email($row['email'] ?? '');
        if ($email === '' || !isset($wanted[$email])) {
            continue;
        }

        $summary = [
            'email' => $email,
        ];

        $name = normalize_name($row['name'] ?? '');
        if ($name !== '') {
            $summary['name'] = $name;
        }

        $profileImage = app_normalize_profile_image($row['profile_image'] ?? null);
        if ($profileImage !== null) {
            $summary['profile_image'] = $profileImage;
        }

        $users[$email] = $summary;
    }

    return $users;
}

function app_user_storage_json_fetch_public_keys_by_emails($emails) {
    $emails = normalize_email_list($emails);
    if (empty($emails)) {
        return [];
    }

    $wanted = array_fill_keys($emails, true);
    $keys = [];

    foreach (app_user_storage_json_users() as $row) {
        if (!is_array($row)) {
            continue;
        }

        $email = normalize_email($row['email'] ?? '');
        if ($email === '' || !isset($wanted[$email])) {
            continue;
        }

        $keys[$email] = app_validate_public_key_jwk($row['public_key'] ?? null);
    }

    return $keys;
}

function app_user_storage_fetch_user_summaries_by_emails($emails) {
    static $cache = [];

    $emails = normalize_email_list($emails);
    if (empty($emails)) {
        return [];
    }

    $mode = app_user_storage_mode();
    $results = [];
    $missing = [];

    foreach ($emails as $email) {
        $cacheKey = $mode . ':' . $email;
        if (array_key_exists($cacheKey, $cache)) {
            if (is_array($cache[$cacheKey])) {
                $results[$email] = $cache[$cacheKey];
            }
            continue;
        }

        $missing[] = $email;
    }

    if (!empty($missing)) {
        if ($mode === 'json') {
            $fetched = app_user_storage_json_fetch_user_summaries_by_emails($missing);
        } else {
            try {
                $fetched = app_user_storage_db_fetch_user_summaries_by_emails($missing);
            } catch (Throwable $error) {
                if ($mode !== 'hybrid') {
                    throw $error;
                }

                $fetched = [];
            }

            if ($mode === 'hybrid' && count($fetched) < count($missing)) {
                $missingFromDb = array_values(array_diff($missing, array_keys($fetched)));
                if (!empty($missingFromDb)) {
                    $fetched += app_user_storage_json_fetch_user_summaries_by_emails($missingFromDb);
                }
            }
        }

        foreach ($missing as $email) {
            $cacheKey = $mode . ':' . $email;
            $cache[$cacheKey] = $fetched[$email] ?? null;
            if (is_array($cache[$cacheKey])) {
                $results[$email] = $cache[$cacheKey];
            }
        }
    }

    foreach ($emails as $email) {
        $cacheKey = $mode . ':' . $email;
        if (isset($results[$email]) || !array_key_exists($cacheKey, $cache) || !is_array($cache[$cacheKey])) {
            continue;
        }

        $results[$email] = $cache[$cacheKey];
    }

    return $results;
}

function app_user_storage_fetch_public_keys_by_emails($emails) {
    static $cache = [];

    $emails = normalize_email_list($emails);
    if (empty($emails)) {
        return [];
    }

    $mode = app_user_storage_mode();
    $results = [];
    $missing = [];

    foreach ($emails as $email) {
        $cacheKey = $mode . ':' . $email;
        if (array_key_exists($cacheKey, $cache)) {
            $results[$email] = $cache[$cacheKey];
            continue;
        }

        $missing[] = $email;
    }

    if (!empty($missing)) {
        if ($mode === 'json') {
            $fetched = app_user_storage_json_fetch_public_keys_by_emails($missing);
        } else {
            try {
                $fetched = app_user_storage_db_fetch_public_keys_by_emails($missing);
            } catch (Throwable $error) {
                if ($mode !== 'hybrid') {
                    throw $error;
                }

                $fetched = [];
            }

            if ($mode === 'hybrid' && count($fetched) < count($missing)) {
                $missingFromDb = array_values(array_diff($missing, array_keys($fetched)));
                if (!empty($missingFromDb)) {
                    $fetched += app_user_storage_json_fetch_public_keys_by_emails($missingFromDb);
                }
            }
        }

        foreach ($missing as $email) {
            $cacheKey = $mode . ':' . $email;
            $cache[$cacheKey] = $fetched[$email] ?? null;
            $results[$email] = $cache[$cacheKey];
        }
    }

    return $results;
}

function app_user_storage_get_public_key_by_email($email) {
    $email = normalize_email($email);
    if ($email === '') {
        return null;
    }

    $keys = app_user_storage_fetch_public_keys_by_emails([$email]);
    return $keys[$email] ?? null;
}

function app_user_storage_get_user_summary_by_email($email) {
    $email = normalize_email($email);
    if ($email === '') {
        return null;
    }

    $users = app_user_storage_fetch_user_summaries_by_emails([$email]);
    return is_array($users[$email] ?? null) ? $users[$email] : null;
}

function app_user_storage_get_auth_user_by_email($email) {
    static $cache = [];

    $email = normalize_email($email);
    if ($email === '') {
        return null;
    }

    $mode = app_user_storage_mode();
    $cacheKey = $mode . ':' . $email;
    if (array_key_exists($cacheKey, $cache)) {
        return $cache[$cacheKey];
    }

    if ($mode === 'json') {
        $user = app_user_storage_json_user_by_email($email);
        if (is_array($user)) {
            $user = [
                'email' => $email,
                'password' => (string) ($user['password'] ?? ''),
                'name' => normalize_name($user['name'] ?? ''),
            ];
            $authHash = trim((string) ($user['auth_hash'] ?? ''));
            if ($authHash !== '') {
                $user['auth_hash'] = $authHash;
            }
        }
        $cache[$cacheKey] = is_array($user) && $user['password'] !== '' ? $user : null;
        return $cache[$cacheKey];
    }

    try {
        $user = app_user_storage_db_get_auth_user_by_email($email);
    } catch (Throwable $error) {
        if ($mode === 'hybrid') {
            $fallback = app_user_storage_json_user_by_email($email);
            if (is_array($fallback)) {
                $fallback = [
                    'email' => $email,
                    'password' => (string) ($fallback['password'] ?? ''),
                    'name' => normalize_name($fallback['name'] ?? ''),
                ];
                $authHash = trim((string) ($fallback['auth_hash'] ?? ''));
                if ($authHash !== '') {
                    $fallback['auth_hash'] = $authHash;
                }
            }
            $cache[$cacheKey] = is_array($fallback) && $fallback['password'] !== '' ? $fallback : null;
            return $cache[$cacheKey];
        }

        throw $error;
    }

    if (is_array($user) || $mode !== 'hybrid') {
        $cache[$cacheKey] = $user;
        return $cache[$cacheKey];
    }

    $fallback = app_user_storage_json_user_by_email($email);
    if (is_array($fallback)) {
        $fallback = [
            'email' => $email,
            'password' => (string) ($fallback['password'] ?? ''),
            'name' => normalize_name($fallback['name'] ?? ''),
        ];
        $authHash = trim((string) ($fallback['auth_hash'] ?? ''));
        if ($authHash !== '') {
            $fallback['auth_hash'] = $authHash;
        }
    }
    $cache[$cacheKey] = is_array($fallback) && $fallback['password'] !== '' ? $fallback : null;
    return $cache[$cacheKey];
}

function app_user_storage_db_fetch_user_directory_page($search = '', $page = 1, $perPage = 10) {
    $search = strtolower(trim((string) $search));
    $page = max(1, (int) $page);
    $perPage = max(1, min(100, (int) $perPage));
    $offset = ($page - 1) * $perPage;
    $table = app_user_storage_db_table();
    $whereSql = '';
    $params = [];

    if ($search !== '') {
        $whereSql = ' WHERE email LIKE :search';
        $params['search'] = '%' . $search . '%';
    }

    $countStatement = app_user_storage_db_pdo()->prepare(
        "SELECT COUNT(*) FROM `{$table}`" . $whereSql
    );
    $countStatement->execute($params);
    $total = max(0, (int) $countStatement->fetchColumn());
    $totalPages = max(1, (int) ceil($total / $perPage));
    $page = min($page, $totalPages);
    $offset = ($page - 1) * $perPage;

    $statement = app_user_storage_db_pdo()->prepare(
        "SELECT email, name, profile_image_json
         FROM `{$table}`" . $whereSql . "
         ORDER BY email ASC
         LIMIT :limit OFFSET :offset"
    );

    foreach ($params as $key => $value) {
        $statement->bindValue(':' . $key, $value, PDO::PARAM_STR);
    }
    $statement->bindValue(':limit', $perPage, PDO::PARAM_INT);
    $statement->bindValue(':offset', $offset, PDO::PARAM_INT);
    $statement->execute();

    $rows = [];
    foreach ($statement->fetchAll() as $row) {
        $user = app_user_storage_summary_row_to_user($row);
        if (!is_array($user)) {
            continue;
        }

        $email = normalize_email($user['email'] ?? '');
        if ($email === '') {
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

    return [
        'users' => $rows,
        'pagination' => [
            'page' => $page,
            'per_page' => $perPage,
            'total' => $total,
            'total_pages' => $totalPages,
            'query' => $search,
        ],
    ];
}

function app_user_storage_db_insert_user($user) {
    $payload = app_user_storage_user_to_db_payload($user);
    $table = app_user_storage_db_table();

    $statement = app_user_storage_db_pdo()->prepare(
        "INSERT INTO `{$table}`
        (email, password_hash, name, crypto_version, public_key_json, private_key_box_json, profile_image_json, extra_json, source_json_hash)
        VALUES
        (:email, :password_hash, :name, :crypto_version, :public_key_json, :private_key_box_json, :profile_image_json, :extra_json, :source_json_hash)"
    );
    $statement->execute($payload);

    return app_user_storage_db_get_user_by_email($payload['email']);
}

function app_user_storage_db_update_user($user) {
    $payload = app_user_storage_user_to_db_payload($user);
    $table = app_user_storage_db_table();

    $statement = app_user_storage_db_pdo()->prepare(
        "UPDATE `{$table}`
        SET password_hash = :password_hash,
            name = :name,
            crypto_version = :crypto_version,
            public_key_json = :public_key_json,
            private_key_box_json = :private_key_box_json,
            profile_image_json = :profile_image_json,
            extra_json = :extra_json,
            source_json_hash = :source_json_hash
        WHERE email = :email"
    );
    $statement->execute($payload);

    return app_user_storage_db_get_user_by_email($payload['email']);
}

function app_user_storage_db_delete_user($email) {
    $email = normalize_email($email);
    if ($email === '') {
        return false;
    }

    $table = app_user_storage_db_table();
    $statement = app_user_storage_db_pdo()->prepare("DELETE FROM `{$table}` WHERE email = :email");
    $statement->execute(['email' => $email]);

    return $statement->rowCount() > 0;
}

function app_user_storage_db_table_exists() {
    $table = app_user_storage_db_table();
    $statement = app_user_storage_db_pdo()->prepare(
        'SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = :table_name'
    );
    $statement->execute(['table_name' => $table]);

    return (int) $statement->fetchColumn() > 0;
}

function app_user_storage_db_is_ready() {
    if (!app_user_storage_db_is_configured()) {
        return false;
    }

    try {
        return app_user_storage_db_table_exists();
    } catch (Throwable $error) {
        return false;
    }
}

function app_user_storage_db_create_table_if_needed() {
    $alreadyExists = app_user_storage_db_table_exists();
    if ($alreadyExists) {
        return 'existing';
    }

    $table = app_user_storage_db_table();
    $sql = "CREATE TABLE IF NOT EXISTS `{$table}` (
        `email` VARCHAR(255) NOT NULL,
        `password_hash` VARCHAR(255) NOT NULL,
        `name` VARCHAR(80) DEFAULT NULL,
        `crypto_version` VARCHAR(64) DEFAULT NULL,
        `public_key_json` LONGTEXT DEFAULT NULL,
        `private_key_box_json` LONGTEXT DEFAULT NULL,
        `profile_image_json` LONGTEXT DEFAULT NULL,
        `extra_json` LONGTEXT DEFAULT NULL,
        `source_json_hash` CHAR(64) DEFAULT NULL,
        `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (`email`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci";
    app_user_storage_db_pdo()->exec($sql);

    return 'created';
}

function app_user_storage_fetch_all_users() {
    $mode = app_user_storage_mode();
    if ($mode === 'json') {
        return app_user_storage_json_users();
    }

    try {
        $users = app_user_storage_db_fetch_all_user_summaries();
    } catch (Throwable $error) {
        if ($mode === 'hybrid') {
            return app_user_storage_json_users();
        }

        throw $error;
    }

    if ($mode !== 'hybrid') {
        return $users;
    }

    $knownEmails = [];
    foreach ($users as $user) {
        $email = normalize_email($user['email'] ?? '');
        if ($email !== '') {
            $knownEmails[$email] = true;
        }
    }

    foreach (app_user_storage_json_users() as $jsonUser) {
        $email = normalize_email($jsonUser['email'] ?? '');
        if ($email === '' || isset($knownEmails[$email])) {
            continue;
        }

        $users[] = $jsonUser;
        $knownEmails[$email] = true;
    }

    return $users;
}

function app_user_storage_count_users() {
    $mode = app_user_storage_mode();
    if ($mode === 'json') {
        $count = 0;
        foreach (app_user_storage_json_users() as $user) {
            if (normalize_email($user['email'] ?? '') !== '') {
                $count++;
            }
        }
        return $count;
    }

    try {
        return app_user_storage_db_count_users();
    } catch (Throwable $error) {
        if ($mode !== 'hybrid') {
            throw $error;
        }
    }

    $count = 0;
    foreach (app_user_storage_json_users() as $user) {
        if (normalize_email($user['email'] ?? '') !== '') {
            $count++;
        }
    }
    return $count;
}

function app_user_storage_get_user_by_email($email) {
    static $cache = [];

    $email = normalize_email($email);
    if ($email === '') {
        return null;
    }

    $mode = app_user_storage_mode();
    $cacheKey = $mode . ':' . $email;
    if (array_key_exists($cacheKey, $cache)) {
        return $cache[$cacheKey];
    }

    if ($mode === 'json') {
        $cache[$cacheKey] = app_user_storage_json_user_by_email($email);
        return $cache[$cacheKey];
    }

    try {
        $user = app_user_storage_db_get_user_by_email($email);
    } catch (Throwable $error) {
        if ($mode === 'hybrid') {
            $cache[$cacheKey] = app_user_storage_json_user_by_email($email);
            return $cache[$cacheKey];
        }

        throw $error;
    }

    if (is_array($user) || $mode !== 'hybrid') {
        $cache[$cacheKey] = $user;
        return $cache[$cacheKey];
    }

    $cache[$cacheKey] = app_user_storage_json_user_by_email($email);
    return $cache[$cacheKey];
}

function app_user_storage_email_exists($email) {
    $email = normalize_email($email);
    if ($email === '') {
        return false;
    }

    $mode = app_user_storage_mode();
    if ($mode === 'json') {
        return is_array(app_user_storage_json_user_by_email($email));
    }

    try {
        $exists = app_user_storage_db_email_exists($email);
    } catch (Throwable $error) {
        if ($mode !== 'hybrid') {
            throw $error;
        }

        return is_array(app_user_storage_json_user_by_email($email));
    }

    if ($exists || $mode !== 'hybrid') {
        return $exists;
    }

    return is_array(app_user_storage_json_user_by_email($email));
}

function app_user_storage_create_user($user) {
    $mode = app_user_storage_mode();
    if ($mode === 'json') {
        return app_user_storage_json_insert_user($user);
    }

    if (!app_user_storage_db_table_exists()) {
        throw new RuntimeException('جدول کاربران در پایگاه داده هنوز ساخته نشده است.');
    }

    $email = normalize_email(is_array($user) ? ($user['email'] ?? '') : '');
    if ($email === '') {
        throw new RuntimeException('ایمیل کاربر معتبر نیست.');
    }

    $createdUser = app_user_storage_db_insert_user($user);
    if (!is_array($createdUser)) {
        return null;
    }

    try {
        $mirroredUser = app_user_storage_json_insert_user($createdUser);
        if (!is_array($mirroredUser)) {
            throw new RuntimeException('کاربر برای ذخیره در فایل پشتیبان از قبل وجود دارد.');
        }
    } catch (Throwable $error) {
        app_user_storage_db_delete_user($email);
        throw new RuntimeException('ذخیره نسخه پشتیبان JSON انجام نشد: ' . $error->getMessage());
    }

    return $createdUser;
}

function app_user_storage_update_user($email, callable $mutator) {
    $email = normalize_email($email);
    if ($email === '') {
        return null;
    }

    $mode = app_user_storage_mode();
    if ($mode === 'json') {
        return app_user_storage_json_update_user($email, $mutator);
    }

    if (!app_user_storage_db_table_exists()) {
        throw new RuntimeException('جدول کاربران در پایگاه داده هنوز ساخته نشده است.');
    }

    $currentUser = app_user_storage_db_get_user_by_email($email);
    if (!is_array($currentUser) && $mode === 'hybrid') {
        $jsonUser = app_user_storage_json_user_by_email($email);
        if (is_array($jsonUser)) {
            app_user_storage_db_insert_user($jsonUser);
            $currentUser = app_user_storage_db_get_user_by_email($email);
        }
    }

    if (!is_array($currentUser)) {
        return null;
    }

    $previousUser = $currentUser;
    $nextUser = $mutator($currentUser);
    if (is_array($nextUser)) {
        $currentUser = $nextUser;
    }

    $updatedUser = app_user_storage_db_update_user($currentUser);
    if (!is_array($updatedUser)) {
        return null;
    }

    try {
        $mirroredUser = app_user_storage_json_upsert_user($updatedUser);
        if (!is_array($mirroredUser)) {
            throw new RuntimeException('به‌روزرسانی فایل پشتیبان انجام نشد.');
        }
    } catch (Throwable $error) {
        app_user_storage_db_update_user($previousUser);
        throw new RuntimeException('ذخیره نسخه پشتیبان JSON انجام نشد: ' . $error->getMessage());
    }

    return $updatedUser;
}

function app_user_storage_delete_user($email) {
    $email = normalize_email($email);
    if ($email === '') {
        return false;
    }

    $mode = app_user_storage_mode();
    if ($mode === 'json') {
        return app_user_storage_json_delete_user($email);
    }

    if (!app_user_storage_db_table_exists()) {
        return false;
    }

    $existingUser = app_user_storage_db_get_user_by_email($email);
    if (!is_array($existingUser)) {
        return false;
    }

    $deleted = app_user_storage_db_delete_user($email);
    if (!$deleted) {
        return false;
    }

    try {
        app_user_storage_json_delete_user($email);
    } catch (Throwable $error) {
        app_user_storage_db_insert_user($existingUser);
        throw new RuntimeException('حذف نسخه پشتیبان JSON انجام نشد: ' . $error->getMessage());
    }

    return true;
}

function app_user_storage_migration_secret() {
    return (string) (app_user_storage_config()['migration_secret'] ?? '');
}

function app_user_storage_requires_migration_secret() {
    return app_user_storage_migration_secret() !== '';
}

function app_user_storage_can_run_migration($viewerEmail, $providedSecret = '') {
    if (!app_can_access_settings_admin_panel($viewerEmail)) {
        return false;
    }

    $requiredSecret = app_user_storage_migration_secret();
    if ($requiredSecret === '') {
        return true;
    }

    return hash_equals($requiredSecret, (string) $providedSecret);
}

function app_user_storage_users_match($leftUser, $rightUser) {
    try {
        $left = app_user_storage_user_to_db_payload($leftUser);
        $right = app_user_storage_user_to_db_payload($rightUser);
    } catch (RuntimeException $exception) {
        return false;
    }

    return $left === $right;
}

function app_user_storage_migrate_json_users_to_db() {
    $report = [
        'table_status' => '',
        'json_users_found' => 0,
        'valid_users' => 0,
        'inserted' => 0,
        'skipped_existing' => 0,
        'skipped_invalid' => 0,
        'duplicate_emails' => 0,
        'conflicts' => 0,
        'warnings' => [],
        'errors' => [],
        'notes' => [],
    ];

    $report['table_status'] = app_user_storage_db_create_table_if_needed();

    $jsonUsers = app_user_storage_json_users();
    $report['json_users_found'] = count($jsonUsers);
    $seenEmails = [];

    foreach ($jsonUsers as $index => $jsonUser) {
        if (!is_array($jsonUser)) {
            $report['skipped_invalid'] += 1;
            $report['warnings'][] = 'ردیف ' . ($index + 1) . ': ساختار کاربر آرایه نیست.';
            continue;
        }

        $email = normalize_email($jsonUser['email'] ?? '');
        $password = (string) ($jsonUser['password'] ?? '');
        if ($email === '' || $password === '') {
            $report['skipped_invalid'] += 1;
            $report['warnings'][] = 'ردیف ' . ($index + 1) . ': ایمیل یا رمز عبور معتبر نیست.';
            continue;
        }

        if (isset($seenEmails[$email])) {
            $report['duplicate_emails'] += 1;
            $report['notes'][] = 'ایمیل تکراری در JSON نادیده گرفته شد: ' . $email;
            continue;
        }
        $seenEmails[$email] = true;
        $report['valid_users'] += 1;

        $existingUser = app_user_storage_db_get_user_by_email($email);
        if (is_array($existingUser)) {
            $report['skipped_existing'] += 1;
            if (!app_user_storage_users_match($existingUser, $jsonUser)) {
                $report['conflicts'] += 1;
                $report['notes'][] = 'کاربر موجود در DB با JSON تفاوت دارد و بازنویسی نشد: ' . $email;
            }
            continue;
        }

        try {
            app_user_storage_db_insert_user($jsonUser);
            $report['inserted'] += 1;
        } catch (RuntimeException $exception) {
            $report['errors'][] = $email . ': ' . $exception->getMessage();
        } catch (Throwable $exception) {
            $report['errors'][] = $email . ': ' . $exception->getMessage();
        }
    }

    return $report;
}
