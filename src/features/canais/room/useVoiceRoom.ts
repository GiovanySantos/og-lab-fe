import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import { voiceApi, voiceKeys } from '../api/voiceApi';
import { voiceFailureMessage } from '../api/voiceContract';
import { voicePaths } from '../api/voicePaths';
import { type RoomSnapshot, VoiceConnection } from './voiceConnection';
import { useVoiceDevices } from './voiceDevicesContext';

export interface VoiceRoom {
  /** The channel whose room the reader is in, or entering. */
  readonly channelId: string | null;
  readonly connection: VoiceConnection | null;
  readonly snapshot: RoomSnapshot | null;
  /** Why the last entry failed, in pt-BR, until the next one. */
  readonly failure: { readonly channelId: string; readonly message: string } | null;
  readonly join: (channelId: string) => void;
  readonly leave: () => void;
}

const noRoom = (): (() => void) => () => undefined;
const noSnapshot = (): null => null;

/**
 * The reader's one room at a time, kept while they browse the other channels and closed when
 * they leave it, enter another or leave the page (docs/specs/voice.md, «Screens»).
 */
export function useVoiceRoom(): VoiceRoom {
  const devices = useVoiceDevices();
  const queryClient = useQueryClient();
  const [connection, setConnection] = useState<VoiceConnection | null>(null);
  const [channelId, setChannelId] = useState<string | null>(null);
  const [failure, setFailure] = useState<VoiceRoom['failure']>(null);
  const snapshot = useSyncExternalStore(connection?.subscribe ?? noRoom, connection?.getSnapshot ?? noSnapshot);

  const join = useCallback(
    (next: string) => {
      connection?.leave();

      const opened = new VoiceConnection({
        channelId: next,
        origin: window.location.origin,
        ticket: (id) => voiceApi.ticket(id),
        socketUrl: voicePaths.socket,
        devices,
      });

      setFailure(null);
      setConnection(opened);
      setChannelId(next);
      opened.open().catch((error: unknown) => {
        setFailure({ channelId: next, message: voiceFailureMessage(error) });
        setConnection(null);
        setChannelId(null);
        void queryClient.invalidateQueries({ queryKey: voiceKeys.channels });
      });
    },
    [connection, devices, queryClient],
  );

  const leave = useCallback(() => {
    connection?.leave();
    setConnection(null);
    setChannelId(null);
    void queryClient.invalidateQueries({ queryKey: voiceKeys.channels });
  }, [connection, queryClient]);

  // A deleted channel leaves the list at once, not at its next refresh.
  const deleted = snapshot?.closeReason === 'deleted';

  useEffect(() => {
    if (deleted) {
      void queryClient.invalidateQueries({ queryKey: voiceKeys.channels });
    }
  }, [deleted, queryClient]);

  // Leaving the page closes the room, the socket and the microphone.
  useEffect(
    () => () => {
      connection?.leave();
    },
    [connection],
  );

  return { channelId, connection, snapshot, failure, join, leave };
}
