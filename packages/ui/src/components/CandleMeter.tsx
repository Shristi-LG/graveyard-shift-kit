import type { CSSProperties } from 'react';

/** A candle that burns down as the score (0 to 100) rises. */
export function CandleMeter({ score, label }: { score: number; label: string }) {
  const clamped = Math.min(100, Math.max(0, score));
  const wax = 110 - clamped * 0.8; // healthier repo, taller candle
  const top = 160 - wax;
  const flicker = { '--flicker': `${1.4 - clamped / 100}s` } as CSSProperties;

  return (
    <figure
      className="flex flex-col items-center gap-2"
      role="meter"
      aria-label={label}
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <svg viewBox="0 0 100 176" className="h-44" style={flicker} aria-hidden="true">
        <circle cx="50" cy={top - 20} r="30" fill="var(--omen)" opacity="0.14" />
        <path
          className="gsk-flame"
          d={`M50 ${top - 38} C66 ${top - 18} 60 ${top - 4} 50 ${top - 4} C40 ${top - 4} 34 ${top - 18} 50 ${top - 38}Z`}
          fill="var(--omen)"
        />
        <path d={`M50 ${top} v-8`} stroke="var(--text-muted)" strokeWidth="2" />
        <rect x="32" y={top} width="36" height={wax} rx="5" fill="var(--text)" />
        <path
          d={`M32 ${top + 6} q6 16 10 3 q4 -6 8 0 v-6 q-9 -6 -18 -1Z`}
          fill="#fff"
          opacity="0.55"
        />
        <ellipse cx="50" cy="162" rx="34" ry="7" fill="var(--text-muted)" />
      </svg>
      <figcaption className="text-center">
        <span className="font-display text-5xl">{clamped}</span>
        <span className="text-muted">/100</span>
        <p className="text-sm text-muted">{label}</p>
      </figcaption>
    </figure>
  );
}
