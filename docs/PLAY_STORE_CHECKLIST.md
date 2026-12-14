# NeoTunes Google Play Store Submission Checklist (`com.neotunes.app`)

Use this verified checklist when creating and submitting your Android release in Google Play Console so app review proceeds smoothly.

## 1. Release Bundle Build (`.aab`, NOT `.apk`)
Google Play requires signed **Android App Bundles (`.aab`)** built from the native Expo/React Native Android module (`NeoTunes/android`):
```powershell
cd d:\Neotunes\NeoTunes\android
.\gradlew.bat bundleRelease --no-daemon
```
Upload the generated file from:
`NeoTunes/android/app/build/outputs/bundle/release/app-release.aab`

*(Ensure upload keystore secrets `MYAPP_RELEASE_STORE_FILE` / `MYAPP_RELEASE_KEY_ALIAS` stay local and are never committed to Git.)*

---

## 2. Digital Asset Links (`public/.well-known/assetlinks.json`)
- The local upload keystore SHA-256 fingerprint (`BA:64:ED:B4:27:66:CC:04:0B:9D:F6:C5:02:5D:6D:38:39:2B:77:CD:C2:B4:D9:9E:58:57:0E:6A:0D:00:F2:27`) is configured in `public/.well-known/assetlinks.json`.
- If you enable **Google Play App Signing**, also add Play Console's managed **App signing key SHA-256** (`Setup -> App signing`) to the `sha256_cert_fingerprints` array in `public/.well-known/assetlinks.json` and confirm `https://neotunes.vercel.app/.well-known/assetlinks.json` returns `200 OK`.

---

## 3. Store Listing Compliance (Avoid Policy Rejections)
- **App Name:** `NeoTunes: Hi-Res Music Studio`
- **Short Description (<=80 chars):** `Ad-free open-source Hi-Res music player with 10-band EQ & synced lyrics.`
- **IMPORTANT Trademark Rule:** Never put third-party brand names (`"Spotify"`, `"YouTube"`, `"Apple Music"`) into your Play Store **App Name**, **Short Description**, or **Full Description** ("...alternative to X"). Google Play's **Impersonation / Metadata Policy** auto-flags comparator brand mentions.
- **Avoid "Downloader" Language:** Describe offline features accurately as **Personal Local Audio Vault (`.flac`, `.mp3`, `.wav` file import) & Cache**.

---

## 4. App Content Declarations in Play Console
- **Privacy Policy URL:** `https://<your-domain>/privacy` (implemented in `src/app/privacy/page.tsx`)
- **Account & Data Deletion URL:** `https://<your-domain>/delete-account` (implemented in `src/app/delete-account/page.tsx`)
- **Ads Declaration:** Select **No, my app does not contain ads**.
- **Data Safety Answers:**
  - Data collected & shared:
    - *Email / Account ID* -> **Collected only if user creates an optional account**, encrypted in transit (HTTPS), **User can request deletion** (`/delete-account`).
    - *Search Queries / App Activity* -> Transmitted transiently over HTTPS to resolve playback metadata; **not sold or used for advertising**.
    - *Zero data shared with data brokers or ad networks*.
- **Target Audience & Content:** General audience `13+` (Not primarily directed to children under 13).
- **License & Copyright:** Open-source **MIT License** (`LICENSE` and `/licenses`) with **DMCA Takedown Notice** inside `/terms#dmca`.
- **Android Manifest Security & Permissions:** `cleartextTraffic = false`, `allowMixedContent = false`, `allowBackup = false`, declaring only `INTERNET`, `ACCESS_NETWORK_STATE`, `WAKE_LOCK`, `MODIFY_AUDIO_SETTINGS`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, and `POST_NOTIFICATIONS`. Under **App content -> Foreground service permissions** in Play Console, select **Media playback** and point reviewers to background audio playback via `MediaPlaybackService`.
