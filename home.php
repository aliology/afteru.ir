<?php
require_once __DIR__ . '/bootstrap.php';

app_bootstrap_session();
$myEmail = require_logged_in_user_or_redirect();
$users = app_users();
$groupName = normalize_group_name($_POST['group_name'] ?? '');
$selectedGroupMembers = normalize_email_list($_POST['group_members'] ?? []);
$groupError = '';
$searchValue = '';
$searchError = app_flash_pull('home_search_error', '');
$isEmbeddedApp = app_is_embedded_app_request();
$showAppDownload = !$isEmbeddedApp;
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
$groupStorageErrorMessage = 'فایل گروه‌ها در وضعیت امنی برای بروزرسانی نیست. لطفاً بکاپ را بررسی کنید.';

$emailMap = app_email_name_map($users);
$myUser = app_user_record($myEmail, $users);
$myDisplayLabel = $emailMap[$myEmail] ?? '';
$myProfileImageUrl = app_user_profile_image_url($myUser);
$myProfileInitial = app_avatar_initial($myDisplayLabel);

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf_or_abort($_POST['csrf_token'] ?? '');
    $action = (string) ($_POST['action'] ?? '');

    if ($action === 'logout' || isset($_POST['logout'])) {
        destroy_session();
        app_redirect('index');
    }

    if ($action === 'search_user') {
        $searchValue = normalize_email($_POST['search'] ?? '');
        $foundUser = null;

        if ($searchValue !== '' && $searchValue !== $myEmail) {
            foreach ($users as $user) {
                $userEmail = normalize_email($user['email'] ?? '');
                if ($userEmail === $searchValue) {
                    $foundUser = $userEmail;
                    break;
                }
            }
        }

        if ($foundUser !== null) {
            app_redirect('chat', ['cid' => build_cid($myEmail, $foundUser)]);
        }

        app_flash_set('home_search_error', 'هیچ کاربری با این ایمیل یافت نشد.');
        app_redirect('home');
    }

    if ($action === 'create_group') {
        $requestedMembers = $selectedGroupMembers;
        $missingUsers = [];
        foreach ($requestedMembers as $candidate) {
            if ($candidate === $myEmail) {
                continue;
            }
            if (!app_user_exists($candidate, $users)) {
                $missingUsers[] = $candidate;
            }
        }

        $allMembers = normalize_email_list(array_merge([$myEmail], $requestedMembers));
        if ($groupName === '') {
            $groupError = 'نام گروه را وارد کنید.';
        } elseif (count($allMembers) < 2) {
            $groupError = 'حداقل یک عضو دیگر برای گروه وارد کنید.';
        } elseif (!empty($missingUsers)) {
            $groupError = 'این کاربران در سیستم وجود ندارند: ' . implode('، ', $missingUsers);
        } else {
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
                $groupError = $groupStorageErrorMessage;
            }

            if ($groupError === '') {
                app_redirect('chat', ['gid' => $groupId]);
            }
        }
    }
}

app_close_session_readonly();
?>
<!DOCTYPE html>
<html lang="fa" class="home-page<?= $isEmbeddedApp ? ' app-embedded' : '' ?>">
<head>
    <meta charset="utf-8">
    <title>صفحه اصلی چت</title>
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <link rel="stylesheet" href="assets/styles.css?v=<?=filemtime(__DIR__.'/assets/styles.css')?>">
    <link rel="preload" href="assets/site.js?v=<?=filemtime(__DIR__.'/assets/site.js')?>" as="script">
    <link rel="preload" href="assets/crypto.js?v=<?=filemtime(__DIR__.'/assets/crypto.js')?>" as="script">
</head>
<body class="home-page<?= $isEmbeddedApp ? ' app-embedded' : '' ?>">
<div id="particles-js"></div>

