import { useQueryClient } from '@tanstack/react-query';

import { MessageComposer } from '../media/MessageComposer';
import { appendMessage, discussionKeys, discussionsApi } from './api/discussionsApi';
import { discussionFailureMessage, isDiscussionRefusal } from './api/discussionsContract';

/**
 * The reply box under a discussion's feed, Diários' composer (`MessageComposer`): 1 to 4000
 * characters, Enter sends and Shift+Enter breaks the line, and «Anexar foto» for one photo per
 * reply, its text then an optional caption (readings chosen 15).
 */
export function DiscussionComposer({ discussionId, author }: { readonly discussionId: string; readonly author: string }) {
  const queryClient = useQueryClient();

  return (
    <MessageComposer
      label="Resposta"
      placeholder={`Responder a @${author}…`}
      submitLabel="Responder"
      send={(text, imageId) => discussionsApi.send(discussionId, text, imageId)}
      onSent={(sent) => {
        appendMessage(queryClient, discussionId, sent);
        void queryClient.invalidateQueries({ queryKey: discussionKeys.discussion(discussionId) });
        void queryClient.invalidateQueries({ queryKey: discussionKeys.lists });
      }}
      failureMessage={discussionFailureMessage}
      isImageUnusable={(failure) => isDiscussionRefusal(failure, 'imageUnusable')}
    />
  );
}
