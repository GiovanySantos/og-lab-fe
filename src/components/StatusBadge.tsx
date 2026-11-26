import type { ReactNode } from 'react';

export type StatusTone = 'neutral' | 'success' | 'emphasis';

const toneClasses: Readonly<Record<StatusTone, string>> = {
  neutral: 'border-green-gray text-green-gray',
  success: 'border-success-green text-success-green',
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
      className={`inline-flex items-center rounded-full border px-3 py-0.5 text-sm font-semibold ${toneClasses[tone]}`}
    >
      {children}
    </span>
  );
}