<div class="top-bar home-top-bar">
    <div class="home-top-bar-meta">
        <span id="crypto-status" class="home-top-bar-status">در حال آماده‌سازی رمزنگاری...</span>
        <div class="top-bar-group home-top-bar-actions">
            <a href="<?=htmlspecialchars(app_url('settings'))?>" class="top-link">تنظیمات</a>
            <form method="POST" id="logout-form" style="margin:0;">
                <input type="hidden" name="csrf_token" value="<?=htmlspecialchars(csrf_token())?>">
                <input type="hidden" name="action" value="logout">
                <button type="submit" name="logout" value="1" class="top-link top-link-button">خروج</button>
            </form>
        </div>
    </div>
    <div class="top-bar-account">
        <?php if ($myProfileImageUrl !== ''): ?>
            <a href="<?=htmlspecialchars(app_url('settings'))?>" class="app-avatar-link" aria-label="رفتن به تنظیمات حساب">
                <span class="app-avatar" aria-hidden="true">
                    <img src="<?=htmlspecialchars($myProfileImageUrl)?>" alt="" class="app-avatar-image">
                </span>
            </a>
        <?php else: ?>
            <a href="<?=htmlspecialchars(app_url('settings'))?>" class="app-avatar-link" aria-label="رفتن به تنظیمات حساب">
                <span class="app-avatar app-avatar-placeholder" aria-hidden="true"><?=htmlspecialchars($myProfileInitial)?></span>
            </a>
        <?php endif; ?>
        <?php if ($myDisplayLabel !== ''): ?>
        <span class="top-bar-account-label">
            <span class="top-bar-account-name"><?=htmlspecialchars($myDisplayLabel)?></span>
        </span>
        <?php endif; ?>
    </div>
    <details class="site-notice">
        <summary class="site-notice-summary">
            <span class="site-notice-summary-main">
                <span class="site-notice-summary-title">اطلاعیه</span>
                <?php if ($noticeUpdatedDate !== ''): ?>
                    <span class="site-notice-summary-date">آخرین آپدیت: <?=htmlspecialchars($noticeUpdatedDate)?></span>
                <?php endif; ?>
                <span class="site-notice-summary-hint">برای دیدن جزئیات بزنید</span>
            </span>
            <span class="site-notice-summary-icon" aria-hidden="true">
                <svg viewBox="0 0 20 20" fill="currentColor">
                    <path d="M5.3 7.8a1 1 0 0 1 1.4 0L10 11l3.3-3.2a1 1 0 1 1 1.4 1.4l-4 3.9a1 1 0 0 1-1.4 0l-4-3.9a1 1 0 0 1 0-1.4z"/>
                </svg>
            </span>
        </summary>
        <div class="site-notice-panel">
            <div class="site-notice-action-row">
                <a href="<?=htmlspecialchars(app_url('chat', ['cid' => build_cid($myEmail, 'admin@afteru.ir')]))?>" class="site-notice-download-button site-notice-admin-button">
                    <?php if ($noticeAdminAvatarUrl !== ''): ?>
                        <span class="site-notice-admin-avatar" aria-hidden="true">
                            <img src="<?=htmlspecialchars($noticeAdminAvatarUrl)?>" alt="" class="site-notice-admin-avatar-image">
                        </span>
                    <?php endif; ?>
                    <span>ارتباط با ادمین</span>
                </a>
            </div>
            <p class="site-notice-text">
                <?=htmlspecialchars(app_site_notice_primary_text())?>
            </p>
            <p class="site-notice-text">
                نسخه اپلیکیشن را به‌روز نگه دارید تا از آخرین امکانات سایت استفاده کنید
                <?php if ($latestAppUpdateDate !== ''): ?>
                    <span class="site-notice-inline-update">
                        آخرین به روز رسانی اپلیکیشن:
                        <?=htmlspecialchars($latestAppUpdateDate)?>
                    </span>
                <?php endif; ?>
            </p>

            <div class="site-notice-update">
                <a href="<?=htmlspecialchars(app_download_url())?>" class="site-notice-download-button" download>دانلود آخرین نسخه</a>
            </div>

            <ul class="site-notice-list">
                <li>همه پیام‌ها شامل متن، تصویر، PDF و پیام صوتی برای امنیت بیشتر شما در ۳ مرحله رمزنگاری می‌شوند.</li>
                    <li>تمام تصاویر، ویدیوها، فایل‌های PDF و پیام‌های صوتی  پس از ۱۲ ساعت به‌صورت خودکار حذف می‌شوند. این کار برای آزادسازی منابع سرور و حفظ پایداری و رایگان ماندن سرویس انجام می‌شود.</li>
                <li>بهبود نوتیفیکیشن و افزودن فعال سازی ویبره و صدا.</li>
                <li>افزایش محدودیت حجم آپلود و افزودن امکان آپلود PDF.</li>
                <li>آپدیت مهم: افزودن مکانیزم خودتخریبی علاوه بر ۳ لایه امنیتی قبلی جهت امنیت بیشتر در صورت بروز هر گونه مشکل احتمالی که منجر به حذف اتوماتیک تمامی اطلاعات کاربران از کل اپلیکیشن خواهد شد.</li>
            </ul>
        </div>
    </details>
</div>

<?php if ($showAppDownload): ?>
    <a href="<?=htmlspecialchars(app_download_url())?>" class="app-download-button home-download-button" download>دانلود اپلیکیشن اندروید</a>
<?php endif; ?>

<form method="POST" class="search-form">
    <input type="hidden" name="csrf_token" value="<?=htmlspecialchars(csrf_token())?>">
    <input type="hidden" name="action" value="search_user">
    <input type="text" name="search" value="<?=htmlspecialchars($searchValue)?>" placeholder="ایمیل مخاطب مورد نظر را وارد کنید">
    <button type="submit">جستجو</button>
