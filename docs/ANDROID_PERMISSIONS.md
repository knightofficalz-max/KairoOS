# Android Permissions & Build Guide

## Declared Permissions (`AndroidManifest.xml`)
- `android.permission.INTERNET` — Required for backend API sync, AI requests, and Kairo Browser WebView.
- `android.permission.POST_NOTIFICATIONS` — Requested explicitly at runtime on Android 13+ for focus timer and task reminder notifications.

No invasive background accessibility services, silent screen monitoring, or cross-app data scraping permissions are declared.

## Native Integrations
- **Share Sheet (`ACTION_SEND` `text/plain`):** Allows sharing text or URLs from other Android apps directly into KairoOS Quick Capture (`MainActivity.kt` -> `MethodChannel("com.kairoos.app/native")`).
- **Deep Links (`kairoos://`):** Launches specific quick-capture workflows.
- **Quick Settings Tile (`KairoQuickTileService.kt`):** Opens KairoOS quick capture from the Android Quick Settings panel.
- **Secure Token Storage:** `flutter_secure_storage` stores JWT tokens in Android Keystore-backed encrypted storage.

## Building an APK

> **Environment Note:** Flutter SDK and Android SDK `build-tools` do not run natively inside Termux `aarch64`. Compile the APK on a Linux/macOS/Windows Flutter host or via `.github/workflows/ci.yml`.

```bash
cd Android
flutter pub get
flutter analyze
flutter test
flutter build apk --release
```
