import net from 'node:net';
import os from 'node:os';
import zlib from 'node:zlib';
import { Agent, fetch as undiciFetch } from 'undici';
import { airbluemDnsLookup } from './dohResolver.mjs';

const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const LOW_MEM = Boolean(process.env.RENDER || process.env.LOW_MEM === '1' || os.totalmem() < 1536 * 1024 * 1024);

export const proxyHttpAgent = new Agent({
  connections: LOW_MEM ? 28 : 72,
  pipelining: 1,
  keepAliveTimeout: 30_000,
  keepAliveMaxTimeout: 60_000,
  connect: { timeout: 3500, lookup: airbluemDnsLookup },
});

async function fetchWithSafeRedirects(targetUrl, opts = {}, maxHops = 5) {
  let current = targetUrl;
  for (let hop = 0; hop <= maxHops; hop++) {
    if (!isAllowedPublicUrl(current)) {
      throw new Error('Blocked redirect target URL');
    }
    const res = await undiciFetch(current, {
      ...opts,
      dispatcher: opts.dispatcher || proxyHttpAgent,
      redirect: 'manual',
    });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) return res;
      await res.body?.cancel?.().catch(() => {});
      current = new URL(loc, current).toString();
      continue;
    }
    return res;
  }
  throw new Error('Too many redirects');
}

const inlinePlaylists = new Map();
const MAX_PLAYLISTS = 60;

// Bounded LRU RAM cache for Zero-Buffer HLS playlists, segments & MP4 head chunks
const MAX_RAM_CACHE_BYTES = (LOW_MEM ? 20 : 80) * 1024 * 1024;
const CACHE_TTL_MS = 120_000;
const ramCache = new Map(); // cacheKey -> { buf: Buffer, contentType, status, contentRange, acceptRanges, createdAt }
let ramCacheBytes = 0;
const inflightPrefetch = new Map();
const hlsNextSegMap = new Map(); // segAbsUrl -> { hParam, next: string[] }

function evictRamIfNeeded(neededBytes) {
  const now = Date.now();
  for (const [k, v] of ramCache.entries()) {
    if (now - v.createdAt > CACHE_TTL_MS) {
      ramCacheBytes -= v.buf.length;
      ramCache.delete(k);
    }
  }
  while (ramCacheBytes + neededBytes > MAX_RAM_CACHE_BYTES && ramCache.size > 0) {
    const oldestKey = ramCache.keys().next().value;
    const oldest = ramCache.get(oldestKey);
    if (oldest) ramCacheBytes -= oldest.buf.length;
    ramCache.delete(oldestKey);
  }
}

function setRamEntry(key, entry) {
  if (!entry?.buf || entry.buf.length > 16 * 1024 * 1024) return;
  const old = ramCache.get(key);
  if (old) {
    ramCacheBytes -= old.buf.length;
    ramCache.delete(key);
  }
  evictRamIfNeeded(entry.buf.length);
  ramCache.set(key, { ...entry, createdAt: Date.now() });
  ramCacheBytes += entry.buf.length;
}

export function getRamEntry(key) {
  const entry = ramCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.createdAt > CACHE_TTL_MS) {
    ramCacheBytes -= entry.buf.length;
    ramCache.delete(key);
    return null;
  }
  // Touch LRU
  ramCache.delete(key);
  ramCache.set(key, entry);
  return entry;
}

export function getProxyCacheStats() {
  return {
    entries: ramCache.size,
    bytes: ramCacheBytes,
    trackedSegments: hlsNextSegMap.size,
  };
}

export function storeInlineM3u8(content) {
  while (inlinePlaylists.size >= MAX_PLAYLISTS) {
    const oldest = inlinePlaylists.keys().next().value;
    inlinePlaylists.delete(oldest);
  }
  const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  inlinePlaylists.set(id, content);
  return `/api/inline-m3u8/${id}.m3u8`;
}

export function getInlineM3u8(id) {
  const cleanId = id.replace(/\.m3u8$/i, '');
  return inlinePlaylists.get(cleanId) ?? null;
}

