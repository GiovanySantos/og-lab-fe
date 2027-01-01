import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';

import { Button } from '../../../components/Button';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { IconButton } from '../../../components/IconButton';
import { ErrorMessage } from '../../../components/QueryStates';
import { Tile, TileTitle } from '../../../components/Tile';
import { useToast } from '../../../components/toastContext';
import { academyLiveApi, refreshLiveClasses, useLiveManage } from '../../academia/aoVivo/api/liveApi';
import { isLiveRefusal, liveFailureMessage, liveFailureTexts, type ManagedLiveClass } from '../../academia/aoVivo/api/liveContract';
import { LiveCapDialog } from '../../academia/aoVivo/LiveCapDialog';
import { durationText, monthName, personHoursText, saoPauloMonth, shiftMonth, spokenStart, weekdayAndDay } from '../../academia/aoVivo/liveFormat';
import { LiveIcon } from '../../academia/aoVivo/liveIcons';
import { ScheduleDialog } from '../../academia/aoVivo/ScheduleDialog';

/** The first month the live classes exist in (contract, «Requests»: `month` from 2026-12). */
const firstMonth = '2026-12';

const failureMessages: readonly string[] = Object.values(liveFailureTexts);

type Open =
  | { readonly kind: 'schedule' }
  | { readonly kind: 'cap'; readonly cap: number }
  | { readonly kind: 'cancel' | 'release'; readonly liveClass: ManagedLiveClass };

const byStart = (classes: readonly ManagedLiveClass[]) => [...classes].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));

