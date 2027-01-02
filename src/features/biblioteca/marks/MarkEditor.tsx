import { useQueryClient } from '@tanstack/react-query';
import { useId, useMemo, useRef, useState } from 'react';

import { Button } from '../../../components/Button';
import { FormDialog } from '../../../components/FormDialog';
import { TextAreaField } from '../../../components/TextAreaField';
import { fieldFillClasses } from '../../../components/fieldErrorClasses';
import { TextField } from '../../../components/TextField';
import { isContractError } from '../../../lib/httpErrors';
import { libraryApi, refreshMarks } from '../api/libraryApi';
import { libraryErrors, libraryLimits, type MarkColor, markColors } from '../api/libraryContract';
import { hideableWords, type MarkDraft, markColorClasses, markColorNames, markSaveErrors, topicFromQuote } from './markModel';
import { FieldNeedMark } from '../../../components/FieldNeed';

const fieldErrors = {
  note: `A nota pode ter até ${libraryLimits.note.toLocaleString('pt-BR')} caracteres.`,
  topic: `Dê um nome ao tópico, com até ${String(libraryLimits.markTopic)} caracteres.`,
} as const;

const choiceClasses = (chosen: boolean) =>
  `flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-3 text-sm font-semibold has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-og-gold ${
    chosen ? 'bg-off-white text-plant-black' : 'bg-off-white/12 hover:bg-off-white/20'
  }`;

const length = (value: string) => Array.from(value).length;

function failureOf(error: unknown): string {
  if (isContractError(error, 409, libraryErrors.limitReached)) {
    return markSaveErrors.limit;
  }
  if (isContractError(error, 404, libraryErrors.notFound) || isContractError(error, 400, libraryErrors.invalidInput)) {
    return markSaveErrors.gone;
  }
  return markSaveErrors.failed;
}

interface MarkEditorProps {
  readonly textId: string;
  readonly draft: MarkDraft;
  readonly onDone: () => void;
}

/**
 * «Anotar», «Fixar como tópico» or opening a mark: its colour, its note and whether it is a
 * pinned topic, on the kit's `FormDialog`. A mark the reader has can also be deleted here.
 */
