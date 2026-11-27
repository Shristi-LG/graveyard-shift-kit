import type { Severity } from '@gsk/core';

const STYLES: Record<Severity, { icon: string; label: string; color: string }> = {
  doom: { icon: '☠', label: 'Doom', color: 'text-doom' },
  omen: { icon: '▲', label: 'Omen', color: 'text-omen' },
  whisper: { icon: '◌', label: 'Whisper', color: 'text-whisper' },
};

/** Severity is shown with an icon and a word, never colour alone. */
export function SeverityBadge({ severity }: { severity: Severity }) {
  const { icon, label, color } = STYLES[severity];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border border-current bg-bg px-2.5 py-0.5 text-xs font-semibold tracking-wide uppercase ${color}`}
    >
      <span aria-hidden="true">{icon}</span>
      {label}
    </span>
  );
}
