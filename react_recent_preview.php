<?php
require_once __DIR__ . '/bootstrap.php';

app_bootstrap_session();
require_logged_in_user_or_403();
app_close_session_readonly();

$frontendEntry = app_frontend_build_entry('index.html');
$assetBasePath = (string) ($frontendEntry['asset_base_path'] ?? 'frontend/dist/');
$entryScriptPath = (string) ($frontendEntry['script_path'] ?? '');
$entryStylePaths = is_array($frontendEntry['style_paths'] ?? null) ? $frontendEntry['style_paths'] : [];
$nonce = app_csp_nonce();
$migrationBackendConfig = app_migration_page_backend_config();
$isProductionReactFallback = app_production_frontend_mode() === 'react'
    && !app_production_node_proxy_enabled()
    && (string) ($_GET['legacy'] ?? '') !== '1';
?>
<!DOCTYPE html>
<html lang="fa" class="home-page">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title><?=htmlspecialchars($isProductionReactFallback ? 'صفحه اصلی' : 'نسخه آزمایشی Afteru')?></title>
    <?=app_render_pwa_head_tags()?>
    <link rel="stylesheet" href="assets/styles.css?v=<?=filemtime(__DIR__ . '/assets/styles.css')?>">
    <?php foreach ($entryStylePaths as $stylePath): ?>
        <?php if (is_string($stylePath) && $stylePath !== ''): ?>
            <link rel="stylesheet" href="<?=htmlspecialchars($assetBasePath . ltrim($stylePath, '/'))?>">
        <?php endif; ?>
    <?php endforeach; ?>
</head>
<body class="home-page">
<?=app_render_page_loader($isProductionReactFallback ? 'در حال بارگذاری Afteru...' : 'در حال بارگذاری نسخه آزمایشی...')?>
<div id="root">
    <?php if ($entryScriptPath === ''): ?>
        <main style="min-height:100vh;display:grid;place-items:center;padding:24px;box-sizing:border-box;">
            <section style="width:min(720px,100%);padding:32px;border-radius:28px;background:rgba(15,23,32,.82);border:1px solid rgba(148,163,184,.2);box-shadow:0 24px 60px rgba(0,0,0,.28);backdrop-filter:blur(14px);color:#f8fafc;">
                <h1 style="margin:0 0 12px;font-size:2rem;">فایل نسخه آزمایشی در دسترس نیست</h1>
                <p style="margin:0;color:#cbd5e1;line-height:1.7;">
                    مسیر آزمایشی ری‌اکت آماده است، اما فایل <code>frontend/dist/manifest.json</code> هنوز روی این میزبان در دسترس نیست.
                    ابتدا <code>npm run build</code> را اجرا کنید و سپس پوشه <code>frontend/dist</code> را روی سرور قرار دهید.
                </p>
            </section>
        </main>
    <?php endif; ?>
</div>
<script nonce="<?=htmlspecialchars($nonce)?>">
window.AfteruMigrationConfig = <?=json_encode([
    'backendKind' => $migrationBackendConfig['backendKind'],
    'backendApiUrl' => $migrationBackendConfig['backendApiUrl'],
    'pageTitle' => $isProductionReactFallback ? 'صفحه اصلی' : 'نسخه آزمایشی Afteru',
    'pageKind' => 'recentThreads',
    'bootstrapApiUrl' => app_url('api'),
    'reactChatPreviewUrl' => $isProductionReactFallback ? app_react_chat_url() : app_preview_chat_url(),
    'reactRecentPreviewUrl' => $isProductionReactFallback ? app_url('home') : app_preview_recent_url(),
    'legacyHomeUrl' => app_legacy_home_url(),
    'pollIntervalMs' => 12000,
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)?>;
</script>
<script src="assets/crypto.js?v=<?=filemtime(__DIR__ . '/assets/crypto.js')?>"></script>
<?php if ($entryScriptPath !== ''): ?>
    <script type="module" src="<?=htmlspecialchars($assetBasePath . ltrim($entryScriptPath, '/'))?>"></script>
<?php endif; ?>
<?=app_render_page_loader_script()?>
</body>
</html>
