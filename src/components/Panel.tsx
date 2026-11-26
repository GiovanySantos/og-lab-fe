import { useId, type ReactNode } from 'react';

export type PanelTone = 'action' | 'alert';

const toneClasses: Readonly<Record<PanelTone, string>> = {
  action: 'border-action-green',
  alert: 'border-alert-red',
};

const headingTags = { 2: 'h2', 3: 'h3', 4: 'h4' } as const;

export type PanelHeadingLevel = keyof typeof headingTags;

interface PanelProps {
  /** `article` for a self-contained item such as a card; it is then named by its title. */
  readonly as?: 'div' | 'article';
  readonly tone?: PanelTone;
  readonly title?: string;
  readonly headingLevel?: PanelHeadingLevel;
  /** Short label above the title, read as part of it, such as "Aula 1". */
  readonly eyebrow?: string;
  readonly className?: string;
  readonly children: ReactNode;
}

/** Bordered surface of the §8 pattern: plant-black fill, action-green border (alert red for errors). */
export function Panel({
  as: Container = 'div',
  tone = 'action',
  title,
  headingLevel = 3,
  eyebrow,
  className = '',
  children,
}: PanelProps) {
  const headingId = useId();
  const Heading = headingTags[headingLevel];
  const labelled = Container === 'article' && title !== undefined;

  return (
    <Container
      aria-labelledby={labelled ? headingId : undefined}
      className={`rounded-xl border bg-plant-black p-6 ${toneClasses[tone]} ${className}`}
    >
      {title !== undefined && (
        <Heading id={headingId} className="text-card-title font-semibold">
          {eyebrow !== undefined && (
            <>
              <span className="mb-1 block font-body text-sm font-normal">
                {eyebrow}
                <span className="sr-only">:</span>
              </span>{' '}
            </>
          )}
          {title}
        </Heading>
      )}
      {children}
    </Container>
  );
}
