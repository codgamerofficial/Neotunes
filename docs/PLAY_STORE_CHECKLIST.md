# NeoTunes Google Play Store Submission Checklist (`com.neotunes.app`)

Use this verified checklist when creating and submitting your Android release in Google Play Console so app review proceeds smoothly.

## 1. Release Bundle Build (`.aab`, NOT `.apk`)
Google Play requires signed **Android App Bundles (`.aab`)** targeting **API Level 35** (already configured in `android/variables.gradle`):
```powershell
cd d:\Neotunes\android
.\gradlew.bat bundleRelease
```
Upload the generated file from:
`android/app/build/outputs/bundle/release/app-release.aab`

*(Before uploading, configure your upload keystore signing in `android/app/build.gradle` or sign via Android Studio -> **Build > Generate Signed Bundle / APK** and store your `.jks` keystore safely offline — never commit it to Git.)*

---

## 2. Digital Asset Links (If also publishing / linking Web origin)
1. Copy the **SHA-256 certificate fingerprint** from **Google Play Console -> Setup -> App signing**.
2. Replace `REPLACE_WITH_GOOGLE_PLAY_APP_SIGNING_SHA256_FINGERPRINT` inside:
   `public/.well-known/assetlinks.json`
3. Deploy your Next.js web app over HTTPS (`https://neotunes.vercel.app`) and confirm `https://neotunes.vercel.app/.well-known/assetlinks.json` returns `200 OK`.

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
