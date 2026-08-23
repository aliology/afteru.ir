<?php

$afteruEnv = static function (string $name, string $fallback = ''): string {
    $value = getenv($name);
    return $value === false || trim($value) === '' ? $fallback : trim($value);
};

return [
    // Modes:
    // - json:   read/write users.json only
    // - db:     read/write MariaDB only
    // - hybrid: read DB first, fall back to users.json for reads
    'mode' => strtolower($afteruEnv('AFTERU_USER_STORAGE_MODE', 'json')),

    // Production mode is environment-owned so PHP and Node cannot diverge.
    // Change AFTERU_USER_STORAGE_MODE and restart the relevant service.
    'mode_override_enabled' => true,

    // Optional extra protection for the browser migration action.
    // Leave empty to rely on the admin session only.
    'migration_secret' => '',

    'db' => [
        'host' => $afteruEnv('AFTERU_DB_HOST', '127.0.0.1'),
        'port' => (int) $afteruEnv('AFTERU_DB_PORT', '3306'),
        'name' => $afteruEnv('AFTERU_DB_NAME', 'arashbab_afteru'),
        'user' => $afteruEnv('AFTERU_DB_USER', 'arashbab_afteru'),
        'pass' => $afteruEnv('AFTERU_DB_PASSWORD', 'i?Wo4R[+&}6yI=DF'),
        'charset' => 'utf8mb4',
        'table' => $afteruEnv('AFTERU_DB_TABLE', 'afteru_users'),
    ],
];
