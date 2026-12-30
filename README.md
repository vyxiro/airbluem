# Airlume (formerly CineHole)

Hybrid web, mobile, and TV media streaming client & extension aggregator uniting **SkyStream JS**, **Nuvio JS**, **Stremio**, and **CloudStream (`.cs3`)** repositories — engineered for everything from **low-end 1 GB RAM Android TVs** to **high-end 4K HDR TVs**, phones, and **unsigned iOS IPAs**.

- **Web/API:** React 18 + TypeScript + Vite + Express (Node 22) + local WebAssembly worker
- **Native Releases (APK / Android TV / Unsigned IPA):** See [RELEASES.md](RELEASES.md) and [`.github/workflows/release.yml`](.github/workflows/release.yml)
- **Shared Repository Manifest:** [`native/airlume_repos.json`](native/airlume_repos.json)

## Disclaimer

> **Airlume does NOT host, upload, store, distribute, or publish any copyrighted or pirated media content.**
>
> Airlume is strictly a client interface and stream-service aggregator that queries independent third-party metadata APIs, community add-ons, and external streaming providers on the user's request. All video streams, metadata, and artwork originate from independent third-party hosts outside Airlume's control.

## Quick Start (Local)

```bash
npm install
npm run bootstrap   # Pre-installs SkyStream (incl. BDIX), Nuvio & Stremio (incl. Malayalam) catalogs
npm run build       # Compiles WASM core + TypeScript + Vite bundle
npm start
```

Open `http://localhost:4747` (`npm run dev` runs Vite HMR on `:5173` alongside the Express server on `:4747`).

## Key Features (v2.0)

- **Malayalam & South Indian Coverage:** Built-in **Malayalam Cinema Hub**, **Indian Regional Catalog**, **IndiaStreams**, **Sky-Universe** (`TJ-Plugins`, `MiraiExt`, `Hindmovie`), **BDIX Plugins**, **Einthusan**, plus native `.cs3` support in the Android/TV APK (**Phisher Repo**, **CNC Verse**, **CloudStream MegaRepo**, **Raghav Repo**).
- **TV Playback Quality Profiles:** Choose `TV 1080p / 4K High Quality`, `Auto (Balanced)`, or `Low-End TV / Data Saver` in **Settings** or inside the player HUD.
- **Cloudflare DoH (ISP Bypass):** Built-in DNS-over-HTTPS resolver with negative caching & circuit breaker for Jio / Airtel / Wi-Fi domain blocks.
- **Hybrid Packaging:** Option B Capacitor Lite APK/IPA (`capacitor.config.ts`) + Option A Native Flutter APK/TV APK/Unsigned IPA (`release.yml`).

## Docker Deployment

```bash
docker build -t airlume .
docker run -p 7860:7860 airlume
```

Health check: `GET /api/health`.
