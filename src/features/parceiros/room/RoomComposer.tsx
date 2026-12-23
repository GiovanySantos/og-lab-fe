import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type SubmitEvent, useId, useLayoutEffect, useRef, useState } from 'react';

import { failedTitle, fieldTitle, showErrorToast } from '../../../components/errorToast';
import { fieldLabel } from '../../../components/useFieldAlert';
import { fieldFillClasses } from '../../../components/fieldErrorClasses';
import { useLiveText } from '../../../components/useLiveText';
import { cleanText, messageCountFrom, messageMax, messageTextError, textLength } from '../../diarios/api/diariesContract';
import { DiaryIcon } from '../../diarios/diaryIcons';
import { partnerKeys } from '../api/partnersApi';
import { appendRoomMessage, roomApi } from './roomApi';
import { roomSendFailure } from './roomContract';

/** The box grows with its text up to about five lines, then scrolls inside. */
const maxBoxHeight = 132;

function countText(count: number): string {
  const over = count > messageMax;
  return `${count.toLocaleString('pt-BR')} de ${messageMax.toLocaleString('pt-BR')} caracteres${over ? ', acima do limite' : ''}`;
}

/**
 * The text box under a room's feed, Diários' composer: 1 to 4000 characters, Enter sends and
 * Shift+Enter breaks the line; the line under it shows the count near the limit or why a message
 * was not sent.
 */
export function RoomComposer({ roomId, creator }: { readonly roomId: string; readonly creator: string }) {
  const queryClient = useQueryClient();
  const fieldId = useId();
  const lineId = `${fieldId}-linha`;
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const alert = useLiveText();

  const send = useMutation({
    mutationFn: (message: string) => roomApi.send(roomId, message),
    onSuccess: (sent) => {
      appendRoomMessage(queryClient, roomId, sent);
      void queryClient.invalidateQueries({ queryKey: partnerKeys.overview });
      setText('');
    },
    onError: (failure) => {
      fail(roomSendFailure(failure));
    },
  });

  // The box follows its text's height within its bounds, as Diários' does (owner, 2026-12-11).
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
          Mensagem
        </label>
        <textarea
          ref={boxRef}
          id={fieldId}
          rows={1}
          value={text}
          placeholder={`Escreva na sala de @${creator}…`}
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
