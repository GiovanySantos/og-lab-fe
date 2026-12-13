import { Button } from '../../../components/Button';
import { ButtonLink } from '../../../components/ButtonLink';
import { liveClassPagePath } from '../../live/livePaths';
import { formatLiveDate } from '../formatLiveDate';
import { LiveStatusChip } from './LiveStatusChip';
import type { ScheduledClass, Teacher } from './scheduleContract';
import { lengthText, teacherName } from './scheduleRules';

interface ScheduledClassPanelProps {
  readonly liveClass: ScheduledClass;
  readonly teachers: readonly Teacher[];
  /** An admin sees every class, so whose it is; a teacher sees only their own. */
  readonly isAdmin: boolean;
  /** `false` while Zoom is not set up here: nothing can be changed. */
  readonly zoomReady: boolean;
  readonly onEdit: () => void;
  readonly onCancel: () => void;
}

/** The chosen class: its facts and its actions. */
export function ScheduledClassPanel({
  liveClass,
  teachers,
  isAdmin,
  zoomReady,
  onEdit,
  onCancel,
}: ScheduledClassPanelProps) {
  const { host } = liveClass;
  const zoomEmail = teachers.find(({ id }) => id === host?.id)?.zoomEmail;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <h2 className="text-card-title font-bold wrap-anywhere">{liveClass.title}</h2>
        <LiveStatusChip status={liveClass.status} />
      </div>
      <dl className="flex flex-col gap-2.5">
        <Fact term="Início">
          <time dateTime={liveClass.startsAt}>{formatLiveDate(liveClass.startsAt)}</time> (horário de Brasília)
        </Fact>
        <Fact term="Duração">{lengthText(liveClass.durationMinutes)}</Fact>
        {isAdmin && <Fact term="Professor">{host === null ? 'Sem professor' : teacherName(host)}</Fact>}
        {zoomEmail !== undefined && <Fact term="Conta no Zoom">{zoomEmail}</Fact>}
      </dl>
      <div className="flex flex-wrap gap-2.5">
        <ButtonLink variant="secondary" to={liveClassPagePath(liveClass.id)}>
          Ver página da aula
        </ButtonLink>
        {liveClass.status === 'scheduled' && (
          <>
            <Button variant="secondary" unavailable={!zoomReady} onClick={onEdit}>
              Editar
            </Button>
            <Button variant="danger" unavailable={!zoomReady} onClick={onCancel}>
              Cancelar aula
            </Button>
          </>
        )}
      </div>
      {liveClass.status === 'live' && (
        <p className="rounded-pill bg-plant-black/40 px-4 py-3 text-sm">
          A aula já começou: não dá mais para editar nem cancelar.
        </p>
      )}
    </>
  );
}

function Fact({ term, children }: { readonly term: string; readonly children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-green-gray">{term}</dt>
      <dd className="text-item font-semibold wrap-anywhere">{children}</dd>
    </div>
  );
}
