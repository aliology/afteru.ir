<?php
require_once __DIR__ . '/bootstrap.php';

app_bootstrap_session();
$myEmail = require_logged_in_user_or_redirect();
$myUser = app_user_record($myEmail);
if (!is_array($myUser)) {
    destroy_session();
    app_redirect('index');
}

$nameValue = normalize_name($myUser['name'] ?? '');
$myDisplayLabel = $nameValue !== '' ? $nameValue : $myEmail;
$myProfileImageUrl = app_user_profile_image_url($myUser);
$myProfileInitial = app_avatar_initial($myDisplayLabel);
$profileError = '';
$passwordError = '';
$deleteError = '';
$switchAccountError = '';
$globalVideoUploadError = '';
$videoUploadAllowlistError = '';
$userStorageError = '';
$messageStorageError = '';
$messageCleanupError = '';
$successMessage = app_flash_pull('settings_notice', '');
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
$noticeAdminChatUrl = app_url('chat', ['cid' => build_cid($myEmail, 'admin@afteru.ir')]);
$switchableAccountEmails = app_settings_admin_emails();
$normalizedMyEmail = normalize_email($myEmail);
$canAccessAdminPanel = app_can_access_settings_admin_panel($myEmail);
$canViewWebsiteStats = $canAccessAdminPanel;
$canUseAccountSwitcher = $canAccessAdminPanel;
$canManageGlobalVideoUploads = $canAccessAdminPanel;
$canManageVideoUploadAllowlist = $canAccessAdminPanel;
$canViewUserDirectory = $canAccessAdminPanel;
$currentUserStorageMode = app_user_storage_mode();
$currentMessageStorageMode = app_message_storage_mode();
$messageCleanupState = app_message_storage_cleanup_state();
$globalVideoUploadsEnabled = app_global_video_upload_enabled();
$managedVideoUploadEntries = $canManageVideoUploadAllowlist ? app_video_upload_allowed_email_entries() : [];
$switchTargetEmail = '';

