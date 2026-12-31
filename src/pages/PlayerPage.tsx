import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import Hls from 'hls.js';
import mpegts from 'mpegts.js';
import {
  ArrowLeft,
  Captions,
  FastForward,
  Gauge,
  Languages,
  ListVideo,
  Loader2,
  Lock,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  Ratio,
  RotateCcw,
  RotateCw,
  Unlock,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  addonsApi,
  enrichStreamLanguages,
  godSpeedApi,
  loadLastWatchSession,
  saveLastWatchSession,
  skipApi,
  subtitleApi,
  vlcApi,
} from '../api/client';
import { useApp } from '../context/AppContext';
import { hapticTap, setKeepAwake, setPlayerFullscreenChrome } from '../lib/nativeBridge';
import type { Episode, MediaItem, SkipSegment, StreamSource, SubtitleTrack } from '../types';

interface PlayerRouteState {
  item: MediaItem;
  episode?: Episode;
  stream?: StreamSource;
  autoStart?: boolean;
  allStreams?: StreamSource[];
  preferredLanguage?: string;
  activeAudioIndex?: number;
  resumeSec?: number;
}

type EngineMode = 'hls' | 'mpegts' | 'direct' | 'remux';
type AspectMode = 'contain' | 'cover' | 'cinema' | 'fill';

const ASPECT_LABELS: Record<AspectMode, string> = {
  contain: 'Fit',
  cover: 'Fill / Zoom',
  cinema: '21:9 Cinema',
  fill: 'Stretch',
};

function fmtTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const s = Math.floor(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`
    : `${m}:${String(rem).padStart(2, '0')}`;
}

const LANGUAGE_ALIASES: Record<string, string[]> = {
  hindi: ['hindi', 'hin', 'hi'],
  english: ['english', 'eng', 'en'],
  tamil: ['tamil', 'tam', 'ta'],
  telugu: ['telugu', 'tel', 'te'],
  kannada: ['kannada', 'kan', 'kn'],
  malayalam: ['malayalam', 'mal', 'ml'],
  bengali: ['bengali', 'bangla', 'ben', 'bn'],
  marathi: ['marathi', 'mar', 'mr'],
  punjabi: ['punjabi', 'pan', 'pa'],
  japanese: ['japanese', 'jpn', 'ja', 'jap'],
  korean: ['korean', 'kor', 'ko'],
  spanish: ['spanish', 'spa', 'es', 'latino', 'castellano'],
  french: ['french', 'fra', 'fre', 'fr'],
  german: ['german', 'deu', 'ger', 'de'],
  italian: ['italian', 'ita', 'it'],
  russian: ['russian', 'rus', 'ru'],
  arabic: ['arabic', 'ara', 'ar'],
  chinese: ['chinese', 'zho', 'chi', 'zh', 'mandarin'],
};

function findMatchingAudioTrack<T extends { index: number; title: string; lang: string }>(
  tracks: T[],
  targetLang?: string,
): T | undefined {
  if (!targetLang || targetLang === 'all' || targetLang === 'Dual Audio') return undefined;
  const key = targetLang.toLowerCase();
  const aliases = LANGUAGE_ALIASES[key] || [key, key.slice(0, 3), key.slice(0, 2)];
  return tracks.find((t) => {
    const titleL = (t.title || '').toLowerCase();
    const langL = (t.lang || '').toLowerCase();
    return aliases.some(
      (a) =>
        langL === a ||
        langL.startsWith(`${a}-`) ||
        langL.startsWith(`${a}_`) ||
        titleL.includes(a),
    );
  });
}

function extractCanonicalLanguage(title?: string, langCode?: string): string {
  const titleL = (title || '').toLowerCase();
  const langL = (langCode || '').toLowerCase();
  for (const [key, aliases] of Object.entries(LANGUAGE_ALIASES)) {
    if (
      aliases.some(
        (a) =>
          langL === a ||
          langL.startsWith(`${a}-`) ||
          langL.startsWith(`${a}_`) ||
          titleL.includes(a),
      )
    ) {
      return key.charAt(0).toUpperCase() + key.slice(1);
    }
  }
  return '';
}

function getEngineLabel(mode: EngineMode): string {
  switch (mode) {
    case 'hls':
      return 'Adaptive HD';
    case 'mpegts':
      return 'Live Stream';
    case 'remux':
      return 'Compatibility Mode';
    default:
      return 'Direct Stream';
  }
}

export function PlayerPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const rawRouteState = location.state as PlayerRouteState | null;
  const fallbackSessionRef = useRef(rawRouteState?.item ? null : loadLastWatchSession());
  const savedFallback = fallbackSessionRef.current;
  const fallbackExpired = Boolean(savedFallback && Date.now() - savedFallback.savedAt > 6 * 3600 * 1000);
  const effectiveState: PlayerRouteState | null =
    rawRouteState?.item
      ? rawRouteState
      : savedFallback && !fallbackExpired
        ? savedFallback
        : null;
  const { state, recordWatchProgress, updateSettings, notify } = useApp();

  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const mpegtsRef = useRef<mpegts.Player | null>(null);
  const vlcSessionIdRef = useRef<string | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioGainRef = useRef<GainNode | null>(null);
  const audioSourceConnectedRef = useRef(false);

  const hideTimerRef = useRef<number | null>(null);
  const osdTimerRef = useRef<number | null>(null);
  const stallTimerRef = useRef<number | null>(null);
  const lastTapRef = useRef<{ time: number; side: 'left' | 'right' | 'center' }>({ time: 0, side: 'center' });
  const failedUrlsRef = useRef<Set<string>>(new Set());
  const nextEpWarmedRef = useRef<string>('');
  const remuxOffsetRef = useRef<number>(0);
  const [remuxOffsetSec, setRemuxOffsetSec] = useState<number>(0);
  const setRemuxOffsetBoth = (val: number) => {
    const clean = Math.max(0, Number(val) || 0);
    remuxOffsetRef.current = clean;
    setRemuxOffsetSec(clean);
  };
  const switchResumeSecRef = useRef<number | null>(null);
  const lastSeekAtRef = useRef<number>(0);

  const [activeStream, setActiveStream] = useState<StreamSource | null>(effectiveState?.stream || null);
  const [liveRaceStreams, setLiveRaceStreams] = useState<StreamSource[]>(effectiveState?.allStreams || []);
  const [raceStatus, setRaceStatus] = useState<'idle' | 'racing' | 'done'>('idle');
  const [raceRetryNonce, setRaceRetryNonce] = useState(0);
  const [episodeStreams, setEpisodeStreams] = useState<StreamSource[] | null>(null);
  const [activeEpisode, setActiveEpisode] = useState<Episode | undefined>(effectiveState?.episode);
  const qualityProfile = state?.settings.qualityProfile || 'auto';
  const preferDirectPlay = Boolean(state?.settings.preferDirectPlay);
  const [restartHintDismissed, setRestartHintDismissed] = useState(false);
  const [engineMode, setEngineMode] = useState<EngineMode>('direct');
  const [buffering, setBuffering] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volumeGain, setVolumeGain] = useState(1); // 0 .. 2 (200% VLC boost!)
  const [aspectMode, setAspectMode] = useState<AspectMode>('contain');
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [hudVisible, setHudVisible] = useState(true);
  const [isLocked, setIsLocked] = useState(false);
  const [unlockHint, setUnlockHint] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPiP, setIsPiP] = useState(false);
  const [speed, setSpeed] = useState(state?.settings.defaultPlaybackSpeed || 1);
  const unlockTimerRef = useRef<number | null>(null);

  const [hlsLevels, setHlsLevels] = useState<Array<{ index: number; label: string }>>([]);
  const [activeLevel, setActiveLevel] = useState(-1);
  const [subtitles, setSubtitles] = useState<SubtitleTrack[]>([]);
  const [subsLoading, setSubsLoading] = useState(false);
  const [subRetryNonce, setSubRetryNonce] = useState(0);
  const [activeSubIdx, setActiveSubIdx] = useState<number>(-1);
  const [subOffsetSec, setSubOffsetSec] = useState<number>(0);
  const selectedSubUrlRef = useRef<string>('');
  const [realVideoSize, setRealVideoSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [realBitrateMbps, setRealBitrateMbps] = useState<number>(0);
  const [showMoreQuality, setShowMoreQuality] = useState(false);
  const autoUpgradedStreamRef = useRef<string>('');
  const [skipSegments, setSkipSegments] = useState<SkipSegment[]>([]);

  // Silent hardware + network auto-detection (zero manual toggles needed on TV, Phone, or Web!)
  const isLowEndDevice = useMemo(() => {
    try {
      const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory;
      const cores = navigator.hardwareConcurrency || 8;
      const ua = navigator.userAgent || '';
      const isTv = /Android TV|SmartTV|SMART-TV|Tizen|Web0S|FireTV|AFT|BRAVIA|MiTV|Leanback|CrKey/i.test(ua);
      const effType = (navigator as unknown as { connection?: { effectiveType?: string } }).connection?.effectiveType || '';
      const slowNet = /^(slow-2g|2g|3g)$/i.test(effType);
      return Boolean((mem && mem <= 2) || cores <= 4 || isTv || slowNet);
    } catch {
      return false;
    }
  }, []);

  // Automatically pick crispest universal GPU clarity class based on real decoded resolution + bitrate
  const autoSharpClass = useMemo(() => {
    const claimsHd = /1080p|2160p|4k/i.test(`${activeStream?.quality || ''} ${activeStream?.source || ''}`);
    const isBlurryOrFake =
      (realVideoSize.h > 0 && realVideoSize.h < 580) ||
      (claimsHd && realBitrateMbps > 0 && realBitrateMbps < 1.35);
    if (isBlurryOrFake) return 'sharp-ultra';
    if (realVideoSize.h >= 580 && realVideoSize.h < 980) return 'sharp-og';
    if (isLowEndDevice) return 'sharp-og';
    return 'sharp-cinema';
  }, [realVideoSize.h, realBitrateMbps, activeStream?.quality, activeStream?.source, isLowEndDevice]);

  const [audioTracks, setAudioTracks] = useState<Array<{ index: number; codec: string; lang: string; title: string }>>([]);
  const [audioProbeStatus, setAudioProbeStatus] = useState<'idle' | 'scanning' | 'done' | 'error'>('idle');
  const [activeAudioIndex, setActiveAudioIndex] = useState(effectiveState?.activeAudioIndex ?? 0);
  const [hlsAudioTracks, setHlsAudioTracks] = useState<Array<{ index: number; title: string; lang: string }>>([]);
  const [activeHlsAudioIndex, setActiveHlsAudioIndex] = useState(0);
  const [selectedPreferredLang, setSelectedPreferredLang] = useState<string>(
    effectiveState?.preferredLanguage ||
      (state?.settings.preferredAudioLang && state.settings.preferredAudioLang !== 'Original'
        ? state.settings.preferredAudioLang
        : ''),
  );
  const selectedPreferredLangRef = useRef(selectedPreferredLang);
  selectedPreferredLangRef.current = selectedPreferredLang;
  const manualAudioOverrideRef = useRef(false);
  const prevStreamUrlRef = useRef(activeStream?.url || '');
  const [codecSummary, setCodecSummary] = useState<{ video?: string; audio?: string; res?: string }>({});
  const [showStats, setShowStats] = useState(false);
  const [osdText, setOsdText] = useState<string | null>(null);
  const [drawer, setDrawer] = useState<'none' | 'audioSubs' | 'quality' | 'episodes'>('none');
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [remuxTrigger, setRemuxTrigger] = useState<{ startSec: number; forceTranscode: boolean; nonce: number } | null>(
    effectiveState?.activeAudioIndex && effectiveState.activeAudioIndex > 0
      ? { startSec: Math.floor(effectiveState?.resumeSec || 0), forceTranscode: false, nonce: Date.now() }
      : null,
  );

  const item = effectiveState?.item;
  const allStreams = useMemo(() => {
    const raw =
      episodeStreams ||
      (liveRaceStreams.length > 0 ? liveRaceStreams : null) ||
      effectiveState?.allStreams ||
      (activeStream ? [activeStream] : []);
    const merged = activeStream && !raw.some((s) => s.url === activeStream.url) ? [activeStream, ...raw] : raw;
    const seen = new Set<string>();
    const deduped: StreamSource[] = [];
    for (const s of merged) {
      const key = s.rawUrl || s.url;
      if (!key || seen.has(key)) continue;
      seen.add(key);
      deduped.push(enrichStreamLanguages(s, item?.title));
    }
    return deduped;
  }, [episodeStreams, liveRaceStreams, effectiveState?.allStreams, activeStream, item?.title]);

  const activeStreamEnriched = useMemo(
    () => (activeStream ? enrichStreamLanguages(activeStream, item?.title) : null),
    [activeStream, item?.title],
  );

  const languageOptions = useMemo(() => {
    const map = new Map<string, StreamSource>();
    const pickBetter = (prev: StreamSource | undefined, next: StreamSource, lang: string) => {
      if (!prev) return next;
      const prevPure = !prev.isDualAudio && prev.languages?.[0] === lang;
      const nextPure = !next.isDualAudio && next.languages?.[0] === lang;
      if (nextPure && !prevPure) return next;
      return prev;
    };
    for (const s of allStreams) {
      if (s.isDualAudio && !map.has('Dual Audio')) map.set('Dual Audio', s);
      for (const l of s.languages || []) {
        map.set(l, pickBetter(map.get(l), s, l));
      }
    }
    const entries = Array.from(map.entries()).map(([lang, bestStream]) => ({ lang, bestStream }));
    const specificCount = entries.filter((e) => e.lang !== 'Dual Audio').length;
    const hasDistinctMirror = activeStream ? entries.some((e) => e.bestStream.url !== activeStream.url) : false;
    const hasEmbeddedMulti = hlsAudioTracks.length > 1 || audioTracks.length > 1;
    // Never show fake language options when the probed stream only has 1 track and no distinct language mirrors exist
    if (audioTracks.length === 1 && !hasEmbeddedMulti && !hasDistinctMirror) {
      return [];
    }
    if (!hasEmbeddedMulti && !hasDistinctMirror && specificCount < 2) {
      return [];
    }
    return entries;
  }, [allStreams, activeStream, hlsAudioTracks.length, audioTracks.length]);

  const activeAudioDisplay = useMemo(() => {
    if (hlsAudioTracks.length > 1) {
      const t = hlsAudioTracks.find((x) => x.index === activeHlsAudioIndex)?.title || `Audio (${hlsAudioTracks.length})`;
      return t.replace(/\s*\([^)]*\)$/, '').trim();
    }
    if (audioTracks.length > 1) {
      const t = audioTracks.find((x) => x.index === activeAudioIndex)?.title || `Audio (${audioTracks.length})`;
      return t.replace(/\s*\([^)]*\)$/, '').trim();
    }
    if (selectedPreferredLang && selectedPreferredLang !== 'all' && languageOptions.length > 0) {
      return selectedPreferredLang;
    }
    if (activeStreamEnriched?.languages?.length === 1 && !activeStreamEnriched.isDualAudio) {
      return activeStreamEnriched.languages[0];
    }
    return 'Language';
  }, [hlsAudioTracks, activeHlsAudioIndex, audioTracks, activeAudioIndex, selectedPreferredLang, languageOptions.length, activeStreamEnriched]);

  const switchToStream = (nextStream: StreamSource, osdMsg?: string) => {
    const cur = Math.floor(currentTime);
    if (cur > 3) switchResumeSecRef.current = cur;
    setRemuxOffsetBoth(0);
    setPlayerError(null);
    setBuffering(true);
    setRemuxTrigger(null);
    setActiveStream(nextStream);
    if (osdMsg) showOsd(osdMsg);
  };

  const switchHlsAudioImmediately = (idx: number, label: string) => {
    manualAudioOverrideRef.current = true;
    if (hlsRef.current) {
      hlsRef.current.audioTrack = idx;
      setActiveHlsAudioIndex(idx);
      const v = videoRef.current;
      if (v && v.readyState >= 2 && v.currentTime > 0.3) {
        // Flush any pre-buffered audio frames cleanly so the newly selected track plays right away
        const t = v.currentTime;
        window.setTimeout(() => {
          if (videoRef.current) videoRef.current.currentTime = Math.max(0, t - 0.02);
        }, 90);
      }
      showOsd(`Audio: ${label}`);
      return;
    }
    if (videoRef.current) {
      const nativeTracks = (videoRef.current as unknown as {
        audioTracks?: ArrayLike<{ enabled: boolean }>;
      }).audioTracks;
      if (nativeTracks) {
        for (let i = 0; i < nativeTracks.length; i++) {
          nativeTracks[i].enabled = i === idx;
        }
      }
      setActiveHlsAudioIndex(idx);
      showOsd(`Audio: ${label}`);
    }
  };

  const applyLanguageSelection = async (lang: string, persistDefault = false) => {
    const clean = lang === 'Original' ? '' : lang;
    setSelectedPreferredLang(clean);
    selectedPreferredLangRef.current = clean;
    if (persistDefault) {
      void updateSettings({ preferredAudioLang: lang || 'Original' });
    }
    if (!clean) {
      showOsd('Default Audio: Original');
      return;
    }

    // 1. Embedded HLS track match
    if (hlsAudioTracks.length > 1) {
      const match = findMatchingAudioTrack(hlsAudioTracks, clean);
      if (match) {
        switchHlsAudioImmediately(match.index, match.title || clean);
        setDrawer('none');
        return;
      }
    }

    // 2. Embedded container audio tracks match (MP4/MKV)
    if (audioTracks.length > 1) {
      const match = findMatchingAudioTrack(audioTracks, clean);
      if (match) {
        manualAudioOverrideRef.current = true;
        if (match.index !== activeAudioIndex || engineMode !== 'remux') {
          setActiveAudioIndex(match.index);
          setRemuxTrigger({ startSec: Math.floor(currentTime), forceTranscode: false, nonce: Date.now() });
        }
        showOsd(`Audio: ${match.title || clean}`);
        setDrawer('none');
        return;
      }
    }

    // 3. Switch to an alternate-language stream mirror if active stream doesn't carry that language
    const pureMirror = allStreams.find(
      (s) => !s.isDualAudio && s.languages?.includes(clean) && !failedUrlsRef.current.has(s.url),
    );
    const anyMirror = allStreams.find((s) => s.languages?.includes(clean) && !failedUrlsRef.current.has(s.url));
    const bestMirror = pureMirror || anyMirror;
    if (bestMirror && activeStream && bestMirror.url !== activeStream.url) {
      manualAudioOverrideRef.current = false;
      switchToStream(bestMirror, `Audio: ${clean}`);
      setDrawer('none');
      return;
    }

    // 4. Probe current direct stream on demand if ffprobe tracks weren't scanned yet
    if (activeStream && audioTracks.length === 0) {
      try {
        const probe = await vlcApi.inspect(activeStream.rawUrl || activeStream.url, activeStream.headers || null);
        const tracks = probe.audioTracks || [];
        if (tracks.length > 0) setAudioTracks(tracks);
        const matched = findMatchingAudioTrack(tracks, clean);
        if (matched && tracks.length > 1) {
          manualAudioOverrideRef.current = true;
          setActiveAudioIndex(matched.index);
          setRemuxTrigger({ startSec: Math.floor(currentTime), forceTranscode: false, nonce: Date.now() });
          showOsd(`Audio: ${matched.title || clean}`);
          setDrawer('none');
          return;
        }
      } catch {
        // ignore probe error
      }
    }

    showOsd(persistDefault ? `Default Audio: ${lang}` : `${clean} not in this source`);
  };

  const showOsd = (msg: string) => {
    setOsdText(msg);
    if (osdTimerRef.current) window.clearTimeout(osdTimerRef.current);
    osdTimerRef.current = window.setTimeout(() => setOsdText(null), 1600);
  };

  const clearStallTimer = () => {
    if (stallTimerRef.current) {
      window.clearTimeout(stallTimerRef.current);
      stallTimerRef.current = null;
    }
  };

  const destroyInstances = () => {
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
    if (mpegtsRef.current) {
      try {
        mpegtsRef.current.pause();
        mpegtsRef.current.unload();
        mpegtsRef.current.detachMediaElement();
        mpegtsRef.current.destroy();
      } catch {
        // ignore mpegts teardown errors
      }
      mpegtsRef.current = null;
    }
    if (vlcSessionIdRef.current) {
      void vlcApi.closeSession(vlcSessionIdRef.current);
      vlcSessionIdRef.current = null;
    }
  };

  const ensureAudioGainBoost = (gainVal: number) => {
    const video = videoRef.current;
    if (!video) return;
    if (gainVal <= 1) {
      video.volume = Math.max(0, gainVal);
      if (audioGainRef.current) audioGainRef.current.gain.value = 1;
      return;
    }
    video.volume = 1;
    try {
      if (!audioSourceConnectedRef.current) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const srcNode = ctx.createMediaElementSource(video);
        const gainNode = ctx.createGain();
        srcNode.connect(gainNode);
        gainNode.connect(ctx.destination);
        audioCtxRef.current = ctx;
        audioGainRef.current = gainNode;
        audioSourceConnectedRef.current = true;
      }
      if (audioCtxRef.current?.state === 'suspended') {
        void audioCtxRef.current.resume().catch(() => {});
      }
      if (audioGainRef.current) {
        audioGainRef.current.gain.value = gainVal;
      }
    } catch {
      // Fall back gracefully if CORS restricts Web Audio gain
    }
  };

  const applyVolumeGain = (val: number) => {
    const clamped = Math.max(0, Math.min(2, Math.round(val * 20) / 20));
    setVolumeGain(clamped);
    if (videoRef.current) {
      videoRef.current.muted = clamped === 0;
    }
    setMuted(clamped === 0);
    ensureAudioGainBoost(clamped);
    showOsd(clamped === 0 ? 'Muted' : `Volume ${Math.round(clamped * 100)}%${clamped > 1 ? ' (Boost)' : ''}`);
  };

  const tryFailoverOrRemux = (_reason: string) => {
    clearStallTimer();
    if (!activeStream) return false;
    // CRITICAL: preserve exact playback position so failover/skip NEVER jumps back to 0:00!
    const livePos = Math.floor(remuxOffsetRef.current + (videoRef.current?.currentTime || 0));
    const savedPos = livePos > 3 ? livePos : Math.floor(currentTime || effectiveState?.resumeSec || 0);
    if (savedPos > 2) switchResumeSecRef.current = savedPos;

    failedUrlsRef.current.add(activeStream.url);
    const nextBackup = allStreams.find((s) => s.url && !failedUrlsRef.current.has(s.url));
    // Prefer switching instantly to another clean H.264/HLS mirror before heavy FFmpeg remux
    if (nextBackup) {
      godSpeedApi.prewarm({ url: nextBackup.url, headers: nextBackup.headers });
      setRemuxOffsetBoth(0);
      setRemuxTrigger(null);
      setActiveStream(nextBackup);
      return true;
    }
    // Last resort: try Compatibility Mode (FFmpeg live remux) if all direct backups failed
    if (engineMode === 'direct' && !remuxTrigger) {
      showOsd('Switching to compatibility mode...');
      setRemuxTrigger({ startSec: savedPos, forceTranscode: false, nonce: Date.now() });
      return true;
    }
    return false;
  };

  const wakeHud = () => {
    if (isLocked) {
      setUnlockHint(true);
      if (unlockTimerRef.current) window.clearTimeout(unlockTimerRef.current);
      unlockTimerRef.current = window.setTimeout(() => setUnlockHint(false), 2400);
      return;
    }
    setHudVisible(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      if (drawer === 'none' && playing) setHudVisible(false);
    }, 2800);
  };

  // Automatically hide controls smoothly after 2.8s whenever playing cleanly
  useEffect(() => {
    if (playing && hudVisible && drawer === 'none' && !playerError && !isLocked) {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = window.setTimeout(() => {
        setHudVisible(false);
      }, 2800);
    }
    return () => {
      if (hideTimerRef.current) {
        window.clearTimeout(hideTimerRef.current);
      }
    };
  }, [playing, hudVisible, drawer, playerError, isLocked]);

  // Keep iPhone/Android/Web screen awake while playing video; allow sleep when paused or leaving /watch!
  useEffect(() => {
    void setKeepAwake(playing);
    return () => {
      void setKeepAwake(false);
    };
  }, [playing]);

  // Ensure native status bar & orientation cleanly restore when leaving /watch
  useEffect(() => {
    return () => {
      void setPlayerFullscreenChrome(false);
    };
  }, []);

  // Sync fullscreen state & unlock screen orientation cleanly when leaving fullscreen (Android/iOS/Desktop)
  useEffect(() => {
    const onFsChange = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      void setPlayerFullscreenChrome(fs);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    const nextUrl = activeStream?.url || '';
    if (prevStreamUrlRef.current === nextUrl) return;
    prevStreamUrlRef.current = nextUrl;
    setAudioTracks([]);
    setAudioProbeStatus('idle');
    setHlsAudioTracks([]);
    setActiveAudioIndex(0);
    setActiveHlsAudioIndex(0);
  }, [activeStream?.url]);

  // Instant-play God-Speed race: when entering /watch directly (from Search Fast Play, Hero Play Now,
  // or Details Play before streams finish), lock onto the #1 zero-buffer stream immediately AND keep
  // filling backup qualities/mirrors/languages into the in-player Audio & Quality drawers in the background!
  useEffect(() => {
    if (!item || !state) return;
    if (episodeStreams && episodeStreams.length > 0) return;
    const alreadyHasRichPool = Boolean(effectiveState?.stream && (effectiveState?.allStreams?.length || 0) >= 4);
    if (alreadyHasRichPool && raceRetryNonce === 0) return;

    let cancelled = false;
    setRaceStatus('racing');
    const ep = activeEpisode;
    const unsub = godSpeedApi.subscribeLiveStreams(
      {
        title: item.title,
        imdbId: item.imdbId,
        tmdbId: item.tmdbId,
        type: ep ? item.type : 'movie',
        season: ep?.season,
        episode: ep?.episode,
        description: item.description,
        qualityProfile,
      },
      {
        onStreams: (incoming) => {
          if (cancelled || !incoming.length) return;
          const enriched = incoming.map((s) => enrichStreamLanguages(s, item.title));
          setLiveRaceStreams(enriched);
          setActiveStream((prev) => {
            if (prev) return prev;
            const pref = selectedPreferredLangRef.current;
            const best =
              pref && pref !== 'all'
                ? enriched.find((s) => s.languages?.includes(pref) || s.isDualAudio) || enriched[0]
                : enriched[0];
            return best || null;
          });
        },
        onDone: () => {
          if (!cancelled) setRaceStatus('done');
        },
        onError: () => {
          if (!cancelled) setRaceStatus('done');
        },
      },
    );

    return () => {
      cancelled = true;
      unsub();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id, activeEpisode?.url, Boolean(state), raceRetryNonce]);

  // Automatically inspect embedded audio tracks if user opens Audio & Subs drawer while tracks weren't probed yet
  useEffect(() => {
    if (drawer !== 'audioSubs' || !activeStream?.url) return;
    if (hlsAudioTracks.length > 1 || audioTracks.length > 0 || audioProbeStatus === 'scanning') return;
    let cancelled = false;
    setAudioProbeStatus('scanning');
    void vlcApi
      .inspect(activeStream.rawUrl || activeStream.url, activeStream.headers || null)
      .then((probe) => {
        if (cancelled) return;
        if (probe.audioTracks?.length) setAudioTracks(probe.audioTracks);
        setAudioProbeStatus('done');
      })
      .catch(() => {
        if (!cancelled) setAudioProbeStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [drawer, activeStream?.url, activeStream?.rawUrl, activeStream?.headers, hlsAudioTracks.length, audioTracks.length, audioProbeStatus]);

  // Load media cleanly via optimal VLC Web Engine (HLS Worker / MPEG-TS MSE / Parallel Direct / VLC FFmpeg Remux)
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !activeStream?.url) return;

    let cancelled = false;
    setPlayerError(null);
    setBuffering(true);
    setHlsLevels([]);
    setActiveLevel(-1);
    clearStallTimer();
    destroyInstances();

    const rawOrProxy = activeStream.url;
    const rawUrl = activeStream.rawUrl || rawOrProxy;
    const canTryDirect =
      preferDirectPlay &&
      !activeStream.headers &&
      /^https:\/\//i.test(rawUrl) &&
      !failedUrlsRef.current.has(`direct:${rawUrl}`);
    const playbackUrl = canTryDirect ? rawUrl : rawOrProxy;
    const looksLikeHls = /\.m3u8(\?|$)/i.test(playbackUrl) || /\.m3u8(\?|$)/i.test(rawUrl) || playbackUrl.includes('/api/inline-m3u8/');
    const looksLikeTsOrFlv = /\.(ts|flv)(\?|$)/i.test(rawUrl);
    const looksLikeMkvOrAvi = /\.(mkv|avi|wmv)(\?|$)/i.test(rawUrl);

    // Pre-warm #2 backup mirror in RAM silently for instant failover
    const backup = allStreams.find((s) => s.url && s.url !== rawOrProxy && !failedUrlsRef.current.has(s.url));
    if (backup) godSpeedApi.prewarm({ url: backup.url, headers: backup.headers });

    const startPlayWithHls = (playlistUrl: string, resumeAtSec: number, isRemux: boolean) => {
      if (cancelled) return;
      if (!Hls.isSupported()) {
        video.src = playlistUrl;
        video.onloadedmetadata = () => {
          setBuffering(false);
          // Support native Safari / iOS audioTracks on HLS master playlists
          const nativeTracks = (video as unknown as {
            audioTracks?: ArrayLike<{ enabled: boolean; label?: string; language?: string }>;
          }).audioTracks;
          if (nativeTracks && nativeTracks.length > 0) {
            const list: Array<{ index: number; title: string; lang: string }> = [];
            let activeIdx = 0;
            for (let i = 0; i < nativeTracks.length; i++) {
              const t = nativeTracks[i];
              if (t.enabled) activeIdx = i;
              list.push({
                index: i,
                title: t.label || t.language || `Audio Track ${i + 1}`,
                lang: t.language || 'und',
              });
            }
            setHlsAudioTracks(list);
            const prefLang = selectedPreferredLangRef.current;
            if (!manualAudioOverrideRef.current && prefLang && list.length > 1) {
              const match = findMatchingAudioTrack(list, prefLang);
              if (match) {
                for (let i = 0; i < nativeTracks.length; i++) {
                  nativeTracks[i].enabled = i === match.index;
                }
                activeIdx = match.index;
              }
            }
            setActiveHlsAudioIndex(activeIdx);
          }
          if (!isRemux && resumeAtSec > 2 && (!video.duration || video.duration > resumeAtSec + 4)) {
            video.currentTime = resumeAtSec;
          }
          switchResumeSecRef.current = null;
          video.playbackRate = speed;
          void video.play().catch(() => {});
        };
        return;
      }

      setEngineMode(isRemux ? 'remux' : 'hls');
      setHlsAudioTracks([]);
      const isTvHq = qualityProfile === 'tv_hq';
      const isLowEnd = qualityProfile === 'data_saver';
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        startFragPrefetch: true,
        testBandwidth: true,
        capLevelToPlayerSize: false,
        maxBufferHole: 0.5,
        nudgeOffset: 0.2,
        nudgeMaxRetry: 5,
        maxBufferLength: isLowEnd ? 22 : isTvHq ? 90 : 50,
        maxMaxBufferLength: isLowEnd ? 45 : isTvHq ? 180 : 120,
        backBufferLength: isLowEnd ? 10 : 30,
        abrEwmaDefaultEstimate: isTvHq ? 30_000_000 : isLowEnd ? 4_500_000 : 18_000_000,
        abrBandWidthFactor: 0.85,
        fragLoadingMaxRetry: 6,
        fragLoadingTimeOut: 14000,
        fragLoadingRetryDelay: 200,
        manifestLoadingMaxRetry: 4,
        manifestLoadingTimeOut: 8500,
        levelLoadingMaxRetry: 4,
      });
      hlsRef.current = hls;
      const syncHlsAudio = () => {
        const list = (hls.audioTracks || []).map((t, i) => ({
          index: i,
          title: t.name || t.lang || `Audio Track ${i + 1}`,
          lang: t.lang || 'und',
        }));
        setHlsAudioTracks(list);
        const prefLang = selectedPreferredLangRef.current;
        if (!manualAudioOverrideRef.current && prefLang && list.length > 1) {
          const match = findMatchingAudioTrack(list, prefLang);
          if (match && hls.audioTrack !== match.index) {
            hls.audioTrack = match.index;
            setActiveHlsAudioIndex(match.index);
            return;
          }
        }
        setActiveHlsAudioIndex(hls.audioTrack >= 0 ? hls.audioTrack : 0);
      };
      hls.loadSource(playlistUrl);
      hls.attachMedia(video);
      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => {
        if (!cancelled) syncHlsAudio();
      });
      hls.on(Hls.Events.AUDIO_TRACK_SWITCHED, (_, data) => {
        if (!cancelled) setActiveHlsAudioIndex(data.id);
      });
      hls.on(Hls.Events.LEVEL_SWITCHED, (_, data) => {
        if (cancelled) return;
        const lvl = hls.levels?.[data.level];
        if (lvl?.bitrate) setRealBitrateMbps(Math.round((lvl.bitrate / 1_000_000) * 10) / 10);
      });
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (cancelled) return;
        syncHlsAudio();
        const levels = hls.levels.map((lvl, idx) => ({
          index: idx,
          label: lvl.height ? `${lvl.height}p` : `${Math.round(lvl.bitrate / 1000)} kbps`,
        }));
        setHlsLevels(levels);
        if (hls.levels.length > 0) {
          // Pick sharpest bitrate rung at each tier so playback starts razor-sharp from frame 1 (never blurry 240p/360p!)
          const pickBestIdx = (maxH: number) => {
            let best = 0;
            for (let i = 1; i < hls.levels.length; i++) {
              const cur = hls.levels[i];
              const prev = hls.levels[best];
              const ch = cur.height || 0;
              const ph = prev.height || 0;
              if (ch > maxH) continue;
              if (ph > maxH || ch > ph || (ch === ph && (cur.bitrate || 0) > (prev.bitrate || 0))) {
                best = i;
              }
            }
            return best;
          };
          if (qualityProfile === 'tv_hq') {
            const bestIdx = pickBestIdx(4320);
            hls.startLevel = bestIdx;
            hls.nextLevel = bestIdx;
            hls.currentLevel = bestIdx;
            setActiveLevel(bestIdx);
          } else if (qualityProfile === 'data_saver') {
            const bestIdx = pickBestIdx(720);
            hls.autoLevelCapping = bestIdx;
            hls.startLevel = bestIdx;
            hls.nextLevel = bestIdx;
          } else {
            // Default Auto mode (Website + Phone + TV): start at crispest 1080p (or best <= 1080p) highest bitrate!
            const bestIdx = pickBestIdx(1080);
            hls.startLevel = bestIdx;
            hls.nextLevel = bestIdx;
            hls.loadLevel = bestIdx;
          }
        }
        if (levels[0] && !codecSummary.res) {
          setCodecSummary((prev) => ({ ...prev, res: levels[levels.length - 1]?.label }));
        }
        clearStallTimer();
        setBuffering(false);
        if (!isRemux && resumeAtSec > 2 && (!video.duration || video.duration > resumeAtSec + 4)) {
          video.currentTime = resumeAtSec;
        }
        switchResumeSecRef.current = null;
        video.playbackRate = speed;
        void video.play().catch(() => {});
      });
      let mediaRecoveryTried = false;
      let netRecoveryTried = false;
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (cancelled) return;
        if (!data.fatal) {
          if (data.details === Hls.ErrorDetails.BUFFER_STALLED_ERROR) {
            hls.startLoad();
          }
          return;
        }
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !mediaRecoveryTried) {
          mediaRecoveryTried = true;
          hls.recoverMediaError();
          return;
        }
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR && !netRecoveryTried) {
          netRecoveryTried = true;
          hls.startLoad();
          return;
        }
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR && !playlistUrl.startsWith('/api/')) {
          const proxied = `/api/proxy?url=${encodeURIComponent(rawUrl)}`;
          setActiveStream({ ...activeStream, url: proxied });
        } else if (!tryFailoverOrRemux(`HLS error (${data.details})`)) {
          setPlayerError(`Playback error (${data.details}). Try switching stream source.`);
        }
      });
    };

    const boot = async () => {
      // Path A: Explicit VLC FFmpeg Live Remux (triggered manually, via scrub-seek, or on MKV/AC3)
      if (remuxTrigger) {
        try {
          setEngineMode('remux');
          const res = await vlcApi.startRemux({
            url: rawOrProxy,
            headers: activeStream.headers || null,
            startSec: remuxTrigger.startSec,
            forceTranscode: remuxTrigger.forceTranscode,
            audioIndex: activeAudioIndex,
            qualityProfile,
          });
          if (cancelled) {
            void vlcApi.closeSession(res.sessionId);
            return;
          }
          vlcSessionIdRef.current = res.sessionId;
          setRemuxOffsetBoth(res.startSec || 0);
          if (res.durationSec > 0) setDuration(res.durationSec);
          if (res.audioTracks?.length) {
            setAudioTracks(res.audioTracks);
            const prefLang = selectedPreferredLangRef.current;
            if (!manualAudioOverrideRef.current && prefLang && res.audioTracks.length > 1) {
              const matchedTrack = findMatchingAudioTrack(res.audioTracks, prefLang);
              if (matchedTrack && matchedTrack.index !== activeAudioIndex) {
                setActiveAudioIndex(matchedTrack.index);
                setRemuxTrigger({
                  startSec: Math.floor(res.startSec || 0),
                  forceTranscode: false,
                  nonce: Date.now(),
                });
                return;
              }
            }
          }
          setCodecSummary({
            video: res.videoCodec,
            audio: res.audioCodec,
            res: res.height ? `${res.height}p` : undefined,
          });
          startPlayWithHls(res.playlistUrl, 0, true);
          return;
        } catch (err) {
          if (!tryFailoverOrRemux((err as Error).message || 'Compatibility playback unavailable')) {
            setBuffering(false);
            setPlayerError(`Playback compatibility error: ${(err as Error).message}`);
          }
          return;
        }
      }

      // Path B: Adaptive HLS (.m3u8)
      const desiredResume = switchResumeSecRef.current ?? (effectiveState?.resumeSec || 0);
      if (looksLikeHls) {
        setRemuxOffsetBoth(0);
        startPlayWithHls(playbackUrl, desiredResume, false);
        // Inspect muxed TS segments in background (essential for hls_mps multi-audio playlists without #EXT-X-MEDIA tags!)
        setAudioProbeStatus('scanning');
        void vlcApi
          .inspect(rawOrProxy, activeStream.headers)
          .then((probe) => {
            if (cancelled) return;
            if (probe.durationSec && !duration) setDuration(probe.durationSec);
            if (probe.audioTracks?.length) {
              setAudioTracks(probe.audioTracks);
              setAudioProbeStatus('done');
              const prefLang = selectedPreferredLangRef.current;
              if (!manualAudioOverrideRef.current && prefLang && probe.audioTracks.length > 1) {
                const matchedTrack = findMatchingAudioTrack(probe.audioTracks, prefLang);
                if (matchedTrack && matchedTrack.index !== activeAudioIndex) {
                  setActiveAudioIndex(matchedTrack.index);
                  setRemuxTrigger({
                    startSec: Math.floor(videoRef.current?.currentTime || desiredResume || 0),
                    forceTranscode: false,
                    nonce: Date.now(),
                  });
                  showOsd(`Audio: ${matchedTrack.title}`);
                  return;
                }
              }
            } else {
              setAudioProbeStatus('done');
            }
            if (probe.videoCodec || probe.audioCodec) {
              setCodecSummary((prev) => ({
                video: prev.video || probe.videoCodec,
                audio: prev.audio || probe.audioCodec,
                res: prev.res || (probe.height ? `${probe.height}p` : undefined),
              }));
            }
          })
          .catch(() => {
            if (!cancelled) setAudioProbeStatus('error');
          });
        return;
      }

      // Path C: MPEG-TS / FLV native MSE Engine (mpegts.js)
      if (looksLikeTsOrFlv && mpegts.isSupported()) {
        setRemuxOffsetBoth(0);
        setEngineMode('mpegts');
        const tsPlayer = mpegts.createPlayer(
          { type: /\.flv(\?|$)/i.test(rawUrl) ? 'flv' : 'mpegts', url: rawOrProxy, cors: true },
          { enableWorker: true, enableStashBuffer: true, stashInitialSize: 512 },
        );
        mpegtsRef.current = tsPlayer;
        tsPlayer.attachMediaElement(video);
        tsPlayer.load();
        tsPlayer.on(mpegts.Events.ERROR, (errType) => {
          if (!cancelled && !tryFailoverOrRemux(`MPEG-TS error (${String(errType)})`)) {
            setPlayerError('Could not decode MPEG-TS stream cleanly. Try switching source.');
          }
        });
        video.onloadedmetadata = () => {
          clearStallTimer();
          setBuffering(false);
          if (desiredResume > 2 && (!video.duration || video.duration > desiredResume + 4)) {
            video.currentTime = desiredResume;
          }
          switchResumeSecRef.current = null;
          video.playbackRate = speed;
          void video.play().catch(() => {});
        };
        return;
      }

      // Path D: Smart Codec & Multi-Audio Inspection for MKV/AVI/Direct streams
      if (looksLikeMkvOrAvi) {
        try {
          const probe = await vlcApi.inspect(rawOrProxy, activeStream.headers);
          if (cancelled) return;
          if (probe.audioTracks?.length) setAudioTracks(probe.audioTracks);
          if (probe.videoCodec || probe.audioCodec) {
            setCodecSummary({
              video: probe.videoCodec,
              audio: probe.audioCodec,
              res: probe.height ? `${probe.height}p` : undefined,
            });
          }
          if (probe.durationSec) setDuration(probe.durationSec);
          if (probe.needsRemux) {
            setRemuxTrigger({ startSec: Math.floor(effectiveState?.resumeSec || 0), forceTranscode: false, nonce: Date.now() });
            return;
          }
        } catch {
          // Proceed with Direct Parallel Range playback
        }
      } else {
        // Non-blocking ffprobe check on direct MP4 streams so Dual-Audio tracks appear AND match preferred language!
        setAudioProbeStatus('scanning');
        void vlcApi
          .inspect(rawOrProxy, activeStream.headers)
          .then((probe) => {
            if (cancelled) return;
            if (probe.audioTracks?.length) {
              setAudioTracks(probe.audioTracks);
              setAudioProbeStatus('done');
              const prefLang = selectedPreferredLangRef.current;
              if (!manualAudioOverrideRef.current && prefLang && probe.audioTracks.length > 1) {
                const matchedTrack = findMatchingAudioTrack(probe.audioTracks, prefLang);
                if (matchedTrack && matchedTrack.index !== activeAudioIndex) {
                  setActiveAudioIndex(matchedTrack.index);
                  setRemuxTrigger({
                    startSec: Math.floor(videoRef.current?.currentTime || desiredResume || 0),
                    forceTranscode: false,
                    nonce: Date.now(),
                  });
                  showOsd(`Audio: ${prefLang}`);
                  return;
                }
              }
            } else {
              setAudioProbeStatus('done');
            }
            if (probe.videoCodec || probe.audioCodec) {
              setCodecSummary((prev) => ({
                video: prev.video || probe.videoCodec,
                audio: prev.audio || probe.audioCodec,
                res: prev.res || (probe.height ? `${probe.height}p` : undefined),
              }));
            }
          })
          .catch(() => {
            if (!cancelled) setAudioProbeStatus('error');
          });
      }

      // Path E: Direct Hardware MP4 / Native MKV via AirBluem VLC Parallel Range Cache
      setRemuxOffsetBoth(0);
      setEngineMode('direct');
      video.src = playbackUrl;
      video.onloadedmetadata = () => {
        clearStallTimer();
        setBuffering(false);
        if (video.duration && Number.isFinite(video.duration)) setDuration(video.duration);
        if (desiredResume > 2 && (!video.duration || video.duration > desiredResume + 4)) {
          video.currentTime = desiredResume;
        }
        switchResumeSecRef.current = null;
        video.playbackRate = speed;
        void video.play().catch(() => {});
      };
      video.onerror = () => {
        if (cancelled) return;
        if (canTryDirect) {
          failedUrlsRef.current.add(`direct:${rawUrl}`);
          video.src = rawOrProxy;
          void video.play().catch(() => {});
          return;
        }
        if (!rawOrProxy.startsWith('/api/proxy') && /^https?:\/\//i.test(rawOrProxy)) {
          setActiveStream({ ...activeStream, url: `/api/proxy?url=${encodeURIComponent(rawOrProxy)}` });
        } else if (!tryFailoverOrRemux('Container or codec not natively supported')) {
          setPlayerError('Could not decode this stream in browser. Try another source.');
        }
      };

      // Stall failsafe for initial buffering hangs
      stallTimerRef.current = window.setTimeout(() => {
        if (!cancelled && video.readyState < 2) {
          if (!tryFailoverOrRemux('Mirror slow to buffer')) {
            setBuffering(false);
            setPlayerError('Stream timed out while buffering. Try switching mirror.');
          }
        }
      }, 6500);
    };

    void boot();

    return () => {
      cancelled = true;
      clearStallTimer();
      destroyInstances();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStream?.url, remuxTrigger?.nonce]);

  // Fetch IntroDB skip segments & subtitles
  useEffect(() => {
    if (!item) return;
    const sanitizeSubs = (rawList: unknown, prefix: string): SubtitleTrack[] => {
      if (!Array.isArray(rawList)) return [];
      const out: SubtitleTrack[] = [];
      rawList.forEach((raw, idx) => {
        if (!raw || typeof raw !== 'object') return;
        const rec = raw as Record<string, unknown>;
        const rawUrl = String(rec.url || rec.file || rec.src || rec.link || '').trim();
        if (!rawUrl) return;
        const finalUrl = rawUrl.startsWith('/api/')
          ? rawUrl
          : `/api/subtitle/vtt?url=${encodeURIComponent(rawUrl)}`;
        out.push({
          id: String(rec.id || `${prefix}_${idx}`),
          url: finalUrl,
          lang: String(rec.lang || rec.language || rec.srclang || 'en'),
          label: String(rec.label || rec.name || rec.lang || `Subtitle ${idx + 1}`),
        });
      });
      return out;
    };

    const baseSubs = sanitizeSubs(activeStream?.subtitles, 'stream_sub');
    const prevSelectedUrl = selectedSubUrlRef.current;
    setSubtitles(baseSubs);
    setActiveSubIdx(() => {
      if (!prevSelectedUrl) return -1;
      const found = baseSubs.findIndex((s) => s.url === prevSelectedUrl);
      return found >= 0 ? found : -1;
    });
    setSubsLoading(true);

    const mergeDedupedSubs = (incoming: SubtitleTrack[]) => {
      if (!incoming.length) return;
      setSubtitles((prev) => {
        const seen = new Set(prev.map((x) => x.url));
        const next = [...prev];
        for (const s of incoming) {
          if (!s.url || seen.has(s.url)) continue;
          seen.add(s.url);
          next.push(s);
        }
        if (selectedSubUrlRef.current) {
          const matchIdx = next.findIndex((x) => x.url === selectedSubUrlRef.current);
          if (matchIdx >= 0) {
            setActiveSubIdx(matchIdx);
          }
        }
        return next;
      });
    };

    const prefSubLang = state?.settings.preferredSubtitleLang || 'en';
    const releaseHint = `${activeStream?.source || ''} ${activeStream?.description || ''} ${activeStream?.rawUrl || ''}`.trim();
    const imdb = item.imdbId || (item.url?.startsWith('tt') ? item.url : undefined);
    if (imdb && activeEpisode) {
      void skipApi.getSegments(imdb, activeEpisode.season, activeEpisode.episode).then((r) => {
        setSkipSegments(r.segments || []);
      });
    } else {
      setSkipSegments([]);
    }

    const stremioType = item.type === 'series' ? 'series' : 'movie';
    const stremioId = imdb && activeEpisode ? `${imdb}:${activeEpisode.season}:${activeEpisode.episode}` : imdb;
    const enabledAddons = (state?.addons || []).filter((a) => a.enabled !== false);
    const pending: Array<Promise<unknown>> = [];
    if (stremioId && enabledAddons.length > 0) {
      pending.push(
        addonsApi
          .subtitles(enabledAddons, stremioType, stremioId, prefSubLang, releaseHint)
          .then((r) => mergeDedupedSubs(sanitizeSubs(r?.subtitles, 'addon_sub')))
          .catch(() => {}),
      );
    }
    pending.push(
      subtitleApi
        .search({
          query: item.title,
          imdbId: imdb,
          tmdbId: item.tmdbId,
          season: activeEpisode?.season,
          episode: activeEpisode?.episode,
          language: prefSubLang,
        })
        .then((r) => mergeDedupedSubs(sanitizeSubs(r?.subtitles, 'api_sub')))
        .catch(() => {}),
    );
    void Promise.allSettled(pending).finally(() => setSubsLoading(false));
  }, [item, activeEpisode, activeStream?.url, subRetryNonce]);

  // Persist active watch session so reopening the tab/PWA resumes smoothly instead of losing state
  useEffect(() => {
    if (!item || !activeStream) return;
    saveLastWatchSession({
      item,
      episode: activeEpisode,
      stream: activeStream,
      allStreams,
      preferredLanguage: selectedPreferredLang || undefined,
      activeAudioIndex,
      resumeSec: Math.floor(currentTime || effectiveState?.resumeSec || 0),
    });
  }, [item, activeEpisode, activeStream, allStreams, selectedPreferredLang, activeAudioIndex]);

  // Save Watch Progress
  useEffect(() => {
    if (!item) return;
    const id = window.setInterval(() => {
      const v = videoRef.current;
      const effTime = remuxOffsetRef.current + (v?.currentTime || 0);
      const effDur = duration || v?.duration || 0;
      if (!v || !effDur || effTime < 2) return;
      const pos = Math.floor(effTime);
      if (activeStream) {
        saveLastWatchSession({
          item,
          episode: activeEpisode,
          stream: activeStream,
          allStreams,
          preferredLanguage: selectedPreferredLang || undefined,
          activeAudioIndex,
          resumeSec: pos,
        });
      }
      void recordWatchProgress({
        id: item.id,
        item,
        episodeUrl: activeEpisode?.url,
        episodeTitle: activeEpisode?.name,
        season: activeEpisode?.season,
        episode: activeEpisode?.episode,
        positionSec: pos,
        durationSec: Math.floor(effDur),
      });
    }, 5000);
    return () => window.clearInterval(id);
  }, [item, activeEpisode, activeStream, allStreams, selectedPreferredLang, activeAudioIndex, duration, recordWatchProgress]);

  const seekToTime = (targetSec: number) => {
    const v = videoRef.current;
    if (!v) return;
    hapticTap('light');
    lastSeekAtRef.current = Date.now();
    const maxSec = duration || (Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 10000);
    const clamped = Math.max(0, Math.min(maxSec, targetSec));
    if (engineMode === 'remux') {
      const localTarget = clamped - remuxOffsetRef.current;
      // If within currently remuxed window, seek locally with 0 wait!
      const bufEndLocal = v.buffered.length > 0 ? v.buffered.end(v.buffered.length - 1) : 0;
      if (localTarget >= 0 && localTarget <= Math.max(bufEndLocal, v.duration || 0)) {
        v.currentTime = localTarget;
        setCurrentTime(clamped);
        return;
      }
      // Outside window: instant server-side ffmpeg fast input seek!
      setRemuxTrigger({ startSec: Math.floor(clamped), forceTranscode: false, nonce: Date.now() });
      setCurrentTime(clamped);
      showOsd(`Seek ${fmtTime(clamped)}`);
      return;
    }
    try {
      v.currentTime = clamped;
      setCurrentTime(clamped);
      if (engineMode === 'hls' && hlsRef.current) {
        hlsRef.current.startLoad(clamped);
      }
    } catch {
      // ignore if metadata not yet loaded
    }
  };

  // Always read live <video> clock for relative skips (+10s / -10s) so rapid taps never jump back to stale state!
  const seekBy = (deltaSec: number) => {
    const liveCur = remuxOffsetRef.current + (videoRef.current?.currentTime ?? currentTime);
    seekToTime(liveCur + deltaSec);
  };

  // VLC Keyboard Shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const v = videoRef.current;
      if (!v) return;
      wakeHud();
      if (isLocked) return;
      if (e.code === 'Space' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (v.paused) {
          void v.play();
          showOsd('Play');
        } else {
          v.pause();
          showOsd('Paused');
        }
      } else if (e.code === 'ArrowRight' || e.key.toLowerCase() === 'l') {
        seekBy(10);
        showOsd('+10s');
      } else if (e.code === 'ArrowLeft' || e.key.toLowerCase() === 'j') {
        seekBy(-10);
        showOsd('-10s');
      } else if (e.code === 'ArrowUp') {
        e.preventDefault();
        applyVolumeGain(volumeGain + 0.1);
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        applyVolumeGain(volumeGain - 0.1);
      } else if (e.key.toLowerCase() === 'f') {
        void toggleFullscreen();
      } else if (e.key.toLowerCase() === 'p') {
        void togglePiP();
      } else if (e.key.toLowerCase() === 'm') {
        v.muted = !v.muted;
        setMuted(v.muted);
        showOsd(v.muted ? 'Muted' : `Volume ${Math.round(volumeGain * 100)}%`);
      } else if (e.key.toLowerCase() === 'c') {
        const order: AspectMode[] = ['contain', 'cover', 'cinema', 'fill'];
        const next = order[(order.indexOf(aspectMode) + 1) % order.length];
        setAspectMode(next);
        showOsd(`Aspect: ${ASPECT_LABELS[next]}`);
      } else if (e.key.toLowerCase() === 's') {
        setShowStats((prev) => !prev);
      } else if (e.key === ']') {
        const next = Math.min(2.5, Math.round((speed + 0.25) * 100) / 100);
        setSpeed(next);
        v.playbackRate = next;
        showOsd(`Speed ${next}x`);
      } else if (e.key === '[') {
        const next = Math.max(0.5, Math.round((speed - 0.25) * 100) / 100);
        setSpeed(next);
        v.playbackRate = next;
        showOsd(`Speed ${next}x`);
      } else if (e.code === 'Escape' && drawer !== 'none') {
        setDrawer('none');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawer, currentTime, volumeGain, aspectMode, speed]);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    hapticTap('light');
    if (audioCtxRef.current?.state === 'suspended') {
      void audioCtxRef.current.resume().catch(() => {});
    }
    if (v.paused) void v.play();
    else v.pause();
  };

  const toggleFullscreen = async () => {
    const el = containerRef.current;
    const vid = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (!el) return;
    hapticTap('light');
    if (!document.fullscreenElement) {
      try {
        await el.requestFullscreen();
        setIsFullscreen(true);
        await setPlayerFullscreenChrome(true);
      } catch {
        // Fallback for mobile iOS/older WebKit fullscreen video
        try {
          vid?.webkitEnterFullscreen?.();
          await setPlayerFullscreenChrome(true);
        } catch {
          // ignore
        }
      }
    } else {
      await document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
      await setPlayerFullscreenChrome(false);
    }
  };

  // Sync Picture-in-Picture state with browser PiP window
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onEnter = () => setIsPiP(true);
    const onLeave = () => setIsPiP(false);
    v.addEventListener('enterpictureinpicture', onEnter);
    v.addEventListener('leavepictureinpicture', onLeave);
    return () => {
      v.removeEventListener('enterpictureinpicture', onEnter);
      v.removeEventListener('leavepictureinpicture', onLeave);
    };
  }, [activeStream?.url]);

  const togglePiP = async () => {
    const v = videoRef.current as
      | (HTMLVideoElement & {
          webkitSupportsPresentationMode?: (mode: string) => boolean;
          webkitPresentationMode?: string;
          webkitSetPresentationMode?: (mode: string) => void;
        })
      | null;
    if (!v) return;
    try {
      // Standard Picture-in-Picture API (Chrome, Edge, Android Chrome, Desktop)
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
        setIsPiP(false);
        showOsd('Exited Picture-in-Picture');
        return;
      }
      if (document.pictureInPictureEnabled && typeof v.requestPictureInPicture === 'function') {
        if (document.fullscreenElement) {
          await document.exitFullscreen().catch(() => {});
        }
        await v.requestPictureInPicture();
        setIsPiP(true);
        showOsd('Picture-in-Picture On');
        return;
      }
      // iOS Safari WebKit PiP fallback
      if (v.webkitSupportsPresentationMode?.('picture-in-picture') && v.webkitSetPresentationMode) {
        const nextMode = v.webkitPresentationMode === 'picture-in-picture' ? 'inline' : 'picture-in-picture';
        v.webkitSetPresentationMode(nextMode);
        const active = nextMode === 'picture-in-picture';
        setIsPiP(active);
        showOsd(active ? 'Picture-in-Picture On' : 'Exited Picture-in-Picture');
        return;
      }
      showOsd('Picture-in-Picture unavailable in this browser');
    } catch {
      showOsd('Start playback first or allow Picture-in-Picture');
    }
  };

  const buildSubtitleTrackUrl = (rawUrl: string, offsetSec: number) => {
    if (!rawUrl) return '';
    const rounded = Math.round(offsetSec * 10) / 10;
    if (Math.abs(rounded) < 0.05) return rawUrl;
    if (rawUrl.startsWith('/api/subtitle/vtt?')) {
      const clean = rawUrl.replace(/([?&])offset=[^&]*&?/g, '$1').replace(/[?&]$/, '');
      return `${clean}${clean.includes('?') ? '&' : '?'}offset=${encodeURIComponent(String(rounded))}`;
    }
    return `/api/subtitle/vtt?url=${encodeURIComponent(rawUrl)}&offset=${encodeURIComponent(String(rounded))}`;
  };

  const forceActiveTrackShowing = () => {
    const v = videoRef.current;
    if (!v) return;
    const tracks = Array.from(v.textTracks || []);
    tracks.forEach((t, i) => {
      if (activeSubIdx >= 0 && i === tracks.length - 1) {
        t.mode = 'showing';
      } else {
        t.mode = 'disabled';
      }
    });
  };

  useEffect(() => {
    const t = window.setTimeout(forceActiveTrackShowing, 80);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSubIdx, subOffsetSec, remuxOffsetSec, activeStream?.url]);

  const adjustSubOffset = (deltaSec: number) => {
    const nextOffset = Math.round((subOffsetSec + deltaSec) * 10) / 10;
    setSubOffsetSec(nextOffset);
    showOsd(`Subtitle Sync ${nextOffset >= 0 ? '+' : ''}${nextOffset.toFixed(1)}s`);
  };

  const resetSubOffset = () => {
    setSubOffsetSec(0);
    showOsd('Subtitle Sync Reset (0.0s)');
  };

  const selectSubtitle = async (idx: number) => {
    setActiveSubIdx(idx);
    setSubOffsetSec(0);
    if (idx < 0) {
      selectedSubUrlRef.current = '';
      const v = videoRef.current;
      if (v) {
        Array.from(v.textTracks || []).forEach((t) => {
          t.mode = 'disabled';
        });
      }
      return;
    }
    const sub = subtitles[idx];
    selectedSubUrlRef.current = sub?.url || '';
    if (!sub.url && sub.fileId) {
      try {
        const res = await subtitleApi.downloadOpenSubtitles(sub.fileId);
        selectedSubUrlRef.current = res.url;
        setSubtitles((prev) => prev.map((s, i) => (i === idx ? { ...s, url: res.url } : s)));
      } catch (err) {
        notify('Subtitle Error', (err as Error).message, 'error');
      }
    }
  };

  // Automatic blurry Castle/hscow & fake-1080p stream self-upgrade (runs silently, max once per title/mirror)
  useEffect(() => {
    if (!playing || !activeStream?.url || realVideoSize.h <= 0) return;
    const rawStr = `${activeStream.rawUrl || activeStream.url} ${activeStream.source || ''}`;
    const isBlurryCdn = /hscow\.com|\bcastle\b/i.test(rawStr);
    const claimsHd = /1080p|2160p|4k/i.test(`${activeStream.quality || ''} ${activeStream.source || ''}`);
    const isBlurry = isBlurryCdn || realVideoSize.h < 580 || (claimsHd && realBitrateMbps > 0 && realBitrateMbps < 1.15);
    if (!isBlurry) return;
    if (autoUpgradedStreamRef.current === activeStream.url) return;
    const sharper = allStreams.find(
      (s) =>
        s.url !== activeStream.url &&
        !failedUrlsRef.current.has(s.url) &&
        !/hscow\.com|\bcastle\b/i.test(`${s.rawUrl || s.url} ${s.source || ''}`) &&
        /\b(web[\s._-]*dl|blu[\s._-]*ray|remux|movy|movienerds|1080p|720p)\b/i.test(`${s.quality || ''} ${s.source || ''} ${s.description || ''}`) &&
        !/\b(cam|hdcam|hdts|telesync|scr|yify|yts)\b/i.test(`${s.source || ''} ${s.description || ''}`),
    );
    if (!sharper) return;
    autoUpgradedStreamRef.current = sharper.url;
    switchToStream(sharper, 'Switched to crisp HD stream');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, realVideoSize.h, realBitrateMbps, activeStream?.url, allStreams.length]);

  // Unified YouTube / Netflix-style Quality Choices (merges HLS levels + distinct mirror resolutions!)
  const qualityChoices = useMemo(() => {
    const parseLabel = (raw?: string): { key: string; rank: number; label: string; badge: string } | null => {
      const s = String(raw || '').toLowerCase();
      if (/2160p|4k|uhd/.test(s)) return { key: '2160p', rank: 2160, label: '2160p', badge: '4K' };
      if (/1080p|fhd/.test(s)) return { key: '1080p', rank: 1080, label: '1080p', badge: 'FHD' };
      if (/720p|\bhd\b/.test(s)) return { key: '720p', rank: 720, label: '720p', badge: 'HD' };
      if (/480p|\bsd\b/.test(s)) return { key: '480p', rank: 480, label: '480p', badge: 'SD' };
      if (/360p/.test(s)) return { key: '360p', rank: 360, label: '360p', badge: 'Lite' };
      return null;
    };

    const items: Array<{
      id: string;
      label: string;
      badge: string;
      rank: number;
      active: boolean;
      kind: 'auto' | 'hls' | 'mirror';
      hlsIndex?: number;
      stream?: StreamSource;
    }> = [];

    if (hlsLevels.length > 1) {
      items.push({ id: 'auto', label: 'Auto (Recommended)', badge: 'OG', rank: 9999, active: activeLevel === -1, kind: 'auto' });
      const seenHls = new Set<string>();
      for (const lvl of hlsLevels) {
        const meta = parseLabel(lvl.label) || { key: lvl.label, rank: parseInt(lvl.label, 10) || 500, label: lvl.label, badge: '' };
        if (seenHls.has(meta.key)) continue;
        seenHls.add(meta.key);
        items.push({
          id: `hls_${lvl.index}`,
          label: meta.label,
          badge: meta.badge,
          rank: meta.rank,
          active: activeLevel === lvl.index,
          kind: 'hls',
          hlsIndex: lvl.index,
        });
      }
      return items.sort((a, b) => b.rank - a.rank);
    }

    const bestByKey = new Map<string, { meta: { key: string; rank: number; label: string; badge: string }; stream: StreamSource }>();
    for (const s of allStreams) {
      const meta = parseLabel(`${s.quality || ''} ${s.source || ''}`);
      if (!meta) continue;
      if (!bestByKey.has(meta.key)) bestByKey.set(meta.key, { meta, stream: s });
    }
    items.push({
      id: 'auto',
      label: 'Auto (Best Clarity)',
      badge: 'OG',
      rank: 9999,
      active: activeStream ? allStreams[0]?.url === activeStream.url : true,
      kind: 'auto',
      stream: allStreams[0],
    });
    for (const { meta, stream } of bestByKey.values()) {
      items.push({
        id: `m_${meta.key}`,
        label: meta.label,
        badge: meta.badge,
        rank: meta.rank,
        active: activeStream?.url === stream.url,
        kind: 'mirror',
        stream,
      });
    }
    return items.sort((a, b) => b.rank - a.rank);
  }, [hlsLevels, activeLevel, allStreams, activeStream]);

  if (!item) {
    return <Navigate to="/home" replace />;
  }

  if (!activeStream) {
    if (fallbackExpired && savedFallback?.item) {
      return (
        <Navigate
          to={`/details/${encodeURIComponent(savedFallback.item.id)}`}
          state={{ item: savedFallback.item }}
          replace
        />
      );
    }
    const bg = item.bannerUrl || item.posterUrl;
    return (
      <div className="player-root" style={{ flexDirection: 'column', gap: 18 }}>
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
              opacity: 0.28,
              filter: 'blur(16px)',
              transform: 'scale(1.06)',
            }}
          />
        )}
        <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(circle, rgba(5,5,7,0.45) 0%, rgba(5,5,7,0.92) 85%)' }} />
        <button
          type="button"
          className="glass-circle"
          style={{ position: 'absolute', top: 20, left: 20, zIndex: 10 }}
          onClick={() => (window.history.length > 2 ? navigate(-1) : navigate('/home'))}
          aria-label="Back"
        >
          <ArrowLeft size={18} />
        </button>
        <div style={{ position: 'relative', zIndex: 5, textAlign: 'center', padding: 24, maxWidth: 420 }}>
          {raceStatus !== 'done' ? (
            <>
              <div
                style={{
                  width: 64,
                  height: 64,
                  margin: '0 auto 16px',
                  borderRadius: 999,
                  background: 'linear-gradient(135deg, rgba(255,107,157,0.22), rgba(76,168,255,0.22))',
                  border: '1px solid rgba(255,107,157,0.45)',
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                <Zap size={26} style={{ color: '#ff6b9d' }} className="spin" />
              </div>
              <div style={{ fontSize: 19, fontWeight: 800, color: '#fff', marginBottom: 6 }}>
                Fast Play · {item.title}
              </div>
              <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.72)' }}>
                Locking onto fastest zero-buffer server...
              </div>
              <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.52)', marginTop: 6 }}>
                Switch Audio, Subtitles &amp; Quality anytime inside player
              </div>
            </>
          ) : (
            <>
              <div style={{ fontSize: 19, fontWeight: 800, color: '#fff', marginBottom: 8 }}>
                No fast stream found yet
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 18 }}>
                Try retrying or inspect available details for {item.title}.
              </div>
              <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="pill-btn primary"
                  onClick={() => setRaceRetryNonce((n) => n + 1)}
                >
                  <Zap size={14} /> Retry Fast Play
                </button>
                <button
                  type="button"
                  className="pill-btn ghost"
                  onClick={() => navigate(`/details/${encodeURIComponent(item.id)}`, { state: { item } })}
                >
                  Open Details
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  const activeSkip = skipSegments.find((seg) => currentTime >= seg.startSec && currentTime < seg.endSec - 1);
  const selectedSub = activeSubIdx >= 0 ? subtitles[activeSubIdx] : null;
  const effectiveSubOffsetSec = Math.round((subOffsetSec - remuxOffsetSec) * 10) / 10;
  const selectedSubSrc = selectedSub?.url ? buildSubtitleTrackUrl(selectedSub.url, effectiveSubOffsetSec) : '';
  const maxDur = duration || 100;
  const playPct = Math.min(100, Math.max(0, (currentTime / maxDur) * 100));
  const bufPct = Math.min(100, Math.max(playPct, (bufferedEnd / maxDur) * 100));
  const bufferedAheadSec = Math.max(0, bufferedEnd - currentTime);

  const rawVideo = videoRef.current as (HTMLVideoElement & { getVideoPlaybackQuality?: () => { droppedVideoFrames: number } }) | null;
  const droppedFrames = rawVideo?.getVideoPlaybackQuality?.()?.droppedVideoFrames ?? 0;

  const switchEpisodeInPlayer = (ep: Episode) => {
    setRemuxOffsetBoth(0);
    selectedSubUrlRef.current = '';
    setSubOffsetSec(0);
    setRemuxTrigger(null);
    setActiveEpisode(ep);
    setDrawer('none');
    if (ep.streams?.[0]) {
      setEpisodeStreams(ep.streams);
      setActiveStream(ep.streams[0]);
      showOsd(`S${ep.season}·E${ep.episode}`);
      return;
    }
    if (!item) return;
    showOsd(`Loading S${ep.season}·E${ep.episode}...`);
    void godSpeedApi
      .fastStreams({
        title: item.title,
        imdbId: item.imdbId,
        tmdbId: item.tmdbId,
        type: item.type,
        season: ep.season,
        episode: ep.episode,
        qualityProfile,
      })
      .then((res) => {
        if (res.streams?.length) {
          failedUrlsRef.current.clear();
          setEpisodeStreams(res.streams);
          setActiveStream(res.streams[0]);
        } else {
          notify('No Streams Found', `Could not find streams for S${ep.season}·E${ep.episode}`, 'error');
        }
      })
      .catch(() => {
        notify('Episode Load Failed', `Try opening S${ep.season}·E${ep.episode} from Details`, 'error');
      });
  };

  const subFontSize = state?.settings.subtitleFontSize || 20;
  const subColor = state?.settings.subtitleColor || '#FFFFFF';
  const subBgOpacity = state?.settings.subtitleBgOpacity ?? 0.65;

  return (
    <div
      ref={containerRef}
      className="player-root"
      style={{ cursor: !isLocked && (hudVisible || !playing) ? 'default' : 'none' }}
      onMouseMove={() => {
        if (!isLocked) wakeHud();
      }}
      onClick={(e) => {
        if (isLocked) {
          wakeHud();
          return;
        }
        const rect = containerRef.current?.getBoundingClientRect();
        const relX = rect ? (e.clientX - rect.left) / Math.max(1, rect.width) : 0.5;
        const side: 'left' | 'right' | 'center' = relX < 0.3 ? 'left' : relX > 0.7 ? 'right' : 'center';
        const now = Date.now();
        if (side !== 'center' && lastTapRef.current.side === side && now - lastTapRef.current.time < 300) {
          const delta = side === 'right' ? 10 : -10;
          seekBy(delta);
          showOsd(delta > 0 ? '+10s' : '-10s');
          lastTapRef.current = { time: 0, side: 'center' };
          return;
        }
        lastTapRef.current = { time: now, side };
        if (hudVisible && playing && drawer === 'none') {
          setHudVisible(false);
        } else {
          wakeHud();
        }
      }}
      onWheel={(e) => {
        if (drawer !== 'none' || isLocked) return;
        e.preventDefault();
        applyVolumeGain(volumeGain + (e.deltaY < 0 ? 0.1 : -0.1));
      }}
    >
      <style>{`
        .player-video::cue {
          font-size: ${subFontSize}px;
          color: ${subColor};
          background-color: rgba(0, 0, 0, ${subBgOpacity});
          font-family: 'Outfit', sans-serif;
        }
      `}</style>
      <video
        ref={videoRef}
        className={`player-video fit-${aspectMode} ${autoSharpClass}`}
        crossOrigin="anonymous"
        preload="auto"
        playsInline
        onEnded={() => {
          if (state?.settings.autoPlayNext !== false && item?.episodes && activeEpisode) {
            const idx = item.episodes.findIndex((e) => e.url === activeEpisode.url);
            const nextEp = idx >= 0 ? item.episodes[idx + 1] : null;
            if (nextEp) switchEpisodeInPlayer(nextEp);
          }
        }}
        onLoadedData={() => {
          clearStallTimer();
          setBuffering(false);
        }}
        onCanPlay={() => {
          clearStallTimer();
          setBuffering(false);
        }}
        onPlay={() => {
          clearStallTimer();
          setBuffering(false);
          setPlaying(true);
        }}
        onPlaying={() => {
          clearStallTimer();
          setBuffering(false);
        }}
        onWaiting={() => {
          setBuffering(true);
          if (!stallTimerRef.current) {
            const recentlySeeked = Date.now() - lastSeekAtRef.current < 7000;
            stallTimerRef.current = window.setTimeout(() => {
              void tryFailoverOrRemux('Buffering stall detected');
            }, recentlySeeked ? 12000 : 8000);
          }
        }}
        onPause={() => setPlaying(false)}
        onTimeUpdate={() => {
          const v = videoRef.current;
          if (!v) return;
          const eff = remuxOffsetRef.current + (v.currentTime || 0);
          setCurrentTime(eff);
          clearStallTimer();
          setBuffering(false);
          if (v.buffered.length > 0) {
            const bEnd = remuxOffsetRef.current + v.buffered.end(v.buffered.length - 1);
            setBufferedEnd(bEnd);
          }
          const effDur = duration || v.duration || 0;
          if (effDur > 0 && eff / effDur > 0.7 && item.episodes && activeEpisode) {
            const idx = item.episodes.findIndex((e) => e.url === activeEpisode.url);
            const nextEp = idx >= 0 ? item.episodes[idx + 1] : null;
            if (nextEp && nextEpWarmedRef.current !== nextEp.url) {
              nextEpWarmedRef.current = nextEp.url;
              godSpeedApi.prewarm({
                title: item.title,
                imdbId: item.imdbId,
                tmdbId: item.tmdbId,
                type: item.type,
                season: nextEp.season,
                episode: nextEp.episode,
              });
            }
          }
        }}
        onProgress={() => {
          const v = videoRef.current;
          if (v && v.buffered.length > 0) {
            setBufferedEnd(remuxOffsetRef.current + v.buffered.end(v.buffered.length - 1));
          }
        }}
        onLoadedMetadata={() => {
          const v = videoRef.current;
          if (v?.duration && Number.isFinite(v.duration) && v.duration > 0) {
            setDuration((prev) => Math.max(prev, v.duration + remuxOffsetRef.current));
          }
          if (v && v.videoWidth > 0 && v.videoHeight > 0) {
            setRealVideoSize({ w: v.videoWidth, h: v.videoHeight });
          }
        }}
        onResize={() => {
          const v = videoRef.current;
          if (v && v.videoWidth > 0 && v.videoHeight > 0) {
            setRealVideoSize({ w: v.videoWidth, h: v.videoHeight });
          }
        }}
        onDoubleClick={() => {
          if (!isLocked) void toggleFullscreen();
        }}
      >
        {selectedSubSrc && selectedSub && (
          <track
            key={selectedSubSrc}
            kind="subtitles"
            src={selectedSubSrc}
            srcLang={selectedSub.lang}
            label={selectedSub.label}
            default
            onLoad={(e) => {
              const el = e.currentTarget;
              if (el?.track) {
                el.track.mode = 'showing';
              }
            }}
          />
        )}
      </video>

      {buffering && !playerError && (
        <div
          style={{
            position: 'absolute',
            zIndex: 20,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 10,
            padding: '16px 22px',
            borderRadius: 16,
            background: 'rgba(10,12,18,0.8)',
            backdropFilter: 'blur(10px)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <Loader2 size={32} className="spin" style={{ color: 'var(--primary)' }} />
          <span style={{ fontSize: 13, color: '#e5e7eb', fontWeight: 600 }}>
            Loading...
          </span>
        </div>
      )}

      {osdText && <div className="vlc-osd-pill">{osdText}</div>}

      {showStats && (
        <div className="vlc-stats-card" onClick={(e) => e.stopPropagation()}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <strong style={{ color: '#fff', fontSize: 13 }}>Stream Info</strong>
            <button type="button" onClick={() => setShowStats(false)} style={{ background: 'none', border: 'none', color: '#9ca3af', cursor: 'pointer' }}>
              <X size={14} />
            </button>
          </div>
          <div>Mode: <strong style={{ color: 'var(--primary)' }}>{getEngineLabel(engineMode)}</strong></div>
          <div>Buffered: <strong style={{ color: '#10b981' }}>+{bufferedAheadSec.toFixed(1)}s</strong></div>
          <div>Video: <strong>{codecSummary.video || 'HD Video'}</strong> {codecSummary.res ? `(${codecSummary.res})` : ''}</div>
          <div>Audio: <strong>{codecSummary.audio || 'Stereo'}</strong> ({Math.round(volumeGain * 100)}%)</div>
          <div>Dropped Frames: <strong>{droppedFrames}</strong></div>
          {engineMode !== 'remux' && (
            <button
              type="button"
              className="pill-btn primary"
              style={{ marginTop: 10, padding: '5px 10px', fontSize: 11.5, width: '100%' }}
              onClick={() => {
                setRemuxTrigger({ startSec: Math.floor(currentTime), forceTranscode: false, nonce: Date.now() });
                showOsd('Switching to compatibility mode...');
              }}
            >
              <Wrench size={12} /> Fix Audio / Compatibility Mode
            </button>
          )}
        </div>
      )}

      {playerError && (
        <div
          style={{
            position: 'absolute',
            zIndex: 25,
            background: 'rgba(20, 22, 30, 0.94)',
            border: '1px solid var(--danger)',
            borderRadius: 18,
            padding: 24,
            maxWidth: 440,
            textAlign: 'center',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div style={{ fontWeight: 700, fontSize: 17, marginBottom: 8 }}>Playback Unavailable</div>
          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 16 }}>{playerError}</div>
          <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 10 }}>
            <button
              type="button"
              className="pill-btn primary"
              onClick={() => setRemuxTrigger({ startSec: Math.floor(currentTime), forceTranscode: true, nonce: Date.now() })}
            >
              <Wrench size={14} /> Safe Playback Mode
            </button>
            {allStreams.length > 1 && (
              <button type="button" className="pill-btn" onClick={() => setDrawer('quality')}>
                Try Another Server ({allStreams.length})
              </button>
            )}
            <button type="button" className="pill-btn" onClick={() => navigate(-1)}>
              Go Back
            </button>
          </div>
        </div>
      )}

      {!restartHintDismissed && (effectiveState?.resumeSec || 0) > 15 && currentTime < (effectiveState?.resumeSec || 0) + 12 && (
        <button
          type="button"
          className="pill-btn ghost tv-focusable"
          style={{ position: 'absolute', left: 22, bottom: 112, zIndex: 30, padding: '7px 14px', fontSize: 12.5 }}
          onClick={(e) => {
            e.stopPropagation();
            seekToTime(0);
            setRestartHintDismissed(true);
            showOsd('Restarted from 0:00');
          }}
        >
          <RotateCcw size={14} /> Restart
        </button>
      )}

      {activeSkip && (
        <button
          type="button"
          className="pill-btn primary"
          style={{ position: 'absolute', right: 28, bottom: 114, zIndex: 30 }}
          onClick={(e) => {
            e.stopPropagation();
            seekToTime(activeSkip.endSec);
          }}
        >
          <FastForward size={16} /> Skip {activeSkip.label}
        </button>
      )}

      {isLocked && unlockHint && (
        <button
          type="button"
          className="pill-btn"
          style={{
            position: 'absolute',
            bottom: 36,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 40,
            background: 'rgba(12, 14, 20, 0.88)',
            borderColor: 'rgba(255,255,255,0.28)',
            color: '#fff',
            padding: '10px 18px',
            backdropFilter: 'blur(10px)',
          }}
          onClick={(e) => {
            e.stopPropagation();
            setIsLocked(false);
            setUnlockHint(false);
            setHudVisible(true);
            showOsd('Unlocked');
          }}
        >
          <Unlock size={16} /> Tap to Unlock Controls
        </button>
      )}

      <div className={`player-hud${hudVisible && !isLocked ? '' : ' hidden'}`} onClick={(e) => e.stopPropagation()}>
        {/* Top Bar */}
        <div className="player-top-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <button
              type="button"
              className="icon-circle"
              onClick={() => {
                if (window.history.length > 2) {
                  navigate(-1);
                } else if (item) {
                  navigate(`/details/${encodeURIComponent(item.id)}`, { state: { item } });
                } else {
                  navigate('/home');
                }
              }}
              aria-label="Back"
            >
              <ArrowLeft size={18} />
            </button>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 15.5, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {item.title}
              </div>
              {activeEpisode && (
                <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.75)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  S{activeEpisode.season} · E{activeEpisode.episode} — {activeEpisode.name}
                </div>
              )}
            </div>
          </div>

          <div className="player-top-actions no-scrollbar">
            <button
              type="button"
              className="pill-btn ghost"
              title="Real Quality & Clarity Settings"
              onClick={() => setDrawer('quality')}
            >
              <Zap size={13} style={{ color: realVideoSize.h >= 1000 ? '#10b981' : '#ff6b9d' }} />
              <span className="player-btn-label">
                {realVideoSize.h > 0 ? `${realVideoSize.h}p` : activeLevel === -1 ? 'Auto HD' : hlsLevels.find((l) => l.index === activeLevel)?.label || 'HD'}
                {realBitrateMbps > 0 ? ` · ${realBitrateMbps}M` : ''}
              </span>
            </button>
            <button
              type="button"
              className="pill-btn ghost"
              title="Lock Screen Controls"
              onClick={() => {
                setIsLocked(true);
                setHudVisible(false);
                setUnlockHint(true);
                if (unlockTimerRef.current) window.clearTimeout(unlockTimerRef.current);
                unlockTimerRef.current = window.setTimeout(() => setUnlockHint(false), 2000);
              }}
            >
              <Lock size={14} /> <span className="player-btn-label">Lock</span>
            </button>
            {item.episodes && item.episodes.length > 0 && (
              <button type="button" className="pill-btn ghost" onClick={() => setDrawer('episodes')}>
                <ListVideo size={15} /> <span className="player-btn-label">Episodes</span>
              </button>
            )}
          </div>
        </div>

        {/* Center Play Pause Tap */}
        <div className="player-center-controls">
          <button
            type="button"
            className="icon-circle player-seek-btn"
            onClick={() => {
              seekBy(-10);
              showOsd('-10s');
            }}
            aria-label="Rewind 10 seconds"
          >
            <RotateCcw size={20} />
          </button>
          <button
            type="button"
            className="icon-circle player-play-btn"
            style={{ background: 'var(--primary)', borderColor: 'var(--primary)', color: '#fff' }}
            onClick={togglePlay}
            aria-label={playing ? 'Pause' : 'Play'}
          >
            {playing ? <Pause size={28} fill="currentColor" /> : <Play size={28} fill="currentColor" />}
          </button>
          <button
            type="button"
            className="icon-circle player-seek-btn"
            onClick={() => {
              seekBy(10);
              showOsd('+10s');
            }}
            aria-label="Forward 10 seconds"
          >
            <RotateCw size={20} />
          </button>
          {item.episodes && activeEpisode && (() => {
            const idx = item.episodes.findIndex((e) => e.url === activeEpisode.url);
            const nextEp = idx >= 0 ? item.episodes[idx + 1] : null;
            if (!nextEp) return null;
            return (
              <button
                type="button"
                className="pill-btn primary tv-focusable"
                style={{ padding: '9px 14px', fontSize: 12.5 }}
                onClick={() => switchEpisodeInPlayer(nextEp)}
                title={`Next: S${nextEp.season}·E${nextEp.episode}`}
              >
                <FastForward size={15} /> Next Ep
              </button>
            );
          })()}
        </div>

        {/* Fake-1080p / Soft-Stream Honest Warning & 1-Tap Sharper Mirror Patch */}
        {(() => {
          const claimsHd = /1080p|2160p|4k/i.test(`${activeStream.quality || ''} ${activeStream.source || ''}`);
          const isSoft =
            playing &&
            realVideoSize.h > 0 &&
            (realVideoSize.h < 580 || (claimsHd && realBitrateMbps > 0 && realBitrateMbps < 1.15));
          if (!isSoft) return null;
          const sharper = allStreams.find(
            (s) =>
              s.url !== activeStream.url &&
              !failedUrlsRef.current.has(s.url) &&
              /\b(web[\s._-]*dl|blu[\s._-]*ray|remux|1080p|2160p|4k)\b/i.test(`${s.quality || ''} ${s.source || ''} ${s.description || ''}`) &&
              !/\b(cam|hdcam|hdts|telesync|scr|yify|yts)\b/i.test(`${s.source || ''} ${s.description || ''}`),
          );
          if (!sharper) return null;
          return (
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}>
              <button
                type="button"
                className="pill-btn primary tv-focusable"
                style={{ padding: '6px 14px', fontSize: 12 }}
                onClick={() => switchToStream(sharper, 'Switched to sharper OG mirror')}
              >
                <Zap size={13} fill="currentColor" /> Soft {realVideoSize.h}p — Switch to Sharper Mirror
              </button>
            </div>
          );
        })()}

        {/* Bottom Scrubber & Clean Controls */}
        <div>
          <div className="vlc-timeline-wrap">
            <div className="vlc-timeline-track">
              <div className="vlc-timeline-buffered" style={{ width: `${bufPct}%` }} />
              <div className="vlc-timeline-fill" style={{ width: `${playPct}%` }} />
            </div>
            <input
              type="range"
              className="vlc-timeline-input"
              min={0}
              max={maxDur}
              value={currentTime}
              onChange={(e) => seekToTime(Number(e.target.value))}
              aria-label="Seek timeline"
            />
          </div>

          <div className="player-bottom-row">
            <div className="player-controls-left">
              <button type="button" className="icon-circle" onClick={togglePlay}>
                {playing ? <Pause size={16} /> : <Play size={16} />}
              </button>
              <button
                type="button"
                className="icon-circle"
                onClick={() => {
                  if (!videoRef.current) return;
                  videoRef.current.muted = !muted;
                  setMuted(!muted);
                }}
              >
                {muted || volumeGain === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
              </button>
              <div className="player-vol-slider-wrap">
                <input
                  type="range"
                  min={0}
                  max={2}
                  step={0.05}
                  value={muted ? 0 : volumeGain}
                  onChange={(e) => applyVolumeGain(Number(e.target.value))}
                  style={{ width: 84, accentColor: volumeGain > 1 ? '#f59e0b' : 'var(--primary)' }}
                  title="Volume Boost (up to 200%)"
                />
                <span style={{ fontSize: 12, color: volumeGain > 1 ? '#fbbf24' : '#9ca3af', minWidth: 36 }}>
                  {muted ? '0%' : `${Math.round(volumeGain * 100)}%`}
                </span>
              </div>
              <span style={{ fontSize: 12.5, color: '#e5e7eb', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                {fmtTime(currentTime)} / {fmtTime(duration)}
              </span>
            </div>

            <div className="player-controls-right no-scrollbar">
              {/* NetMirror / Netflix Unified Bottom Action Bar */}
              <button
                type="button"
                className={`pill-btn ${drawer === 'audioSubs' ? 'primary' : 'ghost'} player-ctrl-pill tv-focusable`}
                onClick={() => setDrawer('audioSubs')}
                title="Audio & Subtitles"
              >
                <Languages size={15} />
                <span>Audio &amp; Subs</span>
                {(activeAudioDisplay !== 'Language' || selectedSub) && (
                  <span style={{ opacity: 0.78, fontSize: 11 }}>
                    · {activeAudioDisplay !== 'Language' ? activeAudioDisplay : 'CC'}
                  </span>
                )}
              </button>
              <button
                type="button"
                className={`pill-btn ${drawer === 'quality' ? 'primary' : 'ghost'} player-ctrl-pill tv-focusable`}
                onClick={() => setDrawer('quality')}
                title="Quality, Speed & Servers"
              >
                <Gauge size={14} />
                <span>
                  {activeLevel === -1
                    ? 'Quality'
                    : hlsLevels.find((l) => l.index === activeLevel)?.label || 'Quality'}
                </span>
                {allStreams.length > 1 && (
                  <span style={{ opacity: 0.72, fontSize: 11 }}>· {allStreams.length}</span>
                )}
              </button>
              <button
                type="button"
                className={`pill-btn ${isPiP ? 'primary' : 'ghost'} player-ctrl-pill`}
                onClick={() => void togglePiP()}
                title="Picture in Picture (P)"
              >
                <PictureInPicture2 size={15} /> <span className="player-btn-label">PiP</span>
              </button>
              <button type="button" className="icon-circle" onClick={() => void toggleFullscreen()} title="Fullscreen / Landscape (F)">
                {isFullscreen ? <Minimize size={16} /> : <Maximize size={16} />}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* NetMirror / Netflix Frosted Glass Bottom Sheet Drawers */}
      {drawer !== 'none' && (
        <div className="nm-sheet-backdrop" onClick={() => setDrawer('none')}>
          <div className="nm-sheet-card" onClick={(e) => e.stopPropagation()}>
            <div className="nm-sheet-grabber" aria-hidden="true" />
            <div className="nm-sheet-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {drawer === 'audioSubs' && <Languages size={18} style={{ color: 'var(--primary)' }} />}
                {drawer === 'quality' && <Gauge size={18} style={{ color: 'var(--primary)' }} />}
                {drawer === 'episodes' && <ListVideo size={18} style={{ color: 'var(--primary)' }} />}
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>
                  {drawer === 'audioSubs'
                    ? 'Audio & Subtitles'
                    : drawer === 'quality'
                      ? 'Quality, Speed & Servers'
                      : 'Episodes'}
                </h3>
              </div>
              <button type="button" className="icon-circle" onClick={() => setDrawer('none')} aria-label="Close">
                <X size={16} />
              </button>
            </div>

            {drawer === 'audioSubs' && (
              <div className="nm-audio-subs-grid">
                {/* Left Column: Audio */}
                <div className="nm-sheet-col">
                  <div className="nm-col-title">
                    <Languages size={13} /> Audio
                  </div>
                  <div className="nm-sheet-list thin-scrollbar">
                    {hlsAudioTracks.length > 1 &&
                      hlsAudioTracks.map((tr) => (
                        <button
                          key={`hls_${tr.index}`}
                          type="button"
                          className={`nm-option-row tv-focusable${activeHlsAudioIndex === tr.index ? ' active' : ''}`}
                          onClick={() => {
                            const canon = extractCanonicalLanguage(tr.title, tr.lang);
                            if (canon) {
                              setSelectedPreferredLang(canon);
                              selectedPreferredLangRef.current = canon;
                              void updateSettings({ preferredAudioLang: canon });
                            }
                            switchHlsAudioImmediately(tr.index, tr.title);
                            setDrawer('none');
                          }}
                        >
                          <span>{tr.title}</span>
                          <span className="badge">{tr.lang.toUpperCase()}</span>
                        </button>
                      ))}

                    {audioTracks.length > 1 &&
                      audioTracks.map((tr) => (
                        <button
                          key={`emb_${tr.index}`}
                          type="button"
                          className={`nm-option-row tv-focusable${activeAudioIndex === tr.index ? ' active' : ''}`}
                          onClick={() => {
                            manualAudioOverrideRef.current = true;
                            const canon = extractCanonicalLanguage(tr.title, tr.lang);
                            if (canon) {
                              setSelectedPreferredLang(canon);
                              selectedPreferredLangRef.current = canon;
                              void updateSettings({ preferredAudioLang: canon });
                            }
                            setActiveAudioIndex(tr.index);
                            setRemuxTrigger({
                              startSec: Math.floor(currentTime),
                              forceTranscode: false,
                              nonce: Date.now(),
                            });
                            showOsd(`Switching Audio: ${tr.title}`);
                            setDrawer('none');
                          }}
                        >
                          <span>{tr.title}</span>
                          <span className="badge">{tr.lang.toUpperCase()}</span>
                        </button>
                      ))}

                    {hlsAudioTracks.length <= 1 && audioTracks.length <= 1 && (
                      <div className="nm-option-row active" style={{ cursor: 'default' }}>
                        {audioProbeStatus === 'scanning' ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                            <Loader2 size={14} className="spin" style={{ color: 'var(--primary)' }} />
                            Scanning audio tracks...
                          </span>
                        ) : (
                          <>
                            <span>
                              {audioTracks[0]?.title ||
                                hlsAudioTracks[0]?.title ||
                                (activeStreamEnriched?.languages?.length === 1 && !activeStreamEnriched.isDualAudio
                                  ? activeStreamEnriched.languages[0]
                                  : 'Original Audio')}
                            </span>
                            <span className="badge accent">Active</span>
                          </>
                        )}
                      </div>
                    )}

                    {allStreams.some((s) => s.url !== activeStream.url && s.languages && s.languages.length > 0) && (
                      <>
                        <div className="nm-sub-label">Switch Language Server</div>
                        {(() => {
                          const seen = new Set<string>();
                          return allStreams
                            .filter((s) => s.url !== activeStream.url && s.languages && s.languages.length > 0)
                            .filter((s) => {
                              const key = `${s.provider || s.source}__${s.quality || ''}__${[...(s.languages || [])].sort().join(',')}`;
                              if (seen.has(key)) return false;
                              seen.add(key);
                              return true;
                            })
                            .slice(0, 8);
                        })().map((s, idx) => (
                          <button
                            key={`lang_mirror_${idx}`}
                            type="button"
                            className="nm-option-row tv-focusable"
                            onClick={() => {
                              switchToStream(s, s.languages?.[0] ? `Audio: ${s.languages[0]}` : undefined);
                              setDrawer('none');
                            }}
                          >
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.source}</span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                              {s.languages?.length ? <span className="badge">{s.languages.join('/')}</span> : null}
                              {s.quality && <span className="badge accent">{s.quality}</span>}
                            </div>
                          </button>
                        ))}
                      </>
                    )}

                    <div className="nm-sub-label">Default Audio Preference</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {['Original', 'Malayalam', 'Hindi', 'English', 'Tamil', 'Telugu', 'Kannada', 'Japanese', 'Korean'].map((langOpt) => {
                        const activePref = (state?.settings.preferredAudioLang || 'Original') === langOpt;
                        return (
                          <button
                            key={`pref_audio_${langOpt}`}
                            type="button"
                            className={`pill-btn${activePref ? ' primary' : ''}`}
                            style={{ padding: '4px 10px', fontSize: 11.5 }}
                            onClick={() => void applyLanguageSelection(langOpt, true)}
                          >
                            {langOpt}
                          </button>
                        );
                      })}
                    </div>

                    {audioProbeStatus === 'error' && hlsAudioTracks.length <= 1 && audioTracks.length === 0 && (
                      <button
                        type="button"
                        className="pill-btn"
                        style={{ alignSelf: 'flex-start', padding: '5px 11px', fontSize: 11.5, marginTop: 4 }}
                        onClick={() => setAudioProbeStatus('idle')}
                      >
                        Retry Audio Scan
                      </button>
                    )}
                  </div>
                </div>

                {/* Right Column: Subtitles */}
                <div className="nm-sheet-col">
                  <div className="nm-col-title" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <Captions size={13} /> Subtitles ({subtitles.length})
                    </span>
                    {subsLoading ? (
                      <Loader2 size={12} className="spin" style={{ color: 'var(--primary)' }} />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSubRetryNonce((n) => n + 1)}
                        style={{ background: 'transparent', border: 'none', color: 'var(--primary)', fontSize: 11, fontWeight: 700, cursor: 'pointer', padding: 0 }}
                      >
                        Refresh
                      </button>
                    )}
                  </div>
                  <div className="nm-sheet-list thin-scrollbar">
                    {selectedSub && (
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                          padding: '8px 10px',
                          borderRadius: 10,
                          background: 'rgba(255,255,255,0.06)',
                          marginBottom: 6,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12 }}>
                          <span>
                            Sync: <strong>{subOffsetSec >= 0 ? '+' : ''}{subOffsetSec.toFixed(1)}s</strong>
                            {remuxOffsetSec > 0 ? <span style={{ opacity: 0.65, fontSize: 10.5 }}> · Auto-locked</span> : null}
                          </span>
                          {Math.abs(subOffsetSec) >= 0.05 && (
                            <button
                              type="button"
                              onClick={resetSubOffset}
                              style={{ background: 'transparent', border: 'none', color: 'var(--primary)', fontSize: 11, fontWeight: 700, cursor: 'pointer', padding: 0 }}
                            >
                              Reset
                            </button>
                          )}
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                          {[-2, -0.5, -0.1, 0.1, 0.5, 2].map((delta) => (
                            <button
                              key={delta}
                              type="button"
                              className="pill-btn"
                              style={{ padding: '3px 7px', fontSize: 11, flex: 1, minWidth: 38, justifyContent: 'center' }}
                              onClick={() => adjustSubOffset(delta)}
                            >
                              {delta > 0 ? `+${delta}` : delta}s
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    <button
                      type="button"
                      className={`nm-option-row tv-focusable${activeSubIdx === -1 ? ' active' : ''}`}
                      onClick={() => {
                        void selectSubtitle(-1);
                        setDrawer('none');
                      }}
                    >
                      <span>Off</span>
                      {activeSubIdx === -1 && <span className="badge accent">On</span>}
                    </button>
                    {subtitles.map((sub, i) => (
                      <button
                        key={`${sub.id || i}`}
                        type="button"
                        className={`nm-option-row tv-focusable${activeSubIdx === i ? ' active' : ''}`}
                        onClick={() => {
                          void selectSubtitle(i);
                          setDrawer('none');
                        }}
                      >
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sub.label}</span>
                        <span className="badge">{sub.lang.toUpperCase()}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {drawer === 'quality' && (
              <div className="nm-quality-layout thin-scrollbar">
                {/* Dead-Simple YouTube / Netflix / NetMirror Quality Picker */}
                <div className="nm-sheet-list thin-scrollbar" style={{ maxHeight: 260 }}>
                  {qualityChoices.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className={`nm-option-row tv-focusable${opt.active ? ' active' : ''}`}
                      onClick={() => {
                        if (opt.kind === 'hls' && opt.hlsIndex !== undefined) {
                          if (hlsRef.current) hlsRef.current.currentLevel = opt.hlsIndex;
                          setActiveLevel(opt.hlsIndex);
                          showOsd(`Quality: ${opt.label}`);
                        } else if (opt.kind === 'auto') {
                          if (hlsLevels.length > 1) {
                            if (hlsRef.current) hlsRef.current.currentLevel = -1;
                            setActiveLevel(-1);
                          } else if (opt.stream && opt.stream.url !== activeStream.url) {
                            switchToStream(opt.stream, 'Quality: Auto (Best Clarity)');
                          }
                          showOsd('Quality: Auto');
                        } else if (opt.kind === 'mirror' && opt.stream) {
                          switchToStream(opt.stream, `Quality: ${opt.label}`);
                        }
                        setDrawer('none');
                      }}
                    >
                      <span>{opt.label}</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {opt.badge && <span className={`badge${opt.active ? ' accent' : ''}`}>{opt.badge}</span>}
                        {opt.active && <span style={{ fontSize: 13, color: 'var(--primary)' }}>✓</span>}
                      </div>
                    </button>
                  ))}
                </div>

                {/* Compact Speed Selector */}
                <div className="nm-sub-label">Speed</div>
                <div className="nm-chip-row">
                  {[0.75, 1, 1.25, 1.5, 2].map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      className={`pill-btn tv-focusable${speed === sp ? ' primary' : ''}`}
                      style={{ padding: '5px 12px', fontSize: 12 }}
                      onClick={() => {
                        setSpeed(sp);
                        if (videoRef.current) videoRef.current.playbackRate = sp;
                        showOsd(`Speed ${sp}x`);
                      }}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>

                {/* Collapsed Advanced Section (keeps primary sheet zero-clutter!) */}
                <button
                  type="button"
                  className="nm-option-row tv-focusable"
                  style={{ marginTop: 6, background: 'transparent' }}
                  onClick={() => setShowMoreQuality((v) => !v)}
                >
                  <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                    {showMoreQuality ? 'Hide Advanced' : `More Options · Aspect & Servers (${allStreams.length})`}
                  </span>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{showMoreQuality ? '▲' : '▼'}</span>
                </button>

                {showMoreQuality && (
                  <>
                    <div className="nm-sub-label">Aspect Ratio</div>
                    <div className="nm-chip-row">
                      {(['contain', 'cover', 'cinema', 'fill'] as AspectMode[]).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          className={`pill-btn tv-focusable${aspectMode === mode ? ' primary' : ''}`}
                          style={{ padding: '5px 11px', fontSize: 12 }}
                          onClick={() => {
                            setAspectMode(mode);
                            showOsd(`Aspect: ${ASPECT_LABELS[mode]}`);
                          }}
                        >
                          <Ratio size={12} /> {ASPECT_LABELS[mode]}
                        </button>
                      ))}
                    </div>

                    <div className="nm-sub-label" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span>Servers ({allStreams.length})</span>
                      {engineMode !== 'remux' && (
                        <button
                          type="button"
                          className="pill-btn"
                          style={{ padding: '3px 10px', fontSize: 11 }}
                          onClick={() => {
                            setRemuxTrigger({ startSec: Math.floor(currentTime), forceTranscode: false, nonce: Date.now() });
                            setDrawer('none');
                          }}
                        >
                          <Wrench size={11} /> Fix Audio
                        </button>
                      )}
                    </div>
                    <div className="nm-sheet-list thin-scrollbar" style={{ maxHeight: 160 }}>
                      {allStreams.map((s, idx) => (
                        <button
                          key={`${s.url}_${idx}`}
                          type="button"
                          className={`nm-option-row tv-focusable${s.url === activeStream.url ? ' active' : ''}`}
                          onClick={() => {
                            switchToStream(s, s.quality ? `Server: ${s.quality}` : 'Switched server');
                            setDrawer('none');
                          }}
                        >
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {idx === 0 ? '⚡ ' : ''}{s.source}
                          </span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                            {!s.isDualAudio && s.languages?.[0] && <span className="badge">{s.languages[0]}</span>}
                            {s.quality && <span className="badge accent">{s.quality}</span>}
                          </div>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {drawer === 'episodes' && (
              <div className="nm-sheet-list thin-scrollbar" style={{ maxHeight: '52vh' }}>
                {(item.episodes || []).map((ep) => (
                  <button
                    key={`${ep.season}_${ep.episode}`}
                    type="button"
                    className={`nm-option-row tv-focusable${ep.url === activeEpisode?.url ? ' active' : ''}`}
                    onClick={() => switchEpisodeInPlayer(ep)}
                  >
                    <span>
                      S{ep.season}·E{ep.episode} {ep.name}
                    </span>
                    <Play size={14} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