export function isAllowedPublicUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase();
  if (!host) return false;
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return false;
  }
  const ipType = net.isIP(host);
  if (ipType === 4) {
    const parts = host.split('.').map(Number);
    if (
      parts[0] === 10 ||
      parts[0] === 127 ||
      (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
      (parts[0] === 192 && parts[1] === 168) ||
      (parts[0] === 169 && parts[1] === 254)
    ) {
      return false;
    }
  } else if (ipType === 6) {
    if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80')) {
      return false;
    }
  }
  return true;
}

export function decodeBase64UrlJson(b64) {
  if (!b64) return null;
  try {
    const norm = b64.replace(/-/g, '+').replace(/_/g, '/');
    const json = Buffer.from(norm, 'base64').toString('utf8');
    return JSON.parse(json);
  } catch {
    return null;
  }
}

export function encodeBase64UrlJson(obj) {
  return Buffer.from(JSON.stringify(obj), 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function buildProxyUrl(targetUrl, headers = null) {
  if (!targetUrl || typeof targetUrl !== 'string') return targetUrl;
  if (targetUrl.startsWith('/api/')) return targetUrl;
  const params = new URLSearchParams({ url: targetUrl });
  if (headers && Object.keys(headers).length > 0) {
    params.set('h', encodeBase64UrlJson(headers));
  }
  return `/api/proxy?${params.toString()}`;
}

export function resolveMagicStreamUrl(url, headers = null) {
  if (!url || typeof url !== 'string') return url;
  if (url.startsWith('magic_m3u8:')) {
    try {
      const b64 = url.slice('magic_m3u8:'.length);
      const m3u8 = Buffer.from(b64, 'base64').toString('utf8');
      return storeInlineM3u8(m3u8);
    } catch {
      return url;
    }
  }
  if (url.startsWith('MAGIC_PROXY_v1') || url.startsWith('MAGIC_PROXY:')) {
    try {
      const prefix = url.startsWith('MAGIC_PROXY_v1') ? 'MAGIC_PROXY_v1' : 'MAGIC_PROXY:';
      const realUrl = Buffer.from(url.slice(prefix.length), 'base64').toString('utf8');
      return buildProxyUrl(realUrl, headers);
    } catch {
      return url;
    }
  }
  if (url.startsWith('MAGIC_PROXY_v2')) {
    try {
      const config = JSON.parse(
        Buffer.from(url.slice('MAGIC_PROXY_v2'.length), 'base64').toString('utf8'),
      );
      return buildProxyUrl(config.url, config.headers || headers);
    } catch {
      return url;
    }
  }
  if (/^https?:\/\//i.test(url)) {
    return buildProxyUrl(url, headers);
  }
  return url;
}

export function unpackProxyTarget(maybeProxiedUrl) {
  if (!maybeProxiedUrl) return { url: '', headers: {} };
  if (maybeProxiedUrl.startsWith('/api/proxy?')) {
    const q = new URLSearchParams(maybeProxiedUrl.slice('/api/proxy?'.length));
    return {
      url: q.get('url') || '',
      headers: decodeBase64UrlJson(q.get('h') || '') || {},
      hParam: q.get('h') || '',
    };
  }
  return { url: maybeProxiedUrl, headers: {}, hParam: '' };
}

function buildUpstreamHeaders(customHeaders = {}, extraRange = null) {
  const headers = {
    'User-Agent': customHeaders['User-Agent'] || customHeaders['user-agent'] || DEFAULT_USER_AGENT,
    Accept: '*/*',
    Connection: 'keep-alive',
  };
  for (const [k, v] of Object.entries(customHeaders || {})) {
    if (v != null && k.toLowerCase() !== 'host') {
      headers[k] = String(v);
    }
  }
  if (extraRange) headers.Range = extraRange;
  return headers;
}

// Dynamic open-CDN segment host cache (keyed by hostname + path prefix so /vd/ vs /vdb/ never collide!)
const directHostCache = new Map();
const DIRECT_HOST_TTL_MS = 10 * 60_000;

function directCacheKey(sampleUrl) {
  try {
    const u = new URL(sampleUrl);
    const prefix = u.pathname.split('/').slice(0, 2).join('/');
    return `${u.hostname.toLowerCase()}${prefix}`;
  } catch {
    return '';
  }
}

async function canServeSegmentDirect(sampleUrl, { requireCors = false } = {}) {
  const baseKey = directCacheKey(sampleUrl);
  if (!baseKey) return false;
  const key = requireCors ? `${baseKey}|cors` : baseKey;
  const cached = directHostCache.get(key);
  if (cached && Date.now() - cached.at < DIRECT_HOST_TTL_MS) {
    return cached.ok;
  }
  try {
    const r = await fetchWithSafeRedirects(sampleUrl, {
      dispatcher: proxyHttpAgent,
      method: 'GET',
      headers: { Range: 'bytes=0-1023', Accept: '*/*' },
      signal: AbortSignal.timeout(1500),
    });
    const acao = (r.headers.get('access-control-allow-origin') || '').trim();
    const ok = (r.status === 200 || r.status === 206) && (!requireCors || acao === '*' || acao.startsWith('http'));
    await r.body?.cancel?.().catch(() => {});
    if (directHostCache.size >= 200) directHostCache.delete(directHostCache.keys().next().value);
    directHostCache.set(key, { ok, at: Date.now() });
    return ok;
  } catch {
    directHostCache.set(key, { ok: false, at: Date.now() });
    return false;
  }
}

function rewriteM3u8Content(content, baseUrl, headersParam, { directSegs = false, requireCors = false, directAllowedHosts = new Set() } = {}) {
  const orderedSegs = [];
  const orderedVariants = [];
  const orderedAudioPlaylists = [];
  let expectVariantNext = false;

  const isHostDirect = (absUrl) => {
    if (!directSegs) return false;
    const baseKey = directCacheKey(absUrl);
    if (!baseKey) return false;
    const key = requireCors ? `${baseKey}|cors` : baseKey;
    return directAllowedHosts.has(key) || directHostCache.get(key)?.ok === true;
  };

  const resolveAndWrap = (uri, trackAs = 'seg') => {
    const trimmed = uri.trim();
    if (!trimmed || trimmed.startsWith('data:')) return uri;
    try {
      const abs = new URL(trimmed, baseUrl).toString();
      if (trackAs === 'seg') {
        orderedSegs.push(abs);
        // Leave verified-open video segments DIRECT for instant ~300ms seeking & zero Render CPU load!
        if (isHostDirect(abs)) return abs;
      } else if (trackAs === 'variant') {
        orderedVariants.push(abs);
      } else if (trackAs === 'audio') {
        orderedAudioPlaylists.push(abs);
      }
      const params = new URLSearchParams({ url: abs });
      if (headersParam) params.set('h', headersParam);
      if (directSegs && (trackAs === 'variant' || trackAs === 'audio')) {
        params.set(requireCors ? 'cors' : 'native', '1');
      }
      return `/api/proxy?${params.toString()}`;
    } catch {
      return uri;
    }
  };

  const rewritten = content
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        expectVariantNext = trimmed.startsWith('#EXT-X-STREAM-INF');
        const isAudioMedia = /^#EXT-X-MEDIA:.*TYPE=AUDIO/i.test(trimmed);
        return line.replace(/URI="([^"]+)"/g, (_, uri) => `URI="${resolveAndWrap(uri, isAudioMedia ? 'audio' : 'key')}"`);
      }
      const isVariant = expectVariantNext || /\.m3u8(\?|$)/i.test(trimmed);
      expectVariantNext = false;
      return resolveAndWrap(trimmed, isVariant ? 'variant' : 'seg');
    })
    .join('\n');

  // Register lean lookahead chain only when segments are actually proxied (avoid wasting Render RAM!)
  if (!directSegs && orderedSegs.length > 0) {
    if (hlsNextSegMap.size > 4000) hlsNextSegMap.clear();
    const lookahead = LOW_MEM ? 1 : 2;
    for (let i = 0; i < orderedSegs.length; i++) {
      hlsNextSegMap.set(orderedSegs[i], {
        hParam: headersParam,
        next: orderedSegs.slice(i + 1, i + 1 + lookahead),
      });
    }
  }

  return { rewritten, orderedSegs, orderedVariants, orderedAudioPlaylists };
}

