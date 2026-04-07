<?php

if (!defined('APP_MESSAGE_STORAGE_CONFIG_FILE')) {
    define('APP_MESSAGE_STORAGE_CONFIG_FILE', __DIR__ . '/config.message-storage.php');
}

function app_message_storage_default_config() {
    $userDb = function_exists('app_user_storage_db_config') ? app_user_storage_db_config() : [];

    return [
        'mode' => 'json',
        'mode_override_enabled' => true,
        'migration_secret' => '',
        'db' => [
            'host' => trim((string) ($userDb['host'] ?? 'localhost')),
            'port' => max(0, (int) ($userDb['port'] ?? 3306)),
            'name' => trim((string) ($userDb['name'] ?? '')),
            'user' => trim((string) ($userDb['user'] ?? '')),
            'pass' => (string) ($userDb['pass'] ?? ''),
            'charset' => trim((string) ($userDb['charset'] ?? 'utf8mb4')),
            'table' => 'afteru_messages',
        ],
    ];
}

function app_message_storage_merge_config($base, $override) {
    if (!is_array($base)) {
        $base = [];
    }
    if (!is_array($override)) {
        return $base;
    }

    foreach ($override as $key => $value) {
        if (is_array($value) && is_array($base[$key] ?? null)) {
            $base[$key] = app_message_storage_merge_config($base[$key], $value);
            continue;
        }

        $base[$key] = $value;
    }

    return $base;
}

function app_message_storage_valid_modes() {
    return ['json', 'db', 'hybrid'];
}

function app_message_storage_normalize_mode($mode) {
    $mode = strtolower(trim((string) $mode));
    return in_array($mode, app_message_storage_valid_modes(), true) ? $mode : 'json';
}

function app_message_storage_config() {
    static $config = null;
    if ($config !== null) {
        return $config;
    }

    $config = app_message_storage_default_config();
    if (is_file(APP_MESSAGE_STORAGE_CONFIG_FILE)) {
        $loaded = require APP_MESSAGE_STORAGE_CONFIG_FILE;
        if (is_array($loaded)) {
            $config = app_message_storage_merge_config($config, $loaded);
        }
    }

    $config['mode'] = app_message_storage_normalize_mode($config['mode'] ?? 'json');
    $config['mode_override_enabled'] = !empty($config['mode_override_enabled']);
    $config['migration_secret'] = trim((string) ($config['migration_secret'] ?? ''));
    $config['db'] = is_array($config['db'] ?? null) ? $config['db'] : [];
    $config['db']['host'] = trim((string) ($config['db']['host'] ?? 'localhost'));
    $config['db']['port'] = max(0, (int) ($config['db']['port'] ?? 3306));
    $config['db']['name'] = trim((string) ($config['db']['name'] ?? ''));
    $config['db']['user'] = trim((string) ($config['db']['user'] ?? ''));
    $config['db']['pass'] = (string) ($config['db']['pass'] ?? '');
    $config['db']['charset'] = trim((string) ($config['db']['charset'] ?? 'utf8mb4'));

    $table = preg_replace('/[^a-z0-9_]/i', '', (string) ($config['db']['table'] ?? 'afteru_messages'));
    $config['db']['table'] = $table !== '' ? $table : 'afteru_messages';

    return $config;
}

function app_message_storage_mode_state_path() {
    return APP_STORAGE_DIR . '/message-storage-mode.json';
}

function app_message_storage_mode() {
    $config = app_message_storage_config();
    if (!empty($config['mode_override_enabled'])) {
        $state = json_read_file(app_message_storage_mode_state_path(), []);
        if (isset($state['mode'])) {
            return app_message_storage_normalize_mode($state['mode']);
        }
    }

    return app_message_storage_normalize_mode($config['mode'] ?? 'json');
}

function app_message_storage_mode_label($mode = '') {
    $mode = $mode === '' ? app_message_storage_mode() : app_message_storage_normalize_mode($mode);
    $labels = [
        'json' => 'JSON',
        'db' => 'MariaDB',
        'hybrid' => 'Hybrid',
    ];

    return $labels[$mode] ?? strtoupper($mode);
}

function app_message_storage_set_mode_override($mode) {
    $config = app_message_storage_config();
    if (empty($config['mode_override_enabled'])) {
        return false;
    }

    $mode = app_message_storage_normalize_mode($mode);
    json_write_file(app_message_storage_mode_state_path(), [
        'mode' => $mode,
        'updated_at' => time(),
    ]);
    return true;
}

function app_message_storage_db_config() {
    return app_message_storage_config()['db'] ?? [];
}

function app_message_storage_db_table() {
    return (string) (app_message_storage_db_config()['table'] ?? 'afteru_messages');
}

function app_message_storage_db_is_configured() {
    $db = app_message_storage_db_config();
    return trim((string) ($db['host'] ?? '')) !== ''
        && trim((string) ($db['name'] ?? '')) !== ''
        && trim((string) ($db['user'] ?? '')) !== '';
}

function app_message_storage_db_can_reuse_user_pdo() {
    if (!function_exists('app_user_storage_db_config') || !function_exists('app_user_storage_db_pdo')) {
        return false;
    }

    $messageDb = app_message_storage_db_config();
    $userDb = app_user_storage_db_config();
    foreach (['host', 'port', 'name', 'user', 'pass', 'charset'] as $key) {
        if ((string) ($messageDb[$key] ?? '') !== (string) ($userDb[$key] ?? '')) {
            return false;
        }
    }

    return true;
}

