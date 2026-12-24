<div align="center">
  <img src="public/icon-192.png" alt="NeoTunes Icon" width="96" height="96" />
  <br />
  <img src="public/logo-horizontal.svg" alt="NeoTunes Logo" height="44" />
  <p><strong>"The Future Sounds Better"</strong> — Ad-free, open-source Hi-Res music streaming &amp; studio audio player for Web, PWA, Android, iOS, and Windows Desktop.</p>

  <p>
    <a href="https://neotunes.vercel.app/get"><img src="https://img.shields.io/badge/Get_NeoTunes-Android_%7C_Win_%7C_Web-FA586A?style=for-the-badge" alt="Get NeoTunes" /></a>
    <a href="https://neotunes.vercel.app"><img src="https://img.shields.io/badge/Live_App-neotunes.vercel.app-00D2FF?style=for-the-badge&logo=vercel&logoColor=white" alt="Live App" /></a>
    <a href="https://github.com/codgamerofficial/Neotunes/releases/latest"><img src="https://img.shields.io/badge/Release-v1.1.0_Latest-10B981?style=for-the-badge" alt="Latest Release v1.1.0" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-10B981?style=for-the-badge" alt="MIT License" /></a>
    <a href="https://github.com/codgamerofficial/Neotunes/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/codgamerofficial/Neotunes/ci.yml?branch=main&style=for-the-badge&label=CI" alt="CI Status" /></a>
    <img src="https://img.shields.io/badge/Android-Expo_57_%2B_Native_Service-3DDC84?style=for-the-badge&logo=android&logoColor=white" alt="Android Native" />
    <img src="https://img.shields.io/badge/Next.js-15_%2B_React_19-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js 15 & React 19" />
  </p>
</div>

---

## ✨ Overview

**NeoTunes** (`com.neotunes.app` / `com.neotunes.desktop`) is an open-source, zero-ad cross-platform music streaming studio built by **Saswata Dey (`codgamerofficial`) — NeoTunes Studio**. It spans:
- **Web Studio & PWA (`src/`)**: Next.js 15 + React 19 live web app with Dual-Deck AutoMix DSP, 10-band EQ + Tone Pad, Karaoke vocal cut, Live Jam rooms, and a synchronized 2nd-Screen Lyrics Stage.
- **Native Mobile (`NeoTunes/`)**: Expo 57 / React Native (`0.86`) Android & iOS app with foreground background audio, lock-screen media seek scrubber, hybrid multi-source search, and native full-bleed Kinetic Lyrics Stage.
- **Windows Desktop (`windows/`)**: Universal Electron desktop builds (`Win 10/11` `x64`/`ia32`/`arm64` via Electron 35 + `Win 7/8/8.1` `x64`/`ia32` via Electron 22) featuring system tray controls, Windows Taskbar ThumbBar, global media keys, Jump List tasks, transparent `titleBarOverlay`, and dedicated 2nd-screen Lyrics Stage window.

