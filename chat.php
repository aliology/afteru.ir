<?php
require_once __DIR__ . '/bootstrap.php';

if (app_production_frontend_mode() === 'react'
    && !app_production_node_proxy_enabled()
    && (string) ($_GET['legacy'] ?? '') !== '1') {
    require __DIR__ . '/react_chat_preview.php';
    exit;
}

app_bootstrap_session();
$myEmail = require_logged_in_user_or_redirect();
$groupError = '';
$groupNotice = '';
$groupAvatarError = '';
$groupStorageErrorMessage = 'فایل گروه‌ها در وضعیت امنی برای بروزرسانی نیست. لطفاً بکاپ را بررسی کنید.';
$emailAvatarMap = [];
$otherUserPublicKey = null;

$groupId = normalize_group_id($_GET['gid'] ?? '');
$chatType = $groupId !== '' ? 'group' : 'direct';
$canUploadVideo = app_can_user_upload_video($myEmail);
$canUseSpecialVideoCall = $chatType === 'direct' && in_array(normalize_email($myEmail), app_video_upload_allowed_emails(), true);

if ($chatType === 'group' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf_or_abort($_POST['csrf_token'] ?? '');
    $action = (string) ($_POST['action'] ?? '');
    $group = app_group_record($groupId);

    if (!is_array($group) || !app_group_has_member($group, $myEmail)) {
        die('گروه مورد نظر یافت نشد.');
    }

    if ($action === 'add_group_members') {
        if (!app_group_is_admin($group, $myEmail)) {
            $groupError = 'فقط مدیر گروه می‌تواند عضو جدید اضافه کند.';
        } else {
            $requestedMembers = normalize_email_list($_POST['group_members'] ?? '');
            $existingMembers = app_group_member_emails($group);
            $newMembers = array_values(array_diff($requestedMembers, $existingMembers));
            $missingUsers = [];

            foreach ($newMembers as $candidate) {
                if (!app_user_exists($candidate)) {
                    $missingUsers[] = $candidate;
                }
            }

            if (empty($newMembers)) {
                $groupError = 'ایمیل عضو جدیدی وارد نشده است.';
            } elseif (!empty($missingUsers)) {
                $groupError = 'این کاربران در سیستم وجود ندارند: ' . implode('، ', $missingUsers);
            } else {
                $timestamp = time();
                $updatedGroup = $group;
                $updatedGroup['members'] = normalize_email_list(array_merge(
                    app_group_member_emails($group),
                    $newMembers
                ));
                $updatedGroup['updated_at'] = $timestamp;
                try {
                    app_upsert_group_record($updatedGroup);
                } catch (RuntimeException $exception) {
                    $groupError = $groupStorageErrorMessage;
                }

                if ($groupError === '') {
                    app_invalidate_recent_thread_items_cache_for_group($updatedGroup);
                    app_flash_set('group_notice', 'اعضای گروه بروزرسانی شدند.');
                    app_redirect('chat', ['gid' => $groupId], 303);
                }
            }
        }
    } elseif ($action === 'rename_group') {
        if (!app_group_is_admin($group, $myEmail)) {
            $groupError = 'فقط مدیر گروه می‌تواند نام گروه را تغییر دهد.';
        } else {
            $newGroupName = normalize_group_name($_POST['group_name'] ?? '');
            if ($newGroupName === '') {
                $groupError = 'نام جدید گروه را وارد کنید.';
            } else {
                $timestamp = time();
                $updatedGroup = $group;
                $updatedGroup['name'] = $newGroupName;
                $updatedGroup['updated_at'] = $timestamp;
                try {
                    app_upsert_group_record($updatedGroup);
                } catch (RuntimeException $exception) {
                    $groupError = $groupStorageErrorMessage;
                }

                if ($groupError === '') {
                    app_invalidate_recent_thread_items_cache_for_group($updatedGroup);
                    app_flash_set('group_notice', 'نام گروه بروزرسانی شد.');
                    app_redirect('chat', ['gid' => $groupId], 303);
                }
            }
        }
    } elseif ($action === 'update_group_avatar') {
        if (!app_group_is_admin($group, $myEmail)) {
            $groupError = 'فقط مدیر گروه می‌تواند تصویر گروه را تغییر دهد.';
        } else {
            $newGroupAvatar = null;
            $previousGroupAvatar = $group['avatar'] ?? null;
            $updated = false;

            try {
                $newGroupAvatar = app_store_uploaded_group_avatar($_FILES['group_avatar'] ?? null);
            } catch (RuntimeException $error) {
                $groupAvatarError = $error->getMessage();
            }

            if ($groupAvatarError === '' && $newGroupAvatar === null) {
                $groupAvatarError = 'تصویر گروه را انتخاب کنید.';
            }

            if ($groupAvatarError === '') {
                try {
                    $updatedGroup = $group;
                    $updatedGroup['avatar'] = $newGroupAvatar;
                    $updatedGroup['updated_at'] = time();
                    app_upsert_group_record($updatedGroup);
                    $updated = true;
                } catch (RuntimeException $exception) {
                    $groupAvatarError = $groupStorageErrorMessage;
                }

                if ($newGroupAvatar !== null && !$updated) {
                    app_delete_group_avatar_file($newGroupAvatar);
                }

                if ($updated) {
                    app_delete_group_avatar_file($previousGroupAvatar);
                    app_invalidate_recent_thread_items_cache_for_group($updatedGroup);
                    app_flash_set('group_notice', 'تصویر گروه بروزرسانی شد.');
                    app_redirect('chat', ['gid' => $groupId], 303);
                }
            }
        }
    } elseif ($action === 'remove_group_member') {
        if (!app_group_is_admin($group, $myEmail)) {
            $groupError = 'فقط مدیر گروه می‌تواند اعضا را حذف کند.';
        } else {
            $targetEmail = normalize_email($_POST['member_email'] ?? '');
            if ($targetEmail === '' || !app_group_has_member($group, $targetEmail)) {
                $groupError = 'عضو انتخاب‌شده در این گروه وجود ندارد.';
            } elseif ($targetEmail === $myEmail) {
                $groupError = 'برای خروج از گروه از دکمه ترک گروه استفاده کنید.';
            } else {
                $timestamp = time();
                try {
                    json_update_file(APP_GROUPS_FILE, [], function ($groups) use ($groupId, $targetEmail, $timestamp) {
                        $groups = is_array($groups) ? $groups : [];
                        foreach ($groups as $index => &$storedGroup) {
                            if (normalize_group_id($storedGroup['id'] ?? '') !== $groupId) {
                                continue;
                            }

                            $members = array_values(array_filter(
                                normalize_email_list($storedGroup['members'] ?? []),
                                function ($email) use ($targetEmail) {
                                    return $email !== $targetEmail;
                                }
                            ));
                            $admins = array_values(array_filter(
                                normalize_email_list($storedGroup['admins'] ?? []),
                                function ($email) use ($targetEmail) {
                                    return $email !== $targetEmail;
                                }
                            ));

                            if (empty($members)) {
                                unset($groups[$index]);
                                return array_values($groups);
                            }

                            if (empty($admins)) {
                                $admins = [$members[0]];
                            }

                            $storedGroup['members'] = $members;
                            $storedGroup['admins'] = $admins;
                            $storedGroup['updated_at'] = $timestamp;
                            return $groups;
                        }
                        unset($storedGroup);

                        return $groups;
                    });
                } catch (RuntimeException $exception) {
                    $groupError = $groupStorageErrorMessage;
                }

                if ($groupError === '') {
                    app_invalidate_recent_thread_items_cache_for_group($group);
                    app_flash_set('group_notice', 'اعضای گروه بروزرسانی شدند.');
                    app_redirect('chat', ['gid' => $groupId], 303);
                }
            }
        }
    } elseif ($action === 'leave_group') {
        if (app_group_is_admin($group, $myEmail)) {
            $groupError = 'مدیر گروه نمی‌تواند گروه را ترک کند. در صورت نیاز، گروه را حذف کنید.';
        } else {
            $timestamp = time();
            try {
                json_update_file(APP_GROUPS_FILE, [], function ($groups) use ($groupId, $myEmail, $timestamp) {
                    $groups = is_array($groups) ? $groups : [];
                    foreach ($groups as $index => &$storedGroup) {
                        if (normalize_group_id($storedGroup['id'] ?? '') !== $groupId) {
                            continue;
                        }

                        $members = array_values(array_filter(
                            normalize_email_list($storedGroup['members'] ?? []),
                            function ($email) use ($myEmail) {
                                return $email !== $myEmail;
                            }
                        ));
                        $admins = array_values(array_filter(
                            normalize_email_list($storedGroup['admins'] ?? []),
                            function ($email) use ($myEmail) {
                                return $email !== $myEmail;
                            }
                        ));

                        if (empty($members)) {
                            unset($groups[$index]);
                            return array_values($groups);
                        }

                        if (empty($admins)) {
                            $admins = [$members[0]];
                        }

                        $storedGroup['members'] = $members;
                        $storedGroup['admins'] = $admins;
                        $storedGroup['updated_at'] = $timestamp;
                        return $groups;
                    }
                    unset($storedGroup);

                    return $groups;
                });
            } catch (RuntimeException $exception) {
                $groupError = $groupStorageErrorMessage;
            }

            if ($groupError === '') {
                app_invalidate_recent_thread_items_cache_for_group($group);
                app_redirect('home');
            }
        }
    } elseif ($action === 'delete_group') {
        if (!app_group_is_admin($group, $myEmail)) {
            $groupError = 'فقط مدیر گروه می‌تواند گروه را حذف کند.';
        } else {
            try {
                json_update_file(APP_GROUPS_FILE, [], function ($groups) use ($groupId) {
                    $groups = is_array($groups) ? $groups : [];
                    foreach ($groups as $index => $storedGroup) {
                        if (normalize_group_id($storedGroup['id'] ?? '') === $groupId) {
                            unset($groups[$index]);
                            break;
                        }
                    }

                    return array_values($groups);
                });
            } catch (RuntimeException $exception) {
                $groupError = $groupStorageErrorMessage;
            }

            if ($groupError === '') {
                $descriptor = app_message_storage_group_descriptor($groupId);
                $groupMessages = json_read_file(app_group_storage_path($groupId), []);
                app_delete_images_from_messages($groupMessages);
                app_delete_videos_from_messages($groupMessages);
                app_delete_voices_from_messages($groupMessages);
                app_delete_pdfs_from_messages($groupMessages);
                app_delete_audios_from_messages($groupMessages);
                app_delete_group_avatar_file($group['avatar'] ?? null);

                $groupMessageFile = app_group_storage_path($groupId);
                if (is_file($groupMessageFile)) {
                    @unlink($groupMessageFile);
                }

                app_invalidate_recent_thread_items_cache_for_group($group);
                app_redirect('home');
            }
        }
    }
}

