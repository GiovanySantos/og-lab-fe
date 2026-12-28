import { type ReactNode, useEffect, useId } from 'react';
import { Link } from 'react-router';

import { Button } from '../../components/Button';
import { ConversationBar } from '../../components/ConversationBar';
import { Tile } from '../../components/Tile';
import { useToast } from '../../components/toastContext';
import { BodyState, NicknameAvatar } from '../diarios/diaryParts';
import { DiaryIcon } from '../diarios/diaryIcons';
import { useRoomPeople } from './api/voiceApi';
import type { RoomListener, RoomPerson, VoiceChannel } from './api/voiceContract';
import { canaisPath } from './canaisPaths';
import { closeText, deletedText, isFull, mutedToast, peopleCount } from './channelText';
import { MoreMenu } from './MoreMenu';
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
  /** The last name the list gave this channel: a deleted channel is no longer in it. */
  readonly knownName: string | undefined;
  readonly className?: string;
}

/**
 * The room (docs/specs/voice.md, «Screens»; the canvas sections approved by the owner on
 * 2026-12-28): its name, how many are in it and its description; then everyone in it, in cards at
 * the centre of the panel, as the reader sees them from outside too (readings chosen 11), each
 * with their microphone seal and, while speaking, a whole green ring and a green border; and at
 * the foot «Entrar na sala», or inside the large mute button in the state's colour and «Sair da
 * sala». A moderator's «⋯» on each card mutes or removes. The M key turns the microphone on and
 * off while focus is not in a text field.
 */
export function RoomPanel({ channelId, channel, loading, room, standalone, knownName, className = '' }: RoomPanelProps) {
  const titleId = useId();
  const inside = channel !== undefined && room.channelId === channel.id ? room.snapshot : null;
  const lobby = inside === null || (inside.status === 'closed' && inside.closeReason !== null);
  const listeners = useRoomPeople(channel?.id, lobby);

  if (channelId === undefined) {
    return (
      <Tile tone="dark" label="Sala" className={className}>
        <BodyState icon={<VoiceIcon name="headset" />} title="Escolha um canal para ver quem está nele." />
      </Tile>
    );
  }
  if (channel === undefined) {
    const deleted = room.channelId === channelId && room.snapshot?.closeReason === 'deleted';

    return (
      <Tile tone="dark" label="Sala" className={`${standalone ? phoneRoomClasses : ''} ${className}`}>
        {standalone && <BackLink />}
        {loading ? (
          <BodyState role="status" icon={<VoiceIcon name="headset" />} title="Carregando a sala…" />
        ) : (
          <BodyState
            role="alert"
            icon={<DiaryIcon name="alert" />}
            title={deleted ? deletedText(knownName ?? channelId) : 'Esse canal não está mais disponível.'}
          />
        )}
      </Tile>
    );
  }

  const failure = room.failure?.channelId === channel.id ? room.failure.message : null;
  const count =
    inside === null || lobby ? `${String(channel.people)} de ${String(channel.capacity)}` : `${String(inside.people.length)} de ${String(channel.capacity)}`;
  const moderating = inside?.moderator === true && !lobby;

  return (
    <Tile tone="dark" labelledBy={titleId} className={`${standalone ? phoneRoomClasses : ''} ${className}`}>
      {standalone ? (
        <>
          <div className="-mx-3">
            <ConversationBar titleId={titleId} title={channel.name} back={backToList} subtitle={[count, channel.description].join(' · ')} />
          </div>
          {moderating && <p className="text-sm font-semibold text-og-gold">Você modera esta sala</p>}
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 id={titleId} tabIndex={-1} className="text-card-title font-bold wrap-break-word">
              {channel.name}
            </h2>
            <span className="text-sm text-green-gray">{count}</span>
            {moderating && <span className="text-sm font-semibold text-og-gold">Você modera esta sala</span>}
          </div>
          <p className="text-sm text-green-gray">{channel.description}</p>
        </>
      )}
      {lobby ? (
        <>
          <OutsidePeople channel={channel} listeners={listeners.data} />
          <Lobby channel={channel} failure={failure} closed={inside?.closeReason ?? null} onJoin={room.join} />
        </>
      ) : (
        <InRoom snapshot={inside} room={room} />
      )}
    </Tile>
  );
}

/** Below `md`, the way back to the channels. */
const backToList = { to: canaisPath, label: 'Canais' } as const;

/**
 * Below `md` the open room holds the whole window (owner, 2026-12-28), its bar on top and its
 * controls at the foot, above the home indicator; what does not fit scrolls.
 */
const phoneRoomClasses =
  'max-md:fixed max-md:inset-0 max-md:z-10 max-md:rounded-none max-md:border-0 max-md:px-3 max-md:pt-0 max-md:pb-[calc(0.75rem+env(safe-area-inset-bottom))]';

function BackLink() {
  return (
    <Link to={canaisPath} className="flex min-h-11 items-center gap-1 self-start font-semibold text-green-gray hover:text-off-white">
      <DiaryIcon name="back" size={18} />
      Canais
    </Link>
  );
}