export function MarkEditor({ textId, draft, onDone }: MarkEditorProps) {
  const queryClient = useQueryClient();
  const mark = draft.kind === 'edit' ? draft.mark : null;
  const quote = mark?.quote ?? (draft.kind === 'new' ? draft.passage.quote : '');
  const [color, setColor] = useState<MarkColor>(draft.kind === 'edit' ? draft.mark.color : draft.color);
  const [pinned, setPinned] = useState(draft.kind === 'edit' ? draft.mark.topic !== null : draft.pin);
  const [topic, setTopic] = useState(mark?.topic ?? topicFromQuote(quote));
  const [errors, setErrors] = useState<{ readonly note?: string | undefined; readonly topic?: string | undefined }>({});
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const [pending, setPending] = useState(false);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const topicRef = useRef<HTMLInputElement>(null);
  const quoteId = useId();
  const hiddenId = useId();
  const hiddenHintId = useId();
  const words = useMemo(() => hideableWords(quote), [quote]);

  const finish = () => {
    refreshMarks(queryClient);
    onDone();
  };

  const save = (form: FormData) => {
    const noteValue = form.get('note');
    const note = typeof noteValue === 'string' ? noteValue.normalize('NFC').trim() : '';
    const name = topic.normalize('NFC').trim();
    const next = {
      note: length(note) > libraryLimits.note ? fieldErrors.note : undefined,
      topic: pinned && (name === '' || length(name) > libraryLimits.markTopic || name.includes('\n')) ? fieldErrors.topic : undefined,
    };

    setErrors(next);
    if (next.note !== undefined) {
      noteRef.current?.focus();
      return;
    }
    if (next.topic !== undefined) {
      topicRef.current?.focus();
      return;
    }

    const hiddenValue = form.get('hidden');
    const hidden = typeof hiddenValue === 'string' && words.includes(hiddenValue) ? hiddenValue : null;
    const change = { color, note, topic: pinned ? name : null, hidden };
    const request =
      draft.kind === 'edit'
        ? libraryApi.changeMark(draft.mark.id, change)
        : libraryApi.createMark(textId, { chapterId: draft.chapterId, ...draft.passage, ...change });

    setPending(true);
    setFailure(undefined);
    request.then(finish, (error: unknown) => {
      setPending(false);
      setFailure(failureOf(error));
    });
  };

  const remove = () => {
    if (mark === null) {
      return;
    }
    setPending(true);
    setFailure(undefined);
    libraryApi.deleteMark(mark.id).then(finish, () => {
      setPending(false);
      setFailure(markSaveErrors.deleteFailed);
    });
  };

  return (
    <FormDialog
      title={draft.kind === 'edit' ? 'Sua marcação' : pinned ? 'Fixar como tópico' : 'Anotar trecho'}
      describedBy={quoteId}
      submitLabel="Salvar"
      pendingLabel="Salvando…"
      pending={pending}
      error={failure}
      errorMessages={Object.values(markSaveErrors)}
      onSubmit={save}
      onCancel={onDone}
      initialFocusRef={noteRef}
    >
      <blockquote id={quoteId} className="border-l-4 border-off-white/40 pl-3 italic">
        {`“${quote}”`}
      </blockquote>
      {mark?.changed === true && <p className="text-sm text-green-gray">Este trecho mudou no texto depois que você o marcou.</p>}
      <fieldset>
        <legend className="mb-2 font-semibold">Cor</legend>
        <div className="flex flex-wrap gap-2">
          {markColors.map((option) => (
            <label key={option} className={choiceClasses(color === option)}>
              <input
                type="radio"
                name="mark-color"
                value={option}
                checked={color === option}
                onChange={() => {
                  setColor(option);
                }}
                className="sr-only"
              />
              <span aria-hidden="true" className={`size-3 rounded-full ${markColorClasses[option].dot}`} />
              {markColorNames[option]}
            </label>
          ))}
        </div>
      </fieldset>
      <TextAreaField need="optional"
        ref={noteRef}
        label="Sua nota"
        name="note"
        maxLength={libraryLimits.note}
        defaultValue={mark?.note ?? ''}
        error={errors.note}
        errorMessages={[fieldErrors.note]}
      />
      <label className="flex min-h-11 cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          checked={pinned}
          onChange={(event) => {
            setPinned(event.currentTarget.checked);
          }}
          className="size-5 accent-success-green"
        />
        Fixar como tópico
      </label>
      {pinned && (
        <TextField need="required"
          ref={topicRef}
          label="Nome do tópico"
          name="topic"
          value={topic}
          onChange={(event) => {
            setTopic(event.currentTarget.value);
          }}
          error={errors.topic}
          errorMessages={[fieldErrors.topic]}
        />
      )}
      {words.length > 0 && (
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-baseline gap-x-1.5">
            <label htmlFor={hiddenId} className="font-semibold">
              Revisar este trecho
            </label>
            <FieldNeedMark need="optional" />
          </div>
          <select
            id={hiddenId}
            name="hidden"
            defaultValue={mark?.hidden ?? ''}
            aria-describedby={hiddenHintId}
            className={`min-h-11.5 w-full min-w-0 rounded-lg px-4 ${fieldFillClasses}`}
          >
            <option value="">Não revisar</option>
            {words.map((word) => (
              <option key={word} value={word}>{`Esconder «${word}»`}</option>
            ))}
          </select>
          <p id={hiddenHintId} className="text-sm text-green-gray">
            A palavra escondida vira a lacuna do cartão na sua revisão.
          </p>
        </div>
      )}
      {mark !== null && (
        <div>
          <Button variant="danger" onClick={() => { if (!pending) { remove(); } }}>
            Excluir marcação
          </Button>
        </div>
      )}
    </FormDialog>
  );
}
