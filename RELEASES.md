# AirBluem Native v5.5.0 — God-Speed Play, Instant First Stream & Multi-Provider Reliability

**🌐 Live Web App:** **[https://cinehole.onrender.com/home](https://cinehole.onrender.com/home)**

Every build in **v5.5.0** is **100% OUR native AirBluem Sakura Glass `#000000` OLED+LCD app** — **zero third-party SkyStream clone UI** — with **bundled `libmpv` + FFmpeg (`media_kit`)** for on-device **4K HDR, MKV, AC3, EAC3, DTS, HEVC/H.265, AV1 (`dav1d`), multi-audio switching, styled `libass` subtitles, and live subtitle delay sync**.

## Downloads

| Device | File | Size | Notes |
| --- | --- | ---: | --- |
| **Android Phones & 4K TVs (`arm64-v8a`)** | `airbluem-native-android-arm64-v5.5.0.apk` | ~31.4 MB | Native Flutter + bundled `libmpv`/FFmpeg |
| **Low-End Android TVs & Fire Sticks (`armeabi-v7a`)** | `airbluem-native-tv-armv7-v5.5.0.apk` | ~28.4 MB | Lean 32-bit Native Flutter + `libmpv` |
| **Android Universal (All Devices)** | `airbluem-native-android-universal-v5.5.0.apk` | ~93.1 MB | Multi-ABI Native Flutter + `libmpv` |
| **iPhone & iPad (Unsigned IPA)** | `airbluem-native-ios-unsigned-v5.5.0.ipa` | ~14.2 MB zipped / ~39 MB unpacked | All 23 native frameworks included *(AltStore / SideStore / TrollStore / Sideloadly)* |

## What's New in Native v5.5.0 (God-Speed Release)

- **12 Verified Streams for `Aavesham` in `1.4s` First Hit (`4.3s` Full Race)** — rebuilt `scoreTitleMatch()` to strip Indian/global release noise, codec/language/quality tags, and parenthetical years while preserving numeric titles (`1917`) and rejecting sequel mismatches (`Pushpa 2` vs `Pushpa`).
- **Decoupled Async Stream Probing & Dead-HTML Eviction** — scraper workers no longer block on `2.5s` `probeSingleStream()` calls; confirmed `4xx/5xx`/HTML challenge pages (like `spacemb.site` CF 403) are evicted from rescue fallbacks; stalling/dead scrapers (`netmirror`, `einthusan`) are demoted out of Wave 1.
- **Zero-Wait SSE & No Duplicate Races** — added `X-Accel-Buffering: no` + immediate `: connected` flush on live SSE endpoints, fixed `POST /api/streams/fast` body precedence, removed redundant double/triple retries on clean `total: 0` SSE in both Web and Native clients, and added `StreamController.onCancel` socket cleanup.
- **Unblocked Native Details & Binge Prewarming** — movies start stream discovery immediately in `initState()` (zero wait behind Wikipedia/cast fetches), series auto-resume the last-watched episode, `data_saver` uses a lean `16 MB` `libmpv` buffer, subtitle delay re-applies across mirror switches, and the next episode prewarms automatically at **85% progress**.
- **Isolated `cors=1` Web Direct Segments & Unified DoH** — `airbluemDnsLookup` wired across all outbound `undici` pools (`godSpeedEngine`, `nuvioEngine`, `skyJsEngine`, `posterProxy`, `proxy`); isolated `|native`, `|cors`, and `|proxy` RAM cache keys.
- **Hardened CI** — strict `flutter analyze` (removed `|| true`), Groovy + Kotlin DSL `build.gradle(.kts)` patching, and `actions/checkout@v5`.
