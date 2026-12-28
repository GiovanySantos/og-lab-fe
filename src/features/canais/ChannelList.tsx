import { useId } from 'react';
import { Link } from 'react-router';

import { Button } from '../../components/Button';
import { Tile } from '../../components/Tile';
import { BodyState } from '../diarios/diaryParts';
import { DiaryIcon } from '../diarios/diaryIcons';
import { useVoiceChannels } from './api/voiceApi';
import type { VoiceChannel } from './api/voiceContract';
import { channelPath } from './canaisPaths';
import { groupChannels, isFull, occupancyLine } from './channelText';
import { VoiceIcon } from './voiceIcons';

interface ChannelListProps {
  /** The room open beside the list (from `md`), marked in it. */
  readonly selectedId: string | undefined;
  /** The room the reader is in now, marked «Você está aqui». */
  readonly joinedId: string | null;
  readonly className?: string;
}

/**
 * The channels' tile (docs/specs/voice.md, «Screens»): «Canais», the line on how a room works,
 * and the channels under their groups' small upper-case headings, each a card with its name,
 * who is in it and «Cheia» or «Você está aqui». From `md` it takes four columns and scrolls
 * inside; below `md` it is a screen of its own. The list refreshes every 15 seconds.
 */
export function ChannelList({ selectedId, joinedId, className = '' }: ChannelListProps) {
  const titleId = useId();
  const channels = useVoiceChannels();

  return (
    <Tile tone="deep-green" labelledBy={titleId} className={className}>
      <h2 id={titleId} tabIndex={-1} className="flex min-h-11 items-center text-card-title font-bold">
        Canais
      </h2>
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
              <ChannelGroupList key={group.id} name={group.name} channels={group.channels} selectedId={selectedId} joinedId={joinedId} />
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
}: {
  readonly name: string;
  readonly channels: readonly VoiceChannel[];
  readonly selectedId: string | undefined;
  readonly joinedId: string | null;
}) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-1.5">
      <h3 id={headingId} className="px-2 text-[0.8125rem] font-semibold tracking-wide text-green-gray uppercase">
        {name}
      </h3>
      <ul aria-labelledby={headingId} className="flex flex-col gap-1.5">
        {channels.map((channel) => (
          <li key={channel.id} className="min-w-0">
            <ChannelCard channel={channel} selected={channel.id === selectedId} joined={channel.id === joinedId} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A channel's card, the whole card a link; the open room has the lighter fill. */
function ChannelCard({ channel, selected, joined }: { readonly channel: VoiceChannel; readonly selected: boolean; readonly joined: boolean }) {
  return (
    <Link
      to={channelPath(channel.id)}
      aria-current={selected ? 'page' : undefined}
      className={`flex min-h-16 items-center gap-3 rounded-[1.375rem] border border-transparent px-3.5 py-3 -outline-offset-2 ${selected ? 'bg-off-white/14 forced-colors:border-2 forced-colors:border-[Highlight]' : 'bg-plant-black/28 hover:bg-plant-black/44'}`}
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
