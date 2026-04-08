<?php
require_once __DIR__ . '/bootstrap.php';

app_bootstrap_session();
$myEmail = require_logged_in_user_or_403();
$clientVersion = max(0, (int) ($_GET['since'] ?? 0));
$currentVersion = function_exists('app_recent_thread_items_current_version')
    ? app_recent_thread_items_current_version($myEmail)
    : 0;
if ($currentVersion <= 0 && function_exists('app_touch_recent_thread_items_version')) {
    $currentVersion = app_touch_recent_thread_items_version($myEmail);
}

if (!headers_sent() && $currentVersion > 0) {
    header('X-Recent-Threads-Version: ' . $currentVersion);
}

if ($clientVersion > 0 && $currentVersion > 0 && $clientVersion === $currentVersion) {
    http_response_code(204);
    exit;
}

app_close_session_readonly();

$threadItems = app_recent_thread_items_for_user($myEmail);
?>

<?php if (!empty($threadItems)): ?>
    <div style="margin: 18px 0 0 0; text-align: center;">
        <b class="recent-chats">گفتگوهای اخیر شما:</b>
        <ul class="user-list">
            <?php foreach ($threadItems as $thread): ?>
            <li style="position:relative;">
                <?php $isGroupThread = (($thread['type'] ?? '') === 'group'); ?>
                <?php $hasUnread = ((int) ($thread['unread'] ?? 0)) > 0; ?>
                <?php $hasReactionOnly = !$hasUnread && !empty($thread['has_unseen_reaction']); ?>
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
            <?php endforeach; ?>
        </ul>
    </div>
<?php endif; ?>
