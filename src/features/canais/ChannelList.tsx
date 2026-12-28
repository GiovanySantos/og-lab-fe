import { useId, useRef, useState } from 'react';
import { Link } from 'react-router';

import { Button } from '../../components/Button';
import { phoneBleedClasses } from '../../components/conversationScreen';
import { Tile } from '../../components/Tile';
import { BodyState } from '../diarios/diaryParts';
import { DiaryIcon } from '../diarios/diaryIcons';
import { useVoiceChannels } from './api/voiceApi';
import type { ChannelGroup, VoiceChannel } from './api/voiceContract';
import { channelPath } from './canaisPaths';
import { DeleteChannelDialog, NewChannelDialog } from './ChannelManagement';
import { groupChannels, isFull, occupancyLine } from './channelText';
import { MoreMenu } from './MoreMenu';
import { VoiceIcon } from './voiceIcons';

interface ChannelListProps {
  /** The room open beside the list (from `md`), marked in it. */
  readonly selectedId: string | undefined;
  /** The room the reader is in now, marked «Você está aqui». */
  readonly joinedId: string | null;
  /** The groups, for whoever may manage the channels (readings chosen 10); else `undefined`. */
  readonly management: readonly ChannelGroup[] | undefined;
  readonly className?: string;
}

/**
 * The channels' tile (docs/specs/voice.md, «Screens»): «Canais», the line on how a room works,
 * and the channels under their groups' small upper-case headings, each a card with its name,
 * who is in it and «Cheia» or «Você está aqui». From `md` it takes four columns and scrolls
 * inside; below `md` it is a screen of its own. The list refreshes every 15 seconds.
 */
export function ChannelList({ selectedId, joinedId, management, className = '' }: ChannelListProps) {
  const titleId = useId();
  const channels = useVoiceChannels();
  const [creating, setCreating] = useState(false);
  const newChannelRef = useRef<HTMLButtonElement>(null);

  return (
    <Tile tone="deep-green" labelledBy={titleId} className={`${phoneBleedClasses} ${className}`}>
      <div className="flex min-h-11 items-center gap-2.5 max-md:min-h-0 max-md:justify-end">
        {/* Below `md` the top bar already shows «Canais». */}
        <h2 id={titleId} tabIndex={-1} className="flex-1 text-card-title font-bold max-md:sr-only">
          Canais
        </h2>
        {management !== undefined && (
          <Button
            ref={newChannelRef}
            variant="secondary"
            className="flex-none gap-1.5"
            onClick={() => {
              setCreating(true);
            }}
          >
            <DiaryIcon name="plus" size={18} />
            Novo canal
          </Button>
        )}
      </div>
      {creating && management !== undefined && (
        <NewChannelDialog
          groups={management}
          returnFocusRef={newChannelRef}
          onClose={() => {
            setCreating(false);
          }}
        />
      )}
      <p className="text-sm text-green-gray">Salas de voz ao vivo. Você entra mudo e liga o microfone quando quiser falar.</p>
      <div className="-mx-2 flex min-h-80 flex-col px-2 md:min-h-0 md:flex-1 md:scroll-inside">
        {channels.isPending ? (
          <BodyState role="status" icon={<VoiceIcon name="headset" />} title="Carregando canais…" />
        ) : channels.isError ? (
          <BodyState role="alert" icon={<DiaryIcon name="alert" />} title="Não foi possível carregar os canais." hint="Tente de novo em alguns segundos.">
            <Button
              variant="secondary"
              onClick={() => {
                void channels.refetch();
              }}
            >
              Tentar novamente
            </Button>
          </BodyState>
        ) : channels.data.length === 0 ? (
          <BodyState role="status" icon={<VoiceIcon name="headset" />} title="Nenhum canal aberto para a sua conta." />
        ) : (
          <div className="flex flex-col gap-3 pb-1">
            {groupChannels(channels.data).map((group) => (
              <ChannelGroupList
                key={group.id}
                name={group.name}
                channels={group.channels}
                selectedId={selectedId}
                joinedId={joinedId}
                manage={management !== undefined}
              />
            ))}
          </div>
        )}
      </div>
    </Tile>
  );
}

function ChannelGroupList({
  name,
  channels,
  selectedId,
  joinedId,
  manage,
}: {
  readonly name: string;
  readonly channels: readonly VoiceChannel[];
  readonly selectedId: string | undefined;
  readonly joinedId: string | null;
  readonly manage: boolean;
}) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-1.5">
      <h3 id={headingId} className="px-2 text-[0.8125rem] font-semibold tracking-wide text-green-gray uppercase">
        {name}
      </h3>
      <ul aria-labelledby={headingId} className="flex flex-col gap-1.5">
        {channels.map((channel) => (
          <li key={channel.id} className="relative min-w-0">
            <ChannelCard channel={channel} selected={channel.id === selectedId} joined={channel.id === joinedId} manage={manage} />
            {manage && <ChannelMenu channel={channel} />}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A manager's «⋯» on a channel's card, over its right end, and the dialog it opens. */
function ChannelMenu({ channel }: { readonly channel: VoiceChannel }) {
  const [deleting, setDeleting] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  return (
    <div className="absolute top-1/2 right-2.5 -translate-y-1/2">
      <MoreMenu
        label={`Gerenciar o canal ${channel.name}`}
        title={channel.name}
        buttonRef={buttonRef}
        items={[
          {
            id: 'delete',
            label: 'Excluir canal',
            danger: true,
            run: () => {
              setDeleting(true);
            },
          },
        ]}
        note="Só quem modera os Canais vê esta opção."
      />
      {deleting && (
        <DeleteChannelDialog
          channel={channel}
          returnFocusRef={buttonRef}
          onClose={() => {
            setDeleting(false);
          }}
        />
      )}
    </div>
  );
}

/** A channel's card, the whole card a link; the open room has the lighter fill. */
function ChannelCard({
  channel,
  selected,
  joined,
  manage,
}: {
  readonly channel: VoiceChannel;
  readonly selected: boolean;
  readonly joined: boolean;
  /** The «⋯» sits over the card's right end, so the card keeps room for it. */
  readonly manage: boolean;
}) {
  return (
    <Link
      to={channelPath(channel.id)}
      aria-current={selected ? 'page' : undefined}
      className={`flex min-h-16 items-center gap-3 rounded-[1.375rem] border border-transparent py-3 pl-3.5 -outline-offset-2 ${manage ? 'pr-16' : 'pr-3.5'} ${selected ? 'bg-off-white/14 forced-colors:border-2 forced-colors:border-[Highlight]' : 'bg-plant-black/28 hover:bg-plant-black/44'}`}
    >
      <span className={channel.people > 0 ? 'text-success-green' : 'text-green-gray'}>
        <VoiceIcon name="headset" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="leading-snug font-semibold wrap-break-word">{channel.name}</span>
        <span className="text-[0.8125rem] leading-snug text-green-gray">{occupancyLine(channel)}</span>
      </span>
      {joined ? (
        <span className="flex-none rounded-full bg-success-green px-2.5 py-0.5 text-[0.75rem] font-semibold text-plant-black">
          <span className="sr-only">, </span>Você está aqui
        </span>
      ) : (
        isFull(channel) && (
          <span className="flex-none rounded-full bg-plant-black/60 px-2.5 py-0.5 text-[0.75rem] font-semibold text-og-gold">
            <span className="sr-only">, </span>Cheia
          </span>
        )
      )}
    </Link>
  );
}