function ClassRow({ liveClass, canRelease, onRelease, onCancel }: {
  readonly liveClass: ManagedLiveClass;
  readonly canRelease: boolean;
  readonly onRelease: () => void;
  readonly onCancel: () => void;
}) {
  const { weekday, day } = weekdayAndDay(liveClass.startsAt);
  const pending = liveClass.release === 'pending';

  return (
    <li className="flex flex-wrap items-center gap-3 rounded-[1.375rem] bg-plant-black/30 px-2.5 py-1.5">
      <time
        dateTime={liveClass.startsAt}
        className="flex size-12 flex-none flex-col items-center justify-center rounded-2xl bg-plant-black/45"
      >
        <span aria-hidden="true" className="text-[0.6875rem] font-semibold text-green-gray">
          {weekday}
        </span>
        <span aria-hidden="true" className="text-lg leading-tight font-bold">
          {day}
        </span>
        <span className="sr-only">{spokenStart(liveClass.startsAt)}</span>
      </time>
      <div className="flex min-w-0 flex-1 basis-48 flex-col">
        <span className="text-[0.9375rem] font-semibold wrap-break-word">{liveClass.title}</span>
        <span className="text-sm text-green-gray">
          @{liveClass.host.nickname} · até {liveClass.capacity} pessoas · {durationText(liveClass.durationMinutes)}
          {liveClass.status === 'ended' && ' · encerrada'}
          {liveClass.status === 'open' && ' · sala aberta'}
          {liveClass.status === 'paused' && ' · pausada: o mês chegou ao limite'}
        </span>
      </div>
      <span
        className={`inline-flex h-6.5 flex-none items-center rounded-full border border-transparent px-2.5 text-xs font-semibold whitespace-nowrap ${pending ? 'bg-alert-surface' : 'bg-plant-black/40'}`}
      >
        {pending ? 'Precisa de liberação' : `${personHoursText(liveClass.personHours)} pessoas-hora`}
      </span>
      {pending && <span className="sr-only">{`, ${personHoursText(liveClass.personHours)} pessoas-hora`}</span>}
      {((pending && canRelease) || liveClass.canCancel) && (
        <div className="flex flex-none gap-2">
          {pending && canRelease && (
            <Button onClick={onRelease}>
              Liberar<span className="sr-only">: {liveClass.title}</span>
            </Button>
          )}
          {liveClass.canCancel && (
            <Button variant="danger" onClick={onCancel}>
              Cancelar<span className="sr-only">: {liveClass.title}</span>
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

interface LiveAgendaTileProps {
  /** Grid placement only. */
  readonly className?: string;
}

/**
 * «Agenda ao vivo» of «Gestão › Academia» (canvas «Academia OG», Gestao and CelGestao): «Agendar
 * aula», which opens «Agendar aula ao vivo», the month with «‹» and «›» to the months around it,
 * and each class of the month by its start: the weekday and day, the title, «@host · até N
 * pessoas · duração», its person-hours, or «Precisa de liberação» while it waits for a
 * superadmin, who gets «Liberar»; «Cancelar» (with a confirmation) where the reader may. For the
 * superadmin a last line holds the cap with «Mudar limite». The month's meter is another tile's.
 */
export function LiveAgendaTile({ className = '' }: LiveAgendaTileProps) {
  const titleId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const scheduleRef = useRef<HTMLButtonElement>(null);
  const queryClient = useQueryClient();
  const showToast = useToast();
  const [month, setMonth] = useState<string | null>(null);
  const [open, setOpen] = useState<Open | null>(null);
  const manage = useLiveManage(month);
  const data = manage.data;
  const shownMonth = data?.month.month ?? month;

  const close = () => {
    setOpen(null);
  };
  const afterRefusal = (error: unknown) => {
    if (isLiveRefusal(error, 'notFound') || isLiveRefusal(error, 'notPending')) {
      refreshLiveClasses(queryClient);
    }
  };
  const cancel = useMutation({
    mutationFn: (liveClass: ManagedLiveClass) => academyLiveApi.cancel(liveClass.id),
    onSuccess: (_answer, liveClass) => {
      refreshLiveClasses(queryClient);
      close();
      showToast(`Aula «${liveClass.title}» cancelada.`);
    },
    onError: afterRefusal,
  });
  const release = useMutation({
    mutationFn: (liveClass: ManagedLiveClass) => academyLiveApi.release(liveClass.id),
    onSuccess: (result) => {
      refreshLiveClasses(queryClient);
      close();
      showToast(`Aula «${result.class.title}» liberada. Ela já aparece na agenda da Academia.`);
    },
    onError: afterRefusal,
  });

  return (
    <Tile tone="dark" labelledBy={titleId} className={`min-h-0 ${className}`}>
      <div className="flex min-h-11 flex-wrap items-center gap-2.5">
        <TileTitle id={titleId} titleRef={headingRef}>
          Agenda ao vivo
        </TileTitle>
        <Button
          ref={scheduleRef}
          onClick={() => {
            setOpen({ kind: 'schedule' });
          }}
          className="ml-auto gap-2 max-sm:w-full"
        >
          <LiveIcon name="plus" />
          Agendar aula
        </Button>
      </div>
      {shownMonth !== null && (
        <div className="flex items-center gap-2">
          {shownMonth > firstMonth && (
            <IconButton
              label="Mês anterior"
              icon={<LiveIcon name="previous" />}
              onClick={() => {
                setMonth(shiftMonth(shownMonth, -1));
              }}
            />
          )}
          <p aria-live="polite" className="font-semibold">
            {monthName(shownMonth)} de {shownMonth.slice(0, 4)}
          </p>
          <IconButton
            label="Próximo mês"
            icon={<LiveIcon name="next" />}
            onClick={() => {
              setMonth(shiftMonth(shownMonth, 1));
            }}
          />
        </div>
      )}
      {manage.isPending && (
        <p role="status" className="text-sm">
          Carregando a agenda ao vivo…
        </p>
      )}
      {manage.isError && (
        <ErrorMessage
          key={manage.errorUpdatedAt}
          onRetry={() => {
            headingRef.current?.focus();
            void manage.refetch();
          }}
        >
          {isLiveRefusal(manage.error, 'forbidden') ? liveFailureTexts.forbidden : 'Não foi possível carregar a agenda ao vivo.'}
        </ErrorMessage>
      )}
      {data !== undefined && data.classes.length === 0 && (
        <p role="status" className="text-sm">
          Nenhuma aula ao vivo em {monthName(data.month.month)}.
        </p>
      )}
      {data !== undefined && data.classes.length > 0 && (
        <ul aria-label={`Aulas ao vivo de ${monthName(data.month.month)}`} className="flex min-h-0 flex-col gap-1.5 md:flex-1 md:scroll-inside">
          {byStart(data.classes).map((liveClass) => (
            <ClassRow
              key={liveClass.id}
              liveClass={liveClass}
              canRelease={data.canRelease}
              onRelease={() => {
                release.reset();
                setOpen({ kind: 'release', liveClass });
              }}
              onCancel={() => {
                cancel.reset();
                setOpen({ kind: 'cancel', liveClass });
              }}
            />
          ))}
        </ul>
      )}
      {data?.canRelease === true && (
        <div className="mt-auto flex flex-wrap items-center gap-2.5 text-sm">
          <span>Limite: {personHoursText(data.month.cap)} pessoas-hora por mês.</span>
          <Button
            variant="secondary"
            onClick={() => {
              setOpen({ kind: 'cap', cap: data.month.cap });
            }}
          >
            Mudar limite
          </Button>
        </div>
      )}
      {open?.kind === 'schedule' && <ScheduleDialog onClose={close} returnFocusRef={scheduleRef} />}
      {open?.kind === 'cap' && <LiveCapDialog cap={open.cap} onClose={close} />}
      {open?.kind === 'cancel' && (
        <ConfirmDialog
          title={`Cancelar a aula «${open.liveClass.title}»?`}
          message="A aula sai da agenda, os lembretes dela somem e as pessoas-hora voltam para o mês. Não dá para desfazer."
          confirmLabel="Cancelar aula"
          cancelLabel="Voltar"
          tone="danger"
          pendingLabel="Cancelando…"
          pending={cancel.isPending}
          error={cancel.isError ? liveFailureMessage(cancel.error) : undefined}
          errorMessages={failureMessages}
          onConfirm={() => {
            cancel.mutate(open.liveClass);
          }}
          onCancel={close}
          returnFocusRef={headingRef}
        />
      )}
      {open?.kind === 'release' && (
        <ConfirmDialog
          title={`Liberar a aula «${open.liveClass.title}»?`}
          message={`Ela passa do limite de ${monthName(saoPauloMonth(new Date(open.liveClass.startsAt)))} e aparece para os membros. As pessoas-hora acima do plano grátis são cobradas.`}
          confirmLabel="Liberar"
          pendingLabel="Liberando…"
          pending={release.isPending}
          error={release.isError ? liveFailureMessage(release.error) : undefined}
          errorMessages={failureMessages}
          onConfirm={() => {
            release.mutate(open.liveClass);
          }}
          onCancel={close}
          returnFocusRef={headingRef}
        />
      )}
    </Tile>
  );
}
