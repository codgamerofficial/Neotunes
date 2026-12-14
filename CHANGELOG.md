# Changelog

All notable changes to NeoTunes will be documented in this file.

## [1.0.0] - 2026-12-14

### Added
- **Multi-Platform Release Suite (Web, Android, iOS, Windows Desktop)**:
  - Added multi-version **Windows Desktop Studio** (`windows/`): Universal NSIS installers & Portable builds for Windows 10/11 (`x64`, `ia32`, `arm64`, Electron 35.7.5) and Windows 7 SP1 / 8 / 8.1 (`x64`, `ia32`, Electron 22.3.27) with System Tray, Taskbar ThumbBar controls, Jump List tasks, global media keys, transparent `titleBarOverlay`, and 2nd-Screen Lyrics Stage window.
  - Added native **Expo 57 / React Native Mobile App** (`NeoTunes/`) with foreground audio service, lock-screen seek scrubber, hybrid JioSaavn + InnerTube catalog search, Artist/Album/Playlist entity pages, and full-bleed Kinetic Lyrics Stage.
  - Added **Kinetic Lyrics Stage** (`Spotlight`, `Apple Sing`, `Poster Split`, `Glass Minimal`, `2nd Screen` BroadcastChannel sync) with artwork Instrumental Gap showcase, Bengali & Devanagari syllable weighting/glyphs, and zero-clipping Indic diacritic rendering.
  - Added SEO metadata routes (`/robots.txt`, `/sitemap.xml`), `/about` cross-platform download directory, real upload keystore SHA-256 fingerprint in `public/.well-known/assetlinks.json`, and GitHub Actions CI/Release workflows.
- **Liquid Glass & iOS-Inspired Fluid UI**: Artwork-reactive glass player surfaces, smooth Framer Motion transitions, and full mobile/desktop layout alignment across Home, Browse, Radio, Search, Library, Profile, and Settings.
- **Background & Lock-Screen Playback & Fast Streaming**:
  - Fast `/api/stream?mode=json` (`directSafe` 320kbps CDN) fast-path alongside same-origin HTTP Byte-Range proxy (`GET / HEAD /api/stream`, supporting `206 Partial Content` & `Accept-Ranges: bytes`).
  - Added native Android YouTube InnerTube audio resolver (`AudioDevicePlugin.resolveAudioStream`) and updated `NeoAudioGraph` to reuse already-unlocked decks seamlessly when `document.visibilityState === 'hidden'`.
  - Added Android `MediaPlaybackService` Foreground Service (`foregroundServiceType="mediaPlayback"`, `PARTIAL_WAKE_LOCK`, `ServiceCompat.startForeground`) and `MainActivity` `POST_NOTIFICATIONS` + WebView timer retention across screen lock.
  - Registered full OS `MediaSession` handlers (Play, Pause, Stop, Previous, Next, Seek) with `YouTubePlayer`.
- **Lyrics Transliteration & Sync**: Fixed line/word timestamp drift and added automatic English Romanization across non-Latin scripts.
- **Search & Queue Normalization**: Improved canonical track deduplication, real song/artist matching, and queue cleaning.
- **Google Play Store Readiness**: Added `/privacy`, `/terms` (including DMCA policy), `/delete-account`, `/licenses`, `/about`, `public/.well-known/assetlinks.json`, MIT `LICENSE`, and `docs/PLAY_STORE_CHECKLIST.md`.

### Fixed
- Resolved all Android Java deprecation and Lint warnings across `AudioDevicePlugin.java`, `MediaPlaybackService.java`, `MainActivity.java`, and `AndroidManifest.xml`.
- Added Amazon Bedrock Copilot circuit-breaker and error resilience fixes.

## [1.0.0-rc] - 2026-08-25

### Added
- **Audio Core & Background Playback**: Single `AudioEngine` / `MediaSession` source of truth with 3-second restart rule and Wrong-Song Protection.
- **Canonical Search Engine**: 10-tier ranking algorithm with provider abstraction.
- **Interactive Lyrics & Downloads**: Line-by-line synced lyrics and byte-accurate local storage.
- **Spatial Audio & DSP**: Dolby Atmos hardware detection guard and 8 Sound Signature presets.
- **Recommendation & Intelligence Engine**: Time-decayed user taste profiles, 20% novelty budget, and dynamic Smart Mixes.
- **NeoAssistant AI Layer**: Deterministic intent router and structured tool execution.
- **Social Platform**: Glassmorphism user profiles, follow requests, collaborative playlists, HTML-escaped comments, and deep links (`neotunes://track/<id>`).
- **Platform Engineering & DevOps**: Centralized feature flags (`featureFlags.ts`), Provider Registry, Health Diagnostics runner (`HealthCheck.ts`), and CI workflows.
