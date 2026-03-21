<?php
require_once __DIR__ . '/bootstrap.php';

try {
    $backupPath = app_backup_users_zip_if_due();
    if ($backupPath === '') {
        fwrite(STDOUT, "No backup created. Either users.json is missing or the last backup is still within the 3-hour window.\n");
        exit(0);
    }

    fwrite(STDOUT, "Created users backup: " . $backupPath . "\n");
    exit(0);
} catch (Throwable $exception) {
    fwrite(STDERR, $exception->getMessage() . "\n");
    exit(1);
}