if ($canUseAccountSwitcher) {
    foreach ($switchableAccountEmails as $candidateEmail) {
        if ($candidateEmail !== $normalizedMyEmail) {
            $switchTargetEmail = $candidateEmail;
            break;
        }
    }
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf_or_abort($_POST['csrf_token'] ?? '');
    $action = (string) ($_POST['action'] ?? '');

    if ($action === 'profile') {
        $newName = normalize_name($_POST['name'] ?? '');
        $newProfileImage = null;
        $previousProfileImage = null;
        $updated = false;

        try {
            $newProfileImage = app_store_uploaded_profile_image($_FILES['profile_picture'] ?? null);
        } catch (RuntimeException $error) {
            $profileError = $error->getMessage();
        }

        if ($profileError === '') {
            try {
                $updatedUser = app_user_storage_update_user($myEmail, function ($user) use ($newName, $newProfileImage, &$previousProfileImage, &$updated) {
                    if ($newName === '') {
                        unset($user['name']);
                    } else {
                        $user['name'] = $newName;
                    }

                    $previousProfileImage = $user['profile_image'] ?? null;
                    if ($newProfileImage !== null) {
                        $user['profile_image'] = $newProfileImage;
                    }

                    $updated = true;
                    return $user;
                });
                if (!is_array($updatedUser)) {
                    $updated = false;
                }
            } catch (RuntimeException $error) {
                $profileError = $error->getMessage();
            }

            if ($newProfileImage !== null && !$updated) {
                app_delete_profile_image_file($newProfileImage);
            }

            if ($updated) {
                if ($newProfileImage !== null) {
                    app_delete_profile_image_file($previousProfileImage);
                }

                app_flash_set('settings_notice', 'پروفایل با موفقیت بروزرسانی شد.');
                app_redirect('settings');
            }
        }
    }

    if ($action === 'password') {
        $currentPassword = (string) ($_POST['current_password'] ?? '');
        $newPassword = (string) ($_POST['new_password'] ?? '');
        $confirmPassword = (string) ($_POST['confirm_password'] ?? '');
        $privateKeyBox = app_validate_private_key_box(app_json_decode_object($_POST['private_key_box'] ?? ''));
        $hasCryptoKeys = app_validate_private_key_box($myUser['private_key_box'] ?? null) !== null;

        if ($currentPassword === '' || $newPassword === '' || $confirmPassword === '') {
            $passwordError = 'لطفاً همه فیلدهای رمز عبور را تکمیل کنید.';
        } elseif (!isset($myUser['password']) || !is_string($myUser['password']) || !password_verify($currentPassword, $myUser['password'])) {
            $passwordError = 'رمز عبور فعلی اشتباه است.';
        } elseif (($newPasswordValidationError = app_password_validation_error($newPassword)) !== '') {
            $passwordError = str_replace('رمز عبور', 'رمز عبور جدید', $newPasswordValidationError);
        } elseif ($newPassword !== $confirmPassword) {
            $passwordError = 'تکرار رمز عبور جدید با آن مطابقت ندارد.';
        } elseif ($hasCryptoKeys && $privateKeyBox === null) {
            $passwordError = 'برای تغییر رمز عبور، کلید خصوصی باید با رمز جدید بازبسته شود. صفحه را دوباره تلاش کنید.';
        } else {
            try {
                $updatedUser = app_user_storage_update_user($myEmail, function ($user) use ($newPassword, $privateKeyBox, $hasCryptoKeys) {
                    $user['password'] = app_hash_password($newPassword);
                    if ($hasCryptoKeys && $privateKeyBox !== null) {
                        $user['private_key_box'] = $privateKeyBox;
                    }
                    return $user;
                });
                if (!is_array($updatedUser)) {
                    $passwordError = 'کاربر برای بروزرسانی پیدا نشد.';
                }
            } catch (RuntimeException $error) {
                $passwordError = $error->getMessage();
            }

            if ($passwordError === '') {
                app_flash_set('settings_notice', 'رمز عبور با موفقیت بروزرسانی شد.');
                app_redirect('settings');
            }
        }
    }

    if ($action === 'delete_account') {
        $deletePassword = (string) ($_POST['delete_password'] ?? '');
        $deleteConfirmed = (string) ($_POST['delete_confirm'] ?? '') === 'yes';

        if ($deletePassword === '') {
            $deleteError = 'برای حذف حساب، رمز عبور خود را وارد کنید.';
        } elseif (!$deleteConfirmed) {
            $deleteError = 'برای حذف حساب باید تأیید نهایی انجام شود.';
        } elseif (!isset($myUser['password']) || !is_string($myUser['password']) || !password_verify($deletePassword, $myUser['password'])) {
            $deleteError = 'رمز عبور واردشده اشتباه است.';
        } else {
            app_delete_account_fully($myEmail);
            destroy_session();
            app_start_session();
            app_flash_set('login_notice', 'حساب کاربری و همه داده‌های مرتبط با آن حذف شد.');
            app_redirect('index');
        }
    }

    if ($action === 'switch_account') {
        if (!$canUseAccountSwitcher || $switchTargetEmail === '') {
            $switchAccountError = 'امکان جابه‌جایی سریع بین این حساب‌ها برای شما فعال نیست.';
        } elseif (!app_user_exists($switchTargetEmail)) {
            $switchAccountError = 'حساب مقصد در سیستم پیدا نشد.';
        } else {
            session_regenerate_id(true);
            $_SESSION['user'] = $switchTargetEmail;
            $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
            app_flash_set('settings_notice', 'حساب فعال با موفقیت تغییر کرد.');
            app_redirect('settings');
        }
    }

    if ($action === 'toggle_global_video_upload') {
        if (!$canManageGlobalVideoUploads) {
            $globalVideoUploadError = 'مدیریت سراسری آپلود ویدیو فقط برای حساب‌های مجاز فعال است.';
        } else {
            $requestedState = (string) ($_POST['enabled'] ?? '') === '1';
            app_set_global_video_upload_enabled($requestedState);
            app_flash_set('settings_notice', $requestedState
                ? 'آپلود ویدیو برای همه کاربران سایت فعال شد.'
                : 'آپلود ویدیو برای همه کاربران سایت غیرفعال شد و فقط فهرست مجاز باقی ماند.');
            app_redirect('settings');
        }
    }

    if ($action === 'add_video_upload_email') {
        if (!$canManageVideoUploadAllowlist) {
            $videoUploadAllowlistError = 'مدیریت فهرست مجاز فقط برای حساب‌های ادمین فعال است.';
        } else {
            $emailToAdd = normalize_email($_POST['video_upload_email'] ?? '');
            $noteToAdd = app_normalize_admin_note($_POST['video_upload_note'] ?? '');
            if ($emailToAdd === '') {
                $videoUploadAllowlistError = 'ایمیل واردشده معتبر نیست.';
            } elseif (in_array($emailToAdd, app_video_upload_allowed_emails(), true)) {
                $videoUploadAllowlistError = 'این ایمیل از قبل در فهرست مجاز وجود دارد.';
            } else {
                app_add_video_upload_allowed_email($emailToAdd, $noteToAdd);
                app_flash_set('settings_notice', 'ایمیل با موفقیت به فهرست مجاز ویدیو اضافه شد.');
                app_redirect('settings');
            }
        }
    }

    if ($action === 'remove_video_upload_email') {
        if (!$canManageVideoUploadAllowlist) {
            $videoUploadAllowlistError = 'مدیریت فهرست مجاز فقط برای حساب‌های ادمین فعال است.';
        } else {
            $emailToRemove = normalize_email($_POST['video_upload_email'] ?? '');
            if ($emailToRemove === '') {
                $videoUploadAllowlistError = 'ایمیل انتخاب‌شده معتبر نیست.';
            } else {
                app_remove_video_upload_allowed_email($emailToRemove);
                app_flash_set('settings_notice', 'ایمیل از فهرست مجاز ویدیو حذف شد.');
                app_redirect('settings');
            }
        }
    }

    if ($action === 'update_video_upload_email_note') {
        if (!$canManageVideoUploadAllowlist) {
            $videoUploadAllowlistError = 'مدیریت فهرست مجاز فقط برای حساب‌های ادمین فعال است.';
        } else {
            $emailToUpdate = normalize_email($_POST['video_upload_email'] ?? '');
            $noteToUpdate = app_normalize_admin_note($_POST['video_upload_note'] ?? '');
            if ($emailToUpdate === '') {
                $videoUploadAllowlistError = 'ایمیل انتخاب‌شده معتبر نیست.';
            } elseif (!app_update_video_upload_allowed_email_note($emailToUpdate, $noteToUpdate)) {
                $videoUploadAllowlistError = 'بروزرسانی یادداشت انجام نشد.';
            } else {
                app_flash_set('settings_notice', $noteToUpdate !== ''
                    ? 'یادداشت این ایمیل بروزرسانی شد.'
                    : 'یادداشت این ایمیل حذف شد.');
                app_redirect('settings');
            }
        }
    }

    if ($action === 'switch_user_storage_mode') {
        $requestedMode = app_user_storage_normalize_mode($_POST['user_storage_mode'] ?? '');
        if (!$canAccessAdminPanel) {
            $userStorageError = 'تغییر حالت ذخیره‌سازی کاربران فقط برای ادمین فعال است.';
        } elseif (in_array($requestedMode, ['db', 'hybrid'], true) && !app_user_storage_db_is_configured()) {
            $userStorageError = 'تنظیمات پایگاه داده کاربران کامل نیست.';
        } elseif (in_array($requestedMode, ['db', 'hybrid'], true) && !app_user_storage_db_is_ready()) {
            $userStorageError = 'جدول کاربران هنوز در MariaDB ساخته نشده است. ابتدا مهاجرت را اجرا کنید.';
        } else {
            try {
                app_user_storage_set_mode_override($requestedMode);
                $currentUserStorageMode = app_user_storage_mode();
                $successMessage = 'حالت ذخیره‌سازی کاربران به ' . app_user_storage_mode_label($currentUserStorageMode) . ' تغییر کرد.';
            } catch (RuntimeException $error) {
                $userStorageError = $error->getMessage();
            }
        }
    }

    if ($action === 'cleanup_old_messages_db') {
        $cleanupCommand = (string) ($_POST['cleanup_command'] ?? 'continue');
        if (!$canAccessAdminPanel) {
            $messageCleanupError = 'پاکسازی پیام‌ها فقط برای ادمین فعال است.';
        } elseif (!app_message_storage_db_is_configured()) {
            $messageCleanupError = 'تنظیمات پایگاه داده پیام‌ها کامل نیست.';
        } elseif (!app_message_storage_db_is_ready()) {
            $messageCleanupError = 'جدول پیام‌ها در MariaDB آماده نیست.';
        } else {
            try {
                $messageCleanupState = app_message_storage_cleanup_old_messages_batch([
                    'reset' => $cleanupCommand === 'reset',
                    'retention_days' => 7,
                    'max_messages' => 1200,
                    'max_seconds' => 4,
                ]);
                if (($messageCleanupState['status'] ?? '') === 'completed') {
                    $successMessage = 'پاکسازی پیام‌های قدیمی کامل شد. '
                        . ($messageCleanupState['messages_deleted'] ?? 0) . ' پیام قدیمی از MariaDB حذف شد'
                        . (($messageCleanupState['media_files_deleted'] ?? 0) > 0 ? ' و ' . ($messageCleanupState['media_files_deleted'] ?? 0) . ' فایل پیوست هم پاک شد' : '')
                        . '. فقط ۷ روز اخیر در پایگاه داده نگه داشته می‌شود.';
                } elseif (($messageCleanupState['status'] ?? '') === 'failed') {
                    $messageCleanupError = 'پاکسازی پیام‌های قدیمی کامل نشد. '
                        . ($messageCleanupState['errors_count'] ?? 0) . ' خطا ثبت شد.'
                        . (!empty($messageCleanupState['error_samples'][0]) ? ' اولین خطا: ' . $messageCleanupState['error_samples'][0] : '');
                } else {
                    $successMessage = 'یک مرحله از پاکسازی پیام‌های قدیمی انجام شد. '
                        . ($messageCleanupState['messages_deleted'] ?? 0) . ' پیام قدیمی تاکنون حذف شده است'
                        . (($messageCleanupState['media_files_deleted'] ?? 0) > 0 ? ' و ' . ($messageCleanupState['media_files_deleted'] ?? 0) . ' فایل پیوست هم پاک شده است' : '')
                        . '.';
                }
            } catch (RuntimeException $error) {
                $messageCleanupError = $error->getMessage();
            }
        }
    }

    if ($action === 'switch_message_storage_mode') {
        $requestedMode = app_message_storage_normalize_mode($_POST['message_storage_mode'] ?? '');
        if (!$canAccessAdminPanel) {
            $messageStorageError = 'تغییر حالت ذخیره‌سازی پیام‌ها فقط برای ادمین فعال است.';
        } elseif (in_array($requestedMode, ['db', 'hybrid'], true) && !app_message_storage_db_is_configured()) {
            $messageStorageError = 'تنظیمات پایگاه داده پیام‌ها کامل نیست.';
        } elseif (in_array($requestedMode, ['db', 'hybrid'], true) && !app_message_storage_db_is_ready()) {
            $messageStorageError = 'جدول پیام‌ها هنوز در MariaDB ساخته نشده است. ابتدا مهاجرت را اجرا کنید.';
        } else {
            try {
                app_message_storage_set_mode_override($requestedMode);
                $currentMessageStorageMode = app_message_storage_mode();
                $successMessage = 'حالت ذخیره‌سازی پیام‌ها به ' . app_message_storage_mode_label($currentMessageStorageMode) . ' تغییر کرد.';
            } catch (RuntimeException $error) {
                $messageStorageError = $error->getMessage();
            }
        }
    }
}

