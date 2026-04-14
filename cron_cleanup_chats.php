<?php
require_once __DIR__ . '/bootstrap.php';

$result = app_cleanup_expired_chat_messages_if_due(true);

$summary = [
    'ran' => !empty($result['ran']),
    'messages_removed' => max(0, (int) ($result['messages_removed'] ?? 0)),
    'threads_changed' => max(0, (int) ($result['threads_changed'] ?? 0)),
    'threads_deleted' => max(0, (int) ($result['threads_deleted'] ?? 0)),
    'cutoff' => max(0, (int) ($result['cutoff'] ?? 0)),
];

if (PHP_SAPI === 'cli') {
    echo json_encode($summary, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . PHP_EOL;
    exit(0);
}

header('Content-Type: application/json; charset=utf-8');
echo json_encode($summary, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
