import { useEffect, useState } from 'react';

const SPLASH_SESSION_KEY = 'airbluem_intro_seen_v3_1';

// B · Play Prism — Ultra-sharp icon for Sidebar, Favicon, PWA & APK launcher
export function AirBluemPrismIcon({ size = 38 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="ab-prism-svg"
      role="img"
      aria-label="AirBluem"
    >
      <defs>
        <linearGradient id="abBGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ff6b9d" />
          <stop offset="52%" stopColor="#c084fc" />
          <stop offset="100%" stopColor="#4ca8ff" />
        </linearGradient>
        <linearGradient id="abBPlay" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#60a5fa" />
          <stop offset="100%" stopColor="#38bdf8" />
        </linearGradient>
      </defs>
      <rect x="6" y="6" width="84" height="84" rx="24" fill="#0b0712" stroke="url(#abBGrad)" strokeWidth="2.8" />
      <path d="M23 64 C19 41 36 21 60 21 C66 21 71 22 75 25" stroke="url(#abBGrad)" strokeWidth="3.4" strokeLinecap="round" />
      <path d="M39 33 L68 49 L39 65 Z" fill="url(#abBPlay)" />
      <g className="ab-prism-flower" transform="translate(68 27)">
        <path d="M0-11 C4-9 5-3 0 0 C-5-3 -4-9 0-11Z" fill="#ff6b9d" />
        <path d="M0-11 C4-9 5-3 0 0 C-5-3 -4-9 0-11Z" fill="#ff8ab5" transform="rotate(72)" />
        <path d="M0-11 C4-9 5-3 0 0 C-5-3 -4-9 0-11Z" fill="#ffb3d1" transform="rotate(144)" />
        <path d="M0-11 C4-9 5-3 0 0 C-5-3 -4-9 0-11Z" fill="#ff6b9d" transform="rotate(216)" />
        <path d="M0-11 C4-9 5-3 0 0 C-5-3 -4-9 0-11Z" fill="#ffe1ec" transform="rotate(288)" />
        <circle r="2.7" fill="#fef08a" />
      </g>
      <ellipse className="ab-petal ab-p1" cx="56" cy="40" rx="2.9" ry="1.6" fill="#ffc4dc" />
      <ellipse className="ab-petal ab-p3" cx="62" cy="54" rx="2.6" ry="1.5" fill="#7dd3fc" />
    </svg>
  );
}

// C · Branch Wordmark — Top header & brand lockup
export function AirBluemWordmark({ height = 38 }: { height?: number }) {
  const width = Math.round(height * 2.9);
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 280 96"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="ab-wordmark-svg"
      role="img"
      aria-label="AirBluem"
    >
      <defs>
        <linearGradient id="abWGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#ff6b9d" />
          <stop offset="52%" stopColor="#c084fc" />
          <stop offset="100%" stopColor="#4ca8ff" />
        </linearGradient>
        <linearGradient id="abWBark" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#8c4363" />
          <stop offset="100%" stopColor="#c06d92" />
        </linearGradient>
      </defs>
      <g className="ab-branch-sway">
        <path d="M24 34 C82 10 160 10 232 23 C246 25 256 23 264 20" stroke="url(#abWBark)" strokeWidth="3" strokeLinecap="round" />
        <path d="M100 18 C114 9 128 6 142 5" stroke="url(#abWBark)" strokeWidth="2" strokeLinecap="round" />
        <circle cx="62" cy="21" r="6.2" fill="#ff6b9d" />
        <circle cx="72" cy="16" r="4.8" fill="#ffc4dc" />
        <circle cx="142" cy="7" r="5.4" fill="#ff8ab5" />
        <circle cx="186" cy="16" r="6.2" fill="#ffb3d1" />
        <circle cx="232" cy="22" r="5.6" fill="#4ca8ff" />
        <circle cx="252" cy="19" r="4" fill="#bae6fd" />
      </g>
      <ellipse className="ab-petal ab-p1" cx="148" cy="24" rx="3.8" ry="2" fill="#ffb3d1" />
      <ellipse className="ab-petal ab-p2" cx="212" cy="28" rx="3.4" ry="1.8" fill="#93c5fd" />
      <ellipse className="ab-petal ab-p4" cx="102" cy="22" rx="3.1" ry="1.7" fill="#ffe4ef" />
      <text
        x="140"
        y="68"
        textAnchor="middle"
        fontSize="42"
        fontWeight="900"
        letterSpacing="-1.4"
        fill="#f9fafb"
        fontFamily="Outfit, system-ui, -apple-system, sans-serif"
      >
        air<tspan fill="url(#abWGrad)">bluem</tspan>
      </text>
      <path d="M62 79 Q140 87 218 79" stroke="url(#abWGrad)" strokeWidth="2.4" strokeLinecap="round" opacity="0.82" />
    </svg>
  );
}

