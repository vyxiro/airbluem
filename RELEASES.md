# AirBluem Native v6.0.0 — Beyond SkyStream & NetMirror Speed Edition

**🌐 Live Web App:** **[https://cinehole.onrender.com/home](https://cinehole.onrender.com/home)**

Every build in **v6.0.0** is **100% OUR native AirBluem Sakura Glass `#000000` OLED+LCD app** — **zero third-party SkyStream clone UI** — with **bundled `libmpv` + FFmpeg (`media_kit`)** for on-device **4K HDR, MKV, AC3, EAC3, DTS, HEVC/H.265, AV1 (`dav1d`), multi-audio switching, styled `libass` subtitles, and live subtitle delay sync**.

## Downloads

| Device | File | Size | Notes |
| --- | --- | ---: | --- |
| **Android Phones & 4K TVs (`arm64-v8a`)** | `airbluem-native-android-arm64-v6.0.0.apk` | ~31.4 MB | Native Flutter + bundled `libmpv`/FFmpeg |
| **Low-End Android TVs & Fire Sticks (`armeabi-v7a`)** | `airbluem-native-tv-armv7-v6.0.0.apk` | ~28.4 MB | Lean 32-bit Native Flutter + `libmpv` |
| **Android Universal (All Devices)** | `airbluem-native-android-universal-v6.0.0.apk` | ~93.1 MB | Multi-ABI Native Flutter + `libmpv` |
| **iPhone & iPad (Unsigned IPA)** | `airbluem-native-ios-unsigned-v6.0.0.ipa` | ~14.2 MB zipped / ~39 MB unpacked | All 23 native frameworks included *(AltStore / SideStore / TrollStore / Sideloadly)* |

## What's New in Native v6.0.0

- **`< 50 ms` Cold Home Launch (SWR Disk Snapshot)** — persists your Home dashboard locally so the app opens instantly while silently refreshing live catalogs in the background.
- **Splash Wake-Up Ping & Predictive Prewarm** — wakes the backend during the 1.9s Sakura splash animation and quietly prewarms **Continue Watching #1** + **Hero #1** once Home renders.
- **Low-End TV RAM Diet (`~60%` Less Poster Memory)** — `memCacheWidth: 360` downsampling on posters and profile-tuned `libmpv` fast-start (`cache-pause-wait=1`, `data_saver: 16 MB`, `auto: 64 MB`, `tv_hq: 96 MB`).
- **Instant In-Stream HLS Quality Switching (`< 100 ms`, Zero Black Frame)** — when a stream exposes multiple video resolutions, switch `480p / 720p / 1080p / 4K` right via `libmpv` track selection with **no stream reload**.
- **Persistent 15m Fresh / 2h Stale-While-Revalidate Server Cache & `vm.Script` Caching** — serves hot movies in `< 50 ms` across restarts while refreshing expiring CDN tokens quietly in the background, plus optional **`fly.toml`** Mumbai (`bom`) edge deployment blueprint (`~35 ms` India RTT, zero cold starts).
- **Everything From `v5.x` Included:** `Aavesham` / Indian release matching (`5/5` live SSE), `308–425 ms` seeking, zero blackscreen on mirror switches, complete **AirBluem Sakura Play Prism** icon, Portrait/Landscape glass pill dock + Rotate, Netflix-style Episode Preview Cards (`UPCOMING` + `LAST WATCHED`), Auto-Play Next (`5s` + 85% prewarm), TV D-pad controls, unified DoH, and full Settings.
