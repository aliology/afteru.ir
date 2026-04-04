package com.afteru.nativeapp.upload

import android.content.Context
import android.net.Uri
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import com.afteru.nativeapp.data.AppConfig

class NativeUploadWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val uriString = inputData.getString(KEY_URI)?.trim().orEmpty()
        val mimeType = inputData.getString(KEY_MIME_TYPE)?.trim().orEmpty()

        if (uriString.isEmpty()) {
            return Result.failure()
        }

        if (AppConfig.BASE_URL.contains("your-chat-domain.example")) {
            // TODO: replace placeholder base URL and connect this worker to the real
            // upload/session APIs. This worker is here because uploads should be native,
            // resumable, and independent from WebView lifecycle.
            return Result.failure()
        }

        val uri = Uri.parse(uriString)
        applicationContext.contentResolver.openInputStream(uri)?.use {
            // TODO: stream the file through a real authenticated upload endpoint.
            // The endpoint contract should support native multipart uploads and session auth.
        } ?: return Result.retry()

        return if (mimeType.isNotEmpty()) Result.success() else Result.success()
    }

    companion object {
        const val KEY_URI = "uri"
        const val KEY_MIME_TYPE = "mime_type"
    }
}