// A1 · Moonlit Torii Crest — Flagship animated Sakura Tree with falling leaves as the centerpiece
export function AirBluemLogo({ size = 128 }: { size?: number; showWordmark?: boolean }) {
  return (
    <span className="ab-logo-wrap" aria-label="AirBluem">
      <svg
        width={size}
        height={size}
        viewBox="0 0 200 200"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="ab-logo-svg"
        role="img"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="a1Bark" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#22101a" />
            <stop offset="48%" stopColor="#5a2640" />
            <stop offset="100%" stopColor="#b55d84" />
          </linearGradient>
          <linearGradient id="a1Sakura" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fff4f8" />
            <stop offset="52%" stopColor="#ff8ab6" />
            <stop offset="100%" stopColor="#db2777" />
          </linearGradient>
          <linearGradient id="a1SakuraSoft" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="58%" stopColor="#ffc2da" />
            <stop offset="100%" stopColor="#f472b6" />
          </linearGradient>
          <linearGradient id="a1Bluem" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#eff6ff" />
            <stop offset="50%" stopColor="#7dd3fc" />
            <stop offset="100%" stopColor="#3b82f6" />
          </linearGradient>
          <linearGradient id="a1Aurora" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ff6b9d" />
            <stop offset="48%" stopColor="#c084fc" />
            <stop offset="100%" stopColor="#4ca8ff" />
          </linearGradient>
          <radialGradient id="a1MoonOrb" cx="46%" cy="40%" r="54%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="46%" stopColor="#ffe6f1" />
            <stop offset="76%" stopColor="#ff8ab6" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#4ca8ff" stopOpacity="0" />
          </radialGradient>

          <g id="a1Sakura5">
            <path d="M0-10 C3.6-10 5.4-6.2 3.2-2.6 L0 0 L-3.2-2.6 C-5.4-6.2 -3.6-10 0-10" fill="url(#a1Sakura)" />
            <path d="M0-10 C3.6-10 5.4-6.2 3.2-2.6 L0 0 L-3.2-2.6 C-5.4-6.2 -3.6-10 0-10" fill="url(#a1SakuraSoft)" transform="rotate(72)" />
            <path d="M0-10 C3.6-10 5.4-6.2 3.2-2.6 L0 0 L-3.2-2.6 C-5.4-6.2 -3.6-10 0-10" fill="url(#a1Sakura)" transform="rotate(144)" />
            <path d="M0-10 C3.6-10 5.4-6.2 3.2-2.6 L0 0 L-3.2-2.6 C-5.4-6.2 -3.6-10 0-10" fill="url(#a1SakuraSoft)" transform="rotate(216)" />
            <path d="M0-10 C3.6-10 5.4-6.2 3.2-2.6 L0 0 L-3.2-2.6 C-5.4-6.2 -3.6-10 0-10" fill="url(#a1Sakura)" transform="rotate(288)" />
            <circle r="2.3" fill="#be123c" opacity="0.65" />
            <circle cx="0" cy="-2.8" r="0.65" fill="#fef08a" />
            <circle cx="2.7" cy="-0.9" r="0.65" fill="#fef08a" />
            <circle cx="1.6" cy="2.3" r="0.65" fill="#fef08a" />
            <circle cx="-1.6" cy="2.3" r="0.65" fill="#fef08a" />
            <circle cx="-2.7" cy="-0.9" r="0.65" fill="#fef08a" />
          </g>

          <g id="a1SakuraBlue5">
            <path d="M0-9 C3.2-9 4.8-5.6 2.8-2.3 L0 0 L-2.8-2.3 C-4.8-5.6 -3.2-9 0-9" fill="url(#a1Bluem)" />
            <path d="M0-9 C3.2-9 4.8-5.6 2.8-2.3 L0 0 L-2.8-2.3 C-4.8-5.6 -3.2-9 0-9" fill="url(#a1Bluem)" transform="rotate(72)" />
            <path d="M0-9 C3.2-9 4.8-5.6 2.8-2.3 L0 0 L-2.8-2.3 C-4.8-5.6 -3.2-9 0-9" fill="url(#a1Bluem)" transform="rotate(144)" />
            <path d="M0-9 C3.2-9 4.8-5.6 2.8-2.3 L0 0 L-2.8-2.3 C-4.8-5.6 -3.2-9 0-9" fill="url(#a1Bluem)" transform="rotate(216)" />
            <path d="M0-9 C3.2-9 4.8-5.6 2.8-2.3 L0 0 L-2.8-2.3 C-4.8-5.6 -3.2-9 0-9" fill="url(#a1Bluem)" transform="rotate(288)" />
            <circle r="1.9" fill="#fff" />
          </g>

          {/* Realistic notched falling sakura petal/leaf */}
          <path id="a1LeafPetal" d="M0-5 C2.8-3.4 3.4 1 1.3 4 L0 2.8 L-1.3 4 C-3.4 1 -2.8-3.4 0-5Z" />

          <clipPath id="a1CircClip">
            <circle cx="100" cy="100" r="82" />
          </clipPath>
        </defs>

        {/* Outer aurora crest rings */}
        <circle cx="100" cy="100" r="88" stroke="url(#a1Aurora)" strokeWidth="1.2" opacity="0.42" />
        <circle cx="100" cy="100" r="83" stroke="url(#a1Aurora)" strokeWidth="2.4" />

        <g clipPath="url(#a1CircClip)">
          <circle cx="100" cy="100" r="82" fill="#0e0718" />
          <ellipse cx="100" cy="148" rx="90" ry="38" fill="#182542" opacity="0.52" />

          {/* Glowing Moon */}
          <circle className="ab-moon-breathe" cx="106" cy="84" r="56" fill="url(#a1MoonOrb)" />
          <circle cx="106" cy="82" r="36" fill="#fff3f8" opacity="0.92" />

          {/* Twinkling stars */}
          <circle className="ab-twinkle" cx="44" cy="48" r="1.5" fill="#fff" />
          <circle className="ab-twinkle ab-tw2" cx="152" cy="46" r="1.6" fill="#bae6fd" />
          <circle className="ab-twinkle ab-tw3" cx="164" cy="84" r="1.3" fill="#fbcfe8" />

          {/* Torii gate silhouette */}
          <g opacity="0.92">
            <path d="M98 118 H144" stroke="#2c1222" strokeWidth="4" strokeLinecap="round" />
            <path d="M103 125 H139" stroke="#2c1222" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M108 118 V146 M134 118 V146" stroke="#2c1222" strokeWidth="3.2" />
            <path d="M108 119 V124 M134 119 V124" stroke="#ff6b9d" strokeWidth="1.2" opacity="0.78" />
          </g>

          {/* Drifting cloud wisp */}
          <path className="ab-cloud-drift" d="M24 104 Q56 96 86 105 Q106 109 124 102" stroke="#ffe4ef" strokeWidth="3" strokeLinecap="round" opacity="0.22" />

          {/* Moonlit water + ripples */}
          <rect x="18" y="146" width="164" height="44" fill="#0c1326" opacity="0.92" />
          <ellipse className="ab-ripple" cx="114" cy="153" rx="34" ry="2.2" fill="#ff8ab6" />
          <ellipse className="ab-ripple ab-ripple2" cx="108" cy="161" rx="22" ry="1.8" fill="#7dd3fc" />
          <ellipse className="ab-ripple" cx="118" cy="169" rx="14" ry="1.3" fill="#fff" />

          {/* Painterly Sakura tree */}
          <g className="ab-tree-sway">
            <path
              d="M40 156 C54 134 52 110 64 90 C74 72 95 60 124 54 C142 50 156 50 168 45 L167 41 C153 45 137 45 117 48 C87 53 66 67 54 88 C42 108 42 132 24 156 Z"
              fill="url(#a1Bark)"
            />
            <path d="M62 88 C49 74 34 68 20 66 C34 63 50 67 65 81 Z" fill="url(#a1Bark)" />
            <path d="M84 62 C88 45 96 34 108 26 C99 35 92 46 89 60 Z" fill="url(#a1Bark)" />

            <use href="#a1Sakura5" transform="translate(74 62) scale(1.8)" />
            <use href="#a1Sakura5" transform="translate(50 68) scale(1.6)" />
            <use href="#a1Sakura5" transform="translate(98 46) scale(1.7)" />
            <use href="#a1Sakura5" transform="translate(122 50) scale(1.45)" />
            <use href="#a1SakuraBlue5" transform="translate(150 45) scale(1.55)" />
            <use href="#a1SakuraBlue5" transform="translate(132 34) scale(1.25)" />
            <use href="#a1Sakura5" transform="translate(64 44) scale(1.3)" />
            <use href="#a1Sakura5" transform="translate(34 56) scale(1.25)" />
            <use href="#a1Sakura5" transform="translate(88 68) scale(1.2)" />
            <use href="#a1Sakura5" transform="translate(110 62) scale(1.05)" />
            <use href="#a1SakuraBlue5" transform="translate(164 56) scale(1.1)" />
            <use href="#a1Sakura5" transform="translate(46 84) scale(1.05)" />
          </g>

          {/* CENTERPIECE: 14 layered falling sakura leaves/petals swirling across moon & Torii */}
          <use href="#a1LeafPetal" fill="#ffd6e7" className="ab-leaf ab-l1" transform="translate(148 54) scale(1.45)" />
          <use href="#a1LeafPetal" fill="#ff6b9d" className="ab-leaf ab-l2" transform="translate(124 62) scale(1.2)" />
          <use href="#a1LeafPetal" fill="#7dd3fc" className="ab-leaf ab-l3" transform="translate(162 48) scale(1.15)" />
          <use href="#a1LeafPetal" fill="#fff0f6" className="ab-leaf ab-l4" transform="translate(94 68) scale(1.05)" />
          <use href="#a1LeafPetal" fill="#ff8ab6" className="ab-leaf ab-l5" transform="translate(138 76) scale(1.3)" />
          <use href="#a1LeafPetal" fill="#bae6fd" className="ab-leaf ab-l6" transform="translate(76 74) scale(0.95)" />
          <use href="#a1LeafPetal" fill="#ffc4dc" className="ab-leaf ab-l7" transform="translate(170 68) scale(1.0)" />
          <use href="#a1LeafPetal" fill="#f9a8d4" className="ab-leaf ab-l8" transform="translate(108 50) scale(1.2)" />
          <use href="#a1LeafPetal" fill="#ffe4ef" className="ab-leaf ab-l9" transform="translate(154 84) scale(1.12)" />
          <use href="#a1LeafPetal" fill="#93c5fd" className="ab-leaf ab-l10" transform="translate(130 42) scale(0.92)" />
          <use href="#a1LeafPetal" fill="#ff7aa8" className="ab-leaf ab-l11" transform="translate(86 52) scale(1.1)" />
          <use href="#a1LeafPetal" fill="#ffffff" className="ab-leaf ab-l12" transform="translate(116 86) scale(0.88)" />
          <use href="#a1LeafPetal" fill="#ffb3d1" className="ab-leaf ab-l13" transform="translate(142 96) scale(1.05)" />
          <use href="#a1LeafPetal" fill="#bae6fd" className="ab-leaf ab-l14" transform="translate(64 60) scale(0.82)" />
        </g>
      </svg>
    </span>
  );
}