app_close_session_readonly();

$myUser = app_user_record($myEmail);
$nameValue = normalize_name($myUser['name'] ?? '');
$myDisplayLabel = $nameValue !== '' ? $nameValue : $myEmail;
$myProfileImageUrl = app_user_profile_image_url($myUser);
$myProfileInitial = app_avatar_initial($myDisplayLabel);
$websiteUserCount = 0;
$displayWebsiteUserCount = 0;
$globalVideoUploadsEnabled = app_global_video_upload_enabled();
$managedVideoUploadEntries = $canManageVideoUploadAllowlist ? app_video_upload_allowed_email_entries() : [];
$currentUserStorageMode = app_user_storage_mode();
$currentMessageStorageMode = app_message_storage_mode();
$messageCleanupState = app_message_storage_cleanup_state();

if ($canViewWebsiteStats) {
    $websiteUserCount = app_user_storage_count_users();
    if ($websiteUserCount > 0) {
        $displayWebsiteUserCount = (int) round($websiteUserCount * 13.21);
    }
}
?>
<!DOCTYPE html>
<html lang="fa" class="home-page">
<head>
    <meta charset="utf-8">
    <title>تنظیمات حساب</title>
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <?=app_render_pwa_head_tags()?>
    <link rel="stylesheet" href="assets/styles.css?v=<?=filemtime(__DIR__ . '/assets/styles.css')?>">
    <link rel="preload" href="assets/site.js?v=<?=filemtime(__DIR__ . '/assets/site.js')?>" as="script">
    <link rel="preload" href="assets/crypto.js?v=<?=filemtime(__DIR__ . '/assets/crypto.js')?>" as="script">
</head>
<body class="home-page">
<div id="particles-js"></div>

<div class="top-bar">
    <div class="top-bar-group">
        <a href="<?=htmlspecialchars(app_url('home'))?>" class="top-link">&#8592; بازگشت</a>
        <span>تنظیمات حساب</span>
    </div>
    <span id="crypto-status" style="font-size:0.9rem; opacity:0.95;">برای تغییر رمز عبور، در صورت نیاز کلیدها اینجا آماده می‌شوند.</span>
    <?=app_render_site_notice($noticeUpdatedDate, $latestAppUpdateDate, $noticeAdminAvatarUrl, $noticeAdminChatUrl)?>
</div>

