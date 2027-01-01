import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Agent, fetch as undiciFetch } from 'undici';
import { airbluemDnsLookup } from './dohResolver.mjs';
import { DATA_DIR, isAllowedAddon, isAllowedExtension, isAllowedNuvioScraper, loadState } from './storage.mjs';
import { invokeSkyPlugin } from './skyJsEngine.mjs';
import { runNuvioScraper } from './nuvioEngine.mjs';
import {
  encodeBase64UrlJson,
  isAllowedPublicUrl,
  isProbableHtmlPageUrl,
  prewarmStreamUrl,
  resolveMagicStreamUrl,
  unpackProxyTarget,
} from './proxy.mjs';

const STATS_FILE = path.join(DATA_DIR, 'provider-stats.json');
const DEFAULT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const LOW_MEM_MODE = Boolean(process.env.RENDER || process.env.LOW_MEM === '1' || os.totalmem() < 1536 * 1024 * 1024);

const probePool = new Agent({
  connections: LOW_MEM_MODE ? 16 : 48,
  pipelining: 1,
  keepAliveTimeout: 30_000,
  connect: { timeout: 3500, family: 4, lookup: airbluemDnsLookup },
});

const LANG_MATCHERS = [
  ['English', /(?:\benglish\b|[\[\(\s|/+_-]eng(?=$|[\s\])|/+_-]))/i],
  ['Hindi', /(?:\bhindi\b|[\[\(\s|/+_-]hin(?=$|[\s\])|/+_-]))/i],
  ['Tamil', /(?:\btamil\b|[\[\(\s|/+_-]tam(?=$|[\s\])|/+_-]))/i],
  ['Telugu', /(?:\btelugu\b|[\[\(\s|/+_-]tel(?=$|[\s\])|/+_-]))/i],
  ['Malayalam', /(?:\bmalayalam\b|[\[\(]\s*mal\s*[\]\)])/i],
  ['Kannada', /(?:\bkannada\b|[\[\(\s|/+_-]kan(?=$|[\s\])|/+_-]))/i],
  ['Bengali', /(?:\bbengali\b|\bbangla\b|[\[\(]\s*ben\s*[\]\)])/i],
  ['Punjabi', /(?:\bpunjabi\b|[\[\(]\s*(?:pun|pan)\s*[\]\)])/i],
  ['Marathi', /(?:\bmarathi\b|[\[\(]\s*mar\s*[\]\)])/i],
  ['Japanese', /(?:\bjapanese\b|[\[\(\s|/+_-](?:jpn|jap)(?=$|[\s\])|/+_-]))/i],
  ['Korean', /(?:\bkorean\b|[\[\(\s|/+_-]kor(?=$|[\s\])|/+_-]))/i],
  ['Spanish', /(?:\bspanish\b|\blatino\b|\bcastellano\b|[\[\(]\s*(?:esp|spa)\s*[\]\)])/i],
  ['French', /(?:\bfrench\b|\bvostfr\b|[\[\(]\s*(?:fre|fra|vf)\s*[\]\)])/i],
  ['German', /(?:\bgerman\b|\bdeutsch\b|[\[\(]\s*(?:ger|deu)\s*[\]\)])/i],
  ['Italian', /(?:\bitalian\b|[\[\(]\s*ita\s*[\]\)])/i],
  ['Portuguese', /(?:\bportuguese\b|\bdublado\b|[\[\(]\s*por\s*[\]\)])/i],
  ['Arabic', /(?:\barabic\b|[\[\(]\s*ara\s*[\]\)])/i],
  ['Indonesian', /\b(?:indonesian|sub[\s._-]*indo)\b/i],
  ['Turkish', /(?:\bturkish\b|[\[\(]\s*tur\s*[\]\)])/i],
  ['Russian', /(?:\brussian\b|[\[\(]\s*rus\s*[\]\)])/i],
];

const SHORT_CODE_LANGS = [
  ['English', /[\[\(]\s*en\s*[\]\)]/i],
  ['Hindi', /[\[\(]\s*hi\s*[\]\)]/i],
  ['Tamil', /[\[\(]\s*ta\s*[\]\)]/i],
  ['Telugu', /[\[\(]\s*te\s*[\]\)]/i],
  ['Malayalam', /[\[\(]\s*ml\s*[\]\)]/i],
  ['Kannada', /[\[\(]\s*kn\s*[\]\)]/i],
  ['Japanese', /[\[\(]\s*ja\s*[\]\)]/i],
  ['Korean', /[\[\(]\s*ko\s*[\]\)]/i],
];

const EMOJI_AUDIO_CODES = [
  ['English', /\b(?:en|eng|english)\b/i],
  ['Hindi', /\b(?:hi|hin|hindi)\b/i],
  ['Tamil', /\b(?:ta|tam|tamil)\b/i],
  ['Telugu', /\b(?:te|tel|telugu)\b/i],
  ['Malayalam', /\b(?:ml|mal|malayalam)\b/i],
  ['Kannada', /\b(?:kn|kan|kannada)\b/i],
  ['Bengali', /\b(?:bn|ben|bengali|bangla)\b/i],
  ['Punjabi', /\b(?:pa|pan|pun|punjabi)\b/i],
  ['Marathi', /\b(?:mr|mar|marathi)\b/i],
  ['Japanese', /\b(?:ja|jpn|jap|japanese)\b/i],
  ['Korean', /\b(?:ko|kor|korean)\b/i],
  ['Spanish', /\b(?:es|spa|esp|spanish|latino|castellano)\b/i],
  ['French', /\b(?:fr|fre|fra|french|vf|vostfr)\b/i],
  ['German', /\b(?:de|ger|deu|german|deutsch)\b/i],
  ['Italian', /\b(?:it|ita|italian)\b/i],
  ['Portuguese', /\b(?:pt|por|portuguese|dublado)\b/i],
  ['Arabic', /\b(?:ar|ara|arab|arabic)\b/i],
  ['Indonesian', /\b(?:id|ind|indo|indonesian)\b/i],
  ['Turkish', /\b(?:tr|tur|turkish)\b/i],
  ['Russian', /\b(?:ru|rus|russian)\b/i],
];

function stripSubtitleMentions(text) {
  return String(text || '')
    .replace(/💬[^•|\n]*/g, ' ')
    .replace(/\b(?:e-?subs?|hard\s*subs?|soft\s*subs?|subtitles?|subs?)\s*[:\-–=]*\s*[^\n|•\]]*/gi, ' ')
    .replace(/\b(?:no\s+subs?|with\s+subs?)\b/gi, ' ');
}

export function detectStreamLanguages(stream) {
  const rawCombined = [
    stream?.audio,
    stream?.language,
    stream?.lang,
    stream?.source,
    stream?.quality,
    stream?.description,
  ]
    .filter(Boolean)
    .join(' ');

  const languages = [];

  // 1. Parse explicit 🔊 emoji audio badge (e.g. "🔊 en", "🔊 hi", "🔊 eng/hin", "🔊 English/Tamil")
  const speakerMatches = rawCombined.match(/🔊[^•|\n]*/g) || [];
  for (const seg of speakerMatches) {
    for (const [label, re] of EMOJI_AUDIO_CODES) {
      if (re.test(seg) && !languages.includes(label)) {
        languages.push(label);
      }
    }
  }

  // 2. Scan cleaned header text (with 💬 and subtitle clauses removed)
  const hay = stripSubtitleMentions(rawCombined).replace(/🔊[^•|\n]*/g, ' ');
  for (const [label, re] of LANG_MATCHERS) {
    if (re.test(hay) && !languages.includes(label)) {
      languages.push(label);
    }
  }
  for (const [label, re] of SHORT_CODE_LANGS) {
    if (re.test(hay) && !languages.includes(label)) {
      languages.push(label);
    }
  }

  const explicitDual = /\b(dual[\s._-]*audio|multi[\s._-]*audio|dual\s*lang|multi\s*lang|multi\s*dub|hin[\s._+&/-]+eng|eng[\s._+&/-]+hin)\b/i.test(
    `${speakerMatches.join(' ')} ${hay}`,
  );
  const isDualAudio = explicitDual || languages.length >= 2;

  return { languages, isDualAudio };
}

// Priority Wave-1 empirically verified 4/4-hit-rate scrapers (tested across Inception, Die Hard, LDR, BB)
const PRIORITY_NUVIO_IDS = [
  'streamflix',
  '4khdhub',
  'movy',
  'movix-vf',
  'cinehd',
  'myembed',
  'ds-fusion-movies',
  'cinejoy',
  'movienerds',
  'vaplayer',
  'vidrock',
  'desiflix',
  'ds-arc018',
  'dahmermovies-tv',
  'movieblast',
  'hdhub4u',
  'moviesdrive',
  'thugtv',
  'moviesmod',
  'dahmermovies',
  '7movies',
  'papadustream',
  'hianime',
  'animepahe',
  'anizone',
  'moviebox',
];

// Event-loop-blocking / dead upstream scrapers demoted so fast verified providers never starve
const DEMOTED_NUVIO_IDS = new Set([
  'netmirror',
  'einthusan',
  'cinebros',
  'yflix',
  'vixsrc',
  'vidfast',
  'videasy',
  'catflix',
  'vidlink',
  'uhdmovies',
  'bingr',
  'castle',
]);

// Empirically verified working SkyStream plugins first; dead-DNS packages (netmirror/cinehd) stay at the tail
const PRIORITY_SKY_PACKAGES = [
  'dev.akash.stars.4khd',
  'com.igris.repo.movies4u',
  'dev.akash.stars.hdhub4u',
  'com.igris.repo.castletv',
  'com.kaleo.castletv',
  'com.hicine.skystream',
  'dev.akash.stars.moviesdrive',
  'com.igris.repo.anilight',
  'com.igris.repo.hianime',
  'com.igris.repo.animesky',
  'com.arranoust.anizone',
  'com.igris.repo.anisuge',
  'com.igris.repo.mplayer',
  'dev.airbluem.archive',
  'dev.airbluem.showcase',
  'com.cinezo.skystream',
  'com.bingr.skystream',
  'com.rivestream.plugin',
  'com.vidbox.plugin',
  'com.zxcstream.skystream',
  'com.cinejoy.skystream',
  'com.screenscape.skystream',
  'com.zenix.skystream',
  'com.netmirror.skystream',
  'com.cinehd.skystream',
];

const NON_STREAM_ADDON_RX = /(?:watchhub|tmdbcollections|bettermetadata|made-?by|cinesenseai|familyfiltertv|discussio|watch\.next|anthonybourdain|public[\s._-]*domain)/i;
const DEBRID_ONLY_ADDON_RX = /(?:torrentio|mediafusion|comet|jackettio)/i;
const NICHE_STREAM_SKIP_RX = /(?:dropdrive|layarkaca|katdrama|animeworld|anikage|gokuhd|all[\s._-]*wish|mycima|kurage|frembed|cuevana|witanime|anime4up|arabseed|akwam|faselhd|cimanow|shahid|brellor)/i;

export function shouldSkipStreamProvider({ key = '', name = '', categories = [], hasDebrid = false, isAnime = false, isAsianDrama = false }) {
  const hay = `${key} ${name}`;
  if (NON_STREAM_ADDON_RX.test(hay)) return true;
  if (!hasDebrid && DEBRID_ONLY_ADDON_RX.test(hay)) return true;
  const cats = (categories || []).map((c) => String(c).toLowerCase());
  const isAnimeOnly = cats.length > 0 && cats.every((c) => c.includes('anime'));
  if (!isAnime && isAnimeOnly) return true;
  if (!isAnime && !isAsianDrama && NICHE_STREAM_SKIP_RX.test(hay)) return true;
  return false;
}

const NON_GLOBAL_REPOS = new Set([
  'Arabic Nuvio | الإضافات العربية الشاملة',
  'Arabic Nuvio',
  'PT Nuvio Türkçe',
  'Nuvio SubIndo Providers',
  'UK-Providers-Nuvio',
  'BDIX Providers',
]);

// Plugins that accept {"type":"movie"|"tv","id":tmdbId,"title":...} directly in load()
const TMDB_JSON_SKY_PACKAGES = new Set([
  'com.rivestream.plugin',
  'com.cinehd.skystream',
  'com.vidbox.plugin',
  'com.cinezo.skystream',
  'com.bingr.skystream',
  'com.cinejoy.skystream',
  'com.cinefreak.skystream',
  'com.fmoviess.skystream',
  'com.histream.skystream',
  'com.nxsha.skystream',
  'com.play4u.skystream',
  'com.screenscape.skystream',
  'com.zenix.skystream',
  'com.zxcstream.skystream',
]);

