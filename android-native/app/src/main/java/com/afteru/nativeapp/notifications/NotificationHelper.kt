package com.afteru.nativeapp.notifications

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.afteru.nativeapp.R
import com.afteru.nativeapp.data.AppConfig

object NotificationHelper {
    fun ensureChannels(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return
        }

        val manager = context.getSystemService(NotificationManager::class.java) ?: return
        val channel = NotificationChannel(
            AppConfig.MESSAGE_NOTIFICATION_CHANNEL_ID,
            AppConfig.APP_NOTIFICATION_CHANNEL_NAME,
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = "Afteru chat and call notifications"
        }
        manager.createNotificationChannel(channel)
    }

    fun showMessageNotification(
        context: Context,
        title: String,
        body: String,
        notificationId: Int = title.hashCode()
    ) {
        ensureChannels(context)

        val notification = NotificationCompat.Builder(context, AppConfig.MESSAGE_NOTIFICATION_CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .build()

        NotificationManagerCompat.from(context).notify(notificationId, notification)
    }
}
