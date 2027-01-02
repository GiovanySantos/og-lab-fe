import { type ReactNode, useId, useRef, useState } from 'react';

import { Button } from '../../components/Button';
import { ButtonLink } from '../../components/ButtonLink';
import { ErrorMessage } from '../../components/QueryStates';
import { Tile, TilePlaceholder, TileTitle } from '../../components/Tile';
import { canaisPath } from '../canais/canaisPaths';
import { academiaPaths } from './academiaPaths';
import { AcademiaIcon } from './academiaIcons';
import { useLiveSummary } from './api/academyQueries';
import { type LiveNow, type LiveSummary, type UpcomingClass, liveState } from './api/liveSummaryContract';
import { formatDateBlock, formatDayAndHour, formatDaysUntil, formatDuration, formatHour } from './liveTime';
import { Kicker, PanelChip, SideBadge } from './tileParts';
import { NotifyNextButton } from './aoVivo/NotifyNextButton';
import { RemindButton } from './aoVivo/RemindButton';
import { ScheduleDialog } from './aoVivo/ScheduleDialog';

interface TileProps {
  readonly className: string;
}

/** The live side's dark panel inside the gold tile, like the pinned diary's last message on Início. */
function Panel({ children }: { readonly children: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 rounded-3xl bg-tile-dark px-4.5 py-4 text-off-white">{children}</div>
  );
}

/**
 * «Salas», the head of the live side (canvas «Telas da Academia OG»): the broadcast badge,
 * «AO VIVO · NÃO FICA GRAVADO», and a dark panel with the room open now (1a), the next class
 * (1b) or the news that none is scheduled (1c). «Agendar aula», for whoever may schedule, opens
 * `ScheduleDialog` in place.
 */
export function RoomsTile({ className }: TileProps) {
  const titleId = useId();
  const summary = useLiveSummary();
  const scheduleRef = useRef<HTMLButtonElement>(null);
  const [scheduling, setScheduling] = useState(false);

  return (
    <Tile tone="gold" labelledBy={titleId} className={className}>
      <div className="flex items-center gap-3.5">
        <SideBadge icon="live" className="bg-tile-dark text-og-gold" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <Kicker>Ao vivo · não fica gravado</Kicker>
          <h2 id={titleId} className="text-2xl leading-tight font-bold">
            Salas
          </h2>
          <p className="text-sm max-md:hidden">Na hora, com quem ensina. Só vê quem está lá.</p>
        </div>
        {summary.data?.canSchedule === true && (
          <Button
            ref={scheduleRef}
            variant="on-gold"
            className="flex-none gap-2 max-sm:px-3"
            onClick={() => {
              setScheduling(true);
            }}
          >
            <AcademiaIcon name="plus" size={18} />
            Agendar aula
          </Button>
        )}
        {scheduling && (
          <ScheduleDialog
            onClose={() => {
              setScheduling(false);
            }}
            returnFocusRef={scheduleRef}
          />
        )}
      </div>
      <Panel>
        {summary.isPending ? (
          <>
            <p role="status" className="sr-only">
              Carregando as aulas ao vivo…
            </p>
            <span aria-hidden="true" className="block h-7 w-2/3 rounded-[1.375rem] bg-off-white/12" />
            <span aria-hidden="true" className="block h-5 w-1/2 rounded-[1.375rem] bg-off-white/12" />
            <span aria-hidden="true" className="mt-auto block h-11.5 w-40 rounded-[1.375rem] bg-off-white/12" />
          </>
        ) : summary.isError ? (
          <ErrorMessage
            className="self-stretch"
            onRetry={() => {
              void summary.refetch();
            }}
          >
            Não foi possível carregar as aulas ao vivo.
          </ErrorMessage>
        ) : (
          <PanelBody summary={summary.data} readAt={summary.dataUpdatedAt} />
        )}
      </Panel>
    </Tile>
  );
}

