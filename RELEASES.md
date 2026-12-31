# AirBluem Native v6.1.0 — Full SkyStream, CloudStream & Nuvio Repos + Live Multi-Provider Search

**🌐 Live Web App:** **[https://cinehole.onrender.com/home](https://cinehole.onrender.com/home)**

Every build in **v6.1.0** is **100% OUR native AirBluem Sakura Glass `#000000` OLED+LCD app** — **zero third-party SkyStream clone UI** — with **bundled `libmpv` + FFmpeg (`media_kit`)** for on-device **4K HDR, MKV, AC3, EAC3, DTS, HEVC/H.265, AV1 (`dav1d`), multi-audio switching, styled `libass` subtitles, and live subtitle delay sync**.

## Downloads

| Device | File | Size | Notes |
| --- | --- | ---: | --- |
| **Android Phones & 4K TVs (`arm64-v8a`)** | `airbluem-native-android-arm64-v6.1.0.apk` | ~31.4 MB | Native Flutter + bundled `libmpv`/FFmpeg |
| **Low-End Android TVs & Fire Sticks (`armeabi-v7a`)** | `airbluem-native-tv-armv7-v6.1.0.apk` | ~28.4 MB | Lean 32-bit Native Flutter + `libmpv` |
| **Android Universal (All Devices)** | `airbluem-native-android-universal-v6.1.0.apk` | ~93.1 MB | Multi-ABI Native Flutter + `libmpv` |
| **iPhone & iPad (Unsigned IPA)** | `airbluem-native-ios-unsigned-v6.1.0.ipa` | ~14.2 MB zipped / ~39 MB unpacked | All 23 native frameworks included *(AltStore / SideStore / TrollStore / Sideloadly)* |

## What's New in Native v6.1.0

- **Live Multi-Provider Search (`Castle TV`, `NetMirror`, `HDHub4u`, `MoviesDrive`, `IMDb`, `AniList`)** — Native `SearchScreen` now streams real-time provider shelves from `GET /api/search/live` with latency badges, working Year/Language filters, Top Match Fast-Play Hero, and automatic Cinemeta/Kitsu offline fallback.
- **All 23/23 Verified Repos Pre-Registered (`BOOTSTRAP_VERSION = 13`)**:
  - **7 SkyStream `.sky` repos:** `Sky-Universe Mega`, `Official`, `TJ-Plugins`, `MiraiExt`, `Hindmovie`, `BDIX`, and **`Turkish-SkyStream`**.
  - **12 CloudStream `.cs3` repos:** `Phisher`, `CNC Verse`, `MegaRepo`, `Raghav`, `Indflix`, `Hexated ML/TA`, **`CSX / Megix`**, **`Desi`**, **`AllForU`**, **`Redowan BDIX`**, **`Mamun015 BDIX`**, and **`CloudStream Master DB (40+)`**.
  - **24 Nuvio `.js` manifests:** incl. `All-in-One (66)`, `Yoruix (29)`, `Ray's (18)`, `Hindi-Nuvio (14)`, and **`Mo7AmMeD64 (8)`**.
- **3-Tab Extensions & Repositories Directory in Settings** — browse live installed counts (`SkyStream · Nuvio · CloudStream · Stremio`), active SkyStream plugin badges (incl. `Castle TV` & `NetMirror`), and 1-tap copy on every JSON URL.
- **Castle TV & NetMirror Always Prioritized in Search** while Turkish-only feeds stay demoted outside Turkish language searches so speed stays god-level.
- **Includes Everything From `v6.0.0`:** `< 50 ms` SWR cold Home launch, splash wake-up ping, predictive prewarming, `memCacheWidth: 360` low-end TV RAM diet, `198–310 ms` warm SWR server cache, instant in-stream HLS quality switching, `308–425 ms` seeking, complete Sakura Play Prism icon, Portrait/Landscape glass pill dock + Rotate, Netflix-style Episode Cards, Auto-Play Next, TV D-pad controls, and optional `fly.toml` (`bom`).
