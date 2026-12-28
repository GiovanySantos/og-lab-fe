import { useEffect, useId } from 'react';
import { Link } from 'react-router';

import { Button } from '../../components/Button';
import { MenuButton } from '../../components/MenuButton';
import { Tile } from '../../components/Tile';
import { useToast } from '../../components/toastContext';
import { BodyState, NicknameAvatar } from '../diarios/diaryParts';
import { DiaryIcon } from '../diarios/diaryIcons';
import type { RoomPerson, VoiceChannel } from './api/voiceContract';
import { canaisPath } from './canaisPaths';
import { closeTexts, isFull, mutedToast, peopleCount } from './channelText';
import type { CloseReason, RoomSnapshot } from './room/voiceConnection';
import type { VoiceRoom } from './room/useVoiceRoom';
import { VoiceIcon } from './voiceIcons';

interface RoomPanelProps {
  readonly channelId: string | undefined;
  readonly channel: VoiceChannel | undefined;
  /** The list is still loading, so an unknown id is not yet «not found». */
  readonly loading: boolean;
  readonly room: VoiceRoom;
  /** Below `md`: the room is a screen of its own, with «‹ Canais». */
  readonly standalone: boolean;
  readonly className?: string;
}

/**
 * The room (docs/specs/voice.md, «Screens»): before entering, its name, how many are in it, its
 * description and «Entrar na sala»; inside, everyone with their microphone seal and a green ring
 * while speaking, the large mute button in the state's colour and «Sair da sala». The M key turns
 * the microphone on and off while focus is not in a text field.
 */
export function RoomPanel({ channelId, channel, loading, room, standalone, className = '' }: RoomPanelProps) {
  const titleId = useId();

  if (channelId === undefined) {
    return (
      <Tile tone="dark" label="Sala" className={className}>
        <BodyState icon={<VoiceIcon name="headset" />} title="Escolha um canal para ver quem está nele." />
      </Tile>
    );
  }
  if (channel === undefined) {
    return (
      <Tile tone="dark" label="Sala" className={className}>
        {standalone && <BackLink />}
        {loading ? (
          <BodyState role="status" icon={<VoiceIcon name="headset" />} title="Carregando a sala…" />
        ) : (
          <BodyState role="alert" icon={<DiaryIcon name="alert" />} title="Esse canal não está mais disponível." />
        )}
      </Tile>
    );
  }

  const inside = room.channelId === channel.id ? room.snapshot : null;
  const failure = room.failure?.channelId === channel.id ? room.failure.message : null;

  return (
    <Tile tone="dark" labelledBy={titleId} className={className}>
      {standalone && <BackLink />}
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 id={titleId} tabIndex={-1} className="text-card-title font-bold wrap-break-word">
          {channel.name}
        </h2>
        <span className="text-sm text-green-gray">
          {inside === null ? `${String(channel.people)} de ${String(channel.capacity)}` : `${String(inside.people.length)} de ${String(channel.capacity)}`}
        </span>
        {inside?.moderator === true && <span className="text-sm font-semibold text-og-gold">Você modera esta sala</span>}
      </div>
      <p className="text-sm text-green-gray">{channel.description}</p>
      {inside === null || (inside.status === 'closed' && inside.closeReason !== null) ? (
        <Lobby channel={channel} failure={failure} closed={inside?.closeReason ?? null} onJoin={room.join} />
      ) : (
        <InRoom snapshot={inside} room={room} />
      )}
    </Tile>
  );
}

function BackLink() {
  return (
    <Link to={canaisPath} className="flex min-h-11 items-center gap-1 self-start font-semibold text-green-gray hover:text-off-white">
      <DiaryIcon name="back" size={18} />
      Canais
    </Link>
  );
}

