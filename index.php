<?php
require_once __DIR__ . '/bootstrap.php';

app_bootstrap_session();

$error = '';
$notice = app_flash_pull('login_notice', '');
$name = '';
$email = '';
$stayLoggedIn = false;
$authMode = 'login';
$showAppDownload = !app_is_embedded_app_request() && !app_is_ios_request();
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!app_verify_login_request($_POST['csrf_token'] ?? '')) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }

    $authMode = (string) ($_POST['auth_mode'] ?? 'login');
    $authMode = $authMode === 'register' ? 'register' : 'login';
    $rawEmail = strtolower(trim((string) ($_POST['email'] ?? '')));
    $email = normalize_email($_POST['email'] ?? '');
    $password = (string) ($_POST['password'] ?? '');
    $name = normalize_name($_POST['name'] ?? '');
    $stayLoggedIn = (string) ($_POST['stay_logged_in'] ?? '') === '1';
    $loginBucket = $rawEmail . '|' . client_ip_address();

    if (!$email || !$password) {
        $error = 'لطفاً همه فیلدها را پر کنید.';
    } elseif (strlen($password) > 255) {
        $error = 'رمز عبور نامعتبر است.';
    } elseif ($authMode === 'login') {
        if (rate_limit_is_blocked('login', $loginBucket, APP_LOGIN_ATTEMPT_LIMIT, APP_LOGIN_ATTEMPT_WINDOW)) {
            $error = 'تعداد تلاش‌های ورود بیش از حد مجاز است. چند دقیقه دیگر دوباره تلاش کنید.';
        } else {
            $found = app_user_storage_get_auth_user_by_email($email);
            if (!is_array($found) || !password_verify($password, (string) ($found['password'] ?? ''))) {
                rate_limit_record_failure('login', $loginBucket, APP_LOGIN_ATTEMPT_WINDOW);
                $error = 'ورود ناموفق بود. ایمیل یا رمز عبور اشتباه است.';
            } else {
                $writeOk = true;
                if (app_password_needs_rehash_value((string) $found['password'])) {
                    try {
                        $updatedUser = app_user_storage_update_user($email, function ($storedUser) use ($password) {
                            $storedUser['password'] = app_hash_password($password);
                            return $storedUser;
                        });
                        $writeOk = is_array($updatedUser);
                    } catch (RuntimeException $exception) {
                        $error = 'بروزرسانی اطلاعات کاربر انجام نشد. لطفاً دوباره تلاش کنید.';
                        $writeOk = false;
                    }
                }
                if ($writeOk) {
                    rate_limit_clear('login', $loginBucket);
                    app_complete_login($email, $stayLoggedIn, 'home');
                }
            }
        }
    } else {
        $passwordValidationError = app_password_validation_error($password);
        if ($passwordValidationError !== '') {
            $error = $passwordValidationError;
        } elseif (app_user_exists($email)) {
            $error = 'برای این ایمیل قبلاً حساب ساخته شده است. از بخش ورود استفاده کنید.';
        } else {
            $newUser = ['email' => $email, 'password' => app_hash_password($password)];
            if ($name !== '') {
                $newUser['name'] = $name;
            }

            try {
                $createdUser = app_user_storage_create_user($newUser);
                if (!is_array($createdUser)) {
                    $error = 'ثبت‌نام انجام نشد. لطفاً دوباره تلاش کنید.';
                }
            } catch (RuntimeException $exception) {
                $error = 'ثبت‌نام کاربر انجام نشد. لطفاً دوباره تلاش کنید.';
                app_log_users_file_event('register-blocked', [
                    'email' => $email,
                    'reason' => $exception->getMessage(),
                ]);
            }

            if ($error === '') {
                rate_limit_clear('login', $loginBucket);
                app_complete_login($email, $stayLoggedIn, 'home');
            }
        }
    }
} else {
    $currentUser = current_user_email();
    if ($currentUser !== '' && app_user_exists($currentUser)) {
        app_redirect('home');
    }

    if (isset($_SESSION['user'])) {
        $email = current_user_email();
        $user = app_user_record($email);
        if (is_array($user)) {
            $name = normalize_name($user['name'] ?? '');
        }
    }
}

app_close_session_readonly();
?>
<!DOCTYPE html>
<html lang="fa" dir="rtl" class="login-page">
<head>
    <meta charset="utf-8">
    <title>ورود / ثبت‌نام چت</title>
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <?=app_render_pwa_head_tags()?>
    <link rel="stylesheet" href="assets/styles.css?v=<?=filemtime(__DIR__.'/assets/styles.css')?>">
    <link rel="preload" href="assets/crypto.js?v=<?=filemtime(__DIR__.'/assets/crypto.js')?>" as="script">
