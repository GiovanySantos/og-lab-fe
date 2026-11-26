import { useId, type ReactNode } from 'react';

interface AcademiaCardProps {
  readonly title: string;
  readonly children: ReactNode;
}

/**
 * Panel of a course or live class. Slice 1 has no detail screen, so the card is
 * not interactive: no link, no role="button", no hover or pointer cue (NAV-02).
 */
export function AcademiaCard({ title, children }: AcademiaCardProps) {
  const titleId = useId();

  return (
    <article
      aria-labelledby={titleId}
      className="flex h-full flex-col rounded-xl border border-action-green bg-plant-black p-6"
    >
      <h3 id={titleId} className="text-xl font-semibold">
        {title}
      </h3>
      {children}
    </article>
  );
}