Direct Download Hub: **[https://neotunes.vercel.app/get](https://neotunes.vercel.app/get)**
Live Web App: **[https://neotunes.vercel.app](https://neotunes.vercel.app)**
Official Releases: **[GitHub Releases (`v1.1.0` Latest)](https://github.com/codgamerofficial/Neotunes/releases/latest)**

---

## 🔥 Core Features

- **Apple Liquid Glass & Adaptive Fluid UI**
  - Spring-driven Framer Motion transitions, artwork-reactive glass player surfaces, responsive desktop rail & mobile bottom dock, plus dedicated **Player**, **Lyrics**, **Queue**, **EQ/DSP**, and **Devices** views.
- **NeoCore Multi-Engine Audio & Screen-Off Background Playback (`NeoAudioGraph`)**
  - Real-time 10-band Parametric EQ + interactive Tone Pad, 2D Spatial Soundstage crossfeed, Karaoke mid-channel vocal suppression, dynamics compressor/limiter, BPM/Camelot **DJ AutoMix** & crossfade, and live FFT spectrum analyzer (`src/services/neocore/audioGraph.ts`).
  - **Background & Lock-Screen Persistence**:
    - Same-origin HTTP Byte-Range audio proxy (`GET / HEAD /api/stream`, supporting `206 Partial Content` & `Accept-Ranges: bytes`) with JioSaavn 320kbps AAC fallback so mobile browsers keep playing on screen lock.
    - OS lock-screen & notification media controls via `MediaSessionController` (`src/player/MediaSession.ts`).
    - Native Android `AudioDevicePlugin.resolveAudioStream` (on-device InnerTube resolution) + `MediaPlaybackService` Foreground Service (`foregroundServiceType="mediaPlayback"` & `PARTIAL_WAKE_LOCK`) in `android/` so Android APK playback continues cleanly when the screen turns off.
- **Synchronized & Romanized Lyrics (`BiniLyrics`)**
  - Line-synced and word-level timestamps (`/api/lyrics`) with automatic **English Romanization** (transliteration of Hindi, Bengali, Punjabi, Tamil, Telugu, and other scripts) plus translation toggle (`/api/lyrics/translate`).
- **Real Multi-Source Search, Browse & Spotify Import**
  - Unified, normalized, deduplicated search across Songs, Artists, Albums, and Playlists with language & mood filters (`/api/search`, `/api/search/suggestions`).
  - YouTube Music discovery shelves, artist/album pages, and Radio (`/api/ytmusic`, `/api/recommendations`).
  - Direct **Spotify Playlist / Album / Artist importer** (`/spotify`, `/api/spotify/*`).
- **Neo AI Music Copilot (`/ai/copilot`)**
  - Natural-language music assistant powered by **Amazon Bedrock** (`/api/neo/*`, `/api/ai/*`) to play tracks, build mood playlists, inspect queues, and query active audio routes.
- **Personal Vault, Offline Storage & Jam Rooms**
  - Upload personal tracks to private Supabase Storage (`cloud_songs` via `/api/cloud`), import local `.flac` / `.mp3` / `.wav` files, manage Downloads (`/downloads`), configure lossless HTTP addons (`/addons`), and listen with friends in Jam rooms (`/jam`).
- **Play Store Ready & Privacy-First Compliance**
  - Zero third-party ads or ad tracking SDKs, Private Session mode, and dedicated built-in legal routes: `/privacy`, `/terms` (including DMCA policy), `/delete-account`, `/licenses`, `/help`, and `/about`.

---

## 🛠️ Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Framework & UI** | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Framer Motion, Lucide Icons |
| **State & Data** | Zustand (`playback-store`, `settings-store`, `addons-store`), TanStack React Query, IndexedDB (`idb`) |
| **Audio & DSP** | Web Audio API (`NeoAudioGraph`), HTML5 Range Audio, `MediaSession` API, `youtubei.js` |
| **Backend & Cache** | Next.js Route Handlers (Node Runtime), Supabase (Auth, PostgreSQL, Storage), Upstash Redis |
| **AI Intelligence** | Amazon Bedrock (`@aws-sdk/client-bedrock-runtime`) |
| **Mobile / Android** | Capacitor 8 (`@capacitor/android`, `@capacitor/core`), Java 17, Gradle 8.14, Android API 24–35 |
| **Testing & CI** | Vitest, ESLint, GitHub Actions (`.github/workflows/ci.yml`) |

---

## 📁 Repository Structure

```text
├── .github/
│   ├── ISSUE_TEMPLATE/             # Bug report & feature request templates
│   ├── pull_request_template.md    # Standard PR checklist
│   └── workflows/
│       ├── ci.yml                  # CI verification (Web, Mobile TS, Windows syntax)
│       └── release.yml             # Automated Win7–11 tagged GitHub Releases
├── NeoTunes/                       # Native Expo 57 / React Native Mobile App (Android & iOS)
│   └── src/                        # Tabs, Player, Search, Entity screens & Mobile Kinetic Lyrics
├── windows/                        # Electron Multi-Version Desktop Studio (Win 7–11, x64/ia32/arm64)
│   ├── main.js                     # System Tray, ThumbBar, Jump List, 2nd Screen Stage, WCO overlay
│   └── preload.js                  # IPC bridge & caption overlay insets
├── android/                        # Capacitor 8 Android wrapper project (com.neotunes.app)
│   └── app/src/main/
│       ├── AndroidManifest.xml     # Foreground media playback, wake lock & notification permissions
│       └── java/com/neotunes/app/
│           ├── AudioDevicePlugin.java     # Bluetooth/USB/Wired routing, AudioFocus & native stream resolver
│           ├── MainActivity.java          # BridgeActivity setup, POST_NOTIFICATIONS & screen-lock timer guard
│           └── MediaPlaybackService.java  # Foreground service + PARTIAL_WAKE_LOCK notification
├── docs/                           # Architecture, Audio Engine, Search, Lyrics, SDK & Play Store docs
├── public/                         # Brand logos, icons, PWA manifest & Digital Asset Links
├── scripts/
│   └── db-init.js                  # PostgreSQL schema initializer
├── supabase/
│   └── setup.sql                   # Tables, triggers, pg_trgm indexes & RLS policies
├── src/
│   ├── app/                        # App Router pages & /api/* Route Handlers
│   ├── components/                 # Adaptive Layout, MiniPlayer, Fullscreen Player, YouTubePlayer, Search UI
│   ├── lib/                        # Search normalization, Supabase clients, PostgreSQL helpers
│   ├── player/                     # AudioEngine & OS MediaSessionController
│   ├── providers/                  # Theme & React Query providers
│   ├── services/                   # NeoCore DSP/AutoMix, InnerTube, Lyrics, Metadata, Device routing
│   ├── store/                      # Zustand global stores
│   └── types/                      # Canonical TypeScript interfaces
├── capacitor.config.json           # Capacitor mobile bridge & allowNavigation config
├── docker-compose.yml              # Local PostgreSQL & Redis containers
└── vitest.config.ts                # Vitest unit/integration test configuration
```

---

## 🚀 Local Setup & Development

### 1. Prerequisites
- **Node.js 20+** (Node 22/24 recommended)
- **PostgreSQL & Redis** (optional for Guest Mode; or start local containers via `docker-compose up -d`)
- **Java 17+ / Android SDK (API 35)** *(only needed for building Android APK/AAB)*

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local` and fill in your credentials:
```bash
cp .env.example .env.local
```

### 3. Install Dependencies & Initialize DB
```bash
npm install
# Optional if database is configured:
npm run db:init
```

### 4. Run Development Server
```bash
npm run dev
```
Open **[http://localhost:3002](http://localhost:3002)** in your browser.

### 5. Quality Verification (Tests, Lint, Typecheck & Build)
```bash
# TypeScript verification
npx tsc --noEmit --incremental false

# ESLint check
npm run lint

# Run Vitest test suite (on Windows, prefer single-worker mode for deterministic runs)
npx vitest run --no-file-parallelism

# Production Next.js build
npm run build
```

---

## 📱 Building Android (APK / Play Store AAB), iOS & Windows Desktop

### Native Mobile (`NeoTunes/` — Android & iOS via Expo SDK 57)
```powershell
# Start Metro dev server (Expo Go / Dev Client)
npm run mobile

# Build signed Android APK (direct sideloading)
cd NeoTunes/android
.\gradlew.bat assembleRelease --no-daemon
# Output: NeoTunes/android/app/build/outputs/apk/release/app-release.apk

# Build signed Android App Bundle (Google Play Console)
.\gradlew.bat bundleRelease --no-daemon
# Output: NeoTunes/android/app/build/outputs/bundle/release/app-release.aab

# Verify Mobile TypeScript & Lint
npm --prefix NeoTunes exec tsc -- --noEmit
npm --prefix NeoTunes run lint
```

### Windows Desktop Studio (`windows/` — Windows 7 SP1 through Windows 11)
```powershell
# Launch Windows Desktop app in dev
npm run windows

# Build all Windows Universal Setup (.exe) & Portable executables (Win 10/11 + Win 7/8/8.1)
npm run windows:build
# Outputs:
#   windows/dist/NeoTunes-Setup-1.0.0-Win10-11-Universal.exe (x64, ia32, arm64)
#   windows/dist/NeoTunes-Portable-1.0.0-Win10-11.exe
#   windows/dist-legacy/NeoTunes-Setup-1.0.0-Win7-8-Universal.exe (x64, ia32)
#   windows/dist-legacy/NeoTunes-Portable-1.0.0-Win7-8.exe
```

> See [docs/PLAY_STORE_CHECKLIST.md](docs/PLAY_STORE_CHECKLIST.md) and [docs/android-background-playback.md](docs/android-background-playback.md) for signing, Digital Asset Links (`public/.well-known/assetlinks.json`), and Play Console submission instructions.

---

## 🌐 API Routes Overview

| Category | Endpoints |
| :--- | :--- |
| **Streaming & Audio** | `GET / HEAD /api/stream?videoId=&title=&artist=`, `GET /api/addons/builtin-lossless/[[...slug]]` |
| **Search & Discovery** | `GET /api/search?q=`, `GET /api/search/suggestions?q=`, `GET /api/ytmusic`, `GET /api/youtube/search`, `GET /api/recommendations` |
| **Lyrics** | `GET /api/lyrics`, `POST /api/lyrics/translate` |
| **Spotify Import** | `GET /api/spotify/search`, `GET /api/spotify/albums/[id]`, `GET /api/spotify/artists/[id]`, `POST /api/spotify/import` |
| **Library & User Data** | `GET/POST /api/playlists`, `GET/PATCH/DELETE /api/playlists/[id]`, `GET/POST/DELETE /api/liked`, `GET/POST /api/history`, `GET /api/user/stats`, `POST /api/account/delete` |
| **Cloud Locker & Social** | `GET/POST /api/cloud`, `GET /api/cloud/resolve?filePath=`, `GET/POST /api/jam`, `GET/POST /api/addon` |
| **Neo AI Copilot** | `POST /api/neo/chat`, `POST /api/neo/stream`, `POST /api/neo/execute-action`, `GET /api/neo/health`, `POST /api/ai/copilot`, `POST /api/ai/neo-assistant`, `GET /api/ai/recommend` |

---

## 📚 Additional Documentation

- [Architecture Overview](docs/architecture.md)
- [Audio Engine & DSP](docs/audio-engine.md)
- [Android Background Playback](docs/android-background-playback.md)
- [Search Engine Ranking](docs/search.md)
- [Synced & Romanized Lyrics](docs/lyrics.md)
- [Google Play Store Checklist](docs/PLAY_STORE_CHECKLIST.md)
- [Development Guide](docs/development.md)

---

## 🤝 Contributing, Security & Legal

- **Brand & Package:** NeoTunes Studio (`com.neotunes.app`)
- **Maintainer:** Saswata Dey ([`@codgamerofficial`](https://github.com/codgamerofficial)) — `support@neotunes.app`
- **License:** [MIT License](LICENSE) — Copyright © 2026 Saswata Dey (`codgamerofficial`)
- **Community Guidelines:** [Contributing Guide](CONTRIBUTING.md) • [Code of Conduct](CODE_OF_CONDUCT.md) • [Security Policy](SECURITY.md) • [Changelog](CHANGELOG.md) • [Roadmap](ROADMAP.md)
- **Built-In Compliance Pages:** `/privacy` • `/terms` • `/delete-account` • `/licenses` • `/about`
