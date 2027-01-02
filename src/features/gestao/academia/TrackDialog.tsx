import { useMutation } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { Button } from '../../../components/Button';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { fieldFillClasses } from '../../../components/fieldErrorClasses';
import { FormDialog } from '../../../components/FormDialog';
import { TextField } from '../../../components/TextField';
import { reportFirstInvalid, useFieldAlert } from '../../../components/useFieldAlert';
import type { AdminTrack } from '../../academia/api/recordedCoursesContract';
import { useAudienceOptions } from '../../biblioteca/api/libraryApi';
import { academyAdminApi, type TrackFields } from './academyAdminApi';
import { academyFailureMessage, academyFailureMessages, academyRefusal } from './academyAdminErrors';
import { formChoice, formText, optionalTextError, titleError } from './academyFormRules';
import { FieldNeedMark } from '../../../components/FieldNeed';

interface TrackDialogProps {
  /** The track to edit; without one, «Nova trilha». */
  readonly track?: AdminTrack | undefined;
  /** How many tracks there are, for «Posição». */
  readonly trackCount: number;
  /** The track's place in the list, from 1. */
  readonly position: number;
  readonly onDone: (message: string) => void;
  readonly onCancel: () => void;
  /** After a `stale` or `notFound` answer: the list is read again. */
  readonly onStale: () => void;
}

interface TrackErrors {
  readonly title?: string | undefined;
  readonly description?: string | undefined;
}

/**
 * «Nova trilha» and «Editar trilha»: title, a one-line description, the level that opens it
 * («Livre» for every level) and, for a track that exists, its place in the list and «Excluir
 * trilha», confirmed over this dialog (its courses stay, outside any track). The levels come from
 * the Biblioteca's audience choices; while they load, or if they cannot, only the level the track
 * has is offered.
 */
export function TrackDialog({ track, trackCount, position, onDone, onCancel, onStale }: TrackDialogProps) {
  const titleRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLInputElement>(null);
  const levelId = useId();
  const positionId = useId();
  const [errors, setErrors] = useState<TrackErrors>({});
  const [deleting, setDeleting] = useState(false);
  const fieldAlert = useFieldAlert();
  const options = useAudienceOptions();
  const levels = options.data?.levels ?? (track === undefined || track.levelId === null ? [] : [{ id: track.levelId, name: track.levelName ?? track.levelId }]);
  const mutation = useMutation({
    mutationFn: ({ fields, at }: { readonly fields: TrackFields; readonly at: number }) =>
      track === undefined
        ? academyAdminApi.createTrack(fields)
        : academyAdminApi.updateTrack(track.id, { ...fields, position: at, expectedVersion: track.version }),
    onSuccess: (saved) => {
      onDone(track === undefined ? `Trilha ${saved.title} criada, como rascunho.` : `Trilha ${saved.title} salva.`);
    },
    onError: (error) => {
      const refusal = academyRefusal(error);
      if (refusal === 'stale' || refusal === 'notFound') {
        onStale();
      }
    },
    gcTime: 0,
  });
  const removal = useMutation({
    mutationFn: (id: string) => academyAdminApi.deleteTrack(id),
    onSuccess: () => {
      onDone(`Trilha ${track?.title ?? ''} excluída. Os cursos dela ficaram fora de trilha.`);
    },
    gcTime: 0,
  });

  const submit = (form: FormData) => {
    const title = formText(form, 'title');
    const description = formText(form, 'description');
    const found = { title: titleError(title), description: optionalTextError(description, 240) };

    mutation.reset();
    flushSync(() => {
      setErrors(found);
      fieldAlert.clear();
    });
    if (
      reportFirstInvalid(
        [
          { input: titleRef.current, error: found.title },
          { input: descriptionRef.current, error: found.description },
        ],
        fieldAlert.announceLater,
      )
    ) {
      return;
    }
    mutation.mutate({
      fields: { title, description, levelId: formChoice(form, 'levelId') },
      at: Number(formText(form, 'position')) || position,
    });
  };

  if (deleting && track !== undefined) {
    return (
      <ConfirmDialog
        title={`Excluir a trilha ${track.title}?`}
        message={
          track.courses.length === 0
            ? 'A trilha não tem cursos. Isto não se desfaz.'
            : `Os ${String(track.courses.length)} cursos dela continuam, fora de trilha. Isto não se desfaz.`
        }
        confirmLabel="Excluir trilha"
        pendingLabel="Excluindo…"
        tone="danger"
        pending={removal.isPending}
        error={removal.isError ? academyFailureMessage(removal.error) : undefined}
        errorMessages={academyFailureMessages}
        onConfirm={() => {
          removal.mutate(track.id);
        }}
        onCancel={() => {
          removal.reset();
          setDeleting(false);
        }}
      />
    );
  }

  return (
    <FormDialog
      title={track === undefined ? 'Nova trilha' : `Editar trilha ${track.title}`}
      submitLabel={track === undefined ? 'Criar trilha' : 'Salvar trilha'}
      pendingLabel={track === undefined ? 'Criando…' : 'Salvando…'}
      pending={mutation.isPending}
      error={mutation.isError ? academyFailureMessage(mutation.error) : undefined}
      errorMessages={academyFailureMessages}
      fieldAlert={fieldAlert.text}
      onSubmit={submit}
      onCancel={onCancel}
      initialFocusRef={titleRef}
    >
      <TextField need="required"
        ref={titleRef}
        label="Título"
        name="title"
        autoComplete="off"
        defaultValue={track?.title ?? ''}
        hint="Até 80 caracteres, como «Guia do Cultivador»."
        error={errors.title}
      />
      <TextField need="optional"
        ref={descriptionRef}
        label="Descrição"
        name="description"
        autoComplete="off"
        defaultValue={track?.description ?? ''}
        hint="Até 240 caracteres, em uma linha."
        error={errors.description}
      />
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex flex-wrap items-baseline gap-x-1.5">
            <label htmlFor={levelId} className="font-semibold">
              Nível
            </label>
            <FieldNeedMark need="optional" />
          </div>
          <select
            id={levelId}
            name="levelId"
            defaultValue={track?.levelId ?? ''}
            className={`min-h-11.5 w-full min-w-0 rounded-lg px-4 ${fieldFillClasses}`}
          >
            <option value="">Livre (qualquer nível)</option>
            {levels.map((level) => (
              <option key={level.id} value={level.id}>
                {level.name}
              </option>
            ))}
          </select>
        </div>
        {track !== undefined && (
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex flex-wrap items-baseline gap-x-1.5">
              <label htmlFor={positionId} className="font-semibold">
                Posição na lista
              </label>
              <FieldNeedMark need="required" />
            </div>
            <select
              id={positionId}
              name="position"
              defaultValue={String(position)}
              className={`min-h-11.5 w-full min-w-0 rounded-lg px-4 ${fieldFillClasses}`}
            >
              {Array.from({ length: trackCount }, (_, index) => (
                <option key={index} value={String(index + 1)}>
                  {index + 1}ª
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
      <p className="text-sm text-green-gray">
        Uma trilha com nível fica trancada, mostrando o XP que falta, para quem está abaixo dele.
      </p>
      {track !== undefined && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Button
            variant="danger"
            onClick={() => {
              setDeleting(true);
            }}
          >
            Excluir trilha
          </Button>
          <p className="text-sm text-green-gray">Pede confirmação antes.</p>
        </div>
      )}
    </FormDialog>
  );
}