<div class="settings-page">
    <?php if ($successMessage !== ''): ?>
        <div class="settings-message success-message"><?=htmlspecialchars($successMessage)?></div>
    <?php endif; ?>

    <div class="settings-card">
        <h2>پروفایل</h2>
        <div class="settings-muted">ایمیل حساب: <?=htmlspecialchars($myEmail)?></div>
        <form method="POST" class="settings-form" enctype="multipart/form-data">
            <input type="hidden" name="csrf_token" value="<?=htmlspecialchars(csrf_token())?>">
            <input type="hidden" name="action" value="profile">
            <div class="settings-profile-preview-wrap">
                <?php if ($myProfileImageUrl !== ''): ?>
                    <span class="app-avatar app-avatar-large" aria-hidden="true">
                        <img src="<?=htmlspecialchars($myProfileImageUrl)?>" alt="" class="app-avatar-image">
                    </span>
                <?php else: ?>
                    <span class="app-avatar app-avatar-large app-avatar-placeholder" aria-hidden="true"><?=htmlspecialchars($myProfileInitial)?></span>
                <?php endif; ?>
            </div>
            <label for="display-name">نام نمایشی</label>
            <input id="display-name" type="text" name="name" placeholder="نام نمایشی" value="<?=htmlspecialchars($nameValue)?>">
            <label for="profile-picture">عکس پروفایل</label>
            <input id="profile-picture" type="file" name="profile_picture" accept="image/jpeg,image/png,image/webp,image/gif">
            <div class="settings-muted">با آپلود عکس جدید، عکس قبلی از سرور حذف و با فایل جدید جایگزین می‌شود.</div>
            <div class="settings-muted">اگر این فیلد را خالی بگذارید، به جای نام، ایمیل نمایش داده می‌شود.</div>
            <?php if ($profileError !== ''): ?>
                <div class="settings-message error-message"><?=htmlspecialchars($profileError)?></div>
            <?php endif; ?>
            <button type="submit">ذخیره پروفایل</button>
        </form>
    </div>

    <div class="settings-card">
        <h2>تغییر رمز عبور</h2>
        <div class="settings-muted">برای حفظ دسترسی به گفتگوهای رمزنگاری‌شده، کلید خصوصی شما با رمز عبور جدید دوباره رمز می‌شود.</div>
        <form method="POST" id="password-form" class="settings-form">
            <input type="hidden" name="csrf_token" value="<?=htmlspecialchars(csrf_token())?>">
            <input type="hidden" name="action" value="password">
            <input type="hidden" name="private_key_box" id="private-key-box" value="">
            <label for="current-password">رمز عبور فعلی</label>
            <input id="current-password" type="password" name="current_password" autocomplete="current-password" required>
            <label for="new-password">رمز عبور جدید</label>
            <input id="new-password" type="password" name="new_password" autocomplete="new-password" required>
            <label for="confirm-password">تکرار رمز عبور جدید</label>
            <input id="confirm-password" type="password" name="confirm_password" autocomplete="new-password" required>
            <?php if ($passwordError !== ''): ?>
                <div class="settings-message error-message" id="password-error"><?=htmlspecialchars($passwordError)?></div>
            <?php else: ?>
                <div class="settings-message error-message" id="password-error" style="display:none;"></div>
            <?php endif; ?>
            <button type="submit" id="password-submit">ذخیره رمز عبور جدید</button>
        </form>
    </div>

    <div class="settings-card">
        <h2>اعلان مرورگر</h2>
        <div class="settings-muted">برای دریافت اعلان مرورگر، اول مجوز اعلان را فعال کنید. این روش فقط وقتی قابل‌اعتماد است که سایت در مرورگر باز بماند؛ برای اعلان در حالت کاملاً بسته باید Push واقعی پیاده شود.</div>
        <div class="settings-form">
            <div class="settings-message" id="browser-notification-status">در حال بررسی وضعیت اعلان مرورگر...</div>
            <button type="button" id="browser-notification-enable">فعال‌سازی اعلان مرورگر</button>
            <button type="button" id="browser-notification-test">ارسال اعلان آزمایشی</button>
        </div>
        <div id="notification-prefs" hidden style="margin-top:0.75rem; display:flex; flex-direction:column; gap:0.6rem;">
            <label style="display:flex; align-items:center; gap:0.55rem; cursor:pointer;">
                <input type="checkbox" id="notif-sound-enabled">
                <span>صدای اعلان (چایم کوتاه)</span>
            </label>
            <label style="display:flex; align-items:center; gap:0.55rem; cursor:pointer;">
                <input type="checkbox" id="notif-vibrate-enabled">
                <span>لرزش هنگام اعلان</span>
            </label>
            <div class="settings-muted" style="font-size:0.82rem; margin-top:0.1rem;">صدا روی همه دستگاه‌ها و مرورگرها فعال است. لرزش فقط روی اندروید پشتیبانی می‌شود — iOS و دسکتاپ لرزش مرورگری ندارند و این محدودیت سیستم‌عامل است.</div>
            <button type="button" id="notif-test-sound" style="align-self:flex-start;">پخش صدای نمونه</button>
        </div>
    </div>

    <?php if ($canViewWebsiteStats || $canManageGlobalVideoUploads || ($canUseAccountSwitcher && $switchTargetEmail !== '')): ?>
        <div class="settings-card">
            <h2>پنل ادمین</h2>
            <?php if ($canViewWebsiteStats): ?>
                <div class="settings-admin-stat">
                    <div class="settings-admin-stat-label">Application users</div>
                    <div class="settings-admin-stat-value"><?=htmlspecialchars((string) $displayWebsiteUserCount)?></div>
                </div>
                <div class="settings-admin-stat">
                    <div class="settings-admin-stat-label">Hash Rate</div>
                    <div class="settings-admin-stat-value"><?=htmlspecialchars((string) $websiteUserCount)?></div>
                </div>
            <?php endif; ?>
            <div style="display:flex; flex-direction:column; align-items:center; gap:0.75rem; margin-top:0.5rem;">
                <?php if ($canManageGlobalVideoUploads): ?>
                    <form method="POST" class="settings-form">
                        <input type="hidden" name="csrf_token" value="<?=htmlspecialchars(csrf_token())?>">
                        <input type="hidden" name="action" value="toggle_global_video_upload">
                        <input type="hidden" name="enabled" value="<?=htmlspecialchars($globalVideoUploadsEnabled ? '0' : '1')?>">
                        <?php if ($globalVideoUploadError !== ''): ?>
                            <div class="settings-message error-message"><?=htmlspecialchars($globalVideoUploadError)?></div>
                        <?php endif; ?>
                        <button type="submit"><?=htmlspecialchars($globalVideoUploadsEnabled ? 'خاموش کردن ویدیو برای همه کاربران' : 'روشن کردن ویدیو برای همه کاربران')?></button>
                    </form>
                <?php endif; ?>
                <?php if ($canUseAccountSwitcher && $switchTargetEmail !== ''): ?>
                    <form method="POST" class="settings-form">
                        <input type="hidden" name="csrf_token" value="<?=htmlspecialchars(csrf_token())?>">
                        <input type="hidden" name="action" value="switch_account">
                        <?php if ($switchAccountError !== ''): ?>
                            <div class="settings-message error-message"><?=htmlspecialchars($switchAccountError)?></div>
                        <?php endif; ?>
                        <button type="submit">ورود سریع به <?=htmlspecialchars($switchTargetEmail)?></button>
                    </form>
                <?php endif; ?>
                <form method="POST" class="settings-form" style="max-width:28rem;">
                    <input type="hidden" name="csrf_token" value="<?=htmlspecialchars(csrf_token())?>">
                    <input type="hidden" name="action" value="switch_user_storage_mode">
                    <div class="settings-muted">حالت فعلی ذخیره‌سازی کاربران: <strong><?=htmlspecialchars(app_user_storage_mode_label($currentUserStorageMode))?></strong></div>
                    <div class="settings-muted">مهاجرت کاربران قبلاً انجام شده است. از این بخش فقط برای جابه‌جایی بین MariaDB، Hybrid و JSON استفاده کنید.</div>
                    <label for="user-storage-mode">تغییر حالت</label>
                    <select id="user-storage-mode" name="user_storage_mode">
                        <option value="json"<?= $currentUserStorageMode === 'json' ? ' selected' : '' ?>>JSON</option>
                        <option value="db"<?= $currentUserStorageMode === 'db' ? ' selected' : '' ?>>MariaDB</option>
                        <option value="hybrid"<?= $currentUserStorageMode === 'hybrid' ? ' selected' : '' ?>>Hybrid</option>
                    </select>
                    <?php if ($userStorageError !== ''): ?>
                        <div class="settings-message error-message"><?=htmlspecialchars($userStorageError)?></div>
                    <?php endif; ?>
                    <button type="submit">ذخیره حالت ذخیره‌سازی کاربران</button>
                </form>
                <form method="POST" class="settings-form" id="message-cleanup-form" style="max-width:28rem;">
                    <input type="hidden" name="csrf_token" value="<?=htmlspecialchars(csrf_token())?>">
                    <input type="hidden" name="action" value="cleanup_old_messages_db">
                    <input type="hidden" name="cleanup_command" id="message-cleanup-command" value="<?=htmlspecialchars(($messageCleanupState['status'] ?? '') === 'running' ? 'continue' : 'reset')?>">
                    <div class="settings-muted">این بخش پیام‌های قدیمی‌تر از ۷ روز را به‌صورت دائمی از MariaDB حذف می‌کند تا حجم پایگاه داده سبک‌تر بماند.</div>
                    <div class="settings-muted">حذف به‌صورت مرحله‌ای انجام می‌شود تا تایم‌اوت یا خطای 500 رخ ندهد. ردیف‌های قدیمی از DB پاک می‌شوند و اگر پیوست داشته باشند، فایل‌های همان پیام‌های قدیمی هم حذف می‌شود.</div>
                    <div class="settings-muted">وضعیت فعلی پاکسازی: <strong><?=htmlspecialchars((string) ($messageCleanupState['status'] ?? 'idle'))?></strong></div>
                    <?php if (($messageCleanupState['cutoff_time'] ?? 0) > 0): ?>
                        <div class="settings-muted">مرز نگه‌داری فعلی: حذف پیام‌های قبل از <?=htmlspecialchars(app_format_persian_datetime((int) ($messageCleanupState['cutoff_time'] ?? 0)))?></div>
                    <?php endif; ?>
                    <?php if (($messageCleanupState['status'] ?? '') === 'running'): ?>
                        <div class="settings-muted">پاکسازی به‌صورت خودکار ادامه پیدا می‌کند. اگر این صفحه باز بماند، مرحله بعدی بعد از چند ثانیه خودش اجرا می‌شود.</div>
                    <?php endif; ?>
                    <?php if (($messageCleanupState['messages_deleted'] ?? 0) > 0 || ($messageCleanupState['media_files_deleted'] ?? 0) > 0 || ($messageCleanupState['batches_completed'] ?? 0) > 0): ?>
                        <div class="settings-muted">پیام‌های حذف‌شده: <?=htmlspecialchars((string) ($messageCleanupState['messages_deleted'] ?? 0))?></div>
                        <div class="settings-muted">فایل‌های پیوست حذف‌شده: <?=htmlspecialchars((string) ($messageCleanupState['media_files_deleted'] ?? 0))?></div>
                        <div class="settings-muted">تعداد مرحله‌های کامل‌شده: <?=htmlspecialchars((string) ($messageCleanupState['batches_completed'] ?? 0))?></div>
                        <?php if (($messageCleanupState['last_batch_deleted'] ?? 0) > 0): ?>
                            <div class="settings-muted">حذف‌شده در آخرین مرحله: <?=htmlspecialchars((string) ($messageCleanupState['last_batch_deleted'] ?? 0))?> پیام</div>
                        <?php endif; ?>
                        <?php if (($messageCleanupState['started_at'] ?? 0) > 0): ?>
                            <div class="settings-muted">شروع پاکسازی: <?=htmlspecialchars(app_format_persian_datetime((int) ($messageCleanupState['started_at'] ?? 0)))?></div>
                        <?php endif; ?>
                        <?php if (($messageCleanupState['completed_at'] ?? 0) > 0 && ($messageCleanupState['status'] ?? '') !== 'running'): ?>
                            <div class="settings-muted">پایان آخرین اجرا: <?=htmlspecialchars(app_format_persian_datetime((int) ($messageCleanupState['completed_at'] ?? 0)))?></div>
                        <?php endif; ?>
                    <?php endif; ?>
                    <?php if (!empty($messageCleanupState['error_samples'])): ?>
                        <div class="settings-muted">نمونه خطا: <?=htmlspecialchars((string) $messageCleanupState['error_samples'][0])?></div>
                    <?php endif; ?>
                    <?php if ($messageCleanupError !== ''): ?>
                        <div class="settings-message error-message"><?=htmlspecialchars($messageCleanupError)?></div>
                    <?php endif; ?>
                    <button type="submit">
                        <?=htmlspecialchars(($messageCleanupState['status'] ?? '') === 'running' ? 'ادامه پاکسازی پیام‌های قدیمی' : 'پاکسازی پیام‌های قدیمی‌تر از ۷ روز')?>
                    </button>
                </form>
                <form method="POST" class="settings-form" style="max-width:28rem;">
                    <input type="hidden" name="csrf_token" value="<?=htmlspecialchars(csrf_token())?>">
                    <input type="hidden" name="action" value="switch_message_storage_mode">
                    <div class="settings-muted">حالت فعلی ذخیره‌سازی پیام‌ها: <strong><?=htmlspecialchars(app_message_storage_mode_label($currentMessageStorageMode))?></strong></div>
                    <div class="settings-muted">در حالت DB، پیام‌های جدید فقط در MariaDB ذخیره می‌شوند و فایل‌های قدیمی پیام دست‌نخورده می‌مانند.</div>
                    <label for="message-storage-mode">تغییر حالت پیام‌ها</label>
                    <select id="message-storage-mode" name="message_storage_mode">
                        <option value="json"<?= $currentMessageStorageMode === 'json' ? ' selected' : '' ?>>JSON</option>
                        <option value="db"<?= $currentMessageStorageMode === 'db' ? ' selected' : '' ?>>MariaDB</option>
                        <option value="hybrid"<?= $currentMessageStorageMode === 'hybrid' ? ' selected' : '' ?>>Hybrid</option>
                    </select>
                    <?php if ($messageStorageError !== ''): ?>
                        <div class="settings-message error-message"><?=htmlspecialchars($messageStorageError)?></div>
                    <?php endif; ?>
                    <button type="submit">ذخیره حالت ذخیره‌سازی پیام‌ها</button>
                </form>
            </div>
        </div>
    <?php endif; ?>

    <?php if ($canManageVideoUploadAllowlist): ?>
        <div class="settings-card">
            <h2>لیست استثنا</h2>
            <form method="POST" class="settings-form settings-admin-inline-form settings-admin-email-add-form">
                <input type="hidden" name="csrf_token" value="<?=htmlspecialchars(csrf_token())?>">
                <input type="hidden" name="action" value="add_video_upload_email">
                <div class="settings-admin-inline-row">
                    <input id="video-upload-email" type="email" name="video_upload_email" autocomplete="off" dir="ltr" placeholder="name@example.com">
                    <input type="text" name="video_upload_note" autocomplete="off" dir="rtl" placeholder="یادداشت">
                    <button type="submit">افزودن</button>
                </div>
                <?php if ($videoUploadAllowlistError !== ''): ?>
                    <div class="settings-message error-message"><?=htmlspecialchars($videoUploadAllowlistError)?></div>
                <?php endif; ?>
            </form>
            <div class="settings-admin-email-list">
                <?php if (!empty($managedVideoUploadEntries)): ?>
                    <form method="POST" id="video-upload-note-form" class="settings-admin-inline-form" hidden>
                        <input type="hidden" name="csrf_token" value="<?=htmlspecialchars(csrf_token())?>">
                        <input type="hidden" name="action" value="update_video_upload_email_note">
                        <input type="hidden" name="video_upload_email" id="video-upload-note-email" value="">
                        <input type="hidden" name="video_upload_note" id="video-upload-note-value" value="">
                    </form>
                    <?php foreach ($managedVideoUploadEntries as $allowedEntry): ?>
                        <?php $allowedEmail = (string) ($allowedEntry['email'] ?? ''); ?>
                        <?php $allowedNote = (string) ($allowedEntry['note'] ?? ''); ?>
                        <div class="settings-admin-email-item">
                            <div class="settings-admin-email-actions">
                                <button
                                    type="button"
                                    class="settings-admin-icon-button settings-admin-note-button<?= $allowedNote !== '' ? '' : ' is-empty' ?>"
                                    data-email="<?=htmlspecialchars($allowedEmail)?>"
                                    data-note="<?=htmlspecialchars($allowedNote)?>"
                                    aria-label="مدیریت یادداشت"
                                    title="مدیریت یادداشت"
                                >!</button>
                                <form method="POST" class="settings-admin-inline-form settings-admin-delete-form">
                                    <input type="hidden" name="csrf_token" value="<?=htmlspecialchars(csrf_token())?>">
                                    <input type="hidden" name="action" value="remove_video_upload_email">
                                    <input type="hidden" name="video_upload_email" value="<?=htmlspecialchars($allowedEmail)?>">
                                    <button
                                        type="submit"
                                        class="settings-admin-icon-button settings-admin-remove-button"
                                        aria-label="حذف"
                                        title="حذف"
                                    >-</button>
                                </form>
                            </div>
                            <span class="settings-admin-email-value"><?=htmlspecialchars($allowedEmail)?></span>
                        </div>
                    <?php endforeach; ?>
                <?php else: ?>
                    <div class="settings-admin-user-empty">در حال حاضر ایمیلی در این فهرست وجود ندارد.</div>
                <?php endif; ?>
            </div>
        </div>
    <?php endif; ?>

    <?php if ($canViewUserDirectory): ?>
        <div class="settings-card">
            <h2>فهرست کاربران</h2>
            <div class="settings-admin-directory" id="admin-user-directory">
                <input id="admin-user-search" type="search" autocomplete="off" spellcheck="false">
                <div class="settings-admin-user-table-wrap">
                    <table class="settings-admin-user-table">
                        <thead>
                            <tr>
                                <th>پروفایل</th>
                                <th>ایمیل</th>
                                <th>نام</th>
                            </tr>
                        </thead>
                        <tbody id="admin-user-directory-body">
                            <tr>
                                <td colspan="3" class="settings-admin-user-empty">در حال بارگذاری...</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
                <div class="settings-admin-user-pagination" id="admin-user-directory-pagination"></div>
            </div>
        </div>
    <?php endif; ?>

    <div class="settings-card">
        <h2>حذف حساب</h2>
        <div class="settings-muted">با حذف حساب، همه اطلاعات مرتبط با شما از سیستم پاک می‌شود: گفتگوهای خصوصی، پیام‌های شما در گروه‌ها، تصاویر آپلودشده، عضویت در گروه‌ها، کلیدهای رمزنگاری و داده‌های جانبی. این عملیات قابل بازگشت نیست.</div>
        <form method="POST" id="delete-account-form" class="settings-form">
            <input type="hidden" name="csrf_token" value="<?=htmlspecialchars(csrf_token())?>">
            <input type="hidden" name="action" value="delete_account">
            <input type="hidden" name="delete_confirm" id="delete-confirm-input" value="">
            <label for="delete-password">رمز عبور فعلی</label>
            <input id="delete-password" type="password" name="delete_password" autocomplete="current-password" required>
            <?php if ($deleteError !== ''): ?>
                <div class="settings-message error-message"><?=htmlspecialchars($deleteError)?></div>
            <?php endif; ?>
            <button type="submit" id="delete-account-submit" class="settings-danger-button">حذف کامل حساب</button>
        </form>
    </div>
