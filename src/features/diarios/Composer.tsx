import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type SubmitEvent, useId, useLayoutEffect, useRef, useState } from 'react';

import { fieldFillClasses } from '../../components/fieldErrorClasses';
import { ReservedMessage } from '../../components/ReservedMessage';
import { useLiveText } from '../../components/useLiveText';
import { appendMessage, diariesApi, diaryKeys } from './api/diariesApi';
import {
  cleanText,
  messageCountFrom,
  messageMax,
  messageTextError,
  messageTextMessages,
  sendFailureMessage,
  sendFailureMessages,
  textLength,
} from './api/diariesContract';
import { DiaryIcon } from './diaryIcons';

/** The box grows with its text up to about five lines, then scrolls inside. */
const maxBoxHeight = 132;

function countText(count: number): string {
  const over = count > messageMax;
  return `${count.toLocaleString('pt-BR')} de ${messageMax.toLocaleString('pt-BR')} caracteres${over ? ', acima do limite' : ''}`;
}

/** Every text the line under the box can show: the room it keeps from the first render. */
const composerLineMessages: readonly string[] = [
  ...messageTextMessages,
  ...sendFailureMessages,
  countText(messageMax + 1),
];

/**
 * The text box under the feed (docs/specs/diaries.md, «Messages»): 1 to 4000 characters, Enter
 * sends and Shift+Enter breaks the line. The line under it keeps its room from the start and
 * shows the count near the limit («3.600 de 4.000 caracteres») or why a message was not sent.
 */
export function Composer({ diaryId }: { readonly diaryId: string }) {
  const queryClient = useQueryClient();
  const fieldId = useId();
  const lineId = `${fieldId}-linha`;
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const alert = useLiveText();

  const send = useMutation({
    mutationFn: (message: string) => diariesApi.send(diaryId, message),
    onSuccess: (sent) => {
      appendMessage(queryClient, diaryId, sent);
      void queryClient.invalidateQueries({ queryKey: diaryKeys.lists });
      setText('');
    },
    onError: (failure) => {
      fail(sendFailureMessage(failure));
    },
  });

  // The box follows its text's height, within its bounds; the tile never changes size.
  useLayoutEffect(() => {
    const box = boxRef.current;

    if (box !== null) {
      box.style.height = 'auto';
      box.style.height = `${String(Math.min(Math.max(box.scrollHeight, 44), maxBoxHeight))}px`;
    }
  }, [text]);

  function fail(message: string) {
    setError(message);
    alert.announce(message);
  }

  const submit = () => {
    if (send.isPending) {
      return;
    }
    const refused = messageTextError(text);

    if (refused !== undefined) {
      fail(refused);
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
          Mensagem
        </label>
        <textarea
          ref={boxRef}
          id={fieldId}
          rows={1}
          value={text}
          placeholder="Escreva no diário"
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
          aria-label="Enviar"
          className="inline-flex h-11 flex-none cursor-pointer items-center gap-2 rounded-[1.375rem] border border-transparent bg-success-green px-4 text-button font-semibold text-plant-black hover:bg-botanical-green"
        >
          <DiaryIcon name="send" />
          <span aria-hidden="true" className="max-md:hidden">
            {send.isPending ? 'Enviando…' : 'Enviar'}
          </span>
        </button>
      </div>
      <ReservedMessage
        id={lineId}
        messages={composerLineMessages}
        message={line}
        messageClassName={`pl-4.5 text-[0.8125rem] ${error === undefined ? 'text-green-gray' : 'font-semibold text-og-gold'}`}
      />
      <p role="alert" className="sr-only">
        {alert.text}
      </p>
      <p role="status" className="sr-only">
        {send.isPending ? 'Enviando…' : ''}
      </p>
    </form>
  );
}
