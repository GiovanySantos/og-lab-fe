import { useId, type ReactNode, type Ref } from 'react';

import { type PanelTone, panelClasses } from './panelClasses';

export type { PanelTone } from './panelClasses';

const headingTags = { 2: 'h2', 3: 'h3', 4: 'h4' } as const;

export type PanelHeadingLevel = keyof typeof headingTags;

interface PanelProps {
  /**
   * `article` for a self-contained item such as a card, `section` for a part of a page; either
   * is then named by its title.
   */
  readonly as?: 'div' | 'article' | 'section';
  readonly tone?: PanelTone;
  readonly title?: string;
  readonly headingLevel?: PanelHeadingLevel;
  /** Short label above the title, read as part of it, such as "Aula 1". */
  readonly eyebrow?: string;
  /** The title's id, for a control the title describes, such as a card's action. */
  readonly headingId?: string | undefined;
  /** Makes the title a target of programmatic focus (`tabIndex={-1}`), such as after a retry. */
  readonly headingRef?: Ref<HTMLHeadingElement> | undefined;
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
  headingId,
  headingRef,
  className = '',
  children,
}: PanelProps) {
  const generatedId = useId();
  const titleId = headingId ?? generatedId;
  const Heading = headingTags[headingLevel];
  const labelled = Container !== 'div' && title !== undefined;

  return (
    <Container
      aria-labelledby={labelled ? titleId : undefined}
      className={`${panelClasses(tone)} p-6 ${className}`}
    >
      {title !== undefined && (
        <Heading
          id={titleId}
          ref={headingRef}
          tabIndex={headingRef === undefined ? undefined : -1}
          className="text-card-title font-semibold"
        >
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
