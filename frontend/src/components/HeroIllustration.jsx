// The hero illustration: a research slip. Three options come back from the
// shops, one is marked with a highlighter as the best pick, and a small chart
// shows its price falling. It is drawn with bars instead of real product
// names so it can never be mistaken for real prices.
// It is decorative, so screen readers skip it.

export default function HeroIllustration() {
  return (
    <svg className="hero-art" viewBox="0 0 360 400" role="img" aria-hidden="true" focusable="false">
      <defs>
        <filter id="slip-shadow" x="-20%" y="-10%" width="140%" height="130%">
          <feDropShadow dx="0" dy="14" stdDeviation="14" floodColor="#101b2d" floodOpacity="0.16" />
        </filter>
        <clipPath id="slip-clip">
          <path d="M40 24h280v330l-14 12-14-12-14 12-14-12-14 12-14-12-14 12-14-12-14 12-14-12-14 12-14-12-14 12-14-12-14 12-14-12-14 12-14-12-14 12-14-12z" />
        </clipPath>
      </defs>

      {/* The slip of paper, torn off at the bottom like a till receipt */}
      <g filter="url(#slip-shadow)">
        <path
          d="M40 24h280v330l-14 12-14-12-14 12-14-12-14 12-14-12-14 12-14-12-14 12-14-12-14 12-14-12-14 12-14-12-14 12-14-12-14 12-14-12-14 12-14-12z"
          fill="#fff"
        />
      </g>

      <g clipPath="url(#slip-clip)">
        {/* What was asked */}
        <rect x="62" y="48" width="150" height="11" rx="5.5" fill="#101b2d" />
        <rect x="62" y="68" width="96" height="7" rx="3.5" fill="#c3ccd6" />
        <path d="M62 92h236" stroke="#c3ccd6" strokeWidth="1.5" strokeDasharray="5 5" />

        {/* Column heads: product, specs, price */}
        <rect x="62" y="106" width="44" height="6" rx="3" fill="#c3ccd6" />
        <rect x="176" y="106" width="34" height="6" rx="3" fill="#c3ccd6" />
        <rect x="264" y="106" width="34" height="6" rx="3" fill="#c3ccd6" />

        {/* The highlighter stroke across the best pick */}
        <rect className="hero-art__mark" x="52" y="124" width="256" height="38" rx="4" fill="#ffe450" />

        {/* Option one: the pick */}
        <rect x="62" y="132" width="92" height="9" rx="4.5" fill="#101b2d" />
        <rect x="62" y="147" width="58" height="6" rx="3" fill="#101b2d" opacity="0.45" />
        <rect x="176" y="138" width="60" height="8" rx="4" fill="#101b2d" opacity="0.6" />
        <rect x="258" y="136" width="40" height="12" rx="3" fill="#101b2d" />

        {/* Option two */}
        <rect x="62" y="180" width="78" height="9" rx="4.5" fill="#3d4a5c" />
        <rect x="62" y="195" width="64" height="6" rx="3" fill="#c3ccd6" />
        <rect x="176" y="186" width="48" height="8" rx="4" fill="#c3ccd6" />
        <rect x="264" y="184" width="34" height="12" rx="3" fill="#8b97a8" />
        <path d="M62 216h236" stroke="#e3e8ee" strokeWidth="1.5" />

        {/* Option three */}
        <rect x="62" y="230" width="100" height="9" rx="4.5" fill="#3d4a5c" />
        <rect x="62" y="245" width="46" height="6" rx="3" fill="#c3ccd6" />
        <rect x="176" y="236" width="66" height="8" rx="4" fill="#c3ccd6" />
        <rect x="254" y="234" width="44" height="12" rx="3" fill="#8b97a8" />

        <path d="M62 270h236" stroke="#c3ccd6" strokeWidth="1.5" strokeDasharray="5 5" />

        {/* The price of the pick over time, ending on a drop */}
        <rect x="62" y="284" width="70" height="6" rx="3" fill="#c3ccd6" />
        <path d="M62 318h236" stroke="#e3e8ee" strokeWidth="1.5" />
        <path
          className="hero-art__trend"
          d="M62 306l30 2 28-6 30 4 30-3 28 5 30 10 30 12 30 2"
          fill="none"
          stroke="#0a7250"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength="1"
        />
        <circle className="hero-art__dot" cx="298" cy="330" r="5" fill="#0a7250" stroke="#fff" strokeWidth="2" />
      </g>
    </svg>
  );
}
