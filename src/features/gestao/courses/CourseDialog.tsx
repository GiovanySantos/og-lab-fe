import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { Button } from '../../../components/Button';
import { fieldErrorClasses } from '../../../components/fieldErrorClasses';
import { FormDialog } from '../../../components/FormDialog';
import { ReservedMessage } from '../../../components/ReservedMessage';
import { TextAreaField } from '../../../components/TextAreaField';
import { TextField } from '../../../components/TextField';
import { reportFirstInvalid, useFieldAlert } from '../../../components/useFieldAlert';
import { coverAddress } from '../../academia/api/academyQueries';
import { normalizeName, readText } from '../inputRules';
import {
  cleanDescription,
  courseDescriptionError,
  courseDescriptionMessages,
  courseTitleError,
  courseTitleMessages,
} from './courseRules';
import {
  type CourseDraft,
  adminCourseKeys,
  courseFailureMessage,
  courseFailureMessages,
  coursesApi,
  storeAdminCourse,
  useAdminCover,
} from './coursesApi';
import { type AdminCourse, courseDescriptionMax } from './coursesContract';
import { photoError, photoMessages, photoTypes, prepareCover } from './coverPhoto';

interface CourseDialogProps {
  /** Without one, «Novo curso». */
  readonly course?: AdminCourse | undefined;
  readonly onDone: (status: string, saved: AdminCourse) => void;
  readonly onCancel: () => void;
}

/** «Novo curso» and «Editar curso»: the name, the short description and the cover photo. */
export function CourseDialog({ course, onDone, onCancel }: CourseDialogProps) {
  const queryClient = useQueryClient();
  const titleRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const [errors, setErrors] = useState<{ readonly title?: string | undefined; readonly description?: string | undefined }>({});
  /** `undefined` while the course keeps the cover it has. */
  const [cover, setCover] = useState<string | null | undefined>(undefined);
  const [coverError, setCoverError] = useState<string | undefined>(undefined);
  const [preparing, setPreparing] = useState(false);
  /** Grows with every photo chosen and with «Remover foto»: only the last choice counts. */
  const choice = useRef(0);
  const fieldAlert = useFieldAlert();
  const mutation = useMutation({
    mutationFn: (draft: CourseDraft) => (course === undefined ? coursesApi.create(draft) : coursesApi.update(course.id, draft)),
    onSuccess: (saved) => {
      storeAdminCourse(queryClient, saved);
      onDone(course === undefined ? `Curso ${saved.title} criado.` : 'Curso salvo.', saved);
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: adminCourseKeys.list });
    },
    gcTime: 0,
  });

  const chooseCover = async (file: File) => {
    const refused = photoError(file);

    setCoverError(refused);
    if (refused !== undefined) {
      return;
    }
    choice.current += 1;
    const chosen = choice.current;
    const settle = (error?: string) => {
      setPreparing(false);
      setCoverError(error);
    };

    setPreparing(true);
    try {
      const prepared = await prepareCover(file);

      if (chosen === choice.current) {
        setCover(prepared);
        settle();
      }
    } catch {
      if (chosen === choice.current) {
        settle(photoMessages.unreadable);
      }
    }
  };

  const removeCover = () => {
    choice.current += 1;
    setPreparing(false);
    setCoverError(undefined);
    setCover(null);
  };

  const submit = (form: FormData) => {
    const title = readText(form, 'title');
    const description = readText(form, 'description');
    const next = { title: courseTitleError(title), description: courseDescriptionError(description) };

    mutation.reset();
    flushSync(() => {
      setErrors(next);
      fieldAlert.clear();
    });
    if (
      reportFirstInvalid(
        [
          { input: titleRef.current, error: next.title },
          { input: descriptionRef.current, error: next.description },
        ],
        fieldAlert.announceLater,
      )
    ) {
      return;
    }
    if (preparing) {
      // Saved now, the course would go without the photo the person just chose.
      setCoverError(photoMessages.preparing);
      return;
    }
    mutation.mutate({
      title: normalizeName(title),
      description: cleanDescription(description),
      coverJpegBase64: cover,
    });
  };

  return (
    <FormDialog
      title={course === undefined ? 'Novo curso' : 'Editar curso'}
      submitLabel={course === undefined ? 'Criar curso' : 'Salvar'}
      pendingLabel={course === undefined ? 'Criando…' : 'Salvando…'}
      pending={mutation.isPending}
      error={mutation.isError ? courseFailureMessage(mutation.error) : undefined}
      errorMessages={courseFailureMessages}
      fieldAlert={fieldAlert.text}
      onSubmit={submit}
      onCancel={onCancel}
      initialFocusRef={titleRef}
      size="md"
    >
      <TextField
        ref={titleRef}
        label="Nome do curso"
        name="title"
        defaultValue={course?.title ?? ''}
        autoComplete="off"
        required
        error={errors.title}
        errorMessages={courseTitleMessages}
      />
      <TextAreaField
        ref={descriptionRef}
        label="Descrição curta"
        name="description"
        maxLength={courseDescriptionMax}
        defaultValue={course?.description ?? ''}
        sizeClassName="min-h-24"
        error={errors.description}
        errorMessages={courseDescriptionMessages}
      />
      <CoverField
        course={course}
        cover={cover}
        preparing={preparing}
        error={coverError}
        onChoose={(file) => {
          void chooseCover(file);
        }}
        onRemove={removeCover}
      />
      {course === undefined && (
        <p className="text-sm text-green-gray">O curso começa como rascunho: só admins veem até você publicar.</p>
      )}
    </FormDialog>
  );
}

