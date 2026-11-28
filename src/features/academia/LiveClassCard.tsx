import { Link } from 'react-router';

import { type ButtonVariant, buttonClasses } from '../../components/buttonClasses';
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

const liveClassViews: Readonly<Record<LiveClassStatus, LiveClassView>> = {
  live: { label: 'Ao vivo', tone: 'emphasis', action: 'Entrar na live', variant: 'primary' },
  scheduled: { label: 'Agendada', tone: 'standard', action: 'Ver detalhes', variant: 'secondary' },
};

interface LiveClassCardProps {
  readonly liveClass: LiveClass;
}

/** Both actions lead to the class's page, which joins only when asked there (LIVE-08). */
export function LiveClassCard({ liveClass }: LiveClassCardProps) {
  const view = liveClassViews[liveClass.status];

  return (
    <AcademiaCard
      title={liveClass.title}
      footer={
        <Link to={liveClassPagePath(liveClass.id)} className={`${buttonClasses(view.variant)} w-full`}>
          {view.action}
        </Link>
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
