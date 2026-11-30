import { useId } from 'react';

import { ButtonLink } from '../../components/ButtonLink';
import type { ButtonVariant } from '../../components/buttonClasses';
import { type StatusTone, StatusBadge } from '../../components/StatusBadge';
import { liveClassPagePath } from '../live/livePaths';
import { AcademiaCard } from './AcademiaCard';
import type { LiveClass, LiveClassStatus } from './api/academyContract';
import { formatLiveDate } from './formatLiveDate';

interface LiveClassView {
  readonly label: string;
  readonly tone: StatusTone;
  readonly action: string;
  readonly variant: ButtonVariant;
}

// «Ver aula ao vivo» only opens the page; «Entrar na aula» there is the only "Entrar" (owner, 2026-11-28).
const liveClassViews: Readonly<Record<LiveClassStatus, LiveClassView>> = {
  live: { label: 'Ao vivo', tone: 'emphasis', action: 'Ver aula ao vivo', variant: 'primary' },
  scheduled: { label: 'Agendada', tone: 'standard', action: 'Ver detalhes', variant: 'secondary' },
};

interface LiveClassCardProps {
  readonly liveClass: LiveClass;
}

/**
 * Both actions lead to the class's page, which joins only when asked there (LIVE-08). The
 * action keeps its short name and is described by the card's title, so three cards' links
 * stay distinct in a list of links.
 */
export function LiveClassCard({ liveClass }: LiveClassCardProps) {
  const view = liveClassViews[liveClass.status];
  const headingId = useId();

  return (
    <AcademiaCard
      title={liveClass.title}
      headingId={headingId}
      footer={
        <ButtonLink
          to={liveClassPagePath(liveClass.id)}
          variant={view.variant}
          aria-describedby={headingId}
          className="w-full"
        >
          {view.action}
        </ButtonLink>
      }
    >
      <p className="mt-2 text-green-gray">
        <time dateTime={liveClass.startsAt}>{formatLiveDate(liveClass.startsAt)}</time>
      </p>
      <div className="mt-3">
        <StatusBadge tone={view.tone}>{view.label}</StatusBadge>
      </div>
    </AcademiaCard>
  );
}