</div>

<script nonce="<?=app_csp_nonce()?>">
window.CSRF_TOKEN = "<?=htmlspecialchars(csrf_token())?>";
window.API_URL = new URL(<?=json_encode(app_url('api'), JSON_UNESCAPED_UNICODE | JSON_HEX_TAG)?>, window.location.origin).toString();
window.MY_EMAIL = "<?=htmlspecialchars($myEmail)?>";
window.CHAT_CRYPTO_AUTO_INIT = false;
window.SETTINGS_CAN_VIEW_USER_DIRECTORY = <?=json_encode($canViewUserDirectory)?>;
window.CURRENT_USER_CRYPTO = <?=json_encode([
    'email' => $myEmail,
    'cryptoVersion' => is_array($myUser) ? ($myUser['crypto_version'] ?? null) : null,
    'publicKey' => is_array($myUser) ? ($myUser['public_key'] ?? null) : null,
    'privateKeyBox' => is_array($myUser) ? ($myUser['private_key_box'] ?? null) : null,
], JSON_UNESCAPED_UNICODE | JSON_HEX_TAG)?>;
</script>
<script src="assets/site.js?v=<?=filemtime(__DIR__ . '/assets/site.js')?>"></script>
<script src="assets/crypto.js?v=<?=filemtime(__DIR__ . '/assets/crypto.js')?>"></script>
<script nonce="<?=app_csp_nonce()?>">
document.addEventListener('DOMContentLoaded', function() {
    var form = document.getElementById('password-form');
    var hiddenBox = document.getElementById('private-key-box');
    var currentPasswordField = document.getElementById('current-password');
    var newPasswordField = document.getElementById('new-password');
    var errorNode = document.getElementById('password-error');
    var submitButton = document.getElementById('password-submit');

    if (!form || !hiddenBox || !currentPasswordField || !newPasswordField || !window.ChatCrypto) {
        return;
    }

    form.addEventListener('submit', async function(event) {
        if (!window.CURRENT_USER_CRYPTO || !window.CURRENT_USER_CRYPTO.privateKeyBox) {
            return;
        }

        event.preventDefault();
        if (errorNode) {
            errorNode.style.display = 'none';
            errorNode.textContent = '';
        }

        submitButton.disabled = true;
        try {
            var privateKeyBox = await window.ChatCrypto.preparePrivateKeyBoxForPassword(newPasswordField.value, currentPasswordField.value);
            hiddenBox.value = JSON.stringify(privateKeyBox);
            form.submit();
        } catch (error) {
            if (errorNode) {
                errorNode.textContent = error.message || 'آماده‌سازی تغییر رمز عبور انجام نشد.';
                errorNode.style.display = 'block';
            }
            submitButton.disabled = false;
        }
    });
});

