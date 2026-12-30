# AirBluem v3.9.0 — Native-Plugin Exact-UI iOS IPA & Android/TV APK

**🌐 Live Web App:** **[https://cinehole.onrender.com/home](https://cinehole.onrender.com/home)**

**AirBluem v3.5.0** delivers near-instant OTT app switching (`< 40 ms` cached + background prewarm + SWR), **12 real inline SVG app logos** (All Apps, Netflix, Prime Video, Disney+, Apple TV+, Max, Hotstar+, MUBI, Crunchyroll, IMDb Top, Fresh Hits, Anime), a dedicated **Browse by Language** pill right next to Search, hardened subtitle fetching with `Indflix` repo added, **Title + Year + IMDb** search with Zero-Buffer Fast Play first, and **Crisp 480p / Low-End TV clarity optimization**.

## Downloads

### Exact AirBluem / NetMirror UI (Recommended — Same UI Everywhere)

| Device | File |
| --- | --- |
| **Android Phone, Tablet & Low-End TV (Exact AirBluem UI + Native Plugins)** | `airbluem-lite-tv-universal-v3.9.0.apk` |
| **iPhone & iPad Unsigned IPA (Exact AirBluem UI + Native Plugins)** | `airbluem-exact-ui-ios-unsigned-v3.9.0.ipa` *(AltStore / SideStore / TrollStore / Sideloadly)* |

### Native Flutter Option A (`.cs3` CloudStream + `libVLC` 4K HDR + DoH)

| Device | File |
| --- | --- |
| **High-End 4K HDR Android TV / Shield / Google TV** | `airbluem-tv-4k-arm64-v8a-v3.9.0.apk` |
| **Budget / Older 32-bit Android TV (1–2 GB RAM)** | `airbluem-tv-lowend-armeabi-v7a-v3.9.0.apk` |
| **Android Phone / Tablet (Universal)** | `airbluem-android-universal-v3.9.0.apk` |
| **Android x86_64 Emulator / TV** | `airbluem-android-x86_64-v3.9.0.apk` |
| **iPhone / iPad Unsigned IPA (Native `.cs3` + `libVLC`)** | `airbluem-ios-unsigned-v3.9.0.ipa` *(AltStore / SideStore / TrollStore)* |

## What's New in v3.9.0

- **Native iOS & Android Capacitor 7 Plugins** wired into the Exact-UI IPA & APK via zero-bloat [`src/lib/nativeBridge.ts`](src/lib/nativeBridge.ts):
  - **Native Splash Screen** (`@capacitor/splash-screen@7.0.5`) — seamless `#050507` obsidian launch screen with smooth fade-out.
  - **Native Status Bar** (`@capacitor/status-bar@7.0.6`) — edge-to-edge dark obsidian bar, automatically hidden in fullscreen video.
  - **Native Keep Screen Awake** (`@capacitor-community/keep-awake@7.1.0`) — screen never dims/sleeps while watching video (with Web Wake Lock fallback).
  - **Native Screen Orientation Lock** (`@capacitor/screen-orientation@7.0.4`) — locks landscape in fullscreen playback and unlocks cleanly on exit.
  - **Native Haptics** (`@capacitor/haptics@7.0.5`) — crisp tactile feedback on Play, ±10s seek, OTT logo tap, Language switch & Fast Play.

## What's New in v3.8.0

- **Fixed Skip / Seek Resetting to `0:00`** — `tryFailoverOrRemux` now always preserves exact playback position (`switchResumeSecRef`), relative skips (`+10s`/`-10s`) read live `<video>.currentTime` directly, HLS calls `startLoad(clamped)` on seeks, and post-seek buffering gets a 12 s grace period.
- **True Best-Clarity Start From Frame 1** — HLS `auto`, `tv_hq`, and `data_saver` now immediately pick the highest-bitrate sharp rung (`1080p` / `4K` / `720p`) inside `MANIFEST_PARSED` instead of starting blurry at `240p/360p`!
- **Killed Player Clutter** — removed the `"Slow? Try Next Mirror"` popup button during buffering.
- **GitHub Link in Home Top Bar** — replaced the top Reload icon with a crisp GitHub button linking directly to `https://github.com/vyxiro/cinehole`.
- **Live Web App Link on GitHub** — added **[https://cinehole.onrender.com/home](https://cinehole.onrender.com/home)** prominently to `README.md` & `RELEASES.md`.

## What's New in v3.7.0

- **Fixed Home Language Persistence on Refresh** — selecting Malayalam (or any language) now survives full page refreshes AND the Refresh button reloads that active language/OTT feed instead of wiping it.
- **Fixed `View All` Modal Poster Loading** — posters inside `View All` now load eagerly above the dock with smooth flex scrolling.
- **100% Automatic Clarity Engine (Zero Manual Toggles)** — auto-detects low-end TVs/devices and live decoded resolution/bitrate, applies universal GPU clarity across iOS/Android/TV/Web (removed SVG filter URL that WebKit/TV WebViews ignored), and **automatically switches blurry `< 580p` or fake low-bitrate `1080p` streams to a sharper verified mirror**.
- **Clean YouTube / Netflix Quality Switcher** — unified Quality list merges adaptive HLS rungs **and** multi-quality mirrors per movie (`Auto`, `4K`, `1080p`, `720p`, `480p`) with zero clutter; Aspect Ratio & Servers live cleanly inside **More Options**.

## What's New in v3.6.0

- **True OG Quality Patch (TV + Phone + Website + APK + IPA)** — ranker now detects file-size bitrate starvation, boosts `REMUX / BluRay / AMZN / ATVP / DSNP / WEB-DL / DDP5.1 / Atmos` healthy-bitrate streams, and penalizes blurry fake-`1080p` (`<700MB`), `YIFY/YTS`, `CAM`, `HDTS`, and `PreDVD`.
- **Zero-CPU Hardware Sharpness Engine** — balanced inline SVG unsharp filter (`Off` · `OG Crisp` *(default)* · `Ultra Sharp`) inside Player **Quality** sheet works across TV, Phone, and Website with zero brightness shift and zero CPU bloat.
- **Honest Resolution & Bitrate Detector** — reads real decoded `videoWidth × videoHeight` + live HLS Mbps and surfaces a 1-tap **`Soft Stream — Switch to Sharper Mirror`** pill when a stream claims HD but looks soft/low-bitrate.
- **FFmpeg Lanczos + Unsharp Transcode** — applied across `tv_hq`, `auto`, and `data_saver` profiles.
- **Zero-Clutter Details & Player UI** — Details hero collapses the crowded server strip behind a clean **`Servers (N)`** button so anyone can hit **Play Now** instantly.

- **Instant OTT App Logo Switching** — server SWR cache + boot prewarm + client `localStorage` snapshot + progressive shelf rendering eliminates slow Netflix/Prime/Disney+/Apple TV+ clicks.
- **12 Real App Logos** — added **Crunchyroll**, **MUBI**, **IMDb Top**, and **Fresh Hits** alongside Netflix, Prime Video, Disney+, Apple TV+, Max, Hotstar+, Anime, and All Apps.
- **Home Top-Bar Language Picker (next to Search)** — regional languages moved off the OTT logo strip into a dedicated frosted-glass **Browse by Language** sheet (`Malayalam`, `Tamil`, `Telugu`, `Hindi`, `Kannada`, `Bengali`, `Marathi`, `Punjabi`, `Gujarati`, `English`, `Japanese`, `Korean`) that syncs Home, Search, and default Audio/Subtitles.
- **Subtitles for Every Movie + Missing Repo Added** — hardened `/api/addons/subtitles` (5 s per-addon timeout, 20-min cache, dedup, clean language names, preferred-language-first sorting), live loading/refresh inside Player **Audio & Subs**, optional **OpenSubtitles.com / SubDL / Wyzie** API keys in Settings, and added **`Indflix`** CloudStream `.cs3` repo.
- **Better Search (Title + Year + IMDb + Fast Play First)** — dedicated Year filter input & quick chips, regional language boost, IMDb ID badge on Top Match Zero-Buffer Fast Play hero card.
- **Crisp 480p & Low-End TV Clarity** — stream ranker now penalizes blurry `CAM`/`HDTS`/`360p` encodes and boosts clean `WEB-DL`/`BluRay`; HLS `data_saver` avoids blurry `240p/360p` starts; FFmpeg uses Lanczos scaling + CRF 22; new GPU-only **Crisp Picture Mode** toggle in Player & Settings.

## Included Repositories ([native/airbluem_repos.json](native/airbluem_repos.json))

- **CloudStream `.cs3` (5 repos):** Phisher Repo (`phisherrepo`), CNC Verse (`cncverse`), CloudStream MegaRepo (`megarepo`), Raghav Repo (`raghav766`), **Indflix (`indflix`)** *(replaces archived `bwyw0Mcv` / LikDev)*
- **SkyStream JS (75 extensions / 9 repos):** Sky-Universe (`universe`), Skystream-BDIX-Plugins, Redowan, Kaleo, DropDrive
- **Nuvio JS (737 scrapers / 24 repos):** All-in-One-Nuvio, CB Providers, Ray's Nuvio Plugins, Hindi-Nuvio, Einthusan, 4KHDHub, Yoru, + 17 more
- **Stremio (53 addons):** Upgraded 22-catalog Streaming Catalogs, IndiaStreams, Malayalam Cinema Hub, Indian Regional Catalog, Anime Kitsu, OpenSubtitles v3, TheSubtitleDB, SubSync, RosettaSubs, Torrentio, MediaFusion, Comet, Jackettio
