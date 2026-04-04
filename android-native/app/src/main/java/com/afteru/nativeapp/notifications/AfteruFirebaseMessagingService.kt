package com.afteru.nativeapp.notifications

import android.util.Log
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

class AfteruFirebaseMessagingService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        super.onNewToken(token)
        Log.d("AfteruFCM", "New FCM token received")

        // TODO: Send this token to the backend and bind it to the signed-in user.
        // This is the missing production piece that will make background notifications
        // reliable even when the app is minimized or killed.
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)

        val title = message.notification?.title
            ?: message.data["title"]
            ?: "پیام جدید"
        val body = message.notification?.body
            ?: message.data["body"]
            ?: "پیام تازه دریافت شد."

        NotificationHelper.showMessageNotification(
            context = applicationContext,
            title = title,
            body = body
        )
    }
}
