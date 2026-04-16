<?php
require_once __DIR__ . '/bootstrap.php';

app_bootstrap_session();
$myEmail = require_logged_in_user_or_403();
$groupId = normalize_group_id($_GET['gid'] ?? '');
$chatType = $groupId !== '' ? 'group' : 'direct';
$emailAvatarMap = [];
$emailMap = [];
$threadTitle = '';
$threadSubtitle = '';
$headerAvatarUrl = '';
$headerAvatarInitial = '';
$chatCid = '';
$myUser = app_user_record($myEmail);

if ($chatType === 'group') {
    $group = app_group_record($groupId);
    if (!is_array($group) || !app_group_has_member($group, $myEmail)) {
        http_response_code(404);
        exit('Group not found.');
    }

    $memberEmails = app_group_member_emails($group);
    foreach ($memberEmails as $memberEmail) {
        if (!app_user_exists($memberEmail)) {
            http_response_code(404);
            exit('A group member is missing.');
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

    $threadTitle = (string) ($group['name'] ?? 'Group');
    $threadSubtitle = 'Group preview';
    $headerAvatarUrl = app_group_avatar_url($group);
    $headerAvatarInitial = app_avatar_initial($threadTitle, 'گ');
} else {
    $chatPair = normalize_chat_pair_from_cid($_GET['cid'] ?? '');
    if ($chatPair === null) {
        http_response_code(404);
        exit('Chat not found.');
    }

    [$userOne, $userTwo] = $chatPair;
    $otherUser = $myEmail === $userOne ? $userTwo : ($myEmail === $userTwo ? $userOne : '');
    if ($otherUser === '' || !app_direct_chat_is_accessible($chatPair)) {
        http_response_code(404);
        exit('Chat not found.');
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

    $threadTitle = $emailMap[$otherUser] ?? email_local_part($otherUser);
    $threadSubtitle = 'Direct chat preview';
    $headerAvatarUrl = app_user_profile_image_url(app_user_summary_record($otherUser));
    $headerAvatarInitial = app_avatar_initial($threadTitle);
    $chatCid = build_cid($userOne, $userTwo);
}

app_close_session_readonly();

$frontendEntry = app_frontend_build_entry('index.html');
$assetBasePath = (string) ($frontendEntry['asset_base_path'] ?? 'frontend/dist/');
$entryScriptPath = (string) ($frontendEntry['script_path'] ?? '');
$entryStylePaths = is_array($frontendEntry['style_paths'] ?? null) ? $frontendEntry['style_paths'] : [];
$nonce = app_csp_nonce();
?>
<!DOCTYPE html>
<html lang="fa" class="chat-page chat-<?=htmlspecialchars($chatType)?>">
<head>
    <meta charset="utf-8">
    <title><?=htmlspecialchars($threadTitle)?></title>
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <?=app_render_pwa_head_tags()?>
    <link rel="stylesheet" href="assets/styles.css?v=<?=filemtime(__DIR__ . '/assets/styles.css')?>">
    <?php foreach ($entryStylePaths as $stylePath): ?>
        <link rel="stylesheet" href="<?=htmlspecialchars($assetBasePath . ltrim((string) $stylePath, '/'))?>">
    <?php endforeach; ?>
</head>
<body class="chat-page chat-<?=htmlspecialchars($chatType)?>">
<?=app_render_page_loader('Loading chat preview...')?>
<div id="root">
    <?php if ($entryScriptPath === ''): ?>
        <main style="min-height:100vh;display:grid;place-items:center;padding:24px;box-sizing:border-box;">
            <section style="width:min(720px,100%);padding:32px;border-radius:28px;background:rgba(15,23,32,.82);border:1px solid rgba(148,163,184,.2);box-shadow:0 24px 60px rgba(0,0,0,.28);backdrop-filter:blur(14px);color:#f8fafc;">
                <h1 style="margin:0 0 12px;font-size:2rem;">Migration preview build is missing</h1>
                <p style="margin:0;color:#cbd5e1;line-height:1.7;">
                    The React chat preview route is ready, but <code>frontend/dist/manifest.json</code> is not available on this host yet.
                    Run <code>npm run build</code> locally and upload the generated <code>frontend/dist</code> folder.
                </p>
            </section>
        </main>
    <?php endif; ?>
</div>
<script nonce="<?=htmlspecialchars($nonce)?>">
window.CHAT_CRYPTO_AUTO_INIT = false;
window.CSRF_TOKEN = <?=json_encode(csrf_token(), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)?>;
window.API_URL = new URL(<?=json_encode(app_url('api'), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)?>, window.location.origin).toString();
window.MY_EMAIL = <?=json_encode($myEmail, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)?>;
window.CURRENT_USER_CRYPTO = <?=json_encode([
    'email' => $myEmail,
    'cryptoVersion' => is_array($myUser) ? ($myUser['crypto_version'] ?? null) : null,
    'publicKey' => is_array($myUser) ? ($myUser['public_key'] ?? null) : null,
    'privateKeyBox' => is_array($myUser) ? ($myUser['private_key_box'] ?? null) : null,
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)?>;
window.AfteruMigrationConfig = <?=json_encode([
    'pageTitle' => $threadTitle,
    'pageKind' => 'chatPreview',
    'chatFetchApiUrl' => app_url('api'),
    'reactRecentPreviewUrl' => app_url('react-recent-preview'),
    'pollIntervalMs' => 8000,
    'threadType' => $chatType,
    'threadTitle' => $threadTitle,
    'threadSubtitle' => $threadSubtitle,
    'threadAvatarUrl' => $headerAvatarUrl,
    'threadAvatarInitial' => $headerAvatarInitial,
    'cid' => $chatCid,
    'gid' => $groupId,
    'myEmail' => $myEmail,
    'emailNameMap' => $emailMap,
    'emailAvatarMap' => $emailAvatarMap,
    'currentUserCrypto' => [
        'email' => $myEmail,
        'cryptoVersion' => is_array($myUser) ? ($myUser['crypto_version'] ?? null) : null,
        'publicKey' => is_array($myUser) ? ($myUser['public_key'] ?? null) : null,
        'privateKeyBox' => is_array($myUser) ? ($myUser['private_key_box'] ?? null) : null,
    ],
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)?>;
</script>
<script src="assets/crypto.js?v=<?=filemtime(__DIR__ . '/assets/crypto.js')?>"></script>
<?php if ($entryScriptPath !== ''): ?>
    <script type="module" src="<?=htmlspecialchars($assetBasePath . ltrim($entryScriptPath, '/'))?>"></script>
<?php endif; ?>
<?=app_render_page_loader_script()?>
</body>
</html>
