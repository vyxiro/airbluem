# Airlume Releases & Sideloading Guide (Hybrid Edition)

Airlume ships **both** a lightweight **Capacitor Hybrid** build (Option B) and a **Native Flutter** build (Option A) from [release.yml](file:///e:/blackhole/.github/workflows/release.yml) so **every device** — from **1 GB RAM low-end Android TV sticks** to **high-end 4K HDR Smart TVs**, phones, and iOS — gets smooth playback.

---

## Which Download Should I Pick?

| Device | Recommended File | Why |
| --- | --- | --- |
| **High-End Android TV / Shield / Google TV 4K** | `airlume-tv-4k-arm64-v8a-vX.apk` | Native libVLC 4K HDR + AC3/EAC3/DTS + **CloudStream `.cs3`** (Phisher/CNC Verse/MegaRepo) + DoH |
| **Older / Budget 32-bit Android TV (1–2 GB RAM)** | `airlume-tv-lowend-armeabi-v7a-vX.apk` | Smaller 32-bit native binary with hardware decoding & `.cs3` support |
| **Ultra-Low-End Android TV Box (stutters on heavy apps)** | `airlume-lite-tv-universal-vX.apk` | Lightweight Capacitor WebView wrapper — set **Lite TV (720p)** profile in Settings |
| **Android Phone / Tablet (any)** | `airlume-android-universal-vX.apk` | Works across all Android ABIs |
| **iPhone / iPad (Unsigned Sideload)** | `airlume-ios-unsigned-vX.ipa` | Install via **AltStore**, **SideStore**, or **TrollStore** (uses SkyStream JS, Nuvio, Stremio, DoH & libVLC) |

---

## Sideloading Instructions

### Android TV / Fire TV / Google TV
1. Enable **Install from Unknown Sources** in TV Settings → Developer Options / Security.
2. Transfer the APK via **Send Files to TV** or **Downloader** app (or ADB: `adb install -r airlume-tv-4k-arm64-v8a-v2.0.0.apk`).
3. Launch **Airlume**, open **Settings**:
   - **High-end TV:** Select **TV 1080p / 4K High Quality**.
   - **Low-end TV:** Select **Low-End TV / Data Saver**.
   - **Jio / Airtel ISP blocks:** Enable **DNS-over-HTTPS (Cloudflare 1.1.1.1)**.

### iOS (Unsigned IPA)
1. Download `airlume-ios-unsigned-vX.ipa`.
2. Open **SideStore** / **AltStore** / **TrollStore** and import the IPA.
3. Trust the developer profile in **Settings → General → VPN & Device Management** (not required for TrollStore).

---

## Pre-Registered Repositories ([native/airlume_repos.json](file:///e:/blackhole/native/airlume_repos.json))

### CloudStream `.cs3` (Android & Android TV APK)
- **Phisher Repo** (`phisherrepo` / `864`) — Primary replacement for archived `bwyw0Mcv` / LikDev
- **CNC Verse** (`cncverse`) — Einthusan (Malayalam), Tamilian, Moviezwap, SunGo
- **CloudStream MegaRepo** (`megarepo`) — All-in-one community meta repo
- **Raghav Repo** (`raghav766`) — Indian regional, Bollywood, Hollywood & anime

### SkyStream Native JS (Web + Mobile + TV + iOS)
- **Sky-Universe** (`universe`) — Auto-imports `TJ-Plugins`, `MiraiExt`, `Hindmovie`, and `Stars`
- **Skystream-BDIX-Plugins**

### Stremio Malayalam & Indian Regional Catalogs (Web + Mobile + TV + iOS)
- **Malayalam Cinema Hub** (`org.malayalam.cinema.hub`)
- **Indian Regional Catalog** (`com.stremio.indianStreamCatalog`)
- **IndiaStreams** (`in.rdata.indiastreams`)
- Plus **Torrentio**, **MediaFusion**, **Comet**, and **Jackettio**