// Bounded in-memory caches
function createTtlCache(maxEntries, ttlMs) {
  const map = new Map();
  return {
    get(key) {
      const entry = map.get(key);
      if (!entry) return null;
      if (Date.now() - entry.at > ttlMs) {
        map.delete(key);
        return null;
      }
      map.delete(key);
      map.set(key, entry);
      return entry.val;
    },
    set(key, val) {
      map.delete(key);
      while (map.size >= maxEntries) map.delete(map.keys().next().value);
      map.set(key, { at: Date.now(), val });
    },
    size() {
      return map.size;
    },
  };
}

const STREAM_CACHE_FILE = path.join(DATA_DIR, 'stream-cache.json');
const STREAM_FRESH_TTL_MS = 15 * 60_000;
const STREAM_STALE_TTL_MS = 2 * 60 * 60_000;

export const streamResultCache = createTtlCache(200, STREAM_STALE_TTL_MS);
const streamResultMeta = new Map(); // cacheKey -> { at }
let streamCacheLoaded = false;
let streamCacheSaveTimer = null;

async function ensureStreamCacheLoaded() {
  if (streamCacheLoaded) return;
  streamCacheLoaded = true;
  try {
    const raw = await fs.readFile(STREAM_CACHE_FILE, 'utf8');
    const obj = JSON.parse(raw);
    const now = Date.now();
    for (const [k, v] of Object.entries(obj || {})) {
      if (v && Array.isArray(v.val) && v.val.length > 0 && now - Number(v.at || 0) < STREAM_STALE_TTL_MS) {
        streamResultCache.set(k, v.val);
        streamResultMeta.set(k, { at: Number(v.at) });
      }
    }
  } catch {
    // first boot or empty cache
  }
}

function saveStreamCacheEntry(key, val) {
  streamResultCache.set(key, val);
  streamResultMeta.set(key, { at: Date.now() });
  if (streamCacheSaveTimer) return;
  streamCacheSaveTimer = setTimeout(async () => {
    streamCacheSaveTimer = null;
    try {
      const out = {};
      const now = Date.now();
      let n = 0;
      for (const [k, meta] of streamResultMeta.entries()) {
        if (n >= 160) break;
        const v = streamResultCache.get(k);
        if (v && now - meta.at < STREAM_STALE_TTL_MS) {
          out[k] = { at: meta.at, val: v };
          n++;
        }
      }
      await fs.writeFile(STREAM_CACHE_FILE, JSON.stringify(out), 'utf8');
    } catch {
      // non-fatal disk write
    }
  }, 1500);
  streamCacheSaveTimer.unref?.();
}

export const searchResultCache = createTtlCache(100, 3 * 60_000);
export const genericHttpCache = createTtlCache(250, 4 * 60_000);

// Adaptive telemetry for provider latency & reliability
let statsLoaded = false;
let providerStats = {};
let saveTimer = null;

async function ensureStatsLoaded() {
  if (statsLoaded) return providerStats;
  statsLoaded = true;
  try {
    const raw = await fs.readFile(STATS_FILE, 'utf8');
    providerStats = JSON.parse(raw) || {};
  } catch {
    providerStats = {};
  }
  return providerStats;
}

function scheduleStatsFlush() {
  if (saveTimer) return;
  saveTimer = setTimeout(async () => {
    saveTimer = null;
    try {
      await fs.mkdir(DATA_DIR, { recursive: true });
      await fs.writeFile(STATS_FILE, JSON.stringify(providerStats, null, 2), 'utf8');
    } catch {
      // Ignore stats persistence errors
    }
  }, 1500);
}

export async function recordProviderStat(providerKey, { ok, latencyMs, streamCount = 0, bestStreamMs = null }) {
  await ensureStatsLoaded();
  const prev = providerStats[providerKey] || {
    avgMs: 2500,
    bestStreamMs: 9999,
    okCount: 0,
    zeroCount: 0,
    failCount: 0,
    consecutiveFails: 0,
    lastHitAt: 0,
    lastFailAt: 0,
  };
  const now = Date.now();
  const clampedMs = Math.max(20, Math.min(latencyMs || 4000, 12000));
  if (ok && streamCount > 0) {
    prev.okCount += 1;
    prev.zeroCount = 0;
    prev.consecutiveFails = 0;
    prev.lastHitAt = now;
    prev.avgMs = Math.round(prev.avgMs * 0.55 + clampedMs * 0.45);
    if (bestStreamMs && bestStreamMs > 0) {
      prev.bestStreamMs = Math.round((prev.bestStreamMs === 9999 ? bestStreamMs : prev.bestStreamMs * 0.5 + bestStreamMs * 0.5));
    }
  } else if (ok) {
    prev.zeroCount = (prev.zeroCount || 0) + 1;
    prev.avgMs = Math.round(prev.avgMs * 0.7 + clampedMs * 0.3);
  } else {
    prev.failCount += 1;
    prev.consecutiveFails += 1;
    prev.lastFailAt = now;
  }
  providerStats[providerKey] = prev;
  scheduleStatsFlush();
}

function isCoolingDown(providerKey) {
  // Never completely blacklist core Wave-1 providers (a brief Render CPU spike must never cause streams=0!)
  const rawId = providerKey.includes(':') ? providerKey.split(':')[1] : providerKey;
  if (PRIORITY_NUVIO_IDS.slice(0, 12).includes(rawId) || PRIORITY_SKY_PACKAGES.slice(0, 10).includes(rawId)) {
    return false;
  }
  const st = providerStats[providerKey];
  if (!st) return false;
  if (st.consecutiveFails >= 6 && Date.now() - st.lastFailAt < 60_000) {
    return true;
  }
  return false;
}

export function getProviderPriorityScore(providerKey, defaultTierIndex = 999) {
  const st = providerStats[providerKey];
  const rawId = providerKey.includes(':') ? providerKey.split(':')[1] : providerKey;
  const isCorePriority = PRIORITY_NUVIO_IDS.slice(0, 12).includes(rawId) || PRIORITY_SKY_PACKAGES.slice(0, 10).includes(rawId);
  let score = defaultTierIndex < 999 ? 1400 - defaultTierIndex * 24 : 180;
  if (st) {
    if (st.okCount > 0) score += 140 + Math.min(st.okCount * 55, 500);
    score -= Math.min((st.zeroCount || 0) * 45, isCorePriority ? 180 : 450);
    score -= Math.min(st.consecutiveFails * 130, isCorePriority ? 220 : 650);
    score += Math.max(0, 350 - Math.round(st.avgMs / 10));
    if (st.bestStreamMs < 2000) score += Math.max(0, 280 - Math.round(st.bestStreamMs / 4));
  }
  return score;
}

export async function getAllProviderMetrics() {
  await ensureStatsLoaded();
  return providerStats;
}

function detectRealUrlQuality(rawUrl = '', qStr = '', sourceStr = '') {
  const u = String(rawUrl || '').toLowerCase();
  if (/s2160p|\/2160p?\/|_2160p/.test(u)) return '4K';
  if (/s1080p|\/1080p?\/|_1080p/.test(u)) return '1080p';
  if (/s720p|\/720p?\/|_720p/.test(u)) return '720p';
  if (/s480p|\/480p?\/|_480p/.test(u)) return '480p';
  const txt = `${qStr} ${sourceStr}`.toLowerCase();
  if (/2160p|4k|uhd/.test(txt)) return '4K';
  if (/1080p|fhd/.test(txt)) return '1080p';
  if (/720p|hd/.test(txt)) return '720p';
  if (/480p|sd/.test(txt)) return '480p';
  return qStr || 'Auto';
}

function parseQualityScore(qStr = '', sourceStr = '', rawUrl = '') {
  const realQ = detectRealUrlQuality(rawUrl, qStr, sourceStr).toLowerCase();
  if (/2160p|4k|uhd/.test(realQ)) return 400;
  if (/1080p|fhd/.test(realQ)) return 310;
  if (/720p|hd/.test(realQ)) return 220;
  if (/480p|sd/.test(realQ)) return 140;
  if (/360p|240p/.test(realQ)) return 40;
  return 180;
}

// Prefer true OG masters (REMUX / BluRay / WEB-DL / high-bitrate CDNs) and penalize blurry Castle/hscow & fake-1080p encodes
export function parseClarityBonus(txt = '') {
  const s = String(txt || '').toLowerCase();
  let bonus = 0;

  // Source master quality & empirically verified high-bitrate crisp CDNs
  if (/\b(remux|blu[\s._-]*ray|bdrip)\b/.test(s)) bonus += 170;
  else if (/\b(web[\s._-]*dl|amzn|atvp|dsnp|nf\b|netflix|prime|appletv)\b/.test(s)) bonus += 145;
  else if (/\b(webrip|hdrip|hdtv|brrip)\b/.test(s)) bonus += 85;
  if (/\b(ddp[\s._-]*5\.?1|atmos|truehd|dts[\s._-]*hd|flac)\b/.test(s)) bonus += 55;

  // Movy / MovieNerds verified real H.264 high-bitrate streams (5.1 MB/6s 1080p, 2.7 MB/6s 720p!)
  if (/goldenkite\.top|stormhive\.top|solarspark\.top|\bmovy\b/.test(s)) bonus += 120;
  if (/movienerds|criterion|panavision/.test(s)) bonus += 75;

  // Castle / hscow.com serves heavily compressed ~127KB/segment blurry video even when labeled "1080P"!
  if (/hscow\.com|\bcastle\b/.test(s)) bonus -= 260;

  // File-size bitrate check (stops fake blurry 400MB "1080p" encodes!)
  const claims1080 = /1080p|fhd|2160p|4k/.test(s);
  const mbMatch = s.match(/\b(\d{2,4}(?:\.\d+)?)\s*mb\b/);
  const gbMatch = s.match(/\b(\d{1,2}(?:\.\d+)?)\s*gb\b/);
  if (gbMatch) {
    const gb = Number(gbMatch[1]);
    if (gb >= 1.8 && gb <= 18) bonus += 85;
    else if (gb >= 1.0 && gb < 1.8) bonus += 35;
  } else if (mbMatch && claims1080) {
    const mb = Number(mbMatch[1]);
    if (mb > 0 && mb < 700) bonus -= 180;
  }

  // Heavy penalty for blurry theater/screener/re-encode junk
  if (/\b(hdcam|camrip|\bcam\b|hdts|telesync|telecine|dvdscr|screener|\bscr\b|predvd|\br5\b|workprint)\b/.test(s)) bonus -= 360;
  if (/\b(hc[\s._-]*hdrip|line[\s._-]*audio|sample)\b/.test(s)) bonus -= 140;
  if (/\b(yify|yts)\b/.test(s)) bonus -= 95;

  return bonus;
}

export function detectClarityLabel(txt = '') {
  const s = String(txt || '').toLowerCase();
  if (/\b(hdcam|camrip|\bcam\b|hdts|telesync|dvdscr|predvd)\b/.test(s)) return 'CAM';
  if (/\b(remux)\b/.test(s)) return 'OG REMUX';
  if (/\b(blu[\s._-]*ray|bdrip)\b/.test(s)) return 'OG BluRay';
  if (/\b(web[\s._-]*dl|amzn|atvp|dsnp)\b/.test(s)) return 'OG WEB-DL';
  if (/\b(webrip|hdrip)\b/.test(s)) return 'Crisp HD';
  return '';
}

