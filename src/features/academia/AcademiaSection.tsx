import { useId } from 'react';

interface AcademiaSectionProps {
  readonly title: string;
}

export function AcademiaSection({ title }: AcademiaSectionProps) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className="text-section font-semibold">
        {title}
      </h2>
    </section>
  );
}
