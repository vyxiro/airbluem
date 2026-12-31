import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ChevronDown, Github, Globe, Loader2, Search as SearchIcon, X, Trash2 } from 'lucide-react';
import { addonsApi, extensionsApi, godSpeedApi, normalizeExtensionItem, recommendApi, regionApi } from '../api/client';
import { useApp } from '../context/AppContext';
import type { MediaItem } from '../types';
import { HeroCarousel } from '../components/HeroCarousel';
import { ContinueWatchingCard, MediaCard, MediaRow, TopTenRow } from '../components/MediaRow';
import { DisclaimerModal } from '../components/DisclaimerModal';
import { AirBluemWordmark } from '../components/AirBluemLogo';
import { OttBrandLogo } from '../components/OttLogos';
import { hapticTap } from '../lib/nativeBridge';

const SC_MANIFEST = 'https://7a82163c306e-stremio-netflix-catalog-addon.baby-beamup.club/manifest.json';
const TRAKT_MANIFEST = 'https://2ecbbd610840-trakt.baby-beamup.club/manifest.json';
const RT_MANIFEST = 'https://7a82163c306e-rottentomatoes.baby-beamup.club/manifest.json';
const INDIA_MANIFEST = 'https://indiastreams.rdata.in/manifest.json';

const OTT_PLATFORMS = [
  { id: 'all', label: 'All Apps', color: '#ff6b9d', manifest: '', type: 'movie', catId: '', tasteGenres: [] as string[] },
  { id: 'nfx', label: 'Netflix', color: '#e50914', manifest: SC_MANIFEST, type: 'movie', catId: 'nfx', tasteGenres: ['Thriller', 'Crime', 'Drama', 'Sci-Fi'] },
  { id: 'amp', label: 'Prime Video', color: '#00a8e1', manifest: SC_MANIFEST, type: 'movie', catId: 'amp', tasteGenres: ['Action', 'Thriller', 'Comedy', 'Adventure'] },
  { id: 'dnp', label: 'Disney+', color: '#1f80e0', manifest: SC_MANIFEST, type: 'movie', catId: 'dnp', tasteGenres: ['Animation', 'Fantasy', 'Family', 'Adventure'] },
  { id: 'atp', label: 'Apple TV+', color: '#e5e7eb', manifest: SC_MANIFEST, type: 'movie', catId: 'atp', tasteGenres: ['Sci-Fi', 'Drama', 'Mystery', 'Thriller'] },
  { id: 'hbm', label: 'Max', color: '#6366f1', manifest: SC_MANIFEST, type: 'movie', catId: 'hbm', tasteGenres: ['Drama', 'Crime', 'Fantasy', 'History'] },
  { id: 'hstzee', label: 'Hotstar+', color: '#8b5cf6', manifest: INDIA_MANIFEST, type: 'movie', catId: 'hstzee', tasteGenres: ['Action', 'Drama', 'Comedy', 'Thriller'] },
  { id: 'mubi', label: 'MUBI', color: '#e2e8f0', manifest: INDIA_MANIFEST, type: 'series', catId: 'atpmub', tasteGenres: ['Drama', 'Biography', 'Mystery', 'Romance'] },
  { id: 'cru', label: 'Crunchyroll', color: '#f47521', manifest: 'https://anime-kitsu.strem.fun/manifest.json', type: 'anime', catId: 'kitsu-anime-popular', tasteGenres: ['Animation', 'Action', 'Fantasy'] },
  { id: 'imdb', label: 'IMDb Top', color: '#f5c518', manifest: 'https://v3-cinemeta.strem.io/manifest.json', type: 'movie', catId: 'imdbRating', tasteGenres: ['Drama', 'Crime', 'Sci-Fi', 'Action'] },
  { id: 'rt', label: 'Fresh Hits', color: '#fa320a', manifest: RT_MANIFEST, type: 'movie', catId: 'rtfresh_movie', tasteGenres: ['Drama', 'Comedy', 'Thriller', 'Sci-Fi'] },
  { id: 'anime', label: 'Anime', color: '#c084fc', manifest: 'https://anime-kitsu.strem.fun/manifest.json', type: 'anime', catId: 'kitsu-anime-trending', tasteGenres: ['Animation', 'Fantasy', 'Adventure'] },
] as const;

