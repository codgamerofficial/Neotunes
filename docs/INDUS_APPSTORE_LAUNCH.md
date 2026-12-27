# NeoTunes App Store Launch Pack (Indus AppStore & Direct Distribution)

Everything needed to publish **NeoTunes (`com.neotunes.app`)** for **$0 registration fee** on **Indus AppStore** (PhonePe) and alternative Android distribution channels.

> **Last verified against the live release APK and deployed URLs:** `2026-12-27` (`v1.1.3`, `versionCode 12`).

---

## 1. Release Identity & Signing Details

| Field | Value |
| :--- | :--- |
| **App Name** | NeoTunes |
| **Package Name** | `com.neotunes.app` |
| **Version Name** | `1.1.3` |
| **Version Code** | `12` |
| **Min SDK / Target SDK** | Android API `24` (7.0) / API `36` (Android 16) |
| **Compile SDK** | API `36` (Android 16) |
| **Signed Release APK** | [Download `v1.1.3` `app-release.apk`](https://github.com/codgamerofficial/Neotunes/releases/download/v1.1.3/app-release.apk) (CI-built & cert-verified) |
| **APK File Size** | `110,908,502` bytes (`105.8 MiB` / `110.9 MB`) |
| **APK File SHA-256** | `68c68a35b39418a2227b4ddbfa1cef61372210c7a386cff2975750c81dd7340e` |
| **Signing Cert SHA-256** | `BA:64:ED:B4:27:66:CC:04:0B:9D:F6:C5:02:5D:6D:38:39:2B:77:CD:C2:B4:D9:9E:58:57:0E:6A:0D:00:F2:27` |
| **Release Page (`v1.1.3`)** | [GitHub Release v1.1.3](https://github.com/codgamerofficial/Neotunes/releases/tag/v1.1.3) |
| **Direct Latest APK URL** | `https://github.com/codgamerofficial/Neotunes/releases/latest/download/app-release.apk` |
| **Public Download Hub** | [neotunes.vercel.app/get](https://neotunes.vercel.app/get) |
| **Live Web App** | [neotunes.vercel.app](https://neotunes.vercel.app) |

> **Critical Keystore Safety:** Store updates require the exact same signing key forever.
>
> - **Production keystore (back up securely offline):** `NeoTunes/android/app/my-release-key.keystore` (`L=Kolkata`, cert SHA-256 above) + `NeoTunes/android/gradle.properties`.
> - **Unused legacy copies (do not upload or sign with these):** `my-release-key.keystore` (repo root) and `NeoTunes/android/my-release-key.keystore`.
> - Never commit any `.keystore` file or `gradle.properties` to git. GitHub Actions secret `ANDROID_KEYSTORE_BASE64` is already synced to the production keystore.

---

## 2. Store Listing Copy (Ready to Paste)

- **App Title:** `NeoTunes`
- **Short Description (`74 / 80` chars):**
  `Ad-free Hi-Res music player with beat-synced lyrics & cross-platform sync.`
- **Category:** Music & Audio
- **Content Rating:** Teen / 12+ (some catalog songs contain explicit lyrics)
- **Tags / Keywords:**
  `music player, synced lyrics, ad-free music, audio studio, equalizer, offline playlists, radio, karaoke lyrics`

- **Full Description (trademark-clean, ready to paste):**

  ```text
  NeoTunes brings studio-grade listening to Android, Windows, and the Web — with zero ads and beat-synced word-level lyrics.

  KEY FEATURES
  • Beat-Synced Kinetic Lyrics — 4 immersive stage modes: Spotlight (sharp portrait backdrop with glowing hero words), Sing (scrolling karaoke-style word glow), Poster (editorial sleeve typography with spinning vinyl), and Glass (frosted floating stage card).
  • Word-Level Timing & Per-Track Sync — Enhanced LRC and syllable timing with saved per-track fine-tuning (±200ms).
  • One-Tap Lyric Quote Share — Share your favorite lyric line from the toolbar or by long-pressing any line in Sing mode.
  • Fluid MiniPlayer Controls — Swipe left or right on the floating MiniPlayer to skip tracks with tactile feedback.
  • Background & Lock-Screen Playback — Full Media3 controls (Previous, animated seekbar, Next, Favorite, Shuffle) with NeoTunes monochrome notification icon, 320k AAC streaming, Bluetooth/headset controls, and automatic call interruption handling.
  • Playlist Importer — Bring tracklists and public playlist links directly into your library.
  • Personalized Discovery — Home spotlights, Mood & Genre explore, smart Radio mixes, Liked Songs, History, and custom playlists.
  • Cross-Platform Sync — Optional account sign-in keeps your library synced across Android, Windows, and Web.
  • Zero Ads, Privacy-First — No third-party ad SDKs or ad trackers.

  Official website & downloads: https://neotunes.vercel.app/get
  ```

- **Release Notes (`What's New in v1.1.3`):**

  ```text
  • Upgraded Android lock-screen & notification media controls to full Media3 layout: Previous, animated seekbar, Next, Favorite (heart), and Shuffle.
  • Added two-way live sync between notification/lock-screen buttons and the in-app player, plus Bluetooth/headset Next & Previous support.
  • Added crisp monochrome NeoTunes 'N' notification icon and instant duration-based seekbar support.
  • Removed unused SYSTEM_ALERT_WINDOW permission for a cleaner store footprint.
  • Includes all v1.1.2 features: swipe-to-skip MiniPlayer, Lyric Quote Share, and beat-synced word highlights across Spotlight, Sing, Poster, and Glass modes.
  ```

---

## 3. Required Policy & Compliance URLs

All 7 URLs verified `HTTP 200` on `2026-12-27`:

| Field | URL (Copy & Paste) | Status |
| :--- | :--- | :---: |
| **Privacy Policy** | `https://neotunes.vercel.app/privacy` | `200` |
| **Terms & Conditions / DMCA** | `https://neotunes.vercel.app/terms` | `200` |
| **Account & Data Deletion** | `https://neotunes.vercel.app/delete-account` | `200` |
| **Open-Source Licenses** | `https://neotunes.vercel.app/licenses` | `200` |
| **Support / Help** | `https://neotunes.vercel.app/help` | `200` |
| **Developer About** | `https://neotunes.vercel.app/about` | `200` |
| **Public Download Hub** | `https://neotunes.vercel.app/get` | `200` |

---

## 4. Assets Checklist (Indus AppStore / Uptodown / APKPure)

- [x] **App Icon:** `512 × 512 px` RGB PNG (`35,654` bytes, `Format24bppRgb`, zero alpha corners) — [`icon-512x512.png`](store-assets/icon-512x512.png)
- [x] **Feature Banner Graphic:** `1024 × 500 px` RGB PNG (`477,000` bytes, `Format24bppRgb`, zero alpha) — [`feature-banner-1024x500.png`](store-assets/feature-banner-1024x500.png)
- [x] **Framed Promo Cards (recommended for store upload — 8 × `1080 × 1920 px` PNG):**
  1. [`promo-01-welcome.png`](store-assets/promo-cards/promo-01-welcome.png) — *Sound, without limits.*
  2. [`promo-02-home.png`](store-assets/promo-cards/promo-02-home.png) — *Crafted for pure listening.*
  3. [`promo-03-player.png`](store-assets/promo-cards/promo-03-player.png) — *Zero ads. Full fidelity.*
  4. [`promo-04-lyrics-spotlight.png`](store-assets/promo-cards/promo-04-lyrics-spotlight.png) — *Feel every word in motion.*
  5. [`promo-05-lyrics-sing.png`](store-assets/promo-cards/promo-05-lyrics-sing.png) — *Sing along to every beat.*
  6. [`promo-06-lyrics-poster.png`](store-assets/promo-cards/promo-06-lyrics-poster.png) — *Your songs, art-directed.*
  7. [`promo-07-lyrics-glass.png`](store-assets/promo-cards/promo-07-lyrics-glass.png) — *Live frosted lyrics stage.*
  8. [`promo-08-library.png`](store-assets/promo-cards/promo-08-library.png) — *All your music, one vault.*
- [x] **Raw Device Screenshots (8 × `1220 × 2712 px` PNG, status bars cleaned):**
  1. [`01-welcome.png`](store-assets/screenshots/01-welcome.png) — Photorealistic Welcome screen
  2. [`02-home.png`](store-assets/screenshots/02-home.png) — Home (Obsidian Prism '27 Bento + Spotlight)
  3. [`03-player.png`](store-assets/screenshots/03-player.png) — Main Player (`320k AAC` badge + controls)
  4. [`04-lyrics-spotlight.png`](store-assets/screenshots/04-lyrics-spotlight.png) — Kinetic Lyrics (**Spotlight** mode)
  5. [`05-lyrics-sing.png`](store-assets/screenshots/05-lyrics-sing.png) — Kinetic Lyrics (**Sing** karaoke mode)
  6. [`06-lyrics-poster.png`](store-assets/screenshots/06-lyrics-poster.png) — Kinetic Lyrics (**Poster** mode + spinning vinyl)
  7. [`07-lyrics-glass.png`](store-assets/screenshots/07-lyrics-glass.png) — Kinetic Lyrics (**Glass** floating stage card)
  8. [`08-library.png`](store-assets/screenshots/08-library.png) — Library Vault (`Liked`, `Playlists`, `History`, `Import`)
- [x] **Android Permissions Justification (base manifest + `blockedPermissions` verified for `v1.1.3`):**

  | Permission | Scope | Justification |
  | :--- | :--- | :--- |
  | `INTERNET` | All | Streams audio, album artwork, synced lyrics, and optional cloud sync. |
  | `ACCESS_NETWORK_STATE` | All | Checks connectivity before streaming, importing, or syncing. |
  | `FOREGROUND_SERVICE` | All | Keeps audio playback active when the app is minimized. |
  | `FOREGROUND_SERVICE_MEDIA_PLAYBACK` | Android 14+ | Declares the foreground service type for continuous media playback. |
  | `WAKE_LOCK` | All | Prevents audio dropouts during screen-off listening. |
  | `POST_NOTIFICATIONS` | Android 13+ | Displays persistent lock-screen and notification shade media controls. |
  | `MODIFY_AUDIO_SETTINGS` | All | Supports audio focus, routing, and equalizer sound profiles. |
  | `VIBRATE` | All | Provides subtle haptic feedback for playback and MiniPlayer swipe gestures. |
  | `READ_EXTERNAL_STORAGE` / `WRITE_EXTERNAL_STORAGE` | Android 12 and below (`maxSdkVersion=32`) | Legacy compatibility for local playlist/media access; ignored on Android 13+. |

  *(`SYSTEM_ALERT_WINDOW` is blocked via `android.blockedPermissions` with `tools:node="remove"` in [`NeoTunes/app.json`](../NeoTunes/app.json) so CI prebuild for `v1.1.3` strips it cleanly. AndroidX also adds the internal `com.neotunes.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` automatically; it requires no user prompt.)*

---

## 5. Free Distribution & Submission Checklist

1. **Register on Indus AppStore (PhonePe) — Free for developers (India):**
   - Open [developer.indusappstore.com](https://developer.indusappstore.com/) and complete developer verification.
2. **Upload Build & Listing Assets:**
   - Upload signed `v1.1.3` `app-release.apk` (`com.neotunes.app`, `versionCode 12`, `versionName 1.1.3`, SHA-256 above) downloaded from [GitHub Release v1.1.3](https://github.com/codgamerofficial/Neotunes/releases/tag/v1.1.3).
   - Upload `icon-512x512.png`, `feature-banner-1024x500.png`, and the 8 framed cards from `docs/store-assets/promo-cards/` (use `docs/store-assets/screenshots/` if raw frames are requested instead).
   - Paste metadata and release notes from Section 2 and compliance URLs from Section 3.
3. **Data Safety & Permissions Answers:**
   - **Ads:** No third-party ad SDKs.
   - **Optional Account Data:** Email / profile name only if the user chooses to sign in for cross-platform sync; deletion instructions live at `https://neotunes.vercel.app/delete-account`.
   - **Permissions:** Paste justifications from the Section 4 table.
4. **Pre-Submission Review Gotchas:**
   - `SYSTEM_ALERT_WINDOW` is already configured to be removed via `android.blockedPermissions` in [`NeoTunes/app.json`](../NeoTunes/app.json) (applied on CI prebuild in `v1.1.3`).
   - Note that the in-app **Home** card screenshot (`02-home.png` / `promo-02-home.png`) displays `"Spotify & lists"` inside the Import Mix tile, and `03-player.png` shows third-party compilation cover art. If a store reviewer asks about trademark references or third-party artwork, replace those two frames with neutral UI captures.
   - Review store terms regarding third-party streaming sources and keep public listing copy focused on NeoTunes' own player, lyrics stage, and importer features.
5. **Direct Distribution & Automated Releases (Already Live):**
   - Bio download hub: [neotunes.vercel.app/get](https://neotunes.vercel.app/get) (Android APK, Windows 7–11 Setup & Portable, Web Player, Copy Link, QR Code).
   - Tagging `v*` triggers `.github/workflows/release.yml` to build all 9 Windows `.exe` binaries and the signed Android APK automatically using the 4 configured GitHub Actions secrets (`ANDROID_KEYSTORE_BASE64`, `MYAPP_RELEASE_KEY_ALIAS`, `MYAPP_RELEASE_STORE_PASSWORD`, `MYAPP_RELEASE_KEY_PASSWORD`), then verifies the APK's SHA-256 signing certificate (`ba64edb4...f227`) before publishing.
