import type { ReactNode } from 'react';

import { Panel } from '../../components/Panel';

interface AcademiaCardProps {
  readonly title: string;
  readonly children: ReactNode;
  /** The card's action, pinned to the bottom so the actions of a row line up. */
  readonly footer: ReactNode;
}

/**
 * Panel of a course or live class. The card itself is not interactive: no link, no
 * role="button", no hover or pointer cue (NAV-02). Only its footer action may lead
 * somewhere, as a live class's does.
 */
export function AcademiaCard({ title, children, footer }: AcademiaCardProps) {
  return (
    <Panel as="article" title={title} headingLevel={3} className="flex h-full flex-col">
      {children}
      <div className="mt-auto pt-6">{footer}</div>
    </Panel>
  );
}