export function rankStreamsList(streams, qualityProfile = 'auto') {
  const scored = [...streams]
    .map((s) => {
      const honestQ = detectRealUrlQuality(s.rawUrl || s.url, s.quality, s.source);
      return honestQ && honestQ !== s.quality ? { ...s, quality: honestQ } : s;
    })
    .map((s) => {
      const isJunkArchive = /public\s*domain|archive\.org/i.test(`${s.provider || ''} ${s.source || ''} ${s.rawUrl || s.url}`);
      const isTinyRes = /\b(240|320|360)p\b/i.test(`${s.quality || ''} ${s.source || ''}`);
      return { ...s, _junkPenalty: isJunkArchive ? 520 : isTinyRes ? 260 : 0 };
    })
    .sort((a, b) => {
      const av = a.verified ? 1 : 0;
      const bv = b.verified ? 1 : 0;
      if (av !== bv) return bv - av;

      const aSpeed = a.latencyMs ?? 3000;
      const bSpeed = b.latencyMs ?? 3000;
      const aQual = parseQualityScore(a.quality, a.source, a.rawUrl || a.url);
      const bQual = parseQualityScore(b.quality, b.source, b.rawUrl || b.url);

      const aRaw = `${a.rawUrl || a.url} ${a.source || ''} ${a.quality || ''} ${a.description || ''}`;
      const bRaw = `${b.rawUrl || b.url} ${b.source || ''} ${b.quality || ''} ${b.description || ''}`;
      const aClarity = parseClarityBonus(aRaw);
      const bClarity = parseClarityBonus(bRaw);

      if (qualityProfile === 'tv_hq') {
        const tvFormatBonus = (txt, isHls) => {
          let bonus = isHls || /\.m3u8(\?|$)/i.test(txt) ? 70 : /\.mp4(\?|$)/i.test(txt) ? 55 : /\.(mkv|avi)(\?|$)/i.test(txt) ? 10 : 0;
          if (/\/h265\/|[._-]h265|hevc|x265|10bit/i.test(txt)) bonus -= 40;
          return bonus;
        };
        const aScore = aQual * 2.4 + aClarity - aSpeed * 0.04 + tvFormatBonus(aRaw, a.isHls) - a._junkPenalty;
        const bScore = bQual * 2.4 + bClarity - bSpeed * 0.04 + tvFormatBonus(bRaw, b.isHls) - b._junkPenalty;
        return bScore - aScore;
      }

      if (qualityProfile === 'data_saver') {
        const saverQual = (q) => (q === 220 ? 360 : q === 140 ? 295 : q === 310 ? 210 : q === 400 ? 60 : q === 40 ? 20 : 200);
        const saverBonus = (txt, isHls) => {
          let bonus = isHls || /\.m3u8(\?|$)/i.test(txt) ? 140 : /\.mp4(\?|$)/i.test(txt) ? 70 : /\.(mkv|avi)(\?|$)/i.test(txt) ? -320 : 0;
          if (/\/h265\/|[._-]h265|hevc|x265|10bit/i.test(txt)) bonus -= 500;
          return bonus;
        };
        const aScore = saverQual(aQual) + aClarity * 1.15 - aSpeed * 0.22 + saverBonus(aRaw, a.isHls) - a._junkPenalty;
        const bScore = saverQual(bQual) + bClarity * 1.15 - bSpeed * 0.22 + saverBonus(bRaw, b.isHls) - b._junkPenalty;
        return bScore - aScore;
      }

      const autoQual = (q) => (q === 310 ? 390 : q === 400 ? 315 : q === 220 ? 235 : q === 140 ? 120 : q === 40 ? 30 : 180);
      const formatBonus = (txt, isHls) => {
        let bonus = isHls || /\.m3u8(\?|$)/i.test(txt) ? 110 : /\.mp4(\?|$)/i.test(txt) ? 45 : /\.(mkv|avi)(\?|$)/i.test(txt) ? -180 : 0;
        if (/\/h265\/|[._-]h265|hevc|x265|10bit/i.test(txt)) bonus -= 420;
        return bonus;
      };
      const aScore = autoQual(aQual) + aClarity - aSpeed * 0.14 + formatBonus(aRaw, a.isHls) - a._junkPenalty;
      const bScore = autoQual(bQual) + bClarity - bSpeed * 0.14 + formatBonus(bRaw, b.isHls) - b._junkPenalty;
      return bScore - aScore;
    });

  // Interleave diversity: keep top 3 per provider in the primary slots so one dead CDN never hogs all 6 mirrors
  const primary = [];
  const overflow = [];
  const provCount = new Map();
  for (const s of scored) {
    const clean = { ...s };
    delete clean._junkPenalty;
    const pk = clean.providerKey || clean.provider || 'unknown';
    const c = provCount.get(pk) || 0;
    if (c < 3 && s._junkPenalty === 0) {
      primary.push(clean);
      provCount.set(pk, c + 1);
    } else {
      overflow.push(clean);
    }
  }
  return [...primary, ...overflow];
}

async function probeSingleStream(stream) {
  const targetInfo = unpackProxyTarget(stream.url);
  const absUrl = targetInfo.url || stream.rawUrl || stream.url;
  if (!absUrl || absUrl.startsWith('/api/inline-m3u8/')) {
    return {
      ...stream,
      verified: true,
      latencyMs: 5,
      speedLabel: '⚡ Instant',
    };
  }
  if (!isAllowedPublicUrl(absUrl)) return null;

  const headers = {
    'User-Agent': DEFAULT_UA,
    ...(stream.headers || targetInfo.headers || {}),
    Range: 'bytes=0-4095',
  };
  const probeTimeoutMs = LOW_MEM_MODE ? 2500 : 2000;
  const t0 = Date.now();
  try {
    let res = await undiciFetch(absUrl, {
      dispatcher: probePool,
      method: 'GET',
      headers,
      redirect: 'follow',
      signal: AbortSignal.timeout(probeTimeoutMs),
    });
    // Retry once without Range header if edge CDN rejects Range probes (405/416)
    if (res.status === 405 || res.status === 416) {
      await res.body?.cancel?.().catch(() => {});
      const { Range: _dropRange, ...noRangeHeaders } = headers;
      res = await undiciFetch(absUrl, {
        dispatcher: probePool,
        method: 'GET',
        headers: noRangeHeaders,
        redirect: 'follow',
        signal: AbortSignal.timeout(probeTimeoutMs),
      });
    }
    const latencyMs = Date.now() - t0;
    if (res.status >= 400) {
      await res.body?.cancel?.().catch(() => {});
      return { dead: true, key: absUrl };
    }

    const ct = (res.headers.get('content-type') || '').toLowerCase();
    // Peek tiny prefix to eliminate HTML error pages masking as video (e.g. Cloudflare 403 challenges)
    const reader = res.body?.getReader?.();
    let sample = Buffer.alloc(0);
    if (reader) {
      const { value } = await reader.read().catch(() => ({ value: null }));
      await reader.cancel().catch(() => {});
      if (value) sample = Buffer.from(value).subarray(0, 256);
    }
    const textHead = sample.toString('utf8').trimStart();
    if (ct.includes('text/html') && !/#EXTM3U/i.test(textHead)) {
      return { dead: true, key: absUrl };
    }
    if (/^(<!doctype html|<html)/i.test(textHead)) {
      return { dead: true, key: absUrl };
    }

    const isHls =
      ct.includes('mpegurl') ||
      /\.m3u8(\?|$)/i.test(res.url || absUrl) ||
      textHead.startsWith('#EXTM3U');

    // Always route through /api/proxy so CORS, headers & RAM lookahead apply
    const finalHeaders = stream.headers || targetInfo.headers || null;
    const proxiedUrl = stream.url.startsWith('/api/')
      ? stream.url
      : resolveMagicStreamUrl(absUrl, finalHeaders);
    const langMeta = detectStreamLanguages({ ...stream, rawUrl: absUrl });

    const normalizedSubs = Array.isArray(stream.subtitles)
      ? stream.subtitles
          .map((sub, i) => {
            if (!sub || typeof sub !== 'object') return null;
            const u = String(sub.url || sub.file || sub.src || sub.link || '').trim();
            if (!u) return null;
            return {
              id: String(sub.id || `sub_${i}`),
              url: u,
              lang: String(sub.lang || sub.language || 'en'),
              label: String(sub.label || sub.name || sub.lang || `Subtitle ${i + 1}`),
            };
          })
          .filter(Boolean)
      : undefined;

    return {
      ...stream,
      url: proxiedUrl,
      rawUrl: absUrl,
      subtitles: normalizedSubs,
      isHls,
      languages: stream.languages?.length ? stream.languages : langMeta.languages,
      isDualAudio: Boolean(stream.isDualAudio || langMeta.isDualAudio),
      verified: true,
      latencyMs,
      speedLabel:
        latencyMs <= 300
          ? `⚡ ${latencyMs}ms`
          : latencyMs <= 800
            ? `${latencyMs}ms`
            : `${(latencyMs / 1000).toFixed(1)}s`,
    };
  } catch {
    return null;
  }
}

export async function probeStreamsBatch(streams, concurrency = 10) {
  if (!Array.isArray(streams) || streams.length === 0) return [];
  const results = new Array(streams.length).fill(null);
  let idx = 0;
  const workers = Array.from({ length: Math.min(concurrency, streams.length) }, async () => {
    while (idx < streams.length) {
      const i = idx++;
      results[i] = await probeSingleStream(streams[i]);
    }
  });
  await Promise.all(workers);
  return rankStreamsList(results.filter(Boolean));
}

export function sanitizeImdbId(raw) {
  const s = String(raw || '').trim();
  if (/^tt\d{5,12}$/i.test(s)) return s.toLowerCase();
  const m = s.match(/\b(tt\d{5,12})\b/i);
  return m ? m[1].toLowerCase() : '';
}

export async function ensureMediaIds({ title, imdbId, tmdbId, type, year }) {
  const out = {
    title: String(title || '').trim(),
    imdbId: sanitizeImdbId(imdbId),
    tmdbId: tmdbId && /^\d+$/.test(String(tmdbId).trim()) ? String(tmdbId).trim() : '',
    year: year && Number(year) >= 1900 ? Number(year) : undefined,
    type: type === 'series' || type === 'tv' ? 'series' : type === 'anime' ? 'anime' : 'movie',
  };
  if (out.tmdbId && out.imdbId) return out;

  const cType = out.type === 'series' || out.type === 'anime' ? 'series' : 'movie';
  try {
    if (out.imdbId && out.imdbId.startsWith('tt') && !out.tmdbId) {
      const cacheKey = `cm_meta:${cType}:${out.imdbId}`;
      let meta = genericHttpCache.get(cacheKey);
      if (!meta) {
        const res = await undiciFetch(`https://v3-cinemeta.strem.io/meta/${cType}/${encodeURIComponent(out.imdbId)}.json`, {
          dispatcher: probePool,
          signal: AbortSignal.timeout(2500),
        });
        if (res.ok) {
          const j = await res.json();
          meta = j.meta;
          if (meta) genericHttpCache.set(cacheKey, meta);
        }
      }
      if (meta?.moviedb_id) out.tmdbId = String(meta.moviedb_id);
      if (!out.title && meta?.name) out.title = meta.name;
      if (!out.year && meta?.year) out.year = parseInt(String(meta.year).slice(0, 4), 10);
    } else if (!out.imdbId && out.title) {
      const cacheKey = `cm_search:${cType}:${out.title.toLowerCase()}:${out.year || ''}`;
      let first = genericHttpCache.get(cacheKey);
      if (!first) {
        const res = await undiciFetch(
          `https://v3-cinemeta.strem.io/catalog/${cType}/top/search=${encodeURIComponent(out.title)}.json`,
          { dispatcher: probePool, signal: AbortSignal.timeout(2500) },
        );
        if (res.ok) {
          const j = await res.json();
          const metas = Array.isArray(j.metas) ? j.metas : [];
          if (out.year) {
            first = metas.find((m) => String(m?.releaseInfo || m?.year || '').startsWith(String(out.year))) || metas[0];
          } else {
            first = metas[0];
          }
          if (first) genericHttpCache.set(cacheKey, first);
        }
      }
      if (first?.imdb_id || first?.id) {
        out.imdbId = first.imdb_id || first.id;
        return ensureMediaIds(out);
      }
    }
  } catch {
    // Non-fatal ID enrichment
  }
  return out;
}

function normalizeSkyStreamList(rawStreams, plugin) {
  if (!Array.isArray(rawStreams)) return [];
  return rawStreams
    .filter((s) => s && s.url && !String(s.url).startsWith('magnet:') && !isProbableHtmlPageUrl(s.rawUrl || s.url))
    .map((s) => ({
      url: resolveMagicStreamUrl(String(s.url), s.headers || null),
      rawUrl: String(s.rawUrl || s.url),
      source: s.source || plugin.name,
      quality: s.quality || 'Auto',
      headers: s.headers || null,
      subtitles: Array.isArray(s.subtitles) ? s.subtitles : [],
      provider: plugin.name,
      providerKey: `sky:${plugin.packageName}`,
    }));
}

