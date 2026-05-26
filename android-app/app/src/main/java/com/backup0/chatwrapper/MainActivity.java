package com.backup0.chatwrapper;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.DownloadManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceResponse;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebChromeClient.FileChooserParams;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.Toast;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.webkit.WebSettingsCompat;
import androidx.webkit.ServiceWorkerClientCompat;
import androidx.webkit.ServiceWorkerControllerCompat;
import androidx.webkit.WebViewFeature;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.Locale;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.regex.Pattern;

public class MainActivity extends AppCompatActivity {
    private static final String WEBVIEW_APP_VERSION = "1.2.2";
    private static final String NOTIFICATION_CHANNEL_ID = "messages";
    private static final String EXTRA_NOTIFICATION_URL = "notification_url";
    private static final String APP_PREFS = "afteru_prefs";
    private static final String PREF_NOTIFICATION_PERMISSION_REQUESTED = "notification_permission_requested";
    private static final String PREF_WEBVIEW_CACHE_VERSION = "webview_cache_version";
    private WebView webView;
    private LinearLayout errorContainer;
    private Button retryButton;
    private ValueCallback<Uri[]> filePathCallback;
    private ActivityResultLauncher<Intent> fileChooserLauncher;
    private ActivityResultLauncher<String[]> mediaPermissionLauncher;
    private ActivityResultLauncher<String> notificationPermissionLauncher;
    private PermissionRequest pendingMediaPermissionRequest;
    private String[] pendingMediaPermissionResources = new String[0];
    private long pendingApkDownloadId = -1L;
    private BroadcastReceiver downloadCompleteReceiver;
    private String pendingNavigationUrl = null;
    private final Set<Long> pendingMediaGalleryScanDownloadIds = new HashSet<>();
    private static final Pattern SAFE_DOWNLOAD_CHARS = Pattern.compile("[^A-Za-z0-9._ -]");

    private void loadHomePage() {
        hideLoadError();
        webView.loadUrl(getString(R.string.app_url));
    }

    private void showLoadError() {
        webView.stopLoading();
        webView.loadUrl("about:blank");
        webView.setVisibility(View.GONE);
        errorContainer.setVisibility(View.VISIBLE);
    }

    private void hideLoadError() {
        errorContainer.setVisibility(View.GONE);
        webView.setVisibility(View.VISIBLE);
    }

    private void resetFileChooserCallback() {
        if (filePathCallback != null) {
            filePathCallback.onReceiveValue(null);
            filePathCallback = null;
        }
    }

