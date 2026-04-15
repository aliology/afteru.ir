<?php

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

function app_message_storage_thread_path($descriptor) {
    $descriptor = is_array($descriptor) ? $descriptor : null;
    if (!is_array($descriptor)) {
        return '';
    }

    if (($descriptor['thread_type'] ?? '') === 'group') {
        return app_group_storage_path($descriptor['group_id'] ?? '');
    }

    $directKey = preg_replace('/[^a-z0-9]/i', '', (string) ($descriptor['direct_key'] ?? ''));
    if ($directKey === '') {
        return '';
    }

    return APP_STORAGE_DIR . '/messages/' . $directKey . '.json';
}

function app_message_storage_meta_dir() {
    return APP_STORAGE_DIR . '/cache/message-meta';
}

function app_message_storage_meta_path($descriptor) {
    $path = app_message_storage_thread_path($descriptor);
    if ($path === '') {
        return '';
    }

    ensure_directory(app_message_storage_meta_dir());
    return app_message_storage_meta_dir() . '/' . md5($path) . '.json';
}

function app_message_storage_read_meta($descriptor) {
    $metaPath = app_message_storage_meta_path($descriptor);
    if ($metaPath === '' || !is_file($metaPath)) {
        return [];
    }

    $payload = json_read_file($metaPath, []);
    return is_array($payload) ? $payload : [];
}

function app_message_storage_write_meta($descriptor, $payload) {
    $metaPath = app_message_storage_meta_path($descriptor);
    if ($metaPath === '') {
        return false;
    }

    json_write_file($metaPath, is_array($payload) ? $payload : []);
    return true;
}

function app_message_storage_delete_meta($descriptor) {
    $metaPath = app_message_storage_meta_path($descriptor);
    if ($metaPath !== '' && is_file($metaPath)) {
        @unlink($metaPath);
    }
}

function app_message_storage_cached_latest_cursor_time($descriptor) {
    $payload = app_message_storage_read_meta($descriptor);
    return max(0, (int) ($payload['latest_cursor_time'] ?? 0));
}

function app_message_storage_store_latest_cursor_time($descriptor, $latestCursorTime) {
    $latestCursorTime = max(0, (int) $latestCursorTime);
    $path = app_message_storage_thread_path($descriptor);
    if ($path === '') {
        return 0;
    }

    $meta = [
        'latest_cursor_time' => $latestCursorTime,
        'path' => $path,
        'updated_at' => time(),
    ];

    // Store direct thread participants so the retention cleanup can identify exempt threads
    // even when messages are server-v1 format (which only records the sender, not the recipient).
    $userOne = normalize_email($descriptor['direct_user_one'] ?? '');
    $userTwo = normalize_email($descriptor['direct_user_two'] ?? '');
    if ($userOne !== '' && $userTwo !== '') {
        $users = [$userOne, $userTwo];
        sort($users, SORT_STRING);
        $meta['direct_users'] = $users;
    } else {
        // Preserve any direct_users already stored in metadata when we don't have
        // the full participant list from the current descriptor (e.g. path-derived descriptors).
        $existingMeta = app_message_storage_read_meta($descriptor);
        if (!empty($existingMeta['direct_users']) && is_array($existingMeta['direct_users'])) {
            $meta['direct_users'] = $existingMeta['direct_users'];
        }
    }

    app_message_storage_write_meta($descriptor, $meta);

    return $latestCursorTime;
}

function app_message_storage_refresh_latest_cursor_time($descriptor) {
    $descriptor = is_array($descriptor) ? $descriptor : null;
    if (!is_array($descriptor)) {
        return 0;
    }

    $path = app_message_storage_thread_path($descriptor);
    if ($path === '' || !is_file($path)) {
        app_message_storage_delete_meta($descriptor);
        return 0;
    }

    $latestCursorTime = 0;
    app_message_storage_stream_thread_rows_from_path($path, function ($messageRow) use (&$latestCursorTime) {
        $messageCursorTime = app_message_cursor_time($messageRow);
        if ($messageCursorTime > $latestCursorTime) {
            $latestCursorTime = $messageCursorTime;
        }
        return true;
    });

    app_message_storage_store_latest_cursor_time($descriptor, $latestCursorTime);
    return $latestCursorTime;
}

