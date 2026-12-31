<div align="center">
  <img src="public/crest.svg" alt="AirBluem Moonlit Torii Sakura Crest" width="168" height="168" />
  <br />
  <img src="public/wordmark.svg" alt="AirBluem" width="260" />
  <p><strong>Beyond NetMirror — Ultra-Fast Mobile, TV &amp; Web Streaming Client</strong></p>
  <p>
    <a href="https://cinehole.onrender.com/home">
      <img src="https://img.shields.io/badge/Live%20Web%20App-Open%20AirBluem-ff6b9d?style=for-the-badge" alt="Open Live Web App" />
    </a>
    <a href="https://github.com/vyxiro/airbluem/releases/latest">
      <img src="https://img.shields.io/badge/Release-v6.1.0-4ca8ff?style=for-the-badge" alt="Release v6.1.0" />
    </a>
    <img src="https://img.shields.io/badge/Android%20%26%20TV-APK-10b981?style=for-the-badge" alt="Android & TV APK" />
    <img src="https://img.shields.io/badge/iOS-Unsigned%20IPA-c084fc?style=for-the-badge" alt="iOS Unsigned IPA" />
  </p>
  <p>
    <a href="https://cinehole.onrender.com/home"><strong>🌐 Live Web App</strong></a> •
    <a href="#downloads">Downloads</a> •
    <a href="#features">Features</a> •
    <a href="#included-repositories">Repositories</a> •
    <a href="#custom-sakura-intro-video">Sakura Intro</a> •
    <a href="#local-development">Local Setup</a> •
    <a href="#disclaimer">Disclaimer</a>
  </p>
</div>

---

## Overview

**AirBluem** is a high-speed, zero-clutter streaming client &amp; extension aggregator built for **Android phones**, **low-end 1 GB RAM TV sticks**, **high-end 4K HDR Smart TVs**, **iOS (unsigned IPA)**, and **modern browsers**. It unifies four extension ecosystems behind a **NetMirror-inspired obsidian UI** accented in **Sakura Rose (`#ff6b9d`) → Sky Blue (`#4ca8ff`)** with an animated **Sakura tree &amp; falling petals SVG logo + splash intro**.

---

## Downloads

