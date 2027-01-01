import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import dns from 'node:dns';

// Prefer IPv4 on cloud hosts like Render where unreachable IPv6 causes 4-8s TLS/DNS stalls
try {
  dns.setDefaultResultOrder('ipv4first');
} catch {
  // ignore on older Node
}

process.on('uncaughtException', (err) => {
  console.error('[AirBluem] Uncaught exception kept alive:', err?.message || err);
});
process.on('unhandledRejection', (err) => {
  console.error('[AirBluem] Unhandled rejection kept alive:', err?.message || err);
});
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  ROOT_DIR,
  CLOUDSTREAM_REPOS,
  PREINSTALLED_SKY_REPOS,
  ARCHIVED_REPO_REDIRECTS,
  loadState,
  updateState,
  deletePluginScript,
  writeNuvioScript,
  deleteNuvioScript,
  ensureUserProfileId,
  loadUserProfile,
  updateUserProfile,
  parseCookieHeader,
} from './storage.mjs';
import { applyDohSettings, getDohStatus, resolveHostViaDoh } from './dohResolver.mjs';
import {
  handleMediaProxy,
  handleSubtitleVtt,
  getInlineM3u8,
  getProxyCacheStats,
  isAllowedPublicUrl,
  prewarmStreamUrl,
  resolveMagicStreamUrl,
} from './proxy.mjs';
import { handlePosterProxy } from './posterProxy.mjs';
import {
  invokeSkyPlugin,
  installSkyPackage,
  resolveRepoUrl,
  getExtensionLogs,
  clearExtensionLogs,
  pushExtLog,
} from './skyJsEngine.mjs';
import { runNuvioScraper } from './nuvioEngine.mjs';
import { ensureAllLibrariesBootstrapped } from './bootstrap.mjs';
import {
  getAllProviderMetrics,
  runFastSearchEngine,
  runFastStreamsEngine,
  runSearchHealthCheck,
  runSmartHomeShelves,
  warmOnBoot,
} from './godSpeedEngine.mjs';
import {
  cleanupOrphanedVlcCache,
  closeVlcSession,
  handleVlcAssetRequest,
  inspectMediaStream,
  startVlcRemuxSession,
} from './vlcEngine.mjs';

const DEFAULT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const app = express();
app.use(cors());
app.use(express.json({ limit: '4mb' }));

// Simple in-memory TTL cache for external metadata endpoints
const apiCache = new Map();
function getCached(key) {
  const entry = apiCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expires) {
    apiCache.delete(key);
    return null;
  }
  return entry.value;
}
function setCached(key, value, ttlMs) {
  if (apiCache.size > 300) {
    const oldest = apiCache.keys().next().value;
    apiCache.delete(oldest);
  }
  apiCache.set(key, { value, expires: Date.now() + ttlMs });
}

// ── First-Visit Human / Bot Protection Gate & Health ─────────────────────────

// Stable HMAC secret across Render restarts/deploys so user cookies never break mid-session!
const BOT_HMAC_SECRET =
  process.env.BOT_SECRET ||
  process.env.RENDER_SERVICE_ID ||
  process.env.RENDER_EXTERNAL_HOSTNAME ||
  'airbluem-public-hmac-v3-stable';

function signToken(payload) {
  return crypto.createHmac('sha256', BOT_HMAC_SECRET).update(payload).digest('hex').slice(0, 24);
}

function hasValidHumanCookie(req) {
  const cookies = parseCookieHeader(req?.headers?.cookie);
  const val = String(cookies.airbluem_human || cookies.cinehole_human || '');
  const parts = val.split('.');
  if (parts.length !== 2) return false;
  return signToken(parts[0]) === parts[1];
}