function app_message_storage_stream_thread_rows_from_path($path, callable $consumer) {
    $path = (string) $path;
    if ($path === '' || !is_file($path)) {
        return true;
    }

    $handle = @fopen($path, 'rb');
    if ($handle === false) {
        return false;
    }

    $startedArray = false;
    $inObject = false;
    $braceDepth = 0;
    $inString = false;
    $isEscaped = false;
    $objectBuffer = '';

    try {
        while (!feof($handle)) {
            $chunk = fread($handle, 65536);
            if (!is_string($chunk) || $chunk === '') {
                continue;
            }

            $chunkLength = strlen($chunk);
            for ($index = 0; $index < $chunkLength; $index += 1) {
                $char = $chunk[$index];

                if (!$startedArray) {
                    if ($char === '[') {
                        $startedArray = true;
                    }
                    continue;
                }

                if (!$inObject) {
                    if ($char === '{') {
                        $inObject = true;
                        $braceDepth = 1;
                        $inString = false;
                        $isEscaped = false;
                        $objectBuffer = '{';
                    }
                    continue;
                }

                $objectBuffer .= $char;

                if ($inString) {
                    if ($isEscaped) {
                        $isEscaped = false;
                    } elseif ($char === '\\') {
                        $isEscaped = true;
                    } elseif ($char === '"') {
                        $inString = false;
                    }
                    continue;
                }

                if ($char === '"') {
                    $inString = true;
                    continue;
                }

                if ($char === '{') {
                    $braceDepth += 1;
                    continue;
                }

                if ($char !== '}') {
                    continue;
                }

                $braceDepth -= 1;
                if ($braceDepth > 0) {
                    continue;
                }

                $messageRow = json_decode($objectBuffer, true);
                $objectBuffer = '';
                $inObject = false;
                if (!is_array($messageRow)) {
                    continue;
                }

                if ($consumer($messageRow) === false) {
                    return true;
                }
            }
        }
    } finally {
        fclose($handle);
    }

    return true;
}

function app_message_storage_thread_rows_from_path($path) {
    $rows = [];
    app_message_storage_stream_thread_rows_from_path($path, function ($messageRow) use (&$rows) {
        $rows[] = $messageRow;
        return true;
    });
    return $rows;
}

function app_message_storage_json_thread_rows($descriptor) {
    $path = app_message_storage_thread_path($descriptor);
    if ($path === '') {
        return [];
    }

    return app_message_storage_thread_rows_from_path($path);
}

function app_message_storage_fetch_thread_messages($descriptor, $lastTime = 0, $initialLimit = 0, $beforeTime = 0, $historyLimit = 0) {
    $path = app_message_storage_thread_path($descriptor);
    $lastTime = max(0, (int) $lastTime);
    $initialLimit = max(0, (int) $initialLimit);
    $beforeTime = max(0, (int) $beforeTime);
    $historyLimit = max(0, (int) $historyLimit);
    if ($path === '') {
        return [];
    }

    $messages = [];
    app_message_storage_stream_thread_rows_from_path($path, function ($messageRow) use (&$messages, $lastTime, $initialLimit, $beforeTime, $historyLimit) {
        if ($lastTime > 0) {
            if (app_message_cursor_time($messageRow) > $lastTime) {
                $messages[] = $messageRow;
            }
            return true;
        }

        if ($beforeTime > 0) {
            if (app_message_cursor_time($messageRow) < $beforeTime) {
                $messages[] = $messageRow;
                if ($historyLimit > 0 && count($messages) > $historyLimit) {
                    array_shift($messages);
                }
            }
            return true;
        }

        $messages[] = $messageRow;
        if ($initialLimit > 0 && count($messages) > $initialLimit) {
            array_shift($messages);
        }
        return true;
    });

    return is_array($messages) ? $messages : [];
}

function app_message_storage_find_message_row($descriptor, $messageId) {
    $path = app_message_storage_thread_path($descriptor);
    $messageId = normalize_message_id($messageId);
    if ($path === '' || $messageId === '') {
        return null;
    }

    $matchedRow = null;
    app_message_storage_stream_thread_rows_from_path($path, function ($messageRow) use ($messageId, &$matchedRow) {
        if (app_message_id($messageRow) !== $messageId) {
            return true;
        }

        $matchedRow = $messageRow;
        return false;
    });

    return is_array($matchedRow) ? $matchedRow : null;
}

function app_message_storage_message_exists($descriptor, $messageId) {
    return is_array(app_message_storage_find_message_row($descriptor, $messageId));
}

function app_message_storage_thread_has_updates($descriptor, $lastTime) {
    $lastTime = max(0, (int) $lastTime);
    if ($lastTime <= 0) {
        return true;
    }

    $path = app_message_storage_thread_path($descriptor);
    if ($path === '') {
        return false;
    }

    $hasUpdates = false;
    app_message_storage_stream_thread_rows_from_path($path, function ($messageRow) use ($lastTime, &$hasUpdates) {
        if (app_message_cursor_time($messageRow) <= $lastTime) {
            return true;
        }

        $hasUpdates = true;
        return false;
    });

    return $hasUpdates;
}

