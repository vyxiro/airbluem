export type MediaType = 'movie' | 'series' | 'anime' | 'livestream';

export interface Episode {
  name: string;
  url: string;
  season: number;
  episode: number;
  description?: string;
  posterUrl?: string;
  airDate?: string;
  headers?: Record<string, string>;
  streams?: StreamSource[];
}

export interface Actor {
  name: string;
  role?: string;
  image?: string;
}

export interface Trailer {
  name: string;
  url: string;
}

export interface SubtitleTrack {
  id?: string;
  url: string;
  rawUrl?: string;
  lang: string;
  label: string;
  provider?: string;
  fileId?: number;
}

export interface StreamSource {
  url: string;
  rawUrl?: string;
  source: string;
  quality?: string;
  description?: string;
  provider?: string;
  providerKey?: string;
  headers?: Record<string, string> | null;
  subtitles?: SubtitleTrack[];
  verified?: boolean;
  latencyMs?: number;
  speedLabel?: string;
  isHls?: boolean;
  languages?: string[];
  isDualAudio?: boolean;
  ecosystem?: 'skystream' | 'nuvio' | 'stremio';
  tier?: 'main' | 'cascade';
}

export interface MediaItem {
  id: string;
  title: string;
  url: string;
  posterUrl: string;
  bannerUrl?: string;
  logoUrl?: string;
  description?: string;
  type: MediaType;
  year?: number;
  score?: number;
  duration?: number;
  status?: string;
  contentRating?: string;
  director?: string;
  tags?: string[];
  cast?: Actor[];
  trailers?: Trailer[];
  episodes?: Episode[];
  recommendations?: MediaItem[];
  streams?: StreamSource[];
  streamTargetUrl?: string;
  headers?: Record<string, string>;
  imdbId?: string;
  tmdbId?: number;
  anilistId?: number;
  sourceOrigin: 'extension' | 'cinemeta' | 'tmdb' | 'anilist' | 'stremio' | 'network';
  extensionPackage?: string;
  addonManifestUrl?: string;
}

export interface WatchHistoryEntry {
  id: string;
  item: MediaItem;
  episodeUrl?: string;
  episodeTitle?: string;
  season?: number;
  episode?: number;
  positionSec: number;
  durationSec: number;
  updatedAt: number;
}

export interface SkipSegment {
  type: 'intro' | 'recap' | 'outro';
  label: string;
  startSec: number;
  endSec: number;
}

export interface ExtensionPlugin {
  packageName: string;
  name: string;
  version: number;
  repositoryId: string;
  sourceUrl: string;
  iconUrl?: string | null;
  description?: string;
  authors?: string[];
  languages?: string[];
  categories?: string[];
  status?: number;
  manifest?: Record<string, unknown>;
  enabled?: boolean;
  builtIn?: boolean;
}

export interface ExtensionRepository {
  name: string;
  url: string;
  description?: string;
  iconUrl?: string | null;
  pluginLists: string[];
}

export interface StremioAddon {
  id: string;
  name: string;
  version: string;
  description?: string;
  manifestUrl: string;
  logo?: string;
  enabled?: boolean;
  builtIn?: boolean;
  types?: string[];
  idPrefixes?: string[];
  resources?: Array<{ name: string; types?: string[] } | string>;
  catalogs?: Array<{ type: string; id: string; name?: string }>;
}

export interface NuvioPlugin {
  id: string;
  name: string;
  version?: string;
  url: string;
  enabled?: boolean;
  supportedTypes?: string[];
  settings?: Record<string, unknown>;
}

export type QualityProfile = 'auto' | 'tv_hq' | 'data_saver';
export type DohProvider = 'cloudflare' | 'google' | 'quad9' | 'adguard' | 'custom';
export type DebridProvider = 'none' | 'realdebrid' | 'alldebrid' | 'torbox' | 'premiumize';

export interface CloudStreamRepo {
  id: string;
  name: string;
  shortcode: string;
  altShortcode?: string;
  url: string;
  description: string;
  languages: string[];
  runtime: 'cs3-native';
  priority: number;
}

export interface AppSettings {
  theme: 'dark';
  defaultHomeScreen: '/home' | '/explore';
  watchHistoryEnabled: boolean;
  titlePosition: 'below' | 'overlay' | 'hidden';
  tmdbApiKey: string;
  openSubtitlesApiKey: string;
  openSubtitlesUsername: string;
  openSubtitlesPassword: string;
  subdlApiKey: string;
  wyzieApiKey?: string;
  preferredSubtitleLang: string;
  preferredAudioLang?: string;
  preferredCatalogLang?: string;
  regionMode?: 'auto' | 'manual';
  preferredRegion?: string;
  preferredStateLang?: string;
  detectedRegion?: string;
  detectedRegionName?: string;
  detectedState?: string;
  qualityProfile?: QualityProfile;
  crispEnhancer?: boolean;
  dohEnabled?: boolean;
  dohProvider?: DohProvider;
  dohCustomUrl?: string;
  debridProvider?: DebridProvider;
  debridApiKey?: string;
  preferDirectPlay?: boolean;
  hasTmdbKey?: boolean;
  hasOpenSubtitlesKey?: boolean;
  hasSubdlKey?: boolean;
  hasWyzieKey?: boolean;
  hasDebridKey?: boolean;
  activeExtensionId: string;
  subtitleFontSize: number;
  subtitleColor: string;
  subtitleBgOpacity: number;
  autoPlayNext: boolean;
  defaultPlaybackSpeed: number;
}

export interface AppState {
  settings: AppSettings;
  bookmarks: MediaItem[];
  history: WatchHistoryEntry[];
  repositories: ExtensionRepository[];
  extensions: ExtensionPlugin[];
  addons: StremioAddon[];
  nuvioRepos: Array<{ name: string; url: string }>;
  nuvioPlugins: NuvioPlugin[];
  cloudstreamRepos?: CloudStreamRepo[];
}
