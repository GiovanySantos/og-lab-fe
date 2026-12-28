import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';

import { PageTitle } from '../../components/PageTitle';
import { ToastProvider } from '../../components/Toast';
import { usePhoneFullScreen } from '../../lib/phoneFullScreen';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { useSession } from '../auth/useSession';
import { useChannelManagement, useVoiceChannels } from './api/voiceApi';
import { canaisPath, channelPath } from './canaisPaths';
import { ChannelList } from './ChannelList';
import { RoomPanel } from './RoomPanel';
import { useVoiceRoom } from './room/useVoiceRoom';

/** The side-by-side layout, from `md` (48rem), as the shell's. */
const wideQuery = '(min-width: 48rem)';

/**
 * Canais (docs/specs/voice.md; the canvas approved by the owner on 2026-12-28), Comunidade's
 * layout: from `md` the channels (four columns) and the room (eight) side by side; `/canais`
 * opens the first channel there. Below `md` the list and a room are separate screens. The room
 * the reader is in stays open while they browse the other channels, and closes with the page.
 */
export function CanaisPage() {
  const { channelId } = useParams();
  const navigate = useNavigate();
  const wide = useMediaQuery(wideQuery, true);
  const channels = useVoiceChannels();
  const room = useVoiceRoom();
  const first = channels.data?.[0];
  const open = channels.data?.find((channel) => channel.id === channelId);
  const { state } = useSession();
  // Only an admin, or whoever moderates a channel, asks whether they may manage them (readings chosen 10).
  const management = useChannelManagement(
    (state.status === 'signedIn' && state.user.isAdmin) || channels.data?.some((channel) => channel.canModerate) === true,
  );
  // The names the list gave, so a channel deleted under the reader is still named in the notice.
  const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map());
  const [namedList, setNamedList] = useState(channels.data);

  if (channels.data !== namedList) {
    setNamedList(channels.data);
    setNames(new Map([...names, ...(channels.data ?? []).map((channel): [string, string] => [channel.id, channel.name])]));
  }

  useEffect(() => {
    if (wide && channelId === undefined && first !== undefined) {
      void navigate(channelPath(first.id), { replace: true });
    }
  }, [wide, channelId, first, navigate]);

  const title = open === undefined ? 'Canais · OGLAB' : `${open.name} · Canais · OGLAB`;
  const showList = wide || channelId === undefined;
  const showRoom = wide || channelId !== undefined;
  usePhoneFullScreen(!wide && channelId !== undefined);

  return (
    <ToastProvider>
      <title>{title}</title>
      <PageTitle className="sr-only" focusPath={wide ? canaisPath : (channelId ?? canaisPath)}>
        Canais
      </PageTitle>
      <div className="mt-1 flex flex-col gap-2.5 md:mt-0 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-[minmax(0,1fr)]">
        {showList && <ChannelList selectedId={wide ? channelId : undefined} joinedId={room.channelId} management={management} className="md:col-span-4 md:min-h-0" />}
        {showRoom && (
          <RoomPanel
            channelId={channelId}
            channel={open}
            loading={channels.isPending}
            room={room}
            standalone={!wide}
            knownName={channelId === undefined ? undefined : names.get(channelId)}
            className="md:col-span-8 md:min-h-0"
          />
        )}
      </div>
    </ToastProvider>
  );
}
