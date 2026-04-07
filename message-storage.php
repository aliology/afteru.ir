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

function app_message_storage_json_thread_rows($descriptor) {
    $path = app_message_storage_thread_path($descriptor);
    if ($path === '') {
        return [];
    }

    return json_read_file($path, []);
}

function app_message_storage_fetch_thread_messages($descriptor, $lastTime = 0, $initialLimit = 0) {
    $messages = app_message_storage_json_thread_rows($descriptor);
    $lastTime = max(0, (int) $lastTime);
    $initialLimit = max(0, (int) $initialLimit);

    if ($lastTime > 0) {
        $messages = array_values(array_filter((array) $messages, function ($messageRow) use ($lastTime) {
            return app_message_cursor_time($messageRow) > $lastTime;
        }));
    } elseif ($initialLimit > 0 && count($messages) > $initialLimit) {
        $messages = array_slice($messages, -$initialLimit);
    }

    return is_array($messages) ? $messages : [];
}

function app_message_storage_find_message_row($descriptor, $messageId) {
    return app_find_message_row_by_id(
        app_message_storage_json_thread_rows($descriptor),
        $messageId
    );
}

function app_message_storage_message_exists($descriptor, $messageId) {
    return is_array(app_message_storage_find_message_row($descriptor, $messageId));
}

function app_message_storage_thread_has_updates($descriptor, $lastTime) {
    $lastTime = max(0, (int) $lastTime);
    if ($lastTime <= 0) {
        return true;
    }

    foreach (app_message_storage_json_thread_rows($descriptor) as $messageRow) {
        if (app_message_cursor_time($messageRow) > $lastTime) {
            return true;
        }
    }

    return false;
}

function app_message_storage_thread_has_messages($descriptor) {
    return !empty(app_message_storage_json_thread_rows($descriptor));
}

function app_message_storage_thread_latest_cursor_time($descriptor) {
    $latestCursorTime = 0;
    foreach (app_message_storage_json_thread_rows($descriptor) as $messageRow) {
        $messageCursorTime = app_message_cursor_time($messageRow);
        if ($messageCursorTime > $latestCursorTime) {
            $latestCursorTime = $messageCursorTime;
        }
    }

    return $latestCursorTime;
}

function app_message_storage_delete_thread($descriptor) {
    $path = app_message_storage_thread_path($descriptor);
    if ($path !== '' && is_file($path)) {
        @unlink($path);
    }

    return true;
}

function app_message_storage_append_message($descriptor, $messageRow, $fallbackId = '') {
    $path = app_message_storage_thread_path($descriptor);
    if ($path === '') {
        return null;
    }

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

function app_message_storage_update_message($descriptor, $messageId, callable $mutator) {
    $path = app_message_storage_thread_path($descriptor);
    $messageId = normalize_message_id($messageId);
    if ($path === '' || $messageId === '') {
        return null;
    }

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

function app_message_storage_replace_thread_messages($descriptor, $messages) {
    $path = app_message_storage_thread_path($descriptor);
    if ($path === '') {
        return false;
    }

    json_write_file($path, is_array($messages) ? array_values($messages) : []);
    return true;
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

function app_message_storage_fetch_recent_direct_emails_for_user($myEmail, $users = null) {
    return [];
}
