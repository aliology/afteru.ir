package com.backup0.chatwrapper;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.webkit.CookieManager;

import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.work.ExistingWorkPolicy;
import androidx.work.OneTimeWorkRequest;
import androidx.work.OneTimeWorkRequestBuilder;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.TimeUnit;

public class NotificationPollWorker extends Worker {
    public static final String UNIQUE_WORK_NAME = "afteru-background-notification-poll";
    private static final String APP_PREFS = "afteru_prefs";
    private static final String PREF_BACKGROUND_NOTIFICATIONS_ENABLED = "background_notifications_enabled";
    private static final String PREF_BACKGROUND_NOTIFICATIONS_API_URL = "background_notifications_api_url";
    private static final String PREF_BACKGROUND_NOTIFICATIONS_LAST_SNAPSHOT = "background_notifications_last_snapshot";
    private static final String PREF_BACKGROUND_NOTIFICATIONS_APP_IN_FOREGROUND = "background_notifications_app_in_foreground";
    private static final String NOTIFICATION_CHANNEL_ID = "messages";

    public NotificationPollWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    private SharedPreferences preferences() {
        return getApplicationContext().getSharedPreferences(APP_PREFS, Context.MODE_PRIVATE);
    }

    public static void setBackgroundPollingEnabled(Context context, String apiUrl, boolean enabled) {
        SharedPreferences preferences = context.getSharedPreferences(APP_PREFS, Context.MODE_PRIVATE);
        preferences.edit()
            .putBoolean(PREF_BACKGROUND_NOTIFICATIONS_ENABLED, enabled)
            .putString(PREF_BACKGROUND_NOTIFICATIONS_API_URL, apiUrl == null ? "" : apiUrl.trim())
            .apply();

        if (!enabled) {
            cancel(context);
        }
    }