async function prefetchUrlToRam(absUrl, hParam = '', rangeHeader = null) {
  if (!isAllowedPublicUrl(absUrl)) return null;
  const key = rangeHeader ? `${absUrl}|${rangeHeader}` : absUrl;
  const hit = getRamEntry(key);
  if (hit) return hit;
  if (inflightPrefetch.has(key)) return inflightPrefetch.get(key);

  const p = (async () => {
    try {
      const customHeaders = decodeBase64UrlJson(hParam) || {};
      const res = await fetchWithSafeRedirects(absUrl, {
        dispatcher: proxyHttpAgent,
        method: 'GET',
        headers: buildUpstreamHeaders(customHeaders, rangeHeader),
        signal: AbortSignal.timeout(5500),
      });
      if (!res.ok) return null;
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      const lenHint = Number(res.headers.get('content-length') || 0);
      if (lenHint > 12 * 1024 * 1024) return null;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > 12 * 1024 * 1024) return null;

      if (contentType.includes('mpegurl') || /\.m3u8(\?|$)/i.test(res.url || absUrl)) {
        const { rewritten, orderedSegs, orderedVariants, orderedAudioPlaylists } = rewriteM3u8Content(
          buf.toString('utf8'),
          res.url || absUrl,
          hParam,
        );
        const entry = {
          buf: Buffer.from(rewritten, 'utf8'),
          contentType: 'application/vnd.apple.mpegurl; charset=utf-8',
          status: 200,
          contentRange: null,
          acceptRanges: 'none',
        };
        setRamEntry(key, entry);
        // Warm first video variant & audio track sub-playlists for instant language switching
        if (orderedVariants.length > 0) {
          void prefetchUrlToRam(orderedVariants[0], hParam);
        } else if (orderedSegs.length > 0) {
          for (const seg of orderedSegs.slice(0, 2)) {
            void prefetchUrlToRam(seg, hParam);
          }
        }
        for (const audioPl of orderedAudioPlaylists.slice(0, 3)) {
          void prefetchUrlToRam(audioPl, hParam);
        }
        return entry;
      }

      if (rangeHeader && res.status !== 206) {
        return null;
      }

      const entry = {
        buf,
        contentType: res.headers.get('content-type') || 'application/octet-stream',
        status: res.status,
        contentRange: res.headers.get('content-range') || null,
        acceptRanges: res.headers.get('accept-ranges') || 'bytes',
      };
      setRamEntry(key, entry);
      return entry;
    } catch {
      return null;
    } finally {
      inflightPrefetch.delete(key);
    }
  })();

  inflightPrefetch.set(key, p);
  return p;
}

