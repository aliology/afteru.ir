<?php
require_once __DIR__ . '/bootstrap.php';

app_bootstrap_session();

$error = '';
$notice = app_flash_pull('login_notice', '');
$name = '';
$email = '';
$stayLoggedIn = false;
$showAppDownload = !app_is_embedded_app_request();
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf_or_abort($_POST['csrf_token'] ?? '');

    $users = app_users();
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
    } elseif (rate_limit_is_blocked('login', $loginBucket, APP_LOGIN_ATTEMPT_LIMIT, APP_LOGIN_ATTEMPT_WINDOW)) {
        $error = 'تعداد تلاش‌های ورود بیش از حد مجاز است. چند دقیقه دیگر دوباره تلاش کنید.';
    } else {
        $found = false;
        foreach ($users as &$user) {
            if (normalize_email($user['email'] ?? '') === $email) {
                $found = &$user;
                break;
            }
        }
        unset($user);
        if ($found) {
            if (password_verify($password, $found['password'])) {
                $needsWrite = false;
                if (app_password_needs_rehash_value($found['password'])) {
                    foreach ($users as &$storedUser) {
                        if (normalize_email($storedUser['email'] ?? '') === $email) {
                            $storedUser['password'] = app_hash_password($password);
                            $needsWrite = true;
                            break;
                        }
                    }
                    unset($storedUser);
                }
                $writeOk = true;
                if ($needsWrite) {
                    try {
                        json_write_file(APP_USERS_FILE, $users);
                    } catch (RuntimeException $exception) {
                        $error = 'فایل کاربران در وضعیت امنی برای بروزرسانی نیست. لطفاً بکاپ را بررسی کنید.';
                        $writeOk = false;
                    }
                }
                if (!$writeOk) {
                    // Keep the user on the page rather than risking a partial login flow.
                } else {
                    rate_limit_clear('login', $loginBucket);
                    app_complete_login($email, $stayLoggedIn, 'home');
                }
            } else {
                rate_limit_record_failure('login', $loginBucket, APP_LOGIN_ATTEMPT_WINDOW);
                $error = 'رمز عبور اشتباه است.';
            }
        } else {
            $passwordValidationError = app_password_validation_error($password);
            if ($passwordValidationError !== '') {
                $error = $passwordValidationError;
            } else {
                $newUser = ['email' => $email, 'password' => app_hash_password($password)];
                if ($name !== '') $newUser['name'] = $name;
                $users[] = $newUser;
                try {
                    json_write_file(APP_USERS_FILE, $users);
                } catch (RuntimeException $exception) {
                    $error = 'فایل کاربران در وضعیت امنی برای ثبت‌نام نیست. لطفاً بکاپ را بررسی کنید.';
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
    }
} else {
    $currentUser = current_user_email();
    if ($currentUser !== '' && app_user_exists($currentUser)) {
        app_redirect('home');
    }

    if (isset($_SESSION['user'])) {
    $users = app_users();
    $email = current_user_email();
    foreach ($users as $user) {
        if (normalize_email($user['email'] ?? '') === $email) {
            $name = normalize_name($user['name'] ?? '');
            break;
        }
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
    <div id="particles-js"></div>
    <div class="login-box">
        <?php if ($showAppDownload): ?>
            <a href="<?=htmlspecialchars(app_download_url())?>" class="app-download-button login-download-button" download>دانلود اپلیکیشن اندروید</a>
        <?php endif; ?>
        <h2>ورود / ثبت‌نام</h2>
        <?php if ($notice): ?><div class="settings-message success-message"><?=htmlspecialchars($notice)?></div><?php endif; ?>
        <?php if ($error): ?><div class="error"><?=htmlspecialchars($error)?></div><?php endif; ?>
        <form method="POST" id="auth-form">
            <input type="hidden" name="csrf_token" value="<?=htmlspecialchars(csrf_token())?>">
            <input type="email" name="email" placeholder="ایمیل" required value="<?=htmlspecialchars($email)?>">
            <input type="password" name="password" placeholder="رمز عبور" required>
            <input type="text" name="name" placeholder="نام (اختیاری، برای نمایش بهتر در چت)" value="<?=htmlspecialchars($name)?>">
            <label class="login-stay-toggle" for="stay-logged-in">
                <input id="stay-logged-in" type="checkbox" name="stay_logged_in" value="1"<?= $stayLoggedIn ? ' checked' : '' ?>>
                <span class="login-stay-toggle-track" aria-hidden="true">
                    <span class="login-stay-toggle-thumb"></span>
                </span>
                <span class="login-stay-toggle-text">مرا وارد نگه دار</span>
            </label>
            <button type="submit">ورود / ثبت‌نام</button>
        </form>
        <ul class="helper-text better-list">
            <li>ثبت‌نام فقط با ایمیل انجام می‌شود و نیازی به تأیید ایمیل نیست.</li>
            <li>با اولین ورود، حساب کاربری با همان ایمیل ساخته می‌شود. اگر قبلاً ثبت‌نام کرده‌اید، وارد خواهید شد.</li>
            <li>در صورت تمایل می‌توانید هنگام ثبت‌نام نام خود را وارد کنید؛ برای تغییر نام بعداً از بخش تنظیمات استفاده کنید.</li>
            <li>برای حساب‌های جدید، رمز عبور باید حداقل <?=htmlspecialchars((string) APP_PASSWORD_MIN_LENGTH)?> کاراکتر باشد.</li>
            <li>اگر گزینه «مرا وارد نگه دار» را روشن کنید، حتی بعد از بستن اپ یا مرورگر هم ورود شما تا مدت طولانی حفظ می‌شود.</li>
            <li>پس از اولین ورود موفق، مرورگر شما کلیدهای رمزنگاری گفتگو را می‌سازد و کلید خصوصی را به صورت رمز‌شده با رمز عبور شما روی سرور ذخیره می‌کند.</li>
            <li>پس از ورود، برای شروع چت کافیست ایمیل فرد مورد نظر را در کادر جستجو وارد و جستجو کنید. اگر کاربر وجود داشت، دکمه "شروع چت" نمایش داده می‌شود.</li>
            <li>با توجه به عدم تایید ایمیل امکان بازیابی یا تغییر رمز عبور وجود ندارد؛ لطفاً رمز عبور خود را به خاطر بسپارید.</li>
        </ul>
    </div>

    <script src="assets/crypto.js?v=<?=filemtime(__DIR__.'/assets/crypto.js')?>"></script>
    <script nonce="<?=app_csp_nonce()?>">
        var particlesNode = document.getElementById('particles-js');
        if (particlesNode) {
            particlesNode.style.display = 'none';
        }
    </script>
</body>
</html>
