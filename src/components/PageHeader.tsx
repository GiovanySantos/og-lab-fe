import type { RefObject } from 'react';
import { Link } from 'react-router';

import { PageTitle } from './PageTitle';

interface PageBackLink {
  readonly to: string;
  /** Read without the arrow, such as «Voltar à Academia OG». */
  readonly label: string;
}

interface PageHeaderProps {
  readonly title: string;
  /** An empty string keeps the line for a subtitle that waits for data. */
  readonly subtitle?: string | undefined;
  /** The way back of an inner screen, above the title (§8, mockups 02 and 04). */
  readonly back?: PageBackLink | undefined;
  /** The h1, for a page that sends focus back to it (`PageTitle`'s `titleRef`). */
  readonly titleRef?: RefObject<HTMLHeadingElement | null> | undefined;
  /** Stands for the path in deciding when the h1 takes focus (`PageTitle`'s `focusPath`). */
  readonly focusPath?: string | undefined;
}

export function PageHeader({ title, subtitle, back, titleRef, focusPath }: PageHeaderProps) {
  return (
    <div className="pt-8 md:pt-0">
      {/*
        Back link slot: empty on the entrance, kept so titles never move between screens (§8).
        At least one line, so a link that wraps (320 px with text spacing) pushes the title down
        instead of running over it (criterion 19.14).
      */}
      <div className="min-h-7">
        {back !== undefined && (
          <Link
            to={back.to}
            className="inline-flex items-center gap-2 rounded-sm text-back font-semibold text-success-green"
          >
            <span aria-hidden="true">←</span>
            {back.label}
          </Link>
        )}
      </div>
      <PageTitle className="mt-4 short:mt-1" titleRef={titleRef} focusPath={focusPath}>
        {title}
      </PageTitle>
      {/* An empty subtitle keeps its line (one line of text-lg), so nothing moves when it arrives. */}
      {subtitle !== undefined && <p className="mt-2 min-h-7 text-lg text-green-gray">{subtitle}</p>}
    </div>
  );
}