function app_message_storage_thread_has_messages($descriptor) {
    $path = app_message_storage_thread_path($descriptor);
    if ($path === '' || !is_file($path)) {
        return false;
    }

    $hasMessages = false;
    app_message_storage_stream_thread_rows_from_path($path, function () use (&$hasMessages) {
        $hasMessages = true;
        return false;
    });

    return $hasMessages;
}

function app_message_storage_thread_has_messages_before($descriptor, $beforeTime) {
    $beforeTime = max(0, (int) $beforeTime);
    if ($beforeTime <= 0) {
        return false;
    }

    $path = app_message_storage_thread_path($descriptor);
    if ($path === '' || !is_file($path)) {
        return false;
    }

    $hasOlderMessages = false;
    app_message_storage_stream_thread_rows_from_path($path, function ($messageRow) use ($beforeTime, &$hasOlderMessages) {
        if (app_message_cursor_time($messageRow) >= $beforeTime) {
            return true;
        }

        $hasOlderMessages = true;
        return false;
    });

    return $hasOlderMessages;
}

function app_message_storage_thread_latest_cursor_time($descriptor) {
    $descriptor = is_array($descriptor) ? $descriptor : null;
    if (!is_array($descriptor)) {
        return 0;
    }

    $cachedLatestCursorTime = app_message_storage_cached_latest_cursor_time($descriptor);
    if ($cachedLatestCursorTime > 0) {
        return $cachedLatestCursorTime;
    }

    return app_message_storage_refresh_latest_cursor_time($descriptor);
}

function app_message_storage_delete_thread($descriptor) {
    $descriptor = is_array($descriptor) ? $descriptor : null;
    $path = app_message_storage_thread_path($descriptor);
    if ($path !== '' && is_file($path)) {
        @unlink($path);
        app_message_storage_delete_meta($descriptor);
        if (($descriptor['thread_type'] ?? '') === 'group' && function_exists('app_touch_groups_cache_version')) {
            app_touch_groups_cache_version();
        }
    }

    return true;
}

function app_message_storage_append_message($descriptor, $messageRow, $fallbackId = '') {
    $path = app_message_storage_thread_path($descriptor);
    if ($path === '') {
        return null;
    }

    $storedMessage = app_message_storage_normalize_row($messageRow, $fallbackId);
    if (!is_array($storedMessage)) {
        return null;
    }

    ensure_directory(dirname($path));
    $lockHandle = fopen(app_json_lock_path($path), 'c+');
    if ($lockHandle === false) {
        throw new RuntimeException('Unable to open file lock.');
    }

    try {
        if (!flock($lockHandle, LOCK_EX)) {
            throw new RuntimeException('Unable to lock file.');
        }

        if (!is_file($path) || max(0, (int) @filesize($path)) === 0) {
            app_write_json_file_atomically($path, '[' . app_json_encode_for_storage($storedMessage) . ']');
            clearstatcache(false, $path);
            app_clear_json_read_cache($path);
            app_message_storage_store_latest_cursor_time($descriptor, app_message_cursor_time($storedMessage));
            if (($descriptor['thread_type'] ?? '') === 'group' && function_exists('app_touch_groups_cache_version')) {
                app_touch_groups_cache_version();
            }
            return $storedMessage;
        }

        $threadHandle = fopen($path, 'c+b');
        if ($threadHandle === false) {
            throw new RuntimeException('Unable to open message file.');
        }

        try {
            $fileSize = max(0, (int) @filesize($path));
            $hasExistingMessages = $fileSize > 2;
            if (fseek($threadHandle, -1, SEEK_END) !== 0) {
                throw new RuntimeException('Unable to seek message file.');
            }

            $suffix = ($hasExistingMessages ? ',' : '') . app_json_encode_for_storage($storedMessage) . ']';
            if (@fwrite($threadHandle, $suffix) === false) {
                throw new RuntimeException('Unable to append message.');
            }

            fflush($threadHandle);
            if (function_exists('fsync')) {
                @fsync($threadHandle);
            }
        } finally {
            fclose($threadHandle);
        }

        clearstatcache(false, $path);
        app_clear_json_read_cache($path);
        $nextLatestCursorTime = max(
            app_message_storage_cached_latest_cursor_time($descriptor),
            app_message_cursor_time($storedMessage)
        );
        app_message_storage_store_latest_cursor_time($descriptor, $nextLatestCursorTime);
        if (($descriptor['thread_type'] ?? '') === 'group' && function_exists('app_touch_groups_cache_version')) {
            app_touch_groups_cache_version();
        }
    } finally {
        flock($lockHandle, LOCK_UN);
        fclose($lockHandle);
    }

    return $storedMessage;
}

