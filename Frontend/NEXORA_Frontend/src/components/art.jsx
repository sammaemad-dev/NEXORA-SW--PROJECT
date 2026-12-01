
// Small inline-SVG illustrations (no image files needed, they scale and follow the theme).

export function Logo({ size = 40 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M24 3 42 13.5v21L24 45 6 34.5v-21L24 3Z" fill="url(#lg1)" />
      <path d="M15 33V15l9 11V15M24 26l9 11V19" stroke="#eafff7" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
      <defs>
        <linearGradient id="lg1" x1="6" y1="3" x2="42" y2="45">
          <stop stopColor="#3fd3a6" />
          <stop offset="1" stopColor="#0f7a5a" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/** Real campus image used in the dashboard hero banner. */
export function BuildingArt({ className }) {
  return (
    <img
      src="/images/dashboard hero.png"
      alt="NEXORA Smart Campus"
      className={className}
      style={{
        objectFit: 'cover',
        objectPosition: 'center',
      }}
    />
  );
}

/** Classroom illustration for the Room Status card. */
export function ClassroomArt({ className, lightOn = true }) {
  return (
    <svg className={className} viewBox="0 0 320 140" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="cr-win" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#bfe6ef" />
          <stop offset="1" stopColor="#e8f6f2" />
        </linearGradient>
        <linearGradient id="cr-floor" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#c9b79c" />
          <stop offset="1" stopColor="#a8957a" />
        </linearGradient>
      </defs>

      <rect width="320" height="140" fill="#eef3f1" />

      <rect x="196" y="0" width="124" height="96" fill="url(#cr-win)" />
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x={196 + i * 31} y="0" width="2" height="96" fill="#fff" />
      ))}

      <rect x="22" y="22" width="120" height="52" rx="3" fill="#143f38" />
      <rect x="28" y="28" width="108" height="40" rx="2" fill="#1c5a4e" />

      <rect x="0" y="94" width="320" height="46" fill="url(#cr-floor)" />

      {[0, 1, 2].map((r) => [0, 1, 2, 3].map((c) => (
        <g key={`${r}${c}`}>
          <rect
            x={30 + c * 64 - r * 6}
            y={92 + r * 16}
            width="48"
            height="8"
            rx="2"
            fill="#6a553d"
          />
          <rect
            x={44 + c * 64 - r * 6}
            y={100 + r * 16}
            width="20"
            height="3"
            fill="#3f3226"
          />
        </g>
      )))}

      {[60, 160, 260].map((x) => (
        <rect
          key={x}
          x={x}
          y="2"
          width="46"
          height="5"
          rx="2.5"
          fill={lightOn ? '#fff7c9' : '#d5dcda'}
        />
      ))}

      {lightOn && (
        <rect
          x="0"
          y="0"
          width="320"
          height="140"
          fill="#fff6cc"
          opacity=".12"
        />
      )}
    </svg>
  );
}