if ($chatType === 'group') {
    $group = app_group_record($groupId);
    if (!is_array($group) || !app_group_has_member($group, $myEmail)) {
        die('گروه مورد نظر یافت نشد.');
    }

    $memberEmails = app_group_member_emails($group);
    foreach ($memberEmails as $memberEmail) {
        if (!app_user_exists($memberEmail)) {
            die('یکی از اعضای گروه دیگر در سیستم وجود ندارد.');
        }
    }

    $myUser = app_user_record($myEmail);
    $emailMap = app_email_name_map_for_emails($memberEmails);
    foreach ($memberEmails as $memberEmail) {
        $memberUser = app_user_summary_record($memberEmail);
        $memberLabel = $emailMap[$memberEmail] ?? email_local_part($memberEmail);
        $emailAvatarMap[$memberEmail] = [
            'url' => app_user_profile_image_url($memberUser),
            'initial' => app_avatar_initial($memberLabel),
        ];
    }
    $groupPublicKeys = app_group_public_key_map($group);
    $threadTitle = $group['name'];
    $threadSubtitle = 'گروه';
    $threadReadKey = group_thread_read_key($groupId);
    $messageFile = app_group_storage_path($groupId);
    $headerAvatarUrl = app_group_avatar_url($group);
    $headerAvatarInitial = app_avatar_initial($threadTitle, 'گ');
} else {
    $chatPair = normalize_chat_pair_from_cid($_GET['cid'] ?? '');
    if ($chatPair === null) die('چت یافت نشد.');
    list($user1, $user2) = $chatPair;
    $otherUser = ($myEmail === $user1) ? $user2 : (($myEmail === $user2) ? $user1 : '');
    if ($otherUser === '') die('چت نامعتبر است.');

    if (!app_direct_chat_is_accessible($chatPair)) {
        die('کاربر مورد نظر یافت نشد.');
    }

    $myUser = app_user_record($myEmail);
    $otherUserRecord = app_user_summary_record($otherUser);
    $emailMap = app_email_name_map_for_emails([$user1, $user2]);
    $otherUserPublicKey = app_user_storage_get_public_key_by_email($otherUser);
    foreach ([$user1, $user2] as $participantEmail) {
        $participantLabel = $emailMap[$participantEmail] ?? email_local_part($participantEmail);
        $participantUser = app_user_summary_record($participantEmail);
        $emailAvatarMap[$participantEmail] = [
            'url' => app_user_profile_image_url($participantUser),
            'initial' => app_avatar_initial($participantLabel),
        ];
    }
    $threadTitle = $emailMap[$otherUser] ?? email_local_part($otherUser);
    $threadSubtitle = 'چت خصوصی';
    $threadReadKey = direct_thread_read_key($user1, $user2);
    $headerAvatarUrl = app_user_profile_image_url($otherUserRecord);
    $headerAvatarInitial = app_avatar_initial($threadTitle);
}

$readDir = APP_STORAGE_DIR . '/read/';
ensure_directory($readDir);
$readFile = $readDir . md5($myEmail) . '.json';
$threadDescriptor = $chatType === 'group'
    ? app_message_storage_group_descriptor($groupId)
    : app_message_storage_direct_descriptor([$myEmail, $otherUser]);
$readMap = is_file($readFile) ? json_read_file($readFile, []) : [];
$threadLastReadBeforeOpen = max(0, (int) ($readMap[$threadReadKey] ?? 0));
$latestThreadMessageTime = app_message_storage_thread_latest_cursor_time($threadDescriptor);
app_update_thread_read_timestamp($myEmail, $threadReadKey, $latestThreadMessageTime);
$autoAnswerCallSessionId = strtolower(trim((string) ($_GET['auto_answer_call'] ?? ($_GET['answer_call'] ?? ''))));
if ($autoAnswerCallSessionId !== '' && preg_match('/^[a-f0-9]{32}$/', $autoAnswerCallSessionId) !== 1) {
    $autoAnswerCallSessionId = '';
}

$groupNotice = app_flash_pull('group_notice', $groupNotice);
$noticeUpdatedText = app_format_persian_datetime(app_site_notice_updated_timestamp());
$noticeUpdatedParts = $noticeUpdatedText !== '' ? preg_split('/\s+/', trim($noticeUpdatedText), 2) : [];
$noticeUpdatedDate = $noticeUpdatedParts[0] ?? '';
$latestAppUpdateTimestamp = app_latest_app_update_timestamp();
if ($latestAppUpdateTimestamp <= 0) {
    $latestAppUpdateTimestamp = time();
}
$latestAppUpdateText = app_format_persian_datetime($latestAppUpdateTimestamp);
$latestAppUpdateParts = $latestAppUpdateText !== '' ? preg_split('/\s+/', trim($latestAppUpdateText), 2) : [];
$latestAppUpdateDate = $latestAppUpdateParts[0] ?? '';
$noticeAdminAvatarUrl = app_site_notice_admin_avatar_url();
$noticeAdminChatUrl = app_react_chat_url(['cid' => build_cid($myEmail, 'admin@afteru.ir')]);

app_close_session_readonly();
?>
<!DOCTYPE html>
<html lang="fa" class="chat-page chat-<?=htmlspecialchars($chatType)?>">
<head>
    <meta charset="utf-8">
    <title><?=htmlspecialchars($threadTitle)?></title>
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <?=app_render_pwa_head_tags()?>
    <link rel="stylesheet" href="assets/styles.css?v=<?=filemtime(__DIR__.'/assets/styles.css')?>">
    <link rel="preload" href="assets/site.js?v=<?=filemtime(__DIR__.'/assets/site.js')?>" as="script">
    <link rel="preload" href="assets/crypto.js?v=<?=filemtime(__DIR__.'/assets/crypto.js')?>" as="script">
    <link rel="preload" href="assets/app.js?v=<?=filemtime(__DIR__.'/assets/app.js')?>" as="script">
