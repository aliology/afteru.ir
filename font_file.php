<?php

declare(strict_types=1);

$name = trim((string) ($_GET['name'] ?? ''));
$allowedFiles = [
    'Parastoo.woff2' => ['path' => __DIR__ . '/assets/font/Parastoo.woff2', 'mime' => 'font/woff2'],
    'Parastoo.woff' => ['path' => __DIR__ . '/assets/font/Parastoo.woff', 'mime' => 'font/woff'],
    'Parastoo.ttf' => ['path' => __DIR__ . '/assets/font/Parastoo.ttf', 'mime' => 'font/ttf'],
];

if ($name === '' || !isset($allowedFiles[$name])) {
    http_response_code(404);
    exit;
}

$target = $allowedFiles[$name];
$path = $target['path'];
if (!is_file($path) || !is_readable($path)) {
    http_response_code(404);
    exit;
}

$modifiedAt = (int) @filemtime($path);
$etag = '"' . sha1($name . '|' . (string) $modifiedAt . '|' . (string) filesize($path)) . '"';

header('Content-Type: ' . $target['mime']);
header('Content-Length: ' . (string) filesize($path));
header('Cache-Control: public, max-age=31536000, immutable');
header('X-Content-Type-Options: nosniff');
header('Access-Control-Allow-Origin: *');
if ($modifiedAt > 0) {
    header('Last-Modified: ' . gmdate('D, d M Y H:i:s', $modifiedAt) . ' GMT');
}
header('ETag: ' . $etag);

$ifNoneMatch = trim((string) ($_SERVER['HTTP_IF_NONE_MATCH'] ?? ''));
if ($ifNoneMatch !== '' && $ifNoneMatch === $etag) {
    http_response_code(304);
    exit;
}

$ifModifiedSince = trim((string) ($_SERVER['HTTP_IF_MODIFIED_SINCE'] ?? ''));
if ($ifModifiedSince !== '' && $modifiedAt > 0) {
    $sinceTime = strtotime($ifModifiedSince);
    if ($sinceTime !== false && $sinceTime >= $modifiedAt) {
        http_response_code(304);
        exit;
    }
}

readfile($path);