function app_message_storage_update_message($descriptor, $messageId, callable $mutator) {
    $path = app_message_storage_thread_path($descriptor);
    $messageId = normalize_message_id($messageId);
    if ($path === '' || $messageId === '') {
        return null;
    }

    ensure_directory(dirname($path));
    $lockHandle = fopen(app_json_lock_path($path), 'c+');
    if ($lockHandle === false) {
        throw new RuntimeException('Unable to open file lock.');
    }

    $updatedMessage = null;
    try {
        if (!flock($lockHandle, LOCK_EX)) {
            throw new RuntimeException('Unable to lock file.');
        }

        if (!is_file($path)) {
            return null;
        }

        app_cleanup_stale_atomic_write_temp_files($path);
        $tempPath = tempnam(dirname($path), basename($path) . '.tmp.');
        if ($tempPath === false) {
            throw new RuntimeException('Unable to create temporary file.');
        }

        $tempHandle = fopen($tempPath, 'wb');
        if ($tempHandle === false) {
            @unlink($tempPath);
            throw new RuntimeException('Unable to open temporary file.');
        }

        $writeChunk = function ($handle, $contents) {
            $offset = 0;
            $length = strlen($contents);
            while ($offset < $length) {
                $written = @fwrite($handle, substr($contents, $offset));
                if ($written === false || $written <= 0) {
                    throw new RuntimeException('Unable to write message file.');
                }
                $offset += $written;
            }
        };

        $didUpdate = false;
        $messageIndex = 0;
        $firstRow = true;

        try {
            $writeChunk($tempHandle, '[');
            app_message_storage_stream_thread_rows_from_path($path, function ($messageRow) use ($messageId, $mutator, &$updatedMessage, &$didUpdate, &$messageIndex, &$firstRow, $tempHandle, $writeChunk) {
                if (app_message_id($messageRow, $messageIndex) === $messageId) {
                    $nextRow = $mutator($messageRow);
                    if (is_array($nextRow)) {
                        $messageRow = $nextRow;
                    }
                    if (normalize_message_id($messageRow['id'] ?? '') === '') {
                        $messageRow['id'] = $messageId;
                    }
                    $updatedMessage = $messageRow;
                    $didUpdate = true;
                }
                $messageIndex += 1;

                $prefix = $firstRow ? '' : ',';
                $firstRow = false;
                $writeChunk($tempHandle, $prefix . app_json_encode_for_storage($messageRow));
                return true;
            });
            $writeChunk($tempHandle, ']');
            fflush($tempHandle);
            if (function_exists('fsync')) {
                @fsync($tempHandle);
            }
        } finally {
            fclose($tempHandle);
        }

        if (!$didUpdate) {
            @unlink($tempPath);
            return null;
        }

        if (!rename($tempPath, $path)) {
            @unlink($tempPath);
            throw new RuntimeException('Unable to replace message file.');
        }

        clearstatcache(false, $path);
        app_clear_json_read_cache($path);
        app_message_storage_refresh_latest_cursor_time($descriptor);
        if (($descriptor['thread_type'] ?? '') === 'group' && function_exists('app_touch_groups_cache_version')) {
            app_touch_groups_cache_version();
        }
    } finally {
        flock($lockHandle, LOCK_UN);
        fclose($lockHandle);
    }

    return $updatedMessage;
}

function app_message_storage_replace_thread_messages($descriptor, $messages) {
    $path = app_message_storage_thread_path($descriptor);
    if ($path === '') {
        return false;
    }

    json_write_file($path, is_array($messages) ? array_values($messages) : []);
    app_message_storage_refresh_latest_cursor_time($descriptor);
    if (($descriptor['thread_type'] ?? '') === 'group' && function_exists('app_touch_groups_cache_version')) {
        app_touch_groups_cache_version();
    }
    return true;
}

