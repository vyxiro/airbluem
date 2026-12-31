# AirBluem Native v5.0.0 — True High-MB Native Apps (100% Our UI + Bundled `libmpv` / FFmpeg 4K HDR)

**🌐 Live Web App:** **[https://cinehole.onrender.com/home](https://cinehole.onrender.com/home)**

Every single app in **v5.0.0** is **100% OUR native AirBluem Sakura Glass `#000000` OLED+LCD app** — **ZERO third-party SkyStream clone UI** — with **real bundled `libmpv` + FFmpeg C libraries** directly inside the APK and IPA for on-device **4K HDR, MKV, AC3, EAC3, DTS, HEVC/H.265, multi-audio track switching, and live subtitle delay sync**.

## Downloads

| Device | File | Notes |
| --- | --- | --- |
| **Android Phones & 4K TVs (`arm64-v8a`)** | `airbluem-native-android-arm64-v5.0.0.apk` | Native Flutter + bundled `libmpv`/FFmpeg (~50–65 MB) |
| **Low-End Android TVs & Fire Sticks (`armeabi-v7a`)** | `airbluem-native-tv-armv7-v5.0.0.apk` | Native Flutter + bundled `libmpv`/FFmpeg (~45–60 MB) |
| **Android Universal (All Devices)** | `airbluem-native-android-universal-v5.0.0.apk` | Works on every phone, tablet & TV (~95–120 MB) |
| **iPhone & iPad (Unsigned IPA)** | `airbluem-native-ios-unsigned-v5.0.0.ipa` | Native Flutter + bundled `libmpv`/FFmpeg *(AltStore / SideStore / TrollStore / Sideloadly)* (~50–75 MB) |
| **Lite Web-Shell Apps (`v4.1.0`)** | [Releases v4.1.0](https://github.com/vyxiro/airbluem/releases/tag/v4.1.0) | Compact 2.5–7 MB Capacitor apps |

## What's Inside Native AirBluem v5.0.0

- **Real Bundled `libmpv` + FFmpeg 4K HDR Engine (`media_kit`)**
  - 64 MB RAM playback buffer, hardware decoding, **MKV / AC3 / EAC3 / DTS / H.265 / HLS / MP4** playback directly on device.
  - **In-player Audio Track switcher** (real embedded multi-audio tracks).
  - **Online Subtitles (`OpenSubtitles v3`, `RosettaSubs v1.3.0`, `TheSubtitleDB`) + Live `sub-delay` sync** (`-2s / -0.5s / -0.1s / Reset / +0.1s / +0.5s / +2s`).
  - Paste **any direct `.m3u8` / `.mp4` / `.mkv` URL** in Search to play natively.
- **Standalone On-Device Catalog & Info Engine** (works even when Render is sleeping!)
  - Direct **IMDb Daily Top 10** (Trakt live trending + Cinemeta), **OTT Platform Logos** (Netflix, Prime Video, Disney+, Apple TV+, Max, Hotstar+, MUBI, Crunchyroll, IMDb Top, Fresh Hits, Anime) — each with its own **Top 10 Today**, **Highest Rated (IMDb)**, **Fresh Releases**, and **Recommended For You**.
  - **IP Region + State-Level Priority** (`ipwho.is` → `get.geojs.io`, e.g. `Kerala, India → Malayalam`) with manual override in Settings.
  - **Direct Metahub → RPDB CDN posters** (never blank!).
  - **Wikipedia + IMDb enricher** for full plot synopsis, genres, language, country, screenplay, and **real cast portrait photos** + language-matched **`More Like This`**.
- **CloudStream `.cs3` Repository Directory & Custom Stremio Addon Manager** in Settings.
- **True `#000000` OLED+LCD Sakura Glass UI** with adaptive TV sidebar rail and mobile floating glass pill dock.
