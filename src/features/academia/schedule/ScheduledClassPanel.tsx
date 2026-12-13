import { useId, useRef } from 'react';

import { Button } from '../../../components/Button';
import { ButtonLink } from '../../../components/ButtonLink';
import { liveClassPagePath } from '../../live/livePaths';
import { useFocusAfterAction } from '../../live/useFocusAfterAction';
import { classRoomPath } from '../academiaPaths';
import { formatLiveDate } from '../formatLiveDate';
import { opensFromText } from './classRoomView';
import { LiveStatusChip } from './LiveStatusChip';
import type { RemovalKind } from './RemoveClassDialog';
import type { ScheduledClass, Teacher } from './scheduleContract';
import { lengthText, roomOpensAt, teacherName } from './scheduleRules';
import { useReached } from './useReached';

interface ScheduledClassPanelProps {
  readonly liveClass: ScheduledClass;
  readonly teachers: readonly Teacher[];
  /** An admin sees every class, so whose it is; a teacher sees only their own. */
  readonly isAdmin: boolean;
  /** `false` while Zoom is not set up here: a class can only be cancelled. */
  readonly zoomReady: boolean;
  readonly onEdit: () => void;
  readonly onRemove: (kind: RemovalKind) => void;
}

/** The chosen class: its facts and its actions. */
export function ScheduledClassPanel({
  liveClass,
  teachers,
  isAdmin,
  zoomReady,
  onEdit,
  onRemove,
}: ScheduledClassPanelProps) {
  const { host } = liveClass;
  const removal: RemovalKind = liveClass.status === 'live' ? 'end' : 'cancel';
  const zoomEmail = teachers.find(({ id }) => id === host?.id)?.zoomEmail;
  const headingRef = useRef<HTMLHeadingElement>(null);

  // «Editar» goes away when the class begins.
  useFocusAfterAction(liveClass.status === 'scheduled', false, headingRef);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <h2 ref={headingRef} tabIndex={-1} className="text-card-title font-bold wrap-anywhere">
          {liveClass.title}
        </h2>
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
        {liveClass.isMine && <StartAction liveClass={liveClass} zoomReady={zoomReady} />}
        <ButtonLink variant="secondary" to={liveClassPagePath(liveClass.id)}>
          Ver página da aula
        </ButtonLink>
        {liveClass.status === 'scheduled' && (
          <Button variant="secondary" unavailable={!zoomReady} onClick={onEdit}>
            Editar
          </Button>
        )}
        <Button
          variant="danger"
          unavailable={removal === 'end' && !zoomReady}
          onClick={() => {
            onRemove(removal);
          }}
        >
          {removal === 'end' ? 'Encerrar aula' : 'Cancelar aula'}
        </Button>
      </div>
      {liveClass.status === 'live' && (
        <p className="rounded-pill bg-plant-black/40 px-4 py-3 text-sm">
          A aula já começou: não dá mais para editar nem cancelar.
        </p>
      )}
    </>
  );
}

interface StartActionProps {
  readonly liveClass: ScheduledClass;
  readonly zoomReady: boolean;
}

/**
 * «Iniciar aula», only for the class's own teacher: it leads to the page that opens the room,
 * from 15 minutes before the start. Until then it is off and says from when.
 */
function StartAction({ liveClass: { id, startsAt, status }, zoomReady }: StartActionProps) {
  const noteId = useId();
  const reached = useReached(Date.parse(roomOpensAt(startsAt)));
  const open = reached || status === 'live';

  if (open && zoomReady) {
    return <ButtonLink to={classRoomPath(id)}>Iniciar aula</ButtonLink>;
  }
  return (
    <>
      {!open && (
        <p id={noteId} className="basis-full">
          {opensFromText(startsAt)}
        </p>
      )}
      <Button unavailable aria-describedby={open ? undefined : noteId}>
        Iniciar aula
      </Button>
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