export function scoreTitleMatch(candidateTitle, targetTitle, candidateYear = null, targetYear = null) {
  const RELEASE_NOISE_RX =
    /\b(?:uncut|unrated|extended|remastered|directors?\s*cut|theatrical|web[\s._-]*dl|web[\s._-]*rip|bluray|blu[\s._-]*ray|bdrip|brrip|hdrip|hdcam|camrip|predvd|dvdrip|hdtv|x264|x265|h[\s._-]*264|h[\s._-]*265|hevc|av1|10[\s._-]*bit|8[\s._-]*bit|aac|ac3|eac3|ddp?[\s._-]*5[\s._-]*1|atmos|dts|truehd|flac|mp3|dual[\s._-]*audio|multi[\s._-]*audio|multi[\s._-]*sub|esubs?|hc[\s._-]*sub|hindi|english|tamil|telugu|malayalam|kannada|bengali|marathi|punjabi|gujarati|korean|japanese|chinese|spanish|french|german|dubbed|org|hq|hd|fhd|uhd|sdr|hdr(?:10\+?)?|dv|dolby\s*vision|2160p|1080p|720p|480p|360p|4k|full\s*movie|nf|amzn|dsnp|jio|hotstar|hs|zee5|sony(?:liv)?|atvp|max|hmax|mubi)\b/gi;
  const extractYear = (s) => {
    const m = String(s || '').match(/[\(\[\s._-]((?:19|20)\d{2})(?:[\)\]\s._-]|$)/);
    return m ? Number(m[1]) : 0;
  };
  const extractSequelToken = (s) => {
    const clean = String(s || '').toLowerCase().trim();
    const wordMap = { two: '2', three: '3', four: '4', five: '5', ii: '2', iii: '3', iv: '4', v: '5', vi: '6' };
    const part = clean.match(/\b(?:part|vol(?:ume)?|chapter|season)\s*([2-9]|1\d|two|three|four|five|ii|iii|iv|v|vi)\b/);
    if (part) return wordMap[part[1]] || part[1];
    // Catch standalone sequel digits/romans anywhere after the title's first word (e.g. "Pushpa 2 The Rule")
    const midNum = clean.match(/^[a-z0-9]+\s+(?:[a-z]+\s+){0,2}([2-9]|ii|iii|iv|v|vi)(?:\s|$)/);
    if (midNum) return wordMap[midNum[1]] || midNum[1];
    return '';
  };
  const norm = (s) =>
    String(s || '')
      .toLowerCase()
      .replace(/['’]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const rawCand = String(candidateTitle || '');
  const rawTarg = String(targetTitle || '');
  const targetHasBrackets = /\[/.test(rawTarg);
  const cYear = Number(String(candidateYear || '').match(/\b(19|20)\d{2}\b/)?.[0] || 0) || extractYear(rawCand);
  const tYear = Number(String(targetYear || '').match(/\b(19|20)\d{2}\b/)?.[0] || 0) || extractYear(rawTarg);

  const cleanReleaseTitle = (s, isTarget = false) => {
    let out = String(s || '');
    if (!targetHasBrackets) {
      out = out.replace(/\[[^\]]*\]/g, ' ');
    }
    if (!isTarget) {
      // Remove parenthetical tags & release noise first, then strip standalone year ONLY if non-empty title remains
      // (preserves numeric titles like "1917" / "2012"!)
      out = out.replace(/\([^)]*\)/g, ' ');
      const noNoise = out
        .replace(RELEASE_NOISE_RX, ' ')
        .replace(/\b\d+(?:\.\d+)?\s*(?:gb|mb)\b/gi, ' ')
        .replace(/\b(?:and|&|with|in|of|the)\b$/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (noNoise.length >= 2) out = noNoise;
      const targetNorm = norm(rawTarg);
      if (norm(out) !== targetNorm) {
        const noYear = out.replace(/\b(?:19|20)\d{2}\b/g, ' ').replace(/\s+/g, ' ').trim();
        if (noYear.length >= 2) out = noYear;
      }
    } else {
      out = out.replace(/\([^)]*\b(?:full\s*movie|hindi|english|tamil|telugu|malayalam|kannada|dubbed|dual\s*audio)\b[^)]*\)/gi, ' ');
    }
    return norm(out);
  };

  const a = cleanReleaseTitle(rawCand, false);
  const b = cleanReleaseTitle(rawTarg, true);
  if (!a || !b) return 0;

  let base = 0;
  if (a === b) {
    base = 100;
  } else {
    const aTokens = a.split(' ').filter(Boolean);
    const bTokens = b.split(' ').filter(Boolean);
    const aSet = new Set(aTokens);
    const bSet = new Set(bTokens);
    let overlap = 0;
    for (const t of bSet) {
      if (aSet.has(t)) overlap++;
    }
    const allTargetPresent = bTokens.every((t) => aSet.has(t));
    const f1 = (2 * overlap) / Math.max(1, aSet.size + bSet.size);
    if (f1 >= 0.99) base = 96;
    else if (allTargetPresent && aTokens.length <= bTokens.length + 3) base = Math.max(82, Math.round(f1 * 100));
    else if (allTargetPresent && a.startsWith(b)) base = Math.max(76, Math.round(f1 * 96));
    else if (a.includes(b) || b.includes(a)) base = Math.round(f1 * 90);
    else base = Math.round(f1 * 80);
  }

  // Sequel / Part guard: prevent "Pushpa 2" matching "Pushpa" or "Dune" matching "Dune Part Two"
  const cSeq = extractSequelToken(a);
  const tSeq = extractSequelToken(b);
  if (cSeq !== tSeq) {
    base -= 52;
  }

  // Year guard: reject remakes / unrelated titles with mismatched release years
  if (cYear && tYear) {
    const diff = Math.abs(cYear - tYear);
    if (diff === 0) base += 18;
    else if (diff === 1) base += 8;
    else if (diff >= 2) base -= 55;
  }

  return base;
}

async function resolveSingleSkyHitStreams(plugin, hit, season, episode, prefs) {
  let loaded = await invokeSkyPlugin(plugin, 'load', [hit.url], null, { timeoutMs: 4800, preferences: prefs }).catch(() => null);
  let rawStreams = [];
  if (!loaded) {
    rawStreams = await invokeSkyPlugin(plugin, 'loadStreams', [hit.url], null, { timeoutMs: 4800, preferences: prefs }).catch(() => []);
  } else if (Array.isArray(loaded.streams) && loaded.streams.length > 0) {
    rawStreams = loaded.streams;
  } else {
    const eps = Array.isArray(loaded.episodes) ? loaded.episodes : [];
    const targetEp =
      season && episode
        ? eps.find((e) => Number(e.season) === Number(season) && Number(e.episode) === Number(episode)) || eps[0]
        : eps[0];
    if (targetEp?.streams?.length) {
      rawStreams = targetEp.streams;
    } else if (targetEp?.url) {
      rawStreams = await invokeSkyPlugin(plugin, 'loadStreams', [targetEp.url], null, { timeoutMs: 4800, preferences: prefs }).catch(() => []);
    }
  }

  const normalized = normalizeSkyStreamList(rawStreams, plugin);
  const hitLangs = detectStreamLanguages({ source: hit.title }).languages;
  if (hitLangs.length === 0) return normalized;

  const langTag = hitLangs.join('/');
  return normalized.map((s) => {
    const existing = detectStreamLanguages(s).languages;
    const mergedLangs = existing.length > 0 ? existing : hitLangs;
    const hasTagInSource = hitLangs.every((l) => String(s.source || '').toLowerCase().includes(l.toLowerCase()));
    return {
      ...s,
      source: hasTagInSource ? s.source : `${s.source} [${langTag}]`,
      languages: mergedLangs,
      isDualAudio: mergedLangs.length >= 2,
    };
  });
}

async function runSingleSkyStreamLookup(plugin, media, season, episode, prefsMap) {
  const t0 = Date.now();
  const key = `sky:${plugin.packageName}`;
  const prefs = prefsMap?.[plugin.packageName] || {};
  try {
    const mediaType = media.type === 'series' || media.type === 'anime' ? 'tv' : 'movie';
    let loaded = null;

    // Fast path: TMDB JSON plugins skip redundant search round-trip when tmdbId is known!
    if (TMDB_JSON_SKY_PACKAGES.has(plugin.packageName) && media.tmdbId && /^\d+$/.test(media.tmdbId)) {
      const directPayload = JSON.stringify({
        type: mediaType,
        id: Number(media.tmdbId),
        title: media.title,
      });
      loaded = await invokeSkyPlugin(plugin, 'load', [directPayload], null, { timeoutMs: 3600, preferences: prefs }).catch(() => null);
    }

    if (!loaded) {
      const hits = await invokeSkyPlugin(plugin, 'search', [media.title], null, { timeoutMs: 3200, preferences: prefs });
      if (!Array.isArray(hits) || hits.length === 0) {
        await recordProviderStat(key, { ok: true, latencyMs: Date.now() - t0, streamCount: 0 });
        return [];
      }
      const scored = hits
        .map((hit) => {
          const score = scoreTitleMatch(hit.title, media.title, hit.year, media.year);
          const langs = detectStreamLanguages({ source: hit.title }).languages;
          // Prefer English/original first, clean " [Lang]" formatting over cluttered "Title[Lang] [Full movie]" reuploads
          const langPref = langs.length === 0 || langs.includes('English') ? 2 : 0;
          const cleanSpacing = /\s\[[A-Za-z]+\]$/.test(String(hit.title || '').trim()) ? 1 : 0;
          return { hit, score, langKey: langs.sort().join(',') || 'default', langPref, cleanSpacing };
        })
        .filter((x) => x.score >= 70)
        .sort((a, b) => b.score - a.score || b.langPref - a.langPref || b.cleanSpacing - a.cleanSpacing);

      if (scored.length === 0) {
        await recordProviderStat(key, { ok: true, latencyMs: Date.now() - t0, streamCount: 0 });
        return [];
      }

      // Deduplicate by language variant so multi-language uploads (e.g. NetMirror English/Hindi/Tamil/Telugu) all load cleanly!
      const selectedHits = [];
      const seenLangKeys = new Set();
      for (const entry of scored) {
        if (seenLangKeys.has(entry.langKey)) continue;
        seenLangKeys.add(entry.langKey);
        selectedHits.push(entry.hit);
        if (selectedHits.length >= 5) break;
      }

      const settledLists = await Promise.allSettled(
        selectedHits.map((h) => resolveSingleSkyHitStreams(plugin, h, season, episode, prefs)),
      );
      const combined = [];
      for (const s of settledLists) {
        if (s.status === 'fulfilled' && Array.isArray(s.value)) {
          combined.push(...s.value);
        }
      }
      await recordProviderStat(key, { ok: true, latencyMs: Date.now() - t0, streamCount: combined.length });
      return combined;
    }

    if (Array.isArray(loaded.streams) && loaded.streams.length > 0) {
      const list = normalizeSkyStreamList(loaded.streams, plugin);
      await recordProviderStat(key, { ok: true, latencyMs: Date.now() - t0, streamCount: list.length });
      return list;
    }

    const eps = Array.isArray(loaded.episodes) ? loaded.episodes : [];
    const targetEp =
      season && episode
        ? eps.find((e) => Number(e.season) === Number(season) && Number(e.episode) === Number(episode)) || eps[0]
        : eps[0];
    if (!targetEp?.url) {
      await recordProviderStat(key, { ok: true, latencyMs: Date.now() - t0, streamCount: 0 });
      return [];
    }

    if (Array.isArray(targetEp.streams) && targetEp.streams.length > 0) {
      const list = normalizeSkyStreamList(targetEp.streams, plugin);
      await recordProviderStat(key, { ok: true, latencyMs: Date.now() - t0, streamCount: list.length });
      return list;
    }

    const finalStreams = await invokeSkyPlugin(plugin, 'loadStreams', [targetEp.url], null, { timeoutMs: 3800, preferences: prefs });
    const list = normalizeSkyStreamList(finalStreams, plugin);
    await recordProviderStat(key, { ok: true, latencyMs: Date.now() - t0, streamCount: list.length });
    return list;
  } catch {
    await recordProviderStat(key, { ok: false, latencyMs: Date.now() - t0, streamCount: 0 });
    return [];
  }
}

