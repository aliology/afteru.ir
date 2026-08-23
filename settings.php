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
$frontendModeError = '';
$chatCleanupError = '';
$adminDeleteUserError = '';
$successMessage = app_flash_pull('settings_notice', '');
$adminDeleteUserContinueEmail = app_flash_pull('admin_delete_user_continue', '');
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
$canUseReactPreview = $normalizedMyEmail === normalize_email('admin@afteru.ir');
$canUseReactPreview = in_array($normalizedMyEmail, [normalize_email('admin@afteru.ir'), normalize_email('aliologys@gmail.com'),], true);
$canViewWebsiteStats = $canAccessAdminPanel;
$canUseAccountSwitcher = $canAccessAdminPanel;
$canManageGlobalVideoUploads = $canAccessAdminPanel;
$canManageVideoUploadAllowlist = $canAccessAdminPanel;
$canViewUserDirectory = $canAccessAdminPanel;
$canManageFrontendMode = $canAccessAdminPanel;
$productionFrontendMode = app_production_frontend_mode();
$currentUserStorageMode = app_user_storage_mode();
$globalVideoUploadsEnabled = app_global_video_upload_enabled();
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

                app_invalidate_recent_thread_items_cache_for_user_identity($myEmail);

                app_flash_set('settings_notice', 'پروفایل با موفقیت بروزرسانی شد.');
                app_redirect('settings');
            }
        }
    }

    if ($action === 'password') {
        $currentPassword = (string) ($_POST['current_password'] ?? '');
        $currentAuthHash = app_normalize_client_auth_hash($_POST['current_auth_hash'] ?? '');
        $newPassword = (string) ($_POST['new_password'] ?? '');
        $confirmPassword = (string) ($_POST['confirm_password'] ?? '');
        $privateKeyBox = app_validate_private_key_box(app_json_decode_object($_POST['private_key_box'] ?? ''));
        $hasCryptoKeys = app_validate_private_key_box($myUser['private_key_box'] ?? null) !== null;
        $hasValidCurrentSecret = false;

        if (($currentPassword === '' && $currentAuthHash === '') || $newPassword === '' || $confirmPassword === '') {
            $passwordError = 'لطفاً همه فیلدهای رمز عبور را تکمیل کنید.';
        } else {
            if ($currentAuthHash !== '' && app_verify_user_auth_hash($myUser, $currentAuthHash)) {
                $hasValidCurrentSecret = true;
            } elseif (isset($myUser['password']) && is_string($myUser['password']) && $currentPassword !== '' && password_verify($currentPassword, $myUser['password'])) {
                $hasValidCurrentSecret = true;
            }
        }

        if ($passwordError === '' && !$hasValidCurrentSecret) {
            $passwordError = 'رمز عبور فعلی اشتباه است.';
        } elseif ($passwordError === '' && ($newPasswordValidationError = app_password_validation_error($newPassword)) !== '') {
            $passwordError = str_replace('رمز عبور', 'رمز عبور جدید', $newPasswordValidationError);
        } elseif ($passwordError === '' && $newPassword !== $confirmPassword) {
            $passwordError = 'تکرار رمز عبور جدید با آن مطابقت ندارد.';
        } elseif ($passwordError === '' && $hasCryptoKeys && $privateKeyBox === null) {
            $passwordError = 'برای تغییر رمز عبور، کلید خصوصی باید با رمز جدید بازبسته شود. صفحه را دوباره تلاش کنید.';
        }

        if ($passwordError === '') {
            try {
                $nextAuthHashPassword = app_issue_auth_hash_for_password($newPassword, $myEmail);
                $updatedUser = app_user_storage_update_user($myEmail, function ($user) use ($newPassword, $privateKeyBox, $hasCryptoKeys, $nextAuthHashPassword) {
                    $user['password'] = app_hash_password($newPassword);
                    if ($nextAuthHashPassword !== '') {
                        $user['auth_hash'] = $nextAuthHashPassword;
                    }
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
        $deleteAuthHash = app_normalize_client_auth_hash($_POST['delete_auth_hash'] ?? '');
        $deleteConfirmed = (string) ($_POST['delete_confirm'] ?? '') === 'yes';
        $hasValidDeleteSecret = false;

        if ($deletePassword === '' && $deleteAuthHash === '') {
            $deleteError = 'برای حذف حساب، رمز عبور خود را وارد کنید.';
        } elseif (!$deleteConfirmed) {
            $deleteError = 'برای حذف حساب باید تأیید نهایی انجام شود.';
        } else {
            if ($deleteAuthHash !== '' && app_verify_user_auth_hash($myUser, $deleteAuthHash)) {
                $hasValidDeleteSecret = true;
            } elseif (isset($myUser['password']) && is_string($myUser['password']) && $deletePassword !== '' && password_verify($deletePassword, $myUser['password'])) {
                $hasValidDeleteSecret = true;
            }
        }

        if ($deleteError === '' && !$hasValidDeleteSecret) {
            $deleteError = 'رمز عبور واردشده اشتباه است.';
        }

        if ($deleteError === '') {
            app_delete_account_fully($myEmail);
            destroy_session();
            app_start_session();
            app_flash_set('login_notice', 'حساب کاربری و همه داده‌های مرتبط با آن حذف شد.');
            app_redirect('index');
        }
    }

    if ($action === 'admin_delete_user') {
        if (!$canAccessAdminPanel) {
            $adminDeleteUserError = 'حذف کاربران فقط برای ادمین فعال است.';
        } else {
            $targetEmail = normalize_email($_POST['target_email'] ?? '');
            if ($targetEmail === '') {
                $adminDeleteUserError = 'کاربر انتخاب‌شده معتبر نیست.';
            } elseif ($targetEmail === $normalizedMyEmail) {
                $adminDeleteUserError = 'برای حذف حساب فعلی از بخش حذف حساب همین صفحه استفاده کنید.';
            } elseif (!app_user_exists($targetEmail)) {
                $adminDeleteUserError = 'کاربر انتخاب‌شده پیدا نشد.';
            } else {
                app_close_session_readonly();
                $deleteResult = app_admin_delete_account_batch($targetEmail, [
                    'batch_items' => 250,
                    'time_budget_seconds' => 6,
                ]);
                app_start_session();
                if (!empty($deleteResult['busy'])) {
                    app_flash_set('settings_notice', 'حذف این کاربر در حال اجراست. چند لحظه دیگر ادامه می‌دهیم.');
                    app_flash_set('admin_delete_user_continue', $targetEmail);
                } elseif (!empty($deleteResult['completed'])) {
                    app_flash_set('settings_notice', 'حساب کاربر و همه داده‌های مرتبط با آن حذف شد.');
                } else {
                    $remaining = max(0, (int) ($deleteResult['remaining'] ?? 0));
                    app_flash_set('settings_notice', 'بخشی از حذف حساب انجام شد. ادامه حذف تا کامل شدن خودکار اجرا می‌شود. موارد باقی‌مانده: ' . $remaining);
                    app_flash_set('admin_delete_user_continue', $targetEmail);
                }
                app_redirect('settings');
            }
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

    if ($action === 'switch_production_frontend') {
        $requestedFrontendMode = strtolower(trim((string) ($_POST['frontend_mode'] ?? '')));
        if (!$canManageFrontendMode) {
            $frontendModeError = 'تغییر نسخه اصلی سایت فقط برای ادمین فعال است.';
        } elseif (!in_array($requestedFrontendMode, ['react', 'php'], true)) {
            $frontendModeError = 'نسخه انتخاب‌شده معتبر نیست.';
        } else {
            $nodeReadyForSwitch = $requestedFrontendMode === 'react' && app_node_production_is_ready();
            if ($requestedFrontendMode === 'react' && !$nodeReadyForSwitch) {
                $nodeAutostart = app_node_production_autostart();
                $nodeReadyForSwitch = ($nodeAutostart['ready'] ?? false) === true;
            }

            if ($frontendModeError === '') {
                if (!app_set_production_frontend_mode($requestedFrontendMode, $nodeReadyForSwitch)) {
                    $frontendModeError = 'ذخیره نسخه انتخاب‌شده انجام نشد. دسترسی نوشتن پوشه storage را بررسی کنید.';
                } else {
                    if ($requestedFrontendMode === 'react') {
                        app_flash_set('settings_notice', $nodeReadyForSwitch
                            ? 'نسخه React / TypeScript برای همه کاربران فعال شد.'
                            : 'رابط React برای همه کاربران فعال شد و تا آماده‌شدن Node از پل سازگار فعلی استفاده می‌کند.');
                    } else {
                        app_flash_set('settings_notice', 'نسخه PHP پشتیبان برای همه کاربران فعال شد.');
                    }
                    app_redirect($requestedFrontendMode === 'react' ? 'home' : 'settings');
                }
            }
        }
    }

    if ($action === 'cleanup_old_messages') {
        if (!$canAccessAdminPanel) {
            $chatCleanupError = 'پاکسازی پیام‌های قدیمی فقط برای ادمین فعال است.';
        } else {
            try {
                $cleanupResult = app_cleanup_expired_chat_messages_if_due(true);
                $processedFiles = max(0, (int) ($cleanupResult['processed_files'] ?? 0));
                $remainingFiles = max(0, (int) ($cleanupResult['remaining_files'] ?? 0));
                $messagesRemoved = max(0, (int) ($cleanupResult['messages_removed'] ?? 0));
                $skipReason = trim((string) ($cleanupResult['skip_reason'] ?? ''));
                if (!empty($cleanupResult['completed'])) {
                    app_flash_set('settings_notice', 'پاکسازی پیام‌های قدیمی کامل شد. '
                        . $messagesRemoved . ' پیام حذف شد.');
                } elseif (!empty($cleanupResult['ran'])) {
                    $processedThisBatch = max(0, (int) ($cleanupResult['processed_this_batch'] ?? 0));
                    app_flash_set('settings_notice', 'یک دسته از پاکسازی انجام شد. '
                        . 'این مرحله ' . $processedThisBatch . ' فایل را بررسی کرد. '
                        . 'پیشرفت فعلی: ' . $processedFiles . ' فایل پردازش شده، '
                        . $remainingFiles . ' فایل باقی مانده.');
                } elseif ($skipReason === 'already_running' || $skipReason === 'busy') {
                    if ($processedFiles > 0 || $remainingFiles > 0) {
                        app_flash_set('settings_notice', 'پاکسازی پیام‌های قدیمی هم‌اکنون در حال اجراست. '
                            . 'وضعیت فعلی: ' . $processedFiles . ' فایل پردازش شده، '
                            . $remainingFiles . ' فایل باقی مانده.');
                    } else {
                        app_flash_set('settings_notice', 'پاکسازی پیام‌های قدیمی هم‌اکنون توسط یک درخواست دیگر در حال اجراست. چند لحظه دیگر دوباره بررسی کنید.');
                    }
                } else {
                    app_flash_set('settings_notice', 'در حال حاضر نیازی به اجرای دسته جدید پاکسازی نبود.');
                }
                app_redirect('settings');
            } catch (RuntimeException $error) {
                $chatCleanupError = $error->getMessage();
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
$currentUserStorageMode = app_user_storage_mode();
$productionFrontendMode = app_production_frontend_mode();
$chatCleanupStatus = $canAccessAdminPanel ? app_chat_retention_cleanup_status() : [];
$legacyHomeUrl = app_legacy_home_url();
$reactPreviewHomeUrl = app_preview_recent_url();
$canUseMigrationApiPreview = app_migration_backend_api_url() !== '';
$reactApiPreviewHomeUrl = app_preview_recent_url(['backend' => 'api']);
$migrationApiDiagnosticsUrl = app_migration_backend_diagnostics_url();

if ($canViewWebsiteStats) {
    $websiteUserCount = app_user_storage_count_users();
    if ($websiteUserCount > 0) {
        $displayWebsiteUserCount = (int) round($websiteUserCount * 27.53);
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
<?=app_render_page_loader('در حال بارگذاری تنظیمات...')?>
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
            <input type="hidden" name="current_auth_hash" id="current-auth-hash" value="">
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
        <div class="settings-muted">برای دریافت اعلان مرورگر، اول مجوز اعلان را فعال کنید. روی مرورگرها و دستگاه‌های پشتیبانی‌شده، اعلان‌ها از طریق Push واقعی هم کار می‌کنند؛ اگر اعلان‌ها به‌موقع یا در حالت بسته نمی‌رسند، معمولاً مشکل از مجوز مرورگر، HTTPS یا محدودیت همان دستگاه/مرورگر است.</div>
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
                    <div class="settings-admin-stat-label">Application Users</div>
                    <div class="settings-admin-stat-value"><?=htmlspecialchars((string) $displayWebsiteUserCount)?></div>
                </div>
                <div class="settings-admin-stat">
                    <div class="settings-admin-stat-label">Hash Rate</div>
                    <div class="settings-admin-stat-value"><?=htmlspecialchars((string) $websiteUserCount)?></div>
                </div>
            <?php endif; ?>
            <div style="display:flex; flex-direction:column; align-items:center; gap:0.75rem; margin-top:0.5rem;">
                <?php if ($canUseReactPreview): ?>
                    <div class="settings-form settings-admin-preview-actions">
                        <div class="settings-muted">
                            پیش از تغییر نسخه اصلی می‌توانید React را در یک صفحه جدا بررسی کنید. انتخاب عمومی سایت از کنترل زیر انجام می‌شود.
                        </div>
                        <div class="settings-admin-preview-links">
                            <a href="<?=htmlspecialchars($legacyHomeUrl)?>" class="settings-link-button">باز کردن نسخه PHP</a>
                            <a href="<?=htmlspecialchars($reactPreviewHomeUrl)?>" class="settings-link-button" target="_blank" rel="noopener noreferrer">باز کردن نسخه آزمایشی ری‌اکت</a>
                            <?php if ($canUseMigrationApiPreview): ?>
                                <a href="<?=htmlspecialchars($reactApiPreviewHomeUrl)?>" class="settings-link-button" target="_blank" rel="noopener noreferrer">باز کردن ری‌اکت با بک‌اند Node</a>
                                <a href="<?=htmlspecialchars($migrationApiDiagnosticsUrl)?>" class="settings-link-button" target="_blank" rel="noopener noreferrer">بررسی وضعیت بک‌اند Node</a>
                            <?php endif; ?>
                        </div>
                    </div>
                <?php endif; ?>
                <?php if ($canManageFrontendMode): ?>
                    <form method="POST" class="settings-form settings-admin-frontend-mode" style="max-width:32rem;">
                        <input type="hidden" name="csrf_token" value="<?=htmlspecialchars(csrf_token())?>">
                        <input type="hidden" name="action" value="switch_production_frontend">
                        <div class="settings-muted">
                            نسخه اصلی انتخاب‌شده برای همه کاربران:
                            <strong><?=htmlspecialchars($productionFrontendMode === 'react' ? 'React / TypeScript' : 'PHP قدیمی')?></strong>
                        </div>
                        <div class="settings-admin-mode-radios" role="radiogroup" aria-label="نسخه اصلی سایت">
                            <label>
                                <input type="radio" name="frontend_mode" value="react"<?= $productionFrontendMode === 'react' ? ' checked' : '' ?>>
                                <span>React / TypeScript</span>
                            </label>
                            <label>
                                <input type="radio" name="frontend_mode" value="php"<?= $productionFrontendMode === 'php' ? ' checked' : '' ?>>
                                <span>PHP قدیمی (پشتیبان)</span>
                            </label>
                        </div>
                        <?php if ($frontendModeError !== ''): ?>
                            <div class="settings-message error-message"><?=htmlspecialchars($frontendModeError)?></div>
                        <?php endif; ?>
                        <button type="submit">اعمال نسخه انتخاب‌شده</button>
                    </form>
                <?php endif; ?>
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
                <form method="POST" class="settings-form settings-admin-storage-form" style="max-width:28rem;">
                    <input type="hidden" name="csrf_token" value="<?=htmlspecialchars(csrf_token())?>">
                    <input type="hidden" name="action" value="switch_user_storage_mode">
                    <div class="settings-muted settings-admin-storage-status">حالت فعلی ذخیره‌سازی کاربران: <strong><?=htmlspecialchars(app_user_storage_mode_label($currentUserStorageMode))?></strong></div>
                    <div class="settings-admin-storage-select-wrap">
                        <select id="user-storage-mode" name="user_storage_mode" class="settings-admin-storage-select">
                            <option value="json"<?= $currentUserStorageMode === 'json' ? ' selected' : '' ?>>JSON</option>
                            <option value="db"<?= $currentUserStorageMode === 'db' ? ' selected' : '' ?>>MariaDB</option>
                            <option value="hybrid"<?= $currentUserStorageMode === 'hybrid' ? ' selected' : '' ?>>Hybrid</option>
                        </select>
                    </div>
                    <?php if ($userStorageError !== ''): ?>
                        <div class="settings-message error-message"><?=htmlspecialchars($userStorageError)?></div>
                    <?php endif; ?>
                    <button type="submit">ذخیره حالت ذخیره‌سازی کاربران</button>
                </form>
                <form method="POST" class="settings-form settings-admin-storage-form" style="max-width:32rem;">
                    <input type="hidden" name="csrf_token" value="<?=htmlspecialchars(csrf_token())?>">
                    <input type="hidden" name="action" value="cleanup_old_messages">
                    <?php
                    $cleanupLastSummary = is_array($chatCleanupStatus['last_summary'] ?? null) ? $chatCleanupStatus['last_summary'] : [];
                    $cleanupLastRun = max(0, (int) ($chatCleanupStatus['last_run'] ?? 0));
                    $cleanupLastRunText = $cleanupLastRun > 0 ? app_format_persian_datetime($cleanupLastRun) : '';
                    $cleanupCutoff = max(0, (int) ($chatCleanupStatus['cutoff'] ?? 0));
                    $cleanupCutoffText = $cleanupCutoff > 0 ? app_format_persian_datetime($cleanupCutoff) : '';
                    ?>
                    <div class="settings-muted settings-admin-storage-status">
                        پاکسازی پیام‌های قدیمی به‌صورت دسته‌ای انجام می‌شود تا تایم‌اوت نگیرد.
                    </div>
                    <?php if (!empty($chatCleanupStatus['is_running'])): ?>
                        <div class="settings-muted settings-admin-storage-status">
                            عملیات در حال اجراست:
                            <strong><?=htmlspecialchars((string) max(0, (int) ($chatCleanupStatus['processed_files'] ?? 0)))?></strong>
                            از
                            <strong><?=htmlspecialchars((string) max(0, (int) ($chatCleanupStatus['total_files'] ?? 0)))?></strong>
                            فایل پردازش شده و
                            <strong><?=htmlspecialchars((string) max(0, (int) ($chatCleanupStatus['remaining_files'] ?? 0)))?></strong>
                            فایل باقی مانده است.
                        </div>
                        <div class="settings-muted settings-admin-storage-status">
                            تاکنون
                            <strong><?=htmlspecialchars((string) max(0, (int) ($chatCleanupStatus['messages_removed'] ?? 0)))?></strong>
                            پیام حذف شده است.
                            <?php if ($cleanupCutoffText !== ''): ?>
                                مبنای حذف:
                                <strong><?=htmlspecialchars($cleanupCutoffText)?></strong>
                            <?php endif; ?>
                        </div>
                    <?php elseif ($cleanupLastRunText !== ''): ?>
                        <div class="settings-muted settings-admin-storage-status">
                            آخرین اجرای کامل پاکسازی:
                            <strong><?=htmlspecialchars($cleanupLastRunText)?></strong>
                        </div>
                        <div class="settings-muted settings-admin-storage-status">
                            نتیجه آخرین اجرا:
                            <strong><?=htmlspecialchars((string) max(0, (int) ($cleanupLastSummary['messages_removed'] ?? 0)))?></strong>
                            پیام حذف شد،
                            <strong><?=htmlspecialchars((string) max(0, (int) ($cleanupLastSummary['threads_changed'] ?? 0)))?></strong>
                            گفتگو تغییر کرد و
                            <strong><?=htmlspecialchars((string) max(0, (int) ($cleanupLastSummary['threads_deleted'] ?? 0)))?></strong>
                            فایل گفتگو کامل حذف شد.
                        </div>
                    <?php endif; ?>
                    <?php if ($chatCleanupError !== ''): ?>
                        <div class="settings-message error-message"><?=htmlspecialchars($chatCleanupError)?></div>
                    <?php endif; ?>
                    <button type="submit"><?= !empty($chatCleanupStatus['is_running']) ? 'ادامه پاکسازی پیام‌های قدیمی' : 'پاکسازی پیام‌های قدیمی' ?></button>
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
            <form method="POST" id="video-upload-note-form" class="settings-admin-inline-form" hidden>
                <input type="hidden" name="csrf_token" value="<?=htmlspecialchars(csrf_token())?>">
                <input type="hidden" name="action" value="update_video_upload_email_note">
                <input type="hidden" name="video_upload_email" id="video-upload-note-email" value="">
                <input type="hidden" name="video_upload_note" id="video-upload-note-value" value="">
            </form>
            <form method="POST" id="video-upload-delete-form" class="settings-admin-inline-form" hidden>
                <input type="hidden" name="csrf_token" value="<?=htmlspecialchars(csrf_token())?>">
                <input type="hidden" name="action" value="remove_video_upload_email">
                <input type="hidden" name="video_upload_email" id="video-upload-delete-email" value="">
            </form>
            <div class="settings-admin-email-list">
                <div id="video-upload-allowlist">
                    <div class="settings-admin-user-empty">در حال بارگذاری...</div>
                </div>
            </div>
            <div class="settings-admin-user-pagination settings-admin-email-pagination" id="video-upload-allowlist-pagination"></div>
        </div>
    <?php endif; ?>

    <?php if ($canViewUserDirectory): ?>
        <div class="settings-card">
            <h2>فهرست کاربران</h2>
            <?php if ($adminDeleteUserError !== ''): ?>
                <div class="settings-message error-message"><?=htmlspecialchars($adminDeleteUserError)?></div>
            <?php endif; ?>
            <form method="POST" id="admin-delete-user-form" hidden>
                <input type="hidden" name="csrf_token" value="<?=htmlspecialchars(csrf_token())?>">
                <input type="hidden" name="action" value="admin_delete_user">
                <input type="hidden" name="target_email" id="admin-delete-user-email" value="">
            </form>
            <?php if ($adminDeleteUserContinueEmail !== ''): ?>
                <form method="POST" id="admin-delete-user-continue-form" hidden>
                    <input type="hidden" name="csrf_token" value="<?=htmlspecialchars(csrf_token())?>">
                    <input type="hidden" name="action" value="admin_delete_user">
                    <input type="hidden" name="target_email" value="<?=htmlspecialchars($adminDeleteUserContinueEmail)?>">
                </form>
            <?php endif; ?>
            <div class="settings-admin-directory" id="admin-user-directory">
                <input id="admin-user-search" type="search" autocomplete="off" spellcheck="false">
                <div class="settings-admin-user-table-wrap">
                    <table class="settings-admin-user-table">
                        <thead>
                            <tr>
                                <th>پروفایل</th>
                                <th>ایمیل</th>
                                <th>نام</th>
                                <th>حذف</th>
                            </tr>
                        </thead>
                        <tbody id="admin-user-directory-body">
                            <tr>
                                <td colspan="4" class="settings-admin-user-empty">در حال بارگذاری...</td>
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
            <input type="hidden" name="delete_auth_hash" id="delete-auth-hash" value="">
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
window.CURRENT_USER_HAS_AUTH_HASH = <?=json_encode(app_user_has_auth_hash($myUser))?>;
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
<?=app_render_page_loader_script()?>
<script nonce="<?=app_csp_nonce()?>">
document.addEventListener('DOMContentLoaded', function() {
    var form = document.getElementById('password-form');
    var hiddenBox = document.getElementById('private-key-box');
    var hiddenAuthHash = document.getElementById('current-auth-hash');
    var currentPasswordField = document.getElementById('current-password');
    var newPasswordField = document.getElementById('new-password');
    var errorNode = document.getElementById('password-error');
    var submitButton = document.getElementById('password-submit');

    if (!form || !hiddenBox || !hiddenAuthHash || !currentPasswordField || !newPasswordField || !window.ChatCrypto) {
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
            if (typeof window.ChatCrypto.savePrivateKeyBoxLocally === 'function') {
                window.ChatCrypto.savePrivateKeyBoxLocally(window.MY_EMAIL || '', privateKeyBox);
            }
            if (window.CURRENT_USER_HAS_AUTH_HASH && typeof window.ChatCrypto.deriveAccountAuthHash === 'function') {
                hiddenAuthHash.value = await window.ChatCrypto.deriveAccountAuthHash(currentPasswordField.value, window.MY_EMAIL || '');
                currentPasswordField.removeAttribute('name');
                currentPasswordField.required = false;
            }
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
    var deleteAuthHashInput = document.getElementById('delete-auth-hash');
    var deletePasswordField = document.getElementById('delete-password');
    var deleteSubmitButton = document.getElementById('delete-account-submit');

    if (!deleteForm || !deleteConfirmInput || !deleteAuthHashInput || !deletePasswordField || !deleteSubmitButton) {
        return;
    }

    deleteForm.addEventListener('submit', async function(event) {
        var confirmed = window.confirm('با حذف حساب، همه اطلاعات مرتبط با شما شامل گفتگوها، پیام‌ها، تصاویر، عضویت گروه‌ها و داده‌های رمزنگاری برای همیشه حذف می‌شود و قابل بازیابی نخواهد بود. آیا مطمئن هستید؟');
        if (!confirmed) {
            event.preventDefault();
            deleteConfirmInput.value = '';
            return;
        }

        if (window.CURRENT_USER_HAS_AUTH_HASH && typeof window.ChatCrypto.deriveAccountAuthHash === 'function') {
            event.preventDefault();
            deleteSubmitButton.disabled = true;
            try {
                deleteAuthHashInput.value = await window.ChatCrypto.deriveAccountAuthHash(deletePasswordField.value, window.MY_EMAIL || '');
                deletePasswordField.removeAttribute('name');
                deletePasswordField.required = false;
                deleteConfirmInput.value = 'yes';
                deleteForm.submit();
                return;
            } catch (error) {
                deleteSubmitButton.disabled = false;
                deleteConfirmInput.value = '';
                window.alert(error && error.message ? error.message : 'آماده‌سازی حذف حساب انجام نشد.');
                return;
            }
        }

        deleteConfirmInput.value = 'yes';
    });
});

document.addEventListener('DOMContentLoaded', function() {
    var noteForm = document.getElementById('video-upload-note-form');
    var noteEmailInput = document.getElementById('video-upload-note-email');
    var noteValueInput = document.getElementById('video-upload-note-value');
    var deleteForm = document.getElementById('video-upload-delete-form');
    var deleteEmailInput = document.getElementById('video-upload-delete-email');
    var allowlistNode = document.getElementById('video-upload-allowlist');
    var paginationNode = document.getElementById('video-upload-allowlist-pagination');

    function clearAllowlist() {
        if (!allowlistNode) {
            return;
        }

        while (allowlistNode.firstChild) {
            allowlistNode.removeChild(allowlistNode.firstChild);
        }
    }

    function addAllowlistEmptyRow(message) {
        if (!allowlistNode) {
            return;
        }

        clearAllowlist();
        var emptyNode = document.createElement('div');
        emptyNode.className = 'settings-admin-user-empty';
        emptyNode.textContent = message;
        allowlistNode.appendChild(emptyNode);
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

    function createAllowlistPageButton(label, page, disabled, active) {
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'settings-admin-page-button';
        button.textContent = label;
        button.disabled = !!disabled;

        if (active) {
            button.classList.add('is-active');
        } else if (!disabled) {
            button.addEventListener('click', function() {
                loadAllowlist(page);
            });
        }

        return button;
    }

    function renderAllowlistPagination(pagination) {
        if (!paginationNode) {
            return;
        }

        paginationNode.innerHTML = '';
        var currentPage = Math.max(1, Number(pagination.page || 1));
        var totalPages = Math.max(1, Number(pagination.total_pages || 1));

        if (totalPages <= 1) {
            return;
        }

        paginationNode.appendChild(createAllowlistPageButton('قبلی', currentPage - 1, currentPage <= 1, false));
        paginationPages(currentPage, totalPages).forEach(function(page) {
            paginationNode.appendChild(createAllowlistPageButton(String(page), page, false, page === currentPage));
        });
        paginationNode.appendChild(createAllowlistPageButton('بعدی', currentPage + 1, currentPage >= totalPages, false));
    }

    function renderAllowlist(entries) {
        if (!allowlistNode) {
            return;
        }

        clearAllowlist();
        if (!Array.isArray(entries) || entries.length === 0) {
            addAllowlistEmptyRow('در حال حاضر ایمیلی در این فهرست وجود ندارد.');
            return;
        }

        entries.forEach(function(entry) {
            var item = document.createElement('div');
            item.className = 'settings-admin-email-item';

            var actions = document.createElement('div');
            actions.className = 'settings-admin-email-actions';

            var noteButton = document.createElement('button');
            noteButton.type = 'button';
            noteButton.className = 'settings-admin-icon-button settings-admin-note-button' + (entry.note ? '' : ' is-empty');
            noteButton.setAttribute('data-email', String(entry.email || ''));
            noteButton.setAttribute('data-note', String(entry.note || ''));
            noteButton.setAttribute('aria-label', 'مدیریت یادداشت');
            noteButton.setAttribute('title', 'مدیریت یادداشت');
            noteButton.textContent = '!';
            actions.appendChild(noteButton);

            var deleteButton = document.createElement('button');
            deleteButton.type = 'button';
            deleteButton.className = 'settings-admin-icon-button settings-admin-remove-button';
            deleteButton.setAttribute('data-email', String(entry.email || ''));
            deleteButton.setAttribute('aria-label', 'حذف');
            deleteButton.setAttribute('title', 'حذف');
            deleteButton.textContent = '-';
            actions.appendChild(deleteButton);

            var value = document.createElement('span');
            value.className = 'settings-admin-email-value';
            value.textContent = String(entry.email || '');
            if (entry.note) {
                value.title = String(entry.note);
            }

            item.appendChild(actions);
            item.appendChild(value);
            allowlistNode.appendChild(item);
        });
    }

    function loadAllowlist(page) {
        if (!allowlistNode || !paginationNode || !window.API_URL) {
            return;
        }

        paginationNode.innerHTML = '';
        addAllowlistEmptyRow('در حال بارگذاری...');

        var url = new URL(window.API_URL, window.location.origin);
        url.searchParams.set('action', 'admin_video_upload_allowlist');
        url.searchParams.set('page', String(Math.max(1, Number(page || 1))));

        fetch(url.toString(), {
            credentials: 'same-origin'
        }).then(function(response) {
            if (!response.ok) {
                throw new Error('HTTP_' + response.status);
            }

            return response.json();
        }).then(function(payload) {
            if (!payload || payload.ok !== true) {
                throw new Error('PAYLOAD');
            }

            renderAllowlist(payload.entries || []);
            renderAllowlistPagination(payload.pagination || {});
        }).catch(function() {
            addAllowlistEmptyRow('بارگذاری فهرست استثنا انجام نشد.');
            if (paginationNode) {
                paginationNode.innerHTML = '';
            }
        });
    }

    if (allowlistNode) {
        allowlistNode.addEventListener('click', function(event) {
            var target = event.target;
            var noteButton = target && typeof target.closest === 'function' ? target.closest('.settings-admin-note-button') : null;
            if (noteButton) {
                if (!noteForm || !noteEmailInput || !noteValueInput) {
                    return;
                }

                var email = String(noteButton.getAttribute('data-email') || '').trim();
                var note = String(noteButton.getAttribute('data-note') || '').trim();
                var nextNote = window.prompt('یادداشت این ایمیل را وارد یا ویرایش کنید:', note);
                if (nextNote === null) {
                    return;
                }

                noteEmailInput.value = email;
                noteValueInput.value = nextNote;
                noteForm.submit();
                return;
            }

            var deleteButton = target && typeof target.closest === 'function' ? target.closest('.settings-admin-remove-button') : null;
            if (!deleteButton) {
                return;
            }

            if (!deleteForm || !deleteEmailInput) {
                return;
            }

            if (!window.confirm('آیا حذف این ایمیل از لیست استثنا را تأیید می‌کنید؟')) {
                return;
            }

            deleteEmailInput.value = String(deleteButton.getAttribute('data-email') || '').trim();
            deleteForm.submit();
        });

        loadAllowlist(1);
    }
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
        var appNotificationsEnabled = typeof window.SiteNotifications.notificationsEnabled === 'function'
            ? window.SiteNotifications.notificationsEnabled()
            : true;
        if (window.AfteruAndroid && typeof window.AfteruAndroid.configureBackgroundNotifications === 'function') {
            try {
                window.AfteruAndroid.configureBackgroundNotifications(window.API_URL || 'api', currentPermission === 'granted' && appNotificationsEnabled);
            } catch (error) {
            }
        }
        var prefsDiv = document.getElementById('notification-prefs');
        if (prefsDiv) prefsDiv.hidden = currentPermission !== 'granted' || !appNotificationsEnabled;

        if (currentPermission === 'granted') {
            if (!appNotificationsEnabled) {
                setStatus('اعلان مرورگر از داخل سایت غیرفعال است. هر زمان خواستید می‌توانید دوباره فعالش کنید.', false);
                enableButton.textContent = 'فعال‌سازی اعلان مرورگر';
                enableButton.disabled = false;
                testButton.disabled = true;
                return;
            }
            if (window.API_URL && window.SiteNotifications && typeof window.SiteNotifications.ensurePushSubscription === 'function') {
                window.SiteNotifications.ensurePushSubscription(window.API_URL).catch(function() {
                });
            }
            setStatus('اعلان مرورگر فعال است.', true);
            enableButton.textContent = 'غیرفعال‌سازی اعلان مرورگر';
            enableButton.disabled = false;
            testButton.disabled = false;
            return;
        }

        if (currentPermission === 'denied') {
            setStatus('اعلان هنوز فعال نیست. روی دکمه فعال‌سازی بزنید تا دوباره درخواست شود یا تنظیمات اعلان باز شود.', false);
            enableButton.textContent = 'فعال‌سازی اعلان مرورگر';
            enableButton.disabled = false;
            testButton.disabled = true;
            return;
        }

        setStatus('اعلان هنوز فعال نشده است. روی دکمه فعال‌سازی بزنید تا مرورگر یا برنامه از شما اجازه بگیرد.', false);
        enableButton.textContent = 'فعال‌سازی اعلان مرورگر';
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
                var isEnabled = typeof window.SiteNotifications.notificationsEnabled === 'function'
                    ? window.SiteNotifications.notificationsEnabled()
                    : true;
                if (isEnabled && typeof window.SiteNotifications.disableNotifications === 'function') {
                    setStatus('در حال غیرفعال‌سازی اعلان...', false);
                    await window.SiteNotifications.disableNotifications(window.API_URL || 'api');
                    refreshNotificationUi();
                    return;
                }
                if (!isEnabled && typeof window.SiteNotifications.enableNotifications === 'function') {
                    setStatus('در حال فعال‌سازی دوباره اعلان...', false);
                    await window.SiteNotifications.enableNotifications(window.API_URL || 'api');
                    refreshNotificationUi();
                    return;
                }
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
    var deleteForm = document.getElementById('admin-delete-user-form');
    var deleteEmailInput = document.getElementById('admin-delete-user-email');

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
        cell.colSpan = 4;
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

            var actionCell = document.createElement('td');
            actionCell.className = 'settings-admin-user-action-cell';
            var userEmail = String(user.email || '').trim().toLowerCase();
            if (userEmail !== '' && userEmail !== String(window.MY_EMAIL || '').trim().toLowerCase()) {
                var deleteButton = document.createElement('button');
                deleteButton.type = 'button';
                deleteButton.className = 'settings-admin-icon-button settings-admin-remove-button settings-admin-user-delete-button';
                deleteButton.setAttribute('aria-label', 'حذف کاربر');
                deleteButton.setAttribute('title', 'حذف کاربر');
                deleteButton.setAttribute('data-email', userEmail);
                deleteButton.textContent = '-';
                actionCell.appendChild(deleteButton);
            }
            row.appendChild(actionCell);

            bodyNode.appendChild(row);
        });
    }

    bodyNode.addEventListener('click', function(event) {
        var target = event.target;
        var deleteButton = target && typeof target.closest === 'function' ? target.closest('.settings-admin-user-delete-button') : null;
        if (!deleteButton || !deleteForm || !deleteEmailInput) {
            return;
        }

        var email = String(deleteButton.getAttribute('data-email') || '').trim().toLowerCase();
        if (email === '') {
            return;
        }

        if (!window.confirm('آیا حذف کامل این حساب و همه داده‌های مرتبط با آن را تأیید می‌کنید؟')) {
            return;
        }

        deleteEmailInput.value = email;
        deleteForm.submit();
    });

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

document.addEventListener('DOMContentLoaded', function() {
    var continueForm = document.getElementById('admin-delete-user-continue-form');
    if (!continueForm) {
        return;
    }

    window.setTimeout(function() {
        continueForm.submit();
    }, 900);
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