// Full-screen splash with 32 swirling falling sakura leaves across 3 depth planes
const SPLASH_LEAVES = Array.from({ length: 32 }, (_, i) => ({
  id: i,
  left: `${(i * 3.4 + (i % 5) * 3.2) % 100}%`,
  delay: `${(i * 0.11).toFixed(2)}s`,
  dur: `${(2.6 + (i % 5) * 0.45).toFixed(2)}s`,
  size: 9 + (i % 6) * 2.8,
  depth: i % 3, // 0 far soft, 1 mid crisp, 2 near glowing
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

    const fadeTimer = window.setTimeout(() => setFading(true), 2350);
    const doneTimer = window.setTimeout(() => {
      try {
        sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
      } catch {
        // ignore
      }
      onDone();
    }, 2800);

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
            {SPLASH_LEAVES.map((p) => (
              <span
                key={p.id}
                className={`ab-falling-petal ab-depth-${p.depth}`}
                style={{
                  left: p.left,
                  width: p.size,
                  height: p.size * 0.68,
                  animationDelay: p.delay,
                  animationDuration: p.dur,
                  background: p.blue
                    ? 'linear-gradient(135deg, #e0f2fe, #4ca8ff)'
                    : 'linear-gradient(135deg, #fff0f6, #ff6b9d)',
                }}
              />
            ))}
          </div>

          <div className="ab-splash-center">
            <AirBluemLogo size={172} />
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