async function runSingleStremioStreamLookup(addon, media, season, episode, debrid = null) {
  const t0 = Date.now();
  const key = `stremio:${addon.id}`;
  const stremioType = media.type === 'series' ? 'series' : 'movie';
  let baseUrl = addon.manifestUrl.replace(/\/manifest\.json$/i, '');
  let id = media.imdbId || (media.tmdbId ? `tmdb:${media.tmdbId}` : '');
  if (!id) return [];
  if (stremioType === 'series' && season && episode) {
    id = `${id}:${season}:${episode}`;
  }

  // Optional user-configured Debrid boost for Torrentio (returns direct HTTP 1080p/4K streams)
  const hasDebrid = Boolean(debrid?.apiKey && debrid?.provider && debrid.provider !== 'none');
  if (hasDebrid && /torrentio\.strem\.fun$/i.test(baseUrl)) {
    const map = { realdebrid: 'realdebrid', alldebrid: 'alldebrid', torbox: 'torbox', premiumize: 'premiumize' };
    const pKey = map[String(debrid.provider).toLowerCase()];
    if (pKey) {
      baseUrl = `${baseUrl}/${pKey}=${encodeURIComponent(String(debrid.apiKey).trim())}`;
    }
  }

  try {
    const res = await undiciFetch(`${baseUrl}/stream/${encodeURIComponent(stremioType)}/${encodeURIComponent(id)}.json`, {
      dispatcher: probePool,
      signal: AbortSignal.timeout(4500),
      headers: { 'User-Agent': 'AirBluem/3.0' },
    });
    if (!res.ok) {
      await recordProviderStat(key, { ok: false, latencyMs: Date.now() - t0 });
      return [];
    }
    const data = await res.json();
    // Filter out torrent-only infoHash & unconfigured debrid placeholder videos
    const FAKE_INFO_RX = hasDebrid
      ? /not[\s._-]*configured|api[\s._-]*key|invalid[\s._-]*token|no[\s._-]*streams/i
      : /real-?debrid|alldebrid|premiumize|torbox|debrid|not[\s._-]*configured|configure|api[\s._-]*key|invalid[\s._-]*token|no[\s._-]*streams/i;
    const playable = (data.streams || [])
      .filter((s) => {
        if (!s.url || !/^https?:\/\//i.test(s.url)) return false;
        const metaTxt = `${s.name || ''} ${s.title || ''} ${s.description || ''} ${s.url || ''}`;
        return !FAKE_INFO_RX.test(metaTxt);
      })
      .map((s) => {
        const hdrs = s.behaviorHints?.proxyHeaders?.request || null;
        return {
          url: resolveMagicStreamUrl(s.url, hdrs),
          rawUrl: s.url,
          source: s.name || s.title || addon.name,
          description: s.description || s.title || '',
          quality: /2160|4k/i.test(`${s.name}${s.title}`) ? '4K' : /1080/i.test(`${s.name}${s.title}`) ? '1080p' : /720/i.test(`${s.name}${s.title}`) ? '720p' : 'Auto',
          headers: hdrs,
          subtitles: Array.isArray(s.subtitles) ? s.subtitles : [],
          provider: addon.name,
          providerKey: key,
        };
      });
    await recordProviderStat(key, { ok: true, latencyMs: Date.now() - t0, streamCount: playable.length });
    return playable;
  } catch {
    await recordProviderStat(key, { ok: false, latencyMs: Date.now() - t0 });
    return [];
  }
}

function buildStreamCacheKey({ tmdbId, imdbId, title, type, season, episode }) {
  return `streams:${type}:${imdbId || tmdbId || title}:${season || 0}:${episode || 0}`;
}

export function detectStreamEcosystem(providerKey = '') {
  const k = String(providerKey || '').toLowerCase();
  if (k.startsWith('sky:')) return 'skystream';
  if (k.startsWith('stremio:')) return 'stremio';
  return 'nuvio';
}

export function interleaveEcosystemTasks(tasks = []) {
  const skyTasks = tasks.filter((t) => t.key.startsWith('sky:')).sort((a, b) => b.priority - a.priority);
  const nuvioTasks = tasks.filter((t) => t.key.startsWith('nuvio:')).sort((a, b) => b.priority - a.priority);
  const stremioTasks = tasks.filter((t) => t.key.startsWith('stremio:')).sort((a, b) => b.priority - a.priority);
  const ordered = [];
  let si = 0, ni = 0, ai = 0;
  // Balanced round-robin: SkyStream & Nuvio lead every pair, Stremio joins every 5th slot
  // so slow torrent/addon HTTP endpoints never starve fast direct SkyStream/Nuvio extractors!
  while (si < skyTasks.length || ni < nuvioTasks.length || ai < stremioTasks.length) {
    if (si < skyTasks.length) ordered.push(skyTasks[si++]);
    if (ni < nuvioTasks.length) ordered.push(nuvioTasks[ni++]);
    if (ai < stremioTasks.length && ordered.length >= 2) ordered.push(stremioTasks[ai++]);
  }
  return ordered;
}

const skyHomeCache = { at: 0, shelves: [] };
const SKY_HOME_TTL_MS = 10 * 60_000;

export async function runSmartHomeShelves() {
  if (skyHomeCache.shelves.length > 0 && Date.now() - skyHomeCache.at < SKY_HOME_TTL_MS) {
    return skyHomeCache.shelves;
  }
  await ensureStreamCacheLoaded();
  const state = await loadState();
  const picks = [
    { pkg: 'com.igris.repo.castletv', label: 'Castle TV · Featured' },
    { pkg: 'com.netmirror.skystream', label: 'NetMirror · Trending' },
    { pkg: 'com.hicine.skystream', label: 'HiCine · Popular' },
  ];
  const warmTitles = new Set();
  for (const key of streamResultMeta.keys()) {
    const t = String(key).split(':')[1] || '';
    if (t.length >= 2) warmTitles.add(t.toLowerCase());
  }
  const shelves = [];
  await Promise.allSettled(
    picks.map(async ({ pkg, label }) => {
      const ext = (state.extensions || []).find((e) => e.packageName === pkg && e.enabled !== false);
      if (!ext) return;
      try {
        const home = await invokeSkyPlugin(ext, 'getHome', [], null, { timeoutMs: 8000 });
        let items = [];
        if (home && typeof home === 'object') {
          for (const v of Object.values(home)) {
            if (Array.isArray(v) && v.length > 0) {
              items.push(...v);
              if (items.length >= 16) break;
            }
          }
        }
        if (items.length === 0) {
          const sr = await invokeSkyPlugin(ext, 'search', ['2025'], null, { timeoutMs: 4500 });
          if (Array.isArray(sr)) items = sr;
        }
        const cleaned = items
          .filter((it) => it && (it.title || it.name))
          .slice(0, 14)
          .map((it) => {
            const title = String(it.title || it.name || '').trim();
            return {
              ...it,
              title,
              packageName: pkg,
              ecosystem: 'skystream',
              instantPlay: warmTitles.has(title.toLowerCase().replace(/[^a-z0-9]/g, '')),
            };
          });
        if (cleaned.length > 0) {
          shelves.push({
            id: `sky-home:${pkg}`,
            title: label,
            packageName: pkg,
            ecosystem: 'skystream',
            badge: 'SKY',
            items: cleaned,
          });
        }
      } catch {
        // Non-fatal home shelf failure
      }
    }),
  );
  if (shelves.length > 0) {
    shelves.sort((a, b) => picks.findIndex((p) => p.pkg === a.packageName) - picks.findIndex((p) => p.pkg === b.packageName));
    skyHomeCache.at = Date.now();
    skyHomeCache.shelves = shelves;
  }
  return shelves;
}

const activeStreamRaces = new Map();

export async function runFastStreamsEngine(params, onEvent = () => {}, signal = null) {
  await ensureStatsLoaded();
  await ensureStreamCacheLoaded();
  const state = await loadState();
  const enriched = await ensureMediaIds(params);
  if (params.language && !enriched.originalLanguage) {
    enriched.originalLanguage = String(params.language);
  }
  const season = params.season ? Number(params.season) : undefined;
  const episode = params.episode ? Number(params.episode) : undefined;
  const tmdbKey = params.tmdbKey || state.settings?.tmdbApiKey || '';
  const isDeepCascade = String(params.cascade || '').toLowerCase() === 'deep';
  const excludeSet = new Set(
    Array.isArray(params.excludeKeys)
      ? params.excludeKeys.map((k) => String(k || '').trim()).filter(Boolean)
      : String(params.excludeKeys || '')
          .split(',')
          .map((k) => k.trim())
          .filter(Boolean),
  );
  const hasExcludeKeys = excludeSet.size > 0;
  const qualityProfile = ['tv_hq', 'data_saver', 'auto'].includes(params.qualityProfile)
    ? params.qualityProfile
    : state.settings?.qualityProfile || 'auto';
  const debrid =
    params.debridApiKey && params.debridProvider && params.debridProvider !== 'none'
      ? { provider: params.debridProvider, apiKey: params.debridApiKey }
      : null;

  const cacheKey = `${buildStreamCacheKey({ ...enriched, season, episode })}:${qualityProfile}${debrid ? ':rd' : ''}`;
  const cached = streamResultCache.get(cacheKey);
  if (cached && cached.length > 0 && !params._forceBgRefresh && !isDeepCascade && !hasExcludeKeys) {
    const meta = streamResultMeta.get(cacheKey);
    const isFresh = meta && Date.now() - meta.at < STREAM_FRESH_TTL_MS;
    void prewarmStreamUrl(cached[0].url, cached[0].headers);
    onEvent({ type: 'meta', media: enriched });
    onEvent({ type: 'streams', streams: cached, cached: true, stale: !isFresh });
    onEvent({ type: 'phase', phase: 'done', label: 'Instant cache', checkedCount: cached.length, totalAvailable: cached.length });
    onEvent({ type: 'done', total: cached.length, cached: true });
    // Stale-While-Revalidate: serve instant <50ms hit, refresh expiring tokens quietly in background!
    if (!isFresh && !activeStreamRaces.has(cacheKey)) {
      void runFastStreamsEngine({ ...params, _forceBgRefresh: true }, () => {}).catch(() => {});
    }
    return { media: enriched, streams: cached, cached: true };
  }

  onEvent({ type: 'meta', media: enriched });

  // Coalesce concurrent identical requests/prewarms into ONE race (skip coalescing for additive excludeKeys deep scans!)
  const existingRace = !hasExcludeKeys ? activeStreamRaces.get(cacheKey) : null;
  if (existingRace) {
    existingRace.listeners.add(onEvent);
    if (existingRace.latest.length > 0) {
      onEvent({ type: 'streams', streams: existingRace.latest });
    }
    const doneRes = await existingRace.promise;
    existingRace.listeners.delete(onEvent);
    return doneRes;
  }

  const raceEntry = {
    listeners: new Set([onEvent]),
    latest: [],
    promise: null,
  };
  const broadcast = (ev) => {
    for (const fn of raceEntry.listeners) {
      try {
        fn(ev);
      } catch {
        // ignore listener errors
      }
    }
  };

  raceEntry.promise = (async () => {

  // Gather ALL enabled Movie/TV/Anime providers sorted by God-Speed score
  const tasks = [];
  const metaHay = `${enriched.title || ''} ${params.description || ''} ${enriched.originalLanguage || ''}`;
  const looksLikeAnime =
    enriched.type === 'anime' ||
    /attack on titan|naruto|one piece|bleach|jujutsu|demon slayer|solo leveling|my hero|dragon ball|death note|hunter x hunter|chainsaw man|frieren|\banime\b/i.test(metaHay);
  const looksLikeAsianDrama =
    /\b(kdrama|k-drama|korean|dorama|cdrama|j-drama)\b/i.test(metaHay) ||
    ['ko', 'zh', 'ja', 'th', 'id'].includes(String(enriched.originalLanguage || '').toLowerCase());

  // 1. Nuvio Scrapers (fast HTTP direct extractors)
  if (enriched.tmdbId) {
    const nuvioType = enriched.type === 'series' ? 'tv' : enriched.type === 'anime' ? 'tv' : 'movie';
    const eligibleNuvio = (state.nuvioPlugins || []).filter((p) => {
      if (p.enabled === false) return false;
      if (excludeSet.has(`nuvio:${p.id}`)) return false;
      if (!isAllowedNuvioScraper(p)) return false;
      if (DEMOTED_NUVIO_IDS.has(p.id)) return false;
      if (shouldSkipStreamProvider({ key: `nuvio:${p.id}`, name: p.name, hasDebrid: Boolean(debrid), isAnime: looksLikeAnime, isAsianDrama: looksLikeAsianDrama })) return false;
      if (isCoolingDown(`nuvio:${p.id}`)) return false;
      if (/^hans-(?:[3-9]|\d{2})$/.test(p.id)) return false;
      const inPriority = PRIORITY_NUVIO_IDS.includes(p.id);
      if (!inPriority && NON_GLOBAL_REPOS.has(p.repoName || '')) return false;
      const types = p.supportedTypes || ['movie', 'tv'];
      if (enriched.type === 'movie') return types.includes('movie');
      return types.includes('tv') || types.includes('series') || types.includes('anime');
    });

    for (const p of eligibleNuvio) {
      const idx = PRIORITY_NUVIO_IDS.indexOf(p.id);
      const priority = getProviderPriorityScore(`nuvio:${p.id}`, idx === -1 ? 999 : idx);
      tasks.push({
        key: `nuvio:${p.id}`,
        name: p.name,
        priority,
        run: async () => {
          const t0 = Date.now();
          try {
            const list = await runNuvioScraper({
              scraperId: p.id,
              scraperName: p.name,
              tmdbId: enriched.tmdbId,
              mediaType: nuvioType,
              season,
              episode,
              settings: p.settings || {},
              tmdbKey,
              metaHint: { ...enriched, description: params.description },
              timeoutMs: LOW_MEM_MODE ? 5200 : 5800,
            });
            const formatted = list.map((s) => ({ ...s, providerKey: `nuvio:${p.id}` }));
            await recordProviderStat(`nuvio:${p.id}`, { ok: true, latencyMs: Date.now() - t0, streamCount: formatted.length });
            return formatted;
          } catch {
            await recordProviderStat(`nuvio:${p.id}`, { ok: false, latencyMs: Date.now() - t0 });
            return [];
          }
        },
      });
    }
  }

  // 2. SkyStream Extensions (relevant movie/TV/anime only, skip torrent-only & niche regional plugins)
  const skyList = (state.extensions || [])
    .filter((e) => e.enabled !== false && !DEMOTED_SKY_PACKAGES.has(e.packageName) && !excludeSet.has(`sky:${e.packageName}`) && isAllowedExtension(e) && e.packageName !== 'dev.airbluem.showcase' && !isCoolingDown(`sky:${e.packageName}`));

  for (const ext of skyList) {
    const idx = PRIORITY_SKY_PACKAGES.indexOf(ext.packageName);
    const cats = (ext.categories || []).map((c) => String(c).toLowerCase());
    const isAnimeOnly = cats.length > 0 && cats.every((c) => c.includes('anime'));
    if (shouldSkipStreamProvider({ key: `sky:${ext.packageName}`, name: ext.name, categories: ext.categories, hasDebrid: Boolean(debrid), isAnime: looksLikeAnime, isAsianDrama: looksLikeAsianDrama })) continue;
    if (enriched.type === 'anime' && !isAnimeOnly && idx === -1) continue;

    const priority = getProviderPriorityScore(`sky:${ext.packageName}`, idx === -1 ? 999 : idx);
    tasks.push({
      key: `sky:${ext.packageName}`,
      name: ext.name,
      priority,
      run: () => runSingleSkyStreamLookup(ext, enriched, season, episode, state.pluginPreferences),
    });
  }

  // 3. Stremio HTTP-stream add-ons (skip metadata/catalog-only & non-Debrid torrent-only addons)
  const streamAddons = (state.addons || []).filter((a) => {
    if (a.enabled === false || excludeSet.has(`stremio:${a.id}`) || !isAllowedAddon(a)) return false;
    if (shouldSkipStreamProvider({ key: `stremio:${a.id}`, name: `${a.name || ''} ${a.manifestUrl || ''}`, hasDebrid: Boolean(debrid), isAnime: looksLikeAnime, isAsianDrama: looksLikeAsianDrama })) return false;
    return (a.resources || []).some((r) => (typeof r === 'string' ? r === 'stream' : r?.name === 'stream'));
  });
  for (const addon of streamAddons.slice(0, 6)) {
    tasks.push({
      key: `stremio:${addon.id}`,
      name: addon.name,
      priority: getProviderPriorityScore(`stremio:${addon.id}`, 10),
      run: () => runSingleStremioStreamLookup(addon, enriched, season, episode, debrid),
    });
  }

  // Balanced 1:1:1 interleaving across SkyStream, Nuvio & Stremio so no single ecosystem dominates Wave 1!
  const orderedTasks = interleaveEcosystemTasks(tasks);

  const wave1 = orderedTasks.slice(0, LOW_MEM_MODE ? 16 : 24);
  const wave2 = orderedTasks.slice(LOW_MEM_MODE ? 16 : 24, LOW_MEM_MODE ? 34 : 45);
  const wave3 = orderedTasks.slice(LOW_MEM_MODE ? 34 : 45, LOW_MEM_MODE ? 52 : 64);
  const tierMap = new Map();
  for (const t of wave1) tierMap.set(t.key, 'main');
  for (const t of wave2) tierMap.set(t.key, 'cascade');
  for (const t of wave3) tierMap.set(t.key, 'cascade');

  const seenUrls = new Set();
  const deadUrls = new Set();
  const rawFallbackCandidates = [];
  const rawFallbackPerProvider = new Map();
  const pendingProbes = [];
  const providerStatusMap = new Map();
  let accumulated = [];
  let prewarmedTopUrl = '';
  let emittedAliveFallback = false;

  const emitPhase = (phase, label) => {
    broadcast({
      type: 'phase',
      phase,
      label,
      checkedCount: providerStatusMap.size,
      totalAvailable: orderedTasks.length,
    });
  };

  const keyToBrand = new Map();
  const emitProviderStatus = (key, patch) => {
    const eco = detectStreamEcosystem(key);
    let brandKey = keyToBrand.get(key);
    let displayName = patch.name || '';
    if (!brandKey) {
      displayName = patch.name || key.split(':')[1] || key;
      brandKey = `${eco}:${normBrandKey(displayName)}`;
      keyToBrand.set(key, brandKey);
    }
    const prev = providerStatusMap.get(brandKey) || {
      key,
      name: displayName || key.split(':')[1] || key,
      ecosystem: eco,
      state: 'checking',
      count: 0,
    };
    const nextName = prev.name || displayName || key.split(':')[1] || key;
    // Never downgrade a chip that already found links!
    const nextState = prev.state === 'links' && patch.state !== 'links' ? 'links' : (patch.state || prev.state);
    const nextCount = Math.max(prev.count || 0, patch.count || 0);
    providerStatusMap.set(brandKey, {
      ...prev,
      ...patch,
      name: nextName,
      state: nextState,
      count: nextCount,
    });
    broadcast({ type: 'provider_status', statuses: Array.from(providerStatusMap.values()) });
  };

  const processBatch = (rawList) => {
    if (!rawList || rawList.length === 0) return;
    const unique = [];
    for (const s of rawList) {
      const k = s.rawUrl || s.url;
      if (!k || seenUrls.has(k) || deadUrls.has(k) || isProbableHtmlPageUrl(k)) continue;
      seenUrls.add(k);
      unique.push(s);
      const isCandidateUrl = /^https?:\/\//i.test(k) || String(k).startsWith('/api/proxy?url=');
      const pk = s.providerKey || s.provider || 'unknown';
      const perProv = rawFallbackPerProvider.get(pk) || 0;
      if (rawFallbackCandidates.length < 24 && perProv < 4 && isCandidateUrl && !isProbableHtmlPageUrl(k)) {
        rawFallbackPerProvider.set(pk, perProv + 1);
        const langMeta = detectStreamLanguages({ ...s, rawUrl: k });
        rawFallbackCandidates.push({
          ...s,
          url: s.url?.startsWith('/api/') ? s.url : resolveMagicStreamUrl(k, s.headers || null),
          rawUrl: k,
          isHls: /\.m3u8(\?|$)/i.test(k),
          languages: s.languages?.length ? s.languages : langMeta.languages,
          isDualAudio: Boolean(s.isDualAudio || langMeta.isDualAudio),
          verified: false,
          latencyMs: null,
          speedLabel: 'Unverified',
          ecosystem: detectStreamEcosystem(s.providerKey || ''),
          tier: tierMap.get(s.providerKey) || 'main',
        });
      }
    }
    if (unique.length === 0) return;

    // Decoupled async probe queue: scraper workers never block waiting for 2.5s probes!
    const candidates = unique.slice(0, LOW_MEM_MODE ? 6 : 8);
    let recordedFastest = false;
    for (const item of candidates) {
      const p = (async () => {
        const hit = await probeSingleStream(item);
        if (!hit) return;
        if (hit.dead) {
          deadUrls.add(hit.key);
          deadUrls.add(item.rawUrl || item.url);
          return;
        }

        if (!recordedFastest && hit.providerKey) {
          recordedFastest = true;
          void recordProviderStat(hit.providerKey, {
            ok: true,
            latencyMs: hit.latencyMs,
            streamCount: 1,
            bestStreamMs: hit.latencyMs,
          });
        }

        const eco = detectStreamEcosystem(hit.providerKey || '');
        const taggedHit = {
          ...hit,
          ecosystem: eco,
          tier: tierMap.get(hit.providerKey) || 'main',
        };
        accumulated = rankStreamsList([...accumulated, taggedHit], qualityProfile);
        raceEntry.latest = accumulated;

        if (accumulated[0] && accumulated[0].url !== prewarmedTopUrl) {
          prewarmedTopUrl = accumulated[0].url;
          void prewarmStreamUrl(accumulated[0].url, accumulated[0].headers);
        }

        broadcast({ type: 'streams', streams: accumulated });
      })();
      pendingProbes.push(p);
    }
  };

  const runTaskWithStatus = async (t, timeoutMs) => {
    const t0 = Date.now();
    emitProviderStatus(t.key, { name: t.name, ecosystem: detectStreamEcosystem(t.key), state: 'checking', count: 0 });
    try {
      const raw = await Promise.race([
        t.run().catch(() => []),
        new Promise((r) => setTimeout(() => r(null), timeoutMs)),
      ]);
      if (raw === null) {
        emitProviderStatus(t.key, { state: 'failed', latencyMs: Date.now() - t0 });
        return [];
      }
      const list = Array.isArray(raw) ? raw : [];
      emitProviderStatus(t.key, {
        state: list.length > 0 ? 'links' : 'empty',
        count: list.length,
        latencyMs: Date.now() - t0,
      });
      return list;
    } catch {
      emitProviderStatus(t.key, { state: 'failed', latencyMs: Date.now() - t0 });
      return [];
    }
  };

  const runBounded = async (list, capMs, maxWorkers = LOW_MEM_MODE ? 3 : 8) => {
    const deadline = Date.now() + capMs;
    // Strict RAM/CPU cap on 0.5-CPU / 512MB Render free tier prevents event-loop freeze & 502 OOM crashes!
    const workerCount = Math.min(maxWorkers, list.length);
    let idx = 0;
    const workers = Array.from({ length: workerCount }, async () => {
      while (idx < list.length && Date.now() < deadline) {
        const t = list[idx++];
        const rem = Math.max(1200, deadline - Date.now());
        const perTaskTimeout = t.key.startsWith('sky:') ? Math.min(rem, LOW_MEM_MODE ? 6500 : 9000) : Math.min(rem, LOW_MEM_MODE ? 4200 : 6000);
        const raw = await runTaskWithStatus(t, perTaskTimeout);
        processBatch(raw);
      }
    });
    await Promise.race([Promise.allSettled(workers), new Promise((r) => setTimeout(r, capMs))]);
    if (pendingProbes.length > 0) {
      await Promise.race([Promise.allSettled(pendingProbes), new Promise((r) => setTimeout(r, 3200))]);
    }
  };

  // Fast-Lane Sprint (t=0): empirically verified 4/4-hit-rate LIVE HTTP providers across Nuvio & SkyStream.
  // On LOW_MEM_MODE (Render 512MB/0.5-CPU), run through bounded 3-worker pool so 12 VMs NEVER OOM or freeze the server!
  const FAST_LANE_KEYS = [
    'nuvio:streamflix',
    'nuvio:4khdhub',
    'nuvio:movy',
    'nuvio:movix-vf',
    'nuvio:cinehd',
    'nuvio:myembed',
    'nuvio:movienerds',
    'nuvio:ds-fusion-movies',
    'nuvio:cinejoy',
    'sky:dev.akash.stars.4khd',
    'sky:com.igris.repo.movies4u',
    'sky:dev.akash.stars.hdhub4u',
  ];
  const fastLane = [];
  if (!hasExcludeKeys) {
    emitPhase('fast', 'Checking fast primary servers…');
    const fastTasks = FAST_LANE_KEYS.map((k) => tasks.find((x) => x.key === k)).filter(Boolean);
    if (LOW_MEM_MODE) {
      await runBounded(fastTasks, 10500, 3);
    } else {
      for (const t of fastTasks) {
        const cap = t.key.startsWith('sky:') ? 11000 : 7500;
        fastLane.push(runTaskWithStatus(t, cap).then((raw) => processBatch(raw)));
      }
      await Promise.race([
        Promise.allSettled(fastLane),
        new Promise((r) => setTimeout(r, 2800)),
      ]);
    }
  }

  // Remaining Wave 1 (skip keys already launched in Fast-Lane so we never double-hit!)
  const fastKeys = new Set(FAST_LANE_KEYS);
  const wave1Remaining = hasExcludeKeys ? [] : wave1.filter((t) => !fastKeys.has(t.key));
  if (wave1Remaining.length > 0 && (!LOW_MEM_MODE || accumulated.length < 4)) {
    emitPhase('wave1', 'Checking primary repos…');
    await runBounded(wave1Remaining, LOW_MEM_MODE ? 5500 : 5800, LOW_MEM_MODE ? 2 : 6);
  }

  // Wait briefly for in-flight Fast-Lane tasks if still 0 verified
  if (accumulated.length === 0 && fastLane.length > 0) {
    await Promise.race([Promise.allSettled(fastLane), new Promise((r) => setTimeout(r, 4200))]);
    if (pendingProbes.length > 0) {
      await Promise.race([Promise.allSettled(pendingProbes), new Promise((r) => setTimeout(r, 2600))]);
    }
  }

  // Early rescue: if Wave 1 found real non-dead links that timed out during Range probe (e.g. Die Hard on Render),
  // surface them honestly as 'Unverified' RIGHT NOW instead of blank skeletons while Wave 2 auto-cascades!
  const getAliveFallbacks = () => rawFallbackCandidates.filter((c) => !deadUrls.has(c.rawUrl) && !deadUrls.has(c.url));
  if (accumulated.length === 0 && getAliveFallbacks().length > 0 && !emittedAliveFallback) {
    emittedAliveFallback = true;
    const rescued = rankStreamsList(getAliveFallbacks().slice(0, 12), qualityProfile);
    raceEntry.latest = rescued;
    broadcast({ type: 'streams', streams: rescued });
  }

  // AUTO Smart Cascade Wave 2: runs automatically whenever < 3 verified mirrors OR < 2 ecosystems OR deep/exclude scan
  const distinctEcosystems = new Set(accumulated.map((s) => s.ecosystem || detectStreamEcosystem(s.providerKey || '')));
  if ((isDeepCascade || hasExcludeKeys || accumulated.length < 3 || distinctEcosystems.size < 2) && wave2.length > 0) {
    emitPhase('wave2', 'Auto-scanning backup repos (Wave 2)…');
    await runBounded(wave2, LOW_MEM_MODE ? 4200 : 3500);
  }

  // AUTO Deep Cascade Wave 3: runs automatically whenever 0 verified mirrors remain OR explicit deep/exclude scan
  if ((isDeepCascade || hasExcludeKeys || accumulated.length === 0) && wave3.length > 0) {
    emitPhase('wave3', 'Auto-scanning deep backup repos (Wave 3)…');
    await runBounded(wave3, LOW_MEM_MODE ? 4500 : 3800);
  }

  // Final rescue: never lose alive non-HTML links whose Range probe merely timed out!
  const aliveFallbacks = getAliveFallbacks();
  if (accumulated.length === 0 && aliveFallbacks.length > 0) {
    accumulated = rankStreamsList(aliveFallbacks.slice(0, 12), qualityProfile);
    raceEntry.latest = accumulated;
    broadcast({ type: 'streams', streams: accumulated });
  }

  // Finalize any still-checking chips so the UI NEVER shows frozen ⏳ spinners after 'done'!
  let finalizedAny = false;
  for (const [bk, st] of providerStatusMap.entries()) {
    if (st.state === 'checking') {
      providerStatusMap.set(bk, { ...st, state: 'failed' });
      finalizedAny = true;
    }
  }
  if (finalizedAny) {
    broadcast({ type: 'provider_status', statuses: Array.from(providerStatusMap.values()) });
  }
  if (accumulated.length > 0 && !hasExcludeKeys) {
    saveStreamCacheEntry(cacheKey, accumulated);
  }
  emitPhase('done', accumulated.length > 0 ? 'All ready' : 'Scan complete');
  broadcast({ type: 'done', total: accumulated.length });
  return { media: enriched, streams: accumulated };
  })();

  if (!hasExcludeKeys) activeStreamRaces.set(cacheKey, raceEntry);
  try {
    return await raceEntry.promise;
  } finally {
    if (!hasExcludeKeys) activeStreamRaces.delete(cacheKey);
    raceEntry.listeners.clear();
  }
}

// Dead/stalling duplicate NetMirror, 404 VegaMovies & unreachable LAN/non-movie plugins demoted
const DEMOTED_SKY_PACKAGES = new Set([
  'com.igris.repo.netmirror',
  'com.igris.repo.netmirrormobile',
  'com.igris.repo.vegamovies',
  'com.laichm1219design.skystreamrepo.githubcom',
  'com.laichm1219design.skystreamrepo.rawgithubusercontentcom',
  'com.redowan.skystream.circleftp',
  'com.niloy.bdixplugins.dhakaflix',
  'com.niloy.bdixplugins.dhakaflix7',
  'com.niloy.bdixplugins.dhakaflix9',
  'com.niloy.bdixplugins.dhakaflix12',
]);

async function fetchJsonFastWithMeta(url, opts = {}, timeoutMs = 4500, label = 'catalog') {
  const errors = [];
  try {
    const r = await undiciFetch(url, {
      ...opts,
      dispatcher: probePool,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (r.ok) return { data: await r.json(), error: null };
    errors.push(`pool HTTP ${r.status}`);
    console.warn(`[search] ${label} HTTP ${r.status} via probePool`);
  } catch (err) {
    const code = err?.cause?.code || err?.code || '';
    const msg = `${err?.message || err}${code ? ` (${code})` : ''}`;
    errors.push(`pool: ${msg}`);
    console.warn(`[search] ${label} probePool err: ${msg}`);
  }
  try {
    const r2 = await fetch(url, {
      method: opts.method || 'GET',
      headers: opts.headers,
      body: opts.body,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (r2.ok) return { data: await r2.json(), error: null };
    errors.push(`fetch HTTP ${r2.status}`);
    console.warn(`[search] ${label} fallback HTTP ${r2.status}`);
  } catch (err2) {
    const code2 = err2?.cause?.code || err2?.code || '';
    const msg2 = `${err2?.message || err2}${code2 ? ` (${code2})` : ''}`;
    errors.push(`fetch: ${msg2}`);
    console.warn(`[search] ${label} fallback err: ${msg2}`);
  }
  return { data: null, error: errors.join(' | ') };
}

async function fetchJsonFast(url, opts = {}, timeoutMs = 4500, label = 'catalog') {
  const { data } = await fetchJsonFastWithMeta(url, opts, timeoutMs, label);
  return data;
}

const MUST_SEARCH_SKY = new Set([
  'com.kaleo.castletv',
  'com.igris.repo.castletv',
  'com.netmirror.skystream',
  'com.hicine.skystream',
  'com.rivestream.plugin',
  'com.cinezo.skystream',
  'com.bingr.skystream',
  'dev.akash.stars.hdhub4u',
  'dev.akash.stars.moviesdrive',
  'com.movies4u.skystream',
  'com.igris.repo.vegamovies',
]);

const WAVE2_PRIORITY_SKY = [
  'com.allinone.tjplugins',
  'com.igris.repo.hindmoviez',
  'com.kmmovies.skystream',
  'com.katmoviehd.skystream',
  'com.cinefreak.skystream',
  'com.ssr.skystream',
  'com.movieshubhd.skystream',
  'com.histream.skystream',
  'com.cinejoy.skystream',
  'com.cinehd.skystream',
  'com.play4u.skystream',
  'com.pikahd.skystream',
  'com.zxcstream.skystream',
  'com.zenix.skystream',
  'com.screenscape.skystream',
  'com.arranoust.moviebox',
  'dev.akash.stars.yts',
  'dev.akash.stars.4khd',
  'com.katdrama.skystream',
  'com.kdramamaza.skystream',
  'com.igris.repo.hianime',
  'com.igris.repo.animewave',
  'com.igris.repo.anisuge',
  'com.igris.repo.animesky',
  'com.igris.repo.animedubhindi',
  'com.rareanimes.skystream',
  'com.igris.repo.movies4u',
  'com.igris.repo.cinefreak',
  'com.igris.repo.katdrama',
  'com.vidbox.plugin',
  'com.reelfren.skystream',
  'com.fmoviess.skystream',
  'com.net77.skystream',
  'com.nxsha.skystream',
];

const NICHE_OR_LOCAL_SKY_RX = /(?:dhakaflix|circleftp|githubcom|dropdrive|showcase|archive|mplayer)/i;

function normBrandKey(name = '') {
  return String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function planSearchExtensions(extensions = [], { langFilter = '', mode = 'default' } = {}) {
  const isAll = mode === 'all';
  const eligible = (extensions || [])
    .filter((e) => {
      if (!e || e.enabled === false || !isAllowedExtension(e)) return false;
      if (DEMOTED_SKY_PACKAGES.has(e.packageName)) return false;
      if (!isAll && NICHE_OR_LOCAL_SKY_RX.test(`${e.packageName || ''} ${e.name || ''}`)) return false;
      if (!isAll && !MUST_SEARCH_SKY.has(e.packageName) && isCoolingDown(`sky:${e.packageName}`)) return false;
      return true;
    })
    .map((e) => {
      const idx = PRIORITY_SKY_PACKAGES.indexOf(e.packageName);
      const w2Idx = WAVE2_PRIORITY_SKY.indexOf(e.packageName);
      const isTurkishOnly = /turkish/i.test(`${e.name || ''} ${e.packageName || ''} ${e.repositoryId || ''}`);
      let sc = getSkySearchPriorityScore(e.packageName, idx, isTurkishOnly, langFilter);
      if (w2Idx >= 0) sc += Math.max(0, 320 - w2Idx * 6);
      return { ext: e, score: sc, brand: normBrandKey(e.name || e.packageName) };
    })
    .sort((a, b) => b.score - a.score);

  const wave1 = [];
  const wave2 = [];
  const seenBrandsW1 = new Set();

  for (const item of eligible) {
    if (wave1.length < 10 && !seenBrandsW1.has(item.brand)) {
      seenBrandsW1.add(item.brand);
      wave1.push(item);
    } else if (isAll || wave2.length < 25) {
      wave2.push(item);
    }
  }
  return { wave1, wave2, totalEligible: eligible.length };
}

export function shouldCacheSearchSections(sections = []) {
  if (!Array.isArray(sections) || sections.length === 0) return false;
  const hasTier0 = sections.some((s) => s?.kind === 'imdb' || s?.kind === 'cinemeta');
  return hasTier0 || sections.length >= 3;
}

export function getSkySearchPriorityScore(pkg, idx = 999, isTurkishOnly = false, langFilter = '') {
  let sc = getProviderPriorityScore(`sky:${pkg}`, idx === -1 ? 999 : idx);
  if (MUST_SEARCH_SKY.has(pkg)) sc += 650;
  if (DEMOTED_SKY_PACKAGES.has(pkg)) sc -= 950;
  if (isTurkishOnly && langFilter !== 'tr') sc -= 700;
  return sc;
}

export async function runFastSearchEngine(query, onEvent = () => {}, signal = null, opts = {}) {
  await ensureStatsLoaded();
  const clean = String(query || '').trim();
  if (!clean) {
    onEvent({ type: 'done', sections: [] });
    return [];
  }

  const explicitYear = opts?.year && Number(opts.year) >= 1900 && Number(opts.year) <= 2035 ? Number(opts.year) : null;
  const langFilter = String(opts?.lang || '').trim().toLowerCase();
  const mode = String(opts?.mode || 'default').toLowerCase() === 'all' ? 'all' : 'default';
  const yearMatch = clean.match(/\b(19\d{2}|20\d{2})\b/);
  const targetYear = explicitYear || (yearMatch ? Number(yearMatch[1]) : null);
  const cacheKey = `${clean.toLowerCase()}|${targetYear || ''}|${langFilter || ''}|${mode}`;

  const cached = searchResultCache.get(cacheKey);
  if (cached && shouldCacheSearchSections(cached)) {
    for (const sec of cached) onEvent({ type: 'section', section: sec, orderedSections: cached });
    onEvent({ type: 'stats', searched: cached.length, total: cached.length, responded: cached.length, wave: 2, mode, cached: true });
    onEvent({ type: 'done', sections: cached, cached: true });
    return cached;
  }

  const strippedQuery = yearMatch ? clean.replace(yearMatch[0], '').replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim() : clean;
  const titleQuery = strippedQuery.length >= 2 ? strippedQuery : clean;
  const normText = (s) =>
    String(s || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const normQuery = normText(titleQuery);
  const queryTokens = normQuery.split(' ').filter((w) => w.length >= 2);

  const scoreCatalogHit = (item, idx) => {
    const title = normText(item.name || item.title || '');
    const yr = Number(String(item.releaseInfo || item.year || '').slice(0, 4)) || 0;
    let sc = Math.max(0, 260 - idx * 14);
    if (title === normQuery) sc += 900;
    else if (title.startsWith(normQuery)) sc += 320;
    else if (title.includes(normQuery)) sc += 160;
    else if (queryTokens.length > 0 && queryTokens.every((tok) => title.includes(tok))) sc += 140;
    if (targetYear && yr) {
      if (yr === targetYear) sc += 1200;
      else if (Math.abs(yr - targetYear) <= 1) sc += 320;
    }
    if (item._qid === 'movie' || item._qid === 'tvSeries' || item._qid === 'tvMiniSeries') sc += 160;
    else if (item._qid === 'short' || item._qid === 'video') sc -= 280;
    if (item.poster) sc += 90;
    return sc;
  };

  const state = await loadState();
  const sections = [];

  const emitSection = (section) => {
    if (!section?.items?.length || signal?.aborted) return;
    sections.push(section);
    sections.sort((a, b) => b.priority - a.priority);
    onEvent({ type: 'section', section, orderedSections: sections });
  };

  const tasks = [];

  // Tier -1: Authoritative IMDb Suggestion API (~250ms, popularity-sorted exact hits + Amazon CDN posters)
  tasks.push(
    fetchJsonFast(
      `https://v3.sg.media-imdb.com/suggestion/x/${encodeURIComponent(titleQuery)}.json`,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
        },
      },
      5000,
      'imdb',
    ).then((j) => {
      const list = Array.isArray(j?.d) ? j.d : [];
      const validQids = new Set(['movie', 'tvSeries', 'tvMiniSeries', 'tvMovie', 'tvSpecial', 'short', 'video']);
      const mapped = list
        .filter((d) => typeof d?.id === 'string' && d.id.startsWith('tt') && d?.l && (!d.qid || validQids.has(d.qid)))
        .map((d, idx) => {
          const isSeries = d.qid === 'tvSeries' || d.qid === 'tvMiniSeries';
          const rawImg = d?.i?.imageUrl ? String(d.i.imageUrl).replace(/_V1_\./i, '_V1_SX420.') : '';
          return {
            id: d.id,
            imdb_id: d.id,
            name: String(d.l),
            type: isSeries ? 'series' : 'movie',
            releaseInfo: d.y ? String(d.y) : undefined,
            poster: rawImg || undefined,
            cast: d.s ? String(d.s).split(',').map((s) => s.trim()).filter(Boolean) : undefined,
            _qid: d.qid || '',
            _imdbRank: idx,
          };
        })
        .sort((a, b) => {
          const sa = scoreCatalogHit(a, a._imdbRank) + (a.id === clean ? 2000 : 0);
          const sb = scoreCatalogHit(b, b._imdbRank) + (b.id === clean ? 2000 : 0);
          return sb - sa;
        })
        .slice(0, 18);

      if (mapped.length > 0) {
        emitSection({
          source: 'Best Exact Matches · IMDb',
          priority: 9500,
          fastBadge: targetYear ? `🎯 ${targetYear} Match` : '🎯 Best Match',
          kind: 'imdb',
          items: mapped,
        });
      }
    }),
  );

  // Tier 0 Ultra-Fast Catalogs (~100-250ms, directly stream-capable via all Nuvio + SkyStream repos!)
  tasks.push(
    fetchJsonFast(
      `https://v3-cinemeta.strem.io/catalog/movie/top/search=${encodeURIComponent(titleQuery)}.json`,
      {},
      5000,
      'cinemeta-movie',
    ).then((j) => {
      if (j?.metas?.length) {
        const withPoster = j.metas.filter((m) => Boolean(m.poster));
        const pool = withPoster.length >= 4 ? withPoster : j.metas;
        const ranked = [...pool]
          .map((m, idx) => ({ m, sc: scoreCatalogHit(m, idx) }))
          .sort((a, b) => b.sc - a.sc)
          .slice(0, 18)
          .map((x) => x.m);
        emitSection({
          source: 'Movies Catalog · Direct Play',
          priority: 8800,
          fastBadge: '⚡ Instant',
          kind: 'cinemeta',
          metaType: 'movie',
          items: ranked,
        });
      }
    }),

    fetchJsonFast(
      `https://v3-cinemeta.strem.io/catalog/series/top/search=${encodeURIComponent(titleQuery)}.json`,
      {},
      5000,
      'cinemeta-series',
    ).then((j) => {
      if (j?.metas?.length) {
        const withPoster = j.metas.filter((m) => Boolean(m.poster));
        const pool = withPoster.length >= 4 ? withPoster : j.metas;
        const ranked = [...pool]
          .map((m, idx) => ({ m, sc: scoreCatalogHit(m, idx) }))
          .sort((a, b) => b.sc - a.sc)
          .slice(0, 18)
          .map((x) => x.m);
        emitSection({
          source: 'Series Catalog · Direct Play',
          priority: 8600,
          fastBadge: '⚡ Instant',
          kind: 'cinemeta',
          metaType: 'series',
          items: ranked,
        });
      }
    }),

    // AniList fast GraphQL Anime search
    fetchJsonFast(
      'https://graphql.anilist.co',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: `query ($search: String) {
            Page(page: 1, perPage: 16) {
              media(search: $search, type: ANIME, sort: POPULARITY_DESC) {
                id title { romaji english native } coverImage { large extraLarge } bannerImage
                description averageScore seasonYear status genres duration
              }
            }
          }`,
          variables: { search: titleQuery },
        }),
      },
      5000,
      'anilist',
    ).then((j) => {
      const list = j?.data?.Page?.media;
      if (list?.length) {
        emitSection({
          source: 'Anime · AniList',
          priority: 8200,
          fastBadge: '⚡ Fast',
          kind: 'anilist',
          items: list,
        });
      }
    }),
  );

  // Progressive Wave-1 (fast 10, deduped brands) + Wave-2 (next 25 = ~35 total, or ALL remaining in mode=all!)
  const { wave1, wave2, totalEligible } = planSearchExtensions(state.extensions || [], { langFilter, mode });
  const plannedTotal = wave1.length + wave2.length + 5; // +5 Tier-0/catalog tasks
  let searchedCount = 0;

  const emitStats = (wave) => {
    if (signal?.aborted) return;
    onEvent({
      type: 'stats',
      searched: searchedCount,
      total: plannedTotal,
      eligibleSky: totalEligible,
      responded: sections.length,
      wave,
      mode,
    });
  };
  emitStats(1);

  const runExtTask = async ({ ext, score }, waveNum, timeoutMs) => {
    if (signal?.aborted) return;
    const t0 = Date.now();
    const cleanRetryQ = titleQuery.replace(/[^a-zA-Z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    try {
      let res = await invokeSkyPlugin(ext, 'search', [titleQuery], null, {
        timeoutMs,
        preferences: state.pluginPreferences?.[ext.packageName] || {},
      });
      if (
        (!Array.isArray(res) || res.length === 0) &&
        /castletv/i.test(ext.packageName) &&
        Date.now() - t0 < 2800 &&
        cleanRetryQ.length >= 2
      ) {
        res = await invokeSkyPlugin(ext, 'search', [cleanRetryQ], null, {
          timeoutMs: 4200,
          preferences: state.pluginPreferences?.[ext.packageName] || {},
        });
      }
      const ms = Date.now() - t0;
      const relevant = Array.isArray(res)
        ? res.filter((it) => {
            const t = normText(it?.title || it?.name || '');
            return queryTokens.length === 0 || queryTokens.some((tok) => t.includes(tok));
          })
        : [];
      if (relevant.length > 0) {
        void recordProviderStat(`sky:${ext.packageName}`, { ok: true, latencyMs: ms, streamCount: relevant.length });
        emitSection({
          source: ext.name,
          priority: score + Math.max(0, 400 - Math.round(ms / 10)),
          fastBadge: ms < 900 ? `⚡ ${ms}ms` : `${(ms / 1000).toFixed(1)}s`,
          kind: 'extension',
          packageName: ext.packageName,
          items: relevant.slice(0, 18),
        });
      } else {
        void recordProviderStat(`sky:${ext.packageName}`, { ok: true, latencyMs: ms, streamCount: 0 });
      }
    } catch (err) {
      console.warn(`[search] sky:${ext.packageName} failed: ${err?.message || err}`);
      void recordProviderStat(`sky:${ext.packageName}`, { ok: false, latencyMs: Date.now() - t0 });
    } finally {
      searchedCount += 1;
      emitStats(waveNum);
    }
  };

  // Extra Stremio catalog add-ons (TMDB Addon / Kitsu / Regional / IMDB Catalogs) in parallel
  tasks.push(
    fetchJsonFast(
      `https://anime-kitsu.strem.fun/catalog/anime/kitsu-anime-list/search=${encodeURIComponent(titleQuery)}.json`,
      {},
      4500,
      'kitsu',
    )
      .then((j) => {
        const list = Array.isArray(j?.metas) ? j.metas : [];
        if (list.length > 0) {
          emitSection({
            source: 'Anime · Kitsu',
            priority: 7900,
            fastBadge: '⚡ Catalog',
            kind: 'cinemeta',
            metaType: 'series',
            items: list.slice(0, 14),
          });
        }
      })
      .finally(() => {
        searchedCount += 1;
        emitStats(1);
      }),
  );

  const REGIONAL_LANG_CATS = new Set(['ml', 'ta', 'te', 'hi', 'kn', 'bn', 'mr', 'gu', 'pa']);
  if (langFilter && REGIONAL_LANG_CATS.has(langFilter)) {
    tasks.push(
      fetchJsonFast(
        `https://indian-regional-catalog.vercel.app/catalog/movie/${encodeURIComponent(langFilter)}.json`,
        {},
        5000,
        `regional-${langFilter}`,
      ).then((j) => {
        const list = Array.isArray(j?.metas) ? j.metas : [];
        const matches = list
          .filter((m) => {
            const t = normText(m?.name || '');
            return queryTokens.length === 0 || queryTokens.every((tok) => t.includes(tok)) || t.includes(normQuery);
          })
          .map((m, idx) => ({ m, sc: scoreCatalogHit(m, idx) + 450 }))
          .sort((a, b) => b.sc - a.sc)
          .slice(0, 12)
          .map((x) => x.m);
        if (matches.length > 0) {
          emitSection({
            source: `Regional Match (${langFilter.toUpperCase()})`,
            priority: 9700,
            fastBadge: '🌐 Lang Match',
            kind: 'cinemeta',
            metaType: 'movie',
            items: matches,
          });
        }
      }),
    );
  }

  // Launch Wave 1 alongside Tier-0 catalogs (bounded on 0.5-CPU Render so search never OOMs!)
  if (LOW_MEM_MODE) {
    let w1i = 0;
    const w1Workers = Array.from({ length: Math.min(3, wave1.length) }, async () => {
      while (w1i < wave1.length && !signal?.aborted) {
        await runExtTask(wave1[w1i++], 1, 5000);
      }
    });
    await Promise.allSettled([...tasks, ...w1Workers]);
  } else {
    const wave1Promises = wave1.map((entry) => runExtTask(entry, 1, 6000));
    await Promise.allSettled([...tasks, ...wave1Promises]);
  }

  // Launch Wave 2 (next 25, or ALL remaining in mode=all) with bounded concurrency = 6
  if (!signal?.aborted && wave2.length > 0) {
    let idx = 0;
    const concurrency = LOW_MEM_MODE ? 3 : 8;
    const workers = Array.from({ length: Math.min(concurrency, wave2.length) }, async () => {
      while (idx < wave2.length && !signal?.aborted) {
        const current = wave2[idx++];
        await runExtTask(current, 2, 4200);
      }
    });
    await Promise.allSettled(workers);
  }

  if (shouldCacheSearchSections(sections)) {
    searchResultCache.set(cacheKey, sections);
  }
  onEvent({
    type: 'stats',
    searched: plannedTotal,
    total: plannedTotal,
    eligibleSky: totalEligible,
    responded: sections.length,
    wave: 2,
    mode,
    done: true,
  });
  onEvent({ type: 'done', sections });
  return sections;
}

export async function runSearchHealthCheck() {
  const state = await loadState();
  const checkJson = async (name, url, opts = {}) => {
    const t0 = Date.now();
    const { data, error } = await fetchJsonFastWithMeta(url, opts, 4500, `health:${name}`);
    return { name, ok: Boolean(data), ...(error ? { error } : {}), latencyMs: Date.now() - t0 };
  };
  const checkExt = async (name, pkg) => {
    const ext = (state.extensions || []).find((e) => e.packageName === pkg && e.enabled !== false);
    if (!ext) return { name, pkg, ok: false, installed: false, latencyMs: 0 };
    const t0 = Date.now();
    try {
      const res = await invokeSkyPlugin(ext, 'search', ['Inception'], null, { timeoutMs: 5500 });
      const count = Array.isArray(res) ? res.length : 0;
      return { name, pkg, installed: true, ok: count > 0, count, latencyMs: Date.now() - t0 };
    } catch (err) {
      return { name, pkg, installed: true, ok: false, error: err?.message || String(err), latencyMs: Date.now() - t0 };
    }
  };
  const checks = await Promise.all([
    checkJson('imdb', 'https://v3.sg.media-imdb.com/suggestion/x/Inception.json', { headers: { 'User-Agent': DEFAULT_UA } }),
    checkJson('cinemeta', 'https://v3-cinemeta.strem.io/catalog/movie/top/search=Inception.json'),
    checkJson('anilist', 'https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: '{ Page(perPage: 1) { media(search: "Naruto") { id } } }' }),
    }),
    checkExt('castletv', 'com.igris.repo.castletv'),
    checkExt('netmirror', 'com.netmirror.skystream'),
    checkExt('hdhub4u', 'dev.akash.stars.hdhub4u'),
    checkExt('moviesdrive', 'dev.akash.stars.moviesdrive'),
  ]);
  return { ok: checks.some((c) => c.ok), checks };
}

export async function warmOnBoot() {
  await ensureStatsLoaded().catch(() => {});
  await ensureStreamCacheLoaded().catch(() => {});
  await new Promise((r) => setTimeout(r, LOW_MEM_MODE ? 8000 : 1500));
  try {
    // Skip aggressive boot warming if container RSS is already high
    if (LOW_MEM_MODE && process.memoryUsage().rss > 360 * 1024 * 1024) return;
    const res = await undiciFetch('https://v3-cinemeta.strem.io/catalog/movie/top.json', {
      dispatcher: probePool,
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return;
    const data = await res.json();
    const limit = LOW_MEM_MODE ? 2 : 4;
    for (const topItem of (data?.metas || []).slice(0, limit)) {
      if (LOW_MEM_MODE && process.memoryUsage().rss > 360 * 1024 * 1024) break;
      if (topItem?.name) {
        await runFastStreamsEngine({
          title: topItem.name,
          imdbId: topItem.imdb_id || topItem.id,
          tmdbId: topItem.moviedb_id ? String(topItem.moviedb_id) : undefined,
          type: 'movie',
        }).catch(() => {});
      }
      await new Promise((r) => setTimeout(r, 1200));
    }
  } catch {
    // Non-fatal boot warmup
  }
}