</form>

<?php if ($searchError !== ''): ?>
    <div class="error home-search-error"><?=htmlspecialchars($searchError)?></div>
<?php endif; ?>

<details class="group-create-panel" <?= $groupError !== '' ? 'open' : '' ?>>
    <summary class="group-create-toggle">ساخت گروه جدید</summary>
    <form method="POST" class="group-create-form" id="group-create-form">
        <input type="hidden" name="csrf_token" value="<?=htmlspecialchars(csrf_token())?>">
        <input type="hidden" name="action" value="create_group">
        <input type="text" name="group_name" placeholder="نام گروه" value="<?=htmlspecialchars($groupName)?>">
        <div class="group-member-picker">
            <div class="group-member-row">
                <input type="email" id="group-member-email" placeholder="ایمیل عضو را وارد کنید">
                <button type="button" id="group-member-add" class="group-member-add-button">افزودن عضو</button>
            </div>
            <div id="group-create-feedback" class="group-create-feedback" style="display:none;"></div>
            <div id="group-selected-members" class="group-selected-members"></div>
            <div id="group-hidden-members" class="group-hidden-members"></div>
        </div>
        <?php if ($groupError !== ''): ?>
            <div class="error" style="margin-top: 10px;"><?=htmlspecialchars($groupError)?></div>
        <?php endif; ?>
        <button type="submit" class="group-create-submit">ایجاد گروه</button>
    </form>
</details>

<div id="recent-chats-section">
    <div class="settings-muted" style="text-align:center; margin-top:18px;">در حال بارگذاری گفتگوهای اخیر...</div>
</div>

<script nonce="<?=app_csp_nonce()?>">
window.CSRF_TOKEN = "<?=htmlspecialchars(csrf_token())?>";
window.API_URL = <?=json_encode(app_url('api'), JSON_UNESCAPED_UNICODE | JSON_HEX_TAG)?>;
window.GROUP_MEMBER_INITIAL = <?=json_encode(array_values($selectedGroupMembers), JSON_UNESCAPED_UNICODE | JSON_HEX_TAG)?>;
window.GROUP_MEMBER_LABELS = <?=json_encode(array_intersect_key($emailMap, array_flip($selectedGroupMembers)), JSON_UNESCAPED_UNICODE | JSON_HEX_TAG)?>;
window.MY_EMAIL = "<?=htmlspecialchars($myEmail)?>";
window.CURRENT_USER_CRYPTO = <?=json_encode([
    'email' => $myEmail,
    'cryptoVersion' => is_array($myUser) ? ($myUser['crypto_version'] ?? null) : null,
    'publicKey' => is_array($myUser) ? ($myUser['public_key'] ?? null) : null,
    'privateKeyBox' => is_array($myUser) ? ($myUser['private_key_box'] ?? null) : null,
], JSON_UNESCAPED_UNICODE | JSON_HEX_TAG)?>;
</script>
<script src="assets/site.js?v=<?=filemtime(__DIR__.'/assets/site.js')?>"></script>
<script src="assets/crypto.js?v=<?=filemtime(__DIR__.'/assets/crypto.js')?>"></script>
<script nonce="<?=app_csp_nonce()?>">
document.addEventListener('DOMContentLoaded', function() {
    const memberInput = document.getElementById('group-member-email');
    const addButton = document.getElementById('group-member-add');
    const selectedMembersNode = document.getElementById('group-selected-members');
    const hiddenMembersNode = document.getElementById('group-hidden-members');
    const feedbackNode = document.getElementById('group-create-feedback');

    if (memberInput && addButton && selectedMembersNode && hiddenMembersNode) {
        const selectedMembers = new Map();
        const initialMembers = Array.isArray(window.GROUP_MEMBER_INITIAL) ? window.GROUP_MEMBER_INITIAL : [];
        const labels = window.GROUP_MEMBER_LABELS || {};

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

        function syncHiddenInputs() {
            hiddenMembersNode.innerHTML = '';
            Array.from(selectedMembers.keys()).sort().forEach(function(email) {
                const input = document.createElement('input');
                input.type = 'hidden';
                input.name = 'group_members[]';
                input.value = email;
                hiddenMembersNode.appendChild(input);
            });
        }

        function renderMembers() {
            selectedMembersNode.innerHTML = '';
            if (selectedMembers.size === 0) {
                const empty = document.createElement('div');
                empty.className = 'group-selected-empty';
                empty.textContent = 'هنوز عضوی اضافه نشده است.';
                selectedMembersNode.appendChild(empty);
                syncHiddenInputs();
                return;
            }

            Array.from(selectedMembers.entries()).sort(function(left, right) {
                return left[0].localeCompare(right[0]);
            }).forEach(function(entry) {
                const email = entry[0];
                const label = entry[1];
                const chip = document.createElement('div');
                chip.className = 'group-selected-chip';

                const text = document.createElement('span');
                text.textContent = label;

                const remove = document.createElement('button');
                remove.type = 'button';
                remove.className = 'group-chip-remove';
                remove.textContent = 'حذف';
                remove.addEventListener('click', function() {
                    selectedMembers.delete(email);
                    renderMembers();
                    showFeedback('', false);
                });

                chip.appendChild(text);
                chip.appendChild(remove);
                selectedMembersNode.appendChild(chip);
            });

            syncHiddenInputs();
        }

        async function addMemberFromInput() {
            const email = String(memberInput.value || '').trim().toLowerCase();
            if (!email) {
                showFeedback('ایمیل عضو را وارد کنید.', true);
                return;
            }
            if (email === String(window.MY_EMAIL || '').toLowerCase()) {
                showFeedback('شما به صورت خودکار عضو گروه هستید.', true);
                return;
            }
            if (selectedMembers.has(email)) {
                showFeedback('این کاربر قبلاً به لیست گروه اضافه شده است.', true);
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

                selectedMembers.set(email, labels[email] || email);
                memberInput.value = '';
                renderMembers();
                showFeedback('کاربر به لیست گروه اضافه شد.', false);
            } catch (error) {
                showFeedback('جستجوی کاربر انجام نشد.', true);
            } finally {
                addButton.disabled = false;
                memberInput.focus();
            }
        }

        initialMembers.forEach(function(email) {
            if (email && email !== window.MY_EMAIL) {
                selectedMembers.set(email, labels[email] || email);
            }
        });
        renderMembers();

        addButton.addEventListener('click', function() {
            addMemberFromInput();
        });
        memberInput.addEventListener('keydown', function(event) {
            if (event.key === 'Enter') {
                event.preventDefault();
                addMemberFromInput();
            }
        });
    }
});