function app_message_storage_db_pdo() {
    static $pdo = null;
    static $signature = '';

    if (!app_message_storage_db_is_configured()) {
        throw new RuntimeException('تنظیمات پایگاه داده پیام‌ها کامل نیست.');
    }

    if (app_message_storage_db_can_reuse_user_pdo()) {
        return app_user_storage_db_pdo();
    }

    if (!class_exists('PDO')) {
        throw new RuntimeException('PDO روی این سرور فعال نیست.');
    }

    $db = app_message_storage_db_config();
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

function app_message_storage_db_table_exists() {
    $table = app_message_storage_db_table();
    $statement = app_message_storage_db_pdo()->prepare(
        'SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = :table_name'
    );
    $statement->execute(['table_name' => $table]);

    return (int) $statement->fetchColumn() > 0;
}

function app_message_storage_db_is_ready() {
    if (!app_message_storage_db_is_configured()) {
        return false;
    }

    try {
        return app_message_storage_db_table_exists();
    } catch (Throwable $error) {
        return false;
    }
}

function app_message_storage_db_create_table_if_needed() {
    $alreadyExists = app_message_storage_db_table_exists();
    if ($alreadyExists) {
        return 'existing';
    }

    $table = app_message_storage_db_table();
    $sql = "CREATE TABLE IF NOT EXISTS `{$table}` (
        `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        `thread_key` VARCHAR(255) NOT NULL,
        `thread_type` ENUM('direct','group') NOT NULL,
        `direct_key` VARCHAR(255) DEFAULT NULL,
        `direct_user_one` VARCHAR(255) DEFAULT NULL,
        `direct_user_two` VARCHAR(255) DEFAULT NULL,
        `group_id` CHAR(16) DEFAULT NULL,
        `message_id` VARCHAR(64) NOT NULL,
        `sender_email` VARCHAR(255) NOT NULL,
        `sent_at` INT UNSIGNED NOT NULL,
        `cursor_time` INT UNSIGNED NOT NULL,
        `has_media` TINYINT(1) NOT NULL DEFAULT 0,
        `row_json` LONGTEXT NOT NULL,
        `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (`id`),
        UNIQUE KEY `uniq_thread_message` (`thread_key`, `message_id`),
        KEY `idx_thread_sent` (`thread_key`, `sent_at`, `id`),
        KEY `idx_thread_cursor` (`thread_key`, `cursor_time`, `id`),
        KEY `idx_direct_user_one` (`direct_user_one`, `sent_at`, `id`),
        KEY `idx_direct_user_two` (`direct_user_two`, `sent_at`, `id`),
        KEY `idx_group_id` (`group_id`, `sent_at`, `id`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci";
    app_message_storage_db_pdo()->exec($sql);

    return 'created';
}

function app_message_storage_migration_secret() {
    return (string) (app_message_storage_config()['migration_secret'] ?? '');
}

function app_message_storage_migration_state_path() {
    return APP_STORAGE_DIR . '/message-storage-migration.json';
}

function app_message_storage_cleanup_state_path() {
    return APP_STORAGE_DIR . '/message-storage-cleanup.json';
}

function app_message_storage_migration_paths() {
    $paths = glob(APP_STORAGE_DIR . '/messages/*.json') ?: [];
    sort($paths, SORT_STRING);
    return array_values(array_filter($paths, 'is_string'));
}

function app_message_storage_migration_state() {
    $state = json_read_file(app_message_storage_migration_state_path(), []);
    if (!is_array($state)) {
        $state = [];
    }

    $samples = function ($value) {
        $value = is_array($value) ? array_values(array_filter($value, 'is_string')) : [];
        return array_slice($value, 0, 10);
    };

    return [
        'status' => in_array((string) ($state['status'] ?? ''), ['idle', 'running', 'completed', 'failed'], true)
            ? (string) ($state['status'] ?? 'idle')
            : 'idle',
        'table_status' => (string) ($state['table_status'] ?? ''),
        'files_found' => max(0, (int) ($state['files_found'] ?? 0)),
        'files_processed' => max(0, (int) ($state['files_processed'] ?? 0)),
        'file_index' => max(0, (int) ($state['file_index'] ?? 0)),
        'row_index' => max(0, (int) ($state['row_index'] ?? 0)),
        'current_file' => (string) ($state['current_file'] ?? ''),
        'messages_found' => max(0, (int) ($state['messages_found'] ?? 0)),
        'messages_inserted' => max(0, (int) ($state['messages_inserted'] ?? 0)),
        'messages_skipped_existing' => max(0, (int) ($state['messages_skipped_existing'] ?? 0)),
        'invalid_rows' => max(0, (int) ($state['invalid_rows'] ?? 0)),
        'threads_skipped' => max(0, (int) ($state['threads_skipped'] ?? 0)),
        'errors_count' => max(0, (int) ($state['errors_count'] ?? 0)),
        'warning_samples' => $samples($state['warning_samples'] ?? []),
        'error_samples' => $samples($state['error_samples'] ?? []),
        'started_at' => max(0, (int) ($state['started_at'] ?? 0)),
        'updated_at' => max(0, (int) ($state['updated_at'] ?? 0)),
        'completed_at' => max(0, (int) ($state['completed_at'] ?? 0)),
    ];
}

function app_message_storage_write_migration_state($state) {
    $state = is_array($state) ? $state : [];
    $state['updated_at'] = time();
    json_write_file(app_message_storage_migration_state_path(), $state);
}

function app_message_storage_cleanup_state() {
    $state = json_read_file(app_message_storage_cleanup_state_path(), []);
    if (!is_array($state)) {
        $state = [];
    }

    $samples = function ($value) {
        $value = is_array($value) ? array_values(array_filter($value, 'is_string')) : [];
        return array_slice($value, 0, 10);
    };

    return [
        'status' => in_array((string) ($state['status'] ?? ''), ['idle', 'running', 'completed', 'failed'], true)
            ? (string) ($state['status'] ?? 'idle')
            : 'idle',
        'retention_days' => max(1, (int) ($state['retention_days'] ?? 7)),
        'cutoff_time' => max(0, (int) ($state['cutoff_time'] ?? 0)),
        'messages_deleted' => max(0, (int) ($state['messages_deleted'] ?? 0)),
        'media_files_deleted' => max(0, (int) ($state['media_files_deleted'] ?? 0)),
        'last_batch_deleted' => max(0, (int) ($state['last_batch_deleted'] ?? 0)),
        'batches_completed' => max(0, (int) ($state['batches_completed'] ?? 0)),
        'errors_count' => max(0, (int) ($state['errors_count'] ?? 0)),
        'error_samples' => $samples($state['error_samples'] ?? []),
        'started_at' => max(0, (int) ($state['started_at'] ?? 0)),
        'updated_at' => max(0, (int) ($state['updated_at'] ?? 0)),
        'completed_at' => max(0, (int) ($state['completed_at'] ?? 0)),
    ];
}

function app_message_storage_write_cleanup_state($state) {
    $state = is_array($state) ? $state : [];
    $state['updated_at'] = time();
    json_write_file(app_message_storage_cleanup_state_path(), $state);
}

function app_message_storage_reset_cleanup_state() {
    app_message_storage_write_cleanup_state([
        'status' => 'idle',
        'retention_days' => 7,
        'cutoff_time' => 0,
        'messages_deleted' => 0,
        'media_files_deleted' => 0,
        'last_batch_deleted' => 0,
        'batches_completed' => 0,
        'errors_count' => 0,
        'error_samples' => [],
        'started_at' => 0,
        'updated_at' => 0,
        'completed_at' => 0,
    ]);
}

function app_message_storage_reset_migration_state() {
    app_message_storage_write_migration_state([
        'status' => 'idle',
        'table_status' => '',
        'files_found' => 0,
        'files_processed' => 0,
        'file_index' => 0,
        'row_index' => 0,
        'current_file' => '',
        'messages_found' => 0,
        'messages_inserted' => 0,
        'messages_skipped_existing' => 0,
        'invalid_rows' => 0,
        'threads_skipped' => 0,
        'errors_count' => 0,
        'warning_samples' => [],
        'error_samples' => [],
        'started_at' => 0,
        'updated_at' => 0,
        'completed_at' => 0,
    ]);
}

function app_message_storage_add_migration_sample(&$samples, $message) {
    $samples = is_array($samples) ? array_values(array_filter($samples, 'is_string')) : [];
    $message = trim((string) $message);
    if ($message === '' || in_array($message, $samples, true)) {
        return;
    }

    $samples[] = $message;
    if (count($samples) > 10) {
        $samples = array_slice($samples, -10);
    }
}

function app_message_storage_requires_migration_secret() {
    return app_message_storage_migration_secret() !== '';
}

function app_message_storage_can_run_migration($viewerEmail, $providedSecret = '') {
    if (!app_can_access_settings_admin_panel($viewerEmail)) {
        return false;
    }

    $requiredSecret = app_message_storage_migration_secret();
    if ($requiredSecret === '') {
        return true;
    }

    return hash_equals($requiredSecret, (string) $providedSecret);
}

function app_message_storage_direct_descriptor($chatPair) {
    if (!is_array($chatPair) || count($chatPair) !== 2) {
        return null;
    }

    $pair = [
        normalize_email($chatPair[0]),
        normalize_email($chatPair[1]),
    ];
    sort($pair, SORT_STRING);
    if ($pair[0] === '' || $pair[1] === '' || $pair[0] === $pair[1]) {
        return null;
    }

    $directKey = conversation_storage_key($pair[0], $pair[1]);

    return [
        'thread_type' => 'direct',
        'thread_key' => 'direct:' . $directKey,
        'direct_key' => $directKey,
        'direct_user_one' => $pair[0],
        'direct_user_two' => $pair[1],
        'group_id' => null,
    ];
}

function app_message_storage_group_descriptor($groupId) {
    $groupId = normalize_group_id($groupId);
    if ($groupId === '') {
        return null;
    }

    return [
        'thread_type' => 'group',
        'thread_key' => 'group:' . $groupId,
        'direct_key' => null,
        'direct_user_one' => null,
        'direct_user_two' => null,
        'group_id' => $groupId,
    ];
}

function app_message_storage_descriptor_from_path($path) {
    $path = (string) $path;
    $messagesDir = APP_STORAGE_DIR . '/messages/';
    if (strpos($path, $messagesDir) !== 0 || substr($path, -5) !== '.json') {
        return null;
    }

    $basename = basename($path, '.json');
    if (strpos($basename, 'group_') === 0) {
        return app_message_storage_group_descriptor(substr($basename, 6));
    }

    $directKey = preg_replace('/[^a-z0-9]/i', '', $basename);
    if ($directKey === '') {
        return null;
    }

    return [
        'thread_type' => 'direct',
        'thread_key' => 'direct:' . $directKey,
        'direct_key' => $directKey,
        'direct_user_one' => null,
        'direct_user_two' => null,
        'group_id' => null,
    ];
}

function app_message_storage_is_message_path($path) {
    return is_array(app_message_storage_descriptor_from_path($path));
}

function app_message_storage_mode_uses_db() {
    return app_message_storage_mode() !== 'json';
}

function app_message_storage_normalize_row($messageRow, $fallbackId = '') {
    if (!is_array($messageRow)) {
        return null;
    }

    $messageId = normalize_message_id($messageRow['id'] ?? '');
    if ($messageId === '') {
        $messageId = normalize_message_id($fallbackId);
    }
    if ($messageId === '') {
        return null;
    }

    $messageRow['id'] = $messageId;
    return $messageRow;
}

function app_message_storage_row_to_db_payload($descriptor, $messageRow, $fallbackId = '') {
    $descriptor = is_array($descriptor) ? $descriptor : null;
    $messageRow = app_message_storage_normalize_row($messageRow, $fallbackId);
    if (!is_array($descriptor) || !is_array($messageRow)) {
        throw new RuntimeException('رکورد پیام نامعتبر است.');
    }

    $senderEmail = normalize_email($messageRow['from'] ?? '');
    $sentAt = max(0, (int) ($messageRow['time'] ?? 0));
    if ($senderEmail === '' || $sentAt <= 0) {
        throw new RuntimeException('اطلاعات پایه پیام نامعتبر است.');
    }

    $encoded = json_encode($messageRow, APP_JSON_STORAGE_FLAGS);
    if (!is_string($encoded)) {
        throw new RuntimeException('ذخیره پیام انجام نشد.');
    }

    return [
        'thread_key' => (string) $descriptor['thread_key'],
        'thread_type' => (string) $descriptor['thread_type'],
        'direct_key' => $descriptor['direct_key'] ?? null,
        'direct_user_one' => $descriptor['direct_user_one'] ?? null,
        'direct_user_two' => $descriptor['direct_user_two'] ?? null,
        'group_id' => $descriptor['group_id'] ?? null,
        'message_id' => (string) $messageRow['id'],
        'sender_email' => $senderEmail,
        'sent_at' => $sentAt,
        'cursor_time' => max($sentAt, app_message_cursor_time($messageRow)),
        'has_media' => app_message_has_media_attachment($messageRow) ? 1 : 0,
        'row_json' => $encoded,
    ];
}

function app_message_storage_db_row_to_message($row) {
    if (!is_array($row)) {
        return null;
    }

    $messageId = normalize_message_id($row['message_id'] ?? '');
    $raw = (string) ($row['row_json'] ?? '');
    if ($messageId === '' || $raw === '') {
        return null;
    }

    $decoded = json_decode($raw, true);
    if (!is_array($decoded)) {
        return null;
    }

    $decoded['id'] = $messageId;
    return $decoded;
}

function app_message_storage_db_insert_message($descriptor, $messageRow, $fallbackId = '') {
    $payload = app_message_storage_row_to_db_payload($descriptor, $messageRow, $fallbackId);
    $table = app_message_storage_db_table();

    $statement = app_message_storage_db_pdo()->prepare(
        "INSERT INTO `{$table}`
        (thread_key, thread_type, direct_key, direct_user_one, direct_user_two, group_id, message_id, sender_email, sent_at, cursor_time, has_media, row_json)
        VALUES
        (:thread_key, :thread_type, :direct_key, :direct_user_one, :direct_user_two, :group_id, :message_id, :sender_email, :sent_at, :cursor_time, :has_media, :row_json)"
    );
    $statement->execute($payload);

    return app_message_storage_db_get_message_by_id($descriptor, $payload['message_id']);
}

function app_message_storage_db_insert_message_if_missing($descriptor, $messageRow, $fallbackId = '') {
    $payload = app_message_storage_row_to_db_payload($descriptor, $messageRow, $fallbackId);
    $table = app_message_storage_db_table();
    static $statements = [];

    if (!isset($statements[$table])) {
        $statements[$table] = app_message_storage_db_pdo()->prepare(
            "INSERT IGNORE INTO `{$table}`
            (thread_key, thread_type, direct_key, direct_user_one, direct_user_two, group_id, message_id, sender_email, sent_at, cursor_time, has_media, row_json)
            VALUES
            (:thread_key, :thread_type, :direct_key, :direct_user_one, :direct_user_two, :group_id, :message_id, :sender_email, :sent_at, :cursor_time, :has_media, :row_json)"
        );
    }

    $statements[$table]->execute($payload);
    return $statements[$table]->rowCount() > 0;
}

function app_message_storage_db_get_message_by_id($descriptor, $messageId) {
    $descriptor = is_array($descriptor) ? $descriptor : null;
    $messageId = normalize_message_id($messageId);
    if (!is_array($descriptor) || $messageId === '') {
        return null;
    }

    $table = app_message_storage_db_table();
    $statement = app_message_storage_db_pdo()->prepare(
        "SELECT message_id, row_json
         FROM `{$table}`
         WHERE thread_key = :thread_key AND message_id = :message_id
         LIMIT 1"
    );
    $statement->execute([
        'thread_key' => (string) $descriptor['thread_key'],
        'message_id' => $messageId,
    ]);

    return app_message_storage_db_row_to_message($statement->fetch() ?: null);
}

function app_message_storage_db_message_exists($descriptor, $messageId) {
    $descriptor = is_array($descriptor) ? $descriptor : null;
    $messageId = normalize_message_id($messageId);
    if (!is_array($descriptor) || $messageId === '') {
        return false;
    }

    $table = app_message_storage_db_table();
    $statement = app_message_storage_db_pdo()->prepare(
        "SELECT 1
         FROM `{$table}`
         WHERE thread_key = :thread_key AND message_id = :message_id
         LIMIT 1"
    );
    $statement->execute([
        'thread_key' => (string) $descriptor['thread_key'],
        'message_id' => $messageId,
    ]);

    return $statement->fetchColumn() !== false;
}

function app_message_storage_db_fetch_cleanup_candidates($cutoffTime, $limit) {
    $cutoffTime = max(1, (int) $cutoffTime);
    $limit = max(1, min(5000, (int) $limit));
    if ($cutoffTime <= 0) {
        return [];
    }

    $table = app_message_storage_db_table();
    $statement = app_message_storage_db_pdo()->prepare(
        "SELECT id, message_id, row_json
         FROM `{$table}`
         WHERE sent_at < :cutoff_time
         ORDER BY sent_at ASC, id ASC
         LIMIT {$limit}"
    );
    $statement->bindValue(':cutoff_time', $cutoffTime, PDO::PARAM_INT);
    $statement->execute();
    return $statement->fetchAll() ?: [];
}

function app_message_storage_db_delete_rows_by_ids($rowIds) {
    $rowIds = is_array($rowIds) ? array_values(array_unique(array_filter(array_map('intval', $rowIds), function ($rowId) {
        return $rowId > 0;
    }))) : [];
    if (empty($rowIds)) {
        return 0;
    }

    $table = app_message_storage_db_table();
    $placeholders = implode(', ', array_fill(0, count($rowIds), '?'));
    $statement = app_message_storage_db_pdo()->prepare(
        "DELETE FROM `{$table}` WHERE id IN ({$placeholders})"
    );
    $statement->execute($rowIds);
    return max(0, (int) $statement->rowCount());
}

function app_message_storage_delete_message_media_files($messageRow) {
    if (!is_array($messageRow)) {
        return 0;
    }

    $deletedFiles = 0;
    if (app_normalize_message_image($messageRow['image'] ?? null) !== null) {
        app_delete_message_image_file($messageRow['image'] ?? null);
        $deletedFiles += 1;
    }
    if (app_normalize_message_video($messageRow['video'] ?? null) !== null) {
        app_delete_message_video_file($messageRow['video'] ?? null);
        $deletedFiles += 1;
    }
    if (app_normalize_message_voice($messageRow['voice'] ?? null) !== null) {
        app_delete_message_voice_file($messageRow['voice'] ?? null);
        $deletedFiles += 1;
    }
    if (app_normalize_message_pdf($messageRow['pdf'] ?? null) !== null) {
        app_delete_message_pdf_file($messageRow['pdf'] ?? null);
        $deletedFiles += 1;
    }
    if (app_normalize_message_audio($messageRow['audio'] ?? null) !== null) {
        app_delete_message_audio_file($messageRow['audio'] ?? null);
        $deletedFiles += 1;
    }

    return $deletedFiles;
}

function app_message_storage_db_fetch_messages($descriptor, $lastTime = 0, $initialLimit = 0) {
    $descriptor = is_array($descriptor) ? $descriptor : null;
    if (!is_array($descriptor)) {
        return [];
    }

    $lastTime = max(0, (int) $lastTime);
    $initialLimit = max(0, (int) $initialLimit);
    $table = app_message_storage_db_table();

    if ($lastTime > 0) {
        $statement = app_message_storage_db_pdo()->prepare(
            "SELECT message_id, row_json
             FROM `{$table}`
             WHERE thread_key = :thread_key AND cursor_time > :cursor_time
             ORDER BY sent_at ASC, id ASC"
        );
        $statement->bindValue(':thread_key', (string) $descriptor['thread_key'], PDO::PARAM_STR);
        $statement->bindValue(':cursor_time', $lastTime, PDO::PARAM_INT);
        $statement->execute();
    } elseif ($initialLimit > 0) {
        $statement = app_message_storage_db_pdo()->prepare(
            "SELECT message_id, row_json
             FROM `{$table}`
             WHERE thread_key = :thread_key
             ORDER BY sent_at DESC, id DESC
             LIMIT :limit"
        );
        $statement->bindValue(':thread_key', (string) $descriptor['thread_key'], PDO::PARAM_STR);
        $statement->bindValue(':limit', $initialLimit, PDO::PARAM_INT);
        $statement->execute();
    } else {
        $statement = app_message_storage_db_pdo()->prepare(
            "SELECT message_id, row_json
             FROM `{$table}`
             WHERE thread_key = :thread_key
             ORDER BY sent_at ASC, id ASC"
        );
        $statement->execute([
            'thread_key' => (string) $descriptor['thread_key'],
        ]);
    }

    $rows = [];
    foreach ($statement->fetchAll() as $row) {
        $message = app_message_storage_db_row_to_message($row);
        if (is_array($message)) {
            $rows[] = $message;
        }
    }

    if ($lastTime === 0 && $initialLimit > 0 && count($rows) > 1) {
        $rows = array_reverse($rows);
    }

    return $rows;
}

function app_message_storage_db_thread_has_updates($descriptor, $lastTime) {
    $descriptor = is_array($descriptor) ? $descriptor : null;
    $lastTime = max(0, (int) $lastTime);
    if (!is_array($descriptor) || $lastTime <= 0) {
        return true;
    }

    $table = app_message_storage_db_table();
    $statement = app_message_storage_db_pdo()->prepare(
        "SELECT 1
         FROM `{$table}`
         WHERE thread_key = :thread_key AND cursor_time > :cursor_time
         LIMIT 1"
    );
    $statement->bindValue(':thread_key', (string) $descriptor['thread_key'], PDO::PARAM_STR);
    $statement->bindValue(':cursor_time', $lastTime, PDO::PARAM_INT);
    $statement->execute();

    return $statement->fetchColumn() !== false;
}

function app_message_storage_db_thread_has_messages($descriptor) {
    $descriptor = is_array($descriptor) ? $descriptor : null;
    if (!is_array($descriptor)) {
        return false;
    }

    $table = app_message_storage_db_table();
    $statement = app_message_storage_db_pdo()->prepare(
        "SELECT 1
         FROM `{$table}`
         WHERE thread_key = :thread_key
         LIMIT 1"
    );
    $statement->execute([
        'thread_key' => (string) $descriptor['thread_key'],
    ]);

    return $statement->fetchColumn() !== false;
}

function app_message_storage_db_update_message($descriptor, $messageId, callable $mutator) {
    $descriptor = is_array($descriptor) ? $descriptor : null;
    $messageId = normalize_message_id($messageId);
    if (!is_array($descriptor) || $messageId === '') {
        return null;
    }

    $current = app_message_storage_db_get_message_by_id($descriptor, $messageId);
    if (!is_array($current)) {
        return null;
    }

    $next = $mutator($current);
    if (is_array($next)) {
        $current = $next;
    }

    $payload = app_message_storage_row_to_db_payload($descriptor, $current, $messageId);
    $table = app_message_storage_db_table();
    $statement = app_message_storage_db_pdo()->prepare(
        "UPDATE `{$table}`
         SET sender_email = :sender_email,
             sent_at = :sent_at,
             cursor_time = :cursor_time,
             has_media = :has_media,
             row_json = :row_json
         WHERE thread_key = :thread_key AND message_id = :message_id"
    );
    $statement->execute([
        'thread_key' => $payload['thread_key'],
        'message_id' => $payload['message_id'],
        'sender_email' => $payload['sender_email'],
        'sent_at' => $payload['sent_at'],
        'cursor_time' => $payload['cursor_time'],
        'has_media' => $payload['has_media'],
        'row_json' => $payload['row_json'],
    ]);

    return app_message_storage_db_get_message_by_id($descriptor, $messageId);
}

function app_message_storage_db_delete_thread($descriptor) {
    $descriptor = is_array($descriptor) ? $descriptor : null;
    if (!is_array($descriptor)) {
        return false;
    }

    $table = app_message_storage_db_table();
    $statement = app_message_storage_db_pdo()->prepare(
        "DELETE FROM `{$table}` WHERE thread_key = :thread_key"
    );
    $statement->execute([
        'thread_key' => (string) $descriptor['thread_key'],
    ]);

    return true;
}

function app_message_storage_db_replace_thread_messages($descriptor, $messages) {
    $descriptor = is_array($descriptor) ? $descriptor : null;
    $messages = is_array($messages) ? array_values($messages) : [];
    if (!is_array($descriptor)) {
        return false;
    }

    $pdo = app_message_storage_db_pdo();
    $startedTransaction = false;

    if (!$pdo->inTransaction()) {
        $pdo->beginTransaction();
        $startedTransaction = true;
    }

    try {
        app_message_storage_db_delete_thread($descriptor);
        foreach ($messages as $index => $messageRow) {
            if (!is_array($messageRow)) {
                continue;
            }

            app_message_storage_db_insert_message($descriptor, $messageRow, app_message_id($messageRow, $index));
        }

        if ($startedTransaction) {
            $pdo->commit();
        }
    } catch (Throwable $error) {
        if ($startedTransaction && $pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $error;
    }

    return true;
}

function app_message_storage_db_fetch_recent_direct_emails_for_user($myEmail) {
    $myEmail = normalize_email($myEmail);
    if ($myEmail === '') {
        return [];
    }

    $table = app_message_storage_db_table();
    $statement = app_message_storage_db_pdo()->prepare(
        "SELECT direct_user_one, direct_user_two, MAX(sent_at) AS latest_sent_at
         FROM `{$table}`
         WHERE thread_type = 'direct'
           AND (direct_user_one = :email OR direct_user_two = :email)
         GROUP BY direct_user_one, direct_user_two
         ORDER BY latest_sent_at DESC"
    );
    $statement->execute(['email' => $myEmail]);

    $emails = [];
    foreach ($statement->fetchAll() as $row) {
        $userOne = normalize_email($row['direct_user_one'] ?? '');
        $userTwo = normalize_email($row['direct_user_two'] ?? '');
        $other = $userOne === $myEmail ? $userTwo : ($userTwo === $myEmail ? $userOne : '');
        if ($other !== '' && !in_array($other, $emails, true)) {
            $emails[] = $other;
        }
    }

    return $emails;
}

function app_message_storage_json_thread_rows($descriptor) {
    $descriptor = is_array($descriptor) ? $descriptor : null;
    if (!is_array($descriptor)) {
        return [];
    }

    if (($descriptor['thread_type'] ?? '') === 'group') {
        return json_read_file(app_group_storage_path($descriptor['group_id'] ?? ''), []);
    }

    $directKey = preg_replace('/[^a-z0-9]/i', '', (string) ($descriptor['direct_key'] ?? ''));
    if ($directKey === '') {
        return [];
    }

    return json_read_file(APP_STORAGE_DIR . '/messages/' . $directKey . '.json', []);
}

function app_message_storage_fetch_thread_messages($descriptor, $lastTime = 0, $initialLimit = 0) {
    $descriptor = is_array($descriptor) ? $descriptor : null;
    if (!is_array($descriptor)) {
        return [];
    }

    $mode = app_message_storage_mode();
    if ($mode === 'json') {
        $messages = app_message_storage_json_thread_rows($descriptor);
    } else {
        try {
            $messages = app_message_storage_db_fetch_messages($descriptor, $lastTime, $initialLimit);
        } catch (Throwable $error) {
            if ($mode !== 'hybrid') {
                throw $error;
            }

            $messages = app_message_storage_json_thread_rows($descriptor);
        }
    }

    if ($mode === 'json' || ($mode === 'hybrid' && !app_message_storage_db_is_ready())) {
        $lastTime = max(0, (int) $lastTime);
        $initialLimit = max(0, (int) $initialLimit);
        if ($lastTime > 0) {
            $messages = array_values(array_filter((array) $messages, function ($messageRow) use ($lastTime) {
                return app_message_cursor_time($messageRow) > $lastTime;
            }));
        } elseif ($initialLimit > 0 && count($messages) > $initialLimit) {
            $messages = array_slice($messages, -$initialLimit);
        }
    }

    return is_array($messages) ? $messages : [];
}

function app_message_storage_find_message_row($descriptor, $messageId) {
    $descriptor = is_array($descriptor) ? $descriptor : null;
    $messageId = normalize_message_id($messageId);
    if (!is_array($descriptor) || $messageId === '') {
        return null;
    }

    $mode = app_message_storage_mode();
    if ($mode !== 'json') {
        try {
            $message = app_message_storage_db_get_message_by_id($descriptor, $messageId);
            if (is_array($message) || $mode !== 'hybrid') {
                return $message;
            }
        } catch (Throwable $error) {
            if ($mode !== 'hybrid') {
                throw $error;
            }
        }
    }

    return app_find_message_row_by_id(app_message_storage_json_thread_rows($descriptor), $messageId);
}

function app_message_storage_message_exists($descriptor, $messageId) {
    return is_array(app_message_storage_find_message_row($descriptor, $messageId));
}

function app_message_storage_thread_has_updates($descriptor, $lastTime) {
    $descriptor = is_array($descriptor) ? $descriptor : null;
    $lastTime = max(0, (int) $lastTime);
    if (!is_array($descriptor) || $lastTime <= 0) {
        return true;
    }

    $mode = app_message_storage_mode();
    if ($mode !== 'json') {
        try {
            return app_message_storage_db_thread_has_updates($descriptor, $lastTime);
        } catch (Throwable $error) {
            if ($mode !== 'hybrid') {
                throw $error;
            }
        }
    }

    $messages = app_message_storage_json_thread_rows($descriptor);
    foreach ($messages as $messageRow) {
        if (app_message_cursor_time($messageRow) > $lastTime) {
            return true;
        }
    }

    return false;
}

function app_message_storage_thread_has_messages($descriptor) {
    $descriptor = is_array($descriptor) ? $descriptor : null;
    if (!is_array($descriptor)) {
        return false;
    }

    $mode = app_message_storage_mode();
    if ($mode !== 'json') {
        try {
            $hasMessages = app_message_storage_db_thread_has_messages($descriptor);
            if ($hasMessages || $mode !== 'hybrid') {
                return $hasMessages;
            }
        } catch (Throwable $error) {
            if ($mode !== 'hybrid') {
                throw $error;
            }
        }
    }

    return !empty(app_message_storage_json_thread_rows($descriptor));
}

function app_message_storage_delete_thread($descriptor) {
    $descriptor = is_array($descriptor) ? $descriptor : null;
    if (!is_array($descriptor)) {
        return false;
    }

    if (app_message_storage_mode() === 'json') {
        $path = ($descriptor['thread_type'] ?? '') === 'group'
            ? app_group_storage_path($descriptor['group_id'] ?? '')
            : (APP_STORAGE_DIR . '/messages/' . preg_replace('/[^a-z0-9]/i', '', (string) ($descriptor['direct_key'] ?? '')) . '.json');

        if (is_file($path)) {
            @unlink($path);
        }

        return true;
    }

    return app_message_storage_db_delete_thread($descriptor);
}

function app_message_storage_append_message($descriptor, $messageRow, $fallbackId = '') {
    $descriptor = is_array($descriptor) ? $descriptor : null;
    if (!is_array($descriptor)) {
        return null;
    }

    if (app_message_storage_mode() === 'json') {
        $path = ($descriptor['thread_type'] ?? '') === 'group'
            ? app_group_storage_path($descriptor['group_id'] ?? '')
            : (APP_STORAGE_DIR . '/messages/' . preg_replace('/[^a-z0-9]/i', '', (string) ($descriptor['direct_key'] ?? '')) . '.json');

        $storedMessage = null;
        json_update_file($path, [], function ($messages) use ($messageRow, $fallbackId, &$storedMessage) {
            $messages = is_array($messages) ? $messages : [];
            $storedMessage = app_message_storage_normalize_row($messageRow, $fallbackId);
            if (is_array($storedMessage)) {
                $messages[] = $storedMessage;
            }
            return $messages;
        });
        return $storedMessage;
    }

    return app_message_storage_db_insert_message($descriptor, $messageRow, $fallbackId);
}

function app_message_storage_update_message($descriptor, $messageId, callable $mutator) {
    $descriptor = is_array($descriptor) ? $descriptor : null;
    $messageId = normalize_message_id($messageId);
    if (!is_array($descriptor) || $messageId === '') {
        return null;
    }

    if (app_message_storage_mode() === 'json') {
        $path = ($descriptor['thread_type'] ?? '') === 'group'
            ? app_group_storage_path($descriptor['group_id'] ?? '')
            : (APP_STORAGE_DIR . '/messages/' . preg_replace('/[^a-z0-9]/i', '', (string) ($descriptor['direct_key'] ?? '')) . '.json');

        $updatedMessage = null;
        json_update_file($path, [], function ($messages) use ($messageId, $mutator, &$updatedMessage) {
            $messages = is_array($messages) ? $messages : [];
            foreach ($messages as $index => &$messageRow) {
                if (app_message_id($messageRow, $index) !== $messageId) {
                    continue;
                }

                $nextRow = $mutator($messageRow);
                if (is_array($nextRow)) {
                    $messageRow = $nextRow;
                }
                if (normalize_message_id($messageRow['id'] ?? '') === '') {
                    $messageRow['id'] = $messageId;
                }
                $updatedMessage = $messageRow;
                return $messages;
            }
            unset($messageRow);
            return $messages;
        });

        return $updatedMessage;
    }

    return app_message_storage_db_update_message($descriptor, $messageId, $mutator);
}

function app_message_storage_replace_thread_messages($descriptor, $messages) {
    $descriptor = is_array($descriptor) ? $descriptor : null;
    $messages = is_array($messages) ? array_values($messages) : [];
    if (!is_array($descriptor)) {
        return false;
    }

    if (app_message_storage_mode() === 'json') {
        $path = ($descriptor['thread_type'] ?? '') === 'group'
            ? app_group_storage_path($descriptor['group_id'] ?? '')
            : (APP_STORAGE_DIR . '/messages/' . preg_replace('/[^a-z0-9]/i', '', (string) ($descriptor['direct_key'] ?? '')) . '.json');

        json_write_file($path, $messages);
        return true;
    }

    return app_message_storage_db_replace_thread_messages($descriptor, $messages);
}

function app_message_storage_mark_voice_seen_many($descriptor, $messageIds, $readerEmail) {
    $descriptor = is_array($descriptor) ? $descriptor : null;
    $readerEmail = normalize_email($readerEmail);
    if (!is_array($descriptor) || $readerEmail === '') {
        return;
    }

    foreach ((array) $messageIds as $messageId) {
        $messageId = normalize_message_id($messageId);
        if ($messageId === '') {
            continue;
        }

        app_message_storage_update_message($descriptor, $messageId, function ($messageRow) use ($readerEmail) {
            $voice = app_normalize_message_voice($messageRow['voice'] ?? null);
            if ($voice !== null && app_message_voice_is_recipient($voice, $readerEmail) && $voice['recipient_seen_at'] === 0) {
                $messageRow['voice'] = app_message_voice_mark_seen($voice, $readerEmail);
            }
            return $messageRow;
        });
    }
}

function app_message_storage_resolve_reply_to_message_id($descriptor, $candidateId) {
    $candidateId = normalize_message_id($candidateId);
    if ($candidateId === '') {
        return '';
    }

    return app_message_storage_message_exists($descriptor, $candidateId) ? $candidateId : '';
}

function app_message_storage_direct_has_storage($chatPair) {
    $descriptor = app_message_storage_direct_descriptor($chatPair);
    return is_array($descriptor) && app_message_storage_thread_has_messages($descriptor);
}

function app_message_storage_fetch_recent_direct_emails_for_user($myEmail, $users = null) {
    $myEmail = normalize_email($myEmail);
    if ($myEmail === '') {
        return [];
    }

    $mode = app_message_storage_mode();
    if ($mode !== 'json') {
        try {
            return app_message_storage_db_fetch_recent_direct_emails_for_user($myEmail);
        } catch (Throwable $error) {
            if ($mode !== 'hybrid') {
                throw $error;
            }
        }
    }

    return [];
}

function app_message_storage_file_direct_key($path) {
    return preg_replace('/[^a-z0-9]/i', '', basename((string) $path, '.json'));
}

function app_message_storage_infer_direct_chat_pair($path, $messages, $users = null) {
    $messages = is_array($messages) ? $messages : [];
    $participants = [];
    foreach ($messages as $messageRow) {
        foreach (app_extract_message_participants($messageRow) as $participantEmail) {
            if (!in_array($participantEmail, $participants, true)) {
                $participants[] = $participantEmail;
            }
        }
    }

    if (count($participants) === 2) {
        sort($participants, SORT_STRING);
        return $participants;
    }

    $directKey = app_message_storage_file_direct_key($path);
    $users = is_array($users) ? $users : app_users();
    $candidateEmails = [];
    foreach ($users as $user) {
        $email = normalize_email($user['email'] ?? '');
        if ($email !== '') {
            $candidateEmails[] = $email;
        }
    }

    if (count($participants) === 1) {
        $known = $participants[0];
        foreach ($candidateEmails as $candidateEmail) {
            if ($candidateEmail === $known) {
                continue;
            }

            if (conversation_storage_key($known, $candidateEmail) === $directKey) {
                $pair = [$known, $candidateEmail];
                sort($pair, SORT_STRING);
                return $pair;
            }
        }
    }

    return null;
}

function app_message_storage_migrate_json_messages_to_db() {
    $report = [
        'table_status' => '',
        'files_found' => 0,
        'messages_found' => 0,
        'messages_inserted' => 0,
        'messages_skipped_existing' => 0,
        'invalid_rows' => 0,
        'threads_skipped' => 0,
        'warnings' => [],
        'errors' => [],
    ];

    $report['table_status'] = app_message_storage_db_create_table_if_needed();
    $paths = glob(APP_STORAGE_DIR . '/messages/*.json') ?: [];
    $report['files_found'] = count($paths);
    $users = app_users();

    foreach ($paths as $path) {
        if (!is_file($path)) {
            continue;
        }

        $basename = basename($path);
        $messages = json_read_file($path, []);
        if (!is_array($messages)) {
            $report['threads_skipped'] += 1;
            $report['warnings'][] = $basename . ': فایل پیام معتبر نیست.';
            continue;
        }

        if (strpos($basename, 'group_') === 0) {
            $groupId = normalize_group_id(substr($basename, 6, -5));
            $descriptor = app_message_storage_group_descriptor($groupId);
        } else {
            $chatPair = app_message_storage_infer_direct_chat_pair($path, $messages, $users);
            $descriptor = app_message_storage_direct_descriptor($chatPair);
        }

        if (!is_array($descriptor)) {
            $report['threads_skipped'] += 1;
            $report['warnings'][] = $basename . ': مشخصات گفتگو برای مهاجرت قابل تشخیص نبود.';
            continue;
        }

        foreach ($messages as $index => $messageRow) {
            $report['messages_found'] += 1;
            if (!is_array($messageRow)) {
                $report['invalid_rows'] += 1;
                continue;
            }

            $messageId = app_message_id($messageRow, $index);
            try {
                if (app_message_storage_db_message_exists($descriptor, $messageId)) {
                    $report['messages_skipped_existing'] += 1;
                    continue;
                }

                app_message_storage_db_insert_message($descriptor, $messageRow, $messageId);
                $report['messages_inserted'] += 1;
            } catch (Throwable $error) {
                $report['errors'][] = $basename . ' / ' . $messageId . ': ' . $error->getMessage();
            }
        }
    }

    return $report;
}

function app_message_storage_migrate_json_messages_to_db_batch($options = []) {
    $options = is_array($options) ? $options : [];
    $reset = !empty($options['reset']);
    $maxMessages = max(100, min(5000, (int) ($options['max_messages'] ?? 1200)));
    $maxSeconds = max(1, min(15, (int) ($options['max_seconds'] ?? 4)));
    @set_time_limit(max(120, $maxSeconds + 30));

    $paths = app_message_storage_migration_paths();
    $state = app_message_storage_migration_state();
    if ($reset || !in_array($state['status'], ['running', 'completed'], true)) {
        $state = [
            'status' => 'running',
            'table_status' => '',
            'files_found' => count($paths),
            'files_processed' => 0,
            'file_index' => 0,
            'row_index' => 0,
            'current_file' => '',
            'messages_found' => 0,
            'messages_inserted' => 0,
            'messages_skipped_existing' => 0,
            'invalid_rows' => 0,
            'threads_skipped' => 0,
            'errors_count' => 0,
            'warning_samples' => [],
            'error_samples' => [],
            'started_at' => time(),
            'updated_at' => 0,
            'completed_at' => 0,
        ];
    } elseif ($state['status'] === 'completed') {
        return $state;
    } else {
        $state['files_found'] = count($paths);
        $state['status'] = 'running';
        $state['completed_at'] = 0;
    }

    $lockHandle = app_acquire_maintenance_lock('message-storage-migration');
    if (!is_resource($lockHandle)) {
        throw new RuntimeException('مهاجرت پیام‌ها هم‌اکنون در یک درخواست دیگر در حال اجرا است. چند ثانیه بعد دوباره تلاش کنید.');
    }

    try {
        $state['table_status'] = app_message_storage_db_create_table_if_needed();
        $startTime = microtime(true);
        $processedMessages = 0;
        $users = null;

        while ($state['file_index'] < count($paths)) {
            if ($processedMessages >= $maxMessages) {
                break;
            }
            if ($processedMessages > 0 && (microtime(true) - $startTime) >= $maxSeconds) {
                break;
            }

            $path = $paths[$state['file_index']] ?? '';
            $basename = basename((string) $path);
            $state['current_file'] = $basename;

            if ($path === '' || !is_file($path)) {
                $state['threads_skipped'] += 1;
                app_message_storage_add_migration_sample($state['warning_samples'], ($basename !== '' ? $basename : 'unknown') . ': فایل پیدا نشد.');
                $state['file_index'] += 1;
                $state['files_processed'] = max($state['files_processed'], $state['file_index']);
                $state['row_index'] = 0;
                continue;
            }

            $messages = json_read_file($path, []);
            if (!is_array($messages)) {
                $state['threads_skipped'] += 1;
                app_message_storage_add_migration_sample($state['warning_samples'], $basename . ': فایل پیام معتبر نیست.');
                $state['file_index'] += 1;
                $state['files_processed'] = max($state['files_processed'], $state['file_index']);
                $state['row_index'] = 0;
                continue;
            }

            if (strpos($basename, 'group_') === 0) {
                $groupId = normalize_group_id(substr($basename, 6, -5));
                $descriptor = app_message_storage_group_descriptor($groupId);
            } else {
                if ($users === null) {
                    $users = app_users();
                }
                $chatPair = app_message_storage_infer_direct_chat_pair($path, $messages, $users);
                $descriptor = app_message_storage_direct_descriptor($chatPair);
            }

            if (!is_array($descriptor)) {
                $state['threads_skipped'] += 1;
                app_message_storage_add_migration_sample($state['warning_samples'], $basename . ': مشخصات گفتگو برای مهاجرت قابل تشخیص نبود.');
                $state['file_index'] += 1;
                $state['files_processed'] = max($state['files_processed'], $state['file_index']);
                $state['row_index'] = 0;
                continue;
            }

            $messageCount = count($messages);
            for ($index = max(0, (int) $state['row_index']); $index < $messageCount; $index++) {
                if ($processedMessages >= $maxMessages) {
                    $state['row_index'] = $index;
                    break 2;
                }
                if ($processedMessages > 0 && (microtime(true) - $startTime) >= $maxSeconds) {
                    $state['row_index'] = $index;
                    break 2;
                }

                $messageRow = $messages[$index] ?? null;
                $state['messages_found'] += 1;
                $processedMessages += 1;

                if (!is_array($messageRow)) {
                    $state['invalid_rows'] += 1;
                    continue;
                }

                $messageId = app_message_id($messageRow, $index);
                try {
                    if (app_message_storage_db_insert_message_if_missing($descriptor, $messageRow, $messageId)) {
                        $state['messages_inserted'] += 1;
                    } else {
                        $state['messages_skipped_existing'] += 1;
                    }
                } catch (Throwable $error) {
                    $state['errors_count'] += 1;
                    app_message_storage_add_migration_sample($state['error_samples'], $basename . ' / ' . $messageId . ': ' . $error->getMessage());
                }

                $state['row_index'] = $index + 1;
            }

            if ($state['row_index'] >= $messageCount) {
                $state['file_index'] += 1;
                $state['files_processed'] = max($state['files_processed'], $state['file_index']);
                $state['row_index'] = 0;
            }
        }

        if ($state['file_index'] >= count($paths)) {
            $state['status'] = $state['errors_count'] > 0 ? 'failed' : 'completed';
            $state['files_processed'] = count($paths);
            $state['current_file'] = '';
            $state['row_index'] = 0;
            $state['completed_at'] = time();
        } else {
            $state['status'] = 'running';
        }
    } finally {
        app_release_maintenance_lock($lockHandle);
    }

    app_message_storage_write_migration_state($state);
    return app_message_storage_migration_state();
}

function app_message_storage_cleanup_old_messages_batch($options = []) {
    $options = is_array($options) ? $options : [];
    $reset = !empty($options['reset']);
    $retentionDays = max(1, min(3650, (int) ($options['retention_days'] ?? 7)));
    $maxMessages = max(100, min(5000, (int) ($options['max_messages'] ?? 1200)));
    $maxSeconds = max(1, min(15, (int) ($options['max_seconds'] ?? 4)));
    @set_time_limit(max(120, $maxSeconds + 30));

    if (!app_message_storage_db_is_ready()) {
        throw new RuntimeException('جدول پیام‌ها در MariaDB آماده نیست.');
    }

    $state = app_message_storage_cleanup_state();
    if (
        $reset
        || !in_array($state['status'], ['running', 'completed'], true)
        || (int) ($state['retention_days'] ?? 0) !== $retentionDays
    ) {
        $state = [
            'status' => 'running',
            'retention_days' => $retentionDays,
            'cutoff_time' => time() - ($retentionDays * 86400),
            'messages_deleted' => 0,
            'media_files_deleted' => 0,
            'last_batch_deleted' => 0,
            'batches_completed' => 0,
            'errors_count' => 0,
            'error_samples' => [],
            'started_at' => time(),
            'updated_at' => 0,
            'completed_at' => 0,
        ];
    } elseif ($state['status'] === 'completed') {
        return $state;
    } else {
        $state['status'] = 'running';
        $state['completed_at'] = 0;
    }

    $lockHandle = app_acquire_maintenance_lock('message-storage-cleanup');
    if (!is_resource($lockHandle)) {
        throw new RuntimeException('پاکسازی پیام‌ها هم‌اکنون در یک درخواست دیگر در حال اجرا است. چند ثانیه بعد دوباره تلاش کنید.');
    }

    try {
        try {
            $startTime = microtime(true);
            $deletedMessages = 0;

            while ($deletedMessages < $maxMessages) {
                if ($deletedMessages > 0 && (microtime(true) - $startTime) >= $maxSeconds) {
                    break;
                }

                $remaining = max(1, $maxMessages - $deletedMessages);
                $candidateRows = app_message_storage_db_fetch_cleanup_candidates((int) $state['cutoff_time'], $remaining);
                if (empty($candidateRows)) {
                    $state['status'] = $state['errors_count'] > 0 ? 'failed' : 'completed';
                    $state['last_batch_deleted'] = 0;
                    $state['completed_at'] = time();
                    break;
                }

                $rowIdsToDelete = [];
                $batchMediaFilesDeleted = 0;
                foreach ($candidateRows as $row) {
                    $rowId = max(0, (int) ($row['id'] ?? 0));
                    if ($rowId <= 0) {
                        continue;
                    }

                    $rowIdsToDelete[] = $rowId;
                    $deletedMessages += 1;

                    $messageRow = app_message_storage_db_row_to_message($row);
                    try {
                        $batchMediaFilesDeleted += app_message_storage_delete_message_media_files($messageRow);
                    } catch (Throwable $error) {
                        $state['errors_count'] += 1;
                        app_message_storage_add_migration_sample(
                            $state['error_samples'],
                            'cleanup / row ' . $rowId . ': ' . $error->getMessage()
                        );
                    }

                    if ($deletedMessages >= $maxMessages) {
                        break;
                    }
                    if ($deletedMessages > 0 && (microtime(true) - $startTime) >= $maxSeconds) {
                        break;
                    }
                }

                if (empty($rowIdsToDelete)) {
                    $state['errors_count'] += 1;
                    app_message_storage_add_migration_sample($state['error_samples'], 'cleanup: هیچ شناسه معتبری برای حذف پیدا نشد.');
                    $state['status'] = 'failed';
                    $state['completed_at'] = time();
                    break;
                }

                $deletedCount = app_message_storage_db_delete_rows_by_ids($rowIdsToDelete);
                $state['messages_deleted'] += $deletedCount;
                $state['media_files_deleted'] += $batchMediaFilesDeleted;
                $state['last_batch_deleted'] = $deletedCount;
                if ($deletedCount > 0) {
                    $state['batches_completed'] += 1;
                }

                if ($deletedCount <= 0) {
                    $state['errors_count'] += 1;
                    app_message_storage_add_migration_sample($state['error_samples'], 'cleanup: حذف پیام‌های قدیمی از پایگاه داده انجام نشد.');
                    $state['status'] = 'failed';
                    $state['completed_at'] = time();
                    break;
                }

                if ($deletedMessages >= $maxMessages) {
                    break;
                }
                if ((microtime(true) - $startTime) >= $maxSeconds) {
                    break;
                }
            }

            if (($state['status'] ?? '') !== 'completed' && ($state['status'] ?? '') !== 'failed') {
                $state['status'] = 'running';
            }
        } catch (Throwable $error) {
            $state['status'] = 'failed';
            $state['completed_at'] = time();
            $state['errors_count'] += 1;
            app_message_storage_add_migration_sample($state['error_samples'], 'cleanup: ' . $error->getMessage());
            app_message_storage_write_cleanup_state($state);
            if ($error instanceof RuntimeException) {
                throw $error;
            }
            throw new RuntimeException($error->getMessage(), 0, $error);
        }
    } finally {
        app_release_maintenance_lock($lockHandle);
    }

    app_message_storage_write_cleanup_state($state);
    return app_message_storage_cleanup_state();
}
