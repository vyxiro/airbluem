import dns from 'node:dns';
import net from 'node:net';

export const DOH_PROVIDERS = {
  cloudflare: 'https://cloudflare-dns.com/dns-query',
  google: 'https://dns.google/dns-query',
  quad9: 'https://dns.quad9.net/dns-query',
  adguard: 'https://dns.adguard.com/dns-query',
};

const NEGATIVE_TTL_MS = 60_000;
const MAX_CACHE_ENTRIES = 512;
const FAILURE_THRESHOLD = 3;
const BASE_COOLDOWN_MS = 30_000;
const MAX_COOLDOWN_MS = 5 * 60_000;

let config = {
  enabled: false,
  provider: 'cloudflare',
  customUrl: '',
};

const dnsCache = new Map(); // domain -> { ip: string | null, expiry: number }
const inflight = new Map(); // domain -> Promise<string | null>
let consecutiveFailures = 0;
let breakerOpenUntil = 0;
let breakerTrips = 0;
let halfOpenInFlight = false;

function getEndpoint() {
  if (config.provider === 'custom' && config.customUrl) {
    try {
      const u = new URL(config.customUrl);
      if (u.protocol === 'https:') return u.toString();
    } catch {
      // fall through
    }
  }
  return DOH_PROVIDERS[config.provider] || DOH_PROVIDERS.cloudflare;
}

export function applyDohSettings({ enabled, provider, customUrl } = {}) {
  const nextEnabled = Boolean(enabled);
  const nextProvider = provider && (DOH_PROVIDERS[provider] || provider === 'custom') ? provider : 'cloudflare';
  const nextCustom = typeof customUrl === 'string' ? customUrl.trim() : '';
  const changed =
    nextEnabled !== config.enabled || nextProvider !== config.provider || nextCustom !== config.customUrl;
  config = { enabled: nextEnabled, provider: nextProvider, customUrl: nextCustom };
  if (changed) {
    dnsCache.clear();
    consecutiveFailures = 0;
    breakerOpenUntil = 0;
    breakerTrips = 0;
    halfOpenInFlight = false;
  }
}

export function getDohStatus() {
  const degraded = breakerOpenUntil > Date.now();
  return {
    enabled: config.enabled,
    provider: config.provider,
    endpoint: getEndpoint(),
    status: !config.enabled ? 'off' : degraded ? 'degraded' : 'active',
    cachedDomains: dnsCache.size,
  };
}

function pruneCache() {
  if (dnsCache.size <= MAX_CACHE_ENTRIES) return;
  const now = Date.now();
  for (const [k, v] of dnsCache.entries()) {
    if (v.expiry <= now) dnsCache.delete(k);
  }
  while (dnsCache.size > MAX_CACHE_ENTRIES) {
    const oldest = dnsCache.keys().next().value;
    if (oldest === undefined) break;
    dnsCache.delete(oldest);
  }
}

export async function resolveHostViaDoh(hostname) {
  if (!config.enabled) return null;
  if (!hostname || net.isIP(hostname) !== 0) return null;
  const domain = hostname.toLowerCase();
  if (domain === 'localhost' || domain.endsWith('.local') || domain.endsWith('.internal')) return null;

  const now = Date.now();
  const cached = dnsCache.get(domain);
  if (cached && cached.expiry > now) return cached.ip;
  if (inflight.has(domain)) return inflight.get(domain);

  if (breakerOpenUntil > now) return null;
  if (breakerOpenUntil > 0 && halfOpenInFlight) return null;
  if (breakerOpenUntil > 0) halfOpenInFlight = true;

  const p = (async () => {
    let ip = null;
    let ttlMs = 300_000;
    let answered = false;
    try {
      const url = `${getEndpoint()}?name=${encodeURIComponent(domain)}&type=A`;
      const res = await fetch(url, {
        headers: { Accept: 'application/dns-json' },
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) {
        answered = true;
        const data = await res.json();
        const ans = Array.isArray(data?.Answer) ? data.Answer : [];
        const aRec = ans.find((r) => r?.type === 1 && typeof r?.data === 'string' && net.isIPv4(r.data));
        if (aRec) {
          ip = aRec.data;
          ttlMs = Math.max(30_000, Math.min(3600_000, Number(aRec.TTL || 300) * 1000));
        }
      }
    } catch {
      answered = false;
    } finally {
      inflight.delete(domain);
      halfOpenInFlight = false;
    }

    const doneAt = Date.now();
    dnsCache.set(domain, {
      ip,
      expiry: doneAt + (ip ? ttlMs : NEGATIVE_TTL_MS),
    });
    pruneCache();

    if (answered) {
      consecutiveFailures = 0;
      breakerOpenUntil = 0;
      breakerTrips = 0;
    } else {
      consecutiveFailures += 1;
      if (breakerOpenUntil > 0 || consecutiveFailures >= FAILURE_THRESHOLD) {
        breakerTrips = Math.min(breakerTrips + 1, 8);
        const cooldown = Math.min(BASE_COOLDOWN_MS * (1 << (breakerTrips - 1)), MAX_COOLDOWN_MS);
        breakerOpenUntil = doneAt + cooldown;
        consecutiveFailures = 0;
      }
    }
    return ip;
  })();

  inflight.set(domain, p);
  return p;
}

// Node/undici compatible custom DNS lookup that prefers DoH when enabled and falls back cleanly
export function airbluemDnsLookup(hostname, options, callback) {
  const cb = typeof options === 'function' ? options : callback;
  const opts = typeof options === 'object' && options !== null ? options : {};
  if (!config.enabled || !hostname || net.isIP(hostname) !== 0) {
    dns.lookup(hostname, opts, cb);
    return;
  }
  resolveHostViaDoh(hostname)
    .then((ip) => {
      if (!ip) {
        dns.lookup(hostname, opts, cb);
        return;
      }
      if (opts.all) {
        cb(null, [{ address: ip, family: 4 }]);
      } else {
        cb(null, ip, 4);
      }
    })
    .catch(() => {
      dns.lookup(hostname, opts, cb);
    });
}
