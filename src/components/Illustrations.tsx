/** Crisp single-weight line-art SVG illustrations. Zero emojis. */

export function WaveformProvenance({ className = "" }: { className?: string }) {
  const bars = [5, 9, 14, 20, 16, 11, 18, 22, 13, 8, 17, 24, 15, 10, 19, 12, 20, 7];
  return (
    <svg viewBox="0 0 220 80" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden>
      {/* waveform bars */}
      {bars.map((h, i) => (
        <rect
          key={i}
          x={8 + i * 11}
          y={40 - h / 2}
          width={5}
          height={h}
          rx={2.5}
          fill={i >= 4 && i <= 9 ? "var(--teal)" : "var(--line-strong)"}
          opacity={i >= 4 && i <= 9 ? 1 : 0.55}
        />
      ))}
      {/* timestamp pin on highlighted region */}
      <rect x={50} y={8} width={64} height={16} rx={8} fill="var(--teal-wash)" />
      <text x={82} y={19.5} textAnchor="middle" fontSize={9} fill="var(--teal-dark)" fontFamily="monospace">00:04 – 00:11</text>
      {/* connector line from pin to bar group */}
      <line x1={82} y1={24} x2={82} y2={32} stroke="var(--teal)" strokeWidth={1} strokeDasharray="2 2" />
      {/* provenance chip below */}
      <rect x={40} y={62} width={82} height={14} rx={7} fill="var(--saffron-wash)" />
      <text x={81} y={72.5} textAnchor="middle" fontSize={8.5} fill="#7d4a0f" fontFamily="system-ui">heard from patient</text>
    </svg>
  );
}

export function RedFlagGate({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden>
      {/* shield outline */}
      <path d="M110 10 L146 25 L146 58 Q146 78 110 90 Q74 78 74 58 L74 25 Z" stroke="var(--red)" strokeWidth={1.5} fill="var(--red-wash)" />
      {/* pulse line */}
      <polyline points="82,55 92,55 96,42 100,68 104,38 108,62 112,55 138,55" stroke="var(--red)" strokeWidth={1.5} fill="none" strokeLinejoin="round" />
      {/* Kannada label */}
      <rect x={4} y={20} width={58} height={18} rx={9} fill="var(--red-wash)" />
      <text x={33} y={32} textAnchor="middle" fontSize={9} fill="var(--red)" fontFamily="'Noto Sans Kannada', system-ui">ಎದೆ ನೋವು</text>
      {/* English label */}
      <rect x={158} y={20} width={58} height={18} rx={9} fill="var(--red-wash)" />
      <text x={187} y={32} textAnchor="middle" fontSize={9} fill="var(--red)" fontFamily="system-ui">chest pain</text>
      {/* connector lines */}
      <line x1={62} y1={29} x2={74} y2={40} stroke="var(--red)" strokeWidth={1} strokeDasharray="2 2" opacity={0.6} />
      <line x1={158} y1={29} x2={146} y2={40} stroke="var(--red)" strokeWidth={1} strokeDasharray="2 2" opacity={0.6} />
      {/* "rule-based, not AI" label */}
      <text x={110} y={96} textAnchor="middle" fontSize={8} fill="var(--muted)" fontFamily="system-ui">deterministic rule · no model</text>
    </svg>
  );
}

export function ConfirmationGate({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 110" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden>
      {/* phone frame */}
      <rect x={75} y={4} width={70} height={102} rx={12} stroke="var(--ink)" strokeWidth={1.5} fill="var(--card)" opacity={0.9} />
      {/* notch */}
      <rect x={99} y={8} width={22} height={5} rx={2.5} fill="var(--line-strong)" />
      {/* screen content - voice waveform */}
      <rect x={83} y={22} width={54} height={30} rx={6} fill="var(--teal-wash)" />
      {[5, 9, 13, 10, 7, 11, 14, 8, 12, 6].map((h, i) => (
        <rect key={i} x={87 + i * 5} y={37 - h / 2} width={3} height={h} rx={1.5} fill="var(--teal)" />
      ))}
      {/* play button */}
      <circle cx={110} cy={66} r={11} fill="var(--teal)" />
      <path d="M107 61 L117 66 L107 71 Z" fill="white" />
      {/* confirm button */}
      <rect x={83} y={82} width={54} height={16} rx={8} fill="var(--teal)" />
      <text x={110} y={92.5} textAnchor="middle" fontSize={8} fill="white" fontFamily="'Noto Sans Kannada', system-ui">ಹೌದು, ಇದು ನಾನು</text>
      {/* lock line to left */}
      <line x1={75} y1={90} x2={56} y2={90} stroke="var(--line-strong)" strokeWidth={1} strokeDasharray="2 2" />
      <rect x={30} y={82} width={26} height={16} rx={8} fill="var(--line)" />
      <text x={43} y={92.5} textAnchor="middle" fontSize={8} fill="var(--muted)" fontFamily="system-ui">locked</text>
      {/* unlock arrow */}
      <path d="M56 82 Q66 76 75 82" stroke="var(--teal)" strokeWidth={1} fill="none" markerEnd="url(#arr)" />
    </svg>
  );
}
