import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search as SearchIcon, Loader2, X, History, Trash2, Zap, Info, Play, Bookmark, BookmarkCheck, Star, Calendar } from 'lucide-react';
import {
  godSpeedApi,
  normalizeAnilistItem,
  normalizeExtensionItem,
  normalizeStremioMeta,
  type FastSearchSection,
} from '../api/client';
import { useApp } from '../context/AppContext';
import { filterAndRankWithWasm } from '../lib/wasmEngine';
import { hapticTap } from '../lib/nativeBridge';
import type { MediaItem } from '../types';
import { MediaRow } from '../components/MediaRow';

interface SearchSectionView {
  source: string;
  kind: FastSearchSection['kind'];
  badge?: string;
  items: MediaItem[];
}

type SearchTypeFilter = 'all' | 'movie' | 'series' | 'anime';

interface SavedSearchSnapshot {
  query: string;
  submitted: string;
  typeFilter: SearchTypeFilter;
  sections: SearchSectionView[];
}

const SEARCH_SESSION_KEY = 'airbluem_last_search_v1';
const SEARCH_HISTORY_KEY = 'airbluem_search_history_v1';
const MAX_SEARCH_HISTORY = 12;

let lastSearchMemory: SavedSearchSnapshot | null = null;

function loadLastSearch(): SavedSearchSnapshot | null {
  if (lastSearchMemory) return lastSearchMemory;
  try {
    const raw = sessionStorage.getItem(SEARCH_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedSearchSnapshot;
    if (parsed && typeof parsed.query === 'string' && Array.isArray(parsed.sections)) {
      lastSearchMemory = parsed;
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function persistLastSearch(snapshot: SavedSearchSnapshot | null) {
  lastSearchMemory = snapshot;
  try {
    if (!snapshot) {
      sessionStorage.removeItem(SEARCH_SESSION_KEY);
    } else {
      sessionStorage.setItem(SEARCH_SESSION_KEY, JSON.stringify(snapshot));
    }
  } catch {
    // ignore quota errors
  }
}

function loadSearchHistory(): string[] {
  try {
    const raw = localStorage.getItem(SEARCH_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, MAX_SEARCH_HISTORY);
  } catch {
    return [];
  }
}

function persistSearchHistory(items: string[]) {
  try {
    localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(items.slice(0, MAX_SEARCH_HISTORY)));
  } catch {
    // ignore storage errors
  }
}

function friendlySectionTitle(source: string, kind: FastSearchSection['kind']): string {
  if (kind === 'imdb') return 'Top Results';
  if (kind === 'anilist') return 'Anime';
  if (source.startsWith('Movies Catalog')) return 'Movies';
  if (source.startsWith('Series Catalog')) return 'TV Shows';
  return source;
}

function mapFastSections(raw: FastSearchSection[]): SearchSectionView[] {
  const out: SearchSectionView[] = [];
  for (const sec of raw) {
    let items: MediaItem[] = [];
    if (sec.kind === 'imdb' || sec.kind === 'cinemeta') {
      const mUrl = 'https://v3-cinemeta.strem.io/manifest.json';
      items = sec.items.map((m) => normalizeStremioMeta({ ...m, type: m.type || sec.metaType }, mUrl));
    } else if (sec.kind === 'anilist') {
      items = sec.items.map((m) => normalizeAnilistItem(m));
    } else if (sec.kind === 'extension' && sec.packageName) {
      items = sec.items.map((m) => normalizeExtensionItem(m, sec.packageName!));
    }
    if (items.length > 0) {
      out.push({ source: friendlySectionTitle(sec.source, sec.kind), kind: sec.kind, badge: sec.fastBadge, items });
    }
  }
  return out;
}

export function SearchPage() {
  const navigate = useNavigate();
  const { state, isBookmarked, toggleBookmark } = useApp();
  const initialSnapshotRef = useRef<SavedSearchSnapshot | null | undefined>(undefined);
  if (initialSnapshotRef.current === undefined) {
    initialSnapshotRef.current = loadLastSearch();
  }
  const initial = initialSnapshotRef.current;

  const [query, setQuery] = useState(initial?.query || '');
  const [submitted, setSubmitted] = useState(initial?.submitted || '');
  const [typeFilter, setTypeFilter] = useState<SearchTypeFilter>(initial?.typeFilter || 'all');
  const [yearFilter, setYearFilter] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [searchMode, setSearchMode] = useState<'default' | 'all'>('default');
  const [searchStats, setSearchStats] = useState<{ searched: number; total: number; responded: number; wave?: number; mode?: string; done?: boolean } | null>(null);
  const [sections, setSections] = useState<SearchSectionView[]>(initial?.sections || []);
  const [history, setHistory] = useState<string[]>(() => loadSearchHistory());
  const closeRef = useRef<(() => void) | null>(null);
  const lastRanQueryRef = useRef<string>(initial?.submitted || '');
  const latestQueryRef = useRef<string>(initial?.query || '');
  latestQueryRef.current = query;

  const recordHistory = (term: string) => {
    const clean = term.trim();
    if (clean.length < 2) return;
    setHistory((prev) => {
      const next = [clean, ...prev.filter((h) => h.toLowerCase() !== clean.toLowerCase())].slice(0, MAX_SEARCH_HISTORY);
      persistSearchHistory(next);
      return next;
    });
  };

  const removeHistoryItem = (term: string) => {
    setHistory((prev) => {
      const next = prev.filter((h) => h !== term);
      persistSearchHistory(next);
      return next;
    });
  };

  const clearHistory = () => {
    setHistory([]);
    persistSearchHistory([]);
  };

  const refineSections = async (clean: string, mapped: SearchSectionView[]) => {
    return Promise.all(
      mapped.map(async (sec) => {
        if (sec.kind === 'extension') {
          const ranked = await filterAndRankWithWasm(clean, sec.items);
          return { ...sec, items: ranked.length > 0 ? ranked : sec.items };
        }
        return sec;
      }),
    );
  };

  const runSearch = (term: string, saveToHistory = false, yearOverride?: string, modeOverride?: 'default' | 'all') => {
    const clean = term.trim();
    const yr = (yearOverride ?? yearFilter).trim();
    const validYear = /^\d{4}$/.test(yr) ? yr : '';
    const lang = state?.settings.preferredCatalogLang || 'all';
    const nextMode = modeOverride ?? 'default';
    closeRef.current?.();
    closeRef.current = null;

    if (!clean) {
      lastRanQueryRef.current = '';
      setSubmitted('');
      setSections([]);
      setSearchStats(null);
      setSearchMode('default');
      setLoading(false);
      persistLastSearch(null);
      return;
    }

    lastRanQueryRef.current = clean;
    setSubmitted(clean);
    setSearchMode(nextMode);
    setSearchStats(null);
    setLoading(true);
    setSections([]);
    if (saveToHistory) recordHistory(clean);

    closeRef.current = godSpeedApi.subscribeLiveSearch(
      clean,
      {
        onStats: (st) => setSearchStats(st),
        onSection: (ordered) => {
          const mapped = mapFastSections(ordered);
          setSections(mapped);
          void refineSections(clean, mapped).then((refined) => setSections(refined));
        },
        onDone: (finalList) => {
          const mapped = mapFastSections(finalList);
          void refineSections(clean, mapped).then((refined) => {
            setSections(refined);
            setLoading(false);
            if (refined.length > 0 && latestQueryRef.current.trim().toLowerCase() === clean.toLowerCase()) {
              recordHistory(clean);
            }
          });
        },
        onError: () => {
          setLoading(false);
        },
      },
      { year: validYear || undefined, lang, mode: nextMode },
    );
  };

  // Persist last search state so pressing Back from DetailsPage restores results in 0ms
  useEffect(() => {
    if (!submitted && sections.length === 0) {
      persistLastSearch(null);
      return;
    }
    persistLastSearch({ query, submitted, typeFilter, sections });
  }, [query, submitted, typeFilter, sections]);

  useEffect(() => {
    const clean = query.trim();
    if (!clean) {
      closeRef.current?.();
      lastRanQueryRef.current = '';
      setSubmitted('');
      setSections([]);
      setLoading(false);
      persistLastSearch(null);
      return;
    }
    // Skip re-searching if we just restored exact results via Back navigation
    if (clean === lastRanQueryRef.current && (sections.length > 0 || submitted === clean)) {
      return;
    }
    const t = setTimeout(() => {
      if (clean.length >= 2) runSearch(clean, false);
    }, 320);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  useEffect(() => {
    return () => {
      closeRef.current?.();
    };
  }, []);

  const openDetails = (item: MediaItem) => {
    if (submitted || query.trim()) recordHistory(submitted || query);
    persistLastSearch({ query: submitted || query, submitted: submitted || query, typeFilter, sections });
    godSpeedApi.prewarm({
      title: item.title,
      imdbId: item.imdbId,
      tmdbId: item.tmdbId,
      type: item.type,
    });
    navigate(`/details/${encodeURIComponent(item.id)}`, { state: { item } });
  };

  const fastPlayItem = (item: MediaItem) => {
    hapticTap('medium');
    if (submitted || query.trim()) recordHistory(submitted || query);
    persistLastSearch({ query: submitted || query, submitted: submitted || query, typeFilter, sections });
    godSpeedApi.prewarm({
      title: item.title,
      imdbId: item.imdbId,
      tmdbId: item.tmdbId,
      type: item.type,
    });
    const historyEntry = state?.history.find((h) => h.id === item.id);
    navigate('/watch', {
      state: {
        item,
        autoStart: true,
        resumeSec: historyEntry?.positionSec || 0,
      },
    });
  };

  const filteredSections = sections
    .map((sec) => ({
      ...sec,
      items:
        typeFilter === 'all'
          ? sec.items
          : sec.items.filter((it) => {
              if (typeFilter === 'anime') return sec.kind === 'anilist' || it.type === 'anime';
              return it.type === typeFilter;
            }),
    }))
    .filter((sec) => sec.items.length > 0);

  const topMatch = filteredSections[0]?.items[0] || null;

  // Automatically pre-warm #1 search match in RAM so Fast Play launches in ~0ms!
  useEffect(() => {
    if (!topMatch?.title) return;
    const t = window.setTimeout(() => {
      godSpeedApi.prewarm({
        title: topMatch.title,
        imdbId: topMatch.imdbId,
        tmdbId: topMatch.tmdbId,
        type: topMatch.type,
      });
    }, 220);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topMatch?.id]);

  return (
    <div className="page-pad">
      <div className="top-bar" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800 }}>Search</h1>
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
            All OTT in one search · Zero-buffer Fast Play first
          </div>
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          runSearch(query, true);
        }}
        style={{ position: 'relative', maxWidth: 720, marginBottom: 14 }}
      >
        <SearchIcon
          size={18}
          style={{
            position: 'absolute',
            left: 16,
            top: '50%',
            transform: 'translateY(-50%)',
            color: 'var(--text-muted)',
          }}
        />
        <input
          className="input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder='Search movies, TV shows, or anime (e.g. "batman 2022")...'
          style={{ paddingLeft: 44, paddingRight: 44, height: 48, fontSize: 15, borderRadius: 999 }}
          autoFocus={!initial?.submitted}
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              closeRef.current?.();
              lastRanQueryRef.current = '';
              setQuery('');
              setSubmitted('');
              setSections([]);
              setLoading(false);
              persistLastSearch(null);
            }}
            style={{
              position: 'absolute',
              right: 12,
              top: '50%',
              transform: 'translateY(-50%)',
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
            }}
            aria-label="Clear search"
          >
            <X size={18} />
          </button>
        )}
      </form>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 24 }}>
        {(
          [
            { key: 'all', label: 'All' },
            { key: 'movie', label: 'Movies' },
            { key: 'series', label: 'TV Series' },
            { key: 'anime', label: 'Anime' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            className={`pill-btn${typeFilter === tab.key ? ' primary' : ''}`}
            style={{ padding: '6px 14px', fontSize: 13 }}
            onClick={() => setTypeFilter(tab.key)}
          >
            {tab.label}
          </button>
        ))}

        <input
          className="input"
          type="text"
          inputMode="numeric"
          maxLength={4}
          placeholder="Year (e.g. 2024)"
          value={yearFilter}
          onChange={(e) => {
            const val = e.target.value.replace(/\D/g, '').slice(0, 4);
            setYearFilter(val);
            if (submitted && (val === '' || val.length === 4)) {
              runSearch(submitted, false, val);
            }
          }}
          style={{ width: 138, height: 34, borderRadius: 999, fontSize: 12.5, padding: '0 14px' }}
          aria-label="Filter search by release year"
        />
        {['2026', '2025', '2024', '2023'].map((yr) => (
          <button
            key={yr}
            type="button"
            className={`pill-btn tv-focusable${yearFilter === yr ? ' primary' : ''}`}
            style={{ padding: '5px 11px', fontSize: 12 }}
            onClick={() => {
              const next = yearFilter === yr ? '' : yr;
              setYearFilter(next);
              if (submitted) runSearch(submitted, false, next);
            }}
          >
            {yr}
          </button>
        ))}
        {state?.settings.preferredCatalogLang && state.settings.preferredCatalogLang !== 'all' && (
          <span className="badge accent" style={{ padding: '5px 10px', fontSize: 11.5 }}>
            Lang: {state.settings.preferredCatalogLang.toUpperCase()}
          </span>
        )}
      </div>

      {loading && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--text-muted)', marginBottom: 24 }}>
          <Loader2 size={18} className="spin" style={{ color: 'var(--primary)' }} />
          <span>Searching for “{submitted || query}”...</span>
        </div>
      )}

      {!loading && submitted && sections.length === 0 && (
        <div className="panel" style={{ textAlign: 'center', padding: 48, color: 'var(--text-muted)' }}>
          No results found for “{submitted}”. Try another title or add the release year.
        </div>
      )}

      {!submitted && !loading && history.length > 0 && (
        <div className="panel" style={{ maxWidth: 720, marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, color: 'var(--text-soft)' }}>
              <History size={15} style={{ color: 'var(--primary)' }} />
              Recent Searches
            </div>
            <button
              type="button"
              onClick={clearHistory}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                background: 'transparent',
                border: 'none',
                color: 'var(--text-muted)',
                fontSize: 12,
                cursor: 'pointer',
              }}
            >
              <Trash2 size={12} /> Clear
            </button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {history.map((term) => (
              <div
                key={term}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  borderRadius: 999,
                  background: 'rgba(255,255,255,0.06)',
                  border: '1px solid var(--border)',
                  overflow: 'hidden',
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setQuery(term);
                    runSearch(term, true);
                  }}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text)',
                    padding: '6px 10px 6px 12px',
                    fontSize: 13,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <SearchIcon size={12} style={{ color: 'var(--text-muted)' }} />
                  {term}
                </button>
                <button
                  type="button"
                  onClick={() => removeHistoryItem(term)}
                  aria-label={`Remove ${term} from search history`}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-muted)',
                    padding: '6px 10px 6px 4px',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                  }}
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {!submitted && !loading && (
        <div className="panel" style={{ color: 'var(--text-muted)', maxWidth: 720 }}>
          <div style={{ marginBottom: 10, fontSize: 13.5 }}>
            Try searching a popular title — or add the release year for exact matching.
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {['Manjummel Boys', 'Premalu', 'Aavesham', 'Inception', 'Breaking Bad', 'One Piece'].map((pick) => (
              <button
                key={pick}
                type="button"
                className="pill-btn tv-focusable"
                style={{ padding: '6px 13px', fontSize: 12.5 }}
                onClick={() => {
                  setQuery(pick);
                  runSearch(pick, true);
                }}
              >
                {pick}
              </button>
            ))}
          </div>
        </div>
      )}

      {topMatch && (
        <section className="search-fastplay-card" aria-label="Top Fast Play Result">
          {(topMatch.bannerUrl || topMatch.posterUrl) && (
            <img
              src={topMatch.bannerUrl || topMatch.posterUrl}
              alt=""
              aria-hidden="true"
              className="search-fastplay-bg"
            />
          )}
          <div className="search-fastplay-scrim" />
          <div className="search-fastplay-body">
            {topMatch.posterUrl && (
              <img
                src={topMatch.posterUrl}
                alt={topMatch.title}
                className="search-fastplay-poster"
                onClick={() => openDetails(topMatch)}
              />
            )}
            <div className="search-fastplay-info">
              <div className="search-fastplay-eyebrow">
                <Zap size={12} fill="currentColor" /> TOP MATCH · ZERO-BUFFER FAST PLAY
              </div>
              <h2 className="search-fastplay-title">{topMatch.title}</h2>
              <div className="search-fastplay-meta">
                <span className="badge outline">{topMatch.type.toUpperCase()}</span>
                {topMatch.year && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Calendar size={12} /> {topMatch.year}
                  </span>
                )}
                {topMatch.score ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#fbbf24', fontWeight: 700 }}>
                    <Star size={12} fill="#fbbf24" /> {topMatch.score.toFixed(1)}
                  </span>
                ) : null}
                {topMatch.imdbId && (
                  <span className="badge" style={{ background: '#f5c518', color: '#000', borderColor: '#f5c518', fontWeight: 800 }}>
                    IMDb · {topMatch.imdbId}
                  </span>
                )}
                {topMatch.tags && topMatch.tags.length > 0 && (
                  <span>{topMatch.tags.slice(0, 3).join(' · ')}</span>
                )}
              </div>
              {topMatch.description && (
                <p className="search-fastplay-desc">{topMatch.description}</p>
              )}
              <div className="search-fastplay-actions">
                <button
                  type="button"
                  className="pill-btn primary tv-focusable"
                  style={{
                    padding: '10px 22px',
                    fontSize: 14,
                    fontWeight: 700,
                    boxShadow: '0 8px 26px rgba(255,107,157,0.42)',
                  }}
                  onClick={() => fastPlayItem(topMatch)}
                >
                  <Play size={15} fill="currentColor" /> Fast Play
                </button>
                <button
                  type="button"
                  className="pill-btn ghost tv-focusable"
                  style={{ padding: '10px 16px', fontSize: 13 }}
                  onClick={() => openDetails(topMatch)}
                >
                  <Info size={14} /> Details
                </button>
                <button
                  type="button"
                  className="icon-circle tv-focusable"
                  title={isBookmarked(topMatch.id) ? 'Saved in My List' : 'Save to My List'}
                  onClick={() => void toggleBookmark(topMatch)}
                >
                  {isBookmarked(topMatch.id) ? <BookmarkCheck size={16} color="var(--primary)" /> : <Bookmark size={16} />}
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {submitted && (searchStats || sections.length > 0) && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
            marginBottom: 16,
            padding: '8px 14px',
            borderRadius: 12,
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid var(--border)',
            fontSize: 12.5,
            color: 'var(--text-muted)',
          }}
        >
          <span>
            {loading
              ? `Searching Wave ${searchStats?.wave || 1}… ${searchStats ? `${searchStats.searched} / ${searchStats.total} services checked` : 'connecting'} · ${sections.length} responded`
              : `${sections.length} service${sections.length === 1 ? '' : 's'} responded${searchStats ? ` out of ${searchStats.total} checked` : ''}`}
          </span>
          {searchMode !== 'all' && (
            <button
              type="button"
              className="pill-btn primary"
              style={{ padding: '4px 12px', fontSize: 12 }}
              onClick={() => runSearch(submitted, false, undefined, 'all')}
            >
              Search All Providers
            </button>
          )}
        </div>
      )}

      {filteredSections.map((sec) => (
        <MediaRow
          key={sec.source}
          title={sec.source}
          badge={sec.badge}
          items={sec.items}
          onSelect={openDetails}
          onQuickPlay={fastPlayItem}
        />
      ))}
    </div>
  );
}
