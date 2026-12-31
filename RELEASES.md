# AirBluem v4.0.0 — 100% Pure AirBluem Apps (Android, TV & Unsigned iOS IPA)

**🌐 Live Web App:** **[https://cinehole.onrender.com/home](https://cinehole.onrender.com/home)**

Every release file is now **100% OUR AirBluem app** — **zero third-party SkyStream clone UI anywhere**.

## Downloads

| Device | File | Notes |
| --- | --- | --- |
| **Android Phone, Tablet & TV** | `airbluem-android-tv-v4.0.0.apk` | 100% AirBluem UI + Leanback TV + D-pad + Native Capacitor 7 plugins |
| **iPhone & iPad (Unsigned IPA)** | `airbluem-ios-unsigned-v4.0.0.ipa` | 100% AirBluem UI + Native Capacitor 7 plugins *(AltStore / SideStore / TrollStore / Sideloadly)* |
| **Web Browser / PWA** | [cinehole.onrender.com/home](https://cinehole.onrender.com/home) | Instant zero-install access |

> **Why are the APK & IPA compact (~3–7 MB)?** Because all 75 SkyStream extensions, 737 Nuvio scrapers, 53 Stremio addons, FFmpeg transcoding, and subtitle aggregators run on our live backend — so your app stays fast, lightweight, and receives every bug fix & feature update automatically with **zero bloat** and **no reinstall needed**.

## What's Inside v4.0.0

- **Removed all third-party SkyStream clone builds** — `airbluem-ios-unsigned-v4.0.0.ipa` and `airbluem-android-tv-v4.0.0.apk` open straight into **OUR AirBluem Sakura Glass app**.
- **Native Capacitor 7 Plugins** ([`src/lib/nativeBridge.ts`](src/lib/nativeBridge.ts)):
  - Native **Splash Screen** (`#050507` obsidian fade-out)
  - Native **Status Bar** (dark edge-to-edge, auto-hides in fullscreen video)
  - Native **Keep Screen Awake** (screen never sleeps during video playback)
  - Native **Screen Orientation Lock** (landscape in fullscreen, unlocks on exit)
  - Native **Haptics** (crisp tactile feedback on Play, ±10s seek, OTT/Language switch & Fast Play)
- **True `6.8 Mbps` Crisp 1080p** — eliminated lying `127 KB` blurry `Castle/hscow.com` streams and heavy `12.4 MB/6s` 4K stalls; prioritizes real `Movy` / `MovieNerds` / `WEB-DL` / `BluRay` `1080p` automatically.
- **Fixed Netflix / OTT `"No verified fast stream"` 403 bug** — stable HMAC secret, silent cookie refresh, and automatic `POST /api/streams/fast` fallback.
- **Fixed Skip / Seek returning to `0:00`** — live clock relative skips + position preserved across failover.
- **12 Real Inline SVG OTT App Logos** + Home top-bar **Language Picker** next to Search (persists across refresh) + fixed **View All** eager posters + **YouTube/Netflix Quality Picker** + **GitHub link button**.
