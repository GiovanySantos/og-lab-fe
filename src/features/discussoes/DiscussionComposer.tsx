import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type SubmitEvent, useId, useLayoutEffect, useRef, useState } from 'react';

import { failedTitle, fieldTitle, showErrorToast } from '../../components/errorToast';
import { fieldLabel } from '../../components/useFieldAlert';
import { fieldFillClasses } from '../../components/fieldErrorClasses';
import { useLiveText } from '../../components/useLiveText';
import { messageCountFrom } from '../diarios/api/diariesContract';
import { DiaryIcon } from '../diarios/diaryIcons';
import { appendMessage, discussionKeys, discussionsApi } from './api/discussionsApi';
import { cleanText, discussionFailureMessage, messageMax, messageTextError, textLength } from './api/discussionsContract';

/** The box grows with its text up to about five lines, then scrolls inside. */
const maxBoxHeight = 132;

function countText(count: number): string {
  const over = count > messageMax;
  return `${count.toLocaleString('pt-BR')} de ${messageMax.toLocaleString('pt-BR')} caracteres${over ? ', acima do limite' : ''}`;
}

/**
 * The reply box under a discussion's feed, Diários' composer (docs/specs/diaries.md, «Messages»):
 * 1 to 4000 characters, Enter sends and Shift+Enter breaks the line; the line under it shows the
 * count near the limit or why a reply was not sent.
 */
export function DiscussionComposer({ discussionId, author }: { readonly discussionId: string; readonly author: string }) {
  const queryClient = useQueryClient();
  const fieldId = useId();
  const lineId = `${fieldId}-linha`;
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const alert = useLiveText();

  const send = useMutation({
    mutationFn: (message: string) => discussionsApi.send(discussionId, message),
    onSuccess: (sent) => {
      appendMessage(queryClient, discussionId, sent);
      void queryClient.invalidateQueries({ queryKey: discussionKeys.discussion(discussionId) });
      void queryClient.invalidateQueries({ queryKey: discussionKeys.lists });
      setText('');
    },
    onError: (failure) => {
      fail(discussionFailureMessage(failure));
    },
  });

  // The box follows its text's height, within its bounds; the tile never changes size. The height
  // is a border box, so it adds the borders to `scrollHeight`, which leaves them out: without them
  // the text overflowed by 2 px and Windows drew a scrollbar on an empty box (owner, 2026-12-11).
  // The scrollbar only shows once the text passes the maximum.
  useLayoutEffect(() => {
    const box = boxRef.current;

    if (box !== null) {
      box.style.height = 'auto';
      const content = box.scrollHeight + box.offsetHeight - box.clientHeight;
      box.style.height = `${String(Math.min(Math.max(content, 44), maxBoxHeight))}px`;
      box.style.overflowY = content > maxBoxHeight ? 'auto' : 'hidden';
    }
  }, [text]);

  function fail(message: string, title: string = failedTitle) {
    setError(message);
    alert.announce(message);
    showErrorToast({ title, detail: message });
  }

  const submit = () => {
    if (send.isPending) {
      return;
    }
    const refused = messageTextError(text);

    if (refused !== undefined) {
      fail(refused, fieldTitle(fieldLabel(boxRef.current)));
      return;
    }
    setError(undefined);
    alert.clear();
    send.mutate(cleanText(text));
  };

  const count = textLength(text);
  const line = error ?? (count >= messageCountFrom ? countText(count) : '');

  return (
    <form
      noValidate
      onSubmit={(event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        submit();
      }}
      className="flex flex-none flex-col gap-1"
    >
      <div className="flex items-end gap-2">
        <label htmlFor={fieldId} className="sr-only">
          Resposta
        </label>
        <textarea
          ref={boxRef}
          id={fieldId}
          rows={1}
          value={text}
          placeholder={`Responder a @${author}…`}
          aria-describedby={lineId}
          aria-invalid={error === undefined ? undefined : true}
          onChange={(event) => {
            setText(event.currentTarget.value);
            if (error !== undefined) {
              setError(undefined);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              submit();
            }
          }}
          className={`min-h-11 min-w-0 flex-1 resize-none rounded-[1.375rem] px-4.5 py-2.5 leading-6 ${fieldFillClasses}`}
        />
        <button
          type="submit"
          aria-label="Responder"
          className="inline-flex h-11 flex-none cursor-pointer items-center gap-2 rounded-[1.375rem] border border-transparent bg-success-green px-4 text-button font-semibold text-plant-black hover:bg-botanical-green"
        >
          <DiaryIcon name="send" />
          <span aria-hidden="true" className="max-md:hidden">
            {send.isPending ? 'Enviando…' : 'Responder'}
          </span>
        </button>
      </div>
      <p
        id={lineId}
        data-composer-line=""
        className={`pl-4.5 text-[0.8125rem] empty:hidden ${error === undefined ? 'text-green-gray' : 'font-semibold text-og-gold'}`}
      >
        {line}
      </p>
      <p role="alert" className="sr-only">
        {alert.text}
      </p>
      <p role="status" className="sr-only">
        {send.isPending ? 'Enviando…' : ''}
      </p>
    </form>
  );
}
