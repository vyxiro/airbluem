# AirBluem Native v5.2.0 — Portrait/Landscape Player, Auto-Failover, Live SSE Servers & Sakura Prism Icon

**🌐 Live Web App:** **[https://cinehole.onrender.com/home](https://cinehole.onrender.com/home)**

Every build in **v5.2.0** is **100% OUR native AirBluem Sakura Glass `#000000` OLED+LCD app** — **zero third-party SkyStream clone UI** — with **bundled `libmpv` + FFmpeg (`media_kit`)** for on-device **4K HDR, MKV, AC3, EAC3, DTS, HEVC/H.265, AV1 (`dav1d`), multi-audio switching, styled `libass` subtitles, and live subtitle delay sync**.

## Downloads

| Device | File | Typical Size | Notes |
| --- | --- | ---: | --- |
| **Android Phones & 4K TVs (`arm64-v8a`)** | `airbluem-native-android-arm64-v5.2.0.apk` | ~31.5 MB | Native Flutter + bundled `libmpv`/FFmpeg |
| **Low-End Android TVs & Fire Sticks (`armeabi-v7a`)** | `airbluem-native-tv-armv7-v5.2.0.apk` | ~28.4 MB | Lean 32-bit Native Flutter + `libmpv` |
| **Android Universal (All Devices)** | `airbluem-native-android-universal-v5.2.0.apk` | ~92.9 MB | Multi-ABI Native Flutter + `libmpv` |
| **iPhone & iPad (Unsigned IPA)** | `airbluem-native-ios-unsigned-v5.2.0.ipa` | ~14.4 MB zipped / ~39 MB unpacked | All 23 native frameworks included *(AltStore / SideStore / TrollStore / Sideloadly)* |

## What's New in Native v5.2.0

- **Complete AirBluem Sakura Play Prism Icon Everywhere** — replaced the Flutter default home-screen icon across all 15 iOS `AppIcon.appiconset` sizes, all 5 Android `mipmap-*` densities (including round/adaptive override removal), and all Web/PWA/Capacitor `public/` PNGs.
- **Portrait & Landscape Playback + Glass Pill Dock** — seamless upright Portrait and full Landscape cinema with a one-tap **Rotate** button, minimal floating pill controls (Play/Pause, time, expandable `<` menu, Lock, Rotate, Aspect/Fit), and **Default Player Orientation** setting (`Auto · Portrait · Landscape`).
- **Dual Direct ⇄ Proxy Shield & Silent Auto-Failover** — preserves both direct CDN and header-injected `/api/proxy` URLs (fixing `moon.goldenkite.top` & `.top`/`.sx` CDNs), adds a `10s` open-stall watchdog, and silently switches mirrors without raw signed URL errors.
- **Zero-Wait Live SSE Server Streaming & Provider Diversity** — streams verified mirrors live via `GET /api/streams/live` (`0 → 1 → 4 → 7` in `<1.2s`) with an `18s` budget, 5-min cache, fire-and-forget prewarm, multi-provider diversity caps, and `240p/320p` archive fallback demotion.
- **Auto-Play Next Episode & TV D-Pad Remote Controls** — `5s` `Up Next` countdown pill on episode completion, `Next Ep` quick button, and full D-pad/keyboard shortcuts (`Enter/Space`, `Left/Right ±10s`, `Up/Down`, `Back/Esc`).
- **iOS Dynamic Island Scrim & Full Episode Lists** — scroll-reactive translucent status-bar backing on `DetailsScreen` so trailers & episodes never bleed behind the iPhone clock, per-episode resume keys, inline episode spinners, and `Show all X episodes` toggle.
- **Complete Settings Parity** — added the missing **Detect Region Now** button, Default Playback Speed, Preferred Subtitle Language, Subtitle Color, Custom DoH URL, Backend Server URL + Reset, and saved Debrid API key forwarding.

## Sideloading Notes

- **iOS (Unsigned IPA):** Install with **AltStore**, **SideStore**, **TrollStore**, or **Sideloadly**.
- **Android / Android TV:** Enable *Install Unknown Apps* and sideload the APK matching your device (`arm64` for modern phones/4K boxes, `armv7` for 32-bit/low-end TVs, or `universal` if unsure).
- **Note on `.cs3` extensions:** Native `.cs3` Kotlin/DEX bytecode cannot execute directly inside Flutter/iOS without a separate Android JVM — use AirBluem's live backend race, custom Stremio addons, direct URL playback, or copyable `.cs3` repo links in Settings.
