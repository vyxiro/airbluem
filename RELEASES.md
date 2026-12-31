# AirBluem Native v5.3.0 — Zero-Reset Seeking, Rich Episode Preview Cards & Complete Sakura Prism Icon

**🌐 Live Web App:** **[https://cinehole.onrender.com/home](https://cinehole.onrender.com/home)**

Every build in **v5.3.0** is **100% OUR native AirBluem Sakura Glass `#000000` OLED+LCD app** — **zero third-party SkyStream clone UI** — with **bundled `libmpv` + FFmpeg (`media_kit`)** for on-device **4K HDR, MKV, AC3, EAC3, DTS, HEVC/H.265, AV1 (`dav1d`), multi-audio switching, styled `libass` subtitles, and live subtitle delay sync**.

## Downloads

| Device | File | Size | Notes |
| --- | --- | ---: | --- |
| **Android Phones & 4K TVs (`arm64-v8a`)** | `airbluem-native-android-arm64-v5.3.0.apk` | ~31.4 MB | Native Flutter + bundled `libmpv`/FFmpeg |
| **Low-End Android TVs & Fire Sticks (`armeabi-v7a`)** | `airbluem-native-tv-armv7-v5.3.0.apk` | ~28.3 MB | Lean 32-bit Native Flutter + `libmpv` |
| **Android Universal (All Devices)** | `airbluem-native-android-universal-v5.3.0.apk` | ~93.0 MB | Multi-ABI Native Flutter + `libmpv` |
| **iPhone & iPad (Unsigned IPA)** | `airbluem-native-ios-unsigned-v5.3.0.ipa` | ~14.2 MB zipped / ~39 MB unpacked | All 23 native frameworks included *(AltStore / SideStore / TrollStore / Sideloadly)* |

## What's New in Native v5.3.0

- **Fixed Seek / Skip Reset & False Mirror Switching** — Slider scrubbing now previews smoothly locally and fires **one clean seek on release** (eliminates the 60/sec HTTP seek spam that caused transient errors, fake *"Switching to next mirror…"*, and restarts from `00:00`). Added debounced cumulative double-tap `±10s`, a `4s` post-seek error grace window, `_lastGoodPosSec` tracking + post-`duration` exact resume for HLS streams, and `libmpv` `demuxer-seekable-cache` + automatic HTTP `reconnect=1`.
- **Netflix / NetMirror-Grade Episode Preview Cards** — Horizontal **Season selector pills** (`✓ Season 1`, `Season 2`, …), **`↑↓` sort toggle**, crisp **16:9 thumbnail preview cards** (`138×82`, play circle overlay, inline episode spinner, **`LAST WATCHED`** badge, Sakura progress bar, and `Xm left`), plus `Show all X episodes` for long series.
- **Complete AirBluem Sakura Play Prism Icon Everywhere** — across all 15 iOS `AppIcon.appiconset` sizes, all 5 Android `mipmap-*` densities, and all Web/PWA/Capacitor PNGs.
- **Portrait & Landscape Playback + Glass Pill Dock** — seamless upright Portrait and full Landscape with one-tap **Rotate**, **Auto-Play Next Episode** (`5s` countdown), **Android TV D-pad** remote controls, **Dual Direct ⇄ Proxy Shield**, **SSE Live Servers** with multi-provider diversity, and **complete Settings controls**.