    private String[] supportedMediaResources(PermissionRequest request) {
        if (request == null || request.getResources() == null) {
            return new String[0];
        }

        boolean wantsAudio = false;
        boolean wantsVideo = false;
        for (String resource : request.getResources()) {
            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) {
                wantsAudio = true;
            } else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) {
                wantsVideo = true;
            }
        }

        if (wantsAudio && wantsVideo) {
            return new String[] {
                PermissionRequest.RESOURCE_AUDIO_CAPTURE,
                PermissionRequest.RESOURCE_VIDEO_CAPTURE
            };
        }
        if (wantsAudio) {
            return new String[] { PermissionRequest.RESOURCE_AUDIO_CAPTURE };
        }
        if (wantsVideo) {
            return new String[] { PermissionRequest.RESOURCE_VIDEO_CAPTURE };
        }

        return new String[0];
    }

    private String[] androidPermissionsForResources(String[] resources) {
        boolean needsAudio = false;
        boolean needsCamera = false;
        for (String resource : resources) {
            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) {
                needsAudio = true;
            } else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) {
                needsCamera = true;
            }
        }

        if (needsAudio && needsCamera) {
            return new String[] { Manifest.permission.RECORD_AUDIO, Manifest.permission.CAMERA };
        }
        if (needsAudio) {
            return new String[] { Manifest.permission.RECORD_AUDIO };
        }
        if (needsCamera) {
            return new String[] { Manifest.permission.CAMERA };
        }

        return new String[0];
    }

    private String[] grantedResourcesForCurrentPermissions(String[] requestedResources) {
        boolean audioGranted = ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
        boolean cameraGranted = ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
        boolean grantAudio = false;
        boolean grantVideo = false;

        for (String resource : requestedResources) {
            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource) && audioGranted) {
                grantAudio = true;
            } else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource) && cameraGranted) {
                grantVideo = true;
            }
        }

        if (grantAudio && grantVideo) {
            return new String[] {
                PermissionRequest.RESOURCE_AUDIO_CAPTURE,
                PermissionRequest.RESOURCE_VIDEO_CAPTURE
            };
        }
        if (grantAudio) {
            return new String[] { PermissionRequest.RESOURCE_AUDIO_CAPTURE };
        }
        if (grantVideo) {
            return new String[] { PermissionRequest.RESOURCE_VIDEO_CAPTURE };
        }

        return new String[0];
    }

    private void resolvePendingMediaPermission() {
        if (pendingMediaPermissionRequest == null) {
            return;
        }

        String[] grantedResources = grantedResourcesForCurrentPermissions(pendingMediaPermissionResources);
        if (grantedResources.length > 0) {
            pendingMediaPermissionRequest.grant(grantedResources);
        } else {
            pendingMediaPermissionRequest.deny();
        }

        boolean requestedAudio = false;
        boolean requestedVideo = false;
        for (String resource : pendingMediaPermissionResources) {
            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) {
                requestedAudio = true;
            } else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) {
                requestedVideo = true;
            }
        }

        if (grantedResources.length == 0) {
            if (requestedAudio && requestedVideo) {
                Toast.makeText(this, "دسترسی میکروفون و دوربین برای تماس صوتی و تصویری لازم است.", Toast.LENGTH_SHORT).show();
            } else if (requestedVideo) {
                Toast.makeText(this, "دسترسی دوربین برای تماس تصویری لازم است.", Toast.LENGTH_SHORT).show();
            } else if (requestedAudio) {
                Toast.makeText(this, "دسترسی میکروفون برای پیام صوتی و تماس لازم است.", Toast.LENGTH_SHORT).show();
            }
        } else if (requestedVideo && grantedResources.length == 1 && PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(grantedResources[0])) {
            Toast.makeText(this, "دوربین مجاز نشد؛ فقط قابلیت‌های صوتی در دسترس هستند.", Toast.LENGTH_SHORT).show();
        } else if (requestedAudio && grantedResources.length == 1 && PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(grantedResources[0])) {
            Toast.makeText(this, "میکروفون مجاز نشد؛ بخش صوتی تماس در دسترس نیست.", Toast.LENGTH_SHORT).show();
        }

        pendingMediaPermissionRequest = null;
        pendingMediaPermissionResources = new String[0];
    }

    private void openFileChooser(FileChooserParams fileChooserParams) {
        String[] mimeTypes = normalizedAcceptTypes(fileChooserParams);
        boolean allowMultiple = allowsMultipleSelection(fileChooserParams);
        boolean prefersDocumentPicker = acceptsMimePrefix(mimeTypes, "audio/")
            || acceptsMimePrefix(mimeTypes, "application/pdf")
            || acceptsMimePrefix(mimeTypes, "*/*");

        Intent getContentIntent = new Intent(Intent.ACTION_GET_CONTENT);
        getContentIntent.addCategory(Intent.CATEGORY_OPENABLE);
        getContentIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        getContentIntent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, allowMultiple);

        Intent openDocumentIntent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        openDocumentIntent.addCategory(Intent.CATEGORY_OPENABLE);
        openDocumentIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        openDocumentIntent.addFlags(Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        openDocumentIntent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, allowMultiple);

        if (mimeTypes.length == 1) {
            getContentIntent.setType(mimeTypes[0]);
            openDocumentIntent.setType(mimeTypes[0]);
        } else {
            getContentIntent.setType("*/*");
            getContentIntent.putExtra(Intent.EXTRA_MIME_TYPES, mimeTypes);
            openDocumentIntent.setType("*/*");
            openDocumentIntent.putExtra(Intent.EXTRA_MIME_TYPES, mimeTypes);
        }

        Intent primaryIntent = prefersDocumentPicker ? openDocumentIntent : getContentIntent;
        Intent chooserIntent = Intent.createChooser(primaryIntent, null);
        ArrayList<Intent> extraIntents = new ArrayList<>();
        if (primaryIntent != openDocumentIntent) {
            extraIntents.add(openDocumentIntent);
        }
        if (primaryIntent != getContentIntent) {
            extraIntents.add(getContentIntent);
        }

        if (acceptsMimePrefix(mimeTypes, "image/")) {
            Intent imagePickerIntent = new Intent(Intent.ACTION_PICK, MediaStore.Images.Media.EXTERNAL_CONTENT_URI);
            imagePickerIntent.setType("image/*");
            extraIntents.add(imagePickerIntent);
        }

        if (acceptsMimePrefix(mimeTypes, "video/")) {
            Intent videoPickerIntent = new Intent(Intent.ACTION_PICK, MediaStore.Video.Media.EXTERNAL_CONTENT_URI);
            videoPickerIntent.setType("video/*");
            extraIntents.add(videoPickerIntent);
        }

        if (acceptsMimePrefix(mimeTypes, "audio/")) {
            Intent audioPickerIntent = new Intent(Intent.ACTION_PICK, MediaStore.Audio.Media.EXTERNAL_CONTENT_URI);
            audioPickerIntent.setType("audio/*");
            extraIntents.add(audioPickerIntent);
        }

        if (acceptsMimePrefix(mimeTypes, "application/pdf")) {
            Intent pdfPickerIntent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            pdfPickerIntent.addCategory(Intent.CATEGORY_OPENABLE);
            pdfPickerIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            pdfPickerIntent.addFlags(Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
            pdfPickerIntent.setType("application/pdf");
            extraIntents.add(pdfPickerIntent);
        }

        chooserIntent.putExtra(Intent.EXTRA_INITIAL_INTENTS, extraIntents.toArray(new Intent[0]));
        fileChooserLauncher.launch(chooserIntent);
    }

    private boolean acceptsMimePrefix(String[] mimeTypes, String prefix) {
        if (mimeTypes == null || prefix == null || prefix.trim().isEmpty()) {
            return false;
        }

        for (String mimeType : mimeTypes) {
            String normalized = mimeType == null ? "" : mimeType.trim().toLowerCase(Locale.ROOT);
            if (normalized.equals("*/*") || normalized.startsWith(prefix)) {
                return true;
            }
        }

        return false;
    }

    private boolean allowsMultipleSelection(FileChooserParams fileChooserParams) {
        return fileChooserParams != null
            && fileChooserParams.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE;
    }

    private String[] normalizedAcceptTypes(FileChooserParams fileChooserParams) {
        Set<String> acceptedMimeTypes = new LinkedHashSet<>();
        if (fileChooserParams != null && fileChooserParams.getAcceptTypes() != null) {
            for (String rawType : fileChooserParams.getAcceptTypes()) {
                if (rawType == null) {
                    continue;
                }

                for (String candidate : rawType.split(",")) {
                    String normalized = candidate == null ? "" : candidate.trim().toLowerCase(Locale.ROOT);
                    if (normalized.isEmpty()) {
                        continue;
                    }

                    if (normalized.equals(".pdf")) {
                        acceptedMimeTypes.add("application/pdf");
                    } else if (normalized.equals(".mp3") || normalized.equals(".m4a")) {
                        acceptedMimeTypes.add("audio/*");
                    } else if (normalized.startsWith(".")) {
                        acceptedMimeTypes.add("*/*");
                    } else {
                        acceptedMimeTypes.add(normalized);
                    }
                }
            }
        }

        if (acceptedMimeTypes.isEmpty()) {
            acceptedMimeTypes.add("*/*");
        }

        return acceptedMimeTypes.toArray(new String[0]);
    }

    private void persistReadPermissions(Intent resultIntent) {
        if (resultIntent == null) {
            return;
        }

        int grantFlags = resultIntent.getFlags()
            & (Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        if ((grantFlags & Intent.FLAG_GRANT_READ_URI_PERMISSION) == 0) {
            return;
        }

        Uri singleUri = resultIntent.getData();
        if (singleUri != null) {
            persistReadPermission(singleUri, grantFlags);
        }

        ClipData clipData = resultIntent.getClipData();
        if (clipData == null) {
            return;
        }

        for (int index = 0; index < clipData.getItemCount(); index += 1) {
            ClipData.Item item = clipData.getItemAt(index);
            if (item == null || item.getUri() == null) {
                continue;
            }
            persistReadPermission(item.getUri(), grantFlags);
        }
    }

    private void persistReadPermission(Uri uri, int grantFlags) {
        try {
            getContentResolver().takePersistableUriPermission(uri, grantFlags);
        } catch (Exception ignored) {
        }
    }

    private boolean hasNotificationPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return true;
        }

        return ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
    }

    private void requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || hasNotificationPermission()) {
            return;
        }

        if (notificationPermissionLauncher != null) {
            markNotificationPermissionRequested();
            notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS);
        }
    }

    private SharedPreferences appPreferences() {
        return getSharedPreferences(APP_PREFS, Context.MODE_PRIVATE);
    }

    private boolean wasNotificationPermissionRequested() {
        return appPreferences().getBoolean(PREF_NOTIFICATION_PERMISSION_REQUESTED, false);
    }

    private void markNotificationPermissionRequested() {
        appPreferences().edit().putBoolean(PREF_NOTIFICATION_PERMISSION_REQUESTED, true).apply();
    }

    private boolean webViewCacheRefreshNeeded() {
        return !WEBVIEW_APP_VERSION.equals(appPreferences().getString(PREF_WEBVIEW_CACHE_VERSION, ""));
    }

    private void markWebViewCacheRefreshed() {
        appPreferences().edit().putString(PREF_WEBVIEW_CACHE_VERSION, WEBVIEW_APP_VERSION).apply();
    }

    private void refreshWebCachesForAppUpdate() {
        if (webView == null || !webViewCacheRefreshNeeded()) {
            return;
        }

        try {
            webView.clearCache(true);
        } catch (Exception ignored) {
        }

        String script = "(function(){"
            + "var tasks=[];"
            + "if(window.caches&&caches.keys){tasks.push(caches.keys().then(function(keys){return Promise.all(keys.map(function(key){return key.indexOf('afteru-static-')===0?caches.delete(key):false;}));}));}"
            + "if(navigator.serviceWorker&&navigator.serviceWorker.getRegistrations){tasks.push(navigator.serviceWorker.getRegistrations().then(function(regs){return Promise.all(regs.map(function(reg){return reg.unregister();}));}));}"
            + "return Promise.all(tasks).then(function(){return true;}).catch(function(){return false;});"
            + "})()";

        webView.evaluateJavascript(script, value -> {
            markWebViewCacheRefreshed();
            if (webView != null) {
                webView.reload();
            }
        });
    }

    private String notificationPermissionState() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return "granted";
        }

        if (hasNotificationPermission()) {
            return "granted";
        }

        if (!wasNotificationPermissionRequested()) {
            return "default";
        }

        if (shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)) {
            return "default";
        }

        return "denied";
    }

    private void openAppNotificationSettings() {
        Intent intent;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
            intent.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
        } else {
            intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.fromParts("package", getPackageName(), null));
        }

        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

        try {
            startActivity(intent);
        } catch (Exception ignored) {
            Intent fallbackIntent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            fallbackIntent.setData(Uri.fromParts("package", getPackageName(), null));
            fallbackIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

            try {
                startActivity(fallbackIntent);
            } catch (Exception ignoredAgain) {
            }
        }
    }

    private void createNotificationChannelIfNeeded() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return;
        }

        NotificationManager notificationManager = getSystemService(NotificationManager.class);
        if (notificationManager == null) {
            return;
        }

        NotificationChannel channel = new NotificationChannel(
            NOTIFICATION_CHANNEL_ID,
            "Messages",
            NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription("New message and call notifications");
        notificationManager.createNotificationChannel(channel);
    }

    private void navigateToUrl(String url) {
        if (url == null || url.trim().isEmpty()) {
            return;
        }

        String trimmedUrl = url.trim();
        if (trimmedUrl.startsWith("/")) {
            trimmedUrl = getString(R.string.app_url).replaceAll("/+$", "") + trimmedUrl;
        }
        if (webView == null) {
            pendingNavigationUrl = trimmedUrl;
            return;
        }

        pendingNavigationUrl = null;
        hideLoadError();
        webView.loadUrl(trimmedUrl);
    }

    private void handleIntentNavigation(Intent intent) {
        if (intent == null) {
            return;
        }

        String targetUrl = intent.getStringExtra(EXTRA_NOTIFICATION_URL);
        if (targetUrl == null || targetUrl.trim().isEmpty()) {
            return;
        }

        intent.removeExtra(EXTRA_NOTIFICATION_URL);
        navigateToUrl(targetUrl);
    }

    private void maybeNavigatePendingUrl() {
        if (pendingNavigationUrl == null || pendingNavigationUrl.trim().isEmpty()) {
            return;
        }

        String targetUrl = pendingNavigationUrl;
        pendingNavigationUrl = null;
        navigateToUrl(targetUrl);
    }

    private int notificationIdForTag(String tag) {
        String safeTag = tag == null ? "" : tag.trim();
        if (safeTag.isEmpty()) {
            safeTag = "default";
        }

        return safeTag.hashCode();
    }

    private void showNativeNotification(String title, String body, String url, String tag) {
        if (!hasNotificationPermission()) {
            requestNotificationPermissionIfNeeded();
            return;
        }

        Intent intent = new Intent(this, MainActivity.class);
        intent.putExtra(EXTRA_NOTIFICATION_URL, url);
        intent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);

        PendingIntent pendingIntent = PendingIntent.getActivity(
            this,
            notificationIdForTag(tag),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, NOTIFICATION_CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title == null || title.trim().isEmpty() ? getString(R.string.app_name) : title)
            .setContentText(body == null ? "" : body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body == null ? "" : body))
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE);

        NotificationManagerCompat.from(this).notify(notificationIdForTag(tag), builder.build());
    }

    private final class NativeAppBridge {
        @JavascriptInterface
        public boolean isAvailable() {
            return true;
        }

        @JavascriptInterface
        public String notificationPermission() {
            return notificationPermissionState();
        }

        @JavascriptInterface
        public void requestNotificationPermission() {
            runOnUiThread(MainActivity.this::requestNotificationPermissionIfNeeded);
        }

        @JavascriptInterface
        public void openNotificationSettings() {
            runOnUiThread(MainActivity.this::openAppNotificationSettings);
        }

        @JavascriptInterface
        public boolean showNotification(String title, String body, String url, String tag) {
            runOnUiThread(() -> showNativeNotification(title, body, url, tag));
            return true;
        }

        @JavascriptInterface
        public void configureBackgroundNotifications(String apiUrl, boolean enabled) {
            NotificationPollWorker.setBackgroundPollingEnabled(
                MainActivity.this,
                apiUrl,
                enabled && hasNotificationPermission()
            );
        }

        @JavascriptInterface
        public void updateBackgroundNotificationSnapshot(String snapshotJson) {
            NotificationPollWorker.setSnapshot(MainActivity.this, snapshotJson);
        }

        @JavascriptInterface
        public void openUrl(String url) {
            runOnUiThread(() -> navigateToUrl(url));
        }

        @JavascriptInterface
        public boolean downloadFile(String url, String suggestedName, String mimeType) {
            String normalizedUrl = appendSuggestedNameToDownloadUrl(url, suggestedName);
            if (normalizedUrl.isEmpty()) {
                return false;
            }

            String normalizedMimeType = mimeType == null ? "" : mimeType.trim();
            runOnUiThread(() -> enqueueDownload(
                normalizedUrl,
                webView != null ? webView.getSettings().getUserAgentString() : null,
                null,
                normalizedMimeType
            ));
            return true;
        }
    }

    private String extractDownloadFileName(String url, String contentDisposition, String mimeType) {
        try {
            Uri parsedUri = Uri.parse(url);
            String requestedName = parsedUri.getQueryParameter("name");
            if (requestedName != null && requestedName.matches("^[A-Za-z0-9._-]{1,64}$")) {
                return sanitizeDownloadFileName(requestedName, mimeType);
            }
        } catch (Exception ignored) {
        }

        return sanitizeDownloadFileName(URLUtil.guessFileName(url, contentDisposition, mimeType), mimeType);
    }

    private String sanitizeDownloadFileName(String rawName, String mimeType) {
        String normalized = rawName == null ? "" : rawName.trim();
        if (normalized.isEmpty()) {
            normalized = "download";
        }

        normalized = SAFE_DOWNLOAD_CHARS.matcher(normalized).replaceAll("_");
        normalized = normalized.replace('/', '_').replace('\\', '_');
        while (normalized.contains("..")) {
            normalized = normalized.replace("..", ".");
        }
        normalized = normalized.trim();
        if (normalized.isEmpty()) {
            normalized = "download";
        }

        String lowered = normalized.toLowerCase(Locale.ROOT);
        String normalizedMime = mimeType == null ? "" : mimeType.trim().toLowerCase(Locale.ROOT);
        if (normalizedMime.contains("application/pdf") && !lowered.endsWith(".pdf")) {
            normalized += ".pdf";
        } else if (normalizedMime.startsWith("audio/") && !(lowered.endsWith(".mp3") || lowered.endsWith(".m4a") || lowered.endsWith(".aac") || lowered.endsWith(".wav") || lowered.endsWith(".ogg"))) {
            normalized += ".mp3";
        } else if (normalizedMime.startsWith("image/") && !(lowered.endsWith(".jpg") || lowered.endsWith(".jpeg") || lowered.endsWith(".png") || lowered.endsWith(".webp") || lowered.endsWith(".gif"))) {
            normalized += ".jpg";
        } else if (normalizedMime.startsWith("video/") && !(lowered.endsWith(".mp4") || lowered.endsWith(".webm") || lowered.endsWith(".mov") || lowered.endsWith(".m4v"))) {
            normalized += ".mp4";
        }

        return normalized;
    }

    private boolean isApkDownloadUrl(String url, String contentDisposition, String mimeType) {
        String normalizedMime = String.valueOf(mimeType).toLowerCase(Locale.ROOT);
        if (normalizedMime.contains("application/vnd.android.package-archive")) {
            return true;
        }

        String fileName = extractDownloadFileName(url, contentDisposition, mimeType).toLowerCase(Locale.ROOT);
        if (fileName.endsWith(".apk")) {
            return true;
        }

        try {
            Uri parsedUri = Uri.parse(String.valueOf(url));
            String path = String.valueOf(parsedUri.getPath()).toLowerCase(Locale.ROOT);
            return path.endsWith(".apk");
        } catch (Exception ignored) {
            return String.valueOf(url).toLowerCase(Locale.ROOT).contains(".apk");
        }
    }

    private boolean isImageDownload(String url, String contentDisposition, String mimeType) {
        String normalizedMime = String.valueOf(mimeType).toLowerCase(Locale.ROOT);
        if (normalizedMime.startsWith("image/")) {
            return true;
        }

        String fileName = extractDownloadFileName(url, contentDisposition, mimeType).toLowerCase(Locale.ROOT);
        return fileName.matches(".*\\.(jpg|jpeg|png|webp|gif|bmp|heic|heif)$");
    }

    private boolean isVideoDownload(String url, String contentDisposition, String mimeType) {
        String normalizedMime = String.valueOf(mimeType).toLowerCase(Locale.ROOT);
        if (normalizedMime.startsWith("video/")) {
            return true;
        }

        String fileName = extractDownloadFileName(url, contentDisposition, mimeType).toLowerCase(Locale.ROOT);
        return fileName.matches(".*\\.(mp4|m4v|webm|mov|3gp|3g2|mkv|avi|wmv|mpeg|mpg)$");
    }

    private void scanDownloadedMedia(Cursor cursor) {
        if (cursor == null) {
            return;
        }

        int localUriColumn = cursor.getColumnIndex(DownloadManager.COLUMN_LOCAL_URI);
        if (localUriColumn < 0) {
            return;
        }

        String localUriValue = cursor.getString(localUriColumn);
        if (localUriValue == null || localUriValue.trim().isEmpty()) {
            return;
        }

        try {
            Uri localUri = Uri.parse(localUriValue);
            if (!"file".equalsIgnoreCase(localUri.getScheme())) {
                return;
            }

            String path = localUri.getPath();
            if (path == null || path.trim().isEmpty()) {
                return;
            }

            MediaScannerConnection.scanFile(
                this,
                new String[] { path },
                null,
                null
            );
        } catch (Exception ignored) {
        }
    }

    private String appendSuggestedNameToDownloadUrl(String url, String suggestedName) {
        String normalizedUrl = url == null ? "" : url.trim();
        String normalizedName = suggestedName == null ? "" : suggestedName.trim();
        if (normalizedUrl.isEmpty() || normalizedName.isEmpty()) {
            return normalizedUrl;
        }

        try {
            Uri uri = Uri.parse(normalizedUrl);
            String existingName = uri.getQueryParameter("name");
            if (existingName != null && !existingName.trim().isEmpty()) {
                return normalizedUrl;
            }

            return uri.buildUpon().appendQueryParameter("name", normalizedName).build().toString();
        } catch (Exception ignored) {
            return normalizedUrl;
        }
    }

    private boolean openUrlInExternalBrowser(String url) {
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            intent.addCategory(Intent.CATEGORY_BROWSABLE);
            startActivity(intent);
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private void openDownloadedApk(long downloadId) {
        try {
            DownloadManager downloadManager = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
            if (downloadManager == null) {
                throw new IllegalStateException("DownloadManager unavailable");
            }

            Uri apkUri = downloadManager.getUriForDownloadedFile(downloadId);
            if (apkUri == null) {
                throw new IllegalStateException("Downloaded APK uri unavailable");
            }

            Intent installIntent = new Intent(Intent.ACTION_VIEW);
            installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
            installIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(installIntent);
        } catch (Exception ignored) {
            Toast.makeText(this, "APK downloaded. Open it from Downloads if installation does not start.", Toast.LENGTH_LONG).show();
        }
    }

    private void handleDownloadCompleted(long downloadId) {
        try {
            DownloadManager downloadManager = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
            if (downloadManager == null) {
                return;
            }

            DownloadManager.Query query = new DownloadManager.Query().setFilterById(downloadId);
            try (Cursor cursor = downloadManager.query(query)) {
                if (cursor == null || !cursor.moveToFirst()) {
                    return;
                }

                int statusColumn = cursor.getColumnIndex(DownloadManager.COLUMN_STATUS);
                if (statusColumn < 0) {
                    return;
                }

                int status = cursor.getInt(statusColumn);
                if (status == DownloadManager.STATUS_SUCCESSFUL) {
                    if (pendingMediaGalleryScanDownloadIds.remove(downloadId)) {
                        scanDownloadedMedia(cursor);
                    }
                    if (pendingApkDownloadId == downloadId) {
                        openDownloadedApk(downloadId);
                    }
                } else if (status == DownloadManager.STATUS_FAILED) {
                    if (pendingApkDownloadId == downloadId) {
                        Toast.makeText(this, "APK download failed.", Toast.LENGTH_SHORT).show();
                    }
                    pendingMediaGalleryScanDownloadIds.remove(downloadId);
                }
            }
        } finally {
            if (pendingApkDownloadId == downloadId) {
                pendingApkDownloadId = -1L;
            }
        }
    }

    private void registerDownloadReceiver() {
        if (downloadCompleteReceiver != null) {
            return;
        }

        downloadCompleteReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (intent == null || !DownloadManager.ACTION_DOWNLOAD_COMPLETE.equals(intent.getAction())) {
                    return;
                }

                long downloadId = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L);
                if (downloadId < 0) {
                    return;
                }

                if (downloadId != pendingApkDownloadId && !pendingMediaGalleryScanDownloadIds.contains(downloadId)) {
                    return;
                }

                handleDownloadCompleted(downloadId);
            }
        };

        IntentFilter filter = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(downloadCompleteReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            registerReceiver(downloadCompleteReceiver, filter);
        }
    }

    private void unregisterDownloadReceiver() {
        if (downloadCompleteReceiver == null) {
            return;
        }

        try {
            unregisterReceiver(downloadCompleteReceiver);
        } catch (Exception ignored) {
        }
        downloadCompleteReceiver = null;
    }

    private void enqueueDownload(String url, String userAgent, String contentDisposition, String mimeType) {
        try {
            DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
            String cookies = CookieManager.getInstance().getCookie(url);
            if (cookies != null && !cookies.isEmpty()) {
                request.addRequestHeader("Cookie", cookies);
            }
            if (userAgent != null && !userAgent.isEmpty()) {
                request.addRequestHeader("User-Agent", userAgent);
            }

            String fileName = extractDownloadFileName(url, contentDisposition, mimeType);
            boolean isApkDownload = isApkDownloadUrl(url, contentDisposition, mimeType);
            boolean isImageDownload = !isApkDownload && isImageDownload(url, contentDisposition, mimeType);
            boolean isVideoDownload = !isApkDownload && isVideoDownload(url, contentDisposition, mimeType);
            String resolvedMimeType = isApkDownload ? "application/vnd.android.package-archive" : mimeType;
            request.setMimeType(resolvedMimeType);
            request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            request.setTitle(fileName);
            if (isImageDownload || isVideoDownload) {
                request.allowScanningByMediaScanner();
            }
            request.setDescription(
                isApkDownload
                    ? "در حال دانلود نسخه جدید اپ"
                    : (isImageDownload ? "در حال ذخیره تصویر" : (isVideoDownload ? "در حال ذخیره ویدیو" : "در حال دانلود فایل"))
            );
            request.setDestinationInExternalPublicDir(
                isImageDownload ? Environment.DIRECTORY_PICTURES : (isVideoDownload ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_DOWNLOADS),
                "Afteru/" + fileName
            );

            DownloadManager downloadManager = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
            if (downloadManager == null) {
                throw new IllegalStateException("DownloadManager unavailable");
            }

            long downloadId = downloadManager.enqueue(request);
            if (isApkDownload) {
                pendingApkDownloadId = downloadId;
                Toast.makeText(this, "APK download started. Installation will open automatically when ready.", Toast.LENGTH_LONG).show();
            } else {
                if (isImageDownload || isVideoDownload) {
                    pendingMediaGalleryScanDownloadIds.add(downloadId);
                }
                Toast.makeText(this, isImageDownload ? "ذخیره تصویر شروع شد." : (isVideoDownload ? "ذخیره ویدیو شروع شد." : "دانلود فایل شروع شد."), Toast.LENGTH_SHORT).show();
            }
        } catch (Exception exception) {
            if (isApkDownloadUrl(url, contentDisposition, mimeType) && openUrlInExternalBrowser(url)) {
                Toast.makeText(this, "Direct APK download failed, so the link was opened in your browser.", Toast.LENGTH_LONG).show();
                return;
            }
            Toast.makeText(this, "دانلود فایل انجام نشد.", Toast.LENGTH_SHORT).show();
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);

        webView = findViewById(R.id.web_view);
        errorContainer = findViewById(R.id.error_container);
        retryButton = findViewById(R.id.retry_button);
        fileChooserLauncher = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(),
            result -> {
                if (filePathCallback == null) {
                    return;
                }

                Intent data = result.getData();
                persistReadPermissions(data);
                Uri[] results = FileChooserParams.parseResult(result.getResultCode(), result.getData());
                filePathCallback.onReceiveValue(results);
                filePathCallback = null;
            }
        );
        mediaPermissionLauncher = registerForActivityResult(
            new ActivityResultContracts.RequestMultiplePermissions(),
            permissions -> resolvePendingMediaPermission()
        );
        notificationPermissionLauncher = registerForActivityResult(
            new ActivityResultContracts.RequestPermission(),
            granted -> {
                if (!granted) {
                    Toast.makeText(this, "اجازه اعلان برای نمایش پیام‌های جدید لازم است.", Toast.LENGTH_SHORT).show();
                }
            }
        );
        registerDownloadReceiver();
        createNotificationChannelIfNeeded();

        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(webView, true);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setSupportMultipleWindows(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        settings.setUserAgentString(settings.getUserAgentString() + " AfteruAppWebView/" + WEBVIEW_APP_VERSION);
        webView.addJavascriptInterface(new NativeAppBridge(), "AfteruAndroid");

        if (WebViewFeature.isFeatureSupported(WebViewFeature.ALGORITHMIC_DARKENING)) {
            WebSettingsCompat.setAlgorithmicDarkeningAllowed(settings, false);
        }

        if (WebViewFeature.isFeatureSupported(WebViewFeature.SERVICE_WORKER_BASIC_USAGE)) {
            ServiceWorkerControllerCompat controller = ServiceWorkerControllerCompat.getInstance();
            controller.setServiceWorkerClient(new ServiceWorkerClientCompat() {
                @Override
                public WebResourceResponse shouldInterceptRequest(WebResourceRequest request) {
                    return null;
                }
            });
        }

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> filePathCallback, FileChooserParams fileChooserParams) {
                resetFileChooserCallback();
                MainActivity.this.filePathCallback = filePathCallback;
                openFileChooser(fileChooserParams);
                return true;
            }

            @Override
            public void onPermissionRequest(PermissionRequest request) {
                if (request == null) {
                    return;
                }

                runOnUiThread(() -> {
                    String[] supportedResources = supportedMediaResources(request);
                    if (supportedResources.length == 0) {
                        request.deny();
                        return;
                    }

                    String[] androidPermissions = androidPermissionsForResources(supportedResources);
                    String[] alreadyGrantedResources = grantedResourcesForCurrentPermissions(supportedResources);
                    if (alreadyGrantedResources.length == supportedResources.length) {
                        request.grant(alreadyGrantedResources);
                        return;
                    }

                    if (pendingMediaPermissionRequest != null) {
                        pendingMediaPermissionRequest.deny();
                    }
                    pendingMediaPermissionRequest = request;
                    pendingMediaPermissionResources = supportedResources;
                    mediaPermissionLauncher.launch(androidPermissions);
                });
            }

            @Override
            public void onPermissionRequestCanceled(PermissionRequest request) {
                if (pendingMediaPermissionRequest == request) {
                    pendingMediaPermissionRequest = null;
                    pendingMediaPermissionResources = new String[0];
                }
                super.onPermissionRequestCanceled(request);
            }
        });
        webView.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent, String contentDisposition, String mimeType, long contentLength) {
                enqueueDownload(url, userAgent, contentDisposition, mimeType);
            }
        });
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (request == null || request.getUrl() == null) {
                    return false;
                }

                String url = request.getUrl().toString();
                if (isApkDownloadUrl(url, null, null)) {
                    if (openUrlInExternalBrowser(url)) {
                        Toast.makeText(MainActivity.this, "لینک دانلود اپ در مرورگر باز شد.", Toast.LENGTH_SHORT).show();
                    } else {
                        Toast.makeText(MainActivity.this, "باز کردن لینک دانلود انجام نشد.", Toast.LENGTH_SHORT).show();
                    }
                    return true;
                }

                return false;
            }

            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                setTitle(getString(R.string.app_name));
                hideLoadError();
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (!"about:blank".equals(url)) {
                    hideLoadError();
                    refreshWebCachesForAppUpdate();
                }
                maybeNavigatePendingUrl();
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                super.onReceivedError(view, request, error);
                if (request.isForMainFrame()) {
                    showLoadError();
                }
            }

            @Override
            public void onReceivedError(WebView view, int errorCode, String description, String failingUrl) {
                super.onReceivedError(view, errorCode, description, failingUrl);
                showLoadError();
            }
        });

        retryButton.setOnClickListener(v -> loadHomePage());

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
            handleIntentNavigation(getIntent());
            maybeNavigatePendingUrl();
        } else {
            String launchUrl = getIntent() != null ? getIntent().getStringExtra(EXTRA_NOTIFICATION_URL) : null;
            if (launchUrl != null && !launchUrl.trim().isEmpty()) {
                navigateToUrl(launchUrl);
            } else {
                loadHomePage();
            }
        }

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack();
                } else {
                    finish();
                }
            }
        });
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        webView.saveState(outState);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIntentNavigation(intent);
    }

    @Override
    protected void onResume() {
        super.onResume();
        NotificationPollWorker.setForegroundState(this, true);
        webView.onResume();
        webView.resumeTimers();
    }

    @Override
    protected void onPause() {
        webView.onPause();
        NotificationPollWorker.setForegroundState(this, false);
        try {
            CookieManager.getInstance().flush();
        } catch (Exception ignored) {
        }
        NotificationPollWorker.enqueue(this, 15L);
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        resetFileChooserCallback();
        if (pendingMediaPermissionRequest != null) {
            pendingMediaPermissionRequest.deny();
            pendingMediaPermissionRequest = null;
            pendingMediaPermissionResources = new String[0];
        }
        unregisterDownloadReceiver();
        super.onDestroy();
    }
}