const VLC_BLOCK_SIZE = 2 * 1024 * 1024;

function vlcBlockRange(blockIdx) {
  const start = blockIdx * VLC_BLOCK_SIZE;
  const end = start + VLC_BLOCK_SIZE - 1;
  return `bytes=${start}-${end}`;
}

export async function prewarmStreamUrl(maybeProxiedUrl, customHeaders = null) {
  try {
    const unpacked = unpackProxyTarget(maybeProxiedUrl);
    const targetUrl = unpacked.url || maybeProxiedUrl;
    if (!isAllowedPublicUrl(targetUrl)) return false;
    const hParam = unpacked.hParam || (customHeaders && Object.keys(customHeaders).length ? encodeBase64UrlJson(customHeaders) : '');
    const looksHls = /\.m3u8(\?|$)/i.test(targetUrl);
    if (looksHls) {
      return !!(await prefetchUrlToRam(targetUrl, hParam));
    }
    // VLC Multi-Range Pre-warm: load first 2MB block immediately + start block 1 in parallel
    const b0 = await prefetchUrlToRam(targetUrl, hParam, vlcBlockRange(0));
    if (b0 && b0.status === 206) {
      void prefetchUrlToRam(targetUrl, hParam, vlcBlockRange(1));
    }
    return !!b0;
  } catch {
    return false;
  }
}

const subVttCache = new Map(); // normalizedUrl -> { vtt, createdAt }
const MAX_SUB_CACHE = 60;
const SUB_CACHE_TTL_MS = 15 * 60_000;

