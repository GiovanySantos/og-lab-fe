import { useQueryClient } from '@tanstack/react-query';

import { MessageComposer } from '../media/MessageComposer';
import { appendMessage, communityApi, refreshTabs } from './api/communityApi';
import { type CommunityTab, communityFailureMessage, isCommunityRefusal } from './api/communityContract';

/**
 * The text box under a tab's feed, the shared `MessageComposer` of Diários and Discussões: 1 to
 * 4000 characters, Enter sends and Shift+Enter breaks the line, and «Anexar foto» for one photo
 * per message, its text then an optional caption (contract, readings chosen 8). From `md` it
 * reads «Escreva em <aba>»; on a phone, where the box is narrow, «Escreva».
 */
export function CommunityComposer({ tab, narrow }: { readonly tab: CommunityTab; readonly narrow: boolean }) {
  const queryClient = useQueryClient();

  return (
    <MessageComposer
      label="Mensagem"
      placeholder={narrow ? 'Escreva' : `Escreva em ${tab.name}`}
      submitLabel="Enviar"
      send={(text, imageId) => communityApi.send(tab.id, text, imageId)}
      onSent={(sent) => {
        appendMessage(queryClient, tab.id, sent);
        refreshTabs(queryClient, tab.id);
      }}
      failureMessage={communityFailureMessage}
      isImageUnusable={(failure) => isCommunityRefusal(failure, 'imageUnusable')}
    />
  );
}
