# AirBluem Native v5.4.1 — Instant Quality/Mirror Switching (Zero Black Screen) + Fast Seeking

**🌐 Live Web App:** **[https://cinehole.onrender.com/home](https://cinehole.onrender.com/home)**

Every build in **v5.4.1** is **100% OUR native AirBluem Sakura Glass `#000000` OLED+LCD app** — **zero third-party SkyStream clone UI** — with **bundled `libmpv` + FFmpeg (`media_kit`)** for on-device **4K HDR, MKV, AC3, EAC3, DTS, HEVC/H.265, AV1 (`dav1d`), multi-audio switching, styled `libass` subtitles, and live subtitle delay sync**.

## Downloads

| Device | File | Size | Notes |
| --- | --- | ---: | --- |
| **Android Phones & 4K TVs (`arm64-v8a`)** | `airbluem-native-android-arm64-v5.4.1.apk` | ~31.4 MB | Native Flutter + bundled `libmpv`/FFmpeg |
| **Low-End Android TVs & Fire Sticks (`armeabi-v7a`)** | `airbluem-native-tv-armv7-v5.4.1.apk` | ~28.4 MB | Lean 32-bit Native Flutter + `libmpv` |
| **Android Universal (All Devices)** | `airbluem-native-android-universal-v5.4.1.apk` | ~93.1 MB | Multi-ABI Native Flutter + `libmpv` |
| **iPhone & iPad (Unsigned IPA)** | `airbluem-native-ios-unsigned-v5.4.1.ipa` | ~14.2 MB zipped / ~39 MB unpacked | All 23 native frameworks included *(AltStore / SideStore / TrollStore / Sideloadly)* |

## Fixed in v5.4.1
- **Zero Black Screen When Changing Quality or Mirror** — cleanly stops the active `VideoToolbox` / `MediaCodec` decoder before opening the new stream, resets `_duration = Duration.zero` so stall recovery works reliably, adds an `_openEpoch` race guard, removes the duplicate `start:` + post-`duration` seek collision, and shows a crisp `Switching to <quality>…` OSD while preserving your exact timestamp.

## What's New in Native v5.4.0

- **16.4× Faster Direct-CDN Seeking (`308 ms` vs `5,047 ms`)** — `/api/proxy?...&native=1` keeps verified open video segments (like `stormhive.top`) direct inside rewritten `.m3u8` playlists instead of funneling 6.4 MB chunks through Render's 512 MB CPU, with automatic full-proxy fallback if an ISP blocks the segment host.
- **Zero 27 MB Proxy Seek Amplification** — eliminated background `3 × 6.4 MB` HLS lookahead & `4 × 2 MB` sliding-block downloads on Range seek probes.
- **Hard-Locked Mirror Once Playing + Live Scrub Time Pill** — never auto-switches mirrors or restarts from `00:00` during mid-movie skips; if buffering persists `> 12s`, a manual **`Slow? Switch Mirror`** pill appears while keeping your exact timestamp. Added floating centered scrub time pill (`13:08`) and settled post-`duration` resume seeking.
- **Netflix / NetMirror Episode Preview Cards + `UPCOMING` Badges** — horizontal Season selector pills (`✓ Season 1`, `Season 2`, …), `↑↓` sort toggle, crisp 16:9 thumbnail cards with multi-source fallback artwork, **`LAST WATCHED`** & **`UPCOMING`** badges, runtime, Sakura progress bars, `Xm left`, and `Show all X episodes`.
- **Includes Everything From `v5.2–v5.3`:** Complete **AirBluem Sakura Play Prism** icon everywhere, Portrait & Landscape playback + glass pill dock + one-tap **Rotate**, **SSE Live Servers** (fixed `ERR_HTTP_HEADERS_SENT` & cooldown blackouts), **Auto-Play Next Episode** (`5s`), **Android TV D-pad** controls, **iOS Dynamic Island scrim**, and complete **Settings**.