/** `readAt`: when the summary was read, the «now» of «faltam N dias». */
function PanelBody({ summary, readAt }: { readonly summary: LiveSummary; readonly readAt: number }) {
  const [next] = summary.upcoming;

  if (summary.now !== null) {
    return <OpenRoom room={summary.now} readAt={readAt} />;
  }
  if (next !== undefined) {
    return <NextClass item={next} readAt={readAt} />;
  }
  return <NothingScheduled on={summary.notifyNext} />;
}

const initials = (nickname: string) => nickname.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 2).toUpperCase();
// The sample's circles, one token fill each, in order.
const avatarFills =
  '[&>span:nth-child(1)]:bg-tile-deep-green [&>span:nth-child(2)]:bg-tile-green [&>span:nth-child(3)]:bg-oglab-green [&>span:nth-child(4)]:bg-forest-green';

/**
 * 1a: the room open now, who is in it and «Entrar na sala». The room opens 15 minutes before the class, and
 * `startedAt` is the scheduled start, so before it the tile says «SALA ABERTA · começa às» (Gio's beta test,
 * 2027-01-01).
 */
function OpenRoom({ room, readAt }: { readonly room: LiveNow; readonly readAt: number }) {
  const titleId = useId();
  const early = Date.parse(room.startedAt) > readAt;
  const others = room.people - 1;
  const who = others > 0 ? `@${room.teacher.nickname} e mais ${String(others)} na sala` : `@${room.teacher.nickname} na sala`;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <PanelChip>
          <span aria-hidden="true" className="size-2 rounded-full bg-alert-red forced-colors:bg-[color:CanvasText]" />
          <span className="tracking-wide">{early ? 'SALA ABERTA' : 'AO VIVO AGORA'}</span>
        </PanelChip>
        <span className="text-sm text-green-gray">
          {early ? 'começa às' : 'começou às'} {formatHour(room.startedAt)}
        </span>
      </div>
      <p id={titleId} className="text-xl leading-tight font-bold wrap-break-word">
        {room.title}
      </p>
      <div className="flex items-center gap-2.5">
        <span aria-hidden="true" className={`flex ${avatarFills}`}>
          {room.sample.map((person) => (
            <span
              key={person.nickname}
              className="-ml-1.5 flex size-8 items-center justify-center rounded-full border-2 border-tile-dark text-[0.625rem] leading-none font-bold first:ml-0"
            >
              {initials(person.nickname)}
            </span>
          ))}
        </span>
        <span className="text-sm">{who}</span>
      </div>
      <ButtonLink to={academiaPaths.room(room.id)} aria-describedby={titleId} className="mt-auto gap-2 self-start">
        <AcademiaIcon name="headphones" size={20} />
        Entrar na sala
      </ButtonLink>
    </>
  );
}

/** 1b: no room open; the next class, how far it is, and «Lembrar». */
function NextClass({ item, readAt }: { readonly item: UpcomingClass; readonly readAt: number }) {
  const titleId = useId();

  return (
    <>
      <p className="text-sm font-semibold text-green-gray">Nenhuma sala aberta agora. A próxima:</p>
      <p id={titleId} className="text-xl leading-tight font-bold wrap-break-word">
        {item.title}
      </p>
      <p className="text-sm">
        {formatDayAndHour(item.startsAt)} · {formatDuration(item.durationMinutes)} · com @{item.teacher.nickname}
      </p>
      <div className="flex flex-wrap gap-1.5">
        <PanelChip gold>
          <AcademiaIcon name="clock" size={14} />
          {formatDaysUntil(item.startsAt, readAt)}
        </PanelChip>
        <PanelChip>até {item.capacity} pessoas</PanelChip>
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-3">
        <ReminderButton item={item} describedBy={titleId} />
        <span className="text-xs text-green-gray">A sala abre 15 min antes.</span>
      </div>
    </>
  );
}

