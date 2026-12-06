# Changelog

All notable changes to NeoTunes will be documented in this file.

## [1.0.0] - 2026-12-06

### Added
- **Liquid Glass & iOS-Inspired Fluid UI**: Artwork-reactive glass player surfaces, smooth Framer Motion transitions, and full mobile/desktop layout alignment across Home, Browse, Radio, Search, Library, Profile, and Settings.
- **Background & Lock-Screen Playback Architecture**:
  - Added same-origin HTTP Range streaming proxy (`GET / HEAD /api/stream`) with `206 Partial Content` support and JioSaavn 320kbps AAC fallback.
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
