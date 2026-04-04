package com.afteru.nativeapp

import android.Manifest
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.content.ContextCompat
import androidx.work.Data
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import com.afteru.nativeapp.notifications.NotificationHelper
import com.afteru.nativeapp.ui.AfteruNativeApp
import com.afteru.nativeapp.upload.NativeUploadWorker

class MainActivity : ComponentActivity() {
    private var uploadSummary by mutableStateOf("هنوز فایلی انتخاب نشده است.")
    private var notificationSummary by mutableStateOf("وضعیت اعلان هنوز بررسی نشده است.")

    private val notificationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        notificationSummary = if (granted) {
            "مجوز اعلان فعال شد. مرحله بعدی اتصال FCM و ثبت توکن روی سرور است."
        } else {
            "مجوز اعلان رد شد. بدون این مجوز، اعلان‌های native نمایش داده نمی‌شوند."
        }
    }

    private val mediaPickerLauncher = registerForActivityResult(
        ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        queueUpload(uri)
    }

    private val documentPickerLauncher = registerForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri ->
        queueUpload(uri)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        NotificationHelper.ensureChannels(this)
        refreshNotificationSummary()

        setContent {
            AfteruNativeApp(
                uploadSummary = uploadSummary,
                notificationSummary = notificationSummary,
                onPickMedia = {
                    mediaPickerLauncher.launch(
                        PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageAndVideo)
                    )
                },
                onPickDocument = {
                    documentPickerLauncher.launch(arrayOf("application/pdf", "*/*"))
                },
                onRequestNotifications = {
                    requestNotificationsIfNeeded()
                }
            )
        }
    }

    private fun refreshNotificationSummary() {
        val granted = if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            true
        } else {
            ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
        }

        notificationSummary = if (granted) {
            "مجوز اعلان در سطح سیستم فعال است. برای اعلان واقعی پس‌زمینه باید FCM به سرور وصل شود."
        } else {
            "مجوز اعلان هنوز فعال نیست."
        }
    }

    private fun requestNotificationsIfNeeded() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            notificationSummary = "این نسخه اندروید به مجوز اعلان زمان اجرا نیاز ندارد."
            return
        }

        notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
    }

    private fun queueUpload(uri: Uri?) {
        if (uri == null) {
            uploadSummary = "هیچ فایلی انتخاب نشد."
            return
        }

        contentResolver.takePersistableUriPermissionSafely(uri)
        val mimeType = contentResolver.getType(uri).orEmpty()

        val inputData = Data.Builder()
            .putString(NativeUploadWorker.KEY_URI, uri.toString())
            .putString(NativeUploadWorker.KEY_MIME_TYPE, mimeType)
            .build()

        val request = OneTimeWorkRequestBuilder<NativeUploadWorker>()
            .setInputData(inputData)
            .build()

        WorkManager.getInstance(this).enqueue(request)
        uploadSummary = "فایل native انتخاب و برای آپلود پس‌زمینه صف‌بندی شد: $mimeType"
    }

    private fun android.content.ContentResolver.takePersistableUriPermissionSafely(uri: Uri) {
        try {
            takePersistableUriPermission(uri, android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION)
        } catch (_: SecurityException) {
        } catch (_: UnsupportedOperationException) {
        }
    }
}