</head>
<body class="flex items-center justify-center min-h-screen login-page">
    <?=app_render_page_loader('در حال آماده‌سازی ورود...')?>
    <div id="particles-js"></div>
    <div class="login-box auth-login-box">
        <div class="auth-brand">
            <img src="icon.png" alt="Afteru" class="auth-brand-logo">
        </div>
        <?php if ($showAppDownload): ?>
            <a href="<?=htmlspecialchars(app_download_url())?>" class="app-download-button login-download-button" download>دانلود اپلیکیشن اندروید</a>
        <?php endif; ?>
        <div class="auth-mode-toggle" role="tablist" aria-label="انتخاب فرم احراز هویت" data-auth-mode="<?=htmlspecialchars($authMode)?>">
            <button type="button" class="auth-mode-button<?= $authMode === 'login' ? ' is-active' : '' ?>" data-auth-mode-target="login" aria-pressed="<?= $authMode === 'login' ? 'true' : 'false' ?>">ورود</button>
            <button type="button" class="auth-mode-button<?= $authMode === 'register' ? ' is-active' : '' ?>" data-auth-mode-target="register" aria-pressed="<?= $authMode === 'register' ? 'true' : 'false' ?>">ثبت‌نام</button>
        </div>
        <?php if ($notice): ?><div class="settings-message success-message"><?=htmlspecialchars($notice)?></div><?php endif; ?>
        <?php if ($error): ?><div class="error"><?=htmlspecialchars($error)?></div><?php endif; ?>
        <form method="POST" id="auth-form" class="auth-form-shell" data-auth-mode="<?=htmlspecialchars($authMode)?>">
            <input type="hidden" name="csrf_token" value="<?=htmlspecialchars(csrf_token())?>">
            <input type="hidden" name="auth_mode" id="auth-mode-input" value="<?=htmlspecialchars($authMode)?>">
            <div class="auth-form-stage">
                <div class="auth-form-card">
                    <section class="auth-form-face auth-form-face-login" data-auth-panel="login" aria-hidden="<?= $authMode === 'login' ? 'false' : 'true' ?>">
                        <div class="auth-form-face-inner">
                            <input type="email" name="email" placeholder="ایمیل" autocomplete="email" required data-auth-group="login" data-auth-required="1" data-auth-sync="email" data-auth-autofocus="1" value="<?=htmlspecialchars($email)?>"<?= $authMode === 'login' ? '' : ' disabled' ?>>
                            <input type="password" name="password" placeholder="رمز عبور" autocomplete="current-password" required data-auth-group="login" data-auth-required="1" data-auth-sync="password" value=""<?= $authMode === 'login' ? '' : ' disabled' ?>>
                            <label class="login-stay-toggle auth-stay-toggle" for="stay-logged-in-login">
                                <input id="stay-logged-in-login" type="checkbox" name="stay_logged_in" value="1" data-auth-group="login" data-auth-sync="stay_logged_in"<?= $stayLoggedIn ? ' checked' : '' ?><?= $authMode === 'login' ? '' : ' disabled' ?>>
                                <span class="login-stay-toggle-track" aria-hidden="true">
                                    <span class="login-stay-toggle-thumb"></span>
                                </span>
                                <span class="login-stay-toggle-text">مرا وارد نگه دار</span>
                            </label>
                            <button type="submit" class="auth-submit-button" data-auth-group="login"<?= $authMode === 'login' ? '' : ' disabled' ?>>ورود</button>
                        </div>
                    </section>
                    <section class="auth-form-face auth-form-face-register" data-auth-panel="register" aria-hidden="<?= $authMode === 'register' ? 'false' : 'true' ?>">
                        <div class="auth-form-face-inner">
                            <input type="email" name="email" placeholder="ایمیل" autocomplete="email" required data-auth-group="register" data-auth-required="1" data-auth-sync="email" data-auth-autofocus="1" value="<?=htmlspecialchars($email)?>"<?= $authMode === 'register' ? '' : ' disabled' ?>>
                            <input type="password" name="password" placeholder="رمز عبور" autocomplete="new-password" required data-auth-group="register" data-auth-required="1" data-auth-sync="password" value=""<?= $authMode === 'register' ? '' : ' disabled' ?>>
                            <input type="text" name="name" placeholder="نام (اختیاری، برای نمایش بهتر در چت)" autocomplete="name" data-auth-group="register" data-auth-sync="name" value="<?=htmlspecialchars($name)?>"<?= $authMode === 'register' ? '' : ' disabled' ?>>
                            <label class="login-stay-toggle auth-stay-toggle" for="stay-logged-in-register">
                                <input id="stay-logged-in-register" type="checkbox" name="stay_logged_in" value="1" data-auth-group="register" data-auth-sync="stay_logged_in"<?= $stayLoggedIn ? ' checked' : '' ?><?= $authMode === 'register' ? '' : ' disabled' ?>>
                                <span class="login-stay-toggle-track" aria-hidden="true">
                                    <span class="login-stay-toggle-thumb"></span>
                                </span>
                                <span class="login-stay-toggle-text">مرا وارد نگه دار</span>
                            </label>
                            <button type="submit" class="auth-submit-button auth-submit-button-register" data-auth-group="register"<?= $authMode === 'register' ? '' : ' disabled' ?>>ثبت‌نام</button>
                        </div>
                    </section>
                </div>
            </div>
        </form>
        <ul class="helper-text better-list">
            <li>ثبت‌نام فقط با ایمیل انجام می‌شود و نیازی به تأیید ایمیل نیست.</li>
            <li>برای حساب‌های جدید، رمز عبور باید حداقل <?=htmlspecialchars((string) APP_PASSWORD_MIN_LENGTH)?> کاراکتر باشد.</li>
            <li>پس از ورود، برای شروع چت کافیست ایمیل فرد مورد نظر را در کادر جستجو وارد و جستجو کنید. اگر کاربر وجود داشت، دکمه "شروع چت" نمایش داده می‌شود.</li>
            <li>با توجه به عدم تایید ایمیل امکان بازیابی یا تغییر رمز عبور وجود ندارد؛ لطفاً رمز عبور خود را به خاطر بسپارید.</li>
        </ul>
    </div>

    <script src="assets/crypto.js?v=<?=filemtime(__DIR__.'/assets/crypto.js')?>"></script>
    <?=app_render_page_loader_script()?>
    <script nonce="<?=app_csp_nonce()?>">
        var particlesNode = document.getElementById('particles-js');
        if (particlesNode) {
            particlesNode.style.display = 'none';
        }

        document.addEventListener('DOMContentLoaded', function() {
            var authForm = document.getElementById('auth-form');
            var modeInput = document.getElementById('auth-mode-input');
            var authModeToggle = document.querySelector('.auth-mode-toggle');
            var authFormStage = authForm ? authForm.querySelector('.auth-form-stage') : null;
            var toggleButtons = Array.prototype.slice.call(document.querySelectorAll('[data-auth-mode-target]'));
            var syncFields = Array.prototype.slice.call(document.querySelectorAll('[data-auth-sync]'));

            if (!authForm || !modeInput || !authModeToggle || !authFormStage || toggleButtons.length === 0) {
                return;
            }

            function syncAuthField(source) {
                var syncKey = source.getAttribute('data-auth-sync');
                if (!syncKey) {
                    return;
                }

                syncFields.forEach(function(field) {
                    if (field === source || field.getAttribute('data-auth-sync') !== syncKey) {
                        return;
                    }

                    if (field.type === 'checkbox') {
                        field.checked = source.checked;
                    } else {
                        field.value = source.value;
                    }
                });
            }

            function applyAuthMode(mode, shouldFocus) {
                mode = mode === 'register' ? 'register' : 'login';
                authForm.setAttribute('data-auth-mode', mode);
                modeInput.value = mode;
                authModeToggle.setAttribute('data-auth-mode', mode);

                toggleButtons.forEach(function(button) {
                    var isActive = button.getAttribute('data-auth-mode-target') === mode;
                    button.classList.toggle('is-active', isActive);
                    button.setAttribute('aria-pressed', isActive ? 'true' : 'false');
                });

                Array.prototype.forEach.call(document.querySelectorAll('[data-auth-panel]'), function(panel) {
                    panel.setAttribute('aria-hidden', panel.getAttribute('data-auth-panel') === mode ? 'false' : 'true');
                });

                Array.prototype.forEach.call(document.querySelectorAll('[data-auth-group]'), function(field) {
                    var isActive = field.getAttribute('data-auth-group') === mode;
                    var isRequired = field.getAttribute('data-auth-required') === '1';
                    field.disabled = !isActive;
                    field.required = isActive && isRequired;
                });

                updateAuthStageHeight(mode);

                if (shouldFocus) {
                    var focusField = authForm.querySelector('[data-auth-group="' + mode + '"][data-auth-autofocus="1"]');
                    if (focusField) {
                        window.setTimeout(function() {
                            focusField.focus();
                        }, 180);
                    }
                }
            }

            function updateAuthStageHeight(mode) {
                var activePanel = authForm.querySelector('[data-auth-panel="' + mode + '"]');
                if (!activePanel) {
                    return;
                }

                var activePanelInner = activePanel.querySelector('.auth-form-face-inner');
                if (!activePanelInner) {
                    return;
                }

                window.requestAnimationFrame(function() {
                    authFormStage.style.height = activePanelInner.scrollHeight + 'px';
                });
            }

            syncFields.forEach(function(field) {
                var eventName = field.type === 'checkbox' ? 'change' : 'input';
                field.addEventListener(eventName, function() {
                    syncAuthField(field);
                });
            });

            toggleButtons.forEach(function(button) {
                button.addEventListener('click', function() {
                    applyAuthMode(button.getAttribute('data-auth-mode-target'), true);
                });
            });

            applyAuthMode(modeInput.value, false);
            window.addEventListener('resize', function() {
                updateAuthStageHeight(modeInput.value);
            });
        });
    </script>
</body>
</html>
