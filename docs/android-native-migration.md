# Android Native Migration

## Current root causes

### Media uploads

The current Android app is a WebView wrapper. That creates two problems:

- vendor-specific WebView file picker behavior causes some devices to hide videos or only expose gallery images
- large media uploads depend on the WebView lifecycle, content URI handling, and JS/XHR state, which is less reliable than native upload workers

### Notifications

The current app does not use Firebase Cloud Messaging for real background delivery.
It relies on:

- page JavaScript while the page is active
- service worker polling when the page is hidden

That can work in browsers, but it is not a reliable Android background-notification architecture inside a WebView.

## Recommended stack

Use Kotlin native for Android.

Reasons:

- best fit for Android-only delivery
- direct access to native pickers, WorkManager, FCM, notification channels, camera and microphone APIs
- best Play Store posture compared with a minimal WebView wrapper
- lower operational risk than a rushed React Native rewrite for a single-platform app

## Migration order

1. Backend: expose stable mobile APIs for auth, chat list, unread counts, media upload, token registration.
2. Android: complete login/session bootstrap.
3. Android: ship native media upload flow first.
4. Backend + Android: ship FCM token registration and real push.
5. Android: move thread UI and messaging to native.
6. Android: move calls to native.

## Publishing checklist

Before Play release you still need:

- release keystore
- signed release build or AAB
- `google-services.json` for Firebase
- Play Console app entry
- privacy policy URL
- screenshots, feature graphic, app icon assets
- content rating, data safety, and background notification disclosures