/** 1c: nothing scheduled, and «Me avise da próxima». */
function NothingScheduled({ on }: { readonly on: boolean }) {
  return (
    <>
      <p className="text-lg leading-tight font-bold">Nenhuma aula ao vivo marcada</p>
      <p className="text-sm text-green-gray">Quando abrirem uma sala, avisamos você aqui no app.</p>
      <NotifyNextButton notifyNext={on} className="mt-auto self-start" />
    </>
  );
}

/** «Lembrar» or, once on, «Lembrete ativo»; pressing it again turns the reminder off. */
function ReminderButton({ item, describedBy }: { readonly item: UpcomingClass; readonly describedBy: string }) {
  return <RemindButton classId={item.id} reminded={item.reminded} describedBy={describedBy} className="flex-none" />;
}

/**
 * «Agenda ao vivo»: the classes after the one the gold tile shows, each with its date in a gold
 * block and «Lembrar». With nothing more, why, and «Ir para Canais» when nothing is scheduled.
 */
export function AgendaTile({ className }: TileProps) {
  const titleId = useId();
  const summary = useLiveSummary();

  return (
    <Tile tone="dark" labelledBy={titleId} className={className}>
      <TileTitle id={titleId}>Agenda ao vivo</TileTitle>
      {summary.isPending ? (
        [0, 1, 2].map((row) => <TilePlaceholder key={row} className="h-16" />)
      ) : summary.isError ? (
        <ErrorMessage>Não foi possível carregar a agenda.</ErrorMessage>
      ) : (
        <AgendaBody summary={summary.data} />
      )}
    </Tile>
  );
}

function AgendaBody({ summary }: { readonly summary: LiveSummary }) {
  const state = liveState(summary);
  // In 1b the first class is the gold tile's «a próxima».
  const items = state === 'next' ? summary.upcoming.slice(1) : summary.upcoming;

  if (items.length > 0) {
    return (
      <ul className="flex flex-col gap-2.5">
        {items.map((item) => (
          <li key={item.id}>
            <AgendaRow item={item} />
          </li>
        ))}
      </ul>
    );
  }
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 px-2 py-4 text-center">
      <span aria-hidden="true" className="flex size-11 items-center justify-center rounded-full bg-plant-black/25 text-og-gold">
        <AcademiaIcon name="clock" />
      </span>
      {state === 'empty' ? (
        <>
          <p className="font-semibold">Agenda vazia.</p>
          <p className="max-w-96 text-sm text-green-gray">
            As próximas aulas aparecem aqui, com dia, hora e vagas. Quer conversar agora? Os Canais de voz estão sempre
            abertos.
          </p>
          <ButtonLink to={canaisPath} variant="secondary" className="mt-1.5 gap-2">
            <AcademiaIcon name="headphones" size={20} />
            Ir para Canais
          </ButtonLink>
        </>
      ) : (
        <>
          <p className="font-semibold">Nada mais marcado.</p>
          <p className="max-w-96 text-sm text-green-gray">As próximas aulas aparecem aqui, com dia, hora e vagas.</p>
        </>
      )}
    </div>
  );
}

function AgendaRow({ item }: { readonly item: UpcomingClass }) {
  const titleId = useId();
  const block = formatDateBlock(item.startsAt);

  return (
    <div className="flex items-center gap-3 rounded-[1.375rem] bg-plant-black/30 px-2.5 py-2">
      <span
        aria-hidden="true"
        className="flex size-12.5 flex-none flex-col items-center justify-center rounded-2xl bg-tile-gold/20 text-og-gold"
      >
        <span className="text-[0.6875rem] font-bold">{block.weekday}</span>
        <span className="text-lg leading-tight font-bold">{block.day}</span>
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span id={titleId} className="truncate font-semibold">
          {item.title}
        </span>
        <span className="text-sm text-green-gray">
          <span className="sr-only">{formatDayAndHour(item.startsAt)}, </span>
          {formatHour(item.startsAt)} · {formatDuration(item.durationMinutes)} · @{item.teacher.nickname}
        </span>
      </span>
      <ReminderButton item={item} describedBy={titleId} />
    </div>
  );
}