function requireHumanOnPublicCloud(req, res, next) {
  if (!process.env.RENDER) return next();
  if (hasValidHumanCookie(req)) return next();
  const sfs = String(req.headers['sec-fetch-site'] || '');
  if (sfs === 'same-origin') return next();
  const host = String(req.headers.host || '').toLowerCase();
  const referer = String(req.headers.referer || '').toLowerCase();
  const origin = String(req.headers.origin || '').toLowerCase();
  if (host && (referer.includes(host) || origin.includes(host))) return next();
  // Allow native AirBluem apps (iOS / Android / TV) and Capacitor/WKWebView EventSource SSE streams
  const clientHeader = String(req.headers['x-airbluem-client'] || '').toLowerCase();
  const ua = String(req.headers['user-agent'] || '');
  const accept = String(req.headers.accept || '');
  if (accept.includes('text/event-stream') && (clientHeader === 'native' || /Mozilla\/5\.0|AppleWebKit|Chrome\/|Safari\/|AirBluem\//i.test(ua))) return next();
  res.status(403).json({ error: 'Browser verification required' });
}

app.get('/api/bot-challenge', (_req, res) => {
  const a = 3 + Math.floor(Math.random() * 14);
  const b = 2 + Math.floor(Math.random() * 12);
  const ts = String(Date.now());
  const sig = signToken(`${ts}:${a}:${b}`);
  res.json({ a, b, ts, sig });
});

app.post('/api/verify-human', (req, res) => {
  const { a, b, ts, sig, answer } = req.body || {};
  const ua = String(req.headers['user-agent'] || '');
  if (!ua || ua.length < 10) {
    res.status(403).json({ ok: false, error: 'Browser check failed' });
    return;
  }
  const expectedSig = signToken(`${ts}:${a}:${b}`);
  if (sig !== expectedSig || Number(answer) !== Number(a) + Number(b)) {
    res.status(403).json({ ok: false, error: 'Verification failed' });
    return;
  }
  const nonce = crypto.randomBytes(8).toString('hex');
  const cookieVal = `${nonce}.${signToken(nonce)}`;
  ensureUserProfileId(req, res);
  res.append('Set-Cookie', `airbluem_human=${cookieVal}; Path=/; Max-Age=2592000; SameSite=Lax`);
  res.json({ ok: true, humanVerified: true });
});

app.get('/api/health', (_, res) => {
  res.json({
    ok: true,
    app: 'AirBluem',
    version: '3.0.0',
    doh: getDohStatus().status,
    cloudstreamReposCount: CLOUDSTREAM_REPOS.length,
  });
});

// Lightweight in-memory rate limiter for heavy/sensitive endpoints
const rateBuckets = new Map();
function rateLimit(maxPerMin) {
  return (req, res, next) => {
    const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'anon').split(',')[0].trim();
    const key = `${req.path}|${ip}`;
    const now = Date.now();
    let b = rateBuckets.get(key);
    if (!b || now - b.start > 60_000) {
      b = { start: now, count: 0 };
      if (rateBuckets.size > 2000) rateBuckets.clear();
      rateBuckets.set(key, b);
    }
    b.count += 1;
    if (b.count > maxPerMin) {
      res.status(429).json({ error: 'Too many requests, please wait a moment' });
      return;
    }
    next();
  };
}

function isLocalAdminRequest(req) {
  if (process.env.ALLOW_GLOBAL_MUTATIONS === '1') return true;
  if (process.env.RENDER) return false;
  const host = String(req.headers.host || '').toLowerCase();
  const remote = String(req.socket?.remoteAddress || '');
  return (
    (host.startsWith('localhost') || host.startsWith('127.0.0.1')) &&
    (remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1')
  );
}

app.get('/api/cloudstream/repos', (_, res) => {
  res.json({
    repos: CLOUDSTREAM_REPOS,
    archivedRedirects: ARCHIVED_REPO_REDIRECTS,
    note: 'CloudStream (.cs3) plugins are Android/Kotlin DEX bytecode and execute natively in the AirBluem Android / Android TV APK via cs3_engine. On Web/iOS, AirBluem uses SkyStream JS, Nuvio JS, and Stremio addons.',
  });
});

app.get('/api/doh/status', (_, res) => {
  res.json(getDohStatus());
});

app.post('/api/doh/test', rateLimit(20), async (req, res) => {
  const host = String(req.body?.hostname || 'raw.githubusercontent.com').trim();
  const t0 = Date.now();
  const ip = await resolveHostViaDoh(host);
  res.json({ ok: Boolean(ip), hostname: host, ip, latencyMs: Date.now() - t0, ...getDohStatus() });
});

function buildClientStatePayload(globalState, profile, req) {
  const mergedSettings = { ...(globalState.settings || {}), ...(profile.settings || {}) };
  // Never expose server-configured API keys or passwords to browsers
  const hasTmdbKey = Boolean(mergedSettings.tmdbApiKey || process.env.TMDB_API_KEY);
  const hasOpenSubtitlesKey = Boolean(mergedSettings.openSubtitlesApiKey);
  const hasSubdlKey = Boolean(mergedSettings.subdlApiKey);
  const hasWyzieKey = Boolean(mergedSettings.wyzieApiKey);
  const hasDebridKey = Boolean(mergedSettings.debridApiKey);
  const safeSettings = {
    ...mergedSettings,
    tmdbApiKey: '',
    openSubtitlesApiKey: '',
    openSubtitlesPassword: '',
    subdlApiKey: '',
    wyzieApiKey: '',
    debridApiKey: '',
    hasTmdbKey,
    hasOpenSubtitlesKey,
    hasSubdlKey,
    hasWyzieKey,
    hasDebridKey,
  };
  return {
    humanVerified: hasValidHumanCookie(req),
    addons: (globalState.addons || []).map((a) => ({
      id: a.id,
      name: a.name,
      version: a.version || '1.0.0',
      description: a.description,
      manifestUrl: a.manifestUrl,
      types: a.types,
      resources: a.resources,
      catalogs: a.catalogs,
      enabled: a.enabled,
    })),
    extensions: (globalState.extensions || []).map((e) => ({
      id: e.id,
      packageName: e.packageName,
      name: e.name,
      version: e.version,
      description: e.description,
      icon: e.icon,
      types: e.types,
      categories: e.categories,
      enabled: e.enabled,
      builtIn: e.builtIn,
    })),
    repositories: (globalState.repositories && globalState.repositories.length > 0
      ? globalState.repositories
      : PREINSTALLED_SKY_REPOS.map((entry) => {
          const url =
            entry === 'universe'
              ? 'https://raw.githubusercontent.com/akashdh11/sky-universe/main/mega_repo.json'
              : String(entry);
          const name = entry === 'universe' ? 'Sky-Universe Mega Repo' : url.split('/')[4] || 'SkyStream Repo';
          return { name, url };
        })
    ).map((r) => ({ name: r.name || 'SkyStream Repo', url: r.url || String(r) })),
    nuvioRepos: (globalState.nuvioRepos || []).map((r) => ({ name: r.name, url: r.url })),
    nuvioPluginsCount: (globalState.nuvioPlugins || []).length,
    nuvioPlugins: (globalState.nuvioPlugins || []).slice(0, 60).map((p) => ({
      id: p.id,
      name: p.name,
      repoName: p.repoName,
      enabled: p.enabled !== false,
    })),
    cloudstreamRepos: CLOUDSTREAM_REPOS,
    bookmarks: profile.bookmarks,
    history: profile.history,
    settings: safeSettings,
  };
}

app.get('/api/state', async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const uid = ensureUserProfileId(req, res);
    const [globalState, profile] = await Promise.all([loadState(), loadUserProfile(uid)]);
    res.json(buildClientStatePayload(globalState, profile, req));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/state', async (req, res) => {
  try {
    const uid = ensureUserProfileId(req, res);
    const patch = req.body || {};

    // Per-user data (history, bookmarks, UI prefs) is strictly isolated by cookie uid
    const profile = await updateUserProfile(uid, (cur) => {
      if (Array.isArray(patch.bookmarks)) cur.bookmarks = patch.bookmarks;
      if (Array.isArray(patch.history)) cur.history = patch.history;
      if (patch.settings && typeof patch.settings === 'object') {
        const PERSONAL_KEYS = [
          'theme',
          'defaultHomeScreen',
          'titlePosition',
          'activeExtensionId',
          'watchHistoryEnabled',
          'preferredSubtitleLang',
          'preferredAudioLang',
          'preferredCatalogLang',
          'regionMode',
          'preferredRegion',
          'preferredStateLang',
          'detectedRegion',
          'detectedRegionName',
          'detectedState',
          'qualityProfile',
          'crispEnhancer',
          'openSubtitlesApiKey',
          'subdlApiKey',
          'wyzieApiKey',
          'dohEnabled',
          'dohProvider',
          'dohCustomUrl',
          'debridProvider',
          'debridApiKey',
          'preferDirectPlay',
          'subtitleFontSize',
          'subtitleColor',
          'subtitleBgOpacity',
          'autoPlayNext',
          'defaultPlaybackSpeed',
        ];
        cur.settings = cur.settings || {};
        for (const k of PERSONAL_KEYS) {
          if (patch.settings[k] !== undefined) cur.settings[k] = patch.settings[k];
        }
        // Only apply DoH globally when caller is local/admin
        if (isLocalAdminRequest(req) && (patch.settings.dohEnabled !== undefined || patch.settings.dohProvider !== undefined || patch.settings.dohCustomUrl !== undefined)) {
          applyDohSettings({
            enabled: cur.settings.dohEnabled,
            provider: cur.settings.dohProvider,
            customUrl: cur.settings.dohCustomUrl,
          });
        }
      }
      return cur;
    });

    let globalState = await loadState();
    const hasGlobalPatch =
      Array.isArray(patch.addons) ||
      Array.isArray(patch.extensions) ||
      Array.isArray(patch.repositories) ||
      Array.isArray(patch.nuvioRepos) ||
      Array.isArray(patch.nuvioPlugins);

    if (hasGlobalPatch && isLocalAdminRequest(req)) {
      globalState = await updateState((cur) => {
        if (Array.isArray(patch.addons)) cur.addons = patch.addons;
        if (Array.isArray(patch.extensions)) cur.extensions = patch.extensions;
        if (Array.isArray(patch.repositories)) cur.repositories = patch.repositories;
        if (Array.isArray(patch.nuvioRepos)) cur.nuvioRepos = patch.nuvioRepos;
        if (Array.isArray(patch.nuvioPlugins)) cur.nuvioPlugins = patch.nuvioPlugins;
        return cur;
      });
    }

    res.setHeader('Cache-Control', 'no-store');
    res.json(buildClientStatePayload(globalState, profile, req));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── CORS / HLS Media & Subtitle Proxy ───────────────────────────────────────

app.get('/api/proxy', handleMediaProxy);
app.get('/api/proxy.ts', handleMediaProxy);
app.get('/api/poster', handlePosterProxy);
app.get('/api/subtitle/vtt', handleSubtitleVtt);
app.get('/api/inline-m3u8/:id', (req, res) => {
  const m3u8 = getInlineM3u8(req.params.id);
  if (!m3u8) {
    res.status(404).send('Playlist expired');
    return;
  }
  res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.send(m3u8);
});

// ── TMDB API Proxy ──────────────────────────────────────────────────────────

app.get('/api/tmdb/*', async (req, res) => {
  const state = await loadState();
  const apiKey =
    req.headers['x-tmdb-key'] ||
    req.query.api_key ||
    state.settings.tmdbApiKey ||
    process.env.TMDB_API_KEY ||
    '';

  if (!apiKey) {
    res.status(400).json({ error: 'TMDB API key not configured' });
    return;
  }

  const subPath = req.params[0] || '';
  const url = new URL(`https://api.themoviedb.org/3/${subPath}`);
  for (const [k, v] of Object.entries(req.query)) {
    if (k !== 'api_key' && v !== undefined) url.searchParams.set(k, String(v));
  }
  url.searchParams.set('api_key', String(apiKey));

  const cacheKey = `tmdb:${url.toString()}`;
  const cached = getCached(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  try {
    const upstream = await fetch(url.toString(), { headers: { Accept: 'application/json' } });
    const data = await upstream.json();
    if (!upstream.ok) {
      res.status(upstream.status).json(data);
      return;
    }
    setCached(cacheKey, data, 15 * 60 * 1000);
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

// ── AniList GraphQL Proxy (No API Key Required) ─────────────────────────────

app.post('/api/anilist', async (req, res) => {
  const { query, variables } = req.body || {};
  if (!query) {
    res.status(400).json({ error: 'Missing GraphQL query' });
    return;
  }
  const cacheKey = `anilist:${JSON.stringify({ query, variables })}`;
  const cached = getCached(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }
  try {
    const upstream = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables }),
    });
    const data = await upstream.json();
    if (upstream.ok) setCached(cacheKey, data, 5 * 60 * 1000);
    res.status(upstream.status).json(data);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

// ── Stremio Add-on Protocol ─────────────────────────────────────────────────

function normalizeManifestUrl(raw) {
  let u = String(raw || '').trim();
  if (u.startsWith('stremio://')) u = `https://${u.slice('stremio://'.length)}`;
  if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
  if (!u.endsWith('/manifest.json')) {
    u = `${u.replace(/\/+$/, '')}/manifest.json`;
  }
  return u;
}

function addonBaseUrl(manifestUrl) {
  return normalizeManifestUrl(manifestUrl).replace(/\/manifest\.json$/, '');
}

const COPYRIGHT_RISK_RX = /(?:torrent|magnet|p2p|pirate(?:bay)?|yify|rarbg|1337x|1377x|kickass|eztv|limetorrent|h33t|iptv)/i;

app.get('/api/addons/community', async (req, res) => {
  const force = req.query.refresh === '1';
  const cacheKey = 'stremio:community';
  if (!force) {
    const cached = getCached(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }
  }
  try {
    const upstream = await fetch('https://api.strem.io/addonscollection.json', {
      headers: { Accept: 'application/json', 'User-Agent': DEFAULT_UA },
    });
    if (!upstream.ok) throw new Error(`HTTP ${upstream.status}`);
    const list = await upstream.json();
    const seen = new Set();
    const out = [];
    for (const entry of Array.isArray(list) ? list : []) {
      const m = entry?.manifest;
      const tUrl = entry?.transportUrl;
      if (!m?.id || !m?.name || !tUrl) continue;
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      if (m.behaviorHints?.p2p) continue;
      const hay = `${m.id} ${m.name} ${m.description || ''}`;
      if (COPYRIGHT_RISK_RX.test(hay)) continue;
      out.push({ transportUrl: tUrl, manifest: m });
    }
    setCached(cacheKey, out, 3 * 60 * 60 * 1000);
    res.json(out);
  } catch (err) {
    res.status(502).json({ error: `Community add-on fetch failed: ${err.message}` });
  }
});

app.post('/api/addons/manifest', async (req, res) => {
  try {
    const manifestUrl = normalizeManifestUrl(req.body?.url);
    if (!isAllowedPublicUrl(manifestUrl)) {
      res.status(400).json({ error: 'Invalid manifest URL' });
      return;
    }
    const upstream = await fetch(manifestUrl, { headers: { Accept: 'application/json', 'User-Agent': DEFAULT_UA } });
    if (!upstream.ok) throw new Error(`HTTP ${upstream.status}`);
    const manifest = await upstream.json();
    if (!manifest?.id || !manifest?.name) throw new Error('Invalid Stremio manifest');
    res.json({ manifestUrl, manifest });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Stale-while-revalidate OTT & Language Catalog cache so clicking Netflix/Apple TV+/Prime feels instant (<40ms)
const catalogSwrCache = new Map(); // url -> { data, freshUntil, staleUntil }
const catalogInflight = new Map();

async function fetchCatalogSwr(url, freshMs = 60 * 60 * 1000, staleMs = 24 * 60 * 60 * 1000) {
  const now = Date.now();
  const entry = catalogSwrCache.get(url);
  if (entry && now < entry.freshUntil) return entry.data;

  const refresh = () => {
    if (catalogInflight.has(url)) return catalogInflight.get(url);
    const p = fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': DEFAULT_UA },
      signal: AbortSignal.timeout(6500),
    })
      .then(async (upstream) => {
        if (!upstream.ok) throw new Error(`HTTP ${upstream.status}`);
        const data = await upstream.json();
        catalogSwrCache.set(url, { data, freshUntil: Date.now() + freshMs, staleUntil: Date.now() + staleMs });
        if (catalogSwrCache.size > 160) {
          catalogSwrCache.delete(catalogSwrCache.keys().next().value);
        }
        return data;
      })
      .finally(() => {
        catalogInflight.delete(url);
      });
    catalogInflight.set(url, p);
    return p;
  };

  if (entry && now < entry.staleUntil) {
    // Return stale immediately and revalidate silently in background
    void refresh().catch(() => {});
    return entry.data;
  }
  return refresh();
}

const BOOT_PREWARM_CATALOGS = [
  'https://7a82163c306e-stremio-netflix-catalog-addon.baby-beamup.club/catalog/movie/nfx.json',
  'https://7a82163c306e-stremio-netflix-catalog-addon.baby-beamup.club/catalog/series/nfx.json',
  'https://7a82163c306e-stremio-netflix-catalog-addon.baby-beamup.club/catalog/movie/amp.json',
  'https://7a82163c306e-stremio-netflix-catalog-addon.baby-beamup.club/catalog/series/amp.json',
  'https://7a82163c306e-stremio-netflix-catalog-addon.baby-beamup.club/catalog/movie/dnp.json',
  'https://7a82163c306e-stremio-netflix-catalog-addon.baby-beamup.club/catalog/movie/atp.json',
  'https://7a82163c306e-stremio-netflix-catalog-addon.baby-beamup.club/catalog/movie/hbm.json',
  'https://anime-kitsu.strem.fun/catalog/anime/kitsu-anime-trending.json',
  'https://anime-kitsu.strem.fun/catalog/anime/kitsu-anime-popular.json',
  'https://indian-regional-catalog.vercel.app/catalog/movie/ml.json',
  'https://indian-regional-catalog.vercel.app/catalog/movie/ta.json',
  'https://indian-regional-catalog.vercel.app/catalog/movie/te.json',
  'https://indian-regional-catalog.vercel.app/catalog/movie/hi.json',
  'https://indiastreams.rdata.in/catalog/movie/hstzee.json',
];

setTimeout(() => {
  void Promise.allSettled(BOOT_PREWARM_CATALOGS.map((u) => fetchCatalogSwr(u).catch(() => null)));
}, 1800).unref?.();

app.get('/api/addons/catalog', async (req, res) => {
  try {
    const { manifestUrl, type = 'movie', id = 'top', search, genre, skip } = req.query;
    const base = addonBaseUrl(String(manifestUrl || 'https://v3-cinemeta.strem.io/manifest.json'));
    if (!isAllowedPublicUrl(base)) {
      res.status(400).json({ error: 'Invalid addon URL' });
      return;
    }
    const extras = [];
    if (search) extras.push(`search=${encodeURIComponent(String(search))}`);
    if (genre) extras.push(`genre=${encodeURIComponent(String(genre))}`);
    if (skip) extras.push(`skip=${encodeURIComponent(String(skip))}`);
    const extraPath = extras.length > 0 ? `/${extras.join('&')}` : '';
    const url = `${base}/catalog/${encodeURIComponent(String(type))}/${encodeURIComponent(String(id))}${extraPath}.json`;

    const data = await fetchCatalogSwr(url, search ? 5 * 60 * 1000 : 60 * 60 * 1000);
    res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=3600');
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.get('/api/addons/meta', async (req, res) => {
  try {
    const { manifestUrl, type = 'movie', id } = req.query;
    if (!id) {
      res.status(400).json({ error: 'Missing id' });
      return;
    }
    const base = addonBaseUrl(String(manifestUrl || 'https://v3-cinemeta.strem.io/manifest.json'));
    if (!isAllowedPublicUrl(base)) {
      res.status(400).json({ error: 'Invalid addon URL' });
      return;
    }
    const url = `${base}/meta/${encodeURIComponent(String(type))}/${encodeURIComponent(String(id))}.json`;
    const cached = getCached(`meta:${url}`);
    if (cached) {
      res.json(cached);
      return;
    }
    const upstream = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': DEFAULT_UA } });
    if (!upstream.ok) throw new Error(`HTTP ${upstream.status}`);
    const data = await upstream.json();
    setCached(`meta:${url}`, data, 30 * 60 * 1000);
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.post('/api/addons/streams', async (req, res) => {
  try {
    const { addons = [], type = 'movie', id } = req.body || {};
    if (!id) {
      res.status(400).json({ error: 'Missing id' });
      return;
    }
    const results = [];
    await Promise.all(
      addons
        .filter((a) => {
          if (a?.enabled === false || !a?.manifestUrl) return false;
          const resList = Array.isArray(a.resources)
            ? a.resources.map((r) => (typeof r === 'string' ? r : r?.name))
            : [];
          return resList.length === 0 || resList.includes('stream');
        })
        .map(async (addon) => {
          const base = addonBaseUrl(addon.manifestUrl);
          if (!isAllowedPublicUrl(base)) return;
          const url = `${base}/stream/${encodeURIComponent(type)}/${encodeURIComponent(id)}.json`;
          try {
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 18000);
            const r = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': DEFAULT_UA }, signal: ctrl.signal });
            clearTimeout(timer);
            if (!r.ok) return;
            const data = await r.json();
            for (const s of Array.isArray(data?.streams) ? data.streams : []) {
              if (!s?.url) continue;
              const reqHeaders = s.behaviorHints?.proxyHeaders?.request || null;
              results.push({
                url: resolveMagicStreamUrl(s.url, reqHeaders),
                rawUrl: s.url,
                source: s.name || s.title || addon.name,
                description: s.title || s.description || '',
                quality: /(\d{3,4}p|4k)/i.exec(`${s.name || ''} ${s.title || ''}`)?.[1] || 'Auto',
                headers: reqHeaders,
                subtitles: Array.isArray(s.subtitles) ? s.subtitles : [],
                provider: `Stremio · ${addon.name}`,
              });
            }
          } catch {
            // Skip failing addon silently
          }
        }),
    );
    res.json({ streams: results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const SUB_LANG_LABELS = {
  en: 'English', eng: 'English', ml: 'Malayalam', mal: 'Malayalam',
  hi: 'Hindi', hin: 'Hindi', ta: 'Tamil', tam: 'Tamil', te: 'Telugu', tel: 'Telugu',
  kn: 'Kannada', kan: 'Kannada', bn: 'Bengali', ben: 'Bengali', mr: 'Marathi', mar: 'Marathi',
  pa: 'Punjabi', pan: 'Punjabi', ja: 'Japanese', jpn: 'Japanese', ko: 'Korean', kor: 'Korean',
  es: 'Spanish', spa: 'Spanish', fr: 'French', fre: 'French', fra: 'French',
  de: 'German', ger: 'German', deu: 'German', pt: 'Portuguese', por: 'Portuguese', pob: 'Portuguese (BR)',
  ar: 'Arabic', ara: 'Arabic', zh: 'Chinese', zho: 'Chinese', chi: 'Chinese',
  ru: 'Russian', rus: 'Russian', it: 'Italian', ita: 'Italian', fa: 'Persian', fas: 'Persian',
};

function prettySubLang(code) {
  const k = String(code || 'en').toLowerCase().split(/[-_]/)[0];
  return SUB_LANG_LABELS[k] || String(code || 'Sub').toUpperCase();
}

function compactReleaseTag(sub) {
  const raw = String(sub?.movieReleaseName || sub?.subtitleFileName || sub?.release || sub?.label || '')
    .replace(/\.(srt|vtt|ass|ssa|sub)$/i, '')
    .trim();
  if (!raw) return '';
  const tags = [];
  if (/top\s*pick/i.test(raw)) tags.push('Top Pick');
  const fmt = /(web[-.\s]?dl|web[-.\s]?rip|blu[-.\s]?ray|bdrip|brrip|hdrip|dvdrip|hdtv|remux|cam|ts)/i.exec(raw);
  if (fmt) tags.push(fmt[1].replace(/[._]/g, '').toUpperCase().replace('WEBDL', 'WEB-DL').replace('WEBRIP', 'WEBRip').replace('BLURAY', 'BluRay'));
  const grp = /\b(yts(?:\.mx)?|yify|psa|galaxyrg|rarbg|amzn|nf|dsnp|atvp|hmax|etrg|evo|ntg|ion10|flux|sparks|framestor)\b/i.exec(raw);
  if (grp) tags.push(grp[1].toUpperCase().replace('.MX', ''));
  if (tags.length > 0) return tags.join(' ');
  const short = raw.replace(/[._]+/g, ' ').replace(/\s+/g, ' ').trim();
  return short.length <= 28 ? short : `${short.slice(0, 26)}…`;
}

function scoreSubtitleReleaseMatch(sub, releaseHint = '') {
  let score = 0;
  const hay = `${sub.release || ''} ${sub.label || ''}`.toLowerCase();
  const hint = String(releaseHint || '').toLowerCase();
  if (/top\s*pick/i.test(hay)) score += 45;
  if (/rosettasubs/i.test(hay)) score += 20;
  if (/web[-.\s]?dl|web[-.\s]?rip/i.test(hay)) score += 14;
  if (/blu[-.\s]?ray|bdrip|brrip/i.test(hay)) score += 10;
  if (/cam|ts\b|telesync/i.test(hay)) score -= 25;
  if (hint) {
    const tokens = [
      'web-dl', 'webdl', 'webrip', 'bluray', 'blu-ray', 'bdrip', 'brrip', 'hdrip', 'dvdrip', 'hdtv', 'remux',
      'yts', 'yify', 'psa', 'galaxyrg', 'rarbg', 'amzn', 'netflix', 'nf', 'dsnp', 'atvp', 'hmax', 'flux', 'ntg', 'ion10',
      '2160p', '1080p', '720p', '480p', 'x265', 'hevc', 'x264', 'extended', 'directors cut', 'remastered',
    ];
    for (const tok of tokens) {
      if (hint.includes(tok) && hay.includes(tok)) score += 28;
    }
  }
  return score;
}

app.post('/api/addons/subtitles', async (req, res) => {
  try {
    const { addons = [], type = 'movie', id, preferredLang = 'en', releaseHint = '' } = req.body || {};
    if (!id) {
      res.json({ subtitles: [] });
      return;
    }
    const cacheKey = `subs:v2:${type}:${id}`;
    let merged = getCached(cacheKey);
    if (!merged) {
      const seen = new Set();
      const out = [];
      await Promise.allSettled(
        addons
          .filter((a) => {
            if (a?.enabled === false || !a?.manifestUrl) return false;
            const resList = Array.isArray(a.resources)
              ? a.resources.map((r) => (typeof r === 'string' ? r : r?.name))
              : [];
            return resList.length === 0 || resList.includes('subtitles');
          })
          .map(async (addon) => {
            const base = addonBaseUrl(addon.manifestUrl).replace('rosettasubs.onrender.com', 'rosettasubs.mwatney.com');
            if (!isAllowedPublicUrl(base)) return;
            const url = `${base}/subtitles/${encodeURIComponent(type)}/${encodeURIComponent(id)}.json`;
            try {
              const r = await fetch(url, {
                headers: { Accept: 'application/json', 'User-Agent': DEFAULT_UA },
                signal: AbortSignal.timeout(5500),
              });
              if (!r.ok) return;
              const data = await r.json();
              for (const sub of Array.isArray(data?.subtitles) ? data.subtitles : []) {
                if (!sub?.url) continue;
                const key = String(sub.url).trim();
                if (seen.has(key)) continue;
                seen.add(key);
                const langCode = String(sub.lang || 'en');
                const releaseTag = compactReleaseTag(sub);
                const fpsVal = Number(sub.fpsMilli || 0);
                const fpsStr = fpsVal > 20000 && fpsVal < 61000 ? `${(fpsVal / 1000).toFixed(fpsVal % 1000 === 0 ? 0 : 2)}fps` : '';
                const details = [releaseTag, fpsStr].filter(Boolean).join(' · ');
                const addonLabel = details
                  ? `${prettySubLang(langCode)} · ${details} · ${addon.name}`
                  : `${prettySubLang(langCode)} (${addon.name})`;
                out.push({
                  id: `${addon.id}_${sub.id || out.length}`,
                  url: `/api/subtitle/vtt?url=${encodeURIComponent(key)}`,
                  rawUrl: key,
                  lang: langCode,
                  label: addonLabel,
                  release: String(sub.movieReleaseName || sub.subtitleFileName || sub.label || ''),
                  fps: fpsVal > 0 ? fpsVal / 1000 : undefined,
                  provider: addon.name,
                });
              }
            } catch {
              // ignore slow or offline subtitle addon
            }
          }),
      );
      merged = out;
      if (merged.length > 0) setCached(cacheKey, merged, 20 * 60 * 1000);
    }

    const pref = String(preferredLang || 'en').toLowerCase().slice(0, 2);
    const rankSub = (s) => {
      const l = String(s.lang || '').toLowerCase();
      if (l.startsWith(pref) || (pref === 'ml' && l.startsWith('mal')) || (pref === 'ta' && l.startsWith('tam')) || (pref === 'te' && l.startsWith('tel')) || (pref === 'hi' && l.startsWith('hin')) || (pref === 'en' && l.startsWith('eng'))) return 0;
      if (l.startsWith('en')) return 1;
      return 2;
    };
    const sorted = [...merged].sort((a, b) => {
      const langDiff = rankSub(a) - rankSub(b);
      if (langDiff !== 0) return langDiff;
      return scoreSubtitleReleaseMatch(b, releaseHint) - scoreSubtitleReleaseMatch(a, releaseHint);
    });
    res.json({ subtitles: sorted });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── SkyStream JS Extensions ─────────────────────────────────────────────────

app.post('/api/addons/sync-community', async (_, res) => {
  try {
    const upstream = await fetch('https://api.strem.io/addonscollection.json', {
      headers: { Accept: 'application/json', 'User-Agent': DEFAULT_UA },
    });
    if (!upstream.ok) throw new Error(`HTTP ${upstream.status}`);
    const list = await upstream.json();
    const candidates = (Array.isArray(list) ? list : []).filter((entry) => {
      const m = entry?.manifest;
      const tUrl = entry?.transportUrl;
      if (!m?.id || !m?.name || !tUrl) return false;
      if (m.behaviorHints?.p2p || m.behaviorHints?.configurationRequired) return false;
      const hay = `${m.id} ${m.name} ${m.description || ''}`;
      return !COPYRIGHT_RISK_RX.test(hay);
    });

    const verified = await Promise.all(
      candidates.map(async (entry) => {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 5000);
        try {
          const r = await fetch(entry.transportUrl, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
          clearTimeout(timer);
          if (!r.ok) return null;
          const m = await r.json();
          if (!m?.id || !m?.name || m.behaviorHints?.configurationRequired) return null;
          return {
            id: String(m.id),
            name: String(m.name),
            version: String(m.version || '1.0.0'),
            description: m.description ? String(m.description) : undefined,
            logo: m.logo ? String(m.logo) : undefined,
            manifestUrl: entry.transportUrl,
            enabled: true,
            types: Array.isArray(m.types) ? m.types.map(String) : ['movie', 'series'],
            idPrefixes: Array.isArray(m.idPrefixes) ? m.idPrefixes.map(String) : undefined,
            resources: Array.isArray(m.resources) ? m.resources : [],
            catalogs: Array.isArray(m.catalogs) ? m.catalogs : [],
          };
        } catch {
          clearTimeout(timer);
          return null;
        }
      }),
    );

    const liveAddons = verified.filter(Boolean);
    let addedCount = 0;
    const next = await updateState((s) => {
      const existing = new Map((s.addons || []).map((a) => [a.id, a]));
      for (const a of liveAddons) {
        if (!existing.has(a.id)) addedCount++;
        existing.set(a.id, { ...a, enabled: existing.get(a.id)?.enabled ?? true, builtIn: existing.get(a.id)?.builtIn });
      }
      s.addons = Array.from(existing.values());
      return s;
    });
    res.json({ installedCount: liveAddons.length, addedCount, state: next });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.post('/api/extensions/resolve-repo', rateLimit(15), async (req, res) => {
  const rawUrl = String(req.body?.url || '').trim();
  const archived = ARCHIVED_REPO_REDIRECTS.find((a) => a.match.test(rawUrl));
  if (archived) {
    res.status(410).json({
      error: archived.reason,
      archived: true,
      replacements: CLOUDSTREAM_REPOS.filter((r) => archived.replacements.includes(r.id)),
    });
    return;
  }
  const csRepo = CLOUDSTREAM_REPOS.find(
    (r) => r.shortcode === rawUrl.toLowerCase() || r.altShortcode === rawUrl || r.url === rawUrl,
  );
  if (csRepo) {
    res.status(422).json({
      error: `${csRepo.name} uses CloudStream (.cs3) Android/Kotlin bytecode. Open it inside the AirBluem Android / Android TV APK (cs3_engine).`,
      runtime: 'cs3-native',
      repo: csRepo,
    });
    return;
  }
  if (!isLocalAdminRequest(req)) {
    res.status(403).json({ error: 'Repository installation is restricted to host/admin' });
    return;
  }
  try {
    const autoInstall = req.body?.autoInstall !== false;
    const repo = await resolveRepoUrl(rawUrl);

    let installed = [];
    let failed = [];
    if (autoInstall && Array.isArray(repo.plugins) && repo.plugins.length > 0) {
      const CONCURRENCY = 6;
      for (let i = 0; i < repo.plugins.length; i += CONCURRENCY) {
        const chunk = repo.plugins.slice(i, i + CONCURRENCY);
        const results = await Promise.allSettled(chunk.map((p) => installSkyPackage(p)));
        results.forEach((r, idx) => {
          if (r.status === 'fulfilled') installed.push(r.value);
          else failed.push({ name: chunk[idx]?.name || chunk[idx]?.packageName, error: r.reason?.message || 'Failed' });
        });
      }
    }

    const next = await updateState((s) => {
      for (const rEntry of repo.repos || []) {
        const idx = s.repositories.findIndex((r) => r.url === rEntry.url);
        if (idx >= 0) s.repositories[idx] = rEntry;
        else s.repositories.push(rEntry);
      }
      for (const meta of installed) {
        const idx = s.extensions.findIndex((e) => e.packageName === meta.packageName);
        if (idx >= 0) s.extensions[idx] = { ...s.extensions[idx], ...meta };
        else s.extensions.push(meta);
      }
      return s;
    });

    res.json({
      ...repo,
      installedCount: installed.length,
      failedCount: failed.length,
      failed,
      state: next,
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/extensions/install', rateLimit(10), async (req, res) => {
  if (!isLocalAdminRequest(req)) {
    res.status(403).json({ error: 'Installing custom extensions is restricted to host/admin' });
    return;
  }
  try {
    const plugin = req.body?.plugin;
    const inlineCode = req.body?.code;
    if (!plugin?.packageName && !plugin?.url && !plugin?.sourceUrl) {
      res.status(400).json({ error: 'Plugin missing packageName or URL' });
      return;
    }
    const meta = await installSkyPackage(plugin, inlineCode || null);
    const next = await updateState((s) => {
      const idx = s.extensions.findIndex((e) => e.packageName === meta.packageName);
      if (idx >= 0) s.extensions[idx] = { ...s.extensions[idx], ...meta };
      else s.extensions.push(meta);
      s.settings.activeExtensionId = meta.packageName;
      return s;
    });
    res.json({ plugin: meta, state: next });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/extensions/:packageName', async (req, res) => {
  if (!isLocalAdminRequest(req)) {
    res.status(403).json({ error: 'Uninstalling extensions is restricted to host/admin' });
    return;
  }
  const pkg = req.params.packageName;
  if (pkg === 'dev.airbluem.showcase') {
    res.status(400).json({ error: 'Built-in showcase plugin can be disabled, not deleted.' });
    return;
  }
  await deletePluginScript(pkg);
  const next = await updateState((s) => {
    s.extensions = s.extensions.filter((e) => e.packageName !== pkg);
    if (s.settings.activeExtensionId === pkg) {
      s.settings.activeExtensionId = s.extensions[0]?.packageName || '';
    }
    return s;
  });
  res.json(next);
});

app.post('/api/extensions/run', async (req, res) => {
  const { packageName, fn, args = [] } = req.body || {};
  const arrayFns = new Set(['search', 'loadStreams', 'getProviders']);
  try {
    const state = await loadState();
    const plugin = state.extensions.find((e) => e.packageName === packageName);
    if (!plugin) {
      res.status(404).json({ ok: false, data: arrayFns.has(fn) ? [] : null, error: `Extension "${packageName}" not found` });
      return;
    }
    const allowed = new Set(['getHome', 'search', 'load', 'loadStreams', 'getProviders', 'getSettings']);
    if (!allowed.has(fn)) {
      res.status(400).json({ ok: false, data: null, error: `Disallowed plugin function: ${fn}` });
      return;
    }
    const cacheKey = `ext:${packageName}:${fn}:${JSON.stringify(args)}`;
    if (fn === 'getHome') {
      const hit = getCached(cacheKey);
      if (hit) {
        res.json({ ok: true, data: hit, cached: true });
        return;
      }
    }
    const data = await invokeSkyPlugin(plugin, fn, args, null, {
      timeoutMs: fn === 'getHome' ? 4500 : 8000,
      preferences: state.pluginPreferences?.[packageName] || {},
    });
    if (fn === 'getHome' && data) setCached(cacheKey, data, 5 * 60 * 1000);
    res.json({ ok: true, data });
  } catch (err) {
    res.json({
      ok: false,
      data: arrayFns.has(fn) ? [] : null,
      error: err?.message || 'Extension call failed',
    });
  }
});

// ── God-Speed Parallel Stream, Pre-Warm & Priority Search Engine ─────────────

function writeSse(res, event, payload) {
  if (res.writableEnded) return;
  res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
}

app.get('/api/streams/live', requireHumanOnPublicCloud, async (req, res) => {
  let profile = null;
  try {
    // MUST read/set profile cookie BEFORE flushHeaders() — otherwise Express throws ERR_HTTP_HEADERS_SENT!
    const uid = ensureUserProfileId(req, res);
    profile = await loadUserProfile(uid);
  } catch {
    profile = null;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.flushHeaders?.();
  if (!res.writableEnded) res.write(': connected\n\n');

  const ac = new AbortController();
  req.on('close', () => ac.abort());

  try {
    const { title = '', imdbId = '', tmdbId = '', type = 'movie', year, season, episode, description = '', qualityProfile = 'auto', language = '', cascade = '', excludeKeys = '' } = req.query;
    await runFastStreamsEngine(
      {
        title: String(title),
        imdbId: String(imdbId),
        tmdbId: String(tmdbId),
        type: String(type),
        year: year ? Number(year) : undefined,
        season: season ? Number(season) : undefined,
        episode: episode ? Number(episode) : undefined,
        description: String(description),
        language: String(language || ''),
        cascade: String(cascade || ''),
        excludeKeys: String(excludeKeys || ''),
        qualityProfile: String(qualityProfile || 'auto'),
        debridProvider: profile?.settings?.debridProvider || 'none',
        debridApiKey: profile?.settings?.debridApiKey || '',
      },
      (ev) => writeSse(res, ev.type, ev),
      ac.signal,
    );
  } catch (err) {
    writeSse(res, 'error', { message: err?.message || String(err) });
  } finally {
    if (!res.writableEnded) res.end();
  }
});

app.post('/api/streams/fast', async (req, res) => {
  try {
    let profile = null;
    try {
      const uid = ensureUserProfileId(req, res);
      profile = await loadUserProfile(uid);
    } catch {
      profile = null;
    }
    const body = req.body || {};
    const merged = {
      ...body,
      qualityProfile: body.qualityProfile || profile?.settings?.qualityProfile || 'auto',
      debridProvider: (body.debridProvider && body.debridProvider !== 'none')
        ? body.debridProvider
        : (profile?.settings?.debridProvider || 'none'),
      debridApiKey: body.debridApiKey || profile?.settings?.debridApiKey || '',
    };
    const data = await runFastStreamsEngine(merged, () => {});
    res.json({ ok: true, ...data });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/streams/prewarm', async (req, res) => {
  try {
    const { url, headers, title, imdbId, tmdbId, type, season, episode } = req.body || {};
    if (url) {
      const ok = await prewarmStreamUrl(String(url), headers || null);
      void inspectMediaStream(String(url), headers || null).catch(() => {});
      res.json({ ok });
      return;
    }
    if (title || imdbId || tmdbId) {
      // Background non-blocking pre-warm for upcoming play/hero
      void runFastStreamsEngine({ title, imdbId, tmdbId, type, season, episode }).catch(() => {});
      res.json({ ok: true, background: true });
      return;
    }
    res.json({ ok: false });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/search/live', requireHumanOnPublicCloud, async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.flushHeaders?.();
  if (!res.writableEnded) res.write(': connected\n\n');

  const ac = new AbortController();
  req.on('close', () => ac.abort());

  try {
    const q = String(req.query.q || '');
    const year = req.query.year ? Number(req.query.year) : null;
    const lang = String(req.query.lang || '').trim().toLowerCase();
    const mode = String(req.query.mode || 'default').trim().toLowerCase() === 'all' ? 'all' : 'default';
    await runFastSearchEngine(q, (ev) => writeSse(res, ev.type, ev), ac.signal, { year, lang, mode });
  } catch (err) {
    writeSse(res, 'error', { message: err?.message || String(err) });
  } finally {
    if (!res.writableEnded) res.end();
  }
});

app.get('/api/home/sky-shelves', async (_, res) => {
  try {
    const shelves = await runSmartHomeShelves();
    res.json({ ok: true, shelves });
  } catch (err) {
    res.json({ ok: false, shelves: [], error: err?.message || String(err) });
  }
});

app.get('/api/search/health', async (_, res) => {
  try {
    const result = await runSearchHealthCheck();
    res.json(result);
  } catch (err) {
    res.status(500).json({ ok: false, error: err?.message || String(err) });
  }
});

app.get('/api/godspeed/stats', async (_, res) => {
  const metrics = await getAllProviderMetrics();
  res.json({
    ok: true,
    proxyCache: getProxyCacheStats(),
    providersTracked: Object.keys(metrics).length,
    topFastProviders: Object.entries(metrics)
      .filter(([, m]) => m.okCount > 0)
      .sort((a, b) => a[1].avgMs - b[1].avgMs)
      .slice(0, 15)
      .map(([k, v]) => ({ provider: k, avgMs: v.avgMs, bestStreamMs: v.bestStreamMs, okCount: v.okCount })),
  });
});

// ── VLC-Grade Media Inspector & Live FFmpeg Zero-Latency Remux Engine ────────

app.post('/api/vlc/inspect', async (req, res) => {
  try {
    const { url, headers } = req.body || {};
    if (!url) {
      res.status(400).json({ error: 'Missing stream url' });
      return;
    }
    const info = await inspectMediaStream(String(url), headers || null);
    res.json({ ok: true, ...info });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/vlc/remux', rateLimit(20), async (req, res) => {
  try {
    const { url, headers, startSec = 0, forceTranscode = false, audioIndex = 0, qualityProfile = 'auto' } = req.body || {};
    if (!url) {
      res.status(400).json({ error: 'Missing stream url' });
      return;
    }
    const session = await startVlcRemuxSession({
      streamUrl: String(url),
      headersJson: headers || null,
      startSec: Number(startSec || 0),
      forceTranscode: Boolean(forceTranscode),
      audioIndex: Number(audioIndex || 0),
      qualityProfile: String(qualityProfile || 'auto'),
    });
    res.json({ ok: true, ...session });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/vlc/hls/:sessionId/:filename', async (req, res) => {
  await handleVlcAssetRequest(req.params.sessionId, req.params.filename, res);
});

app.delete('/api/vlc/session/:sessionId', async (req, res) => {
  await closeVlcSession(req.params.sessionId);
  res.json({ ok: true });
});

app.get('/api/extensions/logs', (_, res) => {
  res.json({ logs: getExtensionLogs() });
});

app.delete('/api/extensions/logs', (_, res) => {
  clearExtensionLogs();
  res.json({ ok: true });
});

// ── Nuvio Scrapers ──────────────────────────────────────────────────────────

app.post('/api/nuvio/fetch-repo', async (req, res) => {
  try {
    const url = String(req.body?.url || '').trim();
    if (!isAllowedPublicUrl(url)) {
      res.status(400).json({ error: 'Invalid Nuvio repository URL' });
      return;
    }
    const r = await fetch(url, { headers: { 'User-Agent': DEFAULT_UA } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const data = await r.json();
    const scrapers = Array.isArray(data?.scrapers)
      ? data.scrapers
      : Array.isArray(data?.plugins)
        ? data.plugins
        : Array.isArray(data)
          ? data
          : [];
    res.json({ url, name: data?.name || new URL(url).hostname, scrapers });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/nuvio/install', async (req, res) => {
  try {
    const plugin = req.body?.plugin;
    if (!plugin?.id || !plugin?.url) {
      res.status(400).json({ error: 'Nuvio plugin requires id and url' });
      return;
    }
    if (!isAllowedPublicUrl(plugin.url)) {
      res.status(400).json({ error: 'Invalid Nuvio script URL' });
      return;
    }
    const r = await fetch(plugin.url, { headers: { 'User-Agent': DEFAULT_UA } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const code = await r.text();
    await writeNuvioScript(plugin.id, code);
    const saved = {
      id: plugin.id,
      name: plugin.name || plugin.id,
      version: plugin.version || '1.0.0',
      url: plugin.url,
      enabled: true,
      supportedTypes: plugin.supportedTypes || ['movie', 'tv'],
      settings: plugin.settings || {},
    };
    const next = await updateState((s) => {
      const idx = s.nuvioPlugins.findIndex((p) => p.id === saved.id);
      if (idx >= 0) s.nuvioPlugins[idx] = { ...s.nuvioPlugins[idx], ...saved };
      else s.nuvioPlugins.push(saved);
      return s;
    });
    res.json({ plugin: saved, state: next });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/nuvio/:id', async (req, res) => {
  await deleteNuvioScript(req.params.id);
  const next = await updateState((s) => {
    s.nuvioPlugins = s.nuvioPlugins.filter((p) => p.id !== req.params.id);
    return s;
  });
  res.json(next);
});

app.post('/api/nuvio/streams', async (req, res) => {
  try {
    const { tmdbId, mediaType = 'movie', season, episode } = req.body || {};
    if (!tmdbId) {
      res.json({ streams: [] });
      return;
    }
    const state = await loadState();
    const enabled = (state.nuvioPlugins || []).filter((p) => p.enabled !== false);
    const tmdbKey = req.headers['x-tmdb-key'] || state.settings.tmdbApiKey || '';
    const allStreams = [];
    await Promise.all(
      enabled.map(async (scraper) => {
        try {
          const list = await runNuvioScraper({
            scraperId: scraper.id,
            scraperName: scraper.name,
            tmdbId,
            mediaType,
            season,
            episode,
            settings: scraper.settings || {},
            tmdbKey,
          });
          allStreams.push(...list);
        } catch (e) {
          pushExtLog('error', `Nuvio:${scraper.name}`, e.message);
        }
      }),
    );
    res.json({ streams: allStreams });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── External Subtitles & IntroDB Skip Segments ──────────────────────────────

app.get('/api/subtitles/search', async (req, res) => {
  const { query = '', imdbId, tmdbId, season, episode, language = 'en' } = req.query;
  const state = await loadState();
  const uid = ensureUserProfileId(req, res);
  const profile = await loadUserProfile(uid);
  const osKey = req.headers['x-opensubtitles-key'] || profile?.settings?.openSubtitlesApiKey || state.settings.openSubtitlesApiKey || '';
  const subdlKey = req.headers['x-subdl-key'] || profile?.settings?.subdlApiKey || state.settings.subdlApiKey || '';
  const wyzieKey = req.headers['x-wyzie-key'] || profile?.settings?.wyzieApiKey || state.settings.wyzieApiKey || '';
  const results = [];

  if (osKey) {
    try {
      const url = new URL('https://api.opensubtitles.com/api/v1/subtitles');
      const episodic = Number(season) > 0 || Number(episode) > 0;
      const cleanImdb = imdbId ? String(imdbId).replace(/^tt/i, '') : '';
      if (cleanImdb) url.searchParams.set(episodic ? 'parent_imdb_id' : 'imdb_id', cleanImdb);
      else if (tmdbId) url.searchParams.set(episodic ? 'parent_tmdb_id' : 'tmdb_id', String(tmdbId));
      else if (query) url.searchParams.set('query', String(query).toLowerCase());
      url.searchParams.set('languages', String(language));
      if (Number(season) > 0) url.searchParams.set('season_number', String(season));
      if (Number(episode) > 0) url.searchParams.set('episode_number', String(episode));

      const r = await fetch(url.toString(), {
        headers: { 'Api-Key': String(osKey), 'User-Agent': 'AirBluem v3.0.0', Accept: 'application/json' },
      });
      if (r.ok) {
        const data = await r.json();
        for (const item of data?.data || []) {
          const attrs = item.attributes || {};
          const fileId = attrs.files?.[0]?.file_id;
          if (!fileId) continue;
          results.push({
            id: `os_${fileId}`,
            provider: 'OpenSubtitles',
            fileId,
            lang: attrs.language || String(language),
            label: attrs.release || attrs.files?.[0]?.file_name || `OpenSubtitles (${attrs.language})`,
            downloadCount: attrs.download_count || 0,
          });
        }
      }
    } catch {
      // ignore
    }
  }

  if (subdlKey) {
    try {
      const url = new URL('https://api.subdl.com/api/v1/subtitles');
      url.searchParams.set('api_key', String(subdlKey));
      if (imdbId) url.searchParams.set('imdb_id', String(imdbId));
      else if (tmdbId) url.searchParams.set('tmdb_id', String(tmdbId));
      else if (query) url.searchParams.set('film_name', String(query));
      url.searchParams.set('languages', String(language).toUpperCase());
      if (Number(season) > 0) url.searchParams.set('season_number', String(season));
      if (Number(episode) > 0) url.searchParams.set('episode_number', String(episode));

      const r = await fetch(url.toString());
      if (r.ok) {
        const data = await r.json();
        for (const sub of data?.subtitles || []) {
          if (!sub?.url) continue;
          const fullUrl = sub.url.startsWith('http') ? sub.url : `https://dl.subdl.com${sub.url}`;
          results.push({
            id: `subdl_${sub.sd_id || results.length}`,
            provider: 'SubDL',
            url: `/api/subtitle/vtt?url=${encodeURIComponent(fullUrl)}`,
            lang: sub.lang || String(language),
            label: sub.release_name || sub.name || `SubDL (${sub.lang || language})`,
          });
        }
      }
    } catch {
      // ignore
    }
  }

  if (wyzieKey && imdbId) {
    try {
      const url = new URL('https://sub.wyzie.io/search');
      url.searchParams.set('id', String(imdbId));
      if (language) url.searchParams.set('language', String(language).slice(0, 2));
      if (Number(season) > 0) url.searchParams.set('season', String(season));
      if (Number(episode) > 0) url.searchParams.set('episode', String(episode));
      url.searchParams.set('key', String(wyzieKey));
      const r = await fetch(url.toString(), { signal: AbortSignal.timeout(5000) });
      if (r.ok) {
        const list = await r.json();
        for (const sub of Array.isArray(list) ? list : []) {
          if (!sub?.url) continue;
          results.push({
            id: `wyzie_${sub.id || results.length}`,
            provider: 'Wyzie',
            url: `/api/subtitle/vtt?url=${encodeURIComponent(sub.url)}`,
            lang: sub.language || String(language),
            label: `${prettySubLang(sub.language || language)} (Wyzie${sub.display ? ` · ${sub.display}` : ''})`,
          });
        }
      }
    } catch {
      // ignore
    }
  }

  res.json({ subtitles: results });
});

app.post('/api/subtitles/opensubtitles/download', async (req, res) => {
  try {
    const state = await loadState();
    const osKey = req.headers['x-opensubtitles-key'] || state.settings.openSubtitlesApiKey || '';
    const { fileId } = req.body || {};
    if (!osKey || !fileId) {
      res.status(400).json({ error: 'OpenSubtitles API key and fileId required' });
      return;
    }
    const r = await fetch('https://api.opensubtitles.com/api/v1/download', {
      method: 'POST',
      headers: {
        'Api-Key': String(osKey),
        'User-Agent': 'AirBluem v3.0.0',
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ file_id: fileId }),
    });
    const data = await r.json();
    if (!r.ok || !data?.link) {
      res.status(r.status || 400).json({ error: data?.message || 'Failed to get subtitle link' });
      return;
    }
    res.json({ url: `/api/subtitle/vtt?url=${encodeURIComponent(data.link)}` });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

// ── Zero-Key IMDb Daily Top & Multi-Signal Recommendation Engine ────────────

const CINEMETA_BASE = 'https://v3-cinemeta.strem.io';
const TRAKT_BASE = 'https://2ecbbd610840-trakt.baby-beamup.club';
const INDIASTREAMS_BASE = 'https://indiastreams.rdata.in';

const VALID_GENRES = new Set([
  'Action', 'Adventure', 'Animation', 'Biography', 'Comedy', 'Crime', 'Documentary',
  'Drama', 'Family', 'Fantasy', 'History', 'Horror', 'Music', 'Mystery', 'Romance',
  'Sci-Fi', 'Sport', 'Thriller', 'War', 'Western',
]);

function normalizeMetaForRec(m, fallbackType = 'movie') {
  const id = String(m?.imdb_id || m?.id || '').trim();
  if (!id.startsWith('tt')) return null;
  const type = m?.type === 'series' ? 'series' : fallbackType;
  const title = String(m?.name || m?.title || '').trim();
  if (!title) return null;
  const yearMatch = String(m?.releaseInfo || m?.year || '').match(/\b(19|20)\d{2}\b/);
  const scoreNum = Number(m?.imdbRating);
  const rawPoster = String(m?.poster || `https://images.metahub.space/poster/medium/${id}/img`).replace('/poster/small/', '/poster/medium/');
  const rawBanner = String(m?.background || `https://images.metahub.space/background/medium/${id}/img`);
  const rawLogo = `https://images.metahub.space/logo/medium/${id}/img`;
  return {
    id: `stremio:${id}`,
    title,
    url: id,
    imdbId: id,
    posterUrl: rawPoster,
    bannerUrl: rawBanner,
    logoUrl: rawLogo,
    description: m?.description ? String(m.description) : undefined,
    type,
    year: yearMatch ? Number(yearMatch[0]) : undefined,
    score: Number.isFinite(scoreNum) && scoreNum > 0 ? scoreNum : undefined,
    tags: Array.isArray(m?.genres) ? m.genres.map(String) : undefined,
    sourceOrigin: 'cinemeta',
    addonManifestUrl: `${CINEMETA_BASE}/manifest.json`,
  };
}

function matchValidGenres(rawGenres = []) {
  const out = [];
  for (const g of Array.isArray(rawGenres) ? rawGenres : []) {
    const clean = String(g || '').trim();
    if (!clean) continue;
    for (const vg of VALID_GENRES) {
      if (vg.toLowerCase() === clean.toLowerCase() || (clean.toLowerCase().includes('science fiction') && vg === 'Sci-Fi')) {
        if (!out.includes(vg)) out.push(vg);
      }
    }
  }
  return out;
}

// ── IP-Based Region Detection (24h cached, private, zero-config) ────────────

const regionIpCache = new Map(); // cacheKey -> { data, ts }
const REGION_CACHE_TTL_MS = 24 * 60 * 60_000;

const COUNTRY_NAMES = {
  IN: 'India', US: 'United States', GB: 'United Kingdom', CA: 'Canada', AU: 'Australia',
  AE: 'UAE', SG: 'Singapore', MY: 'Malaysia', BD: 'Bangladesh', PK: 'Pakistan',
  LK: 'Sri Lanka', NP: 'Nepal', JP: 'Japan', KR: 'South Korea', DE: 'Germany',
  FR: 'France', ES: 'Spain', IT: 'Italy', BR: 'Brazil', ID: 'Indonesia', PH: 'Philippines',
  SA: 'Saudi Arabia', QA: 'Qatar', KW: 'Kuwait', GLOBAL: 'Global',
};

function mapRegionToLanguage(countryCode, regionName = '') {
  const cc = String(countryCode || '').toUpperCase();
  const st = String(regionName || '').toLowerCase();
  if (cc === 'IN') {
    if (st.includes('kerala') || st.includes('lakshadweep')) return { suggestedLang: 'ml', suggestedAudio: 'Malayalam', suggestedSub: 'en' };
    if (st.includes('tamil nadu') || st.includes('puducherry')) return { suggestedLang: 'ta', suggestedAudio: 'Tamil', suggestedSub: 'en' };
    if (st.includes('telangana') || st.includes('andhra')) return { suggestedLang: 'te', suggestedAudio: 'Telugu', suggestedSub: 'en' };
    if (st.includes('karnataka')) return { suggestedLang: 'kn', suggestedAudio: 'Kannada', suggestedSub: 'en' };
    if (st.includes('west bengal') || st.includes('tripura')) return { suggestedLang: 'bn', suggestedAudio: 'Bengali', suggestedSub: 'en' };
    if (st.includes('maharashtra') || st.includes('goa')) return { suggestedLang: 'mr', suggestedAudio: 'Marathi', suggestedSub: 'en' };
    if (st.includes('gujarat')) return { suggestedLang: 'gu', suggestedAudio: 'Gujarati', suggestedSub: 'en' };
    if (st.includes('punjab') || st.includes('chandigarh')) return { suggestedLang: 'pa', suggestedAudio: 'Punjabi', suggestedSub: 'en' };
    return { suggestedLang: 'hi', suggestedAudio: 'Hindi', suggestedSub: 'en' };
  }
  if (cc === 'JP') return { suggestedLang: 'ja', suggestedAudio: 'Japanese', suggestedSub: 'en' };
  if (cc === 'KR') return { suggestedLang: 'ko', suggestedAudio: 'Korean', suggestedSub: 'en' };
  return { suggestedLang: 'en', suggestedAudio: 'English', suggestedSub: 'en' };
}

function getClientIp(req) {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const raw = fwd || String(req.headers['x-real-ip'] || req.socket?.remoteAddress || '').trim();
  const clean = raw.replace(/^::ffff:/, '');
  if (!clean || clean === '127.0.0.1' || clean === '::1' || /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(clean)) {
    return '';
  }
  return clean;
}

app.get('/api/region/detect', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const edgeCc = String(
    req.headers['cf-ipcountry'] || req.headers['x-vercel-ip-country'] || req.headers['x-geo-country'] || '',
  )
    .trim()
    .toUpperCase();
  const edgeState = String(req.headers['x-vercel-ip-country-region'] || req.headers['cf-region'] || '').trim();

  const clientIp = getClientIp(req);
  const cacheKey = clientIp || (edgeCc ? `edge:${edgeCc}:${edgeState}` : 'server-self');
  const cached = regionIpCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < REGION_CACHE_TTL_MS && !req.query.refresh) {
    res.json(cached.data);
    return;
  }

  let countryCode = /^[A-Z]{2}$/.test(edgeCc) && edgeCc !== 'XX' ? edgeCc : '';
  let countryName = COUNTRY_NAMES[countryCode] || '';
  let regionName = edgeState;
  let source = countryCode ? 'edge' : 'fallback';

  // Use ipwho.is (fast, free, includes Indian state for accurate Malayalam/Tamil/etc. suggestions!)
  if (!countryCode || !regionName) {
    const ipPath = clientIp ? encodeURIComponent(clientIp) : '';
    try {
      const r = await fetch(`https://ipwho.is/${ipPath}`, {
        signal: AbortSignal.timeout(2500),
        headers: { 'User-Agent': DEFAULT_UA },
      });
      if (r.ok) {
        const j = await r.json();
        if (j?.success !== false && j?.country_code) {
          countryCode = String(j.country_code).toUpperCase();
          countryName = String(j.country || COUNTRY_NAMES[countryCode] || countryCode);
          regionName = String(j.region || '');
          source = 'ipwho';
        }
      }
    } catch {
      // fallback below
    }
  }

  if (!countryCode) {
    try {
      const geoUrl = clientIp
        ? `https://get.geojs.io/v1/ip/geo/${encodeURIComponent(clientIp)}.json`
        : 'https://get.geojs.io/v1/ip/geo.json';
      const r = await fetch(geoUrl, { signal: AbortSignal.timeout(2500), headers: { 'User-Agent': DEFAULT_UA } });
      if (r.ok) {
        const j = await r.json();
        if (j?.country_code) {
          countryCode = String(j.country_code).toUpperCase();
          countryName = String(j.country || COUNTRY_NAMES[countryCode] || countryCode);
          regionName = String(j.region || '');
          source = 'geojs';
        }
      }
    } catch {
      // fallback global
    }
  }

  if (!countryCode) {
    countryCode = 'GLOBAL';
    countryName = 'Global';
    regionName = '';
  }
  const langSuggest = mapRegionToLanguage(countryCode, regionName);
  const data = {
    countryCode,
    countryName: countryName || COUNTRY_NAMES[countryCode] || countryCode,
    regionName,
    ...langSuggest,
    source,
    detectedAt: Date.now(),
  };
  if (regionIpCache.size > 1500) regionIpCache.clear();
  regionIpCache.set(cacheKey, { data, ts: Date.now() });
  res.json(data);
});

// ── Zero-Key Free Metadata & Cast Photo Enricher (Wikipedia + IMDb) ─────────

const metaEnrichCache = new Map(); // key -> { data, ts }
const META_ENRICH_TTL = 24 * 60 * 60_000;

const WIKI_LANG_MAP = [
  ['malayalam', 'ml', 'Malayalam'],
  ['tamil', 'ta', 'Tamil'],
  ['telugu', 'te', 'Telugu'],
  ['hindi', 'hi', 'Hindi'],
  ['kannada', 'kn', 'Kannada'],
  ['bengali', 'bn', 'Bengali'],
  ['marathi', 'mr', 'Marathi'],
  ['punjabi', 'pa', 'Punjabi'],
  ['gujarati', 'gu', 'Gujarati'],
  ['korean', 'ko', 'Korean'],
  ['japanese', 'ja', 'Japanese'],
  ['french', 'fr', 'French'],
  ['spanish', 'es', 'Spanish'],
];

const WIKI_GENRE_RX = [
  ['crime thriller', ['Crime', 'Thriller']],
  ['action thriller', ['Action', 'Thriller']],
  ['romantic comedy', ['Romance', 'Comedy']],
  ['science fiction', ['Sci-Fi']],
  ['sci-fi', ['Sci-Fi']],
  ['thriller', ['Thriller']],
  ['mystery', ['Mystery']],
  ['crime', ['Crime']],
  ['horror', ['Horror']],
  ['action', ['Action']],
  ['drama', ['Drama']],
  ['comedy', ['Comedy']],
  ['romance', ['Romance']],
  ['romantic', ['Romance']],
  ['fantasy', ['Fantasy']],
  ['adventure', ['Adventure']],
  ['animation', ['Animation']],
  ['biography', ['Biography']],
  ['biographical', ['Biography']],
  ['history', ['History']],
  ['historical', ['History']],
  ['sports', ['Sport']],
  ['documentary', ['Documentary']],
  ['family', ['Family']],
];

function extractFilmDetailsFromText(text = '') {
  const low = String(text || '').toLowerCase();
  let languageCode = '';
  let languageName = '';
  for (const [kw, code, label] of WIKI_LANG_MAP) {
    if (low.includes(`${kw}-language`) || low.includes(` ${kw} film`) || low.includes(` ${kw} movie`) || low.includes(` ${kw} series`)) {
      languageCode = code;
      languageName = label;
      break;
    }
  }
  const genres = [];
  for (const [kw, list] of WIKI_GENRE_RX) {
    if (low.includes(kw)) {
      for (const g of list) if (!genres.includes(g)) genres.push(g);
    }
  }
  const country = /\bindian\b/.test(low) ? 'India' : /\bamerican\b/.test(low) ? 'United States' : /\bbritish\b/.test(low) ? 'United Kingdom' : /\bsouth korean\b/.test(low) ? 'South Korea' : /\bjapanese\b/.test(low) ? 'Japan' : '';
  const dirMatch = text.match(/directed by ([A-Z][A-Za-z.\s-]{2,36}?)(?:\s+in his|\s+in her|,|\.| and written| starring)/);
  const writerMatch = text.match(/screenplay (?:written )?by ([A-Z][A-Za-z.\s,&-]{2,55}?)(?:\.| The film| It | Produced)/i);
  return {
    languageCode,
    languageName,
    genres: genres.slice(0, 4),
    country,
    director: dirMatch ? dirMatch[1].trim() : '',
    writer: writerMatch ? writerMatch[1].trim() : '',
  };
}

async function fetchWikiJson(url) {
  const r = await fetch(url, {
    signal: AbortSignal.timeout(3000),
    headers: { 'User-Agent': 'AirBluem/4.0 (https://github.com/vyxiro/airbluem)' },
  });
  if (!r.ok) return null;
  return r.json();
}

app.post('/api/meta/enrich', async (req, res) => {
  try {
    const {
      title = '',
      year,
      director = '',
      cast = [],
      type = 'movie',
      hasDescription = false,
      imdbId = '',
    } = req.body || {};
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) {
      res.json({});
      return;
    }
    const cacheKey = `${cleanTitle.toLowerCase()}|${year || ''}|${director.toLowerCase()}|${(cast || []).slice(0, 3).map((c) => (typeof c === 'string' ? c : c?.name || '')).join(',')}`;
    const cached = metaEnrichCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < META_ENRICH_TTL) {
      res.json(cached.data);
      return;
    }

    const castNames = (Array.isArray(cast) ? cast : [])
      .map((c) => (typeof c === 'string' ? c : String(c?.name || '')))
      .filter(Boolean)
      .slice(0, 8);

    // 1. Wikipedia film summary (only when missing synopsis/genres/country, or always for language detection)
    const wikiFilmPromise = (async () => {
      try {
        const directSlug = year
          ? `${cleanTitle.replace(/\s+/g, '_')}_(${year}_${type === 'series' ? 'TV_series' : 'film'})`
          : cleanTitle.replace(/\s+/g, '_');
        let summary = await fetchWikiJson(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(directSlug)}`);
        if (!summary?.extract || summary.type === 'disambiguation' || /may refer to:/i.test(summary.extract)) {
          const hint = [cleanTitle, year || '', castNames[0] || '', director || '', type === 'series' ? 'series' : 'film'].filter(Boolean).join(' ');
          const search = await fetchWikiJson(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(hint)}&srlimit=3&format=json`);
          const best = (search?.query?.search || []).find((h) =>
            String(h.title || '').toLowerCase().includes(cleanTitle.toLowerCase().slice(0, Math.min(8, cleanTitle.length))),
          );
          if (best?.title) {
            summary = await fetchWikiJson(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(String(best.title).replace(/\s+/g, '_'))}`);
          } else {
            summary = null;
          }
        }
        return summary?.extract ? summary : null;
      } catch {
        return null;
      }
    })();

    // 2. Real Cast Portrait Photos via Wikipedia REST Summary (zero API key, parallel!)
    const castPhotosPromise = Promise.allSettled(
      castNames.map(async (name) => {
        const data = await fetchWikiJson(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(name.replace(/\s+/g, '_'))}`);
        const img = data?.thumbnail?.source || '';
        return { name, image: img };
      }),
    );

    // 3. IMDb Suggestion fallback for missing imdbId / year / poster
    const imdbSuggestPromise = !imdbId
      ? fetchWikiJson(`https://v3.sg.media-imdb.com/suggestion/${encodeURIComponent(cleanTitle[0].toLowerCase())}/${encodeURIComponent(cleanTitle.toLowerCase().replace(/\s+/g, '_'))}.json`).catch(() => null)
      : Promise.resolve(null);

    const [wikiSummary, castPhotoRes, imdbSug] = await Promise.all([
      wikiFilmPromise,
      castPhotosPromise,
      imdbSuggestPromise,
    ]);

    const castImages = {};
    for (const r of castPhotoRes) {
      if (r.status === 'fulfilled' && r.value.image) {
        castImages[r.value.name] = r.value.image;
      }
    }

    const extract = wikiSummary?.extract || '';
    const parsed = extractFilmDetailsFromText(extract);

    let resolvedImdbId = imdbId || '';
    if (!resolvedImdbId && Array.isArray(imdbSug?.d)) {
      const targetNorm = cleanTitle.toLowerCase().replace(/[^a-z0-9]/g, '');
      const hit = imdbSug.d.find((d) => {
        if (!String(d?.id || '').startsWith('tt')) return false;
        const dn = String(d?.l || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        if (dn !== targetNorm) return false;
        if (year && d?.y && Math.abs(Number(d.y) - Number(year)) > 1) return false;
        if (castNames[0] && d?.s && String(d.s).toLowerCase().includes(castNames[0].split(' ')[0].toLowerCase())) return true;
        return true;
      });
      if (hit?.id) resolvedImdbId = hit.id;
    }

    const data = {
      description: !hasDescription && extract ? extract : undefined,
      genres: parsed.genres,
      languageCode: parsed.languageCode,
      languageName: parsed.languageName,
      country: parsed.country,
      director: parsed.director,
      writer: parsed.writer,
      imdbId: resolvedImdbId || undefined,
      castImages,
      wikiUrl: wikiSummary?.content_urls?.desktop?.page || undefined,
    };
    if (metaEnrichCache.size > 600) metaEnrichCache.clear();
    metaEnrichCache.set(cacheKey, { data, ts: Date.now() });
    res.json(data);
  } catch (err) {
    res.json({ error: err.message });
  }
});

app.post('/api/recommendations', async (req, res) => {
  try {
    const {
      kind = 'forYou',
      imdbId = '',
      title = '',
      type = 'movie',
      genres = [],
      year,
      excludeIds = [],
      limit = 16,
      region = '',
      language = '',
      stateLang = '',
    } = req.body || {};
    const stremioType = type === 'series' ? 'series' : 'movie';
    const cleanGenres = matchValidGenres(genres);
    const excludeSet = new Set(
      [imdbId, ...(Array.isArray(excludeIds) ? excludeIds : [])]
        .filter(Boolean)
        .map((x) => String(x).replace(/^stremio:/, '')),
    );
    const titleNorm = String(title || '').toLowerCase().replace(/[^a-z0-9]/g, '');

    if (kind === 'similar') {
      const targetGenres = cleanGenres.length > 0 ? cleanGenres.slice(0, 2) : ['Action', 'Drama'];
      const langLow = String(language || '').toLowerCase().slice(0, 2);
      const regionalSimTasks = [];
      if (langLow === 'ml') {
        regionalSimTasks.push(
          fetchCatalogSwr('https://tcl65.pythonanywhere.com/catalog/movie/ml_movies_latest.json', 45 * 60_000),
          fetchCatalogSwr('https://indian-regional-catalog.vercel.app/catalog/movie/ml.json', 45 * 60_000),
        );
      } else if (['ta', 'te', 'hi', 'kn', 'bn', 'mr', 'pa'].includes(langLow)) {
        regionalSimTasks.push(
          fetchCatalogSwr(`https://indian-regional-catalog.vercel.app/catalog/${stremioType === 'series' ? 'series' : 'movie'}/${stremioType === 'series' ? `${langLow}_series` : langLow}.json`, 45 * 60_000),
        );
      } else if (langLow === 'ja') {
        regionalSimTasks.push(
          fetchCatalogSwr('https://anime-kitsu.strem.fun/catalog/anime/kitsu-anime-popular.json', 45 * 60_000),
        );
      }

      const tasks = [
        ...regionalSimTasks,
        ...targetGenres.map((g) => fetchCatalogSwr(`${CINEMETA_BASE}/catalog/${stremioType}/imdbRating/genre=${encodeURIComponent(g)}.json`, 60 * 60_000)),
        fetchCatalogSwr(`${CINEMETA_BASE}/catalog/${stremioType}/top.json`, 60 * 60_000),
        fetchCatalogSwr(`${TRAKT_BASE}/catalog/trakt/${stremioType === 'series' ? 'trakt_trending_series' : 'trakt_trending_movies'}.json`, 45 * 60_000),
      ];
      const settled = await Promise.allSettled(tasks);
      const pool = new Map();
      settled.forEach((s, idx) => {
        if (s.status !== 'fulfilled') return;
        const isRegionalSource = idx < regionalSimTasks.length;
        for (const m of s.value?.metas || []) {
          const item = normalizeMetaForRec(m, stremioType);
          if (!item || excludeSet.has(item.imdbId)) continue;
          if (titleNorm && item.title.toLowerCase().replace(/[^a-z0-9]/g, '') === titleNorm) continue;
          if (!pool.has(item.imdbId)) {
            pool.set(item.imdbId, { item, isRegionalSource });
          } else if (isRegionalSource) {
            pool.get(item.imdbId).isRegionalSource = true;
          }
        }
      });
      const targetGenreSet = new Set(cleanGenres.map((g) => g.toLowerCase()));
      const baseYear = Number(year) || 0;
      const scored = Array.from(pool.values()).map(({ item, isRegionalSource }) => {
        let s = (item.score || 6.5) * 3.5;
        if (isRegionalSource) s += 85;
        const itemGenres = (item.tags || []).map((g) => g.toLowerCase());
        let overlap = 0;
        for (const ig of itemGenres) {
          if (targetGenreSet.has(ig)) overlap++;
        }
        s += overlap * 32;
        if (baseYear > 1950 && item.year) {
          const diff = Math.abs(baseYear - item.year);
          if (diff <= 4) s += 18;
          else if (diff <= 10) s += 10;
          else if (diff <= 20) s += 4;
        }
        return { item, score: s };
      });
      scored.sort((a, b) => b.score - a.score);
      res.json({ items: scored.slice(0, Math.min(24, Number(limit) || 16)).map((x) => x.item) });
      return;
    }

    // kind === 'forYou' — IMDb Daily Top 10 + State-Level Priority + Region Trending + Personalized Picks
    const regionCode = String(region || '').toUpperCase();
    const effStateLang = String(stateLang || '').toLowerCase().slice(0, 2);
    const STATE_LABELS = {
      ml: 'Malayalam · Kerala',
      ta: 'Tamil · Tamil Nadu',
      te: 'Telugu · Telangana/AP',
      kn: 'Kannada · Karnataka',
      bn: 'Bengali · West Bengal',
      mr: 'Marathi · Maharashtra',
      gu: 'Gujarati · Gujarat',
      pa: 'Punjabi · Punjab',
      hi: 'Hindi · India',
      ja: 'Anime · Japan',
      ko: 'Korean · South Korea',
    };
    const stateTask =
      effStateLang === 'ml'
        ? fetchCatalogSwr('https://tcl65.pythonanywhere.com/catalog/movie/ml_movies_latest.json', 45 * 60_000)
        : ['ta', 'te', 'hi', 'kn', 'bn', 'mr', 'gu', 'pa'].includes(effStateLang)
          ? fetchCatalogSwr(`https://indian-regional-catalog.vercel.app/catalog/movie/${effStateLang}.json`, 45 * 60_000)
          : effStateLang === 'ja'
            ? fetchCatalogSwr('https://anime-kitsu.strem.fun/catalog/anime/kitsu-anime-trending.json', 45 * 60_000)
            : Promise.resolve({ metas: [] });
    const regionalTask =
      regionCode === 'IN'
        ? fetchCatalogSwr(`${INDIASTREAMS_BASE}/catalog/movie/trendingmovies.json`, 45 * 60_000)
        : regionCode === 'JP'
          ? fetchCatalogSwr('https://anime-kitsu.strem.fun/catalog/anime/kitsu-anime-trending.json', 45 * 60_000)
          : Promise.resolve({ metas: [] });

    const [traktMov, traktSer, imdbTopMov, imdbTopSer, indiaRec, regionalRes, stateRes] = await Promise.allSettled([
      fetchCatalogSwr(`${TRAKT_BASE}/catalog/trakt/trakt_trending_movies.json`, 30 * 60_000),
      fetchCatalogSwr(`${TRAKT_BASE}/catalog/trakt/trakt_trending_series.json`, 30 * 60_000),
      fetchCatalogSwr(`${CINEMETA_BASE}/catalog/movie/imdbRating.json`, 60 * 60_000),
      fetchCatalogSwr(`${CINEMETA_BASE}/catalog/series/imdbRating.json`, 60 * 60_000),
      fetchCatalogSwr(`${INDIASTREAMS_BASE}/catalog/movie/recmov.json`, 60 * 60_000),
      regionalTask,
      stateTask,
    ]);

    const collect = (settledRes, fallbackType, maxN = 24) => {
      if (settledRes.status !== 'fulfilled') return [];
      const out = [];
      const seen = new Set();
      for (const m of settledRes.value?.metas || []) {
        const item = normalizeMetaForRec(m, fallbackType);
        if (!item || seen.has(item.imdbId)) continue;
        seen.add(item.imdbId);
        out.push(item);
        if (out.length >= maxN) break;
      }
      return out;
    };

    const dailyMovies = collect(traktMov, 'movie', 24);
    const dailySeries = collect(traktSer, 'series', 24);
    const topRatedMovies = collect(imdbTopMov, 'movie', 24).sort((a, b) => (b.score || 0) - (a.score || 0));
    const topRatedSeries = collect(imdbTopSer, 'series', 24).sort((a, b) => (b.score || 0) - (a.score || 0));
    const curRec = collect(indiaRec, 'movie', 24);
    const regionalTrending = collect(regionalRes, 'movie', 20);
    const stateTrending = collect(stateRes, 'movie', 20);
    const stateLabel = stateTrending.length > 0 ? STATE_LABELS[effStateLang] || '' : '';

    // Personalize Recommended For You using user's history/bookmark genres + gentle state boost
    const userGenres = new Set(cleanGenres.map((g) => g.toLowerCase()));
    const stateIdSet = new Set(stateTrending.map((x) => x.imdbId));
    const combinedMap = new Map();
    for (const item of [...dailyMovies, ...dailySeries, ...topRatedMovies, ...topRatedSeries, ...curRec, ...regionalTrending, ...stateTrending.slice(0, 6)]) {
      if (!excludeSet.has(item.imdbId) && !combinedMap.has(item.imdbId)) {
        combinedMap.set(item.imdbId, item);
      }
    }
    const forYou = Array.from(combinedMap.values())
      .map((item) => {
        let s = (item.score || 6.8) * 4;
        if (userGenres.size > 0) {
          for (const g of item.tags || []) {
            if (userGenres.has(g.toLowerCase())) s += 26;
          }
        }
        if (stateIdSet.has(item.imdbId)) s += 8;
        if (item.year && item.year >= 2024) s += 8;
        return { item, score: s };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 20)
      .map((x) => x.item);

    // Blend Daily Top 10 (movies + series)
    const dailyTop10 = [];
    const topSeen = new Set();
    for (let i = 0; i < 10; i++) {
      for (const candidate of [dailyMovies[i], dailySeries[i]]) {
        if (candidate && !topSeen.has(candidate.imdbId)) {
          topSeen.add(candidate.imdbId);
          dailyTop10.push(candidate);
        }
      }
    }

    res.json({
      dailyTop10: dailyTop10.slice(0, 10),
      dailyMovies,
      dailySeries,
      topRatedMovies,
      topRatedSeries,
      regionalTrending,
      stateTrending,
      stateLabel,
      stateLang: effStateLang,
      region: regionCode || 'GLOBAL',
      forYou,
    });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.get('/api/skip', async (req, res) => {
  const { imdbId, season, episode } = req.query;
  if (!imdbId || !season || !episode) {
    res.json({ segments: [] });
    return;
  }
  const cacheKey = `skip:${imdbId}:${season}:${episode}`;
  const cached = getCached(cacheKey);
  if (cached) {
    res.json({ segments: cached });
    return;
  }
  try {
    const url = `https://api.introdb.app/segments?imdb_id=${encodeURIComponent(String(imdbId))}&season=${encodeURIComponent(String(season))}&episode=${encodeURIComponent(String(episode))}`;
    const r = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!r.ok) {
      res.json({ segments: [] });
      return;
    }
    const data = await r.json();
    const segments = [];
    for (const [key, label] of [
      ['intro', 'Intro'],
      ['recap', 'Recap'],
      ['outro', 'Outro'],
    ]) {
      const seg = data?.[key];
      if (seg && typeof seg.start_sec === 'number' && typeof seg.end_sec === 'number' && seg.end_sec > seg.start_sec) {
        segments.push({ type: key, label, startSec: seg.start_sec, endSec: seg.end_sec });
      }
    }
    setCached(cacheKey, segments, 60 * 60 * 1000);
    res.json({ segments });
  } catch {
    res.json({ segments: [] });
  }
});

// ── Serve Production Build If Present ───────────────────────────────────────

const distDir = path.join(ROOT_DIR, 'dist');
try {
  await fs.access(path.join(distDir, 'index.html'));
  app.use(
    express.static(distDir, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html') || filePath.endsWith('sw.js')) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    }),
  );
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.sendFile(path.join(distDir, 'index.html'));
  });
} catch {
  // Dev mode uses Vite server on :5173
}

const PORT = Number(process.env.PORT || 4747);
cleanupOrphanedVlcCache()
  .then(() => ensureAllLibrariesBootstrapped())
  .then((s) => {
    if (s?.settings) {
      applyDohSettings({
        enabled: s.settings.dohEnabled,
        provider: s.settings.dohProvider,
        customUrl: s.settings.dohCustomUrl,
      });
    }
  })
  .catch(() => {})
  .finally(() => {
    app.listen(PORT, () => {
      console.log(`AirBluem API & Proxy server running at http://localhost:${PORT} (http://127.0.0.1:${PORT})`);
      void warmOnBoot();
    });
  });