function decodeSubtitleBytes(buf) {
  let raw = buf;
  if (raw.length >= 2 && raw[0] === 0x1f && raw[1] === 0x8b) {
    try {
      raw = zlib.gunzipSync(raw);
    } catch {
      // Fall through if not actually gzip
    }
  }
  const utf8 = raw.toString('utf8');
  const badChars = (utf8.match(/\uFFFD/g) || []).length;
  if (badChars > 3 && badChars / Math.max(1, utf8.length) > 0.005) {
    try {
      return new TextDecoder('windows-1252').decode(raw);
    } catch {
      return utf8;
    }
  }
  return utf8;
}

function stripLegacyNoticeCues(vttText) {
  const blocks = vttText.split(/\n{2,}/);
  const kept = blocks.filter((b, i) => {
    if (i === 0 && /^WEBVTT/i.test(b.trim())) return true;
    return !/RosettaSubs moved\s*[—–-]\s*reinstall/i.test(b);
  });
  return kept.join('\n\n').trim() + '\n';
}

function parseVttTime(ts) {
  const m = String(ts).trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})$/);
  if (!m) return null;
  const h = Number(m[1] || 0);
  const min = Number(m[2]);
  const sec = Number(m[3]);
  const ms = Number(m[4].padEnd(3, '0'));
  return h * 3600 + min * 60 + sec + ms / 1000;
}