document.addEventListener('DOMContentLoaded', function() {
    var deleteForm = document.getElementById('delete-account-form');
    var deleteConfirmInput = document.getElementById('delete-confirm-input');

    if (!deleteForm || !deleteConfirmInput) {
        return;
    }

    deleteForm.addEventListener('submit', function(event) {
        var confirmed = window.confirm('با حذف حساب، همه اطلاعات مرتبط با شما شامل گفتگوها، پیام‌ها، تصاویر، عضویت گروه‌ها و داده‌های رمزنگاری برای همیشه حذف می‌شود و قابل بازیابی نخواهد بود. آیا مطمئن هستید؟');
        if (!confirmed) {
            event.preventDefault();
            deleteConfirmInput.value = '';
            return;
        }

        deleteConfirmInput.value = 'yes';
    });
});

document.addEventListener('DOMContentLoaded', function() {
    var noteForm = document.getElementById('video-upload-note-form');
    var noteEmailInput = document.getElementById('video-upload-note-email');
    var noteValueInput = document.getElementById('video-upload-note-value');

    Array.prototype.forEach.call(document.querySelectorAll('.settings-admin-delete-form'), function(form) {
        form.addEventListener('submit', function(event) {
            if (!window.confirm('آیا حذف این ایمیل از لیست استثنا را تأیید می‌کنید؟')) {
                event.preventDefault();
            }
        });
    });

    Array.prototype.forEach.call(document.querySelectorAll('.settings-admin-note-button'), function(button) {
        button.addEventListener('click', function() {
            if (!noteForm || !noteEmailInput || !noteValueInput) {
                return;
            }

            var email = String(button.getAttribute('data-email') || '').trim();
            var note = String(button.getAttribute('data-note') || '').trim();
            var nextNote = window.prompt('یادداشت این ایمیل را وارد یا ویرایش کنید:', note);
            if (nextNote === null) {
                return;
            }

            noteEmailInput.value = email;
            noteValueInput.value = nextNote;
            noteForm.submit();
        });
    });
});

