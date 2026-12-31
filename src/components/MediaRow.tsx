import { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Film, Play, X } from 'lucide-react';
import type { MediaItem, WatchHistoryEntry } from '../types';
import { godSpeedApi } from '../api/client';
import { useApp } from '../context/AppContext';

const prewarmedCardIds = new Set<string>();

function triggerCardPrewarm(item: MediaItem) {
  if (!item?.title || !navigator.onLine || prewarmedCardIds.has(item.id)) return;
  prewarmedCardIds.add(item.id);
  godSpeedApi.prewarm({
    title: item.title,
    imdbId: item.imdbId,
    tmdbId: item.tmdbId,
    type: item.type,
  });
}

export function MediaCard({
  item,
  subtitle,
  onClick,
  onQuickPlay,
  eager = false,
}: {
  item: MediaItem;
  subtitle?: string;
  onClick: (item: MediaItem) => void;
  onQuickPlay?: (item: MediaItem) => void;
  eager?: boolean;
}) {
  const [imgError, setImgError] = useState(false);
  const [fallbackSrc, setFallbackSrc] = useState<string | null>(null);
  const { state } = useApp();
  const showTitle = (state?.settings.titlePosition || 'below') !== 'hidden';
  const hoverTimerRef = useRef<number | null>(null);
  const effectiveSrc = fallbackSrc || item.posterUrl;

  return (
    <article
      className="media-card"
      onClick={() => onClick(item)}
      onPointerEnter={() => {
        hoverTimerRef.current = window.setTimeout(() => triggerCardPrewarm(item), 180);
      }}
      onPointerLeave={() => {
        if (hoverTimerRef.current) {
          window.clearTimeout(hoverTimerRef.current);
          hoverTimerRef.current = null;
        }
      }}
      onTouchStart={() => triggerCardPrewarm(item)}
    >
      <div className="media-poster-wrap">
        {effectiveSrc && !imgError ? (
          <img
            src={effectiveSrc}
            alt={item.title}
            className={`media-poster${eager ? '' : ' fade-in'}`}
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            onLoad={(e) => {
              if (e.currentTarget.naturalWidth <= 2 && !fallbackSrc && !effectiveSrc.startsWith('/api/poster')) {
                setFallbackSrc(
                  `/api/poster?url=${encodeURIComponent(effectiveSrc)}&imdb=${encodeURIComponent(item.imdbId || '')}&title=${encodeURIComponent(item.title)}&year=${encodeURIComponent(String(item.year || ''))}`,
                );
              }
            }}
            onError={() => {
              if (!fallbackSrc && !effectiveSrc.startsWith('/api/poster')) {
                setFallbackSrc(
                  `/api/poster?url=${encodeURIComponent(effectiveSrc)}&imdb=${encodeURIComponent(item.imdbId || '')}&title=${encodeURIComponent(item.title)}&year=${encodeURIComponent(String(item.year || ''))}`,
                );
              } else {
                setImgError(true);
              }
            }}
          />
        ) : (
          <div
            style={{
              width: '100%',
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              padding: 12,
              textAlign: 'center',
              color: 'var(--text-muted)',
              background: 'linear-gradient(145deg, var(--surface), var(--surface-2))',
            }}
          >
            <Film size={26} />
            <span style={{ fontSize: 12, fontWeight: 600 }}>{item.title}</span>
          </div>
        )}
        {onQuickPlay && (
          <button
            type="button"
            className="card-quick-play"
            aria-label={`Fast play ${item.title}`}
            title="Fast Play · Zero Buffer"
            onClick={(e) => {
              e.stopPropagation();
              onQuickPlay(item);
            }}
          >
            <Play size={13} fill="currentColor" />
          </button>
        )}
      </div>
      {showTitle && <p className="media-title">{subtitle ? `${item.title} · ${subtitle}` : item.title}</p>}
    </article>
  );
}

export function ContinueWatchingCard({
  entry,
  onOpen,
  onRemove,
}: {
  entry: WatchHistoryEntry;
  onOpen: (item: MediaItem) => void;
  onRemove: (id: string) => void;
}) {
  const pct = entry.durationSec > 0 ? Math.min(100, Math.max(4, Math.round((entry.positionSec / entry.durationSec) * 100))) : 10;
  const sourceLabel = entry.item.extensionPackage || entry.item.sourceOrigin.toUpperCase();

  return (
    <div className="cw-card" onClick={() => onOpen(entry.item)}>
      {entry.item.posterUrl ? (
        <div style={{ position: 'relative', width: 78, flexShrink: 0 }}>
          <img src={entry.item.posterUrl} alt={entry.item.title} className="cw-poster" style={{ width: '100%' }} loading="lazy" decoding="async" />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(0,0,0,0.3)',
              display: 'grid',
              placeItems: 'center',
            }}
          >
            <span
              style={{
                width: 30,
                height: 30,
                borderRadius: 999,
                background: 'rgba(68,138,255,0.92)',
                color: '#fff',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <Play size={13} fill="currentColor" />
            </span>
          </div>
        </div>
      ) : (
        <div className="cw-poster" style={{ display: 'grid', placeItems: 'center' }}>
          <Film size={22} />
        </div>
      )}
      <div className="cw-body">
        <div style={{ paddingRight: 20 }}>
          <div
            style={{
              fontWeight: 700,
              fontSize: 14,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {entry.item.title}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
            <span className="badge" style={{ fontSize: 10 }}>
              {sourceLabel}
            </span>
            <span style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 600 }}>
              {entry.item.type.toUpperCase()}
            </span>
          </div>
        </div>

        <div>
          <div
            style={{
              height: 4,
              width: '100%',
              borderRadius: 999,
              background: 'rgba(255,255,255,0.22)',
              overflow: 'hidden',
              marginBottom: 4,
            }}
          >
            <div style={{ width: `${pct}%`, height: '100%', background: '#ffffff' }} />
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            {entry.season && entry.episode ? `S${entry.season} · E${entry.episode} · ` : ''}
            {pct}% watched
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onRemove(entry.id);
        }}
        title="Remove"
        style={{
          position: 'absolute',
          top: 8,
          right: 8,
          width: 22,
          height: 22,
          borderRadius: 999,
          border: 'none',
          background: 'rgba(255,255,255,0.1)',
          color: 'var(--text-muted)',
          display: 'grid',
          placeItems: 'center',
          cursor: 'pointer',
        }}
      >
        <X size={12} />
      </button>
    </div>
  );
}

