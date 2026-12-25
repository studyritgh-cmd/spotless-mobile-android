# Spotless Mobile (Android App Project + Offline PWA)

This package contains a complete, dependency-free Android app project (**Spotless**) that hosts a **100% offline mobile code formatter** inspired by [diffplug/spotless](https://github.com/diffplug/spotless).

> **Important note:** Android installs `.apk` files, not raw `.zip` archives. This zip contains the ready-to-build Android project (and a GitHub Actions workflow that compiles the real `.apk` automatically) plus the standalone offline web app in `app/src/main/assets/www/`.

---

## Option 1: Get a downloadable `.apk` without installing Android Studio (recommended)

1. Extract this zip folder.
2. Create a new GitHub repository and upload all extracted files (including `.github/workflows/build-apk.yml`).
3. Open the **Actions** tab in your GitHub repo and wait ~2 minutes for **Build Android APK** to finish.
4. Click the finished workflow run and download **Spotless-Android-APK** (`app-debug.apk`).
5. Transfer `app-debug.apk` to your Android phone, tap it, allow **Install unknown apps** if prompted, and install. **Spotless** will appear on your home screen/app drawer and works completely offline (zero permissions required).

---

## Option 2: Build the `.apk` locally with Android Studio

1. Open the extracted `spotless-android` folder in **Android Studio**.
2. Wait for Gradle sync to finish.
3. Click **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
4. Copy `app/build/outputs/apk/debug/app-debug.apk` to your phone and install it.

---

## Option 3: Use it immediately in a browser (no APK needed)

Open `app/src/main/assets/www/index.html` in any browser—or host the `www` folder over HTTPS and tap **Add to Home screen / Install app** in Chrome on Android.

---

## Included Features

- **100% Offline, zero app permissions** (no internet permission needed).
- **Spotless-style rules:** Trim trailing whitespace, enforce LF/CRLF line endings, single newline at EOF, collapse excess blank lines, tabs ↔ spaces, 2/4-space indentation, import sorting (Java/Kotlin/JS/TS/Python), optional license header prepend.
- **Language formatters:** JSON (with syntax error reporting), Java/Kotlin/C/C++/C#, JavaScript/TypeScript, HTML/XML, CSS/SCSS, SQL, YAML, Markdown, Plain Text.
- **Check Diff view:** Highlights exact added/removed lines like `spotlessCheck`.
- **Android native helpers:** Open code files from your phone, copy to clipboard, and share formatted code via Android's native Share Sheet.

## What this is NOT

The original `diffplug/spotless` zip is a desktop JVM build plugin (Gradle/Maven) that relies on desktop-only compiler APIs and external CLI binaries (`node`, `python`, `clang-format`, etc.) that cannot run directly inside an Android app sandbox. This app implements core Spotless-style formatting cleanly in pure JavaScript inside a native Android WebView wrapper.