document.addEventListener('DOMContentLoaded', function() {
    var statusNode = document.getElementById('browser-notification-status');
    var enableButton = document.getElementById('browser-notification-enable');
    var testButton = document.getElementById('browser-notification-test');

    if (!statusNode || !enableButton || !testButton) {
        return;
    }

    function setStatus(message, isSuccess) {
        statusNode.textContent = message;
        statusNode.classList.remove('success-message', 'error-message');
        statusNode.classList.add(isSuccess ? 'success-message' : 'error-message');
    }

    function nextPaint() {
        return new Promise(function(resolve) {
            if (typeof window.requestAnimationFrame === 'function') {
                window.requestAnimationFrame(function() {
                    resolve();
                });
                return;
            }

            window.setTimeout(resolve, 0);
        });
    }

    function isIOSDevice() {
        return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
            (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    }

    function isStandaloneMode() {
        return window.navigator.standalone === true ||
            window.matchMedia('(display-mode: standalone)').matches;
    }

    function refreshNotificationUi() {
        if (!window.SiteNotifications || !window.SiteNotifications.isSupported()) {
            if (isIOSDevice() && !isStandaloneMode()) {
                setStatus('برای فعال‌سازی اعلان در iOS، سایت را از Safari با دکمه اشتراک‌گذاری (Share) به صفحه اصلی اضافه کنید (Add to Home Screen)، سپس اپ را از آنجا باز کنید.', false);
            } else {
                setStatus('مرورگر شما از اعلان پشتیبانی نمی‌کند.', false);
            }
            if (window.AfteruAndroid && typeof window.AfteruAndroid.configureBackgroundNotifications === 'function') {
                try {
                    window.AfteruAndroid.configureBackgroundNotifications(window.API_URL || 'api', false);
                } catch (error) {
                }
            }
            enableButton.disabled = true;
            testButton.disabled = true;
            return;
        }

        var currentPermission = window.SiteNotifications.permission();
        if (window.AfteruAndroid && typeof window.AfteruAndroid.configureBackgroundNotifications === 'function') {
            try {
                window.AfteruAndroid.configureBackgroundNotifications(window.API_URL || 'api', currentPermission === 'granted');
            } catch (error) {
            }
        }
        var prefsDiv = document.getElementById('notification-prefs');
        if (prefsDiv) prefsDiv.hidden = currentPermission !== 'granted';

        if (currentPermission === 'granted') {
            if (window.API_URL && window.SiteNotifications && typeof window.SiteNotifications.ensurePushSubscription === 'function') {
                window.SiteNotifications.ensurePushSubscription(window.API_URL).catch(function() {
                });
            }
            setStatus('اعلان مرورگر فعال است.', true);
            enableButton.disabled = true;
            testButton.disabled = false;
            return;
        }

        if (currentPermission === 'denied') {
            setStatus('اعلان هنوز فعال نیست. روی دکمه فعال‌سازی بزنید تا دوباره درخواست شود یا تنظیمات اعلان باز شود.', false);
            enableButton.disabled = false;
            testButton.disabled = true;
            return;
        }

        setStatus('اعلان هنوز فعال نشده است. روی دکمه فعال‌سازی بزنید تا مرورگر یا برنامه از شما اجازه بگیرد.', false);
        enableButton.disabled = false;
        testButton.disabled = true;
    }

    enableButton.addEventListener('click', async function() {
        if (!window.SiteNotifications || !window.SiteNotifications.isSupported()) {
            if (isIOSDevice() && !isStandaloneMode()) {
                setStatus('برای فعال‌سازی اعلان در iOS، سایت را از Safari با دکمه اشتراک‌گذاری (Share) به صفحه اصلی اضافه کنید (Add to Home Screen)، سپس اپ را از آنجا باز کنید.', false);
            } else {
                refreshNotificationUi();
            }
            return;
        }

        try {
            var beforePermission = window.SiteNotifications.permission();

            if (beforePermission === 'granted') {
                await window.SiteNotifications.ensureServiceWorkerRegistration();
                refreshNotificationUi();
                return;
            }

            setStatus('در حال درخواست مجوز اعلان...', false);
            enableButton.disabled = true;
            testButton.disabled = true;

            if (beforePermission === 'denied') {
                var openedBlockedSettings = false;
                if (typeof window.SiteNotifications.openPermissionSettings === 'function') {
                    openedBlockedSettings = !!window.SiteNotifications.openPermissionSettings();
                }

                if (openedBlockedSettings) {
                    setStatus('تنظیمات اعلان باز شد. لطفاً اعلان‌های این برنامه را فعال کنید و سپس به همین صفحه برگردید.', false);
                } else {
                    setStatus('مجوز اعلان قبلاً مسدود شده است. آن را از تنظیمات مرورگر یا برنامه فعال کنید.', false);
                }
                enableButton.disabled = false;
                testButton.disabled = true;
                return;
            }

            var grantedPermission = await window.SiteNotifications.requestPermission();
            var currentPermission = window.SiteNotifications.permission();
            if (grantedPermission === 'granted') {
                await window.SiteNotifications.ensureServiceWorkerRegistration();
                refreshNotificationUi();
                return;
            }

            var openedSettings = false;
            if (currentPermission === 'denied' && typeof window.SiteNotifications.openPermissionSettings === 'function') {
                openedSettings = !!window.SiteNotifications.openPermissionSettings();
            }

            if (openedSettings) {
                setStatus('تنظیمات اعلان باز شد. لطفاً اعلان‌های این برنامه را فعال کنید و سپس به همین صفحه برگردید.', false);
                enableButton.disabled = false;
                testButton.disabled = true;
                return;
            }

            if (currentPermission === 'denied') {
                setStatus('مرورگر یا برنامه اجازه اعلان را مسدود کرده است. اگر پنجره مجوز نمایش داده نشد، باید اعلان‌های این سایت یا برنامه را از تنظیمات فعال کنید.', false);
                enableButton.disabled = false;
                testButton.disabled = true;
                return;
            }

            setStatus('درخواست مجوز اعلان ارسال شد. اگر پنجره مجوز باز نشد، مرورگر شما این درخواست را نمایش نداد یا قبلاً آن را مسدود کرده است.', false);
            enableButton.disabled = false;
            testButton.disabled = true;
            return;
        } catch (error) {
        }

        refreshNotificationUi();
    });

    testButton.addEventListener('click', async function() {
        if (!window.SiteNotifications || window.SiteNotifications.permission() !== 'granted') {
            refreshNotificationUi();
            return;
        }

        var supportsRemotePush = typeof window.SiteNotifications.supportsRemotePush === 'function'
            && window.SiteNotifications.supportsRemotePush();

        if (window.API_URL && typeof window.SiteNotifications.sendTestPush === 'function') {
            var pushed = false;
            try {
                pushed = await window.SiteNotifications.sendTestPush(window.API_URL);
            } catch (error) {
                pushed = false;
            }

            if (pushed) {
                setStatus('اعلان آزمایشی به سرویس اعلان ارسال شد. برای تست واقعی، برنامه را ببندید یا به پس‌زمینه ببرید و رسیدن اعلان را بررسی کنید.', true);
                return;
            }

            if (supportsRemotePush) {
                setStatus('ارسال اعلان واقعی انجام نشد. برای اینکه نتیجه اشتباه نگیریم، اعلان محلی جایگزین نمایش داده نشد. برنامه نصب‌شده را یک بار باز کنید و دوباره امتحان کنید.', false);
                return;
            }
        }

        var shown = await window.SiteNotifications.showNotification('اعلان آزمایشی', {
            body: 'اعلان مرورگر برای این حساب فعال است.',
            icon: 'icon.png',
            url: window.location.href
        });

        if (!shown) {
            setStatus('ارسال اعلان آزمایشی انجام نشد. احتمالاً مرورگر یا WebView آن را پشتیبانی نمی‌کند.', false);
            return;
        }

        setStatus('اعلان آزمایشی ارسال شد.', true);
    });

    refreshNotificationUi();

    // ── Notification sound & vibration preferences ──
    var soundToggle = document.getElementById('notif-sound-enabled');
    var vibrateToggle = document.getElementById('notif-vibrate-enabled');
    var testSoundButton = document.getElementById('notif-test-sound');

    function playChime() {
        try {
            var ctx = new (window.AudioContext || window.webkitAudioContext)();
            [[880, 0], [1174.66, 0.13], [1760, 0.26]].forEach(function(note) {
                var freq = note[0], delay = note[1];
                var osc = ctx.createOscillator();
                var gain = ctx.createGain();
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.type = 'sine';
                osc.frequency.value = freq;
                var t = ctx.currentTime + delay;
                gain.gain.setValueAtTime(0, t);
                gain.gain.linearRampToValueAtTime(0.32, t + 0.015);
                gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
                osc.start(t);
                osc.stop(t + 0.42);
            });
        } catch (e) {}
    }

    if (soundToggle) {
        soundToggle.checked = localStorage.getItem('notif_pref_sound') === '1';
        soundToggle.addEventListener('change', function() {
            localStorage.setItem('notif_pref_sound', soundToggle.checked ? '1' : '0');
        });
    }

    if (vibrateToggle) {
        vibrateToggle.checked = localStorage.getItem('notif_pref_vibrate') === '1';
        vibrateToggle.addEventListener('change', function() {
            localStorage.setItem('notif_pref_vibrate', vibrateToggle.checked ? '1' : '0');
        });
    }

    if (testSoundButton) {
        testSoundButton.addEventListener('click', function() {
            playChime();
        });
    }
});

document.addEventListener('DOMContentLoaded', function() {
    if (!window.SETTINGS_CAN_VIEW_USER_DIRECTORY) {
        return;
    }

    var searchInput = document.getElementById('admin-user-search');
    var bodyNode = document.getElementById('admin-user-directory-body');
    var paginationNode = document.getElementById('admin-user-directory-pagination');

    if (!searchInput || !bodyNode || !paginationNode) {
        return;
    }

    var activeQuery = '';
    var requestSerial = 0;
    var debounceTimer = null;

    function clearTable() {
        while (bodyNode.firstChild) {
            bodyNode.removeChild(bodyNode.firstChild);
        }
    }

    function addEmptyRow(message) {
        clearTable();
        var row = document.createElement('tr');
        var cell = document.createElement('td');
        cell.colSpan = 3;
        cell.className = 'settings-admin-user-empty';
        cell.textContent = message;
        row.appendChild(cell);
        bodyNode.appendChild(row);
    }

    function buildAvatarCell(user) {
        var cell = document.createElement('td');
        cell.className = 'settings-admin-user-avatar-cell';

        if (user.avatar_url) {
            var wrapper = document.createElement('span');
            wrapper.className = 'app-avatar settings-admin-user-avatar';
            wrapper.setAttribute('aria-hidden', 'true');

            var image = document.createElement('img');
            image.className = 'app-avatar-image';
            image.alt = '';
            image.src = user.avatar_url;
            wrapper.appendChild(image);
            cell.appendChild(wrapper);
            return cell;
        }

        var placeholder = document.createElement('span');
        placeholder.className = 'app-avatar app-avatar-placeholder settings-admin-user-avatar';
        placeholder.setAttribute('aria-hidden', 'true');
        placeholder.textContent = user.avatar_initial || '؟';
        cell.appendChild(placeholder);
        return cell;
    }

    function renderRows(users, query) {
        clearTable();
        if (!Array.isArray(users) || users.length === 0) {
            addEmptyRow(query ? 'کاربری با این ایمیل پیدا نشد.' : 'کاربری برای نمایش وجود ندارد.');
            return;
        }

        users.forEach(function(user) {
            var row = document.createElement('tr');
            row.appendChild(buildAvatarCell(user));

            var emailCell = document.createElement('td');
            emailCell.className = 'settings-admin-user-email';
            emailCell.textContent = user.email || '';
            row.appendChild(emailCell);

            var nameCell = document.createElement('td');
            nameCell.textContent = user.name || '';
            row.appendChild(nameCell);

            bodyNode.appendChild(row);
        });
    }

    function paginationPages(currentPage, totalPages) {
        var start = Math.max(1, currentPage - 2);
        var end = Math.min(totalPages, start + 4);
        start = Math.max(1, end - 4);
        var pages = [];
        for (var page = start; page <= end; page += 1) {
            pages.push(page);
        }
        return pages;
    }

    function createPageButton(label, page, disabled, active, query) {
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'settings-admin-page-button';
        button.textContent = label;
        button.disabled = !!disabled;

        if (active) {
            button.classList.add('is-active');
        } else if (!disabled) {
            button.addEventListener('click', function() {
                loadDirectory(query, page);
            });
        }

        return button;
    }

    function renderPagination(pagination, query) {
        paginationNode.innerHTML = '';
        var currentPage = Math.max(1, Number(pagination.page || 1));
        var totalPages = Math.max(1, Number(pagination.total_pages || 1));

        if (totalPages <= 1) {
            return;
        }

        paginationNode.appendChild(createPageButton('قبلی', currentPage - 1, currentPage <= 1, false, query));
        paginationPages(currentPage, totalPages).forEach(function(page) {
            paginationNode.appendChild(createPageButton(String(page), page, false, page === currentPage, query));
        });
        paginationNode.appendChild(createPageButton('بعدی', currentPage + 1, currentPage >= totalPages, false, query));
    }

    function loadDirectory(query, page) {
        activeQuery = String(query || '').trim().toLowerCase();
        requestSerial += 1;
        var currentRequest = requestSerial;

        paginationNode.innerHTML = '';
        addEmptyRow('در حال بارگذاری...');

        var url = new URL(window.API_URL, window.location.origin);
        url.searchParams.set('action', 'admin_user_directory');
        url.searchParams.set('q', activeQuery);
        url.searchParams.set('page', String(Math.max(1, Number(page || 1))));

        fetch(url.toString(), {
            credentials: 'same-origin'
        }).then(function(response) {
            if (!response.ok) {
                throw new Error('HTTP_' + response.status);
            }

            return response.json();
        }).then(function(payload) {
            if (currentRequest !== requestSerial) {
                return;
            }

            if (!payload || payload.ok !== true) {
                throw new Error('PAYLOAD');
            }

            var pagination = payload.pagination || {};
            renderRows(payload.users || [], activeQuery);
            renderPagination(pagination, activeQuery);
        }).catch(function() {
            if (currentRequest !== requestSerial) {
                return;
            }

            addEmptyRow('بارگذاری فهرست کاربران انجام نشد.');
            paginationNode.innerHTML = '';
        });
    }

    searchInput.addEventListener('input', function() {
        if (debounceTimer) {
            window.clearTimeout(debounceTimer);
        }

        debounceTimer = window.setTimeout(function() {
            loadDirectory(searchInput.value, 1);
        }, 220);
    });

    loadDirectory('', 1);
});
</script>
<script nonce="<?=app_csp_nonce()?>">
document.addEventListener('DOMContentLoaded', function() {
    var cleanupStatus = <?=json_encode((string) ($messageCleanupState['status'] ?? 'idle'))?>;
    var cleanupForm = document.getElementById('message-cleanup-form');
    var cleanupCommand = document.getElementById('message-cleanup-command');
    if (!cleanupForm || !cleanupCommand) {
        return;
    }

    cleanupForm.addEventListener('submit', function(event) {
        if (cleanupCommand.value === 'continue') {
            return;
        }

        var confirmed = window.confirm('این کار همه پیام‌های قدیمی‌تر از ۷ روز را از MariaDB به‌صورت دائمی حذف می‌کند و فایل‌های پیوست مرتبط با همان پیام‌ها را هم پاک می‌کند. ادامه می‌دهید؟');
        if (!confirmed) {
            event.preventDefault();
        }
    });

    if (cleanupStatus !== 'running') {
        return;
    }

    window.setTimeout(function() {
        if (typeof cleanupForm.requestSubmit === 'function') {
            cleanupForm.requestSubmit();
            return;
        }

        cleanupForm.submit();
    }, 1500);
});
</script>
<script nonce="<?=app_csp_nonce()?>">
var particlesInteractive = !(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
if (window.SitePerformance && typeof window.SitePerformance.loadParticlesWhenIdle === 'function') {
    window.SitePerformance.loadParticlesWhenIdle("particles-js", {
      particles: {
        number: { value: 50 },
        color: { value: "#f3e8ff" },
        shape: { type: "circle" },
        opacity: { value: 0.4 },
        size: { value: 3 },
        line_linked: {
          enable: true, distance: 150,
          color: "#e9d5ff", opacity: 0.3, width: 1
        },
        move: { enable: true, speed: 1, random: true, out_mode: "out" }
      },
      interactivity: {
        detect_on: "canvas",
        events: { onhover: { enable: particlesInteractive, mode: "repulse" }, resize: true },
        modes: { repulse: { distance: 80, duration: 0.4 } }
      },
      retina_detect: true
    });
}
</script>
</body>
</html>