/** Before entering, or after the room closed. */
function Lobby({
  channel,
  failure,
  closed,
  onJoin,
}: {
  readonly channel: VoiceChannel;
  readonly failure: string | null;
  readonly closed: CloseReason | null;
  readonly onJoin: (channelId: string) => void;
}) {
  const full = isFull(channel);
  const notice = closed === null || closed === 'left' ? failure : closeTexts[closed];

  return (
    <div className="mt-auto flex flex-col gap-2.5">
      <p className="text-sm">{channel.people === 0 ? 'Ninguém na sala agora.' : `Na sala · ${peopleCount(channel.people)}`}</p>
      {notice !== null && (
        <p role="alert" className="rounded-lg bg-plant-black/40 px-3 py-2 text-sm">
          {notice}
        </p>
      )}
      {!channel.canJoin ? (
        <p className="text-sm text-green-gray">Sua conta pode ver esta sala, mas ainda não entrar nela.</p>
      ) : full ? (
        <>
          <Button unavailable>Sala cheia</Button>
          <p className="text-sm text-green-gray">A sala está cheia. Assim que alguém sair, a vaga abre.</p>
        </>
      ) : (
        <>
          <p className="text-sm text-green-gray">Você entra mudo. Para falar, é só ligar o microfone.</p>
          <Button
            onClick={() => {
              onJoin(channel.id);
            }}
          >
            Entrar na sala
          </Button>
        </>
      )}
    </div>
  );
}

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
}

function InRoom({ snapshot, room }: { readonly snapshot: RoomSnapshot; readonly room: VoiceRoom }) {
  const showToast = useToast();
  const { connection } = room;
  const { status, micOn, micDenied, mutedByModerator } = snapshot;

  // The M key, outside text fields.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'm' || event.repeat || event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) {
        return;
      }
      event.preventDefault();
      connection?.setMic(!snapshot.micOn);
    };

    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [connection, snapshot.micOn]);

  useEffect(() => {
    if (mutedByModerator) {
      showToast(mutedToast);
      connection?.acknowledge();
    }
  }, [mutedByModerator, connection, showToast]);

  if (status === 'connecting' || status === 'reconnecting') {
    return <BodyState role="status" icon={<VoiceIcon name="headset" />} title={status === 'connecting' ? 'Conectando…' : 'Reconectando…'} />;
  }

  return (
    <>
      <People snapshot={snapshot} room={room} />
      <div className="mt-auto flex flex-col gap-2.5 md:flex-row md:items-center">
        <button
          type="button"
          aria-pressed={micOn}
          disabled={micDenied}
          onClick={() => {
            connection?.setMic(!micOn);
          }}
          className={`inline-flex min-h-14 items-center justify-center gap-2.5 rounded-full border px-6 text-button font-semibold max-md:w-full ${
            micDenied
              ? 'cursor-not-allowed border-dashed border-green-gray bg-transparent text-green-gray'
              : micOn
                ? 'cursor-pointer border-success-green bg-success-green text-plant-black hover:bg-botanical-green'
                : 'cursor-pointer border-alert-red bg-alert-red text-plant-black hover:bg-alert-surface hover:text-off-white'
          }`}
        >
          <VoiceIcon name={micOn ? 'mic' : 'mic-off'} size={26} />
          {micOn ? 'Microfone ligado · Clique para ficar mudo' : 'Você está mudo · Clique para falar'}
        </button>
        <div className="flex flex-1 flex-col gap-0.5 text-sm">
          {micDenied ? (
            <p role="alert">O navegador não liberou o microfone. Libere nas configurações do site para falar.</p>
          ) : (
            <>
              <p>{micOn ? 'Todos na sala ouvem você.' : 'Ninguém ouve você enquanto estiver mudo.'}</p>
              <p className="text-green-gray">Atalho: a tecla M liga e desliga o microfone.</p>
            </>
          )}
        </div>
        <Button variant="secondary" className="gap-1.5" onClick={room.leave}>
          <VoiceIcon name="leave" size={20} />
          Sair da sala
        </Button>
      </div>
    </>
  );
}