(function() {
    const recentChatsSection = document.getElementById('recent-chats-section');
    if (!recentChatsSection) {
        return;
    }

    const lowBandwidth = !!(window.SitePerformance && window.SitePerformance.isLowBandwidthConnection());
    const RECENT_CHATS_ACTIVE_MS = lowBandwidth ? 75000 : 60000;
    const RECENT_CHATS_HIDDEN_MS = lowBandwidth ? 60000 : 45000;
    const RECENT_CHATS_ERROR_MS = lowBandwidth ? 120000 : 90000;
    let recentChatsTimer = null;
    let recentChatsInFlight = false;

    function currentRecentChatsInterval(hasError) {
        if (hasError) {
            return RECENT_CHATS_ERROR_MS;
        }

        if (window.SitePerformance && window.SitePerformance.isOffline()) {
            return RECENT_CHATS_ERROR_MS;
        }

        return document.hidden ? RECENT_CHATS_HIDDEN_MS : RECENT_CHATS_ACTIVE_MS;
    }

    function scheduleRecentChatsRefresh(delay) {
        if (recentChatsTimer) {
            window.clearTimeout(recentChatsTimer);
        }

        recentChatsTimer = window.setTimeout(refreshRecentChats, Math.max(500, Number(delay || 0)));
    }

    function refreshRecentChats() {
        if (recentChatsInFlight) {
            scheduleRecentChatsRefresh(currentRecentChatsInterval(false));
            return;
        }

        recentChatsInFlight = true;
        fetch('<?=htmlspecialchars(app_url('recent-chats'))?>', { cache: 'no-store' })
            .then(function(res) {
                if (!res.ok) {
                    throw new Error('recent-chats');
                }
                return res.text();
            })
            .then(function(html) {
                recentChatsSection.innerHTML = html;
                scheduleRecentChatsRefresh(currentRecentChatsInterval(false));
            })
            .catch(function() {
                scheduleRecentChatsRefresh(currentRecentChatsInterval(true));
            })
            .finally(function() {
                recentChatsInFlight = false;
            });
    }

    // Allow site.js notification poller to trigger an immediate refresh
    // when it detects a new message, instead of waiting for the slow baseline timer.
    window.refreshRecentChatsNow = function() { scheduleRecentChatsRefresh(300); };

    document.addEventListener('visibilitychange', function() {
        if (!document.hidden) {
            scheduleRecentChatsRefresh(800);
        }
    });

    window.addEventListener('pageshow', function() {
        scheduleRecentChatsRefresh(150);
    });

    window.addEventListener('beforeunload', function() {
        if (recentChatsTimer) {
            window.clearTimeout(recentChatsTimer);
            recentChatsTimer = null;
        }
    });

    scheduleRecentChatsRefresh(250);
})();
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
