import { useId, type ReactNode } from 'react';

interface AcademiaSectionProps {
  readonly title: string;
  readonly children: ReactNode;
}

export function AcademiaSection({ title, children }: AcademiaSectionProps) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className="text-section font-semibold">
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}
