<?php
require_once __DIR__ . '/bootstrap.php';

app_bootstrap_session();
$myEmail = require_logged_in_user_or_403();
$clientVersion = max(0, (int) ($_GET['since'] ?? 0));
$limit = max(1, min(50, (int) ($_GET['limit'] ?? 10)));
$offset = max(0, (int) ($_GET['offset'] ?? 0));
$wantsJson = (string) ($_GET['format'] ?? '') === 'json';
$currentVersion = function_exists('app_recent_thread_items_current_version')
    ? app_recent_thread_items_current_version($myEmail)
    : 0;
if ($currentVersion <= 0 && function_exists('app_touch_recent_thread_items_version')) {
    $currentVersion = app_touch_recent_thread_items_version($myEmail);
}

if (!headers_sent() && $currentVersion > 0) {
    header('X-Recent-Threads-Version: ' . $currentVersion);
}

if ($offset === 0 && $clientVersion > 0 && $currentVersion > 0 && $clientVersion === $currentVersion) {
    http_response_code(204);
    exit;
}

app_close_session_readonly();

$pagedThreadItems = function_exists('app_recent_thread_items_for_user_page')
    ? app_recent_thread_items_for_user_page($myEmail, $limit, $offset)
    : [
        'items' => array_slice(app_recent_thread_items_for_user($myEmail), $offset, $limit),
        'total' => count(app_recent_thread_items_for_user($myEmail)),
    ];
$pageItems = is_array($pagedThreadItems['items'] ?? null) ? $pagedThreadItems['items'] : [];
$totalThreads = max(0, (int) ($pagedThreadItems['total'] ?? count($pageItems)));
$hasMore = ($offset + count($pageItems)) < $totalThreads;

function app_recent_chats_render_items($threadItems) {
    ob_start();
    foreach ($threadItems as $thread):
        $isGroupThread = (($thread['type'] ?? '') === 'group');
        $hasUnread = ((int) ($thread['unread'] ?? 0)) > 0;
        $hasReactionOnly = !$hasUnread && !empty($thread['has_unseen_reaction']);
        ?>
        <li style="position:relative;">
            <a href="<?=htmlspecialchars($thread['url'])?>" class="start-chat-btn recent-chat-thread<?= $isGroupThread ? ' recent-chat-thread-group' : '' ?><?= $hasUnread ? ' recent-chat-thread-unread' : '' ?><?= $hasReactionOnly ? ' recent-chat-thread-reacted' : '' ?>">
                <span class="recent-chat-thread-content">
                    <?php if (($thread['avatar_url'] ?? '') !== ''): ?>
                        <span class="app-avatar recent-chat-thread-avatar" aria-hidden="true">
                            <img src="<?=htmlspecialchars($thread['avatar_url'])?>" alt="" class="app-avatar-image">
                        </span>
                    <?php else: ?>
                        <span class="app-avatar app-avatar-placeholder recent-chat-thread-avatar" aria-hidden="true"><?=htmlspecialchars($thread['avatar_initial'] ?? '؟')?></span>
                    <?php endif; ?>
                    <span class="recent-chat-thread-label"><?=htmlspecialchars($thread['label'])?></span>
                </span>
                <?php if ($isGroupThread): ?>
                    <span class="recent-chat-thread-kind">گروه</span>
                <?php endif; ?>
                <?php if ($hasUnread): ?>
                    <span class="unread-badge"><?= (int) $thread['unread'] ?></span>
                <?php elseif ($hasReactionOnly): ?>
                    <span class="reaction-badge" aria-label="واکنش جدید">❤</span>
                <?php endif; ?>
            </a>
        </li>
        <?php
    endforeach;
    return ob_get_clean();
}

if ($wantsJson) {
    app_send_json_headers();
    echo json_encode([
        'ok' => true,
        'html' => app_recent_chats_render_items($pageItems),
        'has_more' => $hasMore,
        'limit' => $limit,
        'offset' => $offset,
        'returned' => count($pageItems),
        'total' => $totalThreads,
        'version' => $currentVersion,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
?>

<?php if ($totalThreads > 0): ?>
    <div style="margin: 18px 0 0 0; text-align: center;">
        <b class="recent-chats">گفتگوهای اخیر شما:</b>
        <ul class="user-list">
            <?=app_recent_chats_render_items($pageItems)?>
        </ul>
        <?php if ($hasMore): ?>
            <button type="button" class="recent-chats-load-more" data-recent-chats-load-more>نمایش گفتگوهای بیشتر</button>
        <?php endif; ?>
    </div>
<?php endif; ?>
