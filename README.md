# AirBluem

**Beyond NetMirror** — Ultra-fast mobile, TV, and web streaming client & extension aggregator uniting **SkyStream JS**, **Nuvio JS (24 repos)**, **Stremio (53 addons)**, and **CloudStream (`.cs3`, 4 repos)** with an **animated Sakura blossom SVG logo & splash intro**, **OTT platform switcher**, **Top 10 ranked shelf**, **zero-buffer HLS recovery**, and **Cloudflare DoH** ISP bypass.

- **Releases (APK · Low-End TV · 4K TV · Unsigned IPA):** [RELEASES.md](RELEASES.md) · [release.yml](.github/workflows/release.yml)
- **Canonical Repo Manifest:** [native/airbluem_repos.json](native/airbluem_repos.json)
- **Custom Sakura Intro Video:** Place your video at `public/intro.mp4` (automatically plays on launch; falls back to the animated Sakura tree SVG intro).

## Disclaimer

> **AirBluem does NOT host, upload, store, distribute, or publish any copyrighted or pirated media content.** It strictly aggregates independent third-party metadata APIs, add-ons, and streaming services on user request.

## Local Quick Start

```bash
npm install
npm run bootstrap   # Syncs SkyStream (incl. BDIX), 24 Nuvio repos (incl. Ray's & Hindi-Nuvio), and 53 Stremio addons
npm run build       # Compiles WASM core + TypeScript + code-split Vite bundle
npm start
```