/** Everyone in the room: those speaking first, the reader first among them, or last. */
function orderPeople(people: readonly RoomPerson[], me: string | null, speaking: ReadonlySet<string>): readonly RoomPerson[] {
  const rank = (person: RoomPerson): number => {
    const mine = person.participantId === me;

    if (speaking.has(person.participantId)) {
      return mine ? 0 : 1;
    }
    return mine ? 3 : 2;
  };

  return [...people].sort((a, b) => rank(a) - rank(b));
}

function People({ snapshot, room }: { readonly snapshot: RoomSnapshot; readonly room: VoiceRoom }) {
  const headingId = useId();
  const ordered = orderPeople(snapshot.people, snapshot.me, snapshot.speaking);

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2 md:min-h-0 md:flex-1">
      <h3 id={headingId} className="text-sm font-semibold">
        Na sala · {snapshot.people.length}
      </h3>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-[0.8125rem] text-green-gray">
        <span>
          <span aria-hidden="true" className="mr-1 inline-block size-2.5 rounded-full ring-2 ring-success-green" />
          falando agora
        </span>
        <span>
          <span aria-hidden="true" className="mr-1 inline-block size-2.5 rounded-full bg-success-green" />
          microfone ligado
        </span>
        <span>
          <span aria-hidden="true" className="mr-1 inline-block size-2.5 rounded-full bg-alert-red" />
          mudo
        </span>
      </p>
      {snapshot.moderator && (
        <p className="text-[0.8125rem] text-green-gray">Quem fica mudo pode ligar o microfone de novo. Quem sai da sala pode voltar.</p>
      )}
      {/* Padded, so the ring of whoever speaks is never cut by the list's scrolling edge; a moderator's
          cards are wider, so each «Moderar» sits whole under its own person. */}
      <ul
        className={`grid gap-3 p-1.5 md:scroll-inside ${
          snapshot.moderator ? 'grid-cols-2 md:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))]' : 'grid-cols-5 md:grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))]'
        }`}
      >
        {ordered.map((person) => (
          <li key={person.participantId} className="min-w-0">
            <PersonCard person={person} me={person.participantId === snapshot.me} speaking={snapshot.speaking.has(person.participantId)} moderating={snapshot.moderator} room={room} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function PersonCard({
  person,
  me,
  speaking,
  moderating,
  room,
}: {
  readonly person: RoomPerson;
  readonly me: boolean;
  readonly speaking: boolean;
  readonly moderating: boolean;
  readonly room: VoiceRoom;
}) {
  const nameId = useId();
  const state = speaking ? 'falando agora' : person.micOn ? 'microfone ligado' : 'mudo';

  return (
    <div className="flex flex-col items-center gap-1 text-center">
      <span className={`relative flex rounded-full p-0.5 ${speaking ? 'ring-3 ring-success-green' : ''}`}>
        <NicknameAvatar nickname={person.nickname} />
        <span
          aria-hidden="true"
          className={`absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full ${person.micOn ? 'bg-success-green text-plant-black' : 'bg-alert-red text-plant-black'}`}
        >
          <VoiceIcon name={person.micOn ? 'mic' : 'mic-off'} size={12} />
        </span>
      </span>
      <span id={nameId} className="w-full truncate text-[0.8125rem] font-semibold">
        @{person.nickname}
        {me && ' (você)'}
        <span className="sr-only">, {state}</span>
      </span>
      {moderating && !me && (
        <MenuButton
          label="Moderar"
          targetIds={nameId}
          className="w-full"
          items={[
            {
              id: 'mute',
              label: `Deixar @${person.nickname} mudo`,
              onSelect: () => {
                room.connection?.mute(person.participantId);
              },
            },
            {
              id: 'remove',
              label: `Tirar @${person.nickname} da sala`,
              variant: 'danger',
              onSelect: () => {
                room.connection?.remove(person.participantId);
              },
            },
          ]}
        />
      )}
    </div>
  );
}
