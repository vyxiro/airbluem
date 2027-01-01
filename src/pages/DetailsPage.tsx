import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Clock,
  Film,
  Loader2,
  Play,
  RefreshCw,
  Star,
  Tv,
  X,
} from 'lucide-react';
import {
  addonsApi,
  anilistApi,
  enrichStreamLanguages,
  extensionsApi,
  godSpeedApi,
  metaEnrichApi,
  normalizeAnilistItem,
  normalizeExtensionItem,
  normalizeTmdbItem,
  recommendApi,
  saveLastWatchSession,
  tmdbApi,
} from '../api/client';
import { useApp } from '../context/AppContext';
import type { Episode, MediaItem, StreamSource } from '../types';
import { MediaRow } from '../components/MediaRow';

interface ProviderSourceCard {
  id: string;
  providerName: string;
  title: string;
  posterUrl?: string;
  streams: StreamSource[];
  backups?: StreamSource[];
}

function youtubeEmbedUrl(raw: string): string | null {
  try {
    const u = new URL(raw);
    const v = u.searchParams.get('v') || u.pathname.split('/').pop();
    return v ? `https://www.youtube.com/embed/${v}?autoplay=1` : null;
  } catch {
    return null;
  }
}

function youtubeId(raw: string): string | null {
  try {
    const u = new URL(raw);
    return u.searchParams.get('v') || u.pathname.split('/').pop() || null;
  } catch {
    return null;
  }
}