const HOME_LANGUAGES = [
  { id: 'all', label: 'All', full: 'All Languages', audio: 'Original', sub: 'en', glyph: '🌐' },
  { id: 'ml', label: 'Malayalam', full: 'Malayalam', audio: 'Malayalam', sub: 'ml', glyph: 'മ' },
  { id: 'ta', label: 'Tamil', full: 'Tamil', audio: 'Tamil', sub: 'ta', glyph: 'த' },
  { id: 'te', label: 'Telugu', full: 'Telugu', audio: 'Telugu', sub: 'te', glyph: 'తె' },
  { id: 'hi', label: 'Hindi', full: 'Hindi', audio: 'Hindi', sub: 'hi', glyph: 'हि' },
  { id: 'kn', label: 'Kannada', full: 'Kannada', audio: 'Kannada', sub: 'kn', glyph: 'ಕ' },
  { id: 'bn', label: 'Bengali', full: 'Bengali', audio: 'Bengali', sub: 'bn', glyph: 'বা' },
  { id: 'mr', label: 'Marathi', full: 'Marathi', audio: 'Marathi', sub: 'mr', glyph: 'म' },
  { id: 'pa', label: 'Punjabi', full: 'Punjabi', audio: 'Punjabi', sub: 'pa', glyph: 'ਪੰ' },
  { id: 'gu', label: 'Gujarati', full: 'Gujarati', audio: 'Gujarati', sub: 'gu', glyph: 'ગુ' },
  { id: 'en', label: 'English', full: 'English', audio: 'English', sub: 'en', glyph: 'EN' },
  { id: 'ja', label: 'Japanese', full: 'Japanese', audio: 'Japanese', sub: 'ja', glyph: 'あ' },
  { id: 'ko', label: 'Korean', full: 'Korean', audio: 'Korean', sub: 'ko', glyph: '한' },
] as const;

const INREG_MANIFEST = 'https://indian-regional-catalog.vercel.app/manifest.json';
const OTT_CACHE_KEY = 'airbluem_ott_cache_v3';
const HOME_LANG_KEY = 'airbluem_home_lang_v1';
const ottFeedCache = new Map<string, FeedSection[]>();
const langFeedCache = new Map<string, FeedSection[]>();

function readSavedHomeLang(): string {
  try {
    const v = localStorage.getItem(HOME_LANG_KEY);
    if (v && v.trim()) return v.trim();
  } catch {
    // ignore
  }
  return 'all';
}

function writeSavedHomeLang(langId: string) {
  try {
    localStorage.setItem(HOME_LANG_KEY, langId || 'all');
  } catch {
    // ignore
  }
}

