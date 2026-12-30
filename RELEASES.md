# AirBluem v3.4.2 — Exact UI App & Unsigned IPA + Native TV & .cs3 Releases

**AirBluem** delivers **one fixed Sakura Glass UI** (`#050507` obsidian canvas, `#ff6b9d → #4ca8ff` accent, Liquid Glass floating dock, animated **A1 Moonlit Torii** sakura crest) with **official inline SVG OTT logos** (Netflix, Prime Video, Disney+, Apple TV+, Max, Hotstar+, Malayalam, Tamil, Telugu, Anime), **NetMirror instant-play UX** (no pre-play quality modal — **Audio & Subs** + **Quality / Speed / Servers** frosted glass bottom sheets inside the player), and **Zero-Buffer Fast Play** pinned first in Search.

## Downloads

### Exact AirBluem / NetMirror UI (Recommended — Same UI Everywhere)

| Device | File |
| --- | --- |
| **Android Phone, Tablet & Low-End TV (Exact AirBluem UI)** | `airbluem-lite-tv-universal-v3.4.2.apk` |
| **iPhone & iPad Unsigned IPA (Exact AirBluem UI)** | `airbluem-exact-ui-ios-unsigned-v3.4.2.ipa` *(AltStore / SideStore / TrollStore / Sideloadly)* |

> Both exact-UI builds load the live AirBluem backend (`https://cinehole.onrender.com`), so future UI & source updates arrive automatically without reinstalling.

### Native Flutter Option A (`.cs3` CloudStream + `libVLC` 4K HDR + DoH)

| Device | File |
| --- | --- |
| **High-End 4K HDR Android TV / Shield / Google TV** | `airbluem-tv-4k-arm64-v8a-v3.4.2.apk` |
| **Budget / Older 32-bit Android TV (1–2 GB RAM)** | `airbluem-tv-lowend-armeabi-v7a-v3.4.2.apk` |
| **Android Phone / Tablet (Universal)** | `airbluem-android-universal-v3.4.2.apk` |
| **Android x86_64 Emulator / TV** | `airbluem-android-x86_64-v3.4.2.apk` |
| **iPhone / iPad Unsigned IPA (Native `.cs3` + `libVLC`)** | `airbluem-ios-unsigned-v3.4.2.ipa` *(AltStore / SideStore / TrollStore)* |

## What's New in v3.4.2

- **Reliable Unsigned IPA Pipeline** — pinned Capacitor 7, CocoaPods/SPM auto-detection, single sequential macOS runner (`concurrency` guard + uploads Exact-UI IPA first, then Native `.cs3` + `libVLC` IPA) to prevent 15-minute macOS queue cancellations.
- **Exact AirBluem UI Unsigned IPA (`airbluem-exact-ui-ios-unsigned-v3.4.2.ipa`)** — full iOS Capacitor build with edge-to-edge notch/Dynamic Island safe areas, ATS HTTP streaming, PiP/background audio, portrait + landscape rotation, and AirBluem icon.
- **Official Home Screen OTT Logos** — crisp inline SVG brand marks for Netflix, Prime Video, Disney+, Apple TV+, Max, Hotstar+, Malayalam, Tamil, Telugu & Anime.
- **NetMirror Instant-Play UX** — no pre-play quality popup; Play starts immediately and Audio, Subtitles, Quality, Speed & Servers live inside frosted glass bottom sheets inside the player.
- **Search → Zero-Buffer Fast Play First** — Top Match hero card pre-warms in RAM with a prominent **Fast Play** action + 1-tap play button on result cards.
- **Fixed Sakura Glass UI** — multi-theme switcher removed.

## Custom Sakura Intro Video Slot

Drop your custom sakura tree falling-petals video at **`public/intro.mp4`** — `SakuraSplashIntro` plays it on launch (with **Skip** button & session gating) and falls back to the built-in animated **Sakura SVG intro** when absent.

## Included Repositories ([native/airbluem_repos.json](native/airbluem_repos.json))

- **CloudStream `.cs3` (Android / TV Option A APK):** Phisher Repo (`phisherrepo`), CNC Verse (`cncverse`), CloudStream MegaRepo (`megarepo`), Raghav Repo (`raghav766`) *(replaces archived `bwyw0Mcv` / LikDev)*
- **SkyStream JS (75 extensions / 9 repos):** Sky-Universe (`universe` → TJ-Plugins, MiraiExt, Hindmovie, Stars), Skystream-BDIX-Plugins, Redowan, Kaleo, DropDrive
- **Nuvio JS (737 scrapers / 24 repos):** All-in-One-Nuvio, CB Providers, **Ray's Nuvio Plugins**, **Hindi-Nuvio**, Einthusan, 4KHDHub, Yoru, + 17 more
- **Stremio (53 addons):** Streaming Catalogs (Netflix / Prime / Disney+ / Apple TV+ / Max), IndiaStreams (Hotstar/SonyLIV/Zee5), Malayalam Cinema Hub, Indian Regional Catalog, Anime Kitsu, OpenSubtitles v3, Torrentio, MediaFusion, Comet, Jackettio
