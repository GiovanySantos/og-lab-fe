import type { ReactNode } from 'react';

/**
 * Tones by role: `muted` for nothing started yet, `standard` for an ordinary
 * state, `emphasis` for what is happening now. On the forest-green fill every
 * text colour stays at 4.5:1 or above (6.36, 4.71 and 6.99).
 */
export type StatusTone = 'muted' | 'standard' | 'emphasis';

const toneClasses: Readonly<Record<StatusTone, string>> = {
  muted: 'border-green-gray text-green-gray',
  standard: 'border-success-green text-success-green',
  emphasis: 'border-og-gold text-og-gold',
};

interface StatusBadgeProps {
  readonly tone: StatusTone;
  readonly children: ReactNode;
}

/** Static status label; the text carries the meaning, the tone only reinforces it (EXP-03). */
export function StatusBadge({ tone, children }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full border bg-forest-green px-3 py-0.5 text-sm font-semibold ${toneClasses[tone]}`}
    >
      {children}
    </span>
  );
}
