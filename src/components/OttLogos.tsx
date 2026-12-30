import type { ReactNode } from 'react';

export type OttLogoId =
  | 'all'
  | 'nfx'
  | 'amp'
  | 'dnp'
  | 'atp'
  | 'hbm'
  | 'hstzee'
  | 'mubi'
  | 'cru'
  | 'imdb'
  | 'rt'
  | 'anime';

interface OttLogoProps {
  id: OttLogoId;
}

export function OttBrandLogo({ id }: OttLogoProps): ReactNode {
  switch (id) {
    case 'all':
      return (
        <span className="ott-logo-inner" style={{ gap: 7 }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <rect x="2.5" y="2.5" width="8.5" height="8.5" rx="2.6" fill="url(#abAllGrad)" />
            <rect x="13" y="2.5" width="8.5" height="8.5" rx="2.6" fill="url(#abAllGrad)" opacity="0.82" />
            <rect x="2.5" y="13" width="8.5" height="8.5" rx="2.6" fill="url(#abAllGrad)" opacity="0.82" />
            <rect x="13" y="13" width="8.5" height="8.5" rx="2.6" fill="url(#abAllGrad)" opacity="0.6" />
            <defs>
              <linearGradient id="abAllGrad" x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">
                <stop stopColor="#ff6b9d" />
                <stop offset="1" stopColor="#4ca8ff" />
              </linearGradient>
            </defs>
          </svg>
          <span className="ott-wordmark-text">All Apps</span>
        </span>
      );

    case 'nfx':
      return (
        <svg className="ott-brand-svg" viewBox="0 0 112 30" height="22" role="img" aria-label="Netflix">
          <defs>
            <linearGradient id="nfxRed" x1="0" y1="0" x2="0" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#ff1e29" />
              <stop offset="1" stopColor="#b20710" />
            </linearGradient>
          </defs>
          <path d="M5 27.5 Q56 21.8 107 27.5 L107 29 Q56 23.8 5 29 Z" fill="#e50914" opacity="0.35" />
          <text
            x="56"
            y="22.5"
            textAnchor="middle"
            fill="url(#nfxRed)"
            fontFamily="'Arial Black', 'Impact', 'Helvetica Neue', sans-serif"
            fontWeight="900"
            fontSize="22.5"
            letterSpacing="0.8"
          >
            NETFLIX
          </text>
        </svg>
      );

    case 'amp':
      return (
        <svg className="ott-brand-svg" viewBox="0 0 108 34" height="25" role="img" aria-label="Prime Video">
          <text
            x="54"
            y="18"
            textAnchor="middle"
            fill="#ffffff"
            fontFamily="'Outfit', 'Helvetica Neue', Arial, sans-serif"
            fontWeight="800"
            fontSize="16.5"
            letterSpacing="-0.3"
          >
            prime video
          </text>
          <path
            d="M23 23.2 Q54 32.5 85 23"
            fill="none"
            stroke="#00a8e1"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d="M80.5 21.6 L86.5 22.8 L83.4 28"
            fill="none"
            stroke="#00a8e1"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'dnp':
      return (
        <svg className="ott-brand-svg" viewBox="0 0 108 34" height="25" role="img" aria-label="Disney+">
          <defs>
            <linearGradient id="dnpArc" x1="12" y1="16" x2="88" y2="6" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#0ea5e9" stopOpacity="0.2" />
              <stop offset="0.65" stopColor="#38bdf8" />
              <stop offset="1" stopColor="#e0f2fe" />
            </linearGradient>
          </defs>
          <path
            d="M14 14 C34 1, 68 1, 86 11.5"
            fill="none"
            stroke="url(#dnpArc)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="87.5" cy="12" r="1.9" fill="#e0f2fe" />
          <text
            x="48"
            y="27"
            textAnchor="middle"
            fill="#ffffff"
            fontFamily="Georgia, 'Times New Roman', serif"
            fontWeight="700"
            fontStyle="italic"
            fontSize="20.5"
            letterSpacing="0.1"
          >
            Disney
          </text>
          <path
            d="M88 15 V26 M82.5 20.5 H93.5"
            stroke="#38bdf8"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'atp':
      return (
        <svg className="ott-brand-svg" viewBox="0 0 92 32" height="24" role="img" aria-label="Apple TV+">
          <g transform="translate(8 3) scale(0.92)" fill="#f8fafc">
            <path d="M16.95 13.06c-.03-2.96 2.42-4.38 2.53-4.45-1.38-2.02-3.53-2.3-4.29-2.33-1.82-.19-3.56 1.08-4.49 1.08-.93 0-2.36-1.05-3.88-1.02-1.99.03-3.83 1.16-4.85 2.95-2.07 3.59-.53 8.9 1.48 11.81.99 1.43 2.16 3.03 3.7 2.97 1.48-.06 2.04-.96 3.84-.96 1.79 0 2.3.96 3.86.93 1.6-.03 2.61-1.45 3.58-2.89 1.13-1.65 1.6-3.25 1.62-3.33-.04-.02-3.07-1.18-3.1-4.76z" />
            <path d="M14.01 4.46c.82-.99 1.37-2.37 1.22-3.75-1.18.05-2.61.79-3.45 1.78-.75.87-1.41 2.28-1.24 3.63 1.31.1 2.65-.67 3.47-1.66z" />
          </g>
          <text
            x="56"
            y="24"
            textAnchor="middle"
            fill="#f8fafc"
            fontFamily="'Outfit', -apple-system, 'Helvetica Neue', Arial, sans-serif"
            fontWeight="700"
            fontSize="21.5"
            letterSpacing="-0.5"
          >
            tv+
          </text>
        </svg>
      );

    case 'hbm':
      return (
        <svg className="ott-brand-svg" viewBox="0 0 88 30" height="22" role="img" aria-label="Max">
          <defs>
            <linearGradient id="maxGlow" x1="0" y1="0" x2="88" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#a5b4fc" />
              <stop offset="0.5" stopColor="#6366f1" />
              <stop offset="1" stopColor="#38bdf8" />
            </linearGradient>
          </defs>
          <text
            x="44"
            y="23"
            textAnchor="middle"
            fill="#ffffff"
            fontFamily="'Outfit', 'Helvetica Neue', Arial, sans-serif"
            fontWeight="900"
            fontSize="25"
            letterSpacing="0.8"
          >
            max
          </text>
          <circle cx="46.2" cy="15.8" r="2.6" fill="url(#maxGlow)" />
        </svg>
      );

    case 'hstzee':
      return (
        <svg className="ott-brand-svg" viewBox="0 0 116 32" height="24" role="img" aria-label="Hotstar+">
          <defs>
            <linearGradient id="hsStar" x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#ec4899" />
              <stop offset="0.55" stopColor="#8b5cf6" />
              <stop offset="1" stopColor="#0ea5e9" />
            </linearGradient>
          </defs>
          <path
            d="M15 3.5 L18.3 11.4 L26.8 12.1 L20.2 17.6 L22.3 26 L15 21.4 L7.7 26 L9.8 17.6 L3.2 12.1 L11.7 11.4 Z"
            fill="url(#hsStar)"
          />
          <text
            x="70"
            y="21.5"
            textAnchor="middle"
            fill="#f8fafc"
            fontFamily="'Outfit', 'Helvetica Neue', Arial, sans-serif"
            fontWeight="800"
            fontSize="16"
            letterSpacing="-0.2"
          >
            hotstar+
          </text>
        </svg>
      );

    case 'cru':
      return (
        <svg className="ott-brand-svg" viewBox="0 0 124 30" height="22" role="img" aria-label="Crunchyroll">
          <circle cx="14" cy="15" r="10.5" fill="#f47521" />
          <circle cx="16.2" cy="15.8" r="6.1" fill="#0d0d14" />
          <circle cx="18.2" cy="14.2" r="2.7" fill="#f47521" />
          <text
            x="75"
            y="20.5"
            textAnchor="middle"
            fill="#f8fafc"
            fontFamily="'Outfit', 'Helvetica Neue', Arial, sans-serif"
            fontWeight="800"
            fontSize="15.5"
            letterSpacing="-0.3"
          >
            crunchyroll
          </text>
        </svg>
      );

    case 'mubi':
      return (
        <svg className="ott-brand-svg" viewBox="0 0 100 30" height="22" role="img" aria-label="MUBI">
          <text
            x="38"
            y="22"
            textAnchor="middle"
            fill="#ffffff"
            fontFamily="'Outfit', 'Helvetica Neue', Arial, sans-serif"
            fontWeight="900"
            fontSize="18"
            letterSpacing="1.6"
          >
            MUBI
          </text>
          <g fill="#e2e8f0">
            <circle cx="72" cy="9" r="2.2" />
            <circle cx="79" cy="9" r="2.2" />
            <circle cx="72" cy="15" r="2.2" />
            <circle cx="79" cy="15" r="2.2" />
            <circle cx="86" cy="15" r="2.2" />
            <circle cx="72" cy="21" r="2.2" />
            <circle cx="79" cy="21" r="2.2" />
          </g>
        </svg>
      );

    case 'imdb':
      return (
        <svg className="ott-brand-svg" viewBox="0 0 96 30" height="22" role="img" aria-label="IMDb Top">
          <rect x="4" y="4" width="52" height="22" rx="4.5" fill="#f5c518" />
          <text
            x="30"
            y="20.5"
            textAnchor="middle"
            fill="#000000"
            fontFamily="'Arial Black', 'Impact', sans-serif"
            fontWeight="900"
            fontSize="15.5"
            letterSpacing="-0.3"
          >
            IMDb
          </text>
          <text
            x="76"
            y="20"
            textAnchor="middle"
            fill="#f8fafc"
            fontFamily="'Outfit', sans-serif"
            fontWeight="800"
            fontSize="13.5"
          >
            TOP
          </text>
        </svg>
      );

    case 'rt':
      return (
        <svg className="ott-brand-svg" viewBox="0 0 104 30" height="22" role="img" aria-label="Rotten Tomatoes">
          <circle cx="15" cy="16" r="8.5" fill="#fa320a" />
          <path d="M12 8.5 Q15 5 18 8.5 L15 10 Z" fill="#22c55e" />
          <text
            x="64"
            y="20.5"
            textAnchor="middle"
            fill="#f8fafc"
            fontFamily="'Outfit', sans-serif"
            fontWeight="800"
            fontSize="14.5"
          >
            Fresh Hits
          </text>
        </svg>
      );

    case 'anime':
      return (
        <span className="ott-logo-inner" style={{ gap: 7 }}>
          <svg width="21" height="21" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M12 3.2c1.8 2.4 2.1 4.9 0 7.2-2.1-2.3-1.8-4.8 0-7.2Z" fill="#f9a8d4" />
            <path d="M20.3 9.2c-1.8 2.4-4 3.4-6.9 2.2 1.5-2.7 3.9-3.2 6.9-2.2Z" fill="#c084fc" />
            <path d="M17.1 19.2c-2.8-.9-4.5-2.7-4.5-5.8 3 .5 4.4 2.6 4.5 5.8Z" fill="#a855f7" />
            <path d="M6.9 19.2c.1-3.2 1.5-5.3 4.5-5.8 0 3.1-1.7 4.9-4.5 5.8Z" fill="#e879f9" />
            <path d="M3.7 9.2c3-1 5.4-.5 6.9 2.2-2.9 1.2-5.1.2-6.9-2.2Z" fill="#f472b6" />
            <circle cx="12" cy="12.2" r="2.1" fill="#fff0f6" />
          </svg>
          <span className="ott-wordmark-text">Anime</span>
        </span>
      );
  }
}