function formatVttTime(totalSec) {
  const clamped = Math.max(0, totalSec);
  const totalMs = Math.round(clamped * 1000);
  const h = Math.floor(totalMs / 3600000);
  const m = Math.floor((totalMs % 3600000) / 60000);
  const s = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

export function shiftVttTimestamps(vttText, offsetSec = 0) {
  const offset = Number(offsetSec);
  if (!Number.isFinite(offset) || Math.abs(offset) < 0.001) return vttText;
  const normalized = String(vttText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const blocks = normalized.split(/\n{2,}/);
  const out = [];
  for (const block of blocks) {
    const trimmed = block.trim();
    if (!trimmed) continue;
    if (/^WEBVTT/i.test(trimmed) || /^NOTE\b/i.test(trimmed) || /^STYLE\b/i.test(trimmed)) {
      out.push(trimmed);
      continue;
    }
    const lines = trimmed.split('\n');
    const timeIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeIdx === -1) continue;
    const m = lines[timeIdx].match(/^(\S+)\s*-->\s*(\S+)(.*)$/);
    if (!m) {
      out.push(trimmed);
      continue;
    }
    const start = parseVttTime(m[1]);
    const end = parseVttTime(m[2]);
    if (start === null || end === null) {
      out.push(trimmed);
      continue;
    }
    const nextEnd = end + offset;
    if (nextEnd <= 0.05) continue;
    const nextStart = Math.max(0, start + offset);
    if (nextEnd <= nextStart + 0.05) continue;
    const nextLines = [...lines];
    nextLines[timeIdx] = `${formatVttTime(nextStart)} --> ${formatVttTime(nextEnd)}${m[3] || ''}`;
    out.push(nextLines.join('\n'));
  }
  if (out.length === 0 || !/^WEBVTT/i.test(out[0])) {
    out.unshift('WEBVTT');
  }
  return `${out.join('\n\n')}\n`;
}

export function srtToVtt(srtText) {
  const normalized = String(srtText || '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/^[ \t]+$/gm, '');
  if (/^WEBVTT\b/i.test(normalized.trimStart())) {
    return stripLegacyNoticeCues(normalized.trim());
  }
  const converted = normalized
    .replace(/(\d{1,2}:\d{2}:\d{2}),(\d{1,3})/g, (_, hms, ms) => {
      const parts = hms.split(':');
      return `${parts[0].padStart(2, '0')}:${parts[1]}:${parts[2]}.${ms.padEnd(3, '0')}`;
    })
    .replace(/(\d{1,2}:\d{2}:\d{2})\.(\d{1,3})/g, (_, hms, ms) => {
      const parts = hms.split(':');
      return `${parts[0].padStart(2, '0')}:${parts[1]}:${parts[2]}.${ms.padEnd(3, '0')}`;
    })
    .replace(/^\d+[ \t]*\n(?=\d{2}:\d{2}:\d{2}\.\d{3}[ \t]*-->)/gm, '')
    .trim();
  return stripLegacyNoticeCues(`WEBVTT\n\n${converted}\n`);
}

function sendBufferEntry(res, entry, rangeHeader) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges');
  res.setHeader('X-AirBluem-Cache', 'HIT');

  // If caller asked for Range=bytes=A-B and we cached 0-(1.5MB-1), slice exact range!
  if (rangeHeader && entry.buf.length > 0 && /^bytes=\d+-\d*$/i.test(rangeHeader) && entry.status === 206 && entry.contentRange) {
    const m = rangeHeader.match(/^bytes=(\d+)-(\d*)$/i);
    const crMatch = entry.contentRange.match(/^bytes\s+(\d+)-(\d+)\/(\d+|\*)$/i);
    if (m && crMatch) {
      const reqStart = Number(m[1]);
      const cStart = Number(crMatch[1]);
      const cEnd = Number(crMatch[2]);
      const total = crMatch[3];
      if (reqStart >= cStart && reqStart <= cEnd) {
        const reqEnd = m[2] ? Math.min(Number(m[2]), cEnd) : cEnd;
        const slice = entry.buf.subarray(reqStart - cStart, reqEnd - cStart + 1);
        res.status(206);
        res.setHeader('Content-Type', entry.contentType);
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Content-Range', `bytes ${reqStart}-${reqEnd}/${total}`);
        res.setHeader('Content-Length', String(slice.length));
        res.send(slice);
        return true;
      }
    }
    return false;
  }

  res.status(entry.status || 200);
  if (entry.contentType) res.setHeader('Content-Type', entry.contentType);
  if (entry.contentRange) res.setHeader('Content-Range', entry.contentRange);
  if (entry.acceptRanges) res.setHeader('Accept-Ranges', entry.acceptRanges);
  res.setHeader('Content-Length', String(entry.buf.length));
  res.send(entry.buf);
  return true;
}

export function isProbableHtmlPageUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return true;
  if (s.startsWith('/api/')) return false;
  if (/^magnet:/i.test(s)) return true;
  if (/\.(m3u8|mp4|mkv|webm|mov|m4v|ts|mpd|avi)(\?|$|#)/i.test(s)) return false;
  if (/\.(html?|php|aspx?|jsp)(\?|$|#)/i.test(s)) return true;
  try {
    const u = new URL(s);
    const p = u.pathname || '/';
    if (p === '/' || (p.length > 2 && p.endsWith('/') && !/\/hls\/?$/i.test(p))) return true;
    if (/\/(?:movie|movies|series|show|shows|watch|episode|season|category|tag)\/[^/]+$/i.test(p) && !u.searchParams.has('token')) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function handleMediaProxy(req, res) {
  const targetUrl = String(req.query.url || '');
  if (!isAllowedPublicUrl(targetUrl)) {
    res.status(400).json({ error: 'Invalid or disallowed proxy URL' });
    return;
  }
  if (isProbableHtmlPageUrl(targetUrl)) {
    res.status(415).json({ error: 'Upstream URL is a webpage, not a playable video stream' });
    return;
  }

  const hParam = typeof req.query.h === 'string' ? req.query.h : '';
  const wantNative = req.query.native === '1' || req.headers['x-airbluem-native'] === '1';
  const wantCors = !wantNative && req.query.cors === '1';
  const directSegs = wantNative || wantCors;
  const customHeaders = decodeBase64UrlJson(hParam) || {};
  const rangeHeader = req.headers.range ? String(req.headers.range) : null;

  // Trigger lean HLS lookahead ONLY for sequential non-Range fetches (never amplify seek probes!)
  if (!rangeHeader) {
    const chainInfo = hlsNextSegMap.get(targetUrl);
    if (chainInfo?.next?.length) {
      for (const nextUrl of chainInfo.next.slice(0, LOW_MEM ? 1 : 2)) {
        void prefetchUrlToRam(nextUrl, chainInfo.hParam || hParam);
      }
    }
  }

  // Sliding 2MB block reader ONLY for large/open-ended MP4/MKV Range seeks — NOT small HLS segment probes!
  const rangeMatch = rangeHeader?.match(/^bytes=(\d+)-(\d*)$/i);
  const reqStart = rangeMatch ? Number(rangeMatch[1]) : 0;
  const reqEnd = rangeMatch && rangeMatch[2] ? Number(rangeMatch[2]) : null;
  const reqLen = reqEnd !== null ? reqEnd - reqStart + 1 : 0;
  const isSmallSeekProbe = Boolean(rangeMatch && reqEnd !== null && reqLen > 0 && reqLen <= 262144);
  if (rangeMatch && !isSmallSeekProbe && !/\.m3u8(\?|$)/i.test(targetUrl) && !/\/seg[-_]/i.test(targetUrl)) {
    const blockIdx = Math.floor(reqStart / VLC_BLOCK_SIZE);
    const curBlockKey = `${targetUrl}|${vlcBlockRange(blockIdx)}`;

    let blockEntry = getRamEntry(curBlockKey);
    if (!blockEntry && (reqEnd === null || reqLen <= VLC_BLOCK_SIZE)) {
      blockEntry = await prefetchUrlToRam(targetUrl, hParam, vlcBlockRange(blockIdx));
    }
    if (blockEntry && blockEntry.status === 206) {
      const aheadCount = LOW_MEM ? 1 : 2;
      for (let ahead = 1; ahead <= aheadCount; ahead++) {
        void prefetchUrlToRam(targetUrl, hParam, vlcBlockRange(blockIdx + ahead));
      }
      if (sendBufferEntry(res, blockEntry, rangeHeader)) {
        return;
      }
    }
  }

  // Check exact RAM cache hit (keep native / cors / full-proxy playlists completely isolated!)
  const modeTag = wantNative ? 'native' : wantCors ? 'cors' : 'proxy';
  const cacheKeyBase = /\.m3u8(\?|$)/i.test(targetUrl)
    ? `${targetUrl}|${modeTag}`
    : targetUrl;
  const directCacheHit =
    getRamEntry(rangeHeader ? `${cacheKeyBase}|${rangeHeader}` : cacheKeyBase) ||
    (!rangeHeader ? getRamEntry(cacheKeyBase) : null);

  if (directCacheHit && sendBufferEntry(res, directCacheHit, rangeHeader)) {
    return;
  }

  const headers = buildUpstreamHeaders(customHeaders, rangeHeader);
  const controller = new AbortController();
  req.on('close', () => controller.abort());

  try {
    const upstream = await fetchWithSafeRedirects(targetUrl, {
      dispatcher: proxyHttpAgent,
      method: 'GET',
      headers,
      signal: controller.signal,
    });

    const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
    const isPlaylist =
      contentType.includes('mpegurl') ||
      contentType.includes('x-mpegurl') ||
      /\.m3u8(\?|$)/i.test(upstream.url || targetUrl);

    if (isPlaylist && upstream.ok) {
      const text = await upstream.text();
      const directAllowedHosts = new Set();
      if (directSegs) {
        const sampleLine = text
          .split(/\r?\n/)
          .map((l) => l.trim())
          .find((l) => l && !l.startsWith('#') && !/\.m3u8(\?|$)/i.test(l));
        if (sampleLine) {
          try {
            const sampleAbs = new URL(sampleLine, upstream.url || targetUrl).toString();
            if (await canServeSegmentDirect(sampleAbs, { requireCors: wantCors })) {
              const dk = directCacheKey(sampleAbs);
              if (dk) directAllowedHosts.add(wantCors ? `${dk}|cors` : dk);
            }
          } catch {
            // fallback to full proxy
          }
        }
      }
      const { rewritten, orderedSegs, orderedVariants, orderedAudioPlaylists } = rewriteM3u8Content(
        text,
        upstream.url || targetUrl,
        hParam,
        { directSegs, requireCors: wantCors, directAllowedHosts },
      );
      const outBuf = Buffer.from(rewritten, 'utf8');
      setRamEntry(cacheKeyBase, {
        buf: outBuf,
        contentType: 'application/vnd.apple.mpegurl; charset=utf-8',
        status: 200,
        contentRange: null,
        acceptRanges: 'none',
      });
      if (!directSegs) {
        if (orderedVariants.length > 0) {
          void prefetchUrlToRam(orderedVariants[0], hParam);
        } else if (orderedSegs.length > 0) {
          void prefetchUrlToRam(orderedSegs[0], hParam);
        }
        for (const audioPl of orderedAudioPlaylists.slice(0, LOW_MEM ? 1 : 2)) {
          void prefetchUrlToRam(audioPl, hParam);
        }
      }

      res.status(200);
      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
      res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(outBuf);
      return;
    }

    res.status(upstream.status);
    const forwardHeaders = [
      'content-type',
      'content-length',
      'content-range',
      'accept-ranges',
      'etag',
      'last-modified',
    ];
    for (const h of forwardHeaders) {
      const val = upstream.headers.get(h);
      if (val) res.setHeader(h, val);
    }
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges');

    if (!upstream.body) {
      res.end();
      return;
    }

    const contentLength = Number(upstream.headers.get('content-length') || 0);
    const shouldCacheSegment =
      upstream.ok && !rangeHeader && contentLength > 0 && contentLength <= 8 * 1024 * 1024;
    const chunks = shouldCacheSegment ? [] : null;

    const reader = upstream.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const buf = Buffer.from(value);
      if (chunks) chunks.push(buf);
      if (!res.writableEnded) res.write(buf);
    }
    res.end();

    if (chunks && chunks.length > 0) {
      setRamEntry(targetUrl, {
        buf: Buffer.concat(chunks),
        contentType: upstream.headers.get('content-type') || 'application/octet-stream',
        status: upstream.status,
        contentRange: upstream.headers.get('content-range') || null,
        acceptRanges: upstream.headers.get('accept-ranges') || 'bytes',
      });
    }
  } catch (err) {
    if (err?.name === 'AbortError') return;
    if (!res.headersSent) {
      res.status(502).json({ error: `Proxy fetch failed: ${err?.message || err}` });
    }
  }
}

export async function handleSubtitleVtt(req, res) {
  const targetUrl = String(req.query.url || '');
  if (!isAllowedPublicUrl(targetUrl)) {
    res.status(400).send('Invalid subtitle URL');
    return;
  }
  const offsetRaw = Number(req.query.offset || 0);
  const offsetSec = Number.isFinite(offsetRaw) ? Math.max(-7200, Math.min(7200, offsetRaw)) : 0;
  const hParam = typeof req.query.h === 'string' ? req.query.h : '';
  const customHeaders = decodeBase64UrlJson(hParam) || {};

  try {
    let baseVtt = null;
    const cached = subVttCache.get(targetUrl);
    if (cached && Date.now() - cached.createdAt < SUB_CACHE_TTL_MS) {
      baseVtt = cached.vtt;
    } else {
      const upstream = await fetchWithSafeRedirects(targetUrl, {
        dispatcher: proxyHttpAgent,
        headers: buildUpstreamHeaders(customHeaders),
        signal: AbortSignal.timeout(9000),
      });
      if (!upstream.ok) {
        res.status(upstream.status).send('Subtitle unavailable');
        return;
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      if (buf.length === 0) {
        res.status(502).send('Empty subtitle file');
        return;
      }
      // Reject zipped archives cleanly with clear status instead of feeding binary to <track>
      if (buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) {
        res.status(415).send('Zipped subtitle archive not supported');
        return;
      }
      const text = decodeSubtitleBytes(buf);
      if (/^\s*<(?:!doctype\s+html|html)\b/i.test(text)) {
        res.status(502).send('Upstream returned HTML instead of subtitle');
        return;
      }
      baseVtt = srtToVtt(text);
      if (subVttCache.size >= MAX_SUB_CACHE) {
        const oldestKey = subVttCache.keys().next().value;
        subVttCache.delete(oldestKey);
      }
      subVttCache.set(targetUrl, { vtt: baseVtt, createdAt: Date.now() });
    }

    const finalVtt = Math.abs(offsetSec) >= 0.001 ? shiftVttTimestamps(baseVtt, offsetSec) : baseVtt;
    res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges');
    res.send(finalVtt);
  } catch (err) {
    res.status(502).send(`Subtitle error: ${err?.message || err}`);
  }
}
