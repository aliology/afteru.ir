# Afteru Native Android

This directory contains the start of a real native Android client for Afteru.

## Why Kotlin native

This project is Android-only today and the biggest user pain points are deeply native:

- media pickers on Android devices and OEM file providers
- background notifications when the app is minimized or killed
- Play Store review risk for thin WebView wrappers
- camera, microphone, storage, and upload reliability

For that reason, Kotlin + Jetpack Compose is the lowest-risk choice. It gives us direct access to Android's media APIs, WorkManager, notification channels, Firebase Cloud Messaging, foreground services, and Play-ready app structure without adding a cross-platform abstraction layer we do not currently need.

## What is in this project now

- modern Gradle/Kotlin Android app structure
- Jetpack Compose UI shell
- native notification channel helper
- Firebase Messaging service scaffold
- native media/document pickers from Android contracts
- background upload worker scaffold
- release/publishing placeholders

## What is not complete yet

This is the native foundation, not full feature parity with the web app. The following still need to be implemented against stable backend APIs:

- login/session bootstrap
- chat list API integration
- message send/receive APIs
- encrypted payload handling
- voice and video call flows
- production upload/auth handshake
- FCM token registration endpoint on the backend

## Build status

This repo currently does not include a Gradle wrapper or a working Android SDK setup in this environment, so an APK was not generated here.

To build locally in Android Studio:

1. Open `android-native/`
2. Set `BASE_URL` in `app/src/main/java/com/afteru/nativeapp/data/AppConfig.kt`
3. Add your Firebase `google-services.json` into `app/` if using FCM
4. Sync Gradle
5. Build `debug` or `release`

## Immediate recommendation

Keep the current WebView app running while migrating features into this native app in slices:

1. Auth + session bootstrap
2. Chat list and unread counts
3. Native media uploads
4. Native push notifications
5. Message thread view
6. Calls
