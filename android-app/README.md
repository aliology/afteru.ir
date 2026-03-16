# Android WebView Wrapper

This is a minimal Android app that opens the chat website in a WebView so users can launch it like a normal app instead of typing the URL in a browser.

## What to edit

Set the real website URL in:

- `app/src/main/res/values/strings.xml`

Change:

- `https://your-chat-domain.example`

to your deployed chat system URL.

Examples:

- `https://chat.example.com`
- `http://192.168.1.50/chat`

Note:

- The app is currently configured to allow cleartext HTTP traffic too, because many self-hosted/internal deployments use `http://`. If your site is HTTPS-only, you can tighten that later.

## Build

Open `android-app/` in Android Studio and build `assembleDebug`, or run:

```bash
./gradlew assembleDebug
```

Expected debug APK path:

```text
app/build/outputs/apk/debug/app-debug.apk
```

## Why no APK is included here

This machine does not currently have:

- Java
- Gradle
- Android SDK / build tools

Because of that, I could scaffold the app project, but I could not export an APK in this environment.
