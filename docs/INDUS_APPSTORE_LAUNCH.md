# NeoTunes Free App Store Launch Pack (Indus AppStore & Direct Distribution)

Everything needed to publish **NeoTunes (`com.neotunes.app`)** for **\$0 registration fee** on **Indus AppStore** (PhonePe) and alternative Android distribution channels.

---

## 1. Release Identity & Signing Details

| Field | Value |
| :--- | :--- |
| **App Name** | NeoTunes |
| **Package Name** | `com.neotunes.app` |
| **Version Name** | `1.1.2` |
| **Version Code** | `11` |
| **Min SDK / Target SDK** | Android API `24` (7.0) / API `36` |
| **Signed Release APK** | `NeoTunes/android/app/build/outputs/apk/release/app-release.apk` (`~106 MB`) |
| **GitHub Latest APK URL** | `https://github.com/codgamerofficial/Neotunes/releases/latest/download/app-release.apk` |
| **Public Download Hub** | `https://neotunes.vercel.app/get` |
| **Live Web App** | `https://neotunes.vercel.app` |

> **Keep your keystore safe.** Do not commit `my-release-key.keystore` or `gradle.properties` to git. Back up both securely offline — store updates require the exact same signing key.

---

## 2. Store Listing Copy (Ready to Paste)

- **Short Description (78 / 80 chars):**
  `Ad-free Hi-Res music player with beat-synced lyrics & cross-platform sync.`

- **Category:** Music & Audio
- **Content Rating:** Teen / 12+ (some catalog songs contain explicit lyrics)
- **Tags / Keywords:**
  `music player, synced lyrics, lossless audio, ad-free music, audio studio, equalizer, offline playlists, radio`

- **Full Description:**
  ```text
  NeoTunes brings studio-grade listening to Android, Windows, and the Web — with zero ads and beat-synced word-level lyrics.

  KEY FEATURES
  • Beat-Synced Kinetic Lyrics — 4 immersive stage modes: Spotlight (sharp full-bleed portrait & glowing hero words), Sing (Apple Music Sing-inspired scrolling karaoke), Poster (editorial sleeve with spinning vinyl), and Glass (frosted VisionOS-style stage card).
  • Word-Level Timing & Per-Track Sync — Enhanced LRC & syllable sync with saved per-track fine-tuning (±200ms).
  • Background & Lock-Screen Playback — Persistent foreground media service with lock-screen seek controls and automatic call interruption handling.
  • Playlist Importer — Bring tracklists and public playlist links directly into your library.
  • Personalized Discovery — Home spotlights, Mood & Genre explore, smart Radio mixes, Liked Songs, History, and custom playlists.
  • Account Sync — Optional Supabase sign-in keeps your library synced across Android, Windows, and Web.
  • Zero Ads, Privacy-First — No third-party ad SDKs or ad trackers.

  Official website & downloads: https://neotunes.vercel.app/get
  ```

---

## 3. Required Policy & Compliance URLs

All live on Vercel right now:
- **Privacy Policy:** `https://neotunes.vercel.app/privacy`
- **Terms & Conditions / DMCA:** `https://neotunes.vercel.app/terms`
- **Account & Data Deletion:** `https://neotunes.vercel.app/delete-account`
- **Open-Source Licenses:** `https://neotunes.vercel.app/licenses`
- **Support / Help:** `https://neotunes.vercel.app/help`
- **Developer About:** `https://neotunes.vercel.app/about`

---

## 4. Assets Checklist (Indus AppStore / Uptodown / APKPure)

- [x] **App Icon:** `512 × 512 px` PNG — ready at [`docs/store-assets/icon-512x512.png`](store-assets/icon-512x512.png) (flattened RGB PNG, zero alpha corners)
- [x] **Feature Banner Graphic:** `1024 × 500 px` PNG — ready at [`docs/store-assets/feature-banner-1024x500.png`](store-assets/feature-banner-1024x500.png)
- [x] **Phone Screenshots (8 portrait screenshots, `1220 × 2712` PNG):** saved in [`docs/store-assets/screenshots/`](store-assets/screenshots/)
  1. [`01-welcome.png`](store-assets/screenshots/01-welcome.png) — Photorealistic Welcome screen
  2. [`02-home.png`](store-assets/screenshots/02-home.png) — Home (Obsidian Prism '27 Bento + Spotlight)
  3. [`03-player.png`](store-assets/screenshots/03-player.png) — Main Player (`320k AAC` badge + controls)
  4. [`04-lyrics-spotlight.png`](store-assets/screenshots/04-lyrics-spotlight.png) — Kinetic Lyrics (**Spotlight** mode)
  5. [`05-lyrics-sing.png`](store-assets/screenshots/05-lyrics-sing.png) — Kinetic Lyrics (**Sing** karaoke mode)
  6. [`06-lyrics-poster.png`](store-assets/screenshots/06-lyrics-poster.png) — Kinetic Lyrics (**Poster** mode + spinning vinyl)
  7. [`07-lyrics-glass.png`](store-assets/screenshots/07-lyrics-glass.png) — Kinetic Lyrics (**Glass** VisionOS stage card)
  8. [`08-library.png`](store-assets/screenshots/08-library.png) — Library Vault (`Liked`, `Playlists`, `History`, `Import`)
- [x] **Framed Promo Cards (8 store-ready `1080 × 1920` PNG cards):** saved in [`docs/store-assets/promo-cards/`](store-assets/promo-cards/) (`promo-01-welcome.png` through `promo-08-library.png`) — obsidian ambient aura, titanium phone bezel, crisp headlines, status bar trimmed for Indus AppStore submission.
- [ ] **Permissions Justification (Android):**
  - `FOREGROUND_SERVICE` / `FOREGROUND_SERVICE_MEDIA_PLAYBACK`: keeps audio playing when the screen turns off or app is minimized.
  - `WAKE_LOCK`: prevents audio dropouts during screen-off playback.
  - `POST_NOTIFICATIONS`: displays lock-screen / shade media controls on Android 13+.
  - `MODIFY_AUDIO_SETTINGS`: enables sound profiles and EQ routing.

---

## 5. Free Distribution Channels & Review Checklist

1. **Indus AppStore (PhonePe) — Free for developers (India):**
   - Register at `https://developer.indusappstore.com/`
   - Upload signed `app-release.apk` (`com.neotunes.app`, `versionCode 11`)
   - Paste metadata and policy URLs from Sections 2–3.
2. **Direct Download Bio Hub (Already Live):**
   - `https://neotunes.vercel.app/get` (Android APK, Windows 7–11 Setup & Portable, Web Player, Copy Link, QR Code).
3. **GitHub Releases Automated CI:**
   - Tagging `v*` triggers `.github/workflows/release.yml` to build all 9 Windows `.exe` binaries automatically.
   - All 4 Android release signing secrets (`ANDROID_KEYSTORE_BASE64`, `MYAPP_RELEASE_KEY_ALIAS`, `MYAPP_RELEASE_STORE_PASSWORD`, `MYAPP_RELEASE_KEY_PASSWORD`) are configured in GitHub Actions so future `v*` tags build and attach the signed APK automatically.
4. **Before submitting to any third-party app store:**
   - Review store terms regarding third-party streaming sources and trademark references (`Spotify`, `YouTube`). Keep your listing focused on NeoTunes' own player, lyrics stage, and importer capabilities.
