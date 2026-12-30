import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ChevronDown, Loader2, Search as SearchIcon, RefreshCw, X, Trash2 } from 'lucide-react';
import { addonsApi, extensionsApi, normalizeExtensionItem } from '../api/client';
import { useApp } from '../context/AppContext';
import type { MediaItem } from '../types';
import { HeroCarousel } from '../components/HeroCarousel';
import { ContinueWatchingCard, MediaCard, MediaRow, TopTenRow } from '../components/MediaRow';
import { DisclaimerModal } from '../components/DisclaimerModal';
import { AirBluemWordmark } from '../components/AirBluemLogo';
import { OttBrandLogo } from '../components/OttLogos';

const OTT_PLATFORMS = [
  { id: 'all', label: 'All', color: '#ff6b9d', manifest: '', type: 'movie', catId: '' },
  { id: 'nfx', label: 'Netflix', color: '#e50914', manifest: 'https://7a82163c306e-stremio-netflix-catalog-addon.baby-beamup.club/manifest.json', type: 'movie', catId: 'nfx' },
  { id: 'amp', label: 'Prime', color: '#00a8e1', manifest: 'https://7a82163c306e-stremio-netflix-catalog-addon.baby-beamup.club/manifest.json', type: 'movie', catId: 'amp' },
  { id: 'dnp', label: 'Disney+', color: '#1f80e0', manifest: 'https://7a82163c306e-stremio-netflix-catalog-addon.baby-beamup.club/manifest.json', type: 'movie', catId: 'dnp' },
  { id: 'atp', label: 'Apple TV+', color: '#e5e7eb', manifest: 'https://7a82163c306e-stremio-netflix-catalog-addon.baby-beamup.club/manifest.json', type: 'movie', catId: 'atp' },
  { id: 'hbm', label: 'Max', color: '#6366f1', manifest: 'https://7a82163c306e-stremio-netflix-catalog-addon.baby-beamup.club/manifest.json', type: 'movie', catId: 'hbm' },
  { id: 'hstzee', label: 'Hotstar+', color: '#22c55e', manifest: 'https://indiastreams.rdata.in/manifest.json', type: 'movie', catId: 'hstzee' },
  { id: 'ml', label: 'Malayalam', color: '#f59e0b', manifest: 'https://tcl65.pythonanywhere.com/manifest.json', type: 'movie', catId: 'ml_movies_latest' },
  { id: 'ta', label: 'Tamil', color: '#fb7185', manifest: 'https://indian-regional-catalog.vercel.app/manifest.json', type: 'movie', catId: 'ta' },
  { id: 'te', label: 'Telugu', color: '#38bdf8', manifest: 'https://indian-regional-catalog.vercel.app/manifest.json', type: 'movie', catId: 'te' },
  { id: 'anime', label: 'Anime', color: '#c084fc', manifest: 'https://anime-kitsu.strem.fun/manifest.json', type: 'anime', catId: 'kitsu-anime-trending' },
] as const;

const ottFeedCache = new Map<string, FeedSection[]>();

type FeedSection = { title: string; items: MediaItem[]; badge?: string };

const extHomeCache = new Map<string, { sections: FeedSection[]; trending: MediaItem[] }>();
let baseFeedCache: { sections: FeedSection[]; hero: MediaItem[] } | null = null;
let cachedHomeKey = '';
let cachedHero: MediaItem[] = [];
let cachedSections: FeedSection[] = [];
const refreshedKeysInSession = new Set<string>();

const HOME_SNAPSHOT_KEY = 'airbluem_home_snapshot_v3';

interface HomeSnapshot {
  extKey: string;
  hero: MediaItem[];
  sections: FeedSection[];
}