function formatRuntime(mins?: number): string | null {
  if (!mins || mins <= 0) return null;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}H ${m}M` : `${m}M`;
}

export function DetailsPage() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { state, isBookmarked, toggleBookmark } = useApp();

  const initialItem = (location.state as { item?: MediaItem } | null)?.item || null;
  const initialItemRef = useRef<MediaItem | null>(initialItem);
  initialItemRef.current = initialItem;
  const [item, setItem] = useState<MediaItem | null>(initialItem);
  const [loading, setLoading] = useState(true);
  const [logoFailed, setLogoFailed] = useState(false);
  const [selectedSeason, setSelectedSeason] = useState<number>(1);
  const [selectedEpisode, setSelectedEpisode] = useState<Episode | undefined>(undefined);
  const [sources, setSources] = useState<ProviderSourceCard[]>([]);
  const [rankedStreams, setRankedStreams] = useState<StreamSource[]>([]);
  const [failedCastImgs, setFailedCastImgs] = useState<Record<string, boolean>>({});
  const [sourceRetryNonce, setSourceRetryNonce] = useState(0);
  const [sourceCascade, setSourceCascade] = useState<'' | 'deep'>('');
  const [enrichedInfo, setEnrichedInfo] = useState<{
    languageCode?: string;
    languageName?: string;
    country?: string;
    writer?: string;
    wikiUrl?: string;
  }>({});
  const enrichedForKeyRef = useRef<string>('');
  const lastRecLangRef = useRef<string>('');
  const [resolvingSources, setResolvingSources] = useState(false);
  const [streamPhaseLabel, setStreamPhaseLabel] = useState('Checking fast servers…');
  const [providerStatuses, setProviderStatuses] = useState<Array<{ key: string; name: string; ecosystem: string; state: string; count: number; latencyMs?: number }>>([]);
  const [showAllChips, setShowAllChips] = useState(false);
  const checkedKeysRef = useRef<Set<string>>(new Set());
  const existingStreamsRef = useRef<StreamSource[]>([]);
  const lastMediaRaceKeyRef = useRef<string>('');
  const [selectedLanguage, setSelectedLanguage] = useState<string>('all');
  const [showServers, setShowServers] = useState(false);
  const [trailerUrl, setTrailerUrl] = useState<string | null>(null);
  const sourcesScrollRef = useRef<HTMLDivElement>(null);

  const tmdbKey = state?.settings.tmdbApiKey || '';

  useEffect(() => {
    setItem(initialItem);
    setLogoFailed(false);
    setSelectedEpisode(undefined);
    setSelectedSeason(1);
    setSelectedLanguage('all');
    setSources([]);
    setRankedStreams([]);
    setSourceCascade('');
    setShowAllChips(false);
    setStreamPhaseLabel('Checking fast servers…');
    checkedKeysRef.current = new Set();
    existingStreamsRef.current = [];
    lastMediaRaceKeyRef.current = '';
    setEnrichedInfo({});
    setFailedCastImgs({});
    enrichedForKeyRef.current = '';
    lastRecLangRef.current = '';
  }, [id]);

  // Close modals cleanly with Escape key
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setTrailerUrl(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // 1. Hydrate full metadata (Cinemeta / TMDB / Extension / AniList)
  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      let current = initialItemRef.current;
      if (!current && id) {
        const decoded = decodeURIComponent(id);
        if (decoded.startsWith('stremio:')) {
          const imdb = decoded.replace('stremio:', '');
          current =
            (await addonsApi.meta('https://v3-cinemeta.strem.io/manifest.json', 'movie', imdb).catch(() => null)) ||
            (await addonsApi.meta('https://v3-cinemeta.strem.io/manifest.json', 'series', imdb).catch(() => null));
        }
      }
      if (!current) {
        if (!cancelled) setLoading(false);
        return;
      }

      setLoading(true);
      try {
        if (current.sourceOrigin === 'extension' && current.extensionPackage && current.url) {
          const raw = await extensionsApi.run<Record<string, unknown>>(
            current.extensionPackage,
            'load',
            [current.url],
          );
          if (raw && !cancelled) {
            const loaded = normalizeExtensionItem(raw, current.extensionPackage);
            setItem({ ...current, ...loaded, posterUrl: loaded.posterUrl || current.posterUrl });
          }
        } else if ((current.sourceOrigin === 'cinemeta' || current.sourceOrigin === 'stremio') && current.url) {
          const stremioType = current.type === 'series' ? 'series' : 'movie';
          const meta = await addonsApi.meta(
            current.addonManifestUrl || 'https://v3-cinemeta.strem.io/manifest.json',
            stremioType,
            current.url,
          );
          if (meta && !cancelled) {
            setItem({
              ...current,
              ...meta,
              posterUrl: meta.posterUrl || current.posterUrl,
              bannerUrl: meta.bannerUrl || current.bannerUrl,
              logoUrl: meta.logoUrl || current.logoUrl,
            });
          }
        } else if (current.sourceOrigin === 'tmdb' && current.tmdbId && tmdbKey) {
          const kind = current.type === 'series' ? 'tv' : 'movie';
          const raw = await tmdbApi.get<Record<string, unknown>>(`/${kind}/${current.tmdbId}`, tmdbKey, {
            append_to_response: 'credits,videos,external_ids,recommendations,images',
            include_image_language: 'en,null',
          });
          const detailed = normalizeTmdbItem(raw, kind);
          if (kind === 'tv' && Array.isArray(raw.seasons)) {
            const seasons = (raw.seasons as Array<{ season_number: number }>).filter((s) => s.season_number > 0);
            const epList: Episode[] = [];
            for (const s of seasons.slice(0, 6)) {
              try {
                const sData = await tmdbApi.get<{ episodes?: Array<Record<string, unknown>> }>(
                  `/tv/${current.tmdbId}/season/${s.season_number}`,
                  tmdbKey,
                );
                for (const ep of sData.episodes || []) {
                  epList.push({
                    name: String(ep.name || `Episode ${ep.episode_number}`),
                    url: `tmdb://tv/${current.tmdbId}/${s.season_number}/${ep.episode_number}`,
                    season: s.season_number,
                    episode: Number(ep.episode_number),
                    description: ep.overview ? String(ep.overview) : undefined,
                    posterUrl: ep.still_path ? `https://image.tmdb.org/t/p/w500${ep.still_path}` : undefined,
                    airDate: ep.air_date ? String(ep.air_date) : undefined,
                  });
                }
              } catch {
                // ignore
              }
            }
            detailed.episodes = epList;
          }
          if (!cancelled) setItem(detailed);
        } else if (current.sourceOrigin === 'anilist' && current.anilistId) {
          const res = await anilistApi.query<{ Media?: Record<string, unknown> }>(
            `query ($id: Int) {
              Media(id: $id, type: ANIME) {
                id title { romaji english native } coverImage { large extraLarge } bannerImage
                description averageScore seasonYear status genres duration episodes
                trailer { id site }
                characters(perPage: 10, sort: ROLE) {
                  edges { role node { name { full } image { medium } } }
                }
                recommendations(perPage: 12) {
                  nodes { mediaRecommendation { id title { romaji english } coverImage { large } averageScore seasonYear } }
                }
              }
            }`,
            { id: current.anilistId },
          );
          const m = res.data?.Media;
          if (m && !cancelled) {
            const base = normalizeAnilistItem(m);
            const chars = (m.characters as { edges?: Array<{ role: string; node: { name: { full: string }; image: { medium: string } } }> })?.edges;
            const recs = (m.recommendations as { nodes?: Array<{ mediaRecommendation?: Record<string, unknown> }> })?.nodes;
            const epCount = Number(m.episodes || 0);
            const eps: Episode[] =
              epCount > 0
                ? Array.from({ length: Math.min(epCount, 100) }, (_, i) => ({
                    name: `Episode ${i + 1}`,
                    url: `anilist://${current.anilistId}/ep/${i + 1}`,
                    season: 1,
                    episode: i + 1,
                  }))
                : [];
            setItem({
              ...base,
              episodes: eps,
              cast: chars?.map((c) => ({ name: c.node.name.full, role: c.role, image: c.node.image?.medium })),
              recommendations: recs
                ?.map((n) => n.mediaRecommendation)
                .filter((x): x is Record<string, unknown> => Boolean(x))
                .map(normalizeAnilistItem),
            });
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [id, tmdbKey]);

  // Zero-key Wikipedia + IMDb metadata & REAL cast photo enricher (fills synopsis, genres, language, writer, country & actor portraits!)
  useEffect(() => {
    if (!item?.title) return;
    const key = `${item.id}_${item.title}_${item.cast?.length || 0}`;
    if (enrichedForKeyRef.current === key) return;
    let cancelled = false;
    let committed = false;
    void metaEnrichApi
      .enrich({
        title: item.title,
        year: item.year,
        director: item.director,
        cast: item.cast || [],
        type: item.type === 'series' ? 'series' : 'movie',
        hasDescription: Boolean(item.description && item.description.trim().length > 20),
        imdbId: item.imdbId,
      })
      .then((res) => {
        if (cancelled || !res) return;
        committed = true;
        enrichedForKeyRef.current = key;
        setEnrichedInfo({
          languageCode: res.languageCode,
          languageName: res.languageName,
          country: res.country,
          writer: res.writer,
          wikiUrl: res.wikiUrl,
        });
        setItem((prev) => {
          if (!prev) return prev;
          const nextCast = (prev.cast || []).map((c) => {
            const img = res.castImages?.[c.name];
            return !c.image && img ? { ...c, image: img } : c;
          });
          const nextTags =
            prev.tags && prev.tags.length > 0 ? prev.tags : res.genres && res.genres.length > 0 ? res.genres : prev.tags;
          return {
            ...prev,
            description: prev.description && prev.description.trim().length > 20 ? prev.description : res.description || prev.description,
            director: prev.director || res.director || prev.director,
            imdbId: prev.imdbId || res.imdbId || prev.imdbId,
            tags: nextTags,
            cast: nextCast,
          };
        });
      })
      .catch(() => {
        if (!cancelled && !committed && enrichedForKeyRef.current === key) {
          enrichedForKeyRef.current = '';
        }
      });
    return () => {
      cancelled = true;
    };
  }, [item?.id, item?.title, item?.year, item?.cast?.length]);

  // Zero-key Netflix-style "More Like This" recommendation engine (region + language + genre aware!)
  useEffect(() => {
    if (!item?.title) return;
    const langCode = enrichedInfo.languageCode || '';
    const langUpgraded = Boolean(langCode && lastRecLangRef.current !== langCode);
    if (!langUpgraded && item.recommendations && item.recommendations.length > 0) return;
    let cancelled = false;
    void recommendApi
      .similar({
        imdbId: item.imdbId,
        title: item.title,
        type: item.type === 'series' ? 'series' : 'movie',
        genres: item.tags || [],
        year: item.year,
        language: langCode,
        limit: 16,
      })
      .then((res) => {
        if (!cancelled && res.items?.length) {
          lastRecLangRef.current = langCode;
          setItem((prev) =>
            prev && (langUpgraded || !prev.recommendations || prev.recommendations.length === 0)
              ? { ...prev, recommendations: res.items }
              : prev,
          );
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [item?.id, item?.imdbId, item?.title, item?.type, item?.year, item?.tags?.length, enrichedInfo.languageCode]);

  const isEpisodic = Boolean(item && item.type !== 'movie' && item.episodes && item.episodes.length > 0);

  const seasons = useMemo(() => {
    if (!isEpisodic) return [];
    const set = new Set<number>();
    for (const ep of item?.episodes || []) set.add(ep.season || 1);
    return Array.from(set).sort((a, b) => a - b);
  }, [isEpisodic, item?.episodes]);

  useEffect(() => {
    if (seasons.length > 0 && !seasons.includes(selectedSeason)) {
      setSelectedSeason(seasons[0]);
    }
  }, [seasons, selectedSeason]);

  const seasonEpisodes = useMemo(
    () => (isEpisodic ? (item?.episodes || []).filter((e) => (e.season || 1) === selectedSeason) : []),
    [isEpisodic, item?.episodes, selectedSeason],
  );

  useEffect(() => {
    if (!isEpisodic) {
      if (selectedEpisode) setSelectedEpisode(undefined);
      return;
    }
    if (!selectedEpisode && seasonEpisodes.length > 0) {
      setSelectedEpisode(seasonEpisodes[0]);
    }
  }, [isEpisodic, seasonEpisodes, selectedEpisode]);

  // 2. God-Speed SSE Stream Resolver: races all Nuvio, SkyStream & Stremio providers,
  // probes real playback speed, pre-warms #1 in RAM, and pre-selects fastest mirror!
  useEffect(() => {
    if (!item || !state) return;
    let cancelled = false;
    const ep = selectedEpisode;

    setResolvingSources(true);
    const mediaRaceKey = `${item.id}|${ep?.url || ''}`;
    const isAdditiveDeep = sourceCascade === 'deep' && lastMediaRaceKeyRef.current === mediaRaceKey;
    if (!isAdditiveDeep) {
      lastMediaRaceKeyRef.current = mediaRaceKey;
      checkedKeysRef.current = new Set();
      existingStreamsRef.current = [];
      setProviderStatuses([]);
      setStreamPhaseLabel('Checking fast servers…');
    } else {
      setStreamPhaseLabel('Scanning additional unchecked repos…');
    }

    let directStreams: StreamSource[] = isAdditiveDeep ? [...existingStreamsRef.current] : [];
    let latestRaceStreams: StreamSource[] = [];
    if (!isAdditiveDeep) {
      if (isEpisodic && ep?.streams?.length) directStreams = ep.streams;
      else if (item.streams?.length) directStreams = item.streams;
    }

    const buildSourceCards = (list: StreamSource[]): ProviderSourceCard[] => {
      // Group cleanly by Provider + Primary Language so multi-language providers expose each language directly
      const byGroup = new Map<string, { prov: string; streams: StreamSource[] }>();
      for (const s of list) {
        const prov = (s.provider || s.source || 'Fast Mirror').replace(/^(Nuvio|Stremio)\s*·\s*/i, '').trim();
        const langTag = s.isDualAudio ? 'Dual Audio' : s.languages?.[0] || '';
        const groupKey = `${prov}__${langTag}`;
        const existing = byGroup.get(groupKey);
        if (existing) {
          existing.streams.push(s);
        } else {
          byGroup.set(groupKey, { prov, streams: [s] });
        }
      }
      const out: ProviderSourceCard[] = [];
      byGroup.forEach(({ prov, streams }, groupKey) => {
        out.push({
          id: `prov_${groupKey}`,
          providerName: prov,
          title: ep ? `${item.title} · S${ep.season}E${ep.episode}` : item.title,
          posterUrl: ep?.posterUrl || item.posterUrl,
          streams,
        });
      });
      return out;
    };

    const isHtmlUrl = (raw?: string): boolean => {
      const s = String(raw || '').trim();
      if (!s) return true;
      if (s.startsWith('/api/')) return false;
      if (/\.(m3u8|mp4|mkv|webm|mov|m4v|ts|mpd|avi)(\?|$|#)/i.test(s)) return false;
      if (/\.(html?|php|aspx?|jsp)(\?|$|#)/i.test(s)) return true;
      try {
        const u = new URL(s);
        return u.pathname.length > 2 && u.pathname.endsWith('/') && !/\/hls\/?$/i.test(u.pathname);
      } catch {
        return false;
      }
    };

    const rebuildCards = (allStreams: StreamSource[]) => {
      if (cancelled) return;
      latestRaceStreams = allStreams;
      const merged = [...directStreams, ...allStreams]
        .filter((s) => s && !isHtmlUrl(s.rawUrl || s.url))
        .map((s) => enrichStreamLanguages(s, item.title));
      // Prefer verified streams ahead of unverified fallback links when deduping by URL
      const byUrl = new Map<string, StreamSource>();
      for (const s of merged) {
        const k = s.rawUrl || s.url;
        if (!k) continue;
        const prev = byUrl.get(k);
        if (!prev || (!prev.verified && s.verified)) byUrl.set(k, s);
      }
      const deduped = Array.from(byUrl.values()).sort((a, b) => (b.verified ? 1 : 0) - (a.verified ? 1 : 0) || (a.latencyMs ?? 9999) - (b.latencyMs ?? 9999));
      existingStreamsRef.current = deduped;
      setRankedStreams(deduped);
      setSources(buildSourceCards(deduped));
    };

    if (directStreams.length > 0) {
      rebuildCards([]);
      if (!isAdditiveDeep) {
        godSpeedApi.prewarm({ url: directStreams[0].url, headers: directStreams[0].headers });
      }
    } else {
      setRankedStreams([]);
      setSources([]);
    }

    // If opened directly from an extension item, also pull loadStreams directly in parallel
    const streamTarget = (isEpisodic ? ep?.url : undefined) || item.streamTargetUrl || item.url;
    if (!isAdditiveDeep && item.sourceOrigin === 'extension' && item.extensionPackage && streamTarget) {
      void extensionsApi
        .run<StreamSource[]>(item.extensionPackage, 'loadStreams', [streamTarget])
        .then((res) => {
          if (Array.isArray(res) && res.length > 0 && !cancelled) {
            directStreams = [...directStreams, ...res];
            rebuildCards(latestRaceStreams);
          }
        })
        .catch(() => {});
    }

    const excludeKeys = isAdditiveDeep ? Array.from(checkedKeysRef.current) : undefined;
    const unsub = godSpeedApi.subscribeLiveStreams(
      {
        title: item.title,
        imdbId: item.imdbId && /^tt\d{5,12}$/i.test(item.imdbId) ? item.imdbId : undefined,
        tmdbId: item.tmdbId,
        type: isEpisodic ? item.type : 'movie',
        season: isEpisodic ? ep?.season : undefined,
        episode: isEpisodic ? ep?.episode : undefined,
        description: item.description,
        qualityProfile: state?.settings.qualityProfile || 'auto',
        cascade: sourceCascade || undefined,
        excludeKeys,
      },
      {
        onPhase: (ph) => {
          if (!cancelled && ph.label) setStreamPhaseLabel(ph.label);
        },
        onProviderStatus: (statuses) => {
          if (cancelled) return;
          for (const st of statuses) {
            if (st.key && st.state !== 'checking') checkedKeysRef.current.add(st.key);
          }
          setProviderStatuses((prev) => {
            if (!isAdditiveDeep || prev.length === 0) return statuses;
            const byKey = new Map(prev.map((p) => [`${p.ecosystem}:${p.name.toLowerCase()}`, p]));
            for (const st of statuses) {
              const bk = `${st.ecosystem}:${st.name.toLowerCase()}`;
              const old = byKey.get(bk);
              if (!old || old.state !== 'links' || st.state === 'links') byKey.set(bk, st);
            }
            return Array.from(byKey.values());
          });
        },
        onStreams: (streams) => {
          rebuildCards(streams);
        },
        onDone: () => {
          if (cancelled) return;
          setResolvingSources(false);
          setProviderStatuses((prev) => prev.map((st) => (st.state === 'checking' ? { ...st, state: 'failed' } : st)));
        },
        onError: () => {
          if (cancelled) return;
          setResolvingSources(false);
          setProviderStatuses((prev) => prev.map((st) => (st.state === 'checking' ? { ...st, state: 'failed' } : st)));
        },
      },
    );

    // Safety stop after full Wave 1+2+3 auto-cascade budget so UI never falsely flashes "No verified server yet" early!
    const safetyTimer = window.setTimeout(() => {
      if (cancelled) return;
      setResolvingSources(false);
      setProviderStatuses((prev) => prev.map((st) => (st.state === 'checking' ? { ...st, state: 'failed' } : st)));
    }, 28000);

    return () => {
      cancelled = true;
      window.clearTimeout(safetyTimer);
      unsub();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id, item?.tmdbId, item?.imdbId, selectedEpisode?.url, sourceRetryNonce, sourceCascade]);

  const historyEntry = state?.history.find((h) => h.id === item?.id);

  const availableLanguages = useMemo(() => {
    const langs = new Map<string, Set<string>>();
    for (const s of rankedStreams) {
      const urlKey = s.rawUrl || s.url;
      for (const l of s.languages || []) {
        if (!langs.has(l)) langs.set(l, new Set());
        langs.get(l)!.add(urlKey);
      }
    }
    const specific = Array.from(langs.keys()).sort();
    // Only show pre-playback language filter pills if 2+ specific languages map to genuinely distinct stream URLs
    const allDistinctUrls = new Set<string>();
    for (const urls of langs.values()) {
      for (const u of urls) allDistinctUrls.add(u);
    }
    if (specific.length < 2 || allDistinctUrls.size < 2) return ['all'];
    const list: string[] = ['all'];
    for (const l of specific) list.push(l);
    return list;
  }, [rankedStreams]);

  const filteredStreams = useMemo(() => {
    if (selectedLanguage === 'all') return rankedStreams;
    if (selectedLanguage === 'Dual Audio') {
      const duals = rankedStreams.filter((s) => s.isDualAudio || (s.languages && s.languages.length >= 2));
      return duals.length > 0 ? duals : rankedStreams;
    }
    const exact = rankedStreams.filter((s) => s.languages?.includes(selectedLanguage));
    const pool =
      exact.length > 0
        ? exact
        : rankedStreams.filter((s) => s.isDualAudio && (!s.languages || s.languages.length === 0));
    if (pool.length === 0) return rankedStreams;
    // Always prioritize single-language mirrors matching the chosen language ahead of Dual Audio files
    return [...pool].sort((a, b) => {
      const aPure = !a.isDualAudio && a.languages?.[0] === selectedLanguage ? 1 : 0;
      const bPure = !b.isDualAudio && b.languages?.[0] === selectedLanguage ? 1 : 0;
      return bPure - aPure;
    });
  }, [rankedStreams, selectedLanguage]);

  const filteredSources = useMemo(() => {
    if (selectedLanguage === 'all') return sources;
    const ep = selectedEpisode;
    const byGroup = new Map<string, { prov: string; streams: StreamSource[] }>();
    for (const s of filteredStreams) {
      const prov = (s.provider || s.source || 'Fast Mirror').replace(/^(Nuvio|Stremio)\s*·\s*/i, '').trim();
      const langTag = s.isDualAudio ? 'Dual Audio' : s.languages?.[0] || '';
      const groupKey = `${prov}__${langTag}`;
      const existing = byGroup.get(groupKey);
      if (existing) existing.streams.push(s);
      else byGroup.set(groupKey, { prov, streams: [s] });
    }
    const out: ProviderSourceCard[] = [];
    byGroup.forEach(({ prov, streams }, groupKey) => {
      out.push({
        id: `prov_${groupKey}`,
        providerName: prov,
        title: ep ? `${item?.title || ''} · S${ep.season}E${ep.episode}` : item?.title || '',
        posterUrl: ep?.posterUrl || item?.posterUrl,
        streams,
      });
    });
    return out;
  }, [selectedLanguage, sources, filteredStreams, selectedEpisode, item?.title, item?.posterUrl]);

  const primaryStream = filteredStreams[0] || rankedStreams[0];
  const prioritizedBackups = useMemo(() => {
    if (selectedLanguage === 'all') return rankedStreams;
    const seen = new Set(filteredStreams.map((s) => s.rawUrl || s.url));
    return [...filteredStreams, ...rankedStreams.filter((r) => !seen.has(r.rawUrl || r.url))];
  }, [selectedLanguage, filteredStreams, rankedStreams]);

  if (!item && !loading) {
    return (
      <div className="page-pad">
        <button type="button" className="icon-circle" onClick={() => navigate(-1)}>
          <ArrowLeft size={18} />
        </button>
        <div className="panel" style={{ marginTop: 20 }}>
          Media details could not be loaded. Open a title from Home or Discover.
        </div>
      </div>
    );
  }

  if (!item) {
    return <div className="sky-hero skeleton" />;
  }

  const saved = isBookmarked(item.id);
  const bg = item.bannerUrl || item.posterUrl;
  const runtimeStr = formatRuntime(item.duration);

  const launchStream = (stream: StreamSource | undefined, allStreams: StreamSource[], ep?: Episode) => {
    const defaultAudio =
      state?.settings.preferredAudioLang && state.settings.preferredAudioLang !== 'Original'
        ? state.settings.preferredAudioLang
        : undefined;
    const watchPayload = {
      item,
      episode: ep,
      stream,
      autoStart: !stream,
      allStreams,
      preferredLanguage: selectedLanguage !== 'all' ? selectedLanguage : defaultAudio,
      resumeSec: historyEntry && (!ep || historyEntry.episodeUrl === ep.url) ? historyEntry.positionSec : 0,
    };
    if (stream) {
      saveLastWatchSession({ ...watchPayload, stream });
    }
    navigate('/watch', { state: watchPayload });
  };

  return (
    <div style={{ position: 'relative', minHeight: '100vh' }}>
      {/* SkyStream Full-Bleed Atmospheric Hero (matching tv/details_2.png) */}
      <div className="details-hero" style={{ position: 'relative', minHeight: 490, overflow: 'hidden' }}>
        {bg && (
          <img
            src={bg}
            alt={item.title}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              objectPosition: '70% 20%',
            }}
          />
        )}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(90deg, var(--bg) 0%, rgba(0,0,0,0.88) 38%, rgba(0,0,0,0.45) 68%, rgba(0,0,0,0.18) 100%)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'linear-gradient(180deg, rgba(0,0,0,0.2) 0%, transparent 45%, var(--bg) 100%)',
          }}
        />

        {/* Top Bar Inside Hero */}
        <div
          className="details-hero-top"
          style={{
            position: 'relative',
            zIndex: 3,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '22px 32px 0',
          }}
        >
          <button
            type="button"
            className="glass-circle"
            onClick={() => (window.history.length > 2 ? navigate(-1) : navigate('/home'))}
            aria-label="Back"
          >
            <ArrowLeft size={18} />
          </button>
          <button
            type="button"
            className="glass-circle"
            onClick={() => void toggleBookmark(item)}
            title={saved ? 'Remove from Library' : 'Save to Library'}
          >
            {saved ? <BookmarkCheck size={18} color="var(--primary)" /> : <Bookmark size={18} />}
          </button>
        </div>

        {/* Left Content Column */}
        <div
          className="details-hero-content"
          style={{
            position: 'relative',
            zIndex: 2,
            padding: '26px 40px 36px',
            maxWidth: 740,
          }}
        >
          {item.logoUrl && !logoFailed ? (
            <img
              className="details-hero-logo"
              src={item.logoUrl}
              alt={item.title}
              style={{
                maxHeight: 120,
                maxWidth: 'min(420px, 78vw)',
                objectFit: 'contain',
                display: 'block',
                marginBottom: 16,
                filter: 'drop-shadow(0 6px 16px rgba(0,0,0,0.7))',
              }}
              onLoad={(e) => {
                if (e.currentTarget.naturalWidth <= 2) setLogoFailed(true);
              }}
              onError={() => setLogoFailed(true)}
            />
          ) : (
            <h1
              style={{
                margin: '0 0 14px',
                fontSize: 'clamp(30px, 4.2vw, 48px)',
                fontWeight: 900,
                lineHeight: 1.05,
                textTransform: 'uppercase',
                letterSpacing: '0.02em',
              }}
            >
              {item.title}
            </h1>
          )}

          {/* Metadata Strip */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
            <span className="badge outline">{item.type === 'series' ? 'TV SERIES' : item.type.toUpperCase()}</span>
            {item.year && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 13 }}>
                <Calendar size={13} /> {item.year}
              </span>
            )}
            {item.score ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 13, color: '#60a5fa', fontWeight: 700 }}>
                <Star size={13} fill="#60a5fa" /> {item.score.toFixed(1)}
              </span>
            ) : null}
            {runtimeStr && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 13 }}>
                <Clock size={13} /> {runtimeStr}
              </span>
            )}
            {item.contentRating && <span className="badge outline">{item.contentRating}</span>}
            {enrichedInfo.languageName && (
              <span className="badge outline" style={{ borderColor: 'rgba(255,107,157,0.45)', color: '#ffb3cd' }}>
                {enrichedInfo.languageName}
              </span>
            )}
            {enrichedInfo.country && (
              <span className="badge outline">{enrichedInfo.country}</span>
            )}
            {item.director && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 13, color: 'var(--text-muted)' }}>
                <Clapperboard size={13} /> Director: {item.director}
              </span>
            )}
            {loading && <Loader2 size={14} className="spin" style={{ color: 'var(--primary)' }} />}
          </div>

          {item.description && (
            <p
              className="details-hero-desc"
              style={{ margin: '0 0 14px', fontSize: 14.5, lineHeight: 1.55, color: 'rgba(255,255,255,0.88)', maxWidth: 640 }}
            >
              {item.description}
            </p>
          )}

          {item.tags && item.tags.length > 0 && (
            <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 18 }}>
              {item.tags.join('  |  ')}
            </div>
          )}

          {/* NetMirror Instant Play — never blocks with a pre-play quality picker! */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 22 }}>
            <button
              type="button"
              className="pill-btn primary tv-focusable"
              style={{
                padding: '11px 26px',
                fontSize: 14.5,
                fontWeight: 700,
                boxShadow: '0 8px 28px rgba(255,107,157,0.42)',
              }}
              onClick={() => launchStream(primaryStream, prioritizedBackups, selectedEpisode)}
            >
              <Play size={16} fill="currentColor" />
              <span>
                {historyEntry && historyEntry.positionSec > 10 ? 'Resume Now' : 'Play Now'}
                {selectedLanguage !== 'all' ? ` · ${selectedLanguage}` : ''}
              </span>
            </button>
            <button
              type="button"
              className={`pill-btn tv-focusable${showServers ? ' primary' : ' ghost'}`}
              style={{ padding: '10px 16px', fontSize: 13 }}
              onClick={() => setShowServers((v) => !v)}
            >
              <span>{showServers ? 'Hide Servers' : `Servers${filteredSources.length > 0 ? ` (${filteredSources.length})` : ''}`}</span>
              {resolvingSources && <Loader2 size={13} className="spin" />}
            </button>
            <span style={{ fontSize: 12, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              {(() => {
                const verifiedProvCount = new Set(
                  filteredStreams.filter((s) => s.verified).map((s) => (s.provider || s.source || '').replace(/^(Nuvio|Stremio)\s*·\s*/i, '').trim().toLowerCase()),
                ).size;
                const unverifiedProvCount = Math.max(0, filteredSources.length - verifiedProvCount);
                if (resolvingSources) {
                  return filteredSources.length > 0 ? `${filteredSources.length} ready · ${streamPhaseLabel}` : streamPhaseLabel;
                }
                if (!rankedStreams[0]) return 'No direct HTTP server found after deep scan';
                const parts: string[] = [];
                if (verifiedProvCount > 0) parts.push(`${verifiedProvCount} verified`);
                if (unverifiedProvCount > 0) parts.push(`${unverifiedProvCount} unverified`);
                if (rankedStreams[0].quality) parts.push(rankedStreams[0].quality);
                if (rankedStreams[0].latencyMs) parts.push(`${rankedStreams[0].latencyMs}ms`);
                return parts.join(' · ');
              })()}
            </span>
          </div>

          {availableLanguages.length > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Audio:
              </span>
              {availableLanguages.map((lang) => (
                <button
                  key={lang}
                  type="button"
                  className={`pill-btn${selectedLanguage === lang ? ' primary' : ''}`}
                  style={{ padding: '4px 12px', fontSize: 12 }}
                  onClick={() => {
                    setSelectedLanguage(lang);
                    sourcesScrollRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
                  }}
                >
                  {lang === 'all' ? 'All Languages' : lang}
                </button>
              ))}
            </div>
          )}

          {/* Zero-Clutter Collapsible Servers Strip (hidden by default for clean NetMirror hero) */}
          {showServers && (
          <section aria-label="Sources">
            {(providerStatuses.length > 0 || rankedStreams.length > 0) && (() => {
              // Sync green chip counts directly from real displayed streams so chip count ALWAYS matches card link count!
              const realByProv = new Map<string, { name: string; ecosystem: string; count: number }>();
              for (const s of rankedStreams) {
                const name = (s.provider || s.source || 'Mirror').replace(/^(Nuvio|Stremio)\s*·\s*/i, '').trim();
                const norm = name.toLowerCase();
                const prev = realByProv.get(norm);
                if (prev) prev.count += 1;
                else realByProv.set(norm, { name, ecosystem: s.ecosystem || 'nuvio', count: 1 });
              }
              const mergedStatuses = [...providerStatuses].map((st) => {
                const real = realByProv.get(st.name.toLowerCase());
                if (real) {
                  return { ...st, state: 'links', count: real.count };
                }
                return !resolvingSources && st.state === 'checking' ? { ...st, state: 'failed' } : st;
              });
              for (const [norm, real] of realByProv.entries()) {
                if (!mergedStatuses.some((st) => st.name.toLowerCase() === norm)) {
                  mergedStatuses.unshift({ key: `live:${norm}`, name: real.name, ecosystem: real.ecosystem, state: 'links', count: real.count });
                }
              }
              const liveChips = mergedStatuses.filter((st) => st.state === 'links' || (resolvingSources && st.state === 'checking'));
              const extraCount = mergedStatuses.length - liveChips.length;
              const visibleChips = showAllChips ? mergedStatuses : liveChips.slice(0, 6);
              return (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                  {visibleChips.map((st) => (
                    <span
                      key={st.key}
                      className="badge outline"
                      style={{
                        fontSize: 10.5,
                        borderColor:
                          st.state === 'links'
                            ? 'rgba(52,211,153,0.55)'
                            : st.state === 'checking'
                              ? 'rgba(255,107,157,0.45)'
                              : 'rgba(255,255,255,0.14)',
                        color:
                          st.state === 'links'
                            ? '#6ee7b7'
                            : st.state === 'checking'
                              ? '#ffb3cd'
                              : 'var(--text-muted)',
                      }}
                    >
                      {st.state === 'links' ? '✓' : st.state === 'checking' ? '⏳' : st.state === 'empty' ? '○' : '✕'} {st.name}
                      {st.count > 0 ? ` (${st.count})` : ''}
                    </span>
                  ))}
                  {extraCount > 0 && (
                    <button
                      type="button"
                      className="badge outline"
                      style={{ fontSize: 10.5, cursor: 'pointer', background: 'rgba(255,255,255,0.04)', color: 'var(--text-soft)' }}
                      onClick={() => setShowAllChips((v) => !v)}
                    >
                      {showAllChips ? 'Show less' : `+${extraCount} checked`}
                    </button>
                  )}
                </div>
              );
            })()}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
              {!resolvingSources && (
                <button
                  type="button"
                  className="pill-btn ghost tv-focusable"
                  style={{ padding: '5px 12px', fontSize: 11.5, borderColor: 'rgba(255,107,157,0.45)' }}
                  onClick={() => {
                    setSourceCascade('deep');
                    setSourceRetryNonce((n) => n + 1);
                  }}
                >
                  <RefreshCw size={12} /> Scan Deeper
                </button>
              )}
              {!resolvingSources && (
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  Auto-scanned Wave 1–3 · Direct HTTP only (Torrentio/MediaFusion need Debrid)
                </span>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 16, fontWeight: 700 }}>Sources</span>
                {selectedEpisode && (
                  <span className="badge">
                    S{selectedEpisode.season}·E{selectedEpisode.episode}
                  </span>
                )}
                {resolvingSources && <Loader2 size={14} className="spin" style={{ color: 'var(--primary)' }} />}
              </div>
              {filteredSources.length > 1 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <button
                    type="button"
                    className="icon-circle"
                    style={{ width: 32, height: 32 }}
                    aria-label="Scroll sources left"
                    onClick={() => sourcesScrollRef.current?.scrollBy({ left: -460, behavior: 'smooth' })}
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    type="button"
                    className="icon-circle"
                    style={{ width: 32, height: 32 }}
                    aria-label="Scroll sources right"
                    onClick={() => sourcesScrollRef.current?.scrollBy({ left: 460, behavior: 'smooth' })}
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              )}
            </div>

            {filteredSources.length > 0 ? (
              <div
                ref={sourcesScrollRef}
                className="shelf-scroll thin-scrollbar"
                style={{ paddingBottom: 8 }}
                onWheel={(e) => {
                  const el = sourcesScrollRef.current;
                  if (el && Math.abs(e.deltaY) > Math.abs(e.deltaX) && el.scrollWidth > el.clientWidth) {
                    el.scrollLeft += e.deltaY;
                  }
                }}
              >
                {filteredSources.map((src, srcIdx) => (
                  <button
                    key={src.id}
                    type="button"
                    className="source-card"
                    style={
                      srcIdx === 0
                        ? { borderColor: 'var(--primary)', boxShadow: '0 0 0 1px rgba(68,138,255,0.35)' }
                        : undefined
                    }
                    onClick={() => {
                      const orderedBackups = [
                        ...src.streams,
                        ...prioritizedBackups.filter((r) => !src.streams.some((x) => x.url === r.url)),
                      ];
                      launchStream(src.streams[0], orderedBackups, selectedEpisode);
                    }}
                  >
                    {src.posterUrl ? (
                      <img
                        src={src.posterUrl}
                        alt={src.title}
                        style={{ width: 64, alignSelf: 'stretch', objectFit: 'cover', flexShrink: 0 }}
                      />
                    ) : (
                      <div style={{ width: 64, alignSelf: 'stretch', display: 'grid', placeItems: 'center', background: 'var(--surface-2)', flexShrink: 0 }}>
                        <Film size={20} />
                      </div>
                    )}
                    <div
                      style={{
                        flex: 1,
                        minWidth: 0,
                        padding: '10px 12px',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: 6,
                      }}
                    >
                      <div
                        style={{
                          fontSize: 13,
                          fontWeight: 700,
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                        }}
                      >
                        {src.title}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span className="badge accent" style={{ fontSize: 10, whiteSpace: 'nowrap' }}>
                          {src.providerName}
                        </span>
                        {src.streams[0]?.ecosystem && (
                          <span
                            className="badge outline"
                            style={{
                              fontSize: 9.5,
                              whiteSpace: 'nowrap',
                              borderColor:
                                src.streams[0].ecosystem === 'skystream'
                                  ? 'rgba(56,189,248,0.55)'
                                  : src.streams[0].ecosystem === 'stremio'
                                    ? 'rgba(167,139,250,0.55)'
                                    : 'rgba(255,107,157,0.45)',
                              color:
                                src.streams[0].ecosystem === 'skystream'
                                  ? '#7dd3fc'
                                  : src.streams[0].ecosystem === 'stremio'
                                    ? '#c4b5fd'
                                    : '#ffb3cd',
                            }}
                          >
                            {src.streams[0].ecosystem === 'skystream' ? 'SKY' : src.streams[0].ecosystem.toUpperCase()}
                          </span>
                        )}
                        {src.streams[0]?.quality && (
                          <span className="badge" style={{ fontSize: 10, whiteSpace: 'nowrap' }}>
                            {src.streams[0].quality}
                          </span>
                        )}
                        {src.streams[0]?.latencyMs ? (
                          <span className="badge" style={{ fontSize: 10, color: '#34d399', borderColor: 'rgba(52,211,153,0.38)', whiteSpace: 'nowrap' }}>
                            {src.streams[0].latencyMs}ms
                          </span>
                        ) : null}
                        {src.streams[0]?.isDualAudio && (
                          <span className="badge" style={{ fontSize: 10, color: '#fbbf24', borderColor: 'rgba(251,191,36,0.4)', whiteSpace: 'nowrap' }}>
                            Dual Audio
                          </span>
                        )}
                        {!src.streams[0]?.isDualAudio && src.streams[0]?.languages?.[0] && (
                          <span className="badge" style={{ fontSize: 10, whiteSpace: 'nowrap' }}>
                            {src.streams[0].languages[0]}
                          </span>
                        )}
                        {src.streams.length > 1 && (
                          <span style={{ fontSize: 10, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                            {src.streams.length} links
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            ) : resolvingSources ? (
              <div style={{ display: 'flex', gap: 12 }}>
                <div className="skeleton" style={{ width: 220, height: 88, borderRadius: 14 }} />
                <div className="skeleton" style={{ width: 220, height: 88, borderRadius: 14 }} />
              </div>
            ) : (
              <div
                style={{
                  padding: '12px 16px',
                  borderRadius: 12,
                  background: 'rgba(20,20,26,0.85)',
                  border: '1px solid var(--border-strong)',
                  fontSize: 13,
                  color: 'var(--text-muted)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                  maxWidth: 580,
                }}
              >
                <span>No verified fast stream responded yet for this title.</span>
                <button
                  type="button"
                  className="pill-btn primary"
                  style={{ padding: '6px 12px', fontSize: 12 }}
                  onClick={() => setSourceRetryNonce((n) => n + 1)}
                >
                  <RefreshCw size={13} /> Retry Fast Race
                </button>
              </div>
            )}
          </section>
          )}
        </div>
      </div>

      {/* Lower Details Content (Episodes, Cast, Trailers & Clips, Recommendations) */}
      <div className="content-pad" style={{ paddingTop: 12 }}>
        {isEpisodic && (
          <section style={{ marginBottom: 34 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
              <div className="shelf-title-wrap">
                <h2 className="shelf-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Tv size={18} /> Episodes
                </h2>
                <span className="shelf-underline" />
              </div>
              {seasons.length > 1 && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {seasons.map((s) => (
                    <button
                      key={s}
                      type="button"
                      className={`pill-btn${s === selectedSeason ? ' primary' : ''}`}
                      style={{ padding: '6px 14px', fontSize: 12 }}
                      onClick={() => setSelectedSeason(s)}
                    >
                      Season {s}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(260px, 100%), 1fr))', gap: 14 }}>
              {seasonEpisodes.map((ep) => {
                const isSel = selectedEpisode?.url === ep.url;
                return (
                  <button
                    key={`${ep.season}_${ep.episode}_${ep.url}`}
                    type="button"
                    onClick={() => {
                      setSelectedEpisode(ep);
                      if (ep.streams?.length) {
                        const enrichedEps = ep.streams.map((s) => enrichStreamLanguages(s, item.title));
                        const chosen =
                          selectedLanguage === 'all'
                            ? enrichedEps[0]
                            : enrichedEps.find((s) =>
                                selectedLanguage === 'Dual Audio'
                                  ? s.isDualAudio
                                  : s.languages?.includes(selectedLanguage) || s.isDualAudio,
                              ) || enrichedEps[0];
                        launchStream(chosen, enrichedEps, ep);
                      } else {
                        launchStream(undefined, [], ep);
                      }
                    }}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      textAlign: 'left',
                      padding: 0,
                      borderRadius: 14,
                      overflow: 'hidden',
                      background: 'var(--surface)',
                      border: isSel ? '1px solid var(--primary)' : '1px solid var(--border)',
                      color: 'var(--text)',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ position: 'relative', aspectRatio: '16/9', background: 'var(--surface-2)', width: '100%' }}>
                      {(ep.posterUrl || item.bannerUrl || item.posterUrl) && (
                        <img
                          src={ep.posterUrl || item.bannerUrl || item.posterUrl}
                          alt={ep.name}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          loading="lazy"
                        />
                      )}
                      <span
                        style={{
                          position: 'absolute',
                          left: 10,
                          top: 10,
                          padding: '3px 8px',
                          borderRadius: 999,
                          background: 'rgba(0,0,0,0.75)',
                          color: '#fff',
                          fontSize: 11,
                          fontWeight: 700,
                        }}
                      >
                        S{ep.season} · E{ep.episode}
                      </span>
                    </div>
                    <div style={{ padding: '11px 14px' }}>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>{ep.name}</div>
                      {ep.description && (
                        <div
                          style={{
                            fontSize: 12,
                            color: 'var(--text-muted)',
                            marginTop: 4,
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                          }}
                        >
                          {ep.description}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {item.cast && item.cast.length > 0 && (
          <section style={{ marginBottom: 34 }}>
            <div className="shelf-title-wrap" style={{ marginBottom: 16 }}>
              <h2 className="shelf-title">Cast</h2>
              <span className="shelf-underline" />
            </div>
            <div className="shelf-scroll no-scrollbar">
              {item.cast.map((actor, idx) => (
                <div key={`${actor.name}_${idx}`} style={{ flex: '0 0 112px', textAlign: 'center' }}>
                  <div
                    style={{
                      width: 84,
                      height: 84,
                      margin: '0 auto 8px',
                      borderRadius: '50%',
                      overflow: 'hidden',
                      background: 'var(--surface-2)',
                      border: '1px solid var(--border-strong)',
                      display: 'grid',
                      placeItems: 'center',
                      fontWeight: 700,
                      fontSize: 20,
                    }}
                  >
                    {actor.image && !failedCastImgs[actor.name] ? (
                      <img
                        src={actor.image}
                        alt={actor.name}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        onError={() => setFailedCastImgs((prev) => ({ ...prev, [actor.name]: true }))}
                      />
                    ) : (
                      actor.name.slice(0, 1)
                    )}
                  </div>
                  <div style={{ fontSize: 12.5, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {actor.name}
                  </div>
                  {actor.role && (
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {actor.role}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {item.trailers && item.trailers.length > 0 && (
          <section style={{ marginBottom: 34 }}>
            <div className="shelf-title-wrap" style={{ marginBottom: 16 }}>
              <h2 className="shelf-title">Trailers & Clips</h2>
              <span className="shelf-underline" />
            </div>
            <div className="shelf-scroll no-scrollbar">
              {item.trailers.map((tr, i) => {
                const yt = youtubeId(tr.url);
                return (
                  <button
                    key={`${tr.url}_${i}`}
                    type="button"
                    onClick={() => setTrailerUrl(youtubeEmbedUrl(tr.url))}
                    style={{
                      flex: '0 0 min(260px, 74vw)',
                      padding: 0,
                      borderRadius: 14,
                      overflow: 'hidden',
                      border: '1px solid var(--border)',
                      background: 'var(--surface)',
                      color: 'var(--text)',
                      textAlign: 'left',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ position: 'relative', aspectRatio: '16/9', background: '#111' }}>
                      {yt && (
                        <img
                          src={`https://img.youtube.com/vi/${yt}/hqdefault.jpg`}
                          alt={tr.name}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      )}
                      <div
                        style={{
                          position: 'absolute',
                          inset: 0,
                          display: 'grid',
                          placeItems: 'center',
                          background: 'rgba(0,0,0,0.28)',
                        }}
                      >
                        <div className="glass-circle" style={{ width: 44, height: 44 }}>
                          <Play size={18} fill="#fff" />
                        </div>
                      </div>
                    </div>
                    <div style={{ padding: '10px 12px', fontSize: 13, fontWeight: 600 }}>{tr.name}</div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {(item.director || enrichedInfo.writer || enrichedInfo.languageName || enrichedInfo.country || item.imdbId) && (
          <section style={{ marginBottom: 28 }}>
            <div
              className="settings-card"
              style={{
                padding: '14px 18px',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                gap: 12,
                marginBottom: 0,
              }}
            >
              {item.director && (
                <div>
                  <div style={{ fontSize: 11, color: 'var(--text-subtle)', textTransform: 'uppercase', fontWeight: 700 }}>Director</div>
                  <div style={{ fontSize: 13.5, fontWeight: 600, marginTop: 2 }}>{item.director}</div>
                </div>
              )}
              {enrichedInfo.writer && (
                <div>
                  <div style={{ fontSize: 11, color: 'var(--text-subtle)', textTransform: 'uppercase', fontWeight: 700 }}>Screenplay</div>
                  <div style={{ fontSize: 13.5, fontWeight: 600, marginTop: 2 }}>{enrichedInfo.writer}</div>
                </div>
              )}
              {enrichedInfo.languageName && (
                <div>
                  <div style={{ fontSize: 11, color: 'var(--text-subtle)', textTransform: 'uppercase', fontWeight: 700 }}>Language</div>
                  <div style={{ fontSize: 13.5, fontWeight: 600, marginTop: 2 }}>{enrichedInfo.languageName}</div>
                </div>
              )}
              {enrichedInfo.country && (
                <div>
                  <div style={{ fontSize: 11, color: 'var(--text-subtle)', textTransform: 'uppercase', fontWeight: 700 }}>Country</div>
                  <div style={{ fontSize: 13.5, fontWeight: 600, marginTop: 2 }}>{enrichedInfo.country}</div>
                </div>
              )}
              {item.imdbId && (
                <div>
                  <div style={{ fontSize: 11, color: 'var(--text-subtle)', textTransform: 'uppercase', fontWeight: 700 }}>IMDb ID</div>
                  <div style={{ fontSize: 13.5, fontWeight: 600, marginTop: 2 }}>{item.imdbId}</div>
                </div>
              )}
            </div>
          </section>
        )}

        {item.recommendations && item.recommendations.length > 0 && (
          <MediaRow
            title="More Like This"
            badge={enrichedInfo.languageName || 'IMDb'}
            items={item.recommendations}
            onSelect={(rec) => navigate(`/details/${encodeURIComponent(rec.id)}`, { state: { item: rec } })}
          />
        )}
      </div>

      {trailerUrl && (
        <div className="modal-backdrop" onClick={() => setTrailerUrl(null)}>
          <div className="modal-card" style={{ maxWidth: 880, padding: 14 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
              <button type="button" className="icon-circle" onClick={() => setTrailerUrl(null)}>
                <X size={18} />
              </button>
            </div>
            <iframe
              src={trailerUrl}
              title="Trailer"
              style={{ width: '100%', aspectRatio: '16/9', border: 'none', borderRadius: 14 }}
              allow="autoplay; encrypted-media; fullscreen"
              allowFullScreen
            />
          </div>
        </div>
      )}
    </div>
  );
}
