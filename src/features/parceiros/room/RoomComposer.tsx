import { useQueryClient } from '@tanstack/react-query';

import { MessageComposer } from '../../media/MessageComposer';
import { partnerKeys } from '../api/partnersApi';
import { appendRoomMessage, roomApi } from './roomApi';
import { isRoomRefusal, roomSendFailure } from './roomContract';

/**
 * The text box under a room's feed, the shared `MessageComposer` of Diários, Discussões and
 * Comunidade: 1 to 4000 characters, Enter sends and Shift+Enter breaks the line, and «Anexar foto»
 * (or a pasted image) for one photo per message, its text then an optional caption (contract,
 * readings chosen 9; docs/decisions/2026-12-24-room-images.md). The line under it shows the count
 * near the limit or why a message was not sent.
 */
export function RoomComposer({ roomId, creator }: { readonly roomId: string; readonly creator: string }) {
  const queryClient = useQueryClient();

  return (
    <MessageComposer
      label="Mensagem"
      placeholder={`Escreva na sala de @${creator}…`}
      submitLabel="Enviar"
      send={(text, imageId) => roomApi.send(roomId, text, imageId)}
      onSent={(sent) => {
        appendRoomMessage(queryClient, roomId, sent);
        void queryClient.invalidateQueries({ queryKey: partnerKeys.overview });
      }}
      failureMessage={roomSendFailure}
      isImageUnusable={(failure) => isRoomRefusal(failure, 'imageUnusable')}
    />
  );
}