/** Who is in the room, seen from outside: the list's count until the people arrive. */
function OutsidePeople({ channel, listeners }: { readonly channel: VoiceChannel; readonly listeners: readonly RoomListener[] | undefined }) {
  const count = listeners?.length ?? channel.people;

  return (
    <PeopleArea count={count}>
      {listeners === undefined ? (
        channel.people > 0 && <p className="text-sm text-green-gray">Na sala · {peopleCount(channel.people)}</p>
      ) : (
        <CardList large={listeners.length <= largeUpTo}>
          {listeners.map((listener, index) => (
            // Nicknames are unique; the index keeps two cards apart while a list catches up.
            <PersonCard key={`${listener.nickname}-${String(index)}`} nickname={listener.nickname} micOn={listener.micOn} speaking={listener.speaking} large={listeners.length <= largeUpTo} />
          ))}
        </CardList>
      )}
    </PeopleArea>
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
  const notice = closed === null || closed === 'left' ? failure : closeText(closed, channel.name);

  return (
    <div className="flex flex-col gap-2.5">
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

/** Up to this many people, the cards are large; past it, compact. */
const largeUpTo = 6;

/** «Na sala · N» with the legend, then the people at the centre of what is left of the panel. */
function PeopleArea({ count, children }: { readonly count: number; readonly children: ReactNode }) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.8125rem] text-green-gray">
        <h3 id={headingId} className="text-sm font-semibold text-off-white">
          Na sala · {count}
        </h3>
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
      </div>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center-safe p-1.5 scroll-inside">
        {count === 0 ? <p className="text-green-gray">Ninguém na sala agora.</p> : children}
      </div>
    </section>
  );
}

function CardList({ large, children }: { readonly large: boolean; readonly children: ReactNode }) {
  return <ul className={`flex flex-wrap justify-center ${large ? 'gap-4' : 'gap-2.5'}`}>{children}</ul>;
}

function People({ snapshot, room }: { readonly snapshot: RoomSnapshot; readonly room: VoiceRoom }) {
  const ordered = orderPeople(snapshot.people, snapshot.me, snapshot.speaking);
  const large = ordered.length <= largeUpTo;

  return (
    <PeopleArea count={snapshot.people.length}>
      <CardList large={large}>
        {ordered.map((person) => {
          const me = person.participantId === snapshot.me;

          return (
            <PersonCard
              key={person.participantId}
              nickname={person.nickname}
              me={me}
              micOn={person.micOn}
              speaking={snapshot.speaking.has(person.participantId)}
              large={large}
              menu={snapshot.moderator && !me ? <ModerateMenu person={person} room={room} /> : null}
            />
          );
        })}
      </CardList>
    </PeopleArea>
  );
}

/** A moderator's «⋯» on a person's card: «Deixar mudo» and «Tirar da sala». */
function ModerateMenu({ person, room }: { readonly person: RoomPerson; readonly room: VoiceRoom }) {
  return (
    <MoreMenu
      label={`Moderar @${person.nickname}`}
      title={`@${person.nickname}`}
      size="sm"
      items={[
        {
          id: 'mute',
          label: `Deixar @${person.nickname} mudo`,
          run: () => {
            room.connection?.mute(person.participantId);
          },
        },
        {
          id: 'remove',
          label: `Tirar @${person.nickname} da sala`,
          danger: true,
          run: () => {
            room.connection?.remove(person.participantId);
          },
        },
      ]}
      note="Quem fica mudo pode ligar o microfone de novo. Quem sai da sala pode voltar."
    />
  );
}

/**
 * A person's card: the avatar with its microphone seal, the @nickname and, while speaking, a whole
 * green ring with room around the avatar and a green border on the card.
 */
function PersonCard({
  nickname,
  me = false,
  micOn,
  speaking,
  large,
  menu = null,
}: {
  readonly nickname: string;
  readonly me?: boolean;
  readonly micOn: boolean;
  readonly speaking: boolean;
  readonly large: boolean;
  readonly menu?: ReactNode;
}) {
  const state = speaking ? 'falando agora' : micOn ? 'microfone ligado' : 'mudo';

  return (
    <li
      className={`relative flex flex-col items-center justify-center rounded-[1.125rem] border-2 bg-plant-black/30 px-2 text-center ${
        large ? 'h-40 w-44 gap-3.5' : 'h-26 w-28 gap-2'
      } ${speaking ? 'border-success-green' : 'border-transparent'}`}
    >
      <span className={`relative flex rounded-full ${speaking ? 'outline-3 outline-offset-3 outline-success-green' : ''}`}>
        <NicknameAvatar nickname={nickname} size={large ? 'xl' : 'lg'} />
        <span
          aria-hidden="true"
          className={`absolute -right-1 -bottom-1 flex size-5.5 items-center justify-center rounded-full ring-2 ring-forest-green ${micOn ? 'bg-success-green' : 'bg-alert-red'} text-plant-black`}
        >
          <VoiceIcon name={micOn ? 'mic' : 'mic-off'} size={12} />
        </span>
      </span>
      <span className={`w-full truncate font-semibold ${large ? 'text-[0.9375rem]' : 'text-[0.8125rem]'}`}>
        @{nickname}
        {me && ' (você)'}
        <span className="sr-only">, {state}</span>
      </span>
      {menu !== null && <div className={`absolute ${large ? 'top-1.5 right-1.5' : 'top-0.5 right-0.5'}`}>{menu}</div>}
    </li>
  );
}
