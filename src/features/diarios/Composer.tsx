import { useQueryClient } from '@tanstack/react-query';

import { MessageComposer } from '../media/MessageComposer';
import { appendMessage, diariesApi, diaryKeys } from './api/diariesApi';
import { isDiaryRefusal, sendFailureMessage } from './api/diariesContract';

/**
 * The diary's text box (docs/specs/diaries.md, «Messages»), the shared `MessageComposer`: «Escreva
 * no diário», «Enviar», and «Anexar foto» for one photo per message (readings chosen 19).
 */
export function Composer({ diaryId }: { readonly diaryId: string }) {
  const queryClient = useQueryClient();

  return (
    <MessageComposer
      label="Mensagem"
      placeholder="Escreva no diário"
      submitLabel="Enviar"
      send={(text, imageId) => diariesApi.send(diaryId, text, imageId)}
      onSent={(sent) => {
        appendMessage(queryClient, diaryId, sent);
        void queryClient.invalidateQueries({ queryKey: diaryKeys.lists });
      }}
      failureMessage={sendFailureMessage}
      isImageUnusable={(failure) => isDiaryRefusal(failure, 'imageUnusable')}
    />
  );
}
