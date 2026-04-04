package com.afteru.nativeapp.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

@Composable
fun AfteruNativeApp(
    uploadSummary: String,
    notificationSummary: String,
    onPickMedia: () -> Unit,
    onPickDocument: () -> Unit,
    onRequestNotifications: () -> Unit
) {
    Surface(
        modifier = Modifier.fillMaxSize(),
        color = MaterialTheme.colorScheme.background
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            Text(
                text = "Afteru Native Android",
                style = MaterialTheme.typography.headlineMedium
            )

            Card(modifier = Modifier.fillMaxWidth()) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        text = "چرا این پروژه ساخته شد",
                        style = MaterialTheme.typography.titleMedium
                    )
                    Text("آپلود فایل و اعلان پس‌زمینه در WebView روی دستگاه‌های اندرویدی قابل اتکا نیستند. این پروژه همان بخش‌ها را به‌صورت native جایگزین می‌کند.")
                }
            }

            Card(modifier = Modifier.fillMaxWidth()) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        text = "وضعیت فعلی",
                        style = MaterialTheme.typography.titleMedium
                    )
                    Text(notificationSummary)
                    Text(uploadSummary)
                }
            }

            Button(
                onClick = onRequestNotifications,
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("درخواست مجوز اعلان")
            }

            Button(
                onClick = onPickMedia,
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("انتخاب تصویر یا ویدیو به‌صورت native")
            }

            Button(
                onClick = onPickDocument,
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("انتخاب PDF / فایل")
            }
        }
    }
}