export function MediaRow({
  title,
  items,
  onSelect,
  onQuickPlay,
  onViewAll,
  badge,
}: {
  title: string;
  items: MediaItem[];
  onSelect: (item: MediaItem) => void;
  onQuickPlay?: (item: MediaItem) => void;
  onViewAll?: () => void;
  badge?: string;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);

  if (items.length === 0) return null;

  return (
    <section className="shelf">
      <div className="shelf-header">
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
          <div className="shelf-title-wrap">
            <h2 className="shelf-title">{title}</h2>
            <span className="shelf-underline" />
          </div>
          {badge && (
            <span className="badge" style={{ marginTop: 3 }}>
              {badge}
            </span>
          )}
        </div>
        {onViewAll && (
          <button type="button" className="view-all-pill" onClick={onViewAll}>
            View All <ChevronRight size={14} />
          </button>
        )}
      </div>

      <div className="shelf-scroll-outer">
        <button
          type="button"
          className="shelf-scroll-btn left"
          aria-label={`Scroll ${title} left`}
          onClick={() => scrollerRef.current?.scrollBy({ left: -620, behavior: 'smooth' })}
        >
          <ChevronLeft size={18} />
        </button>
        <div ref={scrollerRef} className="shelf-scroll no-scrollbar">
          {items.map((item) => (
            <MediaCard key={item.id} item={item} onClick={onSelect} onQuickPlay={onQuickPlay} />
          ))}
        </div>
        <button
          type="button"
          className="shelf-scroll-btn right"
          aria-label={`Scroll ${title} right`}
          onClick={() => scrollerRef.current?.scrollBy({ left: 620, behavior: 'smooth' })}
        >
          <ChevronRight size={18} />
        </button>
      </div>
    </section>
  );
}

function TopTenPoster({ item }: { item: MediaItem }) {
  const [fallbackSrc, setFallbackSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const effectiveSrc = fallbackSrc || item.posterUrl;
  const proxyUrl = `/api/poster?url=${encodeURIComponent(item.posterUrl || '')}&imdb=${encodeURIComponent(item.imdbId || '')}&title=${encodeURIComponent(item.title)}&year=${encodeURIComponent(String(item.year || ''))}`;

  if (!effectiveSrc || failed) {
    return (
      <div
        className="media-poster"
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          padding: 10,
          textAlign: 'center',
          background: 'var(--surface-glass)',
          color: 'var(--text-muted)',
        }}
      >
        <Film size={22} />
        <span style={{ fontSize: 11, fontWeight: 600 }}>{item.title}</span>
      </div>
    );
  }

  return (
    <img
      src={effectiveSrc}
      alt={item.title}
      className="media-poster fade-in"
      loading="eager"
      decoding="async"
      onLoad={(e) => {
        if (e.currentTarget.naturalWidth <= 2 && !fallbackSrc && !effectiveSrc.startsWith('/api/poster')) {
          setFallbackSrc(proxyUrl);
        }
      }}
      onError={() => {
        if (!fallbackSrc && !effectiveSrc.startsWith('/api/poster')) {
          setFallbackSrc(proxyUrl);
        } else {
          setFailed(true);
        }
      }}
    />
  );
}

export function TopTenRow({
  title = 'Top 10 Today',
  items,
  onSelect,
}: {
  title?: string;
  items: MediaItem[];
  onSelect: (item: MediaItem) => void;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const top = items.slice(0, 10);
  if (top.length === 0) return null;

  return (
    <section className="shelf">
      <div className="shelf-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div className="shelf-title-wrap">
            <h2 className="shelf-title">{title}</h2>
            <span className="shelf-underline" />
          </div>
          <span className="badge accent">HOT</span>
        </div>
      </div>

      <div className="shelf-scroll-outer">
        <button
          type="button"
          className="shelf-scroll-btn left"
          aria-label={`Scroll ${title} left`}
          onClick={() => scrollerRef.current?.scrollBy({ left: -620, behavior: 'smooth' })}
        >
          <ChevronLeft size={18} />
        </button>
        <div ref={scrollerRef} className="shelf-scroll no-scrollbar" style={{ gap: 18 }}>
          {top.map((item, idx) => (
            <div
              key={item.id}
              className="top10-card tv-focusable"
              tabIndex={0}
              role="button"
              onClick={() => onSelect(item)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelect(item);
                }
              }}
            >
              <span className="top10-rank" aria-hidden="true">
                {idx + 1}
              </span>
              <div className="top10-poster-wrap">
                <TopTenPoster item={item} />
              </div>
            </div>
          ))}
        </div>
        <button
          type="button"
          className="shelf-scroll-btn right"
          aria-label={`Scroll ${title} right`}
          onClick={() => scrollerRef.current?.scrollBy({ left: 620, behavior: 'smooth' })}
        >
          <ChevronRight size={18} />
        </button>
      </div>
    </section>
  );
}