function loadHomeSnapshot(): HomeSnapshot | null {
  try {
    const raw = localStorage.getItem(HOME_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as HomeSnapshot;
    if (parsed && Array.isArray(parsed.sections) && parsed.sections.length > 0) {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function saveHomeSnapshot(snapshot: HomeSnapshot) {
  try {
    // Cap each section to 20 items in snapshot to stay well under localStorage limits
    const compact: HomeSnapshot = {
      extKey: snapshot.extKey,
      hero: snapshot.hero.slice(0, 8),
      sections: snapshot.sections.map((s) => ({ ...s, items: s.items.slice(0, 20) })),
    };
    localStorage.setItem(HOME_SNAPSHOT_KEY, JSON.stringify(compact));
  } catch {
    // ignore quota errors
  }
}

// Hydrate module memory synchronously on cold reload so first paint renders posters immediately
if (cachedSections.length === 0) {
  const snap = loadHomeSnapshot();
  if (snap) {
    cachedHomeKey = snap.extKey || '';
    cachedHero = snap.hero || [];
    cachedSections = snap.sections || [];
  }
}

export function HomePage() {
  const navigate = useNavigate();
  const { state, updateSettings, removeHistoryItem, clearHistory, notify } = useApp();
  const [sections, setSections] = useState<FeedSection[]>(cachedSections);
  const [heroItems, setHeroItems] = useState<MediaItem[]>(cachedHero);
  const [loading, setLoading] = useState(cachedSections.length === 0);
  const [switchingExt, setSwitchingExt] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [catalogModalOpen, setCatalogModalOpen] = useState(false);
  const [catalogQuery, setCatalogQuery] = useState('');
  const [disclaimerOpen, setDisclaimerOpen] = useState(false);
  const [viewAll, setViewAll] = useState<{ title: string; items: MediaItem[] } | null>(null);
  const [activeOtt, setActiveOtt] = useState<string>('all');
  const [ottSections, setOttSections] = useState<FeedSection[] | null>(null);
  const [ottLoading, setOttLoading] = useState(false);

  const activeExt =
    state?.extensions.find((e) => e.packageName === state.settings.activeExtensionId) ||
    state?.extensions[0] ||
    null;

  const loadFeed = async (forceRefresh = false) => {
    const extKey = activeExt?.packageName || '';
    const alreadyFreshInSession = !forceRefresh && refreshedKeysInSession.has(extKey) && cachedHomeKey === extKey && cachedSections.length > 0;
    if (alreadyFreshInSession) {
      setHeroItems(cachedHero);
      setSections(cachedSections);
      setLoading(false);
      setSwitchingExt(false);
      return;
    }

    if (cachedSections.length === 0) setLoading(true);
    else if (forceRefresh || (cachedHomeKey && cachedHomeKey !== extKey)) setSwitchingExt(true);
    setError(null);

    const buildMerged = (extCached: { sections: FeedSection[]; trending: MediaItem[] } | undefined, base: { sections: FeedSection[]; hero: MediaItem[] }) => {
      const merged = [...(extCached?.sections || []), ...base.sections];
      const extTrend = extCached?.trending || [];
      const fallbackHero = merged.flatMap((s) => s.items).slice(0, 8);
      const isCustomExt = activeExt && !activeExt.builtIn && extTrend.length > 0;
      const nextHero = isCustomExt
        ? extTrend
        : base.hero.length > 0
          ? base.hero
          : extTrend.length > 0
            ? extTrend
            : fallbackHero;
      cachedHomeKey = extKey;
      cachedHero = nextHero;
      cachedSections = merged;
      setHeroItems(nextHero);
      setSections(merged);
      if (merged.length > 0) {
        saveHomeSnapshot({ extKey, hero: nextHero, sections: merged });
      }
    };

    try {
      const cachedExt = !forceRefresh ? extHomeCache.get(extKey) : undefined;
      if (!forceRefresh && cachedExt && baseFeedCache) {
        buildMerged(cachedExt, baseFeedCache);
        refreshedKeysInSession.add(extKey);
        setLoading(false);
        setSwitchingExt(false);
        return;
      }

      // 1. Fire base catalogs (only once unless refreshed) and selected extension concurrently!
      const basePromise =
        !forceRefresh && baseFeedCache
          ? Promise.resolve(baseFeedCache)
          : (async () => {
              const archiveExt = state?.extensions.find(
                (e) => e.packageName === 'dev.airbluem.archive' && e.enabled !== false && e.packageName !== activeExt?.packageName,
              );
              const kitsuAddon = state?.addons.find((a) => a.id === 'community.anime.kitsu' && a.enabled !== false);
              const [popMovies, popSeries, mlLatest, indiaTrend, archiveRes, kitsuRes] = await Promise.allSettled([
                addonsApi.catalog('https://v3-cinemeta.strem.io/manifest.json', 'movie', 'top'),
                addonsApi.catalog('https://v3-cinemeta.strem.io/manifest.json', 'series', 'top'),
                addonsApi.catalog('https://tcl65.pythonanywhere.com/manifest.json', 'movie', 'ml_movies_latest'),
                addonsApi.catalog('https://indiastreams.rdata.in/manifest.json', 'movie', 'trendingmovies'),
                archiveExt
                  ? extensionsApi.run<Record<string, Array<Record<string, unknown>>>>(archiveExt.packageName, 'getHome')
                  : Promise.resolve(null),
                kitsuAddon ? addonsApi.catalog(kitsuAddon.manifestUrl, 'anime', 'kitsu-anime-trending') : Promise.resolve([]),
              ]);
              const baseSections: FeedSection[] = [];
              if (mlLatest.status === 'fulfilled' && mlLatest.value.length > 0) {
                baseSections.push({ title: 'Malayalam Cinema', badge: 'NEW', items: mlLatest.value.slice(0, 24) });
              }
              if (indiaTrend.status === 'fulfilled' && indiaTrend.value.length > 0) {
                baseSections.push({ title: 'Trending in India', items: indiaTrend.value.slice(0, 24) });
              }
              if (popMovies.status === 'fulfilled' && popMovies.value.length > 0) {
                baseSections.push({ title: 'Popular Movies', items: popMovies.value.slice(0, 24) });
              }
              if (popSeries.status === 'fulfilled' && popSeries.value.length > 0) {
                baseSections.push({ title: 'Popular Series', items: popSeries.value.slice(0, 24) });
              }
              if (archiveRes.status === 'fulfilled' && archiveRes.value && archiveExt) {
                const firstEntry = Object.entries(archiveRes.value).find(([, list]) => Array.isArray(list) && list.length > 0);
                if (firstEntry) {
                  baseSections.push({
                    title: firstEntry[0],
                    items: firstEntry[1].map((r) => normalizeExtensionItem(r, archiveExt.packageName)),
                  });
                }
              }
              if (kitsuRes.status === 'fulfilled' && kitsuRes.value.length > 0) {
                baseSections.push({ title: 'Trending Anime', items: kitsuRes.value.slice(0, 24) });
              }
              const baseObj = {
                sections: baseSections,
                hero:
                  popMovies.status === 'fulfilled' && popMovies.value.length > 0
                    ? popMovies.value.slice(0, 8)
                    : baseSections.flatMap((s) => s.items).slice(0, 8),
              };
              if (baseSections.length > 0) {
                baseFeedCache = baseObj;
              }
              return baseObj;
            })();

      // Immediately render cached base catalogs so switching extensions feels instant!
      if (baseFeedCache && cachedSections.length === 0) {
        buildMerged(cachedExt, baseFeedCache);
        setLoading(false);
      }

      const extPromise =
        activeExt && activeExt.enabled !== false && (!cachedExt || forceRefresh)
          ? extensionsApi
              .run<Record<string, Array<Record<string, unknown>>>>(activeExt.packageName, 'getHome')
              .then((raw) => {
                const extSecs: FeedSection[] = [];
                let trending: MediaItem[] = [];
                if (raw && typeof raw === 'object') {
                  for (const [k, list] of Object.entries(raw)) {
                    if (!Array.isArray(list) || list.length === 0) continue;
                    const mapped = list.map((r) => normalizeExtensionItem(r, activeExt.packageName));
                    if (k.toLowerCase() === 'trending') trending = mapped;
                    extSecs.push({ title: k, items: mapped });
                  }
                }
                const entry = { sections: extSecs, trending };
                extHomeCache.set(extKey, entry);
                return entry;
              })
              .catch(() => ({ sections: [], trending: [] }))
          : Promise.resolve(cachedExt || { sections: [], trending: [] });

      const [resolvedBase, resolvedExt] = await Promise.all([basePromise, extPromise]);
      if (resolvedBase.sections.length > 0 || resolvedExt.sections.length > 0) {
        refreshedKeysInSession.add(extKey);
      }
      buildMerged(resolvedExt, resolvedBase);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
      setSwitchingExt(false);
    }
  };

  useEffect(() => {
    if (state) void loadFeed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeExt?.packageName, Boolean(state)]);

  const openDetails = (item: MediaItem) => {
    navigate(`/details/${encodeURIComponent(item.id)}`, { state: { item } });
  };

  const history = state?.history || [];

  const selectOtt = async (ottId: string) => {
    setActiveOtt(ottId);
    if (ottId === 'all') {
      setOttSections(null);
      return;
    }
    const cached = ottFeedCache.get(ottId);
    if (cached) {
      setOttSections(cached);
      return;
    }
    const plat = OTT_PLATFORMS.find((p) => p.id === ottId);
    if (!plat || !plat.manifest) return;
    setOttLoading(true);
    try {
      const requests: Array<Promise<MediaItem[]>> = [addonsApi.catalog(plat.manifest, plat.type, plat.catId)];
      if (plat.id === 'nfx' || plat.id === 'amp' || plat.id === 'dnp' || plat.id === 'atp' || plat.id === 'hbm') {
        requests.push(addonsApi.catalog(plat.manifest, 'series', plat.catId));
      } else if (plat.id === 'ml') {
        requests.push(addonsApi.catalog(plat.manifest, 'movie', 'ml_movies_popular'));
        requests.push(addonsApi.catalog(plat.manifest, 'series', 'ml_series_latest'));
      } else if (plat.id === 'hstzee') {
        requests.push(addonsApi.catalog(plat.manifest, 'series', 'hstzeetv'));
      }
      const res = await Promise.allSettled(requests);
      const out: FeedSection[] = [];
      if (res[0]?.status === 'fulfilled' && res[0].value.length > 0) {
        out.push({ title: `${plat.label} · Movies`, badge: plat.label, items: res[0].value.slice(0, 24) });
      }
      if (res[1]?.status === 'fulfilled' && res[1].value.length > 0) {
        out.push({
          title: plat.id === 'ml' ? 'Malayalam · Fan Favorites' : `${plat.label} · Series`,
          badge: plat.label,
          items: res[1].value.slice(0, 24),
        });
      }
      if (res[2]?.status === 'fulfilled' && res[2].value.length > 0) {
        out.push({ title: 'Malayalam · Web Series', badge: plat.label, items: res[2].value.slice(0, 24) });
      }
      ottFeedCache.set(ottId, out);
      setOttSections(out);
    } finally {
      setOttLoading(false);
    }
  };

  const fastPlay = (item: MediaItem) => {
    const historyEntry = state?.history.find((h) => h.id === item.id);
    navigate('/watch', {
      state: {
        item,
        autoStart: true,
        resumeSec: historyEntry?.positionSec || 0,
      },
    });
  };

  const homeTopLeft = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flexWrap: 'wrap' }}>
      <AirBluemWordmark height={42} />
      <button
        type="button"
        onClick={() => {
          setCatalogQuery('');
          setCatalogModalOpen(true);
        }}
        className="pill-btn ghost tv-focusable"
        style={{
          padding: '5px 11px',
          fontSize: 12,
          borderColor: 'rgba(255,255,255,0.22)',
          background: 'rgba(5,5,10,0.58)',
          maxWidth: 'min(200px, 46vw)',
        }}
        title="Switch Source Catalog"
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {activeExt?.name || 'Sources'}
        </span>
        {switchingExt ? <Loader2 size={13} className="spin" /> : <ChevronDown size={14} />}
      </button>
    </div>
  );

  const homeTopRight = (
    <>
      <button
        type="button"
        className="glass-circle"
        onClick={() => void loadFeed(true)}
        title="Refresh Feed"
      >
        <RefreshCw size={16} className={loading ? 'spin' : ''} />
      </button>
      <button
        type="button"
        className="glass-circle"
        onClick={() => navigate('/search')}
        title="Search"
      >
        <SearchIcon size={17} />
      </button>
    </>
  );

  return (
    <div>
      {loading && sections.length === 0 ? (
        <div>
          <HeroCarousel items={[]} onOpenDetails={openDetails} topLeft={homeTopLeft} topRight={homeTopRight} />
          <div className="sky-hero skeleton" style={{ height: 260 }} />
          <div className="content-pad" style={{ display: 'flex', gap: 14, overflow: 'hidden' }}>
            {Array.from({ length: 7 }).map((_, i) => (
              <div
                key={i}
                className="skeleton"
                style={{ width: 162, height: 243, borderRadius: 12, flexShrink: 0 }}
              />
            ))}
          </div>
        </div>
      ) : (
        <>
          <HeroCarousel
            items={ottSections?.[0]?.items || heroItems}
            onOpenDetails={openDetails}
            onFastPlay={fastPlay}
            topLeft={homeTopLeft}
            topRight={homeTopRight}
          />

          <div className="content-pad">
            {/* Signature NetMirror OTT Platform Switcher with Official Brand Logos */}
            <div className="ott-strip no-scrollbar" role="tablist" aria-label="Streaming Platforms">
              {OTT_PLATFORMS.map((p) => {
                const active = activeOtt === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={p.label}
                    className={`ott-tile tv-focusable${active ? ' active' : ''}`}
                    style={
                      active
                        ? {
                            borderColor: p.color,
                            background: `linear-gradient(135deg, ${p.color}2e, rgba(16,16,24,0.92))`,
                            boxShadow: `0 0 22px ${p.color}44, inset 0 1px 0 rgba(255,255,255,0.22)`,
                          }
                        : undefined
                    }
                    onClick={() => void selectOtt(p.id)}
                  >
                    <OttBrandLogo id={p.id} />
                  </button>
                );
              })}
            </div>
            {error && (
              <div
                className="panel"
                style={{
                  marginBottom: 20,
                  borderColor: 'rgba(239,68,68,0.45)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <span>{error}</span>
                <button type="button" className="pill-btn" onClick={() => void loadFeed()}>
                  Retry
                </button>
              </div>
            )}

            {history.length > 0 && (
              <section className="shelf">
                <div className="shelf-header">
                  <div className="shelf-title-wrap">
                    <h2 className="shelf-title">Continue Watching</h2>
                    <span className="shelf-underline" />
                  </div>
                  <button
                    type="button"
                    onClick={() => void clearHistory()}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--text-muted)',
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    <Trash2 size={14} /> Clear All
                  </button>
                </div>
                <div className="shelf-scroll no-scrollbar">
                  {history.slice(0, 14).map((h) => (
                    <ContinueWatchingCard
                      key={h.id}
                      entry={h}
                      onOpen={openDetails}
                      onRemove={(id) => void removeHistoryItem(id)}
                    />
                  ))}
                </div>
              </section>
            )}

            {ottLoading && (
              <div style={{ display: 'flex', gap: 14, overflow: 'hidden', marginBottom: 24 }}>
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="skeleton" style={{ width: 162, height: 243, borderRadius: 12, flexShrink: 0 }} />
                ))}
              </div>
            )}

            {activeOtt === 'all' && heroItems.length >= 3 && (
              <TopTenRow title="Top 10 Today" items={heroItems} onSelect={openDetails} />
            )}

            {(ottSections || sections).map((sec) => (
              <MediaRow
                key={`${sec.title}_${sec.badge || ''}`}
                title={sec.title}
                badge={sec.badge}
                items={sec.items}
                onSelect={openDetails}
                onViewAll={() => setViewAll({ title: sec.title, items: sec.items })}
              />
            ))}

            {!loading && !ottLoading && (ottSections || sections).length === 0 && (
              <div className="panel" style={{ textAlign: 'center', padding: 40, marginBottom: 24 }}>
                <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 8 }}>Couldn&apos;t load catalogs right now</div>
                <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 14 }}>
                  Check your connection or turn on Encrypted DNS (Cloudflare) in Settings.
                </div>
                <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
                  <button type="button" className="pill-btn primary" onClick={() => void loadFeed(true)}>
                    Try Again
                  </button>
                  <button type="button" className="pill-btn" onClick={() => navigate('/settings')}>
                    Open Settings
                  </button>
                </div>
              </div>
            )}

            <footer
              style={{
                marginTop: 28,
                paddingTop: 18,
                borderTop: '1px solid var(--border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 10,
                fontSize: 12,
                color: 'var(--text-muted)',
              }}
            >
              <span>
                AirBluem does not host, store, or publish any media files — it only aggregates external third-party stream services.
              </span>
              <button
                type="button"
                onClick={() => setDisclaimerOpen(true)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--primary)',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                  padding: 0,
                }}
              >
                Read Disclaimer
              </button>
            </footer>
          </div>
        </>
      )}

      <DisclaimerModal open={disclaimerOpen} onClose={() => setDisclaimerOpen(false)} />

      {catalogModalOpen && state && (
        <div className="modal-backdrop" onClick={() => setCatalogModalOpen(false)}>
          <div className="modal-card" style={{ maxWidth: 480, maxHeight: '80vh', display: 'flex', flexDirection: 'column' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 19, fontWeight: 700 }}>Browse Home Catalogs</h2>
              <button type="button" className="icon-circle" onClick={() => setCatalogModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <input
              className="input"
              placeholder="Filter channels & catalogs..."
              value={catalogQuery}
              onChange={(e) => setCatalogQuery(e.target.value)}
              style={{ marginBottom: 12, height: 38, fontSize: 13 }}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, overflowY: 'auto', paddingRight: 4 }}>
              {state.extensions
                .filter(
                  (ext) =>
                    ext.enabled !== false &&
                    (!catalogQuery.trim() || ext.name.toLowerCase().includes(catalogQuery.trim().toLowerCase())),
                )
                .sort((a, b) => {
                  const FEATURED = [
                    'com.igris.repo.cinestream',
                    'com.kaleo.castletv',
                    'com.netmirror.skystream',
                    'dev.airbluem.showcase',
                    'dev.airbluem.archive',
                  ];
                  const ia = FEATURED.indexOf(a.packageName);
                  const ib = FEATURED.indexOf(b.packageName);
                  if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
                  return a.name.localeCompare(b.name);
                })
                .map((ext) => {
                  const selected = ext.packageName === activeExt?.packageName;
                  return (
                    <button
                      key={ext.packageName}
                      type="button"
                      onClick={() => {
                        void updateSettings({ activeExtensionId: ext.packageName });
                        setCatalogModalOpen(false);
                        notify('Home Catalog Switched', ext.name, 'success');
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '11px 14px',
                        borderRadius: 12,
                        border: selected ? '1px solid var(--primary)' : '1px solid var(--border-strong)',
                        background: selected ? 'var(--primary-glow)' : 'var(--bg-elevated)',
                        color: 'var(--text)',
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 14.5 }}>{ext.name}</div>
                        {ext.categories && ext.categories.length > 0 && (
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            {ext.categories.slice(0, 3).join(' · ')}
                          </div>
                        )}
                      </div>
                      {selected && <Check size={16} style={{ color: 'var(--primary)', flexShrink: 0 }} />}
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {viewAll && (
        <div className="modal-backdrop" onClick={() => setViewAll(null)}>
          <div className="modal-card" style={{ maxWidth: 1040 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
              <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>{viewAll.title}</h2>
              <button type="button" className="icon-circle" onClick={() => setViewAll(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="media-grid">
              {viewAll.items.map((item) => (
                <MediaCard
                  key={item.id}
                  item={item}
                  onClick={(it) => {
                    setViewAll(null);
                    openDetails(it);
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