    public static void setSnapshot(Context context, String snapshotJson) {
        if (snapshotJson == null || snapshotJson.trim().isEmpty()) {
            return;
        }

        context.getSharedPreferences(APP_PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(PREF_BACKGROUND_NOTIFICATIONS_LAST_SNAPSHOT, snapshotJson)
            .apply();
    }

    public static void setForegroundState(Context context, boolean inForeground) {
        SharedPreferences preferences = context.getSharedPreferences(APP_PREFS, Context.MODE_PRIVATE);
        preferences.edit().putBoolean(PREF_BACKGROUND_NOTIFICATIONS_APP_IN_FOREGROUND, inForeground).apply();
        if (inForeground) {
            cancel(context);
        }
    }

    public static void enqueue(Context context, long delaySeconds) {
        OneTimeWorkRequest request = new OneTimeWorkRequestBuilder<NotificationPollWorker>()
            .setInitialDelay(Math.max(0L, delaySeconds), TimeUnit.SECONDS)
            .build();
        WorkManager.getInstance(context).enqueueUniqueWork(
            UNIQUE_WORK_NAME,
            ExistingWorkPolicy.REPLACE,
            request
        );
    }

    public static void cancel(Context context) {
        WorkManager.getInstance(context).cancelUniqueWork(UNIQUE_WORK_NAME);
    }

    @NonNull
    @Override
    public Result doWork() {
        SharedPreferences preferences = preferences();
        boolean enabled = preferences.getBoolean(PREF_BACKGROUND_NOTIFICATIONS_ENABLED, false);
        boolean appInForeground = preferences.getBoolean(PREF_BACKGROUND_NOTIFICATIONS_APP_IN_FOREGROUND, true);
        String apiUrl = preferences.getString(PREF_BACKGROUND_NOTIFICATIONS_API_URL, "");

        if (!enabled || appInForeground || apiUrl == null || apiUrl.trim().isEmpty()) {
            return Result.success();
        }

        try {
            JSONObject previousSnapshot = parseSnapshot(
                preferences.getString(PREF_BACKGROUND_NOTIFICATIONS_LAST_SNAPSHOT, "{}")
            );
            JSONObject nextSnapshot = fetchSnapshot(apiUrl.trim());
            notifyForChanges(nextSnapshot, previousSnapshot);
            preferences.edit()
                .putString(PREF_BACKGROUND_NOTIFICATIONS_LAST_SNAPSHOT, nextSnapshot.toString())
                .apply();

            if (preferences.getBoolean(PREF_BACKGROUND_NOTIFICATIONS_ENABLED, false)
                && !preferences.getBoolean(PREF_BACKGROUND_NOTIFICATIONS_APP_IN_FOREGROUND, true)) {
                enqueue(getApplicationContext(), 90L);
            }
            return Result.success();
        } catch (Exception error) {
            if (preferences.getBoolean(PREF_BACKGROUND_NOTIFICATIONS_ENABLED, false)
                && !preferences.getBoolean(PREF_BACKGROUND_NOTIFICATIONS_APP_IN_FOREGROUND, true)) {
                enqueue(getApplicationContext(), 180L);
            }
            return Result.retry();
        }
    }

    private JSONObject parseSnapshot(String snapshotJson) {
        try {
            return new JSONObject(snapshotJson == null ? "{}" : snapshotJson);
        } catch (Exception error) {
            return new JSONObject();
        }
    }

    private JSONObject fetchSnapshot(String apiUrl) throws Exception {
        String requestUrl = apiUrl + (apiUrl.contains("?") ? "&" : "?") + "action=message_notifications&_=" + System.currentTimeMillis();
        HttpURLConnection connection = (HttpURLConnection) new URL(requestUrl).openConnection();
        connection.setRequestMethod("GET");
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(15000);
        connection.setUseCaches(false);
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("X-Requested-With", "XMLHttpRequest");
        connection.setRequestProperty("User-Agent", "AfteruAppBackgroundPoll/1.2.0");

        String cookies = CookieManager.getInstance().getCookie(apiUrl);
        if (cookies != null && !cookies.trim().isEmpty()) {
            connection.setRequestProperty("Cookie", cookies);
        }

        int statusCode = connection.getResponseCode();
        if (statusCode < 200 || statusCode >= 300) {
            throw new IllegalStateException("HTTP_" + statusCode);
        }

        try (InputStream stream = connection.getInputStream()) {
            String body = readFully(stream);
            JSONObject payload = new JSONObject(body);
            JSONArray threads = payload.optJSONArray("threads");
            JSONObject snapshot = new JSONObject();

            if (threads == null) {
                return snapshot;
            }

            for (int index = 0; index < threads.length(); index += 1) {
                JSONObject thread = threads.optJSONObject(index);
                if (thread == null) {
                    continue;
                }

                String threadId = thread.optString("thread_id", "").trim();
                if (threadId.isEmpty()) {
                    continue;
                }

                snapshot.put(threadId, thread);
            }

            return snapshot;
        } finally {
            connection.disconnect();
        }
    }

    private String readFully(InputStream stream) throws Exception {
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        int read;
        while ((read = stream.read(buffer)) != -1) {
            output.write(buffer, 0, read);
        }
        return output.toString(StandardCharsets.UTF_8.name());
    }

    private void notifyForChanges(JSONObject nextSnapshot, JSONObject previousSnapshot) {
        JSONArray names = nextSnapshot.names();
        if (names == null) {
            return;
        }

        for (int index = 0; index < names.length(); index += 1) {
            String threadId = names.optString(index, "").trim();
            if (threadId.isEmpty()) {
                continue;
            }

            JSONObject nextThread = nextSnapshot.optJSONObject(threadId);
            JSONObject previousThread = previousSnapshot.optJSONObject(threadId);
            if (nextThread == null) {
                continue;
            }

            int unread = Math.max(0, nextThread.optInt("unread", 0));
            long nextUnreadAt = Math.max(0L, nextThread.optLong("latest_unread_at", 0L));
            long nextReactionAt = Math.max(0L, nextThread.optLong("latest_reaction_at", 0L));
            boolean hasUnseenReaction = nextThread.optBoolean("has_unseen_reaction", false);

            long previousUnreadAt = previousThread == null ? 0L : Math.max(0L, previousThread.optLong("latest_unread_at", 0L));
            long previousReactionAt = previousThread == null ? 0L : Math.max(0L, previousThread.optLong("latest_reaction_at", 0L));

            boolean shouldNotify;
            if (unread > 0) {
                shouldNotify = nextUnreadAt > previousUnreadAt;
            } else if (hasUnseenReaction) {
                shouldNotify = nextReactionAt > previousReactionAt;
            } else {
                shouldNotify = false;
            }

            if (!shouldNotify) {
                continue;
            }

            showNativeNotification(nextThread);
        }
    }

    private void ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return;
        }

        NotificationManager manager = getApplicationContext().getSystemService(NotificationManager.class);
        if (manager == null) {
            return;
        }

        NotificationChannel channel = new NotificationChannel(
            NOTIFICATION_CHANNEL_ID,
            "Messages",
            NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription("New message and call notifications");
        manager.createNotificationChannel(channel);
    }

    private void showNativeNotification(JSONObject thread) {
        ensureNotificationChannel();

        String threadType = thread.optString("type", "");
        String threadId = thread.optString("thread_id", "");
        String sender = thread.optString("notification_sender_label", "").trim();
        String preview = thread.optString("notification_preview", "پیام جدید").trim();
        if (preview.isEmpty()) {
            preview = "پیام جدید";
        }

        String title;
        if ("group".equals(threadType)) {
            title = "پیام جدید در " + thread.optString("label", "گروه");
        } else if (!sender.isEmpty()) {
            title = "پیام جدید از " + sender;
        } else {
            title = "پیام جدید";
        }

        String body = "group".equals(threadType) && !sender.isEmpty()
            ? sender + ": " + preview
            : preview;

        Intent intent = new Intent(getApplicationContext(), MainActivity.class);
        intent.putExtra("notification_url", thread.optString("url", ""));
        intent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);

        PendingIntent pendingIntent = PendingIntent.getActivity(
            getApplicationContext(),
            threadId.hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(getApplicationContext(), NOTIFICATION_CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE);

        NotificationManagerCompat.from(getApplicationContext()).notify(threadId.hashCode(), builder.build());
    }
}