interface CoverFieldProps {
  readonly course: AdminCourse | undefined;
  readonly cover: string | null | undefined;
  /** The photo chosen is being made into what the server takes. */
  readonly preparing: boolean;
  readonly error: string | undefined;
  readonly onChoose: (file: File) => void;
  readonly onRemove: () => void;
}

function CoverField({ course, cover, preparing, error, onChoose, onRemove }: CoverFieldProps) {
  const labelId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const chooseRef = useRef<HTMLButtonElement>(null);
  const saved = useAdminCover(course?.id ?? '', course?.coverVersion ?? null);
  const hasCover = cover === undefined ? (course?.coverVersion ?? null) !== null : cover !== null;
  const address = cover === undefined ? saved.data : cover === null ? undefined : coverAddress(cover);
  const notLoaded = cover === undefined && saved.isError && !saved.isFetching;

  return (
    <div role="group" aria-labelledby={labelId} className="flex flex-col gap-2">
      <p id={labelId} className="font-semibold">
        Foto de capa (opcional)
      </p>
      <div className="flex items-start gap-4 max-sm:flex-col">
        <div className="flex h-37.5 w-30 flex-none items-center justify-center overflow-hidden rounded-pill border border-transparent bg-tile-green text-center text-sm">
          {hasCover && address !== undefined ? (
            <img src={address} alt="Capa escolhida" className="size-full object-cover" />
          ) : (
            <span role="status" className="px-2">
              {!hasCover ? 'Sem foto' : notLoaded ? 'A foto não carregou.' : 'Carregando…'}
            </span>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap gap-2.5">
            <Button
              ref={chooseRef}
              variant="secondary"
              onClick={() => {
                inputRef.current?.click();
              }}
            >
              {preparing ? 'Preparando…' : hasCover ? 'Trocar foto' : 'Escolher foto'}
            </Button>
            {hasCover && (
              <Button
                variant="secondary"
                onClick={() => {
                  onRemove();
                  // This button goes away with the photo.
                  chooseRef.current?.focus();
                }}
              >
                Remover foto
              </Button>
            )}
            {notLoaded && (
              <Button
                variant="secondary"
                onClick={() => {
                  // This button goes away while the photo loads.
                  chooseRef.current?.focus();
                  void saved.refetch();
                }}
              >
                Carregar de novo
              </Button>
            )}
          </div>
          <p className="text-sm text-green-gray">
            JPG, PNG ou WebP, até 5 MB. Aparece no fundo do card do curso e pode ter as bordas cortadas: deixe o assunto
            no meio. O OG Lab apaga os dados escondidos da foto, como o local onde foi tirada.
          </p>
          <ReservedMessage
            role="alert"
            messages={Object.values(photoMessages)}
            message={error}
            messageClassName={fieldErrorClasses()}
          />
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={photoTypes.join(',')}
        aria-label="Arquivo da foto de capa"
        tabIndex={-1}
        hidden
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];

          // Emptied, so choosing the same file again is a change.
          event.currentTarget.value = '';
          if (file !== undefined) {
            onChoose(file);
          }
        }}
      />
    </div>
  );
}
