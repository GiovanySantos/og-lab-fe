import { useMutation } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { fieldFillClasses } from '../../../components/fieldErrorClasses';
import { FormDialog } from '../../../components/FormDialog';
import { TextAreaField } from '../../../components/TextAreaField';
import { TextField } from '../../../components/TextField';
import { reportFirstInvalid, useFieldAlert } from '../../../components/useFieldAlert';
import type { AdminCourse, AdminTrack } from '../../academia/api/recordedCoursesContract';
import { academyAdminApi, type NewCourse } from './academyAdminApi';
import { academyFailureMessage, academyFailureMessages } from './academyAdminErrors';
import { formChoice, formText, optionalTextError, titleError } from './academyFormRules';
import { FieldNeedMark } from '../../../components/FieldNeed';

interface NewCourseDialogProps {
  readonly tracks: readonly AdminTrack[];
  /** The track the course starts in, `null` for «Fora de trilha». */
  readonly trackId: string | null;
  /** The course was created, as a draft: the page opens its editor. */
  readonly onCreated: (course: AdminCourse) => void;
  readonly onCancel: () => void;
}

/** «Novo curso»: title, description and track; the course starts as a draft, at the end of its track. */
export function NewCourseDialog({ tracks, trackId, onCreated, onCancel }: NewCourseDialogProps) {
  const titleRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const trackFieldId = useId();
  const [errors, setErrors] = useState<{ readonly title?: string | undefined; readonly description?: string | undefined }>({});
  const fieldAlert = useFieldAlert();
  const mutation = useMutation({
    mutationFn: (course: NewCourse) => academyAdminApi.createCourse(course),
    onSuccess: onCreated,
    gcTime: 0,
  });

  const submit = (form: FormData) => {
    const title = formText(form, 'title');
    const description = formText(form, 'description');
    const found = { title: titleError(title), description: optionalTextError(description, 600, true) };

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
    mutation.mutate({ trackId: formChoice(form, 'trackId'), title, description });
  };

  return (
    <FormDialog
      title="Novo curso"
      submitLabel="Criar curso"
      pendingLabel="Criando…"
      pending={mutation.isPending}
      error={mutation.isError ? academyFailureMessage(mutation.error) : undefined}
      errorMessages={academyFailureMessages}
      fieldAlert={fieldAlert.text}
      onSubmit={submit}
      onCancel={onCancel}
      initialFocusRef={titleRef}
    >
      <TextField need="required" ref={titleRef} label="Título" name="title" autoComplete="off" hint="Até 80 caracteres." error={errors.title} />
      <TextAreaField need="optional" ref={descriptionRef} label="Descrição" name="description" maxLength={600} error={errors.description} />
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline gap-x-1.5">
          <label htmlFor={trackFieldId} className="font-semibold">
            Trilha
          </label>
          <FieldNeedMark need="optional" />
        </div>
        <select
          id={trackFieldId}
          name="trackId"
          defaultValue={trackId ?? ''}
          className={`min-h-11.5 w-full min-w-0 rounded-lg px-4 ${fieldFillClasses}`}
        >
          <option value="">Fora de trilha (curso avulso)</option>
          {tracks.map((track) => (
            <option key={track.id} value={track.id}>
              {track.title}
            </option>
          ))}
        </select>
      </div>
      <p className="text-sm text-green-gray">O curso nasce como rascunho. Em seguida você monta os módulos e as aulas.</p>
    </FormDialog>
  );
}