</head>
<body class="chat-page chat-<?=htmlspecialchars($chatType)?>">
<?=app_render_page_loader('در حال بارگذاری گفتگو...')?>
<div class="chat-container">
    <div class="top-bar chat-top-bar">
        <a href="<?=htmlspecialchars(app_url('home'))?>" class="chat-top-link">
            &#8592; بازگشت به لیست گفتگوها
        </a>
        <?php if ($chatType === 'direct'): ?>
            <div class="chat-call-launcher">
                <button type="button" class="chat-call-button" id="chat-call-toggle" aria-label="گزینه‌های تماس" title="گزینه‌های تماس">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M6.6 10.8a15.5 15.5 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.24c1.08.36 2.24.54 3.4.54a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.73 21 3 13.27 3 3.8a1 1 0 0 1 1-1H7.5a1 1 0 0 1 1 1c0 1.16.18 2.32.54 3.4a1 1 0 0 1-.24 1z"/>
                    </svg>
                </button>
                <div class="chat-call-panel" id="chat-call-panel" hidden>
                    <button type="button" class="chat-call-panel-item" id="chat-call-button">
                        <span class="chat-call-panel-item-icon" aria-hidden="true">
                            <svg viewBox="0 0 24 24">
                                <path d="M6.6 10.8a15.5 15.5 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.24c1.08.36 2.24.54 3.4.54a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.73 21 3 13.27 3 3.8a1 1 0 0 1 1-1H7.5a1 1 0 0 1 1 1c0 1.16.18 2.32.54 3.4a1 1 0 0 1-.24 1z"/>
                            </svg>
                        </span>
                        <span>تماس صوتی</span>
                    </button>
                    <button type="button" class="chat-call-panel-item" id="chat-video-call-button">
                        <span class="chat-call-panel-item-icon" aria-hidden="true">
                            <svg viewBox="0 0 24 24">
                                <path d="M15 10.5V7.75A2.75 2.75 0 0 0 12.25 5h-6.5A2.75 2.75 0 0 0 3 7.75v8.5A2.75 2.75 0 0 0 5.75 19h6.5A2.75 2.75 0 0 0 15 16.25V13.5l4.2 3a1.1 1.1 0 0 0 1.73-.9V8.4a1.1 1.1 0 0 0-1.73-.9z"/>
                            </svg>
                        </span>
                        <span>تماس تصویری</span>
                    </button>
                    <?php if ($canUseSpecialVideoCall): ?>
                    <button type="button" class="chat-call-panel-item" id="chat-special-video-call-button">
                        <span class="chat-call-panel-item-icon" aria-hidden="true">
                            <svg viewBox="0 0 24 24">
                                <path d="M12 3.5a5 5 0 0 1 4.72 3.34l.2.57.58.19A5 5 0 1 1 12 16.95 5 5 0 1 1 6.5 7.6l.58-.19.2-.57A5 5 0 0 1 12 3.5zm0 3a2 2 0 0 0-1.94 1.5l-.5 1.93-1.93.5A2 2 0 1 0 9.57 12l.49 1.94 1.94.49A2 2 0 1 0 14.43 12l-.49-1.94-1.94-.49A2 2 0 0 0 12 6.5z"/>
                            </svg>
                        </span>
                        <span>تماس ویژه</span>
                    </button>
                    <?php endif; ?>
                </div>
            </div>
            <div class="chat-header-menu">
                <button type="button" class="chat-header-menu-toggle" id="chat-menu-toggle" aria-label="منوی گفتگو">⋮</button>
                <div class="chat-header-menu-panel" id="chat-menu-panel" hidden>
                    <button type="button" class="chat-header-menu-item" id="clear-chat-button">پاک کردن گفتگو برای من</button>
                </div>
            </div>
            <button type="button" class="chat-top-avatar chat-top-profile-trigger" id="chat-profile-trigger" aria-label="نمایش پروفایل مخاطب">
                <?php if ($headerAvatarUrl !== ''): ?>
                    <span class="app-avatar" aria-hidden="true">
                        <img src="<?=htmlspecialchars($headerAvatarUrl)?>" alt="" class="app-avatar-image">
                    </span>
                <?php else: ?>
                    <span class="app-avatar app-avatar-placeholder" aria-hidden="true"><?=htmlspecialchars($headerAvatarInitial)?></span>
                <?php endif; ?>
            </button>
        <?php elseif ($chatType === 'group'): ?>
            <button type="button" class="group-info-trigger" id="group-info-trigger" aria-label="اطلاعات گروه">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"/>
                </svg>
            </button>
            <span class="chat-top-avatar chat-top-avatar-static" aria-hidden="true">
                <?php if ($headerAvatarUrl !== ''): ?>
                    <span class="app-avatar">
                        <img src="<?=htmlspecialchars($headerAvatarUrl)?>" alt="" class="app-avatar-image">
                    </span>
                <?php else: ?>
                    <span class="app-avatar app-avatar-placeholder"><?=htmlspecialchars($headerAvatarInitial)?></span>
                <?php endif; ?>
            </span>
        <?php endif; ?>
        <?php if ($chatType === 'direct'): ?>
            <button type="button" class="chat-top-title chat-top-profile-trigger chat-top-title-button" id="chat-profile-name-button"><?=htmlspecialchars($threadTitle)?></button>
        <?php else: ?>
            <span class="chat-top-title"><?=htmlspecialchars($threadTitle)?></span>
        <?php endif; ?>
        <span class="chat-top-status" id="crypto-status">در حال آماده‌سازی رمزنگاری...</span>
        <?=app_render_site_notice($noticeUpdatedDate, $latestAppUpdateDate, $noticeAdminAvatarUrl, $noticeAdminChatUrl)?>
    </div>
    <?php if ($chatType === 'group'): ?>
        <details class="group-info-disclosure" <?= ($groupNotice !== '' || $groupError !== '') ? 'open' : '' ?>>
            <summary class="group-info-summary" hidden></summary>
            <div class="group-info-overlay">
                <button type="button" class="group-info-backdrop" id="group-info-backdrop" aria-label="بستن"></button>
                <div class="group-info-body">
                    <button type="button" class="group-info-close" id="group-info-close" aria-label="بستن">×</button>
                    <?php if ($groupNotice !== ''): ?>
                        <div class="group-panel-message success-message"><?=htmlspecialchars($groupNotice)?></div>
                    <?php endif; ?>
                    <?php if ($groupError !== ''): ?>
                        <div class="group-panel-message error-message"><?=htmlspecialchars($groupError)?></div>
                    <?php endif; ?>
                    <div class="group-info-header">
                            <div class="group-info-meta">
                                <div class="group-info-title"><?=htmlspecialchars($threadTitle)?></div>
                                <div class="group-info-subtitle"><?=htmlspecialchars((string) count($memberEmails))?> عضو</div>
                            </div>
                            <div class="group-avatar-preview">
                                <?php if ($headerAvatarUrl !== ''): ?>
                                    <span class="app-avatar group-avatar-preview-image" aria-hidden="true">
                                        <img src="<?=htmlspecialchars($headerAvatarUrl)?>" alt="" class="app-avatar-image">
                                    </span>
                                <?php else: ?>
                                    <span class="app-avatar app-avatar-placeholder group-avatar-preview-image" aria-hidden="true"><?=htmlspecialchars($headerAvatarInitial)?></span>
                                <?php endif; ?>
                            </div>
                        </div>

                        <details class="group-modal-section">
                            <summary class="group-modal-section-summary">فهرست اعضای گروه</summary>
                            <div class="group-modal-section-content">
                                <div class="group-modal-section-inner">
                                    <div class="group-member-list">
                                        <?php foreach ($memberEmails as $memberEmail): ?>
                                            <?php
                                            $label = $emailMap[$memberEmail] ?? email_local_part($memberEmail);
                                            $isAdmin = app_group_is_admin($group, $memberEmail);
                                            $isSelf = $memberEmail === $myEmail;
                                            $canRemoveMember = app_group_is_admin($group, $myEmail) && !$isSelf;
                                            ?>
                                            <div class="group-member-item">
                                                <div class="group-member-item-main">
                                                    <div class="group-member-heading">
                                                        <?php if ($isSelf): ?>
                                                            <span class="group-member-link">من</span>
                                                        <?php else: ?>
                                                            <a class="group-member-link" href="<?=htmlspecialchars(app_react_chat_url(['cid' => build_cid($myEmail, $memberEmail)]))?>"><?=htmlspecialchars($label)?></a>
                                                        <?php endif; ?>
                                                        <?php if ($isAdmin): ?>
                                                            <span class="group-role-badge">مدیر</span>
                                                        <?php endif; ?>
                                                    </div>
                                                </div>
                                                <?php if ($canRemoveMember): ?>
                                                    <form method="POST" class="group-member-remove-form">
                                                        <input type="hidden" name="csrf_token" value="<?=htmlspecialchars(csrf_token())?>">
                                                        <input type="hidden" name="action" value="remove_group_member">
                                                        <input type="hidden" name="member_email" value="<?=htmlspecialchars($memberEmail)?>">
                                                        <button type="submit" class="group-member-remove-button" aria-label="حذف عضو" title="حذف عضو">-</button>
                                                    </form>
                                                <?php endif; ?>
                                            </div>
                                        <?php endforeach; ?>
                                    </div>
                                </div>
                            </div>
                        </details>

                        <?php if (app_group_is_admin($group, $myEmail)): ?>
                            <details class="group-modal-section" <?= ($groupError !== '' || $groupAvatarError !== '') ? 'open' : '' ?>>
                                <summary class="group-modal-section-summary">تنظیمات گروه</summary>
                                <div class="group-modal-section-content">
                                    <div class="group-modal-section-inner">
                                        <form method="POST" class="group-manage-form group-rename-form">
                                            <input type="hidden" name="csrf_token" value="<?=htmlspecialchars(csrf_token())?>">
                                            <input type="hidden" name="action" value="rename_group">
                                            <label for="manage-group-name">نام گروه</label>
                                            <input type="text" id="manage-group-name" name="group_name" value="<?=htmlspecialchars($threadTitle)?>" placeholder="نام گروه را وارد کنید">
                                            <button type="submit" class="group-manage-submit">ذخیره نام گروه</button>
                                        </form>
                                        <form method="POST" class="group-manage-form group-avatar-form" enctype="multipart/form-data">
                                            <input type="hidden" name="csrf_token" value="<?=htmlspecialchars(csrf_token())?>">
                                            <input type="hidden" name="action" value="update_group_avatar">
                                            <label for="manage-group-avatar">تصویر گروه</label>
                                            <input id="manage-group-avatar" type="file" name="group_avatar" accept="image/jpeg,image/png,image/webp,image/gif">
                                            <div class="settings-muted group-avatar-note">حداکثر حجم تصویر گروه <?=htmlspecialchars(app_format_upload_limit_label(APP_PROFILE_IMAGE_MAX_BYTES))?> است.</div>
                                            <?php if ($groupAvatarError !== ''): ?>
                                                <div class="settings-message error-message"><?=htmlspecialchars($groupAvatarError)?></div>
                                            <?php endif; ?>
                                            <button type="submit" class="group-manage-submit">ذخیره تصویر گروه</button>
                                        </form>
                                        <form method="POST" class="group-inline-form group-delete-form">
                                            <input type="hidden" name="csrf_token" value="<?=htmlspecialchars(csrf_token())?>">
                                            <input type="hidden" name="action" value="delete_group">
                                            <button type="submit" class="group-danger-button group-settings-danger">حذف گروه</button>
                                        </form>
                                    </div>
                                </div>
                            </details>

                            <details class="group-modal-section">
                                <summary class="group-modal-section-summary">افزودن عضو</summary>
                                <div class="group-modal-section-content">
                                    <div class="group-modal-section-inner">
                                        <form method="POST" class="group-manage-form" id="group-manage-form">
                                            <input type="hidden" name="csrf_token" value="<?=htmlspecialchars(csrf_token())?>">
                                            <input type="hidden" name="action" value="add_group_members">
                                            <div class="group-member-row">
                                                <input type="email" id="manage-member-email" placeholder="ایمیل عضو را وارد کنید">
                                                <button type="button" id="manage-member-add" class="group-member-add-button">افزودن عضو</button>
                                            </div>
                                            <div id="manage-group-feedback" class="group-create-feedback" style="display:none;"></div>
                                            <div id="manage-hidden-members" class="group-hidden-members"></div>
                                        </form>
                                    </div>
                                </div>
                            </details>
                        <?php else: ?>
                            <form method="POST" class="group-inline-form group-leave-form">
                                <input type="hidden" name="csrf_token" value="<?=htmlspecialchars(csrf_token())?>">
                                <input type="hidden" name="action" value="leave_group">
                                <button type="submit" class="group-danger-button group-settings-danger">ترک گروه</button>
                            </form>
                        <?php endif; ?>
                    </div>
                </div>
            </details>
    <?php endif; ?>
    <div class="chat-page-toast" id="chat-page-toast" hidden></div>
    <?php if ($chatType === 'direct'): ?>
        <div class="chat-security-banner" id="chat-security-banner" hidden>
            <div class="chat-security-banner-body">
                <strong>هشدار امنیتی:</strong>
                <span id="chat-security-banner-text">کلید رمزنگاری این مخاطب تغییر کرده است.</span>
            </div>
            <button type="button" class="chat-security-banner-action" id="chat-security-banner-action">متوجه شدم</button>
        </div>
    <?php endif; ?>
    <div class="chat-image-modal" id="chat-image-modal" hidden>
        <div class="chat-image-modal-backdrop" id="chat-image-modal-backdrop"></div>
        <div class="chat-image-modal-dialog" role="dialog" aria-modal="true" aria-label="نمایش تصویر">
            <button type="button" class="chat-image-modal-close" id="chat-image-modal-close" aria-label="بستن">×</button>
            <img src="" alt="تصویر" class="chat-image-modal-image" id="chat-image-modal-image">
            <div class="chat-image-modal-actions">
                <a href="#" class="chat-image-modal-save" id="chat-image-modal-save" download>ذخیره تصویر</a>
            </div>
        </div>
    </div>
    <div class="chat-video-modal" id="chat-video-modal" hidden>
        <div class="chat-video-modal-backdrop" id="chat-video-modal-backdrop"></div>
        <div class="chat-video-modal-dialog" role="dialog" aria-modal="true" aria-label="پخش ویدیو">
            <button type="button" class="chat-video-modal-close" id="chat-video-modal-close" aria-label="بستن">×</button>
            <video class="chat-video-modal-video" id="chat-video-modal-video" playsinline></video>
            <div class="chat-video-modal-controls">
                <div class="chat-video-modal-progress-wrap">
                    <input type="range" class="chat-video-modal-progress" id="chat-video-modal-progress" min="0" max="100" step="0.1" value="0">
                </div>
                <div class="chat-video-modal-ctrl-row">
                    <button class="chat-video-modal-btn" id="chat-video-modal-seek-back" aria-label="۱۰ ثانیه عقب">
                        <svg viewBox="0 0 24 24" fill="currentColor" width="22" height="22"><path d="M11.5 5V1l-5 5 5 5V7c3.03 0 5.5 2.47 5.5 5.5S14.53 18 11.5 18 6 15.53 6 12.5H4C4 16.64 7.36 20 11.5 20s7.5-3.36 7.5-7.5S15.64 5 11.5 5zm-1 9.5h-.7v-2.73l-.85.26v-.58l1.48-.53h.07V14.5zm3.57-1.18c0 .27-.03.5-.08.69s-.14.35-.24.48-.23.22-.38.28-.31.09-.49.09-.34-.03-.49-.09-.27-.15-.38-.28-.2-.29-.25-.48-.09-.42-.09-.69v-.62c0-.27.03-.5.08-.69s.14-.35.24-.48.23-.22.38-.28.31-.09.49-.09.34.03.49.09.27.15.38.28.2.29.25.48.09.42.09.69v.62zm-.71-.72c0-.16-.01-.29-.03-.4s-.06-.2-.1-.26-.09-.11-.16-.14-.13-.04-.21-.04-.15.01-.21.04-.11.08-.16.14-.08.15-.1.26-.03.24-.03.4v.81c0 .16.01.29.03.4s.06.2.1.26.09.12.16.15.13.04.21.04.15-.01.21-.04.11-.08.16-.15.08-.15.1-.26.03-.24.03-.4v-.81z"/></svg>
                    </button>
                    <button class="chat-video-modal-btn chat-video-modal-play-btn" id="chat-video-modal-play" aria-label="پخش/توقف">
                        <svg class="chat-video-modal-play-icon" viewBox="0 0 24 24" fill="currentColor" width="30" height="30"><path d="M8 5v14l11-7z"/></svg>
                        <svg class="chat-video-modal-pause-icon" viewBox="0 0 24 24" fill="currentColor" width="30" height="30" hidden><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
                    </button>
                    <button class="chat-video-modal-btn" id="chat-video-modal-seek-fwd" aria-label="۱۰ ثانیه جلو">
                        <svg viewBox="0 0 24 24" fill="currentColor" width="22" height="22"><path d="M12.5 5V1l5 5-5 5V7C9.47 7 7 9.47 7 12.5S9.47 18 12.5 18 18 15.53 18 12.5h2C20 16.64 16.64 20 12.5 20S5 16.64 5 12.5 8.36 5 12.5 5zm-1 9.5h-.7v-2.73l-.85.26v-.58l1.48-.53h.07V14.5zm3.57-1.18c0 .27-.03.5-.08.69s-.14.35-.24.48-.23.22-.38.28-.31.09-.49.09-.34-.03-.49-.09-.27-.15-.38-.28-.2-.29-.25-.48-.09-.42-.09-.69v-.62c0-.27.03-.5.08-.69s.14-.35.24-.48.23-.22.38-.28.31-.09.49-.09.34.03.49.09.27.15.38.28.2.29.25.48.09.42.09.69v.62zm-.71-.72c0-.16-.01-.29-.03-.4s-.06-.2-.1-.26-.09-.11-.16-.14-.13-.04-.21-.04-.15.01-.21.04-.11.08-.16.14-.08.15-.1.26-.03.24-.03.4v.81c0 .16.01.35.03.4s.06.2.1.26.09.12.16.15.13.04.21.04.15-.01.21-.04.11-.08.16-.15.08-.15.1-.26.03-.24.03-.4v-.81z"/></svg>
                    </button>
                    <span class="chat-video-modal-time" id="chat-video-modal-time">0:00</span>
                </div>
            </div>
            <div class="chat-video-modal-actions">
                <a href="#" class="chat-video-modal-save" id="chat-video-modal-save" download>ذخیره ویدیو</a>
            </div>
        </div>
    </div>
    <?php if ($chatType === 'direct'): ?>
        <div class="chat-profile-modal" id="chat-profile-modal" hidden>
            <div class="chat-profile-modal-backdrop" id="chat-profile-modal-backdrop"></div>
            <div class="chat-profile-modal-dialog" role="dialog" aria-modal="true" aria-label="پروفایل مخاطب">
                <button type="button" class="chat-profile-modal-close" id="chat-profile-modal-close" aria-label="بستن">×</button>
                <div class="chat-profile-modal-avatar-wrap">
                    <?php if ($headerAvatarUrl !== ''): ?>
                        <img src="<?=htmlspecialchars($headerAvatarUrl)?>" alt="" class="chat-profile-modal-avatar-image" id="chat-profile-modal-avatar-image">
                    <?php else: ?>
                        <span class="app-avatar app-avatar-placeholder chat-profile-modal-avatar-placeholder" id="chat-profile-modal-avatar-placeholder"><?=htmlspecialchars($headerAvatarInitial)?></span>
                    <?php endif; ?>
                </div>
                <div class="chat-profile-modal-name" id="chat-profile-modal-name"><?=htmlspecialchars($threadTitle)?></div>
                <div class="chat-profile-modal-email" id="chat-profile-modal-email"><?=htmlspecialchars($otherUser)?></div>
            </div>
        </div>
    <?php endif; ?>
    <?php if ($chatType === 'direct'): ?>
        <div class="chat-call-overlay" id="chat-call-overlay" hidden>
            <div class="chat-call-backdrop" id="chat-call-backdrop"></div>
            <div class="chat-call-dialog" role="dialog" aria-modal="true" aria-label="تماس صوتی">
                <div class="chat-call-eyebrow">تماس واکی تاکی</div>
                <h2 class="chat-call-title" id="chat-call-title"><?=htmlspecialchars($threadTitle)?></h2>
                <div class="chat-call-status" id="chat-call-status">در حال آماده‌سازی تماس...</div>
                <div class="chat-call-note" id="chat-call-note">این تماس به‌صورت واکی تاکی از طریق سرور کار می‌کند. برای شروع صحبت یک بار لمس کنید و برای پایان دوباره لمس کنید. صدا با کمی تاخیر برای مخاطب پخش می‌شود.</div>
                <div class="chat-call-live" id="chat-call-live" hidden>
                    <button type="button" class="chat-call-ptt-button" id="chat-call-ptt-button">برای شروع صحبت لمس کنید</button>
                    <div class="chat-call-live-status" id="chat-call-live-status">در انتظار صدای مخاطب...</div>
                </div>
                <div class="chat-call-actions" id="chat-call-actions">
                    <button type="button" class="chat-call-action is-answer" id="chat-call-answer" hidden>پاسخ</button>
                    <button type="button" class="chat-call-action is-decline" id="chat-call-decline" hidden>رد تماس</button>
                    <button type="button" class="chat-call-action is-hangup" id="chat-call-hangup" hidden>قطع تماس</button>
                </div>
                <audio id="chat-call-remote-audio" autoplay playsinline></audio>
            </div>
        </div>
    <?php endif; ?>
    <?php if ($chatType === 'direct'): ?>
        <div class="chat-video-overlay" id="chat-video-overlay" hidden>
            <div class="chat-video-backdrop"></div>
            <div class="chat-video-dialog" role="dialog" aria-modal="true" aria-label="تماس تصویری">
                <div class="chat-video-title" id="chat-video-title">تماس تصویری با <?=htmlspecialchars($threadTitle)?></div>
                <div class="chat-video-status" id="chat-video-status">در حال آماده‌سازی تماس تصویری...</div>
                <div class="chat-video-note" id="chat-video-note">در حال آماده‌سازی تماس تصویری...</div>
                <div class="chat-video-stage">
                    <video class="chat-video-remote" id="chat-video-remote" autoplay playsinline></video>
                    <canvas class="chat-video-remote-freeze" id="chat-video-remote-freeze" hidden aria-hidden="true"></canvas>
                    <div class="chat-video-remote-placeholder" id="chat-video-remote-placeholder" hidden></div>
                    <video class="chat-video-local" id="chat-video-local" autoplay playsinline muted></video>
                </div>
                <div class="chat-video-actions">
                    <button type="button" class="chat-call-action is-answer" id="chat-video-answer" hidden>پاسخ</button>
                    <button type="button" class="chat-call-action is-decline" id="chat-video-decline" hidden>رد تماس</button>
                    <button type="button" class="chat-call-action is-hangup" id="chat-video-hangup" hidden>قطع تماس</button>
                </div>
            </div>
        </div>
    <?php endif; ?>
    <div class="chat-voice-modal" id="chat-voice-modal" hidden>
        <div class="chat-voice-modal-backdrop"></div>
        <div class="chat-voice-modal-dialog" role="dialog" aria-modal="true" aria-label="ضبط پیام صوتی">
            <div class="chat-voice-modal-eyebrow">ضبط پیام صوتی</div>
            <div class="chat-voice-modal-status" id="chat-voice-modal-status">در حال ضبط پیام صوتی...</div>
            <div class="chat-voice-modal-timer" id="chat-voice-modal-timer">00:00</div>
            <div class="chat-voice-modal-note">بعد از پایان ضبط، روی «ارسال» بزنید. اگر منصرف شدید، «لغو» را انتخاب کنید.</div>
            <div class="chat-voice-modal-actions">
                <button type="button" class="chat-voice-modal-button is-cancel" id="chat-voice-modal-cancel">لغو</button>
                <button type="button" class="chat-voice-modal-button is-send" id="chat-voice-modal-send">ارسال</button>
            </div>
        </div>
    </div>
    <div id="chat-date-float" class="chat-date-float" hidden></div>
    <div class="chat-box" id="chat-box"></div>
    <form id="chat-form" autocomplete="off" class="chat-form" enctype="multipart/form-data">
        <div class="chat-edit-bar" id="chat-edit-bar" hidden>
            <span class="chat-edit-label" id="chat-edit-label">در حال ویرایش پیام</span>
            <button type="button" class="chat-edit-cancel" id="chat-edit-cancel">انصراف</button>
        </div>
        <div class="chat-reply-bar" id="chat-reply-bar" hidden>
            <div class="chat-reply-meta">
                <span class="chat-reply-label">پاسخ به <span id="chat-reply-author">پیام</span></span>
                <span class="chat-reply-text" id="chat-reply-text"></span>
            </div>
            <button type="button" class="chat-reply-cancel" id="chat-reply-cancel">انصراف</button>
        </div>
        <div class="chat-record-bar" id="chat-record-bar" hidden>
            <span class="chat-record-dot" aria-hidden="true"></span>
            <span class="chat-record-label" id="chat-record-label">در حال ضبط پیام صوتی... دکمه را نگه دارید و با رها کردن آن، پیام ارسال می‌شود.</span>
        </div>
        <div class="chat-attachment-preview" id="chat-attachment-preview" hidden>
            <img src="" alt="" class="chat-attachment-thumb" id="chat-attachment-thumb">
            <video class="chat-attachment-thumb chat-attachment-video" id="chat-attachment-video" muted playsinline hidden></video>
            <div class="chat-attachment-meta">
                <span class="chat-attachment-name" id="chat-attachment-name"></span>
                <span class="chat-attachment-note" id="chat-attachment-note">
                    حداکثر تصویر: <?=htmlspecialchars(app_format_upload_limit_label(app_effective_image_upload_max_bytes($myEmail)))?>
                    <?php if ($canUploadVideo): ?>
                        | حداکثر ویدیو: <?=htmlspecialchars(app_format_upload_limit_label(app_effective_video_upload_max_bytes($myEmail)))?>
                    <?php endif; ?>
                    | حداکثر فایل صوتی: <?=htmlspecialchars(app_format_upload_limit_label(APP_AUDIO_UPLOAD_MAX_BYTES))?>
                    | حداکثر PDF: <?=htmlspecialchars(app_format_upload_limit_label(APP_PDF_UPLOAD_MAX_BYTES))?>
                    | فایل شما پس از <?=htmlspecialchars((string) app_effective_media_retention_hours($myEmail))?> ساعت از سرور حذف می‌شود.
                </span>
            </div>
            <button type="button" class="chat-attachment-remove" id="chat-attachment-remove" aria-label="حذف فایل">×</button>
        </div>
        <div class="chat-sticker-backdrop" id="chat-sticker-backdrop" hidden></div>
        <div class="chat-sticker-picker" id="chat-sticker-picker" hidden>
            <div class="chat-sticker-picker-handle" aria-hidden="true"></div>
            <div class="chat-sticker-picker-header">
                <span class="chat-sticker-picker-title">ایموجی‌ها</span>
                <button type="button" class="chat-sticker-picker-close" id="chat-sticker-close" aria-label="بستن ایموجی‌ها">×</button>
            </div>
            <div class="chat-sticker-grid" id="chat-sticker-grid"></div>
        </div>
        <div id="chat-bar">
            <input type="file" id="image-input" accept="<?=htmlspecialchars($canUploadVideo ? 'image/*,.heic,.heif,video/*,audio/*,audio/mpeg,audio/mp3,audio/mp4,audio/x-m4a,.mp3,.m4a,application/pdf,.pdf' : 'image/*,.heic,.heif,audio/*,audio/mpeg,audio/mp3,audio/mp4,audio/x-m4a,.mp3,.m4a,application/pdf,.pdf')?>" hidden>
            <button type="button" id="chat-sticker-button" class="chat-attach-button chat-sticker-button" title="افزودن ایموجی" aria-label="افزودن ایموجی">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20Zm-3.25-12a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5Zm6.5 0a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5ZM8.8 14.8a1 1 0 1 0-1.6 1.2A6.16 6.16 0 0 0 12 18.3c1.92 0 3.71-.87 4.8-2.3a1 1 0 1 0-1.6-1.2A4.14 4.14 0 0 1 12 16.3a4.14 4.14 0 0 1-3.2-1.5Z"/>
                </svg>
            </button>
            <textarea id="msg" placeholder="پیام خود را بنویسید..." rows="1"></textarea>
            <button type="button" id="attach-image-button" class="chat-attach-button" title="<?=htmlspecialchars($canUploadVideo ? 'افزودن تصویر، ویدیو، فایل صوتی یا PDF' : 'افزودن تصویر، فایل صوتی یا PDF')?>" aria-label="<?=htmlspecialchars($canUploadVideo ? 'افزودن تصویر، ویدیو، فایل صوتی یا PDF' : 'افزودن تصویر، فایل صوتی یا PDF')?>">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M16.5 6.5v8.75a4.25 4.25 0 1 1-8.5 0v-9.5a2.75 2.75 0 1 1 5.5 0v8.5a1.25 1.25 0 1 1-2.5 0V7.5h1.5v6.75a.25.25 0 1 0 .5 0v-8.5a1.25 1.25 0 1 0-2.5 0v9.5a2.75 2.75 0 1 0 5.5 0V6.5h1.5z"/>
                </svg>
            </button>
            <button type="submit" id="send-btn" title="ارسال پیام" aria-label="ارسال پیام">
                <span class="chat-send-icon" id="send-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                    <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/>
                </svg>
                </span>
                <span class="chat-mic-icon" id="mic-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24">
                        <path d="M12 15.5a3.5 3.5 0 0 0 3.5-3.5V6.5a3.5 3.5 0 1 0-7 0V12a3.5 3.5 0 0 0 3.5 3.5zm6-3.5a1 1 0 1 1 2 0 8 8 0 0 1-7 7.94V22h2a1 1 0 1 1 0 2H9a1 1 0 1 1 0-2h2v-2.06A8 8 0 0 1 4 12a1 1 0 0 1 2 0 6 6 0 1 0 12 0z"/>
                    </svg>
                </span>
            </button>
        </div>
    </form>
