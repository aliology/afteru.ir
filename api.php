<?php
require_once __DIR__ . '/bootstrap.php';

// Keep fetch endpoints safe during staggered deploys or stale opcode cache:
// if api.php is newer than bootstrap.php on production, avoid fatals.
if (!function_exists('app_message_cursor_time')) {
    function app_message_cursor_time($messageRow) {
        if (!is_array($messageRow)) {
            return 0;
        }

        $messageTime = max(0, (int) ($messageRow['time'] ?? 0));
        $reactionUpdatedAt = max(0, (int) ($messageRow['reaction_updated_at'] ?? 0));
        return max($messageTime, $reactionUpdatedAt);
    }
}

if (!function_exists('app_update_thread_read_timestamp')) {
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
        $changed = false;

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

        if ($changed && function_exists('app_invalidate_recent_thread_items_cache')) {
            app_invalidate_recent_thread_items_cache($myEmail);
        }

        return $changed;
    }
}

app_bootstrap_session();
$action = $_POST['action'] ?? $_GET['action'] ?? '';

if ($action === 'push_public_key') {
    app_send_json_headers();
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        echo json_encode(['ok' => false], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    if (!function_exists('app_push_public_key')) {
        http_response_code(503);
        echo json_encode(['ok' => false], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    $publicKey = app_push_public_key();
    if ($publicKey === '') {
        http_response_code(500);
        echo json_encode(['ok' => false], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    echo json_encode([
        'ok' => true,
        'public_key' => $publicKey,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'push_poll') {
    app_send_json_headers();
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        echo json_encode(['ok' => false, 'events' => []], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    if (!function_exists('app_push_pull_events_for_subscription')) {
        http_response_code(503);
        echo json_encode(['ok' => false, 'events' => []], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    $endpointHash = strtolower(trim((string) ($_GET['endpoint_hash'] ?? '')));
    $events = app_push_pull_events_for_subscription($endpointHash);
    echo json_encode([
        'ok' => true,
        'events' => $events,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'push_ack') {
    app_send_json_headers();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        echo json_encode(['ok' => false], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    if (!function_exists('app_push_ack_events_for_subscription')) {
        http_response_code(503);
        echo json_encode(['ok' => false], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    $endpointHash = strtolower(trim((string) ($_POST['endpoint_hash'] ?? '')));
    $eventIds = json_decode((string) ($_POST['event_ids'] ?? ''), true);
    $removed = app_push_ack_events_for_subscription($endpointHash, is_array($eventIds) ? $eventIds : []);
    echo json_encode([
        'ok' => true,
        'removed' => $removed,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

$myEmail = require_logged_in_user_or_403();
app_close_session_readonly();
app_cleanup_expired_uploads_if_due();
app_cleanup_expired_chat_messages_if_due();
app_cleanup_expired_call_audio_if_due();
app_cleanup_expired_call_video_if_due();
$users = app_api_users();

function app_send_wants_json_response() {
    return (string) ($_POST['response_format'] ?? '') === 'json';
}

function app_stream_media_file($path, $mime, $cacheControl, $contentDisposition = 'inline') {
    $path = (string) $path;
    $mime = trim((string) $mime);
    if ($path === '' || !is_file($path)) {
        http_response_code(404);
        exit('MEDIA');
    }

    $size = (int) @filesize($path);
    if ($size <= 0) {
        http_response_code(404);
        exit('MEDIA');
    }

    $start = 0;
    $end = $size - 1;
    $statusCode = 200;
    $rangeHeader = trim((string) ($_SERVER['HTTP_RANGE'] ?? ''));

    if ($rangeHeader !== '') {
        if (preg_match('/^bytes=(\d*)-(\d*)$/', $rangeHeader, $matches) !== 1) {
            http_response_code(416);
            header('Content-Range: bytes */' . $size);
            exit;
        }

        $rangeStart = $matches[1];
        $rangeEnd = $matches[2];
        if ($rangeStart === '' && $rangeEnd === '') {
            http_response_code(416);
            header('Content-Range: bytes */' . $size);
            exit;
        }

        if ($rangeStart === '') {
            $suffixLength = max(0, (int) $rangeEnd);
            if ($suffixLength <= 0) {
                http_response_code(416);
                header('Content-Range: bytes */' . $size);
                exit;
            }
            $start = max(0, $size - $suffixLength);
        } else {
            $start = max(0, (int) $rangeStart);
        }

        if ($rangeEnd !== '' && $rangeStart !== '') {
            $end = min($size - 1, max(0, (int) $rangeEnd));
        }

        if ($start > $end || $start >= $size) {
            http_response_code(416);
            header('Content-Range: bytes */' . $size);
            exit;
        }

        $statusCode = 206;
    }

    $length = $end - $start + 1;
    $handle = @fopen($path, 'rb');
    if ($handle === false) {
        http_response_code(500);
        exit('MEDIA');
    }

    app_send_security_headers();
    app_send_no_cache_headers();
    if (!headers_sent()) {
        http_response_code($statusCode);
        header('Content-Type: ' . ($mime !== '' ? $mime : 'application/octet-stream'));
        header('Accept-Ranges: bytes');
        header('Content-Length: ' . $length);
        header('Cache-Control: ' . trim((string) $cacheControl));
        header('Cross-Origin-Resource-Policy: same-origin');
        header('Content-Disposition: ' . trim((string) $contentDisposition));
        if ($statusCode === 206) {
            header('Content-Range: bytes ' . $start . '-' . $end . '/' . $size);
        }
    }

    @fseek($handle, $start);
    $remaining = $length;
    while ($remaining > 0 && !feof($handle)) {
        $chunkSize = min(8192, $remaining);
        $chunk = fread($handle, $chunkSize);
        if ($chunk === false || $chunk === '') {
            break;
        }
        echo $chunk;
        $remaining -= strlen($chunk);
        if (connection_aborted()) {
            break;
        }
    }
    fclose($handle);
}

function app_api_message_fetch_limit($value, $defaultLimit = 150, $maxLimit = 200) {
    $limit = max(1, (int) $value);
    $defaultLimit = max(1, (int) $defaultLimit);
    $maxLimit = max($defaultLimit, (int) $maxLimit);

    if ($limit <= 0) {
        return $defaultLimit;
    }

    return min($maxLimit, $limit);
}

function app_api_users() {
    static $users = null;
    if ($users === null) {
        $users = app_users();
    }

    return $users;
}

function app_build_sent_message_response_row($messageRow, $messageId, $readerEmail, $queryParams, $includeDirectMeta = false) {
    $threadType = $includeDirectMeta ? 'direct' : 'group';
    $canDelete = true;
    $canEdit = normalize_email($messageRow['from'] ?? '') === $readerEmail && !app_message_has_media_attachment($messageRow);
    $payload = app_extract_message_for_reader($messageRow, $readerEmail, $threadType);
    if ($payload !== null) {
        $payload['id'] = $messageId;
        $payload['can_delete'] = $canDelete;
        $payload['can_edit'] = $canEdit;
        if ($includeDirectMeta) {
            $payload['seen_by_peer'] = false;
        }
        return app_append_attachment_fields_to_row($payload, $messageRow, $messageId, $queryParams, $readerEmail);
    }

    $legacyCiphertext = (string) ($messageRow['msg'] ?? '');
    $text = '';
    if ($legacyCiphertext !== '') {
        $text = decrypt_message_value($legacyCiphertext, encryption_secret()) ?? 'پیام رمزگشایی نشد';
    }

    $row = [
        'id' => $messageId,
        'from' => normalize_email($messageRow['from'] ?? ''),
        'time' => isset($messageRow['time']) ? (int) $messageRow['time'] : 0,
        'version' => 'server-v1',
        'text' => $text,
        'can_delete' => $canDelete,
        'can_edit' => $canEdit,
    ];

    if ($includeDirectMeta) {
        $row['seen_by_peer'] = false;
    }

    return app_append_attachment_fields_to_row($row, $messageRow, $messageId, $queryParams, $readerEmail);
}

function app_resolve_reply_to_message_id($messages, $candidateId) {
    $candidateId = normalize_message_id($candidateId);
    if (!is_array($messages) || $candidateId === '') {
        return '';
    }

    return app_find_message_row_by_id($messages, $candidateId) !== null ? $candidateId : '';
}

function app_resolve_reply_to_message_id_for_descriptor($descriptor, $candidateId) {
    $candidateId = normalize_message_id($candidateId);
    if ($candidateId === '') {
        return '';
    }

    return app_message_storage_resolve_reply_to_message_id($descriptor, $candidateId);
}

function app_call_storage_path($chatPair) {
    if (!is_array($chatPair) || count($chatPair) !== 2) {
        return '';
    }

    ensure_directory(APP_STORAGE_DIR . '/calls');
    return APP_STORAGE_DIR . '/calls/' . conversation_storage_key($chatPair[0], $chatPair[1]) . '.json';
}

function app_normalize_call_session_id($value) {
    $value = strtolower(trim((string) $value));
    if ($value === '' || preg_match('/^[a-f0-9]{32}$/', $value) !== 1) {
        return '';
    }

    return $value;
}

function app_validate_call_description($description, $expectedType = '') {
    if (!is_array($description)) {
        return null;
    }

    $type = strtolower(trim((string) ($description['type'] ?? '')));
    $sdp = (string) ($description['sdp'] ?? '');
    if (!in_array($type, ['offer', 'answer'], true)) {
        return null;
    }
    if ($expectedType !== '' && $type !== $expectedType) {
        return null;
    }
    if (trim($sdp) === '' || strlen($sdp) > 120000) {
        return null;
    }

    $sdp = preg_replace("/\r\n|\r|\n/", "\r\n", $sdp);
    if (!is_string($sdp) || $sdp === '') {
        return null;
    }
    if (substr($sdp, -2) !== "\r\n") {
        $sdp .= "\r\n";
    }

    return [
        'type' => $type,
        'sdp' => $sdp,
    ];
}

function app_normalize_call_media_mode($value) {
    $value = strtolower(trim((string) $value));
    if ($value === '') {
        return 'voice_relay';
    }

    return in_array($value, ['voice_relay', 'video_webrtc', 'video_relay', 'special_video'], true) ? $value : '';
}

function app_normalize_call_state($state, $chatPair) {
    if (!is_array($state) || !is_array($chatPair) || count($chatPair) !== 2) {
        return null;
    }

    $participants = [$chatPair[0], $chatPair[1]];
    sort($participants, SORT_STRING);
    $stateParticipants = normalize_email_list($state['participants'] ?? []);
    if ($stateParticipants !== $participants) {
        return null;
    }

    $sessionId = app_normalize_call_session_id($state['session_id'] ?? '');
    $initiator = normalize_email($state['initiator'] ?? '');
    $recipient = normalize_email($state['recipient'] ?? '');
    $status = strtolower(trim((string) ($state['status'] ?? '')));
    $mediaMode = app_normalize_call_media_mode($state['media_mode'] ?? '');
    $offer = app_validate_call_description($state['offer'] ?? null, 'offer');
    $answer = app_validate_call_description($state['answer'] ?? null, 'answer');
    $createdAt = max(0, (int) ($state['created_at'] ?? 0));
    $updatedAt = max($createdAt, (int) ($state['updated_at'] ?? 0));
    $answeredAt = max(0, (int) ($state['answered_at'] ?? 0));
    $endedAt = max(0, (int) ($state['ended_at'] ?? 0));
    $endedBy = normalize_email($state['ended_by'] ?? '');
    $endReason = strtolower(trim((string) ($state['end_reason'] ?? '')));
    $validStatuses = ['ringing', 'active', 'declined', 'ended'];
    $validEndReasons = ['', 'declined', 'hangup', 'missed', 'replaced', 'busy', 'failed'];

    if (
        $sessionId === '' ||
        $initiator === '' ||
        $recipient === '' ||
        $initiator === $recipient ||
        !in_array($initiator, $participants, true) ||
        !in_array($recipient, $participants, true) ||
        !in_array($status, $validStatuses, true) ||
        $mediaMode === '' ||
        $offer === null ||
        $createdAt <= 0 ||
        !in_array($endReason, $validEndReasons, true)
    ) {
        return null;
    }

    if ($status === 'active' && $answer === null) {
        return null;
    }

    $now = time();
    if ($status === 'ringing' && $updatedAt > 0 && ($now - $updatedAt) > 90) {
        $status = 'ended';
        $endReason = 'missed';
        $endedAt = $updatedAt;
        $endedBy = '';
    }

    if (($status === 'declined' || $status === 'ended') && $endedAt === 0) {
        $endedAt = max($updatedAt, $createdAt);
    }

    if (($status === 'declined' || $status === 'ended') && $endedAt > 0 && ($now - $endedAt) > 120) {
        return null;
    }

    return [
        'session_id' => $sessionId,
        'participants' => $participants,
        'initiator' => $initiator,
        'recipient' => $recipient,
        'status' => $status,
        'media_mode' => $mediaMode,
        'offer' => $offer,
        'answer' => $answer,
        'created_at' => $createdAt,
        'updated_at' => $updatedAt,
        'answered_at' => $answeredAt,
        'ended_at' => $endedAt,
        'ended_by' => $endedBy,
        'end_reason' => $endReason,
    ];
}

function app_read_call_state($chatPair) {
    $path = app_call_storage_path($chatPair);
    if ($path === '' || !is_file($path)) {
        return null;
    }

    $rawState = json_read_file($path, []);
    $state = app_normalize_call_state($rawState, $chatPair);
    if ($state === null) {
        @unlink($path);
        return null;
    }

    $rawEncoded = json_encode($rawState, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $stateEncoded = json_encode($state, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($rawEncoded !== $stateEncoded) {
        json_write_file($path, $state);
    }

    return $state;
}

function app_call_public_payload($state) {
    if (!is_array($state)) {
        return null;
    }

    return [
        'session_id' => $state['session_id'],
        'initiator' => $state['initiator'],
        'recipient' => $state['recipient'],
        'status' => $state['status'],
        'media_mode' => $state['media_mode'],
        'offer' => $state['offer'],
        'answer' => $state['answer'],
        'created_at' => $state['created_at'],
        'updated_at' => $state['updated_at'],
        'answered_at' => $state['answered_at'],
        'ended_at' => $state['ended_at'],
        'ended_by' => $state['ended_by'],
        'end_reason' => $state['end_reason'],
    ];
}

function app_incoming_call_cache_path($userEmail) {
    $userEmail = normalize_email($userEmail);
    if ($userEmail === '') {
        return '';
    }

    return APP_STORAGE_DIR . '/cache/incoming-call-' . md5($userEmail) . '.json';
}

function app_build_incoming_call_payload($state, $users = null) {
    if (!is_array($state)) {
        return null;
    }

    $participants = normalize_email_list($state['participants'] ?? []);
    $recipient = normalize_email($state['recipient'] ?? '');
    $initiator = normalize_email($state['initiator'] ?? '');
    if (
        count($participants) !== 2
        || $recipient === ''
        || $initiator === ''
        || ($state['status'] ?? '') !== 'ringing'
    ) {
        return null;
    }

    $emailMap = app_email_name_map_for_emails([$initiator], $users);
    return [
        'session_id' => (string) ($state['session_id'] ?? ''),
        'cid' => build_cid($participants[0], $participants[1]),
        'chat_url' => app_react_chat_url([
            'cid' => build_cid($participants[0], $participants[1]),
            'auto_answer_call' => (string) ($state['session_id'] ?? ''),
        ]),
        'peer_email' => $initiator,
        'peer_name' => $emailMap[$initiator] ?? email_local_part($initiator),
        'updated_at' => max(0, (int) ($state['updated_at'] ?? 0)),
    ];
}

function app_store_incoming_call_cache($userEmail, $callPayload) {
    $userEmail = normalize_email($userEmail);
    $path = app_incoming_call_cache_path($userEmail);
    if ($userEmail === '' || $path === '') {
        return;
    }

    $version = max(1, (int) floor(microtime(true) * 1000));
    $payload = [
        'version' => $version,
        'call' => is_array($callPayload) ? $callPayload : null,
    ];

    json_write_file($path, $payload);
}

function app_clear_incoming_call_cache($userEmail) {
    app_store_incoming_call_cache($userEmail, null);
}

function app_read_incoming_call_cache($userEmail) {
    $userEmail = normalize_email($userEmail);
    $path = app_incoming_call_cache_path($userEmail);
    if ($userEmail === '' || $path === '') {
        return ['version' => 0, 'call' => null];
    }

    $payload = json_read_file($path, []);
    return [
        'version' => max(0, (int) ($payload['version'] ?? 0)),
        'call' => is_array($payload['call'] ?? null) ? $payload['call'] : null,
    ];
}

function app_find_incoming_call_for_user($userEmail, $users = null) {
    $userEmail = normalize_email($userEmail);
    if ($userEmail === '') {
        return null;
    }

    $cached = app_read_incoming_call_cache($userEmail);
    if (is_array($cached['call'] ?? null)) {
        return $cached['call'];
    }

    $callDirectory = APP_STORAGE_DIR . '/calls';
    ensure_directory($callDirectory);
    $bestCall = null;

    foreach (glob($callDirectory . '/*.json') ?: [] as $path) {
        $rawState = json_read_file($path, []);
        $participants = normalize_email_list($rawState['participants'] ?? []);
        if (count($participants) !== 2 || !in_array($userEmail, $participants, true)) {
            continue;
        }

        $state = app_normalize_call_state($rawState, $participants);
        if (
            !is_array($state)
            || $state['status'] !== 'ringing'
            || $state['recipient'] !== $userEmail
        ) {
            continue;
        }

        if ($bestCall !== null && (int) $bestCall['updated_at'] >= (int) $state['updated_at']) {
            continue;
        }

        $bestCall = app_build_incoming_call_payload($state, $users);
    }

    if ($bestCall !== null) {
        app_store_incoming_call_cache($userEmail, $bestCall);
    } else {
        app_clear_incoming_call_cache($userEmail);
    }

    return $bestCall;
}

function app_call_audio_cleanup_stamp_path() {
    return APP_STORAGE_DIR . '/.call-audio-cleanup.json';
}

function app_call_audio_directory_path($sessionId) {
    $sessionId = app_normalize_call_session_id($sessionId);
    if ($sessionId === '') {
        return '';
    }

    ensure_directory(APP_CALL_AUDIO_DIR);
    return APP_CALL_AUDIO_DIR . '/' . $sessionId;
}

function app_call_audio_manifest_path($sessionId) {
    $directory = app_call_audio_directory_path($sessionId);
    return $directory === '' ? '' : ($directory . '/manifest.json');
}

function app_call_audio_chunk_id($value) {
    return app_normalize_upload_token($value);
}

function app_cleanup_call_media_directory($directory) {
    $directory = (string) $directory;
    if ($directory === '' || !is_dir($directory)) {
        return;
    }

    foreach (glob($directory . '/{.[!.]*,..?*,*}', GLOB_BRACE) ?: [] as $path) {
        $basename = basename($path);
        if ($basename === '.' || $basename === '..') {
            continue;
        }

        if (is_file($path)) {
            @unlink($path);
        }
    }

    @rmdir($directory);
}

function app_call_audio_cleanup_session($sessionId) {
    $directory = app_call_audio_directory_path($sessionId);
    app_cleanup_call_media_directory($directory);
}

function app_call_video_cleanup_session($sessionId) {
    $directory = app_call_video_directory_path($sessionId);
    app_cleanup_call_media_directory($directory);
}

function app_cleanup_expired_call_audio_if_due() {
    ensure_directory(APP_CALL_AUDIO_DIR);

    $stampPath = app_call_audio_cleanup_stamp_path();
    $stamp = json_read_file($stampPath, ['last_run' => 0]);
    $lastRun = max(0, (int) ($stamp['last_run'] ?? 0));
    $now = time();
    if (($now - $lastRun) < APP_CALL_MEDIA_CLEANUP_INTERVAL) {
        return;
    }

    $lockHandle = app_acquire_maintenance_lock('call-audio-cleanup');
    if (!is_resource($lockHandle)) {
        return;
    }

    try {
        $stamp = json_read_file($stampPath, ['last_run' => 0]);
        $lastRun = max(0, (int) ($stamp['last_run'] ?? 0));
        $now = time();
        if (($now - $lastRun) < APP_CALL_MEDIA_CLEANUP_INTERVAL) {
            return;
        }

        $ttlCutoff = $now - APP_CALL_AUDIO_TTL_SECONDS;
        foreach (glob(APP_CALL_AUDIO_DIR . '/*') ?: [] as $path) {
            if (!is_dir($path)) {
                continue;
            }

            $modifiedAt = @filemtime($path);
            if ($modifiedAt !== false && $modifiedAt <= $ttlCutoff) {
                app_cleanup_call_media_directory($path);
            }
        }

        json_write_file($stampPath, ['last_run' => $now]);
    } finally {
        app_release_maintenance_lock($lockHandle);
    }
}

function app_call_audio_store_chunk($file, $sessionId, $senderEmail, $durationMs) {
    $sessionId = app_normalize_call_session_id($sessionId);
    $senderEmail = normalize_email($senderEmail);
    $durationMs = max(0, (int) $durationMs);
    if (!is_array($file) || $sessionId === '' || $senderEmail === '') {
        return null;
    }

    $error = (int) ($file['error'] ?? UPLOAD_ERR_NO_FILE);
    if ($error === UPLOAD_ERR_NO_FILE) {
        return null;
    }
    if ($error !== UPLOAD_ERR_OK) {
        throw new RuntimeException('آپلود صدای تماس انجام نشد.');
    }

    $size = max(0, (int) ($file['size'] ?? 0));
    if ($size <= 0 || $size > APP_CALL_AUDIO_MAX_BYTES) {
        throw new RuntimeException('حجم صدای تماس بیشتر از حد مجاز است.');
    }

    if ($durationMs <= 0 || $durationMs > (APP_CALL_AUDIO_MAX_DURATION_SECONDS * 1000)) {
        throw new RuntimeException('مدت صدای تماس معتبر نیست.');
    }

    $tmpName = (string) ($file['tmp_name'] ?? '');
    if ($tmpName === '' || !is_uploaded_file($tmpName)) {
        throw new RuntimeException('فایل صدای تماس معتبر نیست.');
    }

    $allowedTypes = app_allowed_voice_upload_types();
    $mime = app_resolve_uploaded_mime($file, $allowedTypes);
    if ($mime === '') {
        throw new RuntimeException('فرمت صدای تماس پشتیبانی نمی‌شود.');
    }

    $directory = app_call_audio_directory_path($sessionId);
    if ($directory === '') {
        throw new RuntimeException('نشست تماس معتبر نیست.');
    }
    ensure_directory($directory);

    $chunkId = bin2hex(random_bytes(16));
    $ext = $allowedTypes[$mime];
    $path = $directory . '/' . $chunkId . '.' . $ext;
    if (!move_uploaded_file($tmpName, $path)) {
        throw new RuntimeException('ذخیره صدای تماس انجام نشد.');
    }

    @chmod($path, 0600);

    $storedSize = @filesize($path);
    if ($storedSize === false || $storedSize <= 0 || $storedSize > APP_CALL_AUDIO_MAX_BYTES) {
        @unlink($path);
        throw new RuntimeException('ذخیره صدای تماس انجام نشد.');
    }

    $manifestPath = app_call_audio_manifest_path($sessionId);
    $chunkRow = null;
    json_update_file($manifestPath, ['next_seq' => 1, 'chunks' => []], function ($manifest) use ($senderEmail, $mime, $ext, $storedSize, $durationMs, $chunkId, &$chunkRow) {
        $manifest = is_array($manifest) ? $manifest : ['next_seq' => 1, 'chunks' => []];
        $nextSeq = max(1, (int) ($manifest['next_seq'] ?? 1));
        $createdAt = time();
        $chunkRow = [
            'id' => $chunkId,
            'seq' => $nextSeq,
            'from' => $senderEmail,
            'mime' => $mime,
            'ext' => $ext,
            'size' => (int) $storedSize,
            'duration_ms' => $durationMs,
            'created_at' => $createdAt,
        ];
        $chunks = is_array($manifest['chunks'] ?? null) ? $manifest['chunks'] : [];
        $chunks[] = $chunkRow;
        $manifest['chunks'] = array_values(array_filter($chunks, function ($chunk) use ($createdAt) {
            return max(0, (int) ($chunk['created_at'] ?? 0)) >= ($createdAt - APP_CALL_AUDIO_TTL_SECONDS);
        }));
        $manifest['next_seq'] = $nextSeq + 1;
        return $manifest;
    });

    return $chunkRow;
}

function app_call_audio_chunk_stream_path($sessionId, $chunk) {
    $sessionId = app_normalize_call_session_id($sessionId);
    if ($sessionId === '' || !is_array($chunk)) {
        return '';
    }

    $chunkId = app_call_audio_chunk_id($chunk['id'] ?? '');
    $ext = strtolower(trim((string) ($chunk['ext'] ?? '')));
    if ($chunkId === '' || $ext === '') {
        return '';
    }

    return app_call_audio_directory_path($sessionId) . '/' . $chunkId . '.' . $ext;
}

function app_call_audio_chunks_for_reader($chatPair, $sessionId, $readerEmail, $afterSeq, $cidValue) {
    $readerEmail = normalize_email($readerEmail);
    $sessionId = app_normalize_call_session_id($sessionId);
    $afterSeq = max(0, (int) $afterSeq);
    if ($readerEmail === '' || $sessionId === '') {
        return [];
    }

    $callState = app_read_call_state($chatPair);
    if (
        !is_array($callState)
        || $callState['session_id'] !== $sessionId
        || !in_array($readerEmail, $callState['participants'], true)
        || ($callState['media_mode'] ?? 'voice_relay') !== 'voice_relay'
    ) {
        return [];
    }

    $manifestPath = app_call_audio_manifest_path($sessionId);
    $manifest = json_read_file($manifestPath, ['chunks' => []]);
    $chunks = [];
    foreach (($manifest['chunks'] ?? []) as $chunk) {
        if (!is_array($chunk)) {
            continue;
        }
        $seq = max(0, (int) ($chunk['seq'] ?? 0));
        $sender = normalize_email($chunk['from'] ?? '');
        $createdAt = max(0, (int) ($chunk['created_at'] ?? 0));
        if ($seq <= $afterSeq || $sender === '' || $sender === $readerEmail || $createdAt <= 0 || (time() - $createdAt) > APP_CALL_AUDIO_TTL_SECONDS) {
            continue;
        }

        $path = app_call_audio_chunk_stream_path($sessionId, $chunk);
        if ($path === '' || !is_file($path)) {
            continue;
        }

        $chunks[] = [
            'id' => app_call_audio_chunk_id($chunk['id'] ?? ''),
            'seq' => $seq,
            'from' => $sender,
            'mime' => (string) ($chunk['mime'] ?? 'audio/webm'),
            'duration_ms' => max(0, (int) ($chunk['duration_ms'] ?? 0)),
            'stream_url' => app_url('api', [
                'action' => 'call_audio_stream',
                'cid' => $cidValue,
                'session_id' => $sessionId,
                'chunk_id' => app_call_audio_chunk_id($chunk['id'] ?? ''),
            ]),
        ];
    }

    usort($chunks, function ($left, $right) {
        return ((int) ($left['seq'] ?? 0)) <=> ((int) ($right['seq'] ?? 0));
    });

    return $chunks;
}

function app_call_video_cleanup_stamp_path() {
    return APP_STORAGE_DIR . '/.call-video-cleanup.json';
}

function app_call_video_directory_path($sessionId) {
    $sessionId = app_normalize_call_session_id($sessionId);
    if ($sessionId === '') {
        return '';
    }

    ensure_directory(APP_CALL_VIDEO_DIR);
    return APP_CALL_VIDEO_DIR . '/' . $sessionId;
}

function app_call_video_manifest_path($sessionId) {
    $directory = app_call_video_directory_path($sessionId);
    return $directory === '' ? '' : ($directory . '/manifest.json');
}

function app_call_video_chunk_id($value) {
    return app_normalize_upload_token($value);
}

function app_cleanup_expired_call_video_if_due() {
    ensure_directory(APP_CALL_VIDEO_DIR);

    $stampPath = app_call_video_cleanup_stamp_path();
    $stamp = json_read_file($stampPath, ['last_run' => 0]);
    $lastRun = max(0, (int) ($stamp['last_run'] ?? 0));
    $now = time();
    if (($now - $lastRun) < APP_CALL_MEDIA_CLEANUP_INTERVAL) {
        return;
    }

    $lockHandle = app_acquire_maintenance_lock('call-video-cleanup');
    if (!is_resource($lockHandle)) {
        return;
    }

    try {
        $stamp = json_read_file($stampPath, ['last_run' => 0]);
        $lastRun = max(0, (int) ($stamp['last_run'] ?? 0));
        $now = time();
        if (($now - $lastRun) < APP_CALL_MEDIA_CLEANUP_INTERVAL) {
            return;
        }

        $ttlCutoff = $now - APP_CALL_VIDEO_TTL_SECONDS;
        foreach (glob(APP_CALL_VIDEO_DIR . '/*') ?: [] as $path) {
            if (!is_dir($path)) {
                continue;
            }

            $modifiedAt = @filemtime($path);
            if ($modifiedAt !== false && $modifiedAt <= $ttlCutoff) {
                app_cleanup_call_media_directory($path);
            }
        }

        json_write_file($stampPath, ['last_run' => $now]);
    } finally {
        app_release_maintenance_lock($lockHandle);
    }
}

function app_message_poll_file_has_updates($path, $lastTime) {
    $path = (string) $path;
    $lastTime = max(0, (int) $lastTime);

    if ($path === '' || $lastTime <= 0 || !is_file($path)) {
        return true;
    }

    if (function_exists('app_message_storage_descriptor_from_path') && function_exists('app_message_storage_thread_latest_cursor_time')) {
        $descriptor = app_message_storage_descriptor_from_path($path);
        if (is_array($descriptor)) {
            return app_message_storage_thread_latest_cursor_time($descriptor) > $lastTime;
        }
    }

    clearstatcache(false, $path);
    $modifiedAt = @filemtime($path);
    if ($modifiedAt === false) {
        return true;
    }

    return $modifiedAt > $lastTime;
}

function app_call_video_store_chunk($file, $sessionId, $senderEmail, $durationMs) {
    $sessionId = app_normalize_call_session_id($sessionId);
    $senderEmail = normalize_email($senderEmail);
    $durationMs = max(0, (int) $durationMs);
    if (!is_array($file) || $sessionId === '' || $senderEmail === '') {
        return null;
    }

    $error = (int) ($file['error'] ?? UPLOAD_ERR_NO_FILE);
    if ($error === UPLOAD_ERR_NO_FILE) {
        return null;
    }
    if ($error !== UPLOAD_ERR_OK) {
        throw new RuntimeException('آپلود ویدیوی تماس انجام نشد.');
    }

    $size = max(0, (int) ($file['size'] ?? 0));
    if ($size <= 0 || $size > APP_CALL_VIDEO_MAX_BYTES) {
        throw new RuntimeException('حجم ویدیوی تماس بیشتر از حد مجاز است.');
    }

    if ($durationMs <= 0 || $durationMs > (APP_CALL_VIDEO_MAX_DURATION_SECONDS * 1000)) {
        throw new RuntimeException('مدت ویدیوی تماس معتبر نیست.');
    }

    $tmpName = (string) ($file['tmp_name'] ?? '');
    if ($tmpName === '' || !is_uploaded_file($tmpName)) {
        throw new RuntimeException('فایل ویدیوی تماس معتبر نیست.');
    }

    $allowedTypes = app_allowed_video_upload_types();
    $mime = app_resolve_uploaded_mime($file, $allowedTypes);
    if ($mime === '') {
        throw new RuntimeException('فرمت ویدیوی تماس پشتیبانی نمی‌شود.');
    }

    $directory = app_call_video_directory_path($sessionId);
    if ($directory === '') {
        throw new RuntimeException('نشست تماس معتبر نیست.');
    }
    ensure_directory($directory);

    $chunkId = bin2hex(random_bytes(16));
    $ext = $allowedTypes[$mime];
    $path = $directory . '/' . $chunkId . '.' . $ext;
    if (!move_uploaded_file($tmpName, $path)) {
        throw new RuntimeException('ذخیره ویدیوی تماس انجام نشد.');
    }

    @chmod($path, 0600);

    $storedSize = @filesize($path);
    if ($storedSize === false || $storedSize <= 0 || $storedSize > APP_CALL_VIDEO_MAX_BYTES) {
        @unlink($path);
        throw new RuntimeException('ذخیره ویدیوی تماس انجام نشد.');
    }

    $manifestPath = app_call_video_manifest_path($sessionId);
    $chunkRow = null;
    json_update_file($manifestPath, ['next_seq' => 1, 'chunks' => []], function ($manifest) use ($senderEmail, $mime, $ext, $storedSize, $durationMs, $chunkId, &$chunkRow) {
        $manifest = is_array($manifest) ? $manifest : ['next_seq' => 1, 'chunks' => []];
        $nextSeq = max(1, (int) ($manifest['next_seq'] ?? 1));
        $createdAt = time();
        $chunkRow = [
            'id' => $chunkId,
            'seq' => $nextSeq,
            'from' => $senderEmail,
            'mime' => $mime,
            'ext' => $ext,
            'size' => (int) $storedSize,
            'duration_ms' => $durationMs,
            'created_at' => $createdAt,
        ];
        $chunks = is_array($manifest['chunks'] ?? null) ? $manifest['chunks'] : [];
        $chunks[] = $chunkRow;
        $manifest['chunks'] = array_values(array_filter($chunks, function ($chunk) use ($createdAt) {
            return max(0, (int) ($chunk['created_at'] ?? 0)) >= ($createdAt - APP_CALL_VIDEO_TTL_SECONDS);
        }));
        $manifest['next_seq'] = $nextSeq + 1;
        return $manifest;
    });

    return $chunkRow;
}

function app_call_video_chunk_stream_path($sessionId, $chunk) {
    $sessionId = app_normalize_call_session_id($sessionId);
    if ($sessionId === '' || !is_array($chunk)) {
        return '';
    }

    $chunkId = app_call_video_chunk_id($chunk['id'] ?? '');
    $ext = strtolower(trim((string) ($chunk['ext'] ?? '')));
    if ($chunkId === '' || $ext === '') {
        return '';
    }

    return app_call_video_directory_path($sessionId) . '/' . $chunkId . '.' . $ext;
}

function app_call_video_chunks_for_reader($chatPair, $sessionId, $readerEmail, $afterSeq, $cidValue) {
    $readerEmail = normalize_email($readerEmail);
    $sessionId = app_normalize_call_session_id($sessionId);
    $afterSeq = max(0, (int) $afterSeq);
    if ($readerEmail === '' || $sessionId === '') {
        return [];
    }

    $callState = app_read_call_state($chatPair);
    if (
        !is_array($callState)
        || $callState['session_id'] !== $sessionId
        || !in_array($readerEmail, $callState['participants'], true)
        || ($callState['media_mode'] ?? 'voice_relay') !== 'video_relay'
    ) {
        return [];
    }

    $manifestPath = app_call_video_manifest_path($sessionId);
    $manifest = json_read_file($manifestPath, ['chunks' => []]);
    $chunks = [];
    foreach (($manifest['chunks'] ?? []) as $chunk) {
        if (!is_array($chunk)) {
            continue;
        }
        $seq = max(0, (int) ($chunk['seq'] ?? 0));
        $sender = normalize_email($chunk['from'] ?? '');
        $createdAt = max(0, (int) ($chunk['created_at'] ?? 0));
        if ($seq <= $afterSeq || $sender === '' || $sender === $readerEmail || $createdAt <= 0 || (time() - $createdAt) > APP_CALL_VIDEO_TTL_SECONDS) {
            continue;
        }

        $path = app_call_video_chunk_stream_path($sessionId, $chunk);
        if ($path === '' || !is_file($path)) {
            continue;
        }

        $chunks[] = [
            'id' => app_call_video_chunk_id($chunk['id'] ?? ''),
            'seq' => $seq,
            'from' => $sender,
            'mime' => (string) ($chunk['mime'] ?? 'video/webm'),
            'duration_ms' => max(0, (int) ($chunk['duration_ms'] ?? 0)),
            'stream_url' => app_url('api', [
                'action' => 'call_video_stream',
                'cid' => $cidValue,
                'session_id' => $sessionId,
                'chunk_id' => app_call_video_chunk_id($chunk['id'] ?? ''),
            ]),
        ];
    }

    usort($chunks, function ($left, $right) {
        return ((int) ($left['seq'] ?? 0)) <=> ((int) ($right['seq'] ?? 0));
    });

    return $chunks;
}

if ($action === 'store_keys') {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        exit('METHOD');
    }

    verify_csrf_or_abort($_POST['csrf_token'] ?? '');

    $publicKey = app_validate_public_key_jwk(app_json_decode_object($_POST['public_key'] ?? ''));
    $privateKeyBox = app_validate_private_key_box(app_json_decode_object($_POST['private_key_box'] ?? ''));
    if ($publicKey === null || $privateKeyBox === null) {
        http_response_code(400);
        exit('KEYS');
    }

    $status = 'missing';
    try {
        $updatedUser = app_user_storage_update_user($myEmail, function ($user) use ($publicKey, $privateKeyBox, &$status) {
            $status = 'found';
            $existingPublic = app_validate_public_key_jwk($user['public_key'] ?? null);
            $existingBox = app_validate_private_key_box($user['private_key_box'] ?? null);
            if ($existingPublic !== null || $existingBox !== null) {
                if ($existingPublic === $publicKey && $existingBox === $privateKeyBox) {
                    $status = 'ok';
                    return $user;
                }

                $status = 'exists';
                return $user;
            }

            $user['crypto_version'] = 'e2ee-rsa-oaep-aes-gcm-v1';
            $user['public_key'] = $publicKey;
            $user['private_key_box'] = $privateKeyBox;
            $status = 'ok';
            return $user;
        });
        if (!is_array($updatedUser)) {
            $status = 'missing';
        }
    } catch (RuntimeException $exception) {
        http_response_code(503);
        exit('USERS_FILE');
    }

    if ($status === 'missing') {
        http_response_code(404);
        exit('USER');
    }

    if ($status === 'exists') {
        http_response_code(409);
        exit('EXISTS');
    }

    exit('OK');
}

if ($action === 'replace_keys') {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        exit('METHOD');
    }

    verify_csrf_or_abort($_POST['csrf_token'] ?? '');

    $publicKey = app_validate_public_key_jwk(app_json_decode_object($_POST['public_key'] ?? ''));
    $privateKeyBox = app_validate_private_key_box(app_json_decode_object($_POST['private_key_box'] ?? ''));
    if ($publicKey === null || $privateKeyBox === null) {
        http_response_code(400);
        exit('KEYS');
    }

    $updated = false;
    try {
        $updatedUser = app_user_storage_update_user($myEmail, function ($user) use ($publicKey, $privateKeyBox, &$updated) {
            $user['crypto_version'] = 'e2ee-rsa-oaep-aes-gcm-v1';
            $user['public_key'] = $publicKey;
            $user['private_key_box'] = $privateKeyBox;
            $updated = true;
            return $user;
        });
        if (!is_array($updatedUser)) {
            $updated = false;
        }
    } catch (RuntimeException $exception) {
        http_response_code(503);
        exit('USERS_FILE');
    }

    if (!$updated) {
        http_response_code(404);
        exit('USER');
    }

    exit('OK');
}

if ($action === 'verify_password') {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        exit('METHOD');
    }

    verify_csrf_or_abort($_POST['csrf_token'] ?? '');

    $password = (string) ($_POST['password'] ?? '');
    $authHash = app_normalize_client_auth_hash($_POST['auth_hash'] ?? '');
    $verifyBucket = normalize_email($myEmail) . '|' . client_ip_address();
    $user = app_user_record($myEmail);
    if (!is_array($user) || !isset($user['password']) || !is_string($user['password'])) {
        http_response_code(404);
        exit('USER');
    }

    if (rate_limit_is_blocked('verify-password', $verifyBucket, APP_LOGIN_ATTEMPT_LIMIT, APP_LOGIN_ATTEMPT_WINDOW)) {
        http_response_code(429);
        exit('RATE_LIMIT');
    }

    if ($authHash !== '' && app_verify_user_auth_hash($user, $authHash)) {
        rate_limit_clear('verify-password', $verifyBucket);
        exit('OK');
    }

    if ($authHash !== '' && $password === '' && !app_user_has_auth_hash($user)) {
        http_response_code(428);
        exit('AUTH_HASH_REQUIRED');
    }

    if ($password !== '' && password_verify($password, $user['password'])) {
        if (!app_user_has_auth_hash($user)) {
            $hashedAuthValue = app_issue_auth_hash_for_password($password, $myEmail);
            if ($hashedAuthValue !== '') {
                try {
                    app_user_storage_update_user($myEmail, function ($storedUser) use ($hashedAuthValue) {
                        $storedUser['auth_hash'] = $hashedAuthValue;
                        return $storedUser;
                    });
                } catch (Throwable $error) {
                }
            }
        }

        rate_limit_clear('verify-password', $verifyBucket);
        exit('OK');
    }

    rate_limit_record_failure('verify-password', $verifyBucket, APP_LOGIN_ATTEMPT_WINDOW);
    http_response_code(403);
    exit('PASSWORD');
}

if ($action === 'push_subscribe') {
    app_send_json_headers();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        echo json_encode(['ok' => false], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    verify_csrf_or_abort($_POST['csrf_token'] ?? '');
    $subscription = app_json_decode_object($_POST['subscription'] ?? '');
    if (!app_push_subscribe_user($myEmail, $subscription, app_user_agent())) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'SUBSCRIPTION'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    echo json_encode(['ok' => true], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'push_unsubscribe') {
    app_send_json_headers();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        echo json_encode(['ok' => false], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    verify_csrf_or_abort($_POST['csrf_token'] ?? '');
    $subscription = app_json_decode_object($_POST['subscription'] ?? '');
    if (is_array($subscription)) {
        app_push_unsubscribe_user($myEmail, $subscription);
    }

    echo json_encode(['ok' => true], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'push_test_notification') {
    app_send_json_headers();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        echo json_encode(['ok' => false], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    verify_csrf_or_abort($_POST['csrf_token'] ?? '');
    $event = app_push_notification_event(
        'اعلان آزمایشی',
        'این اعلان از مسیر واقعی اعلان‌های Afteru ارسال شد.',
        app_url('settings'),
        'test:' . $myEmail,
        'test'
    );
    $sent = app_push_dispatch_events_to_user($myEmail, [$event], 'high', 'afteru-test');
    if ($sent <= 0) {
        http_response_code(409);
        echo json_encode(['ok' => false, 'error' => 'NO_SUBSCRIPTION'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    echo json_encode(['ok' => true], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'profile_image') {
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        exit('METHOD');
    }

    $targetEmail = normalize_email($_GET['email'] ?? '');
    if ($targetEmail === '') {
        http_response_code(400);
        exit('EMAIL');
    }

    $targetUser = app_user_record($targetEmail);
    $image = is_array($targetUser) ? app_normalize_profile_image($targetUser['profile_image'] ?? null) : null;
    if ($image === null || !app_profile_image_is_available($image)) {
        http_response_code(404);
        exit('IMAGE');
    }

    $path = app_profile_image_path($image);
    if ($path === '' || !is_file($path)) {
        http_response_code(404);
        exit('IMAGE');
    }

    app_send_security_headers();
    app_send_no_cache_headers();
    if (!headers_sent()) {
        header('Content-Type: ' . $image['mime']);
        header('Content-Length: ' . filesize($path));
        // Profile images are versioned by ?v=uploaded_at timestamp; safe to cache.
        // When a user updates their avatar the URL changes, forcing a fresh fetch.
        header('Cache-Control: private, max-age=86400, immutable');
        header('Cross-Origin-Resource-Policy: same-origin');
        header('Content-Disposition: inline');
    }
    readfile($path);
    exit;
}

if ($action === 'site_notice_admin_avatar') {
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        exit('METHOD');
    }

    $path = app_site_notice_admin_avatar_path();
    if ($path === '') {
        http_response_code(404);
        exit('IMAGE');
    }

    $mime = app_site_notice_admin_avatar_mime();
    app_send_security_headers();
    app_send_no_cache_headers();
    if (!headers_sent()) {
        header('Content-Type: ' . ($mime !== '' ? $mime : 'image/jpeg'));
        header('Content-Length: ' . filesize($path));
        header('Cache-Control: private, max-age=86400, immutable');
        header('Cross-Origin-Resource-Policy: same-origin');
        header('Content-Disposition: inline');
    }
    readfile($path);
    exit;
}

if ($action === 'group_avatar') {
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        exit('METHOD');
    }

    $groupId = normalize_group_id($_GET['gid'] ?? '');
    if ($groupId === '') {
        http_response_code(400);
        exit('GROUP');
    }

    $group = app_group_record($groupId);
    if (!is_array($group) || !app_group_has_member($group, $myEmail)) {
        http_response_code(403);
        exit('GROUP');
    }

    $image = app_normalize_group_avatar($group['avatar'] ?? null);
    if ($image === null || !app_group_avatar_is_available($image)) {
        http_response_code(404);
        exit('IMAGE');
    }

    $path = app_group_avatar_path($image);
    if ($path === '' || !is_file($path)) {
        http_response_code(404);
        exit('IMAGE');
    }

    app_send_security_headers();
    app_send_no_cache_headers();
    if (!headers_sent()) {
        header('Content-Type: ' . $image['mime']);
        header('Content-Length: ' . filesize($path));
        header('Cache-Control: private, max-age=86400, immutable');
        header('Cross-Origin-Resource-Policy: same-origin');
        header('Content-Disposition: inline');
    }
    readfile($path);
    exit;
}

if ($action === 'image') {
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        exit('METHOD');
    }

    $messageId = normalize_message_id($_GET['mid'] ?? '');
    if ($messageId === '') {
        http_response_code(400);
        exit('MESSAGE');
    }
    $groupId = normalize_group_id($_GET['gid'] ?? '');
        $downloadRequested = ($_GET['download'] ?? '') === '1';

    if ($groupId !== '') {
        $group = app_group_record($groupId);
        if (!is_array($group) || !app_group_has_member($group, $myEmail)) {
            http_response_code(403);
            exit('DENIED');
        }

        $messageRow = app_message_storage_find_message_row(app_message_storage_group_descriptor($groupId), $messageId);
        $image = is_array($messageRow) ? app_normalize_message_image($messageRow['image'] ?? null) : null;
        if ($image === null || !app_message_image_is_available($image, $myEmail)) {
            http_response_code(404);
            exit('IMAGE');
        }
    } else {
        $chatPair = normalize_chat_pair_from_cid($_GET['cid'] ?? '');
        if ($chatPair === null || !in_array($myEmail, $chatPair, true)) {
            http_response_code(403);
            exit('DENIED');
        }

        if (!app_direct_chat_is_accessible($chatPair, $users)) {
            http_response_code(404);
            exit('CHAT');
        }

        $messageRow = app_message_storage_find_message_row(app_message_storage_direct_descriptor($chatPair), $messageId);
        $image = is_array($messageRow) ? app_normalize_message_image($messageRow['image'] ?? null) : null;
        if ($image === null || !app_message_image_is_available($image, $myEmail)) {
            http_response_code(404);
            exit('IMAGE');
        }
    }

    $path = app_message_image_path($image);
    if ($path === '' || !is_file($path)) {
        http_response_code(404);
        exit('IMAGE');
    }

    app_send_security_headers();
    app_send_no_cache_headers();
    if (!headers_sent()) {
        $downloadName = app_message_image_download_name($image);
        $requestedName = trim((string) ($_GET['name'] ?? ''));
        if ($requestedName !== '' && preg_match('/^[a-z0-9._-]{1,64}$/i', $requestedName) === 1) {
            $downloadName = $requestedName;
        }
        header('Content-Type: ' . $image['mime']);
        header('Content-Length: ' . filesize($path));
        // Images are keyed by unique message ID. The file is auto-deleted after
        // 12 hours server-side; matching browser cache TTL avoids wasted re-fetches
        // when scrolling through a conversation multiple times.
        header('Cache-Control: private, max-age=43200');
        header('Cross-Origin-Resource-Policy: same-origin');
        header('Content-Disposition: ' . ($downloadRequested ? 'attachment' : 'inline') . '; filename="' . $downloadName . '"; filename*=UTF-8\'\'' . rawurlencode($downloadName));
    }
    readfile($path);
    exit;
}

if ($action === 'video') {
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        exit('METHOD');
    }

    $messageId = normalize_message_id($_GET['mid'] ?? '');
    if ($messageId === '') {
        http_response_code(400);
        exit('MESSAGE');
    }
    $groupId = normalize_group_id($_GET['gid'] ?? '');
    $downloadRequested = ($_GET['download'] ?? '') === '1';

    if ($groupId !== '') {
        $group = app_group_record($groupId);
        if (!is_array($group) || !app_group_has_member($group, $myEmail)) {
            http_response_code(403);
            exit('DENIED');
        }

        $messageRow = app_message_storage_find_message_row(app_message_storage_group_descriptor($groupId), $messageId);
        $video = is_array($messageRow) ? app_normalize_message_video($messageRow['video'] ?? null) : null;
        if ($video === null || !app_message_video_is_available($video, $myEmail)) {
            http_response_code(404);
            exit('VIDEO');
        }
    } else {
        $chatPair = normalize_chat_pair_from_cid($_GET['cid'] ?? '');
        if ($chatPair === null || !in_array($myEmail, $chatPair, true)) {
            http_response_code(403);
            exit('DENIED');
        }

        if (!app_direct_chat_is_accessible($chatPair, $users)) {
            http_response_code(404);
            exit('CHAT');
        }

        $messageRow = app_message_storage_find_message_row(app_message_storage_direct_descriptor($chatPair), $messageId);
        $video = is_array($messageRow) ? app_normalize_message_video($messageRow['video'] ?? null) : null;
        if ($video === null || !app_message_video_is_available($video, $myEmail)) {
            http_response_code(404);
            exit('VIDEO');
        }
    }

    $path = app_message_video_path($video);
    if ($path === '' || !is_file($path)) {
        http_response_code(404);
        exit('VIDEO');
    }

    app_send_security_headers();
    app_send_no_cache_headers();
    if (!headers_sent()) {
        $downloadName = app_message_video_download_name($video);
        $requestedName = trim((string) ($_GET['name'] ?? ''));
        if ($requestedName !== '' && preg_match('/^[a-z0-9._-]{1,64}$/i', $requestedName) === 1) {
            $downloadName = $requestedName;
        }
        header('Content-Type: ' . $video['mime']);
        header('Content-Length: ' . filesize($path));
        header('Cache-Control: private, max-age=43200');
        header('Cross-Origin-Resource-Policy: same-origin');
        header('Content-Disposition: ' . ($downloadRequested ? 'attachment' : 'inline') . '; filename="' . $downloadName . '"; filename*=UTF-8\'\'' . rawurlencode($downloadName));
    }
    readfile($path);
    exit;
}

if ($action === 'pdf') {
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        exit('METHOD');
    }

    $messageId = normalize_message_id($_GET['mid'] ?? '');
    if ($messageId === '') {
        http_response_code(400);
        exit('MESSAGE');
    }
    $groupId = normalize_group_id($_GET['gid'] ?? '');
    $downloadRequested = ($_GET['download'] ?? '') === '1';

    if ($groupId !== '') {
        $group = app_group_record($groupId);
        if (!is_array($group) || !app_group_has_member($group, $myEmail)) {
            http_response_code(403);
            exit('DENIED');
        }

        $messageRow = app_message_storage_find_message_row(app_message_storage_group_descriptor($groupId), $messageId);
        $pdf = is_array($messageRow) ? app_normalize_message_pdf($messageRow['pdf'] ?? null) : null;
        if ($pdf === null || !app_message_pdf_is_available($pdf, $myEmail)) {
            http_response_code(404);
            exit('PDF');
        }
    } else {
        $chatPair = normalize_chat_pair_from_cid($_GET['cid'] ?? '');
        if ($chatPair === null || !in_array($myEmail, $chatPair, true)) {
            http_response_code(403);
            exit('DENIED');
        }

        if (!app_direct_chat_is_accessible($chatPair, $users)) {
            http_response_code(404);
            exit('CHAT');
        }

        $messageRow = app_message_storage_find_message_row(app_message_storage_direct_descriptor($chatPair), $messageId);
        $pdf = is_array($messageRow) ? app_normalize_message_pdf($messageRow['pdf'] ?? null) : null;
        if ($pdf === null || !app_message_pdf_is_available($pdf, $myEmail)) {
            http_response_code(404);
            exit('PDF');
        }
    }

    $path = app_message_pdf_path($pdf);
    if ($path === '' || !is_file($path)) {
        http_response_code(404);
        exit('PDF');
    }

    app_send_security_headers();
    app_send_no_cache_headers();
    if (!headers_sent()) {
        $downloadName = app_message_pdf_download_name($pdf);
        $requestedName = trim((string) ($_GET['name'] ?? ''));
        if ($requestedName !== '' && preg_match('/^[a-z0-9._\- ]+\.pdf$/i', $requestedName) === 1) {
            $downloadName = $requestedName;
        }
        header('Content-Type: application/pdf');
        header('Content-Length: ' . filesize($path));
        header('Cache-Control: private, max-age=43200');
        header('Cross-Origin-Resource-Policy: same-origin');
        // Always attachment — PDFs should download, not open inline
        header('Content-Disposition: attachment; filename="' . $downloadName . '"; filename*=UTF-8\'\'' . rawurlencode($downloadName));
    }
    readfile($path);
    exit;
}

if ($action === 'audio') {
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        exit('METHOD');
    }

    $messageId = normalize_message_id($_GET['mid'] ?? '');
    if ($messageId === '') {
        http_response_code(400);
        exit('MESSAGE');
    }
    $groupId = normalize_group_id($_GET['gid'] ?? '');
    $downloadRequested = ($_GET['download'] ?? '') === '1';

    if ($groupId !== '') {
        $group = app_group_record($groupId);
        if (!is_array($group) || !app_group_has_member($group, $myEmail)) {
            http_response_code(403);
            exit('DENIED');
        }

        $messageRow = app_message_storage_find_message_row(app_message_storage_group_descriptor($groupId), $messageId);
        $audio = is_array($messageRow) ? app_normalize_message_audio($messageRow['audio'] ?? null) : null;
        if ($audio === null || !app_message_audio_is_available($audio, $myEmail)) {
            http_response_code(404);
            exit('AUDIO');
        }
    } else {
        $chatPair = normalize_chat_pair_from_cid($_GET['cid'] ?? '');
        if ($chatPair === null || !in_array($myEmail, $chatPair, true)) {
            http_response_code(403);
            exit('DENIED');
        }

        if (!app_direct_chat_is_accessible($chatPair, $users)) {
            http_response_code(404);
            exit('CHAT');
        }

        $messageRow = app_message_storage_find_message_row(app_message_storage_direct_descriptor($chatPair), $messageId);
        $audio = is_array($messageRow) ? app_normalize_message_audio($messageRow['audio'] ?? null) : null;
        if ($audio === null || !app_message_audio_is_available($audio, $myEmail)) {
            http_response_code(404);
            exit('AUDIO');
        }
    }

    $path = app_message_audio_path($audio);
    if ($path === '' || !is_file($path)) {
        http_response_code(404);
        exit('AUDIO');
    }

    $downloadName = app_message_audio_download_name($audio);
    $requestedName = trim((string) ($_GET['name'] ?? ''));
    if ($requestedName !== '' && preg_match('/^[a-z0-9._\- ]+\.(mp3|m4a)$/i', $requestedName) === 1) {
        $downloadName = $requestedName;
    }
    app_stream_media_file(
        $path,
        (string) ($audio['mime'] ?? 'audio/mpeg'),
        'private, max-age=43200',
        ($downloadRequested ? 'attachment' : 'inline') . '; filename="' . $downloadName . '"; filename*=UTF-8\'\'' . rawurlencode($downloadName)
    );
    exit;
}

if ($action === 'voice') {
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        exit('METHOD');
    }

    $messageId = normalize_message_id($_GET['mid'] ?? '');
    if ($messageId === '') {
        http_response_code(400);
        exit('MESSAGE');
    }
    $groupId = normalize_group_id($_GET['gid'] ?? '');

    if ($groupId !== '') {
        $group = app_group_record($groupId);
        if (!is_array($group) || !app_group_has_member($group, $myEmail)) {
            http_response_code(403);
            exit('DENIED');
        }

        $messageRow = app_message_storage_find_message_row(app_message_storage_group_descriptor($groupId), $messageId);
        $voice = is_array($messageRow) ? app_normalize_message_voice($messageRow['voice'] ?? null) : null;
        if ($voice === null || !app_message_voice_is_available($voice, $myEmail)) {
            http_response_code(404);
            exit('VOICE');
        }
    } else {
        $chatPair = normalize_chat_pair_from_cid($_GET['cid'] ?? '');
        if ($chatPair === null || !in_array($myEmail, $chatPair, true)) {
            http_response_code(403);
            exit('DENIED');
        }

        if (!app_direct_chat_is_accessible($chatPair, $users)) {
            http_response_code(404);
            exit('CHAT');
        }

        $messageRow = app_message_storage_find_message_row(app_message_storage_direct_descriptor($chatPair), $messageId);
        $voice = is_array($messageRow) ? app_normalize_message_voice($messageRow['voice'] ?? null) : null;
        if ($voice === null || !app_message_voice_is_available($voice, $myEmail)) {
            http_response_code(404);
            exit('VOICE');
        }
    }

    $path = app_message_voice_path($voice);
    if ($path === '' || !is_file($path)) {
        http_response_code(404);
        exit('VOICE');
    }

    $streamPath = $path;
    $streamMime = (string) ($voice['mime'] ?? 'audio/mp4');

    if ($streamMime !== 'audio/mp4') {
        $cachePath = app_message_voice_stream_cache_path($voice);
        if ($cachePath !== '' && is_file($cachePath) && (int) @filesize($cachePath) > 0) {
            $streamPath = $cachePath;
            $streamMime = 'audio/mp4';
        } elseif ($cachePath !== '') {
            $transcodeLock = app_acquire_ffmpeg_transcode_lock(8000);
            if (is_resource($transcodeLock)) {
                try {
                    if (!is_file($cachePath) || (int) @filesize($cachePath) <= 0) {
                        if (!app_optimize_uploaded_voice($path, $cachePath)) {
                            @unlink($cachePath);
                        }
                    }
                    if (is_file($cachePath) && (int) @filesize($cachePath) > 0) {
                        app_mark_media_file_expiration($cachePath, max(time() + 3600, (int) ($voice['expires_at'] ?? 0)));
                        $streamPath = $cachePath;
                        $streamMime = 'audio/mp4';
                    }
                } finally {
                    app_release_ffmpeg_transcode_lock($transcodeLock);
                }
            }
        }
    }

    app_stream_media_file($streamPath, $streamMime, 'private, max-age=21600', 'inline');
    exit;
}

if ($action === 'send') {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        exit('METHOD');
    }

    verify_csrf_or_abort($_POST['csrf_token'] ?? '');
    $groupId = normalize_group_id($_POST['gid'] ?? '');
    if ($groupId !== '') {
        $group = app_group_record($groupId);
        if (!is_array($group) || !app_group_has_member($group, $myEmail)) {
            http_response_code(403);
            exit('DENIED');
        }

        $descriptor = app_message_storage_group_descriptor($groupId);
        $participants = app_group_member_emails($group);
        $payload = app_validate_message_payload(app_json_decode_object($_POST['payload'] ?? ''), $participants);
        $legacyMessage = null;
        $plaintext = normalize_message($_POST['msg'] ?? '');
        if ($payload === null && $plaintext !== '') {
            $encrypted = encrypt_message_value($plaintext, encryption_secret());
            if ($encrypted === null) {
                http_response_code(500);
                exit('ENCRYPT');
            }

            $legacyMessage = $encrypted;
        }
        $image = null;
        if (isset($_FILES['image']) && (int) ($_FILES['image']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
            try {
                $image = app_store_uploaded_image($_FILES['image'], $participants, $myEmail);
            } catch (RuntimeException $exception) {
                http_response_code(400);
                exit($exception->getMessage());
            }
        }

        $video = null;
        if (isset($_FILES['video']) && (int) ($_FILES['video']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
            if (!app_can_user_upload_video($myEmail)) {
                http_response_code(403);
                exit('ارسال ویدیو برای این حساب فعال نیست.');
            }
            try {
                $video = app_store_uploaded_video($_FILES['video'], $participants, $myEmail);
            } catch (RuntimeException $exception) {
                http_response_code(400);
                exit($exception->getMessage());
            }
        }

        $pdf = null;
        if (isset($_FILES['pdf']) && (int) ($_FILES['pdf']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
            try {
                $pdf = app_store_uploaded_pdf($_FILES['pdf'], $participants, $myEmail);
            } catch (RuntimeException $exception) {
                http_response_code(400);
                exit($exception->getMessage());
            }
        }

        $audio = null;
        if (isset($_FILES['audio']) && (int) ($_FILES['audio']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
            try {
                $audio = app_store_uploaded_audio($_FILES['audio'], $participants, $myEmail);
            } catch (RuntimeException $exception) {
                http_response_code(400);
                exit($exception->getMessage());
            }
        }

        $voice = null;
        if (isset($_FILES['voice']) && (int) ($_FILES['voice']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
            try {
                $voice = app_store_uploaded_voice(
                    $_FILES['voice'],
                    $participants,
                    '',
                    max(0, (int) ($_POST['voice_duration_ms'] ?? 0)),
                    $myEmail
                );
            } catch (RuntimeException $exception) {
                http_response_code(400);
                exit($exception->getMessage());
            }
        }

        if ($voice !== null && ($payload !== null || $legacyMessage !== null || $image !== null || $video !== null || $pdf !== null || $audio !== null)) {
            http_response_code(400);
            exit('پیام صوتی باید بدون متن یا فایل دیگر ارسال شود.');
        }

        if ($payload === null && $legacyMessage === null && $image === null && $video === null && $voice === null && $pdf === null && $audio === null) {
            http_response_code(400);
            exit('PAYLOAD');
        }

        $timestamp = time();
        $messageId = create_message_id();
        $replyToId = app_resolve_reply_to_message_id_for_descriptor($descriptor, $_POST['reply_to_id'] ?? '');
        if ($payload !== null) {
            $storedMessage = [
                'id' => $messageId,
                'from' => $myEmail,
                'version' => $payload['version'],
                'ciphertext' => $payload['ciphertext'],
                'iv' => $payload['iv'],
                'keys' => $payload['keys'],
                'time' => $timestamp,
                'reply_to_id' => $replyToId,
                'image' => $image,
                'video' => $video,
                'voice' => $voice,
                'pdf' => $pdf,
                'audio' => $audio,
            ];
        } else {
            $storedMessage = [
                'id' => $messageId,
                'from' => $myEmail,
                'version' => 'server-v1',
                'msg' => $legacyMessage,
                'time' => $timestamp,
                'reply_to_id' => $replyToId,
                'image' => $image,
                'video' => $video,
                'voice' => $voice,
                'pdf' => $pdf,
                'audio' => $audio,
            ];
        }

        try {
            $storedMessage = app_message_storage_append_message($descriptor, $storedMessage, $messageId);
        } catch (RuntimeException $exception) {
            http_response_code(503);
            exit('MESSAGES');
        }

        try {
            json_update_file(APP_GROUPS_FILE, [], function ($groups) use ($groupId, $timestamp) {
                $groups = is_array($groups) ? $groups : [];
                foreach ($groups as &$group) {
                    if (normalize_group_id($group['id'] ?? '') !== $groupId) {
                        continue;
                    }

                    $group['updated_at'] = $timestamp;
                    return $groups;
                }
                unset($group);

                return $groups;
            });
        } catch (RuntimeException $exception) {
            // The message is already stored in the group thread file; keep delivery successful
            // even if the metadata file is currently protected from unsafe rewrites.
        }

        if (function_exists('app_invalidate_recent_thread_items_cache_for_emails')) {
            app_invalidate_recent_thread_items_cache_for_emails($participants);
        }

        $groupPushEvents = [];
        foreach ($participants as $participantEmail) {
            $participantEmail = normalize_email($participantEmail);
            if ($participantEmail === '' || $participantEmail === $myEmail) {
                continue;
            }

            $groupEvent = function_exists('app_push_group_message_event')
                ? app_push_group_message_event($myEmail, $participantEmail, $group, $storedMessage ?? [], $users)
                : null;
            if (is_array($groupEvent)) {
                $groupPushEvents[$participantEmail] = $groupEvent;
            }
        }

        foreach ($groupPushEvents as $participantEmail => $groupEvent) {
            if (function_exists('app_push_dispatch_events_to_user')) {
                app_push_dispatch_events_to_user($participantEmail, [$groupEvent], 'high', 'group-' . $groupId);
            }
        }

        if (app_send_wants_json_response()) {
            app_send_json_headers();
            echo json_encode([
                'ok' => true,
                'message' => app_build_sent_message_response_row($storedMessage ?? [], $messageId, $myEmail, ['gid' => $groupId]),
            ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            exit;
        }

        exit('OK');
    }

    $chatPair = normalize_chat_pair_from_cid($_POST['cid'] ?? '');
    if ($chatPair === null || !in_array($myEmail, $chatPair, true)) {
        http_response_code(403);
        exit('DENIED');
    }

    if (!app_direct_chat_is_accessible($chatPair, $users)) {
        http_response_code(404);
        exit('CHAT');
    }

    $payload = app_validate_message_payload(app_json_decode_object($_POST['payload'] ?? ''), $chatPair);
    $legacyMessage = null;
    $plaintext = normalize_message($_POST['msg'] ?? '');
    if ($payload === null && $plaintext !== '') {
        $encrypted = encrypt_message_value($plaintext, encryption_secret());
        if ($encrypted === null) {
            http_response_code(500);
            exit('ENCRYPT');
        }

        $legacyMessage = $encrypted;
    }
    $image = null;
    if (isset($_FILES['image']) && (int) ($_FILES['image']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
        try {
            $image = app_store_uploaded_image($_FILES['image'], $chatPair, $myEmail);
        } catch (RuntimeException $exception) {
            http_response_code(400);
            exit($exception->getMessage());
        }
    }

    $video = null;
    if (isset($_FILES['video']) && (int) ($_FILES['video']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
        if (!app_can_user_upload_video($myEmail)) {
            http_response_code(403);
            exit('ارسال ویدیو برای این حساب فعال نیست.');
        }
        try {
            $video = app_store_uploaded_video($_FILES['video'], $chatPair, $myEmail);
        } catch (RuntimeException $exception) {
            http_response_code(400);
            exit($exception->getMessage());
        }
    }

    $pdf = null;
    if (isset($_FILES['pdf']) && (int) ($_FILES['pdf']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
        try {
            $pdf = app_store_uploaded_pdf($_FILES['pdf'], $chatPair, $myEmail);
        } catch (RuntimeException $exception) {
            http_response_code(400);
            exit($exception->getMessage());
        }
    }

    $audio = null;
    if (isset($_FILES['audio']) && (int) ($_FILES['audio']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
        try {
            $audio = app_store_uploaded_audio($_FILES['audio'], $chatPair, $myEmail);
        } catch (RuntimeException $exception) {
            http_response_code(400);
            exit($exception->getMessage());
        }
    }

    $voice = null;
    if (isset($_FILES['voice']) && (int) ($_FILES['voice']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
        try {
            $voice = app_store_uploaded_voice(
                $_FILES['voice'],
                $chatPair,
                $myEmail === $chatPair[0] ? $chatPair[1] : $chatPair[0],
                max(0, (int) ($_POST['voice_duration_ms'] ?? 0)),
                $myEmail
            );
        } catch (RuntimeException $exception) {
            http_response_code(400);
            exit($exception->getMessage());
        }
    }

    if ($voice !== null && ($payload !== null || $legacyMessage !== null || $image !== null || $video !== null || $pdf !== null || $audio !== null)) {
        http_response_code(400);
        exit('پیام صوتی باید بدون متن یا فایل دیگر ارسال شود.');
    }

    if ($payload === null && $legacyMessage === null && $image === null && $video === null && $voice === null && $pdf === null && $audio === null) {
        http_response_code(400);
        exit('PAYLOAD');
    }

    $timestamp = time();
    $messageId = create_message_id();
    $descriptor = app_message_storage_direct_descriptor($chatPair);
    $replyToId = app_resolve_reply_to_message_id_for_descriptor($descriptor, $_POST['reply_to_id'] ?? '');
    if ($payload !== null) {
        $storedMessage = [
            'id' => $messageId,
            'from' => $myEmail,
            'version' => $payload['version'],
            'ciphertext' => $payload['ciphertext'],
            'iv' => $payload['iv'],
            'keys' => $payload['keys'],
            'time' => $timestamp,
            'reply_to_id' => $replyToId,
            'image' => $image,
            'video' => $video,
            'voice' => $voice,
            'pdf' => $pdf,
            'audio' => $audio,
        ];
    } else {
        $storedMessage = [
            'id' => $messageId,
            'from' => $myEmail,
            'version' => 'server-v1',
            'msg' => $legacyMessage,
            'time' => $timestamp,
            'reply_to_id' => $replyToId,
            'image' => $image,
            'video' => $video,
            'voice' => $voice,
            'pdf' => $pdf,
            'audio' => $audio,
        ];
    }

    try {
        $storedMessage = app_message_storage_append_message($descriptor, $storedMessage, $messageId);
    } catch (RuntimeException $exception) {
        http_response_code(503);
        exit('MESSAGES');
    }

    $recentDir = APP_STORAGE_DIR . '/recent/';
    ensure_directory($recentDir);
    $otherEmail = ($myEmail === $chatPair[0]) ? $chatPair[1] : $chatPair[0];

    try {
        foreach ([[$myEmail, $otherEmail], [$otherEmail, $myEmail]] as $recentPair) {
            $recentFile = $recentDir . md5($recentPair[0]) . '.json';
            json_update_file($recentFile, [], function ($recentChats) use ($recentPair) {
                $recentChats = is_array($recentChats) ? $recentChats : [];
                $recentChats = array_values(array_filter($recentChats, function ($email) use ($recentPair) {
                    return normalize_email($email) !== $recentPair[1];
                }));
                array_unshift($recentChats, $recentPair[1]);

                return array_slice($recentChats, 0, 200);
            });
        }
    } catch (RuntimeException $exception) {
        // Keep delivery successful even if ancillary recent-chat ordering could not persist.
    }

    if (function_exists('app_invalidate_recent_thread_items_cache_for_emails')) {
        app_invalidate_recent_thread_items_cache_for_emails($chatPair);
    }

    $directPushEvent = function_exists('app_push_direct_message_event')
        ? app_push_direct_message_event($myEmail, $otherEmail, $storedMessage ?? [], $users)
        : null;
    if (is_array($directPushEvent)) {
        if (function_exists('app_push_dispatch_events_to_user')) {
            app_push_dispatch_events_to_user($otherEmail, [$directPushEvent], 'high', 'direct-' . md5($myEmail . '|' . $otherEmail));
        }
    }

    if (app_send_wants_json_response()) {
        app_send_json_headers();
        echo json_encode([
            'ok' => true,
            'message' => app_build_sent_message_response_row($storedMessage ?? [], $messageId, $myEmail, ['cid' => $_POST['cid'] ?? ''], true),
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    exit('OK');
}

if ($action === 'delete_own_message' || $action === 'delete_message_for_me') {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        exit('METHOD');
    }

    verify_csrf_or_abort($_POST['csrf_token'] ?? '');

    $groupId = normalize_group_id($_POST['gid'] ?? '');
    $chatPair = normalize_chat_pair_from_cid($_POST['cid'] ?? '');
    $messageId = normalize_message_id($_POST['message_id'] ?? '');
    if (($groupId === '' && ($chatPair === null || !in_array($myEmail, $chatPair, true))) || $messageId === '') {
        http_response_code(400);
        exit('REQUEST');
    }

    if ($groupId !== '') {
        $group = app_group_record($groupId);
        if (!is_array($group) || !app_group_has_member($group, $myEmail)) {
            http_response_code(404);
            exit('CHAT');
        }
    } else {
        if (!app_direct_chat_is_accessible($chatPair, $users)) {
            http_response_code(404);
            exit('CHAT');
        }
    }

    $descriptor = $groupId !== ''
        ? app_message_storage_group_descriptor($groupId)
        : app_message_storage_direct_descriptor($chatPair);
    $threadKey = $groupId !== ''
        ? group_thread_read_key($groupId)
        : direct_thread_read_key($chatPair[0], $chatPair[1]);
    $messageRow = app_message_storage_find_message_row($descriptor, $messageId);
    if (!is_array($messageRow)) {
        http_response_code(404);
        exit('MESSAGE');
    }

    if ($threadKey === '') {
        http_response_code(403);
        exit('MESSAGE');
    }

    app_update_chat_visibility($myEmail, $threadKey, function ($visibility) use ($messageId) {
        $visibility = is_array($visibility) ? $visibility : [];
        $hiddenIds = [];
        foreach ((array) ($visibility['hidden_ids'] ?? []) as $hiddenMessageId) {
            $normalizedMessageId = normalize_message_id($hiddenMessageId);
            if ($normalizedMessageId !== '' && !in_array($normalizedMessageId, $hiddenIds, true)) {
                $hiddenIds[] = $normalizedMessageId;
            }
        }

        if (!in_array($messageId, $hiddenIds, true)) {
            $hiddenIds[] = $messageId;
        }

        $visibility['hidden_ids'] = $hiddenIds;
        return $visibility;
    });

    if (function_exists('app_invalidate_recent_thread_items_cache')) {
        app_invalidate_recent_thread_items_cache($myEmail);
    }

    exit('OK');
}

if ($action === 'edit_own_message') {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        exit('METHOD');
    }

    verify_csrf_or_abort($_POST['csrf_token'] ?? '');

    $groupId = normalize_group_id($_POST['gid'] ?? '');
    $chatPair = normalize_chat_pair_from_cid($_POST['cid'] ?? '');
    $messageId = normalize_message_id($_POST['message_id'] ?? '');
    if (($groupId === '' && ($chatPair === null || !in_array($myEmail, $chatPair, true))) || $messageId === '') {
        http_response_code(400);
        exit('REQUEST');
    }

    if ($groupId !== '') {
        $group = app_group_record($groupId);
        if (!is_array($group) || !app_group_has_member($group, $myEmail)) {
            http_response_code(404);
            exit('CHAT');
        }
        $participants = app_group_member_emails($group);
        $descriptor = app_message_storage_group_descriptor($groupId);
    } else {
        if (!app_direct_chat_is_accessible($chatPair, $users)) {
            http_response_code(404);
            exit('CHAT');
        }
        $participants = $chatPair;
        $descriptor = app_message_storage_direct_descriptor($chatPair);
    }

    $payload = app_validate_message_payload(app_json_decode_object($_POST['payload'] ?? ''), $participants);
    $legacyMessage = null;
    if ($payload === null) {
        $plaintext = normalize_message($_POST['msg'] ?? '');
        if ($plaintext === '') {
            http_response_code(400);
            exit('PAYLOAD');
        }

        $encrypted = encrypt_message_value($plaintext, encryption_secret());
        if ($encrypted === null) {
            http_response_code(500);
            exit('ENCRYPT');
        }

        $legacyMessage = $encrypted;
    }

    $updated = false;
    app_message_storage_update_message($descriptor, $messageId, function ($msg) use ($myEmail, $messageId, $payload, $legacyMessage, &$updated) {
        if (!is_array($msg) || normalize_email($msg['from'] ?? '') !== $myEmail || app_message_has_media_attachment($msg)) {
            return $msg;
        }

        if ($payload !== null) {
            $msg['version'] = $payload['version'];
            $msg['ciphertext'] = $payload['ciphertext'];
            $msg['iv'] = $payload['iv'];
            $msg['keys'] = $payload['keys'];
            unset($msg['msg']);
        } else {
            $msg['version'] = 'server-v1';
            $msg['msg'] = $legacyMessage;
            unset($msg['ciphertext'], $msg['iv'], $msg['keys']);
        }

        $msg['edited_at'] = time();
        if (normalize_message_id($msg['id'] ?? '') === '') {
            $msg['id'] = $messageId;
        }
        $updated = true;
        return $msg;
    });

    if (!$updated) {
        http_response_code(404);
        exit('MESSAGE');
    }

    if (function_exists('app_invalidate_recent_thread_items_cache_for_emails')) {
        if ($groupId !== '') {
            app_invalidate_recent_thread_items_cache_for_emails($participants);
        } else {
            app_invalidate_recent_thread_items_cache_for_emails($chatPair);
        }
    }

    exit('OK');
}

if ($action === 'react_message') {
    app_send_json_headers();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        echo json_encode(['ok' => false], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    verify_csrf_or_abort($_POST['csrf_token'] ?? '');

    $groupId = normalize_group_id($_POST['gid'] ?? '');
    $chatPair = normalize_chat_pair_from_cid($_POST['cid'] ?? '');
    $messageId = normalize_message_id($_POST['message_id'] ?? '');
    if (($groupId === '' && ($chatPair === null || !in_array($myEmail, $chatPair, true))) || $messageId === '') {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'REQUEST'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    $queryParams = [];
    $includeDirectMeta = false;
    if ($groupId !== '') {
        $group = app_group_record($groupId);
        if (!is_array($group) || !app_group_has_member($group, $myEmail)) {
            http_response_code(404);
            echo json_encode(['ok' => false, 'error' => 'CHAT'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            exit;
        }

        $descriptor = app_message_storage_group_descriptor($groupId);
        $queryParams = ['gid' => $groupId];
    } else {
        if (!app_direct_chat_is_accessible($chatPair, $users)) {
            http_response_code(404);
            echo json_encode(['ok' => false, 'error' => 'CHAT'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            exit;
        }

        $descriptor = app_message_storage_direct_descriptor($chatPair);
        $queryParams = ['cid' => $_POST['cid'] ?? ''];
        $includeDirectMeta = true;
    }

    $updated = false;
    $updatedMessage = null;
    $emoji = (string) ($_POST['emoji'] ?? '');
    $updatedMessage = app_message_storage_update_message($descriptor, $messageId, function ($msg) use ($myEmail, $messageId, $emoji, &$updated) {
        if (!is_array($msg)) {
            return $msg;
        }

        $msg = app_apply_message_reaction($msg, $myEmail, $emoji);
        if (normalize_message_id($msg['id'] ?? '') === '') {
            $msg['id'] = $messageId;
        }
        $updated = true;
        return $msg;
    });

    if (!$updated || !is_array($updatedMessage)) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'MESSAGE'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    if (function_exists('app_invalidate_recent_thread_items_cache_for_emails')) {
        if ($groupId !== '') {
            app_invalidate_recent_thread_items_cache_for_emails(app_group_member_emails($group));
        } else {
            app_invalidate_recent_thread_items_cache_for_emails($chatPair);
        }
    }

    echo json_encode([
        'ok' => true,
        'message' => app_build_sent_message_response_row($updatedMessage, $messageId, $myEmail, $queryParams, $includeDirectMeta),
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

    exit;
}

if ($action === 'clear_chat_for_me') {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        exit('METHOD');
    }

    verify_csrf_or_abort($_POST['csrf_token'] ?? '');

    $groupId = normalize_group_id($_POST['gid'] ?? '');
    $chatPair = normalize_chat_pair_from_cid($_POST['cid'] ?? '');
    if ($groupId === '' && ($chatPair === null || !in_array($myEmail, $chatPair, true))) {
        http_response_code(400);
        exit('REQUEST');
    }

    if ($groupId !== '') {
        $group = app_group_record($groupId);
        if (!is_array($group) || !app_group_has_member($group, $myEmail)) {
            http_response_code(404);
            exit('CHAT');
        }
        $descriptor = app_message_storage_group_descriptor($groupId);
        $threadKey = group_thread_read_key($groupId);
    } else {
        if (!app_direct_chat_is_accessible($chatPair, $users)) {
            http_response_code(404);
            exit('CHAT');
        }
        $descriptor = app_message_storage_direct_descriptor($chatPair);
        $threadKey = direct_thread_read_key($chatPair[0], $chatPair[1]);
    }

    if ($threadKey === '') {
        http_response_code(400);
        exit('THREAD');
    }

    $latestCursorTime = app_message_storage_thread_latest_cursor_time($descriptor);
    app_update_chat_visibility($myEmail, $threadKey, function ($visibility) use ($latestCursorTime) {
        $visibility = is_array($visibility) ? $visibility : [];
        $visibility['clear_before'] = max((int) ($visibility['clear_before'] ?? 0), $latestCursorTime);
        $visibility['hidden_ids'] = [];
        return $visibility;
    });

    if (function_exists('app_invalidate_recent_thread_items_cache')) {
        app_invalidate_recent_thread_items_cache($myEmail);
    }

    exit('OK');
}

if ($action === 'call_start') {
    app_send_json_headers();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        echo json_encode(['ok' => false]);
        exit;
    }

    verify_csrf_or_abort($_POST['csrf_token'] ?? '');

    $chatPair = normalize_chat_pair_from_cid($_POST['cid'] ?? '');
    if ($chatPair === null || !in_array($myEmail, $chatPair, true)) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'REQUEST']);
        exit;
    }

    if (!app_direct_chat_is_accessible($chatPair, $users)) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'CHAT']);
        exit;
    }

    $offer = app_validate_call_description(app_json_decode_object($_POST['offer'] ?? ''), 'offer');
    $mediaMode = app_normalize_call_media_mode($_POST['media_mode'] ?? '');
    if ($offer === null || $mediaMode === '') {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'OFFER']);
        exit;
    }
    if ($mediaMode === 'special_video' && !in_array($myEmail, app_video_upload_allowed_emails(), true)) {
        http_response_code(403);
        echo json_encode(['ok' => false, 'error' => 'DENIED'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    $path = app_call_storage_path($chatPair);
    $otherEmail = $myEmail === $chatPair[0] ? $chatPair[1] : $chatPair[0];
    $createdCall = null;
    $errorCode = '';

    json_update_file($path, [], function ($storedState) use ($chatPair, $myEmail, $otherEmail, $offer, $mediaMode, &$createdCall, &$errorCode) {
        $normalizedState = app_normalize_call_state($storedState, $chatPair);
        if ($normalizedState !== null && in_array($normalizedState['status'], ['ringing', 'active'], true)) {
            $errorCode = 'BUSY';
            return $normalizedState;
        }

        $timestamp = time();
        $createdCall = [
            'session_id' => bin2hex(random_bytes(16)),
            'participants' => [$chatPair[0], $chatPair[1]],
            'initiator' => $myEmail,
            'recipient' => $otherEmail,
            'status' => 'ringing',
            'media_mode' => $mediaMode,
            'offer' => $offer,
            'answer' => null,
            'created_at' => $timestamp,
            'updated_at' => $timestamp,
            'answered_at' => 0,
            'ended_at' => 0,
            'ended_by' => '',
            'end_reason' => '',
        ];

        return $createdCall;
    });

    if ($errorCode !== '') {
        http_response_code(409);
        echo json_encode(['ok' => false, 'error' => $errorCode], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    $callPushEvent = function_exists('app_push_call_event')
        ? app_push_call_event(
            $myEmail,
            $otherEmail,
            build_cid($chatPair[0], $chatPair[1]),
            (string) ($createdCall['session_id'] ?? ''),
            $mediaMode,
            $users
        )
        : null;
    if (is_array($callPushEvent)) {
        if (function_exists('app_push_dispatch_events_to_user')) {
            app_push_dispatch_events_to_user($otherEmail, [$callPushEvent], 'high', 'call-' . (string) ($createdCall['session_id'] ?? ''));
        }
    }

    if (is_array($createdCall)) {
        app_store_incoming_call_cache($otherEmail, app_build_incoming_call_payload($createdCall, $users));
    }

    echo json_encode([
        'ok' => true,
        'call' => app_call_public_payload($createdCall),
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'call_answer') {
    app_send_json_headers();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        echo json_encode(['ok' => false]);
        exit;
    }

    verify_csrf_or_abort($_POST['csrf_token'] ?? '');

    $chatPair = normalize_chat_pair_from_cid($_POST['cid'] ?? '');
    $sessionId = app_normalize_call_session_id($_POST['session_id'] ?? '');
    $answer = app_validate_call_description(app_json_decode_object($_POST['answer'] ?? ''), 'answer');
    if ($chatPair === null || !in_array($myEmail, $chatPair, true) || $sessionId === '' || $answer === null) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'REQUEST']);
        exit;
    }

    if (!app_direct_chat_is_accessible($chatPair, $users)) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'CHAT']);
        exit;
    }

    $path = app_call_storage_path($chatPair);
    $updatedCall = null;
    $errorCode = '';

    json_update_file($path, [], function ($storedState) use ($chatPair, $myEmail, $sessionId, $answer, &$updatedCall, &$errorCode) {
        $normalizedState = app_normalize_call_state($storedState, $chatPair);
        if ($normalizedState === null || $normalizedState['session_id'] !== $sessionId) {
            $errorCode = 'CALL';
            return $storedState;
        }
        if ($normalizedState['recipient'] !== $myEmail || $normalizedState['status'] !== 'ringing') {
            $errorCode = 'STATE';
            return $normalizedState;
        }

        $timestamp = time();
        $normalizedState['status'] = 'active';
        $normalizedState['answer'] = $answer;
        $normalizedState['answered_at'] = $timestamp;
        $normalizedState['updated_at'] = $timestamp;
        $updatedCall = $normalizedState;
        return $normalizedState;
    });

    if ($errorCode !== '') {
        http_response_code($errorCode === 'CALL' ? 404 : 409);
        echo json_encode(['ok' => false, 'error' => $errorCode], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    if (is_array($updatedCall)) {
        app_clear_incoming_call_cache((string) ($updatedCall['recipient'] ?? ''));
    }

    echo json_encode([
        'ok' => true,
        'call' => app_call_public_payload($updatedCall),
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'call_decline' || $action === 'call_end') {
    app_send_json_headers();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        echo json_encode(['ok' => false]);
        exit;
    }

    verify_csrf_or_abort($_POST['csrf_token'] ?? '');

    $chatPair = normalize_chat_pair_from_cid($_POST['cid'] ?? '');
    $sessionId = app_normalize_call_session_id($_POST['session_id'] ?? '');
    if ($chatPair === null || !in_array($myEmail, $chatPair, true) || $sessionId === '') {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'REQUEST']);
        exit;
    }

    if (!app_direct_chat_is_accessible($chatPair, $users)) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'CHAT']);
        exit;
    }

    $path = app_call_storage_path($chatPair);
    $updatedCall = null;
    $errorCode = '';
    $requestedAction = $action;

    json_update_file($path, [], function ($storedState) use ($chatPair, $myEmail, $sessionId, $requestedAction, &$updatedCall, &$errorCode) {
        $normalizedState = app_normalize_call_state($storedState, $chatPair);
        if ($normalizedState === null || $normalizedState['session_id'] !== $sessionId) {
            $errorCode = 'CALL';
            return $storedState;
        }
        if (!in_array($myEmail, $normalizedState['participants'], true)) {
            $errorCode = 'DENIED';
            return $normalizedState;
        }

        if (in_array($normalizedState['status'], ['declined', 'ended'], true)) {
            $updatedCall = $normalizedState;
            return $normalizedState;
        }

        $timestamp = time();
        $normalizedState['status'] = $requestedAction === 'call_decline' ? 'declined' : 'ended';
        $normalizedState['updated_at'] = $timestamp;
        $normalizedState['ended_at'] = $timestamp;
        $normalizedState['ended_by'] = $myEmail;
        $normalizedState['end_reason'] = $requestedAction === 'call_decline' ? 'declined' : 'hangup';
        $updatedCall = $normalizedState;
        return $normalizedState;
    });

    if ($errorCode !== '') {
        http_response_code($errorCode === 'CALL' ? 404 : 403);
        echo json_encode(['ok' => false, 'error' => $errorCode], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    if (is_array($updatedCall) && in_array($updatedCall['status'] ?? '', ['declined', 'ended'], true)) {
        app_call_audio_cleanup_session($sessionId);
        app_call_video_cleanup_session($sessionId);
        app_clear_incoming_call_cache((string) ($updatedCall['recipient'] ?? ''));
    }

    echo json_encode([
        'ok' => true,
        'call' => app_call_public_payload($updatedCall),
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'call_audio_push') {
    app_send_json_headers();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        echo json_encode(['ok' => false]);
        exit;
    }

    verify_csrf_or_abort($_POST['csrf_token'] ?? '');

    $chatPair = normalize_chat_pair_from_cid($_POST['cid'] ?? '');
    $sessionId = app_normalize_call_session_id($_POST['session_id'] ?? '');
    if ($chatPair === null || !in_array($myEmail, $chatPair, true) || $sessionId === '') {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'REQUEST']);
        exit;
    }

    if (!app_direct_chat_is_accessible($chatPair, $users)) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'CHAT']);
        exit;
    }

    $callState = app_read_call_state($chatPair);
    if (
        !is_array($callState)
        || $callState['session_id'] !== $sessionId
        || $callState['status'] !== 'active'
        || ($callState['media_mode'] ?? 'voice_relay') !== 'voice_relay'
    ) {
        http_response_code(409);
        echo json_encode(['ok' => false, 'error' => 'STATE']);
        exit;
    }

    try {
        $chunk = app_call_audio_store_chunk(
            $_FILES['voice'] ?? null,
            $sessionId,
            $myEmail,
            max(0, (int) ($_POST['voice_duration_ms'] ?? 0))
        );
    } catch (RuntimeException $exception) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => $exception->getMessage()], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    if (!is_array($chunk)) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'VOICE']);
        exit;
    }

    echo json_encode([
        'ok' => true,
        'chunk' => [
            'id' => $chunk['id'],
            'seq' => max(0, (int) ($chunk['seq'] ?? 0)),
        ],
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'call_audio_fetch') {
    app_send_json_headers();
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        echo json_encode(['ok' => false, 'chunks' => []]);
        exit;
    }

    $chatPair = normalize_chat_pair_from_cid($_GET['cid'] ?? '');
    $sessionId = app_normalize_call_session_id($_GET['session_id'] ?? '');
    if ($chatPair === null || !in_array($myEmail, $chatPair, true) || $sessionId === '') {
        http_response_code(400);
        echo json_encode(['ok' => false, 'chunks' => []]);
        exit;
    }

    if (!app_direct_chat_is_accessible($chatPair, $users)) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'chunks' => []]);
        exit;
    }

    $cidValue = trim((string) ($_GET['cid'] ?? ''));
    $chunks = app_call_audio_chunks_for_reader(
        $chatPair,
        $sessionId,
        $myEmail,
        max(0, (int) ($_GET['after_seq'] ?? 0)),
        $cidValue
    );

    echo json_encode([
        'ok' => true,
        'chunks' => $chunks,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'call_audio_stream') {
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        exit('METHOD');
    }

    $chatPair = normalize_chat_pair_from_cid($_GET['cid'] ?? '');
    $sessionId = app_normalize_call_session_id($_GET['session_id'] ?? '');
    $chunkId = app_call_audio_chunk_id($_GET['chunk_id'] ?? '');
    if ($chatPair === null || !in_array($myEmail, $chatPair, true) || $sessionId === '' || $chunkId === '') {
        http_response_code(400);
        exit('REQUEST');
    }

    if (!app_direct_chat_is_accessible($chatPair, $users)) {
        http_response_code(404);
        exit('CHAT');
    }

    $callState = app_read_call_state($chatPair);
    if (
        !is_array($callState)
        || $callState['session_id'] !== $sessionId
        || !in_array($myEmail, $callState['participants'], true)
        || ($callState['media_mode'] ?? 'voice_relay') !== 'voice_relay'
    ) {
        http_response_code(403);
        exit('DENIED');
    }

    $manifestPath = app_call_audio_manifest_path($sessionId);
    $manifest = json_read_file($manifestPath, ['chunks' => []]);
    $targetChunk = null;
    foreach (($manifest['chunks'] ?? []) as $chunk) {
        if (app_call_audio_chunk_id($chunk['id'] ?? '') === $chunkId) {
            $targetChunk = is_array($chunk) ? $chunk : null;
            break;
        }
    }

    if (!is_array($targetChunk)) {
        http_response_code(404);
        exit('VOICE');
    }

    $path = app_call_audio_chunk_stream_path($sessionId, $targetChunk);
    if ($path === '' || !is_file($path)) {
        http_response_code(404);
        exit('VOICE');
    }

    app_send_security_headers();
    app_send_no_cache_headers();
    if (!headers_sent()) {
        header('Content-Type: ' . ((string) ($targetChunk['mime'] ?? 'application/octet-stream')));
        header('Content-Length: ' . filesize($path));
        header('Cache-Control: private, no-store, max-age=0');
        header('Cross-Origin-Resource-Policy: same-origin');
        header('Content-Disposition: inline');
    }
    readfile($path);
    exit;
}

if ($action === 'call_video_push') {
    app_send_json_headers();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        echo json_encode(['ok' => false]);
        exit;
    }

    verify_csrf_or_abort($_POST['csrf_token'] ?? '');

    $chatPair = normalize_chat_pair_from_cid($_POST['cid'] ?? '');
    $sessionId = app_normalize_call_session_id($_POST['session_id'] ?? '');
    if ($chatPair === null || !in_array($myEmail, $chatPair, true) || $sessionId === '') {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'REQUEST']);
        exit;
    }

    if (!app_direct_chat_is_accessible($chatPair, $users)) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'CHAT']);
        exit;
    }

    $callState = app_read_call_state($chatPair);
    if (
        !is_array($callState)
        || $callState['session_id'] !== $sessionId
        || $callState['status'] !== 'active'
        || ($callState['media_mode'] ?? 'voice_relay') !== 'video_relay'
    ) {
        http_response_code(409);
        echo json_encode(['ok' => false, 'error' => 'STATE']);
        exit;
    }

    try {
        $chunk = app_call_video_store_chunk(
            $_FILES['video'] ?? null,
            $sessionId,
            $myEmail,
            max(0, (int) ($_POST['video_duration_ms'] ?? 0))
        );
    } catch (RuntimeException $exception) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => $exception->getMessage()], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    if (!is_array($chunk)) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'VIDEO']);
        exit;
    }

    echo json_encode([
        'ok' => true,
        'chunk' => [
            'id' => $chunk['id'],
            'seq' => max(0, (int) ($chunk['seq'] ?? 0)),
        ],
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'call_video_fetch') {
    app_send_json_headers();
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        echo json_encode(['ok' => false, 'chunks' => []]);
        exit;
    }

    $chatPair = normalize_chat_pair_from_cid($_GET['cid'] ?? '');
    $sessionId = app_normalize_call_session_id($_GET['session_id'] ?? '');
    if ($chatPair === null || !in_array($myEmail, $chatPair, true) || $sessionId === '') {
        http_response_code(400);
        echo json_encode(['ok' => false, 'chunks' => []]);
        exit;
    }

    if (!app_direct_chat_is_accessible($chatPair, $users)) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'chunks' => []]);
        exit;
    }

    $cidValue = trim((string) ($_GET['cid'] ?? ''));
    $chunks = app_call_video_chunks_for_reader(
        $chatPair,
        $sessionId,
        $myEmail,
        max(0, (int) ($_GET['after_seq'] ?? 0)),
        $cidValue
    );

    echo json_encode([
        'ok' => true,
        'chunks' => $chunks,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'call_video_stream') {
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        exit('METHOD');
    }

    $chatPair = normalize_chat_pair_from_cid($_GET['cid'] ?? '');
    $sessionId = app_normalize_call_session_id($_GET['session_id'] ?? '');
    $chunkId = app_call_video_chunk_id($_GET['chunk_id'] ?? '');
    if ($chatPair === null || !in_array($myEmail, $chatPair, true) || $sessionId === '' || $chunkId === '') {
        http_response_code(400);
        exit('REQUEST');
    }

    if (!app_direct_chat_is_accessible($chatPair, $users)) {
        http_response_code(404);
        exit('CHAT');
    }

    $callState = app_read_call_state($chatPair);
    if (
        !is_array($callState)
        || $callState['session_id'] !== $sessionId
        || !in_array($myEmail, $callState['participants'], true)
        || ($callState['media_mode'] ?? 'voice_relay') !== 'video_relay'
    ) {
        http_response_code(403);
        exit('DENIED');
    }

    $manifestPath = app_call_video_manifest_path($sessionId);
    $manifest = json_read_file($manifestPath, ['chunks' => []]);
    $targetChunk = null;
    foreach (($manifest['chunks'] ?? []) as $chunk) {
        if (app_call_video_chunk_id($chunk['id'] ?? '') === $chunkId) {
            $targetChunk = is_array($chunk) ? $chunk : null;
            break;
        }
    }

    if (!is_array($targetChunk)) {
        http_response_code(404);
        exit('VIDEO');
    }

    $path = app_call_video_chunk_stream_path($sessionId, $targetChunk);
    if ($path === '' || !is_file($path)) {
        http_response_code(404);
        exit('VIDEO');
    }

    app_send_security_headers();
    app_send_no_cache_headers();
    if (!headers_sent()) {
        header('Content-Type: ' . ((string) ($targetChunk['mime'] ?? 'application/octet-stream')));
        header('Content-Length: ' . filesize($path));
        header('Cache-Control: private, no-store, max-age=0');
        header('Cross-Origin-Resource-Policy: same-origin');
        header('Content-Disposition: inline');
    }
    readfile($path);
    exit;
}

if ($action === 'mark_voice_played') {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        exit('METHOD');
    }

    verify_csrf_or_abort($_POST['csrf_token'] ?? '');

    $chatPair = normalize_chat_pair_from_cid($_POST['cid'] ?? '');
    $messageId = normalize_message_id($_POST['message_id'] ?? '');
    if ($chatPair === null || !in_array($myEmail, $chatPair, true) || $messageId === '') {
        http_response_code(400);
        exit('REQUEST');
    }

    if (!app_direct_chat_is_accessible($chatPair, $users)) {
        http_response_code(404);
        exit('CHAT');
    }

    $updated = false;
    $voiceRow = null;
    $descriptor = app_message_storage_direct_descriptor($chatPair);
    app_message_storage_update_message($descriptor, $messageId, function ($msg) use ($messageId, $myEmail, &$updated, &$voiceRow) {
        if (!is_array($msg)) {
            return $msg;
        }

        $voice = app_normalize_message_voice($msg['voice'] ?? null);
        if ($voice === null || !app_message_voice_is_recipient($voice, $myEmail)) {
            return $msg;
        }

        $updatedVoice = app_message_voice_mark_played($voice, $myEmail);
        if ($updatedVoice === null) {
            return $msg;
        }

        $msg['voice'] = $updatedVoice;
        if (normalize_message_id($msg['id'] ?? '') === '') {
            $msg['id'] = $messageId;
        }
        $voiceRow = $updatedVoice;
        $updated = true;
        return $msg;
    });

    if (!$updated || $voiceRow === null) {
        http_response_code(404);
        exit('VOICE');
    }

    app_send_json_headers();
    echo json_encode([
        'ok' => true,
        'delete_after' => max(0, (int) ($voiceRow['delete_after'] ?? 0)),
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'fetch') {
    app_send_json_headers();
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        echo json_encode([]);
        exit;
    }

    $includeMeta = (string) ($_GET['include_meta'] ?? '') === '1';
    $peekOnly = (string) ($_GET['peek'] ?? '') === '1';
    $beforeTime = max(0, (int) ($_GET['before'] ?? 0));
    $historyLimit = app_api_message_fetch_limit($_GET['limit'] ?? 150, 150, 200);
    $groupId = normalize_group_id($_GET['gid'] ?? '');
    if ($groupId !== '') {
        $group = app_group_record($groupId);
        if (!is_array($group) || !app_group_has_member($group, $myEmail)) {
            http_response_code(403);
            echo json_encode([]);
            exit;
        }

        $lastTime = isset($_GET['last']) ? max(0, (int) $_GET['last']) : 0;
        $messagePath = app_group_storage_path($groupId);
        $descriptor = app_message_storage_group_descriptor($groupId);
        $threadKey = group_thread_read_key($groupId);
        $visibility = app_chat_visibility_for_thread($myEmail, $threadKey);
        if ($lastTime > 0 && !app_message_poll_file_has_updates($messagePath, $lastTime)) {
            if ($includeMeta) {
                echo json_encode([
                    'ok' => true,
                    'messages' => [],
                ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
                exit;
            }

            echo json_encode([], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            exit;
        }

        $messages = app_message_storage_fetch_thread_messages(
            $descriptor,
            $lastTime,
            $beforeTime > 0 ? 0 : $historyLimit,
            $beforeTime,
            $historyLimit
        );

        $result = [];
        $serverKey = null;
        foreach ($messages as $index => $msg) {
            $messageTime = isset($msg['time']) ? (int) $msg['time'] : 0;
            $messageCursorTime = app_message_cursor_time($msg);
            if ($messageCursorTime <= $lastTime) {
                continue;
            }

            $messageId = app_message_id($msg, $index);
            if (!app_is_message_visible_for_thread($visibility, $messageId, $messageTime)) {
                continue;
            }

            $canDelete = true;
            $canEdit = normalize_email($msg['from'] ?? '') === $myEmail && !app_message_has_media_attachment($msg);
            $payload = app_extract_message_for_reader($msg, $myEmail, 'group');
            if ($payload !== null) {
                $payload['id'] = $messageId;
                $payload['can_delete'] = $canDelete;
                $payload['can_edit'] = $canEdit;
                $result[] = app_append_attachment_fields_to_row($payload, $msg, $messageId, ['gid' => $groupId], $myEmail);
                continue;
            }

            $legacyCiphertext = (string) ($msg['msg'] ?? '');
            if ($legacyCiphertext === '' && !app_message_has_media_attachment($msg)) {
                continue;
            }

            $text = '';
            if ($serverKey === null) {
                $serverKey = encryption_secret();
            }

            if ($legacyCiphertext !== '') {
                $text = decrypt_message_value($legacyCiphertext, $serverKey) ?? 'پیام رمزگشایی نشد';
            }

            $row = [
                'id' => $messageId,
                'from' => normalize_email($msg['from'] ?? ''),
                'time' => $messageTime,
                'version' => 'server-v1',
                'text' => $text,
                'can_delete' => $canDelete,
                'can_edit' => $canEdit,
            ];
            $result[] = app_append_attachment_fields_to_row($row, $msg, $messageId, ['gid' => $groupId], $myEmail);
        }

        $readFile = APP_STORAGE_DIR . '/read/' . md5($myEmail) . '.json';
        $readKey = group_thread_read_key($groupId);
        $latestSeenTime = $lastTime;
        $oldestLoadedCursorTime = 0;
        foreach ($result as $row) {
            $rowCursorTime = max(0, (int) ($row['cursor_time'] ?? ($row['time'] ?? 0)));
            if ($rowCursorTime > $latestSeenTime) {
                $latestSeenTime = $rowCursorTime;
            }
            if ($rowCursorTime > 0 && ($oldestLoadedCursorTime === 0 || $rowCursorTime < $oldestLoadedCursorTime)) {
                $oldestLoadedCursorTime = $rowCursorTime;
            }
        }
        if (!$peekOnly && $readKey !== '' && $latestSeenTime > 0) {
            app_update_thread_read_timestamp($myEmail, $readKey, $latestSeenTime);
        }
        $hasOlder = $oldestLoadedCursorTime > 0
            ? app_message_storage_thread_has_messages_before($descriptor, $oldestLoadedCursorTime)
            : false;

        if ($includeMeta) {
            echo json_encode([
                'ok' => true,
                'messages' => $result,
                'has_older' => $hasOlder,
            ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            exit;
        }

        echo json_encode($result, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    $chatPair = normalize_chat_pair_from_cid($_GET['cid'] ?? '');
    if ($chatPair === null || !in_array($myEmail, $chatPair, true)) {
        http_response_code(403);
        echo json_encode([]);
        exit;
    }

    if (!app_direct_chat_is_accessible($chatPair, $users)) {
        http_response_code(404);
        echo json_encode([]);
        exit;
    }

    $lastTime = isset($_GET['last']) ? max(0, (int) $_GET['last']) : 0;
    $filename = conversation_storage_path($chatPair[0], $chatPair[1]);
    $descriptor = app_message_storage_direct_descriptor($chatPair);
    $threadKey = direct_thread_read_key($chatPair[0], $chatPair[1]);
    $visibility = app_chat_visibility_for_thread($myEmail, $threadKey);
    $otherEmail = $myEmail === $chatPair[0] ? $chatPair[1] : $chatPair[0];
    $peerReadFile = APP_STORAGE_DIR . '/read/' . md5($otherEmail) . '.json';
    $peerReadMap = json_read_file($peerReadFile, []);
    $peerLastRead = max(0, (int) ($peerReadMap[$threadKey] ?? 0));

    if ($lastTime > 0 && !app_message_poll_file_has_updates($filename, $lastTime)) {
        if ($includeMeta) {
            echo json_encode([
                'ok' => true,
                'messages' => [],
                'peer_last_read' => $peerLastRead,
                'current_call' => app_call_public_payload(app_read_call_state($chatPair)),
            ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            exit;
        }

        echo json_encode([], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    $messages = app_message_storage_fetch_thread_messages(
        $descriptor,
        $lastTime,
        $beforeTime > 0 ? 0 : $historyLimit,
        $beforeTime,
        $historyLimit
    );

    $result = [];
    $serverKey = null;
    $voiceSeenMessageIds = [];

    foreach ($messages as $index => $msg) {
        $messageTime = isset($msg['time']) ? (int) $msg['time'] : 0;
        $messageCursorTime = app_message_cursor_time($msg);
        if ($messageCursorTime <= $lastTime) {
            continue;
        }

        $messageId = app_message_id($msg, $index);
        if (!app_is_message_visible_for_thread($visibility, $messageId, $messageTime)) {
            continue;
        }

        $canDelete = true;
        $canEdit = normalize_email($msg['from'] ?? '') === $myEmail && !app_message_has_media_attachment($msg);
        $voice = app_normalize_message_voice($msg['voice'] ?? null);
        if ($voice !== null && app_message_voice_is_recipient($voice, $myEmail) && $voice['recipient_seen_at'] === 0) {
            $voiceSeenMessageIds[] = $messageId;
            $msg['voice'] = app_message_voice_mark_seen($voice, $myEmail);
        }

        $payload = app_extract_message_for_reader($msg, $myEmail, 'direct');
        if ($payload !== null) {
            $payload['id'] = $messageId;
            $payload['can_delete'] = $canDelete;
            $payload['can_edit'] = $canEdit;
            $payload['seen_by_peer'] = normalize_email($msg['from'] ?? '') === $myEmail && $messageTime <= $peerLastRead;
            $result[] = app_append_attachment_fields_to_row($payload, $msg, $messageId, ['cid' => $_GET['cid'] ?? ''], $myEmail);
            continue;
        }

        $legacyCiphertext = (string) ($msg['msg'] ?? '');
        if ($legacyCiphertext === '' && !app_message_has_media_attachment($msg)) {
            continue;
        }

        $text = '';
        if ($serverKey === null) {
            $serverKey = encryption_secret();
        }

        if ($legacyCiphertext !== '') {
            $text = decrypt_message_value($legacyCiphertext, $serverKey) ?? 'پیام رمزگشایی نشد';
        }

        $row = [
            'id' => $messageId,
            'from' => normalize_email($msg['from'] ?? ''),
            'time' => $messageTime,
            'version' => 'server-v1',
            'text' => $text,
            'can_delete' => $canDelete,
            'can_edit' => $canEdit,
            'seen_by_peer' => normalize_email($msg['from'] ?? '') === $myEmail && $messageTime <= $peerLastRead,
        ];
        $result[] = app_append_attachment_fields_to_row($row, $msg, $messageId, ['cid' => $_GET['cid'] ?? ''], $myEmail);
    }

    if (!$peekOnly && !empty($voiceSeenMessageIds)) {
        app_message_storage_mark_voice_seen_many($descriptor, $voiceSeenMessageIds, $myEmail);
    }

    $readFile = APP_STORAGE_DIR . '/read/' . md5($myEmail) . '.json';
    $cidValue = $threadKey;
    $latestSeenTime = $lastTime;
    $oldestLoadedCursorTime = 0;
    foreach ($result as $row) {
        $rowCursorTime = max(0, (int) ($row['cursor_time'] ?? ($row['time'] ?? 0)));
        if ($rowCursorTime > $latestSeenTime) {
            $latestSeenTime = $rowCursorTime;
        }
        if ($rowCursorTime > 0 && ($oldestLoadedCursorTime === 0 || $rowCursorTime < $oldestLoadedCursorTime)) {
            $oldestLoadedCursorTime = $rowCursorTime;
        }
    }
    if (!$peekOnly && $latestSeenTime > 0) {
        app_update_thread_read_timestamp($myEmail, $cidValue, $latestSeenTime);
    }
    $hasOlder = $oldestLoadedCursorTime > 0
        ? app_message_storage_thread_has_messages_before($descriptor, $oldestLoadedCursorTime)
        : false;

    if ($includeMeta) {
        echo json_encode([
            'ok' => true,
            'messages' => $result,
            'peer_last_read' => $peerLastRead,
            'current_call' => app_call_public_payload(app_read_call_state($chatPair)),
            'has_older' => $hasOlder,
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    echo json_encode($result, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'read_state') {
    app_send_json_headers();
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        echo json_encode([]);
        exit;
    }

    $chatPair = normalize_chat_pair_from_cid($_GET['cid'] ?? '');
    if ($chatPair === null || !in_array($myEmail, $chatPair, true)) {
        http_response_code(403);
        echo json_encode([]);
        exit;
    }

    if (!app_direct_chat_is_accessible($chatPair, $users)) {
        http_response_code(404);
        echo json_encode([]);
        exit;
    }

    $threadKey = direct_thread_read_key($chatPair[0], $chatPair[1]);
    $otherEmail = $myEmail === $chatPair[0] ? $chatPair[1] : $chatPair[0];
    $peerReadFile = APP_STORAGE_DIR . '/read/' . md5($otherEmail) . '.json';
    $peerReadMap = json_read_file($peerReadFile, []);
    $currentCall = app_read_call_state($chatPair);

    echo json_encode([
        'peer_last_read' => max(0, (int) ($peerReadMap[$threadKey] ?? 0)),
        'current_call' => app_call_public_payload($currentCall),
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'incoming_calls') {
    app_send_json_headers();
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        echo json_encode(['ok' => false, 'call' => null], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    $clientVersion = max(0, (int) ($_GET['since'] ?? 0));
    $cachedIncomingCall = app_read_incoming_call_cache($myEmail);
    if ($clientVersion > 0 && $clientVersion === (int) ($cachedIncomingCall['version'] ?? 0)) {
        echo json_encode([
            'ok' => true,
            'unchanged' => true,
            'version' => (int) ($cachedIncomingCall['version'] ?? 0),
            'call' => null,
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    $incomingCall = is_array($cachedIncomingCall['call'] ?? null)
        ? $cachedIncomingCall['call']
        : app_find_incoming_call_for_user($myEmail);
    $currentVersion = app_read_incoming_call_cache($myEmail);
    echo json_encode([
        'ok' => true,
        'unchanged' => false,
        'version' => (int) ($currentVersion['version'] ?? 0),
        'call' => $incomingCall,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'react_recent_preview_bootstrap') {
    app_send_json_headers();
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        echo json_encode(['ok' => false], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    $currentUser = app_user_record($myEmail);
    $currentUserDisplayName = normalize_name(is_array($currentUser) ? ($currentUser['name'] ?? '') : '');
    if ($currentUserDisplayName === '') {
        $currentUserDisplayName = email_local_part($myEmail);
    }

    echo json_encode([
        'ok' => true,
        'page_title' => 'صفحه اصلی',
        'recent_threads_api_url' => app_url('api'),
        'current_user_email' => $myEmail,
        'csrf_token' => csrf_token(),
        'settings_url' => app_url('settings'),
        'legacy_home_url' => app_legacy_home_url(),
        'logout_api_url' => app_url('api'),
        'current_user_name' => $currentUserDisplayName,
        'current_user_avatar_url' => app_user_profile_image_url($currentUser),
        'current_user_avatar_initial' => app_avatar_initial($currentUserDisplayName),
        'show_app_download' => !app_is_embedded_app_request() && !app_is_ios_request(),
        'app_download_url' => app_download_url(),
        'notice_admin_chat_url' => app_preview_chat_url(['cid' => build_cid($myEmail, 'admin@afteru.ir')]),
        'site_notice' => [
            'adminAvatarUrl' => app_site_notice_admin_avatar_url(),
            'adminChatUrl' => app_preview_chat_url(['cid' => build_cid($myEmail, 'admin@afteru.ir')]),
            'appDownloadUrl' => app_download_url(),
            'items' => app_site_notice_items(),
            'latestAppUpdateAt' => app_latest_app_update_timestamp(),
            'primaryText' => app_site_notice_primary_text(),
            'showDownload' => !app_is_embedded_app_request() && !app_is_ios_request(),
            'telegramUrl' => 'https://t.me/afteruapp',
            'updatedAt' => app_site_notice_updated_timestamp(),
        ],
        'poll_interval_ms' => 12000,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'react_home_search_user') {
    app_send_json_headers();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        echo json_encode(['ok' => false], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    verify_csrf_or_abort($_POST['csrf_token'] ?? '');
    $searchEmail = normalize_email($_POST['search'] ?? '');
    if ($searchEmail === '') {
        http_response_code(422);
        echo json_encode(['ok' => false, 'error' => 'ایمیل مخاطب را وارد کنید.'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    if ($searchEmail === $myEmail) {
        http_response_code(422);
        echo json_encode(['ok' => false, 'error' => 'برای شروع گفتگو، ایمیل کاربر دیگری را وارد کنید.'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    if (!app_user_exists($searchEmail)) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'هیچ کاربری با این ایمیل یافت نشد.'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    echo json_encode([
        'ok' => true,
        'chat_url' => app_preview_chat_url(['cid' => build_cid($myEmail, $searchEmail)]),
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'react_home_create_group') {
    app_send_json_headers();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        echo json_encode(['ok' => false], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    verify_csrf_or_abort($_POST['csrf_token'] ?? '');

    $groupName = normalize_group_name($_POST['group_name'] ?? '');
    $groupMembers = normalize_email_list(json_decode((string) ($_POST['group_members_json'] ?? '[]'), true));
    $missingUsers = [];

    foreach ($groupMembers as $candidate) {
        if ($candidate === $myEmail) {
            continue;
        }

        if (!app_user_exists($candidate)) {
            $missingUsers[] = $candidate;
        }
    }

    $allMembers = normalize_email_list(array_merge([$myEmail], $groupMembers));
    if ($groupName === '') {
        http_response_code(422);
        echo json_encode(['ok' => false, 'error' => 'نام گروه را وارد کنید.'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    if (count($allMembers) < 2) {
        http_response_code(422);
        echo json_encode(['ok' => false, 'error' => 'حداقل یک عضو دیگر برای گروه وارد کنید.'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    if (!empty($missingUsers)) {
        http_response_code(422);
        echo json_encode([
            'ok' => false,
            'error' => 'این کاربران در سیستم وجود ندارند: ' . implode('، ', $missingUsers),
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    $groupId = create_group_id();
    $timestamp = time();

    try {
        json_update_file(APP_GROUPS_FILE, [], function ($groups) use ($groupId, $groupName, $allMembers, $myEmail, $timestamp) {
            $groups = is_array($groups) ? $groups : [];
            $groups[] = [
                'id' => $groupId,
                'name' => $groupName,
                'members' => $allMembers,
                'admins' => [$myEmail],
                'created_by' => $myEmail,
                'created_at' => $timestamp,
                'updated_at' => $timestamp,
            ];
            return $groups;
        });
    } catch (RuntimeException $exception) {
        http_response_code(500);
        echo json_encode([
            'ok' => false,
            'error' => 'فایل گروه‌ها در وضعیت امنی برای بروزرسانی نیست. لطفاً بکاپ را بررسی کنید.',
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    app_invalidate_recent_thread_items_cache_for_emails($allMembers);
    echo json_encode([
        'ok' => true,
        'chat_url' => app_preview_chat_url(['gid' => $groupId]),
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'react_logout') {
    app_send_json_headers();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        echo json_encode(['ok' => false], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    verify_csrf_or_abort($_POST['csrf_token'] ?? '');
    destroy_session();
    echo json_encode([
        'ok' => true,
        'redirect_url' => app_url('index'),
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'react_chat_preview_bootstrap') {
    app_send_json_headers();
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        echo json_encode(['ok' => false], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    $groupId = normalize_group_id($_GET['gid'] ?? '');
    $chatType = $groupId !== '' ? 'group' : 'direct';
    $emailAvatarMap = [];
    $emailMap = [];
    $threadTitle = '';
    $threadSubtitle = '';
    $threadAvatarUrl = '';
    $threadAvatarInitial = '';
    $chatCid = '';
    $otherEmail = '';
    $otherPublicKey = null;
    $groupMemberKeys = [];
    $currentUser = app_user_record($myEmail);

    if ($chatType === 'group') {
        $group = app_group_record($groupId);
        if (!is_array($group) || !app_group_has_member($group, $myEmail)) {
            http_response_code(404);
            echo json_encode(['ok' => false, 'error' => 'GROUP'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            exit;
        }

        $memberEmails = app_group_member_emails($group);
        foreach ($memberEmails as $memberEmail) {
            if (!app_user_exists($memberEmail)) {
                http_response_code(404);
                echo json_encode(['ok' => false, 'error' => 'MEMBER'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
                exit;
            }
        }

        $emailMap = app_email_name_map_for_emails($memberEmails);
        foreach ($memberEmails as $memberEmail) {
            $memberLabel = $emailMap[$memberEmail] ?? email_local_part($memberEmail);
            $memberUser = app_user_summary_record($memberEmail);
            $emailAvatarMap[$memberEmail] = [
                'url' => app_user_profile_image_url($memberUser),
                'initial' => app_avatar_initial($memberLabel),
            ];
        }
        foreach (app_group_public_key_map($group, $users) as $memberEmail => $memberPublicKey) {
            $groupMemberKeys[$memberEmail] = app_validate_public_key_jwk($memberPublicKey);
        }

        $threadTitle = (string) ($group['name'] ?? 'Group');
        $threadSubtitle = 'گفت‌وگوی گروهی';
        $threadAvatarUrl = app_group_avatar_url($group);
        $threadAvatarInitial = app_avatar_initial($threadTitle, 'گ');
    } else {
        $chatPair = normalize_chat_pair_from_cid($_GET['cid'] ?? '');
        if ($chatPair === null) {
            http_response_code(404);
            echo json_encode(['ok' => false, 'error' => 'CHAT'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            exit;
        }

        [$userOne, $userTwo] = $chatPair;
        $otherEmail = $myEmail === $userOne ? $userTwo : ($myEmail === $userTwo ? $userOne : '');
        if ($otherEmail === '' || !app_direct_chat_is_accessible($chatPair)) {
            http_response_code(404);
            echo json_encode(['ok' => false, 'error' => 'CHAT'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            exit;
        }

        $emailMap = app_email_name_map_for_emails([$userOne, $userTwo]);
        foreach ([$userOne, $userTwo] as $participantEmail) {
            $participantLabel = $emailMap[$participantEmail] ?? email_local_part($participantEmail);
            $participantUser = app_user_summary_record($participantEmail);
            $emailAvatarMap[$participantEmail] = [
                'url' => app_user_profile_image_url($participantUser),
                'initial' => app_avatar_initial($participantLabel),
            ];
        }

        $threadTitle = $emailMap[$otherEmail] ?? email_local_part($otherEmail);
        $threadSubtitle = 'گفت‌وگوی خصوصی';
        $threadAvatarUrl = app_user_profile_image_url(app_user_summary_record($otherEmail));
        $threadAvatarInitial = app_avatar_initial($threadTitle);
        $chatCid = build_cid($userOne, $userTwo);
        $otherUser = app_user_record($otherEmail, $users);
        $otherPublicKey = is_array($otherUser) ? app_validate_public_key_jwk($otherUser['public_key'] ?? null) : null;
    }

    echo json_encode([
        'ok' => true,
        'page_title' => $threadTitle,
        'chat_fetch_api_url' => app_url('api'),
        'poll_interval_ms' => 8000,
        'thread_type' => $chatType,
        'thread_title' => $threadTitle,
        'thread_subtitle' => $threadSubtitle,
        'thread_avatar_url' => $threadAvatarUrl,
        'thread_avatar_initial' => $threadAvatarInitial,
        'cid' => $chatCid,
        'gid' => $groupId,
        'my_email' => $myEmail,
        'api_url' => app_url('api'),
        'csrf_token' => csrf_token(),
        'email_name_map' => $emailMap,
        'email_avatar_map' => $emailAvatarMap,
        'other_email' => $otherEmail,
        'other_public_key' => $otherPublicKey,
        'group_member_keys' => $groupMemberKeys,
        'upload_limits' => [
            'image_max_bytes' => app_effective_image_upload_max_bytes($myEmail),
            'image_max_label' => app_format_upload_limit_label(app_effective_image_upload_max_bytes($myEmail)),
            'enable_video_uploads' => app_can_user_upload_video($myEmail),
            'video_max_bytes' => app_effective_video_upload_max_bytes($myEmail),
            'video_max_label' => app_format_upload_limit_label(app_effective_video_upload_max_bytes($myEmail)),
            'audio_max_bytes' => APP_AUDIO_UPLOAD_MAX_BYTES,
            'audio_max_label' => app_format_upload_limit_label(APP_AUDIO_UPLOAD_MAX_BYTES),
            'pdf_max_bytes' => APP_PDF_UPLOAD_MAX_BYTES,
            'pdf_max_label' => app_format_upload_limit_label(APP_PDF_UPLOAD_MAX_BYTES),
            'enable_voice_messages' => true,
            'voice_max_bytes' => APP_VOICE_UPLOAD_MAX_BYTES,
            'voice_max_duration_seconds' => APP_VOICE_MAX_DURATION_SECONDS,
            'voice_recording_bits_per_second' => APP_VOICE_RECORDING_BITS_PER_SECOND,
            'call_audio_max_bytes' => APP_CALL_AUDIO_MAX_BYTES,
            'call_audio_max_duration_seconds' => APP_CALL_AUDIO_MAX_DURATION_SECONDS,
            'call_video_max_bytes' => APP_CALL_VIDEO_MAX_BYTES,
            'call_video_max_duration_seconds' => APP_CALL_VIDEO_MAX_DURATION_SECONDS,
            'media_retention_hours' => app_effective_media_retention_hours($myEmail),
        ],
        'site_notice' => [
            'adminAvatarUrl' => app_site_notice_admin_avatar_url(),
            'adminChatUrl' => app_preview_chat_url(['cid' => build_cid($myEmail, 'admin@afteru.ir')]),
            'appDownloadUrl' => app_download_url(),
            'items' => app_site_notice_items(),
            'latestAppUpdateAt' => app_latest_app_update_timestamp(),
            'primaryText' => app_site_notice_primary_text(),
            'showDownload' => !app_is_embedded_app_request() && !app_is_ios_request(),
            'telegramUrl' => 'https://t.me/afteruapp',
            'updatedAt' => app_site_notice_updated_timestamp(),
        ],
        'current_user_crypto' => [
            'email' => $myEmail,
            'cryptoVersion' => is_array($currentUser) ? ($currentUser['crypto_version'] ?? null) : null,
            'publicKey' => is_array($currentUser) ? ($currentUser['public_key'] ?? null) : null,
            'privateKeyBox' => is_array($currentUser) ? ($currentUser['private_key_box'] ?? null) : null,
        ],
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'message_notifications') {
    app_send_json_headers();
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        echo json_encode(['ok' => false, 'threads' => []], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    $clientVersion = max(0, (int) ($_GET['since'] ?? 0));
    $currentVersion = function_exists('app_recent_thread_items_current_version')
        ? app_recent_thread_items_current_version($myEmail)
        : 0;
    if ($clientVersion > 0 && $currentVersion > 0 && $clientVersion === $currentVersion) {
        echo json_encode([
            'ok' => true,
            'unchanged' => true,
            'version' => $currentVersion,
            'threads' => [],
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    $threads = app_recent_thread_items_for_user($myEmail);
    if (function_exists('app_recent_thread_items_current_version')) {
        $currentVersion = app_recent_thread_items_current_version($myEmail);
    }
    $result = [];

    foreach ($threads as $thread) {
        if (!is_array($thread)) {
            continue;
        }

        $result[] = [
            'thread_id' => (string) ($thread['thread_id'] ?? ''),
            'type' => (string) ($thread['type'] ?? ''),
            'label' => (string) ($thread['label'] ?? ''),
            'url' => (string) ($thread['url'] ?? ''),
            'avatar_url' => (string) ($thread['avatar_url'] ?? ''),
            'avatar_initial' => (string) ($thread['avatar_initial'] ?? ''),
            'unread' => max(0, (int) ($thread['unread'] ?? 0)),
            'updated_at' => max(0, (int) ($thread['updated_at'] ?? 0)),
            'latest_unread_at' => max(0, (int) ($thread['latest_unread_at'] ?? 0)),
            'latest_reaction_at' => max(0, (int) ($thread['latest_reaction_at'] ?? 0)),
            'has_unseen_reaction' => !empty($thread['has_unseen_reaction']),
            'notification_sender_label' => (string) ($thread['notification_sender_label'] ?? ''),
            'notification_preview' => (string) ($thread['notification_preview'] ?? 'پیام جدید'),
        ];
    }

    echo json_encode([
        'ok' => true,
        'unchanged' => false,
        'version' => $currentVersion,
        'threads' => $result,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'recent_threads') {
    app_send_json_headers();
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        echo json_encode(['ok' => false, 'threads' => []], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    $clientVersion = max(0, (int) ($_GET['since'] ?? 0));
    $limit = max(1, min(50, (int) ($_GET['limit'] ?? 10)));
    $offset = max(0, (int) ($_GET['offset'] ?? 0));
    $currentVersion = function_exists('app_recent_thread_items_current_version')
        ? app_recent_thread_items_current_version($myEmail)
        : 0;
    if ($offset === 0 && $clientVersion > 0 && $currentVersion > 0 && $clientVersion === $currentVersion) {
        echo json_encode([
            'ok' => true,
            'unchanged' => true,
            'version' => $currentVersion,
            'threads' => [],
            'has_more' => false,
            'limit' => $limit,
            'offset' => $offset,
            'total' => 0,
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    $pagedThreads = function_exists('app_recent_thread_items_for_user_page')
        ? app_recent_thread_items_for_user_page($myEmail, $limit, $offset)
        : [
            'items' => array_slice(app_recent_thread_items_for_user($myEmail), $offset, $limit),
            'total' => count(app_recent_thread_items_for_user($myEmail)),
        ];
    if (function_exists('app_recent_thread_items_current_version')) {
        $currentVersion = app_recent_thread_items_current_version($myEmail);
    }
    $threads = is_array($pagedThreads['items'] ?? null) ? $pagedThreads['items'] : [];
    $totalThreads = max(0, (int) ($pagedThreads['total'] ?? count($threads)));
    $result = [];

    foreach ($threads as $thread) {
        if (!is_array($thread)) {
            continue;
        }

        $result[] = [
            'thread_id' => (string) ($thread['thread_id'] ?? ''),
            'type' => (string) ($thread['type'] ?? ''),
            'label' => (string) ($thread['label'] ?? ''),
            'url' => (string) ($thread['url'] ?? ''),
            'avatar_url' => (string) ($thread['avatar_url'] ?? ''),
            'avatar_initial' => (string) ($thread['avatar_initial'] ?? ''),
            'unread' => max(0, (int) ($thread['unread'] ?? 0)),
            'updated_at' => max(0, (int) ($thread['updated_at'] ?? 0)),
            'latest_unread_at' => max(0, (int) ($thread['latest_unread_at'] ?? 0)),
            'latest_reaction_at' => max(0, (int) ($thread['latest_reaction_at'] ?? 0)),
            'has_unseen_reaction' => !empty($thread['has_unseen_reaction']),
            'notification_sender_label' => (string) ($thread['notification_sender_label'] ?? ''),
            'notification_preview' => (string) ($thread['notification_preview'] ?? 'پیام جدید'),
        ];
    }

    echo json_encode([
        'ok' => true,
        'unchanged' => false,
        'version' => $currentVersion,
        'threads' => $result,
        'has_more' => ($offset + count($result)) < $totalThreads,
        'limit' => $limit,
        'offset' => $offset,
        'total' => $totalThreads,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'admin_user_directory') {
    app_send_json_headers();
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        echo json_encode(['ok' => false, 'users' => []], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    if (!app_can_access_settings_admin_panel($myEmail)) {
        http_response_code(403);
        echo json_encode(['ok' => false, 'error' => 'DENIED', 'users' => []], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    $directory = app_admin_user_directory_page(
        $myEmail,
        null,
        (string) ($_GET['q'] ?? ''),
        max(1, (int) ($_GET['page'] ?? 1)),
        10
    );

    echo json_encode([
        'ok' => true,
        'users' => $directory['users'] ?? [],
        'pagination' => $directory['pagination'] ?? [
            'page' => 1,
            'per_page' => 10,
            'total' => 0,
            'total_pages' => 1,
            'query' => '',
        ],
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'admin_video_upload_allowlist') {
    app_send_json_headers();
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        echo json_encode(['ok' => false, 'entries' => []], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    if (!app_can_access_settings_admin_panel($myEmail)) {
        http_response_code(403);
        echo json_encode(['ok' => false, 'error' => 'DENIED', 'entries' => []], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    $directory = app_admin_managed_email_entries_page(
        $myEmail,
        app_video_upload_allowed_email_entries(),
        (string) ($_GET['q'] ?? ''),
        max(1, (int) ($_GET['page'] ?? 1)),
        5
    );

    echo json_encode([
        'ok' => true,
        'entries' => $directory['entries'] ?? [],
        'pagination' => $directory['pagination'] ?? [
            'page' => 1,
            'per_page' => 5,
            'total' => 0,
            'total_pages' => 1,
            'query' => '',
        ],
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'search') {
    app_send_json_headers();
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        echo json_encode([]);
        exit;
    }

    $q = normalize_email($_GET['q'] ?? '');
    $result = [];
    if ($q !== '' && $q !== $myEmail && app_user_exists($q)) {
        $result[] = $q;
    }

    echo json_encode($result, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

http_response_code(400);
exit('ACTION');
