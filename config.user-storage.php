<?php

return [
    // Modes:
    // - json:   read/write users.json only
    // - db:     read/write MariaDB only
    // - hybrid: read DB first, fall back to users.json for reads
    'mode' => 'json',

    // When enabled, the admin migration controls can write a small override
    // file under storage/ so you can switch modes from the browser.
    'mode_override_enabled' => true,

    // Optional extra protection for the browser migration action.
    // Leave empty to rely on the admin session only.
    'migration_secret' => '',

    'db' => [
        'host' => 'localhost',
        'port' => 3306,
        'name' => 'arashbab_afteru',
        'user' => 'arashbab_afteru',
        'pass' => 'i?Wo4R[+&}6yI=DF',
        'charset' => 'utf8mb4',
        'table' => 'afteru_users',
    ],
];