function hydrateOttCacheFromStorage() {
  try {
    const raw = localStorage.getItem(OTT_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as { ott?: Record<string, FeedSection[]>; lang?: Record<string, FeedSection[]> };
    if (parsed.ott) Object.entries(parsed.ott).forEach(([k, v]) => Array.isArray(v) && v.length > 0 && ottFeedCache.set(k, v));
    if (parsed.lang) Object.entries(parsed.lang).forEach(([k, v]) => Array.isArray(v) && v.length > 0 && langFeedCache.set(k, v));
  } catch {
    // ignore storage errors
  }
}

function persistOttCache() {
  try {
    const trim = (m: Map<string, FeedSection[]>) => {
      const out: Record<string, FeedSection[]> = {};
      let count = 0;
      m.forEach((secs, k) => {
        if (count++ >= 14) return;
        out[k] = secs.map((s) => ({ ...s, items: s.items.slice(0, 18) }));
      });
      return out;
    };
    localStorage.setItem(OTT_CACHE_KEY, JSON.stringify({ ott: trim(ottFeedCache), lang: trim(langFeedCache) }));
  } catch {
    // ignore quota errors
  }
}

hydrateOttCacheFromStorage();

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
  const [langModalOpen, setLangModalOpen] = useState(false);
  const [viewAll, setViewAll] = useState<{ title: string; items: MediaItem[] } | null>(null);
  const [activeOtt, setActiveOtt] = useState<string>('all');
  const [activeLang, setActiveLang] = useState<string>(() => readSavedHomeLang() || state?.settings.preferredCatalogLang || 'all');
  const [ottSections, setOttSections] = useState<FeedSection[] | null>(null);
  const [langSections, setLangSections] = useState<FeedSection[] | null>(() => {
    const saved = readSavedHomeLang();
    return saved && saved !== 'all' ? langFeedCache.get(saved) || null : null;
  });
  const [ottLoading, setOttLoading] = useState(false);
  const [dailyTop10, setDailyTop10] = useState<MediaItem[]>([]);
  const [forYouItems, setForYouItems] = useState<MediaItem[]>([]);
  const [regionalTrending, setRegionalTrending] = useState<MediaItem[]>([]);
  const [stateTrending, setStateTrending] = useState<MediaItem[]>([]);
  const [stateLabel, setStateLabel] = useState<string>('');
  const [activeStateLang, setActiveStateLang] = useState<string>('');
  const [activeRegionCode, setActiveRegionCode] = useState<string>('');
  const [regionLabel, setRegionLabel] = useState<string>('');
  const [regionSuggestedBanner, setRegionSuggestedBanner] = useState<{
    region: string;
    lang: string;
    audio: string;
    sub: string;
  } | null>(null);

  // Collect user's taste genres from watch history & bookmarks (strictly per-profile)
  const getUserTaste = () => {
    const genreCounts = new Map<string, number>();
    const excludeIds: string[] = [];
    for (const h of state?.history || []) {
      if (h.item?.imdbId) excludeIds.push(h.item.imdbId);
      for (const g of h.item?.tags || []) genreCounts.set(g, (genreCounts.get(g) || 0) + 2);
    }
    for (const b of state?.bookmarks || []) {
      for (const g of b.tags || []) genreCounts.set(g, (genreCounts.get(g) || 0) + 1);
    }
    const genres = Array.from(genreCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([g]) => g);
    return { genres, excludeIds: excludeIds.slice(0, 20) };
  };

  // IP-based region auto-detection (default 'auto', respects manual Settings override)
  useEffect(() => {
    if (!state) return;
    let cancelled = false;
    const mode = state.settings.regionMode || 'auto';
    if (mode === 'manual' && state.settings.preferredRegion) {
      setActiveRegionCode(state.settings.preferredRegion);
      setRegionLabel(state.settings.preferredRegion === 'IN' ? 'India' : state.settings.preferredRegion);
      setActiveStateLang(state.settings.preferredStateLang || '');
      return;
    }
    void regionApi
      .detect(false)
      .then((info) => {
        if (cancelled || !info?.countryCode) return;
        setActiveRegionCode(info.countryCode);
        setRegionLabel(info.countryName || info.countryCode);
        setActiveStateLang(state.settings.preferredStateLang || (info.suggestedLang !== 'en' ? info.suggestedLang : ''));
        if (
          state.settings.detectedRegion !== info.countryCode ||
          state.settings.detectedState !== info.regionName ||
          !state.settings.preferredRegion
        ) {
          void updateSettings({
            regionMode: 'auto',
            preferredRegion: info.countryCode,
            detectedRegion: info.countryCode,
            detectedRegionName: info.countryName,
            detectedState: info.regionName,
          });
        }
        // Offer clean 1-tap regional suggestion when user hasn't manually chosen a language
        const savedLang = readSavedHomeLang();
        if (savedLang === 'all' && info.suggestedLang && info.suggestedLang !== 'en') {
          setRegionSuggestedBanner({
            region: info.regionName ? `${info.regionName}, ${info.countryName}` : info.countryName,
            lang: info.suggestedLang,
            audio: info.suggestedAudio,
            sub: info.suggestedSub,
          });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(state), state?.settings.regionMode, state?.settings.preferredRegion]);

  // Load live SkyStream Main shelves (Castle TV, NetMirror, HiCine) so Home never shows only catalog/Nuvio feeds!
  const [skyHomeShelves, setSkyHomeShelves] = useState<FeedSection[]>([]);
  useEffect(() => {
    let cancelled = false;
    void godSpeedApi
      .homeSkyShelves()
      .then((res) => {
        if (cancelled || !res?.shelves?.length) return;
        const mapped: FeedSection[] = res.shelves
          .map((sh) => ({
            title: sh.title,
            badge: sh.badge || 'SKY',
            items: (sh.items || []).map((it) => normalizeExtensionItem(it, sh.packageName)),
          }))
          .filter((sh) => sh.items.length >= 2);
        if (mapped.length > 0) setSkyHomeShelves(mapped);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Load IMDb Daily Top 10, Region Trending & Personalized Recommendations for Home
  useEffect(() => {
    if (!state) return;
    let cancelled = false;
    const taste = getUserTaste();
    const effRegion =
      activeRegionCode || state.settings.preferredRegion || state.settings.detectedRegion || '';
    const effStateLang = state.settings.preferredStateLang || activeStateLang || '';
    void recommendApi
      .forYou({ ...taste, region: effRegion, stateLang: effStateLang })
      .then((res) => {
        if (cancelled) return;
        if (res.dailyTop10?.length) setDailyTop10(res.dailyTop10);
        if (res.forYou?.length) setForYouItems(res.forYou);
        if (res.regionalTrending?.length) setRegionalTrending(res.regionalTrending);
        else setRegionalTrending([]);
        if (res.stateTrending?.length) {
          setStateTrending(res.stateTrending);
          setStateLabel(res.stateLabel || '');
        } else {
          setStateTrending([]);
          setStateLabel('');
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(state), activeRegionCode, activeStateLang, state?.settings.preferredRegion, state?.settings.preferredStateLang, state?.history.length, state?.bookmarks.length]);

  // Ensure selected language (e.g. Malayalam) ALWAYS reloads on page refresh / cold reload!
  useEffect(() => {
    const savedLang = readSavedHomeLang() !== 'all' ? readSavedHomeLang() : state?.settings.preferredCatalogLang || 'all';
    if (savedLang && savedLang !== 'all') {
      if (savedLang !== activeLang) setActiveLang(savedLang);
      if (!langSections || langSections.length === 0) {
        const cached = langFeedCache.get(savedLang);
        if (cached && cached.length > 0) setLangSections(cached);
        void loadLanguageFeed(savedLang, false, !cached);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.settings.preferredCatalogLang]);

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

  const buildAppRecommendationShelves = (
    plat: (typeof OTT_PLATFORMS)[number],
    rawSections: FeedSection[],
  ): FeedSection[] => {
    const dedupMap = new Map<string, MediaItem>();
    for (const sec of rawSections) {
      for (const it of sec.items) {
        const key = it.imdbId || it.id;
        if (key && !dedupMap.has(key)) dedupMap.set(key, it);
      }
    }
    const pool = Array.from(dedupMap.values());
    if (pool.length === 0) return rawSections;

    const highestRated = [...pool]
      .filter((x) => (x.score || 0) > 0)
      .sort((a, b) => (b.score || 0) - (a.score || 0))
      .slice(0, 18);

    const freshReleases = [...pool]
      .filter((x) => (x.year || 0) >= 2020)
      .sort((a, b) => (b.year || 0) - (a.year || 0) || (b.score || 0) - (a.score || 0))
      .slice(0, 18);

    const { genres: userGenres, excludeIds } = getUserTaste();
    const excludeSet = new Set(excludeIds);
    const preferredGenres = new Set(
      [...userGenres, ...plat.tasteGenres].map((g) => g.toLowerCase()),
    );
    const recommended = pool
      .filter((x) => !x.imdbId || !excludeSet.has(x.imdbId))
      .map((x) => {
        let s = (x.score || 6.8) * 4;
        for (const g of x.tags || []) {
          if (preferredGenres.has(g.toLowerCase())) s += 22;
        }
        if (x.year && x.year >= 2024) s += 10;
        return { x, s };
      })
      .sort((a, b) => b.s - a.s)
      .slice(0, 18)
      .map((r) => r.x);

    const out: FeedSection[] = [...rawSections];
    if (highestRated.length >= 4) {
      out.push({ title: `${plat.label} · Highest Rated (IMDb)`, badge: 'IMDb', items: highestRated });
    }
    if (freshReleases.length >= 4) {
      out.push({ title: `${plat.label} · Fresh & New Releases`, badge: 'NEW', items: freshReleases });
    }
    if (recommended.length >= 4) {
      out.push({ title: `${plat.label} · Recommended For You`, badge: 'FOR YOU', items: recommended });
    }
    return out;
  };

  const fetchOttData = async (plat: (typeof OTT_PLATFORMS)[number], onPartial?: (secs: FeedSection[]) => void) => {
    const tasks: Array<{ title: string; badge?: string; promise: Promise<MediaItem[]> }> = [];

    if (plat.id === 'imdb') {
      tasks.push(
        { title: 'IMDb · Daily Trending Movies', badge: 'TODAY', promise: addonsApi.catalog(TRAKT_MANIFEST, 'trakt', 'trakt_trending_movies') },
        { title: 'IMDb · Daily Trending Series', badge: 'TODAY', promise: addonsApi.catalog(TRAKT_MANIFEST, 'trakt', 'trakt_trending_series') },
        { title: 'IMDb · Top Rated Movies', badge: 'IMDb', promise: addonsApi.catalog('https://v3-cinemeta.strem.io/manifest.json', 'movie', 'imdbRating') },
        { title: 'IMDb · Top Rated Series', badge: 'IMDb', promise: addonsApi.catalog('https://v3-cinemeta.strem.io/manifest.json', 'series', 'imdbRating') },
        { title: 'IMDb · Popular Today', badge: 'POPULAR', promise: addonsApi.catalog(TRAKT_MANIFEST, 'trakt', 'trakt_popular_movies') },
      );
    } else if (plat.id === 'rt') {
      tasks.push(
        { title: 'Fresh Hits · Certified Fresh Movies', badge: 'FRESH', promise: addonsApi.catalog(RT_MANIFEST, 'movie', 'rtfresh_movie') },
        { title: 'Fresh Hits · Certified Fresh Series', badge: 'FRESH', promise: addonsApi.catalog(RT_MANIFEST, 'series', 'rtfresh_series') },
      );
    } else if (plat.id === 'hstzee') {
      tasks.push(
        { title: 'Hotstar+ · Movies', badge: plat.label, promise: addonsApi.catalog(INDIA_MANIFEST, 'movie', 'hstzee') },
        { title: 'Hotstar+ · Series & TV', badge: plat.label, promise: addonsApi.catalog(INDIA_MANIFEST, 'series', 'hstzeetv') },
        { title: 'Hotstar+ · Recommended Indian Hits', badge: 'FOR YOU', promise: addonsApi.catalog(INDIA_MANIFEST, 'movie', 'recmov') },
      );
    } else if (plat.id === 'mubi') {
      tasks.push(
        { title: 'MUBI · Curated Series', badge: plat.label, promise: addonsApi.catalog(INDIA_MANIFEST, 'series', 'atpmub') },
        { title: 'MUBI · Critics Picks', badge: 'IMDb', promise: addonsApi.catalog('https://v3-cinemeta.strem.io/manifest.json', 'movie', 'imdbRating', { genre: 'Drama' }) },
      );
    } else if (plat.id === 'cru' || plat.id === 'anime') {
      tasks.push(
        { title: `${plat.label} · Popular Anime`, badge: plat.label, promise: addonsApi.catalog(plat.manifest, 'anime', 'kitsu-anime-popular') },
        { title: `${plat.label} · Trending Anime`, badge: 'TODAY', promise: addonsApi.catalog(plat.manifest, 'anime', 'kitsu-anime-trending') },
      );
    } else {
      tasks.push(
        { title: `${plat.label} · Movies`, badge: plat.label, promise: addonsApi.catalog(plat.manifest, plat.type, plat.catId) },
        { title: `${plat.label} · Series`, badge: plat.label, promise: addonsApi.catalog(plat.manifest, 'series', plat.catId) },
      );
    }

    const collected: FeedSection[] = [];
    await Promise.allSettled(
      tasks.map(async (t) => {
        try {
          const items = await t.promise;
          if (items.length > 0) {
            collected.push({ title: t.title, badge: t.badge || plat.label, items: items.slice(0, 24) });
            onPartial?.(buildAppRecommendationShelves(plat, collected));
          }
        } catch {
          // ignore failing secondary row
        }
      }),
    );
    const enriched = buildAppRecommendationShelves(plat, collected);
    if (enriched.length > 0) {
      ottFeedCache.set(plat.id, enriched);
      persistOttCache();
    }
    return enriched;
  };

  // Silently pre-fetch top OTT hubs during idle time so first tap on Netflix/Prime/Disney+/Apple TV+ is 0ms!
  useEffect(() => {
    const timer = window.setTimeout(() => {
      for (const id of ['nfx', 'amp', 'dnp', 'atp', 'hbm', 'hstzee']) {
        if (ottFeedCache.has(id)) continue;
        const p = OTT_PLATFORMS.find((x) => x.id === id);
        if (p?.manifest) void fetchOttData(p);
      }
    }, 1200);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectOtt = async (ottId: string) => {
    hapticTap('light');
    setActiveOtt(ottId);
    if (ottId === 'all') {
      setOttSections(null);
      return;
    }
    const cached = ottFeedCache.get(ottId);
    if (cached && cached.length > 0) {
      setOttSections(cached);
      setOttLoading(false);
      // Silent background refresh
      const platBg = OTT_PLATFORMS.find((p) => p.id === ottId);
      if (platBg?.manifest) void fetchOttData(platBg, (secs) => setOttSections(secs));
      return;
    }
    const plat = OTT_PLATFORMS.find((p) => p.id === ottId);
    if (!plat || !plat.manifest) return;
    setOttLoading(true);
    setOttSections(null);
    try {
      const out = await fetchOttData(plat, (secs) => {
        setOttSections(secs);
        setOttLoading(false);
      });
      if (out.length === 0) {
        const fb = await addonsApi.catalog('https://v3-cinemeta.strem.io/manifest.json', 'movie', 'top').catch(() => []);
        if (fb.length > 0) setOttSections([{ title: `${plat.label} · Popular Picks`, badge: plat.label, items: fb.slice(0, 24) }]);
      }
    } finally {
      setOttLoading(false);
    }
  };

  const loadLanguageFeed = async (langId: string, persist = true, forceRefresh = false) => {
    if (persist) hapticTap('light');
    const langObj = HOME_LANGUAGES.find((l) => l.id === langId) || HOME_LANGUAGES[0];
    setActiveLang(langId);
    writeSavedHomeLang(langId);
    setLangModalOpen(false);
    if (persist) {
      void updateSettings({
        preferredCatalogLang: langId,
        ...(langId !== 'all' ? { preferredAudioLang: langObj.audio, preferredSubtitleLang: langObj.sub } : {}),
      });
    }
    if (langId === 'all') {
      setLangSections(null);
      return;
    }
    // Reset OTT view back to All when picking a language so the user immediately sees their language's movies!
    setActiveOtt('all');
    setOttSections(null);
    const cached = !forceRefresh ? langFeedCache.get(langId) : undefined;
    if (cached && cached.length > 0) {
      setLangSections(cached);
      setOttLoading(false);
      return;
    }
    setOttLoading(true);
    const tasks: Array<{ title: string; promise: Promise<MediaItem[]> }> = [];
    if (langId === 'ml') {
      tasks.push(
        { title: 'Malayalam · Latest Movies', promise: addonsApi.catalog('https://tcl65.pythonanywhere.com/manifest.json', 'movie', 'ml_movies_latest') },
        { title: 'Malayalam · Popular', promise: addonsApi.catalog(INREG_MANIFEST, 'movie', 'ml') },
        { title: 'Malayalam · Web Series', promise: addonsApi.catalog('https://tcl65.pythonanywhere.com/manifest.json', 'series', 'ml_series_latest') },
      );
    } else if (['ta', 'te', 'hi', 'kn', 'bn', 'mr', 'gu', 'pa'].includes(langId)) {
      tasks.push(
        { title: `${langObj.full} · Movies`, promise: addonsApi.catalog(INREG_MANIFEST, 'movie', langId) },
        { title: `${langObj.full} · Series`, promise: addonsApi.catalog(INREG_MANIFEST, 'series', `${langId}_series`) },
      );
      if (langId === 'hi') {
        tasks.push({ title: 'Hindi Dubbed Hits', promise: addonsApi.catalog(INREG_MANIFEST, 'movie', 'hindi_dubbed') });
      }
    } else if (langId === 'ja') {
      tasks.push(
        { title: 'Japanese · Trending Anime', promise: addonsApi.catalog('https://anime-kitsu.strem.fun/manifest.json', 'anime', 'kitsu-anime-trending') },
        { title: 'Japanese · Popular Anime', promise: addonsApi.catalog('https://anime-kitsu.strem.fun/manifest.json', 'anime', 'kitsu-anime-popular') },
      );
    } else {
      tasks.push(
        { title: `${langObj.full} · Popular Movies`, promise: addonsApi.catalog('https://v3-cinemeta.strem.io/manifest.json', 'movie', 'top') },
        { title: `${langObj.full} · Popular Series`, promise: addonsApi.catalog('https://v3-cinemeta.strem.io/manifest.json', 'series', 'top') },
      );
    }
    const collected: FeedSection[] = [];
    try {
      await Promise.allSettled(
        tasks.map(async (t) => {
          try {
            const items = await t.promise;
            if (items.length > 0) {
              collected.push({ title: t.title, badge: langObj.label, items: items.slice(0, 24) });
              setLangSections([...collected]);
              setOttLoading(false);
            }
          } catch {
            // ignore
          }
        }),
      );
      if (collected.length > 0) {
        langFeedCache.set(langId, collected);
        persistOttCache();
      }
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

  const activeLangObj = HOME_LANGUAGES.find((l) => l.id === activeLang) || HOME_LANGUAGES[0];

  const homeTopRight = (
    <>
      <button
        type="button"
        className={`pill-btn tv-focusable${activeLang !== 'all' ? ' primary' : ' ghost'}`}
        style={{
          padding: '6px 12px',
          fontSize: 12.5,
          height: 38,
          background: activeLang !== 'all' ? undefined : 'rgba(15,15,20,0.62)',
          backdropFilter: 'blur(12px)',
        }}
        onClick={() => setLangModalOpen(true)}
        title="Filter movies & series by language"
        aria-label="Select Language"
      >
        <Globe size={14} />
        <span>{activeLangObj.label}</span>
        <ChevronDown size={13} />
      </button>
      <a
        href="https://github.com/vyxiro/airbluem"
        target="_blank"
        rel="noopener noreferrer"
        className="glass-circle tv-focusable"
        title="GitHub Releases & Source"
        aria-label="Open AirBluem on GitHub"
      >
        <Github size={17} />
      </a>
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
            items={ottSections?.[0]?.items || langSections?.[0]?.items || heroItems}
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

            {regionSuggestedBanner && activeLang === 'all' && activeOtt === 'all' && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 10,
                  padding: '9px 14px',
                  borderRadius: 14,
                  marginBottom: 18,
                  background: 'linear-gradient(135deg, rgba(255,107,157,0.14), rgba(76,168,255,0.1))',
                  border: '1px solid rgba(255,107,157,0.28)',
                  fontSize: 12.5,
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                  <Globe size={14} style={{ color: 'var(--primary)' }} />
                  <span>
                    Detected <strong>{regionSuggestedBanner.region}</strong> — explore{' '}
                    <strong>{regionSuggestedBanner.audio}</strong> picks?
                  </span>
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <button
                    type="button"
                    className="pill-btn primary tv-focusable"
                    style={{ padding: '4px 12px', fontSize: 11.5 }}
                    onClick={() => {
                      const s = regionSuggestedBanner;
                      setRegionSuggestedBanner(null);
                      void loadLanguageFeed(s.lang, true, false);
                    }}
                  >
                    Switch to {regionSuggestedBanner.audio}
                  </button>
                  <button
                    type="button"
                    className="icon-circle tv-focusable"
                    style={{ width: 26, height: 26 }}
                    onClick={() => setRegionSuggestedBanner(null)}
                    aria-label="Dismiss region suggestion"
                  >
                    <X size={12} />
                  </button>
                </div>
              </div>
            )}

            {activeOtt === 'all' && activeLang === 'all' && (dailyTop10.length >= 3 || heroItems.length >= 3) && (
              <TopTenRow
                title="IMDb Daily Top 10"
                items={dailyTop10.length >= 3 ? dailyTop10 : heroItems}
                onSelect={openDetails}
              />
            )}

            {activeOtt === 'all' && activeLang === 'all' && skyHomeShelves.map((shelf) => (
              <MediaRow
                key={shelf.title}
                title={shelf.title}
                badge={shelf.badge || 'SKY'}
                items={shelf.items}
                onSelect={openDetails}
                onViewAll={() => setViewAll({ title: shelf.title, items: shelf.items })}
              />
            ))}

            {activeOtt !== 'all' && ottSections && ottSections.length > 0 && (() => {
              const plat = OTT_PLATFORMS.find((p) => p.id === activeOtt);
              const appTop10 = ottSections
                .flatMap((s) => s.items)
                .filter((it, idx, arr) => arr.findIndex((x) => (x.imdbId || x.id) === (it.imdbId || it.id)) === idx)
                .slice(0, 10);
              if (appTop10.length < 3 || !plat) return null;
              return (
                <>
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '5px 12px',
                      borderRadius: 999,
                      border: `1px solid ${plat.color}55`,
                      background: `linear-gradient(135deg, ${plat.color}20, rgba(8,8,14,0.85))`,
                      fontSize: 11.5,
                      fontWeight: 700,
                      letterSpacing: '0.04em',
                      textTransform: 'uppercase',
                      color: '#f8fafc',
                      marginBottom: 14,
                    }}
                  >
                    <span style={{ width: 7, height: 7, borderRadius: 999, background: plat.color, boxShadow: `0 0 8px ${plat.color}` }} />
                    {plat.label} Recommendations · IMDb-Ranked
                  </div>
                  <TopTenRow title={`Top 10 Today on ${plat.label}`} items={appTop10} onSelect={openDetails} />
                </>
              );
            })()}

            {activeOtt === 'all' && activeLang === 'all' && stateTrending.length >= 4 && (
              <MediaRow
                title={`Trending in ${stateLabel || 'Your State'}`}
                badge="STATE"
                items={stateTrending}
                onSelect={openDetails}
                onViewAll={() => setViewAll({ title: `Trending in ${stateLabel || 'Your State'}`, items: stateTrending })}
              />
            )}

            {activeOtt === 'all' && activeLang === 'all' && regionalTrending.length >= 4 && (
              <MediaRow
                title={`Trending in ${regionLabel || activeRegionCode || 'Your Region'}`}
                badge={activeRegionCode || 'REGION'}
                items={regionalTrending}
                onSelect={openDetails}
                onViewAll={() => setViewAll({ title: `Trending in ${regionLabel || activeRegionCode}`, items: regionalTrending })}
              />
            )}

            {activeOtt === 'all' && activeLang === 'all' && forYouItems.length >= 4 && (
              <MediaRow
                title="Recommended For You"
                badge="IMDb"
                items={forYouItems}
                onSelect={openDetails}
                onViewAll={() => setViewAll({ title: 'Recommended For You', items: forYouItems })}
              />
            )}

            {(ottSections || langSections || sections).map((sec) => (
              <MediaRow
                key={`${sec.title}_${sec.badge || ''}`}
                title={sec.title}
                badge={sec.badge}
                items={sec.items}
                onSelect={openDetails}
                onViewAll={() => setViewAll({ title: sec.title, items: sec.items })}
              />
            ))}

            {!loading && !ottLoading && (ottSections || langSections || sections).length === 0 && (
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

      {langModalOpen && (
        <div className="nm-sheet-backdrop" onClick={() => setLangModalOpen(false)}>
          <div className="nm-sheet-card" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
            <div className="nm-sheet-grabber" aria-hidden="true" />
            <div className="nm-sheet-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Globe size={18} style={{ color: 'var(--primary)' }} />
                <div>
                  <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Browse by Language</h2>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    Filters Home, Search &amp; default Audio/Subtitles
                  </div>
                </div>
              </div>
              <button type="button" className="icon-circle" onClick={() => setLangModalOpen(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <div className="lang-grid">
              {HOME_LANGUAGES.map((l) => {
                const selected = activeLang === l.id;
                return (
                  <button
                    key={l.id}
                    type="button"
                    className={`lang-tile tv-focusable${selected ? ' active' : ''}`}
                    onClick={() => void loadLanguageFeed(l.id, true)}
                  >
                    <span className="lang-glyph">{l.glyph}</span>
                    <span style={{ fontWeight: 700, fontSize: 13 }}>{l.full}</span>
                    {selected && <Check size={14} style={{ color: 'var(--primary)', marginLeft: 'auto' }} />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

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
                    'com.igris.repo.castletv',
                    'com.netmirror.skystream',
                    'com.hicine.skystream',
                    'com.rivestream.plugin',
                    'com.igris.repo.cinestream',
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
        <div className="modal-backdrop" style={{ zIndex: 95 }} onClick={() => setViewAll(null)}>
          <div
            className="modal-card"
            style={{ maxWidth: 1080, width: '100%', maxHeight: '88dvh', display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: 18 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexShrink: 0 }}>
              <h2 style={{ margin: 0, fontSize: 21, fontWeight: 800 }}>
                {viewAll.title} <span style={{ fontSize: 13, color: 'var(--text-muted)', fontWeight: 600 }}>({viewAll.items.length})</span>
              </h2>
              <button type="button" className="icon-circle" onClick={() => setViewAll(null)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <div className="thin-scrollbar" style={{ overflowY: 'auto', paddingBottom: 16, flex: 1, minHeight: 180 }}>
              <div className="media-grid">
                {viewAll.items.map((item) => (
                  <MediaCard
                    key={item.id}
                    item={item}
                    eager
                    onClick={(it) => {
                      setViewAll(null);
                      openDetails(it);
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
