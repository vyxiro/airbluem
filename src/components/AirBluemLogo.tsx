import { useEffect, useState } from 'react';

const SPLASH_SESSION_KEY = 'airbluem_intro_seen_v3';

export function AirBluemLogo({
  size = 38,
  showWordmark = false,
}: {
  size?: number;
  showWordmark?: boolean;
}) {
  return (
    <span className="ab-logo-wrap" aria-label="AirBluem">
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="ab-logo-svg"
        role="img"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="abPetalGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ff6b9d" />
            <stop offset="55%" stopColor="#f472b6" />
            <stop offset="100%" stopColor="#4ca8ff" />
          </linearGradient>
          <linearGradient id="abTrunkGrad" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#5b3248" />
            <stop offset="100%" stopColor="#9f5a78" />
          </linearGradient>
        </defs>

        {/* Subtle glowing moon/halo */}
        <circle cx="34" cy="28" r="22" fill="url(#abPetalGrad)" opacity="0.14" />

        {/* Stylized Sakura tree trunk & graceful branch */}
        <g className="ab-branch-sway">
          <path
            d="M14 56 C20 46 22 36 28 28 C33 21 42 18 52 16"
            stroke="url(#abTrunkGrad)"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M25 32 C19 29 14 26 10 22"
            stroke="url(#abTrunkGrad)"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <path
            d="M34 24 C36 17 40 12 45 9"
            stroke="url(#abTrunkGrad)"
            strokeWidth="1.9"
            strokeLinecap="round"
          />

          {/* Sakura canopy blossoms */}
          <circle cx="29" cy="19" r="9.5" fill="#ff6b9d" opacity="0.92" />
          <circle cx="40" cy="16" r="8.5" fill="#ff94bb" opacity="0.9" />
          <circle cx="20" cy="22" r="7.5" fill="#ffb3d1" opacity="0.88" />
          <circle cx="48" cy="20" r="6.5" fill="#4ca8ff" opacity="0.65" />
          <circle cx="35" cy="12" r="6.5" fill="#ffe1ec" opacity="0.92" />
          <circle cx="14" cy="25" r="5" fill="#ff7aa8" opacity="0.85" />
          <circle cx="38" cy="24" r="5.5" fill="#f9a8d4" opacity="0.88" />
        </g>

        {/* Falling sakura petals */}
        <ellipse className="ab-petal ab-p1" cx="44" cy="26" rx="3.2" ry="1.8" fill="#ffb3d1" />
        <ellipse className="ab-petal ab-p2" cx="26" cy="29" rx="2.8" ry="1.6" fill="#ff6b9d" />
        <ellipse className="ab-petal ab-p3" cx="37" cy="32" rx="2.6" ry="1.5" fill="#ffe4ef" />
        <ellipse className="ab-petal ab-p4" cx="50" cy="30" rx="2.4" ry="1.4" fill="#93c5fd" />
      </svg>

      {showWordmark && (
        <span className="ab-wordmark">
          air<span className="ab-wordmark-accent">bluem</span>
        </span>
      )}
    </span>
  );
}

const SPLASH_PETALS = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  left: `${(i * 5.6 + (i % 3) * 2.1) % 98}%`,
  delay: `${(i * 0.14).toFixed(2)}s`,
  dur: `${(2.4 + (i % 4) * 0.45).toFixed(2)}s`,
  size: 7 + (i % 5) * 2.2,
  blue: i % 5 === 0,
}));

export function SakuraSplashIntro({ onDone }: { onDone: () => void }) {
  const [fading, setFading] = useState(false);
  const [useVideo, setUseVideo] = useState(true);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(SPLASH_SESSION_KEY) === '1') {
        onDone();
        return;
      }
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
        onDone();
        return;
      }
    } catch {
      // continue
    }

    const fadeTimer = window.setTimeout(() => setFading(true), 1950);
    const doneTimer = window.setTimeout(() => {
      try {
        sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
      } catch {
        // ignore
      }
      onDone();
    }, 2400);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onDone]);

  const skip = () => {
    try {
      sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
    } catch {
      // ignore
    }
    onDone();
  };

  return (
    <div className={`ab-splash${fading ? ' fading' : ''}`} role="presentation">
      {/* Optional custom intro video slot: drop your sakura video at public/intro.mp4 */}
      {useVideo ? (
        <video
          src="/intro.mp4"
          autoPlay
          muted
          playsInline
          onError={() => setUseVideo(false)}
          onEnded={skip}
          className="ab-splash-video"
        />
      ) : null}

      {!useVideo && (
        <>
          <div className="ab-splash-petals" aria-hidden="true">
            {SPLASH_PETALS.map((p) => (
              <span
                key={p.id}
                className="ab-falling-petal"
                style={{
                  left: p.left,
                  width: p.size,
                  height: p.size * 0.62,
                  animationDelay: p.delay,
                  animationDuration: p.dur,
                  background: p.blue
                    ? 'linear-gradient(135deg, #93c5fd, #4ca8ff)'
                    : 'linear-gradient(135deg, #ffe4ef, #ff6b9d)',
                }}
              />
            ))}
          </div>

          <div className="ab-splash-center">
            <AirBluemLogo size={108} />
            <div className="ab-splash-brand">
              air<span>bluem</span>
            </div>
            <div className="ab-splash-tag">Cinema Beyond</div>
          </div>
        </>
      )}

      <button type="button" className="pill-btn ghost ab-splash-skip" onClick={skip}>
        Skip
      </button>
    </div>
  );
}
