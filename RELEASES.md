# AirBluem v4.1.0 — 4K OLED+LCD UI, Direct CDN Posters, IMDb Daily Top, State Priority & Subtitle Sync

**🌐 Live Web App:** **[https://cinehole.onrender.com/home](https://cinehole.onrender.com/home)**

Every release file is **100% OUR AirBluem app** — zero third-party SkyStream clone UI anywhere.

## Downloads

| Device | File | Notes |
| --- | --- | --- |
| **Android Phone, Tablet & TV** | `airbluem-android-tv-v4.1.0.apk` | 100% AirBluem UI + Leanback TV + D-pad + Native Capacitor 7 plugins + `#000000` OLED splash |
| **iPhone & iPad (Unsigned IPA)** | `airbluem-ios-unsigned-v4.1.0.ipa` | 100% AirBluem UI + Native Capacitor 7 plugins *(AltStore / SideStore / TrollStore / Sideloadly)* |
| **Web Browser / PWA** | [cinehole.onrender.com/home](https://cinehole.onrender.com/home) | Instant zero-install access |

## What's New in v4.1.0

- **Fixed Blank IMDb Daily Top 10 & App Top 10 Posters:**
  - Bypassed Render's throttled `/api/poster` proxy with direct high-res **`metahub.space` → `ratingposterdb.com` CDN** artwork in `MediaCard` and `TopTenPoster`.
  - Restored safe `.media-poster` default `opacity: 1` with smooth CSS decode fade-in.
- **Subtitle Fetching & Sync Overhaul:**
  - Migrated retired `RosettaSubs` to `https://rosettasubs.mwatney.com/manifest.json` (`v1.3.0`) and stripped legacy warning cues.
  - Added release-name & FPS matching (`WEBRip`/`BluRay`/`YTS`/`Top Pick`), gzip/Windows-1252 decoding, RAM-cached server-side **`?offset=`** shifting, FFmpeg remux offset locking, forced `track.mode = 'showing'`, and **`-2s / -0.5s / -0.1s / Reset / +0.1s / +0.5s / +2s`** sync controls.
- **IMDb Daily Top 10, Zero-Key Recommendations & Per-OTT App Systems:**
  - Added **`Trakt Daily Trending`** (`100` movies + `100` series daily) and fixed Rotten Tomatoes `rtfresh_movie` / `rtfresh_series`.
  - Every OTT logo click (`Netflix`, `Prime Video`, `Disney+`, `Apple TV+`, `Max`, `Hotstar+`, `MUBI`, `Crunchyroll`, `IMDb Top`, `Fresh Hits`, `Anime`) launches its own **`Top 10 Today on <App>`**, **Highest Rated (IMDb)**, **Fresh Releases**, and **Recommended For You** shelves.
- **IP Region + State-Level Prioritization:**
  - Auto-detects country & Indian state via edge headers / `ipwho.is` / `get.geojs.io` (24h cached, private) and surfaces **`Trending in <State> · <Language>`** (e.g. `Malayalam · Kerala`) below IMDb Daily Top 10 — editable manually under **Settings → Region & Recommendations**.
- **Rich Movie Info & Faster Real Servers:**
  - Zero-key Wikipedia + IMDb enricher adds real **plot synopsis, genres, language, country, screenplay, IMDb ID**, and **real cast portrait photos** in ~276ms.
  - Faster Wave 1/2 real-server scan (`3.6s` / `2.8s`) displaying real `quality` + `latencyMs` with zero fake servers.
  - Language-matched Netflix-style **`More Like This`** recommendations on every movie & series.
- **4K OLED + LCD Contrast & 60/120Hz Smoothness:**
  - True `#000000` OLED canvas + calibrated specular obsidian card elevation, crisp LCD text contrast, smooth poster fade, and capped `18px` mobile/TV dock blur.
- **Service Audit Cleanup:**
  - Added **`Hexated ML/TA`** CloudStream repo + official `skystream-plugins`.
  - Removed dead `Eclipsia`, `Kaleo`, and empty `PMW Stream Archive`; disabled `Comet | ElfHosted` (`403` publicly) by default.