</div>
<script nonce="<?=app_csp_nonce()?>">
window.CHAT_TYPE = "<?=htmlspecialchars($chatType)?>";
window.CSRF_TOKEN = "<?=htmlspecialchars(csrf_token())?>";
window.API_URL = new URL(<?=json_encode(app_url('api'), JSON_UNESCAPED_UNICODE | JSON_HEX_TAG)?>, window.location.origin).toString();
window.MY_EMAIL = "<?=htmlspecialchars($myEmail)?>";
window.EMAIL_NAME_MAP = <?=json_encode($emailMap, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG)?>;
window.EMAIL_AVATAR_MAP = <?=json_encode($emailAvatarMap, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG)?>;
window.CHAT_IMAGE_MAX_BYTES = <?=json_encode(app_effective_image_upload_max_bytes($myEmail))?>;
window.CHAT_IMAGE_MAX_LABEL = <?=json_encode(app_format_upload_limit_label(app_effective_image_upload_max_bytes($myEmail)), JSON_UNESCAPED_UNICODE | JSON_HEX_TAG)?>;
window.CHAT_ENABLE_VIDEO_UPLOADS = <?=json_encode($canUploadVideo)?>;
window.CHAT_VIDEO_MAX_BYTES = <?=json_encode(app_effective_video_upload_max_bytes($myEmail))?>;
window.CHAT_VIDEO_MAX_LABEL = <?=json_encode(app_format_upload_limit_label(app_effective_video_upload_max_bytes($myEmail)), JSON_UNESCAPED_UNICODE | JSON_HEX_TAG)?>;
window.CHAT_AUDIO_MAX_BYTES = <?=json_encode(APP_AUDIO_UPLOAD_MAX_BYTES)?>;
window.CHAT_AUDIO_MAX_LABEL = <?=json_encode(app_format_upload_limit_label(APP_AUDIO_UPLOAD_MAX_BYTES), JSON_UNESCAPED_UNICODE | JSON_HEX_TAG)?>;
window.CHAT_PDF_MAX_BYTES = <?=json_encode(APP_PDF_UPLOAD_MAX_BYTES)?>;
window.CHAT_PDF_MAX_LABEL = <?=json_encode(app_format_upload_limit_label(APP_PDF_UPLOAD_MAX_BYTES), JSON_UNESCAPED_UNICODE | JSON_HEX_TAG)?>;
window.CHAT_IMAGE_OPTIMIZE_CONFIG = <?=json_encode([
    'maxDimension' => APP_IMAGE_MAX_DIMENSION,
    'jpegQuality' => APP_IMAGE_JPEG_QUALITY / 100,
    'webpQuality' => APP_IMAGE_WEBP_QUALITY / 100,
], JSON_UNESCAPED_UNICODE | JSON_HEX_TAG)?>;
window.CHAT_ENABLE_VOICE_MESSAGES = true;
window.CHAT_VOICE_MAX_BYTES = <?=json_encode(APP_VOICE_UPLOAD_MAX_BYTES)?>;
window.CHAT_VOICE_MAX_DURATION_SECONDS = <?=json_encode(APP_VOICE_MAX_DURATION_SECONDS)?>;
window.CHAT_VOICE_RECORDING_BITS_PER_SECOND = <?=json_encode(APP_VOICE_RECORDING_BITS_PER_SECOND)?>;
window.CHAT_ENABLE_VOICE_CALLS = <?=json_encode($chatType === 'direct' && isset($otherUser) && app_user_exists($otherUser))?>;
window.CHAT_ENABLE_VIDEO_CALLS = <?=json_encode($chatType === 'direct' && isset($otherUser) && app_user_exists($otherUser))?>;
window.CHAT_ENABLE_SPECIAL_VIDEO_CALLS = <?=json_encode($canUseSpecialVideoCall && isset($otherUser) && app_user_exists($otherUser))?>;
window.CHAT_SPECIAL_VIDEO_CALL_URL = <?=json_encode(app_url('videocall.php'), JSON_UNESCAPED_UNICODE | JSON_HEX_TAG)?>;
window.CHAT_WEBRTC_ICE_SERVERS = <?=json_encode(app_webrtc_ice_servers(), JSON_UNESCAPED_UNICODE | JSON_HEX_TAG)?>;
window.CHAT_WEBRTC_HAS_TURN = <?=json_encode(app_webrtc_has_turn_server())?>;
window.CHAT_CALL_AUDIO_MAX_BYTES = <?=json_encode(APP_CALL_AUDIO_MAX_BYTES)?>;
window.CHAT_CALL_AUDIO_MAX_DURATION_SECONDS = <?=json_encode(APP_CALL_AUDIO_MAX_DURATION_SECONDS)?>;
window.CHAT_CALL_VIDEO_MAX_BYTES = <?=json_encode(APP_CALL_VIDEO_MAX_BYTES)?>;
window.CHAT_CALL_VIDEO_MAX_DURATION_SECONDS = <?=json_encode(APP_CALL_VIDEO_MAX_DURATION_SECONDS)?>;
window.CHAT_MEDIA_RETENTION_HOURS = <?=json_encode(app_effective_media_retention_hours($myEmail))?>;
window.THREAD_LAST_READ_BEFORE_OPEN = <?=json_encode($threadLastReadBeforeOpen)?>;
window.CHAT_AUTO_ANSWER_SESSION_ID = <?=json_encode($autoAnswerCallSessionId, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG)?>;
window.CHAT_CRYPTO_AUTO_INIT = false;
window.CHAT_CRYPTO_ALLOW_PASSWORD_PROMPT = false;
window.CURRENT_USER_CRYPTO = <?=json_encode([
    'email' => $myEmail,
    'cryptoVersion' => is_array($myUser) ? ($myUser['crypto_version'] ?? null) : null,
    'publicKey' => is_array($myUser) ? ($myUser['public_key'] ?? null) : null,
    'privateKeyBox' => is_array($myUser) ? ($myUser['private_key_box'] ?? null) : null,
], JSON_UNESCAPED_UNICODE | JSON_HEX_TAG)?>;
<?php if ($chatType === 'group'): ?>
window.GROUP_ID = "<?=htmlspecialchars($groupId)?>";
window.GROUP_NAME = <?=json_encode($threadTitle, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG)?>;
window.GROUP_MEMBER_KEYS = <?=json_encode($groupPublicKeys, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG)?>;
window.IS_GROUP_ADMIN = <?=json_encode(app_group_is_admin($group, $myEmail))?>;
<?php else: ?>
window.CHAT_CID = "<?=htmlspecialchars(build_cid($user1, $user2))?>";
window.OTHER_EMAIL = "<?=htmlspecialchars($otherUser)?>";
window.OTHER_PUBLIC_KEY = <?=json_encode($otherUserPublicKey, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG)?>;
window.CHAT_HEADER_AVATAR_URL = <?=json_encode($headerAvatarUrl, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG)?>;
window.CHAT_HEADER_AVATAR_INITIAL = <?=json_encode($headerAvatarInitial, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG)?>;
window.CHAT_HEADER_TITLE = <?=json_encode($threadTitle, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG)?>;
<?php endif; ?>
</script>
<script src="assets/site.js?v=<?=filemtime(__DIR__.'/assets/site.js')?>"></script>
<script src="assets/crypto.js?v=<?=filemtime(__DIR__.'/assets/crypto.js')?>"></script>
<script src="assets/app.js?v=<?=filemtime(__DIR__.'/assets/app.js')?>"></script>
<?=app_render_page_loader_script()?>
<?php if ($chatType === 'direct'): ?>
<script nonce="<?=app_csp_nonce()?>">
document.addEventListener('DOMContentLoaded', function() {
    var bannerNode = document.getElementById('chat-security-banner');
    var bannerTextNode = document.getElementById('chat-security-banner-text');
    var bannerAction = document.getElementById('chat-security-banner-action');
    var peerEmail = String(window.OTHER_EMAIL || '').trim().toLowerCase();
    var peerPublicKey = window.OTHER_PUBLIC_KEY || null;

    if (!bannerNode || !bannerTextNode || !bannerAction || !peerEmail || !peerPublicKey) {
        return;
    }

    if (!window.ChatCrypto || typeof window.ChatCrypto.getPublicKeyFingerprint !== 'function' || typeof window.ChatCrypto.getPublicKeyFingerprintRaw !== 'function') {
        return;
    }

    window.CHAT_DIRECT_KEY_TRUST_REQUIRED = false;
    window.CHAT_DIRECT_KEY_TRUST_FINGERPRINT = '';

    var trustStorageKey = 'chat_trusted_key_fingerprint:' + peerEmail;

    function readTrustedFingerprint() {
        try {
            return window.localStorage.getItem(trustStorageKey);
        } catch (error) {
            return null;
        }
    }

    function writeTrustedFingerprint(value) {
        try {
            window.localStorage.setItem(trustStorageKey, value);
        } catch (error) {
        }
    }

    Promise.all([
        window.ChatCrypto.getPublicKeyFingerprintRaw(peerPublicKey),
        window.ChatCrypto.getPublicKeyFingerprint(peerPublicKey)
    ]).then(function(results) {
        var rawFingerprint = results[0];
        var displayFingerprint = results[1];
        var trustedFingerprint = readTrustedFingerprint();

        if (!trustedFingerprint) {
            writeTrustedFingerprint(rawFingerprint);
            return;
        }

        if (trustedFingerprint === rawFingerprint) {
            window.CHAT_DIRECT_KEY_TRUST_REQUIRED = false;
            return;
        }

        window.CHAT_DIRECT_KEY_TRUST_REQUIRED = true;
        window.CHAT_DIRECT_KEY_TRUST_FINGERPRINT = displayFingerprint;
        bannerTextNode.textContent = 'کلید رمزنگاری این مخاطب نسبت به آخرین باری که دیده بودید تغییر کرده است. قبل از ارسال اطلاعات حساس، هویت او را از یک راه مطمئن بررسی کنید. اثر انگشت جدید: ' + displayFingerprint;
        bannerNode.hidden = false;
        bannerAction.textContent = 'اعتماد به کلید جدید';
        bannerAction.onclick = function() {
            writeTrustedFingerprint(rawFingerprint);
            window.CHAT_DIRECT_KEY_TRUST_REQUIRED = false;
            window.CHAT_DIRECT_KEY_TRUST_FINGERPRINT = displayFingerprint;
            bannerNode.hidden = true;
        };
    }).catch(function() {
    });
});
</script>
<?php endif; ?>
<?php if ($chatType === 'group'): ?>
<script nonce="<?=app_csp_nonce()?>">
document.addEventListener('DOMContentLoaded', function() {
    const disclosure = document.querySelector('.group-info-disclosure');
    const closeButton = document.getElementById('group-info-close');
    const backdrop = document.getElementById('group-info-backdrop');
    const groupInfoBody = disclosure ? disclosure.querySelector('.group-info-body') : null;
    const accordionSections = disclosure ? Array.from(disclosure.querySelectorAll('.group-modal-section')) : [];

    if (!disclosure) {
        return;
    }

    function syncDisclosureState() {
        document.body.classList.toggle('group-info-open', disclosure.open);
    }

    function closeDisclosure() {
        disclosure.open = false;
        syncDisclosureState();
    }

    if (closeButton) {
        closeButton.addEventListener('click', closeDisclosure);
    }

    if (backdrop) {
        backdrop.addEventListener('click', closeDisclosure);
    }

    const gearTrigger = document.getElementById('group-info-trigger');
    if (gearTrigger) {
        gearTrigger.addEventListener('click', function() {
            disclosure.open = true;
            syncDisclosureState();
        });
    }

    disclosure.addEventListener('toggle', syncDisclosureState);
    document.addEventListener('keydown', function(event) {
        if (event.key === 'Escape' && disclosure.open) {
            closeDisclosure();
        }
    });

    function accordionContent(section) {
        return section ? section.querySelector('.group-modal-section-content') : null;
    }

    function visibleBodyChildren() {
        if (!groupInfoBody) {
            return [];
        }

        return Array.from(groupInfoBody.children).filter(function(child) {
            if (child.classList.contains('group-info-close')) {
                return false;
            }

            const styles = window.getComputedStyle(child);
            return styles.display !== 'none' && styles.position !== 'absolute';
        });
    }

    function accordionOpenHeight(section) {
        const content = accordionContent(section);
        const summary = section ? section.querySelector('.group-modal-section-summary') : null;
        if (!section || !content || !summary) {
            return 0;
        }

        let limit = Math.round(window.innerHeight * (window.innerWidth <= 600 ? 0.4 : 0.46));

        if (groupInfoBody) {
            const bodyStyles = window.getComputedStyle(groupInfoBody);
            const gap = parseFloat(bodyStyles.rowGap || bodyStyles.gap || '0') || 0;
            const bodyChildren = visibleBodyChildren();
            const visibleCount = bodyChildren.length;
            const siblingHeights = bodyChildren.reduce(function(total, child) {
                if (child === section) {
                    return total;
                }
                return total + child.getBoundingClientRect().height;
            }, 0);
            const summaryHeight = summary.getBoundingClientRect().height;
            const totalGap = Math.max(0, (visibleCount - 1) * gap);
            const available = groupInfoBody.clientHeight - siblingHeights - summaryHeight - totalGap - 12;

            if (available > 0) {
                limit = Math.min(limit, available);
            }
        }

        return Math.max(120, Math.min(content.scrollHeight, limit));
    }

    function syncOpenAccordionHeights() {
        accordionSections.forEach(function(section) {
            if (!section.classList.contains('is-open')) {
                return;
            }

            const content = accordionContent(section);
            if (!content) {
                return;
            }

            content.style.height = accordionOpenHeight(section) + 'px';
        });
    }

    function finalizeAccordionState(section, open) {
        const content = accordionContent(section);
        if (!section || !content) {
            return;
        }

        section.classList.remove('is-opening', 'is-closing');
        if (open) {
            section.classList.add('is-open');
            section.open = true;
            content.style.height = accordionOpenHeight(section) + 'px';
            return;
        }

        section.classList.remove('is-open');
        section.open = false;
        content.style.height = '0px';
    }

    function animateAccordion(section, open) {
        const content = accordionContent(section);
        if (!section || !content) {
            return;
        }

        const isOpen = section.classList.contains('is-open') || section.classList.contains('is-opening');
        if (open === isOpen && !section.classList.contains('is-closing')) {
            return;
        }

        content.style.transition = 'none';
        const currentHeight = open ? 0 : content.getBoundingClientRect().height;
        content.style.height = currentHeight + 'px';
        content.offsetHeight;
        content.style.transition = '';

        section.classList.remove('is-open', 'is-opening', 'is-closing');
        if (open) {
            section.open = true;
            section.classList.add('is-opening');
        } else {
            section.classList.add('is-closing');
        }

        const targetHeight = open ? accordionOpenHeight(section) : 0;
        requestAnimationFrame(function() {
            content.style.height = targetHeight + 'px';
        });

        let finished = false;
        const done = function() {
            if (finished) {
                return;
            }
            finished = true;
            content.removeEventListener('transitionend', onEnd);
            finalizeAccordionState(section, open);
        };
        const onEnd = function(event) {
            if (event.target === content && event.propertyName === 'height') {
                done();
            }
        };

        content.addEventListener('transitionend', onEnd);
        window.setTimeout(done, 420);
    }

    function closeOtherAccordions(activeSection) {
        accordionSections.forEach(function(section) {
            if (section !== activeSection) {
                animateAccordion(section, false);
                section.classList.add('is-sibling-hidden');
            }
        });
        if (groupInfoBody) {
            groupInfoBody.classList.add('has-open-section');
        }
    }

    function showAllAccordionSummaries() {
        accordionSections.forEach(function(section) {
            section.classList.remove('is-sibling-hidden');
        });
        if (groupInfoBody) {
            groupInfoBody.classList.remove('has-open-section');
        }
    }

    accordionSections.forEach(function(section) {
        const summary = section.querySelector('.group-modal-section-summary');
        const content = accordionContent(section);
        if (!summary || !content) {
            return;
        }

        const startsOpen = section.hasAttribute('open');
        section.classList.remove('is-open', 'is-opening', 'is-closing');
        if (startsOpen) {
            section.classList.add('is-open');
            content.style.height = accordionOpenHeight(section) + 'px';
        } else {
            section.open = false;
            content.style.height = '0px';
        }

        summary.addEventListener('click', function(event) {
            event.preventDefault();
            const shouldOpen = !section.classList.contains('is-open') && !section.classList.contains('is-opening');
            if (shouldOpen) {
                closeOtherAccordions(section);
            } else {
                showAllAccordionSummaries();
            }
            animateAccordion(section, shouldOpen);
        });
    });

    const initiallyOpenSections = accordionSections.filter(function(section) {
        return section.classList.contains('is-open');
    });
    if (initiallyOpenSections.length > 1) {
        initiallyOpenSections.slice(1).forEach(function(section) {
            finalizeAccordionState(section, false);
        });
    }
    if (initiallyOpenSections.length >= 1) {
        const openSection = initiallyOpenSections[0];
        accordionSections.forEach(function(section) {
            if (section !== openSection) {
                section.classList.add('is-sibling-hidden');
            }
        });
        if (groupInfoBody) {
            groupInfoBody.classList.add('has-open-section');
        }
    }

    document.querySelectorAll('.group-member-remove-form').forEach(function(form) {
        form.addEventListener('submit', function(event) {
            if (!window.confirm('آیا حذف این عضو از گروه را تأیید می‌کنید؟')) {
                event.preventDefault();
            }
        });
    });

    window.addEventListener('resize', syncOpenAccordionHeights);
    disclosure.addEventListener('toggle', function() {
        if (disclosure.open) {
            window.requestAnimationFrame(syncOpenAccordionHeights);
        }
    });

    syncDisclosureState();
    syncOpenAccordionHeights();
});
</script>
<?php endif; ?>
<?php if ($chatType === 'group' && app_group_is_admin($group, $myEmail)): ?>
<script nonce="<?=app_csp_nonce()?>">
document.addEventListener('DOMContentLoaded', function() {
    const memberInput = document.getElementById('manage-member-email');
    const addButton = document.getElementById('manage-member-add');
    const hiddenMembersNode = document.getElementById('manage-hidden-members');
    const feedbackNode = document.getElementById('manage-group-feedback');
    const manageForm = document.getElementById('group-manage-form');

    if (!memberInput || !addButton || !hiddenMembersNode || !manageForm) {
        return;
    }

    function showFeedback(message, isError) {
        if (!feedbackNode) {
            return;
        }
        if (!message) {
            feedbackNode.style.display = 'none';
            feedbackNode.textContent = '';
            feedbackNode.classList.remove('is-error');
            return;
        }
        feedbackNode.style.display = 'block';
        feedbackNode.textContent = message;
        feedbackNode.classList.toggle('is-error', !!isError);
    }

    function submitMember(email) {
        hiddenMembersNode.innerHTML = '';
        const input = document.createElement('input');
        input.type = 'hidden';
        input.name = 'group_members[]';
        input.value = email;
        hiddenMembersNode.appendChild(input);
        manageForm.submit();
    }

    async function addMemberFromInput() {
        const email = String(memberInput.value || '').trim().toLowerCase();
        if (!email) {
            showFeedback('ایمیل عضو را وارد کنید.', true);
            return;
        }
        if (email === String(window.MY_EMAIL || '').toLowerCase()) {
            showFeedback('شما از قبل عضو این گروه هستید.', true);
            return;
        }
        if (window.EMAIL_NAME_MAP && Object.prototype.hasOwnProperty.call(window.EMAIL_NAME_MAP, email)) {
            showFeedback('این کاربر از قبل در گروه است.', true);
            return;
        }

        addButton.disabled = true;
        showFeedback('در حال جستجوی کاربر...', false);
        try {
            const response = await fetch('<?=htmlspecialchars(app_url('api'))?>?action=search&q=' + encodeURIComponent(email));
            const result = await response.json();
            if (!Array.isArray(result) || result.length === 0) {
                showFeedback('هیچ کاربری با این ایمیل یافت نشد.', true);
                return;
            }

            submitMember(email);
        } catch (error) {
            showFeedback('جستجوی کاربر انجام نشد.', true);
        } finally {
            addButton.disabled = false;
        }
    }

    addButton.addEventListener('click', function() {
        addMemberFromInput();
    });
    memberInput.addEventListener('keydown', function(event) {
        if (event.key === 'Enter') {
            event.preventDefault();
            addMemberFromInput();
        }
    });
});
</script>
<?php endif; ?>
</body>
</html>
