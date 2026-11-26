import { type StatusTone, StatusBadge } from '../../components/StatusBadge';
import { UnavailableAction } from '../../components/UnavailableAction';
import { AcademiaCard } from './AcademiaCard';
import type { LiveClass, LiveClassStatus } from './api/academyContract';
import { formatLiveDate } from './formatLiveDate';

interface LiveClassView {
  readonly label: string;
  readonly tone: StatusTone;
  readonly action: string;
  readonly note: string;
}

const liveClassViews: Readonly<Record<LiveClassStatus, LiveClassView>> = {
  live: {
    label: 'Ao vivo',
    tone: 'emphasis',
    action: 'Entrar na live',
    note: 'Em breve: aula ao vivo na próxima etapa',
  },
  scheduled: {
    label: 'Agendada',
    tone: 'success',
    action: 'Ver detalhes',
    note: 'Em breve: detalhes da aula na próxima etapa',
  },
};

interface LiveClassCardProps {
  readonly liveClass: LiveClass;
}

export function LiveClassCard({ liveClass }: LiveClassCardProps) {
  const view = liveClassViews[liveClass.status];

  return (
    <AcademiaCard title={liveClass.title}>
      <p className="mt-2 text-green-gray">
        <time dateTime={liveClass.startsAt}>{formatLiveDate(liveClass.startsAt)}</time>
      </p>
      <div className="mt-3">
        <StatusBadge tone={view.tone}>{view.label}</StatusBadge>
      </div>
      <UnavailableAction label={view.action} note={view.note} />
    </AcademiaCard>
  );
}