- **Live Web App:** **[https://cinehole.onrender.com/home](https://cinehole.onrender.com/home)**
- Automated **Native Flutter + `libmpv` 4K HDR** builds are published via [GitHub Actions](.github/workflows/native_release.yml) on every `v5*` tag push (Lite Capacitor fallback on `v4*`). Full sideloading instructions live in **[RELEASES.md](RELEASES.md)**.

| Device | Recommended Release File | Notes |
| --- | --- | --- |
| **Android Phones & 4K TVs (`arm64-v8a`)** | `airbluem-native-android-arm64-v6.1.0.apk` | Native Flutter + bundled `libmpv`/FFmpeg 4K HDR (~31.4 MB) |
| **Low-End Android TVs (`armeabi-v7a`)** | `airbluem-native-tv-armv7-v6.1.0.apk` | Lean 32-bit Native Flutter + `libmpv` (~28.4 MB) |
| **Android Universal (All Devices)** | `airbluem-native-android-universal-v6.1.0.apk` | Multi-ABI Native Flutter + `libmpv` (~93.1 MB) |
| **iPhone & iPad (Unsigned IPA)** | `airbluem-native-ios-unsigned-v6.1.0.ipa` | Native Flutter + bundled `libmpv`/FFmpeg (`~14.2 MB` zipped / `~39 MB` unpacked) *(AltStore / SideStore / TrollStore / Sideloadly)* |
| **Lite Capacitor Fallback (`v4.1.0`)** | `airbluem-android-tv-v4.1.0.apk` / `airbluem-ios-unsigned-v4.1.0.ipa` | Lightweight WebView wrapper ([v4.1.0 release](https://github.com/vyxiro/airbluem/releases/tag/v4.1.0)) |
| **Web Browser / PWA** | [cinehole.onrender.com/home](https://cinehole.onrender.com/home) | Zero install — instant access |

---

## Features

- **NetMirror-Level Obsidian UI/UX (Mobile + 10-Foot TV)**
  - **OTT Platform Switcher Strip** right below the Hero: *All · Netflix · Prime · Disney+ · Apple TV+ · Max · Hotstar+ · Malayalam · Anime*
  - **Ranked `Top 10 Today` Shelf** with giant outlined rank numbers
  - **Billboard Hero** with instant **`▶ Play Now`**, **`+ My List`**, and **`Info`** controls + pause-on-hover
  - **TV D-Pad Focus Rings** + desktop hover shelf scroll arrows + clean 5-tab mobile dock
- **Fast Play &amp; Zero-Buffering Engine**
  - Parallel SSE stream racing with per-mirror live probing &amp; RAM pre-warming (`+4` HLS segment lookahead)
  - Quality profiles: **`TV HD / 4K`**, **`Auto (Fast)`**, and **`Lite TV / Fast`** (caps ≤ 720p for 1 GB RAM sticks)
  - Automatic HLS `recoverMediaError()` / `startLoad()` stall recovery, `onCanPlay` spinner clearance, and a 1-tap **"Slow? Try Next Mirror"** button
  - Code-split Vite bundle (`~156 kB` main chunk, `43.7 kB` gzip) + local **WebAssembly (`airbluem_core.wasm`)** search worker
- **Multi-Audio, Subtitles &amp; Player Power Features**
  - Real embedded MPEG-TS / HLS audio track detection &amp; switching, `200%` Web Audio volume boost, subtitle sync offset (`±0.5s`), customizable font/color/opacity, **Auto-Play Next**, **Next Ep** button, PiP, lock screen, and IntroDB skip buttons
- **Built-In ISP Bypass (Cloudflare DoH)**
  - Toggle **Encrypted DNS** (*Cloudflare 1.1.1.1 / Google / Quad9 / AdGuard / Custom*) with negative caching and circuit-breaker fallback to bypass Jio / Airtel domain blocks
- **Cookie-Isolated Privacy**
  - Watch history, bookmarks, and preferences are stored privately per visitor (`airbluem_uid` cookie) — never shared across users

---

## Included Repositories

Full canonical manifest: **[`native/airbluem_repos.json`](native/airbluem_repos.json)**

| Ecosystem | Highlights |
| --- | --- |
| **CloudStream `.cs3` (Android &amp; TV APK)** | **Phisher Repo** (`phisherrepo` / `864`), **CNC Verse** (`cncverse`), **CloudStream MegaRepo** (`megarepo`), **Raghav Repo** (`raghav766`) *(replaces archived `bwyw0Mcv` / LikDev)* |
| **SkyStream JS (`75+` plugins)** | **Sky-Universe** (`universe` → `TJ-Plugins`, `MiraiExt`, `Hindmovie`, `Stars`), **Skystream-BDIX-Plugins**, Redowan, Kaleo, DropDrive |
| **Nuvio JS (`24` repos / `716+` scrapers)** | All-in-One-Nuvio, CB Providers, **Ray's Nuvio Plugins**, **Hindi-Nuvio**, Einthusan, 4KHDHub, Yoru, + 17 more |
| **Stremio Addons (`53` addons)** | **Streaming Catalogs (OTT Switcher)**, **IndiaStreams (Hotstar/SonyLIV/Zee5)**, **Malayalam Cinema Hub**, **Indian Regional Catalog**, Anime Kitsu, OpenSubtitles v3, Torrentio, MediaFusion, Comet, Jackettio |

---

## Custom Sakura Intro Video

AirBluem ships with a built-in GPU-accelerated **animated Sakura tree &amp; falling blossom petals SVG logo and splash intro** ([`AirBluemLogo.tsx`](src/components/AirBluemLogo.tsx)).  
To use your own custom video intro instead, simply place it at:

```text
public/intro.mp4
```

It will automatically play once per session on launch (with a **Skip** button) and gracefully fall back to the animated Sakura SVG intro if absent.

---

## Local Development

```bash
npm install
npm run bootstrap   # Pre-installs SkyStream (incl. BDIX), 24 Nuvio repos, and 53 Stremio addons
npm run build       # Compiles airbluem_core.wasm + TypeScript + code-split Vite bundle
npm start           # Starts Express API/Proxy + UI on http://localhost:4747
```

Run tests anytime with:

```bash
npm run test:api
```

### Docker Deployment

```bash
docker build -t airbluem .
docker run -p 7860:7860 airbluem
```

Health check endpoint: `GET /api/health`

---

## Disclaimer

> **AirBluem does NOT host, upload, store, distribute, or publish any copyrighted or pirated media content.**
>
> AirBluem is strictly a client interface and stream-service aggregator that mixes publicly indexed third-party metadata APIs, community add-ons, and external streaming providers on the user's request. All video streams, metadata, and artwork originate from independent third-party hosts outside AirBluem's control. Any copyright or DMCA takedown requests should be directed to the respective third-party hosting providers.