function app_message_storage_prune_thread_before_time($descriptor, $cutoffTime) {
    $descriptor = is_array($descriptor) ? $descriptor : null;
    $cutoffTime = max(0, (int) $cutoffTime);
    $path = app_message_storage_thread_path($descriptor);
    if (!is_array($descriptor) || $path === '' || !is_file($path) || $cutoffTime <= 0) {
        return [
            'changed' => false,
            'removed' => 0,
            'kept' => 0,
            'thread_deleted' => false,
            'removed_rows' => [],
        ];
    }

    ensure_directory(dirname($path));
    $lockHandle = fopen(app_json_lock_path($path), 'c+');
    if ($lockHandle === false) {
        throw new RuntimeException('Unable to open file lock.');
    }

    $result = [
        'changed' => false,
        'removed' => 0,
        'kept' => 0,
        'thread_deleted' => false,
        'removed_rows' => [],
    ];

    try {
        if (!flock($lockHandle, LOCK_EX)) {
            throw new RuntimeException('Unable to lock file.');
        }

        if (!is_file($path)) {
            return $result;
        }

        app_cleanup_stale_atomic_write_temp_files($path);
        $tempPath = tempnam(dirname($path), basename($path) . '.tmp.');
        if ($tempPath === false) {
            throw new RuntimeException('Unable to create temporary file.');
        }

        $tempHandle = fopen($tempPath, 'wb');
        if ($tempHandle === false) {
            @unlink($tempPath);
            throw new RuntimeException('Unable to open temporary file.');
        }

        $keptLatestCursorTime = 0;
        $firstRow = true;

        $writeChunk = function ($handle, $contents) {
            $offset = 0;
            $length = strlen($contents);
            while ($offset < $length) {
                $written = @fwrite($handle, substr($contents, $offset));
                if ($written === false || $written <= 0) {
                    throw new RuntimeException('Unable to write message file.');
                }
                $offset += $written;
            }
        };

        try {
            $writeChunk($tempHandle, '[');
            app_message_storage_stream_thread_rows_from_path($path, function ($messageRow) use ($cutoffTime, &$result, &$keptLatestCursorTime, &$firstRow, $tempHandle, $writeChunk) {
                $messageTime = max(0, (int) ($messageRow['time'] ?? 0));
                $cursorTime = app_message_cursor_time($messageRow);

                // Retention is based on when the message was originally sent, not
                // on later reactions or other activity attached to that row.
                if ($messageTime > 0 && $messageTime < $cutoffTime) {
                    $result['removed'] += 1;
                    $result['removed_rows'][] = $messageRow;
                    return true;
                }

                $prefix = $firstRow ? '' : ',';
                $firstRow = false;
                $writeChunk($tempHandle, $prefix . app_json_encode_for_storage($messageRow));
                $result['kept'] += 1;
                if ($cursorTime > $keptLatestCursorTime) {
                    $keptLatestCursorTime = $cursorTime;
                }
                return true;
            });
            $writeChunk($tempHandle, ']');
            fflush($tempHandle);
            if (function_exists('fsync')) {
                @fsync($tempHandle);
            }
        } finally {
            fclose($tempHandle);
        }

        if ($result['removed'] <= 0) {
            @unlink($tempPath);
            return $result;
        }

        $result['changed'] = true;
        app_clear_json_read_cache($path);

        if (($descriptor['thread_type'] ?? '') === 'direct' && $result['kept'] === 0) {
            @unlink($tempPath);
            @unlink($path);
            app_message_storage_delete_meta($descriptor);
            $result['thread_deleted'] = true;
            clearstatcache(false, $path);
            return $result;
        }

        if (!rename($tempPath, $path)) {
            @unlink($tempPath);
            throw new RuntimeException('Unable to replace message file.');
        }

        clearstatcache(false, $path);
        app_message_storage_store_latest_cursor_time($descriptor, $keptLatestCursorTime);
        if (($descriptor['thread_type'] ?? '') === 'group' && function_exists('app_touch_groups_cache_version')) {
            app_touch_groups_cache_version();
        }
    } finally {
        flock($lockHandle, LOCK_UN);
        fclose($lockHandle);
    }

    return $result;
}

function app_message_storage_mark_voice_seen_many($descriptor, $messageIds, $readerEmail) {
    $readerEmail = normalize_email($readerEmail);
    if ($readerEmail === '') {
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

function app_message_storage_thread_participants_from_path($path) {
    $participants = [];
    app_message_storage_stream_thread_rows_from_path((string) $path, function ($messageRow) use (&$participants) {
        foreach (app_extract_message_participants($messageRow) as $participantEmail) {
            if (!in_array($participantEmail, $participants, true)) {
                $participants[] = $participantEmail;
            }
        }
        return true;
    });
    return $participants;
}

function app_message_storage_fetch_recent_direct_emails_for_user($myEmail, $users = null) {
    return [];
}
