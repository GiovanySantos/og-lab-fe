import type { ReactNode } from 'react';

import { Panel } from '../../components/Panel';

interface AcademiaCardProps {
  readonly title: string;
  /** The title's id, when the footer action is described by it (the `Panel`'s `headingId`). */
  readonly headingId?: string | undefined;
  readonly children: ReactNode;
  /** The card's action, pinned to the bottom so the actions of a row line up. */
  readonly footer: ReactNode;
}

/**
 * Panel of a course or live class. The card itself is not interactive: no link, no
 * role="button", no hover or pointer cue (NAV-02). Only its footer action may lead
 * somewhere, as a live class's does.
 */
export function AcademiaCard({ title, headingId, children, footer }: AcademiaCardProps) {
  return (
    <Panel as="article" title={title} headingLevel={3} headingId={headingId} className="flex h-full flex-col">
      {children}
      <div className="mt-auto pt-6">{footer}</div>
    </Panel>
  );
}
