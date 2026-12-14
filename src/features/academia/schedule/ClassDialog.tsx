import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type RefObject, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { FormDialog } from '../../../components/FormDialog';
import { SelectField } from '../../../components/SelectField';
import { TextField } from '../../../components/TextField';
import { ReservedMessage } from '../../../components/ReservedMessage';
import { fieldErrorClasses } from '../../../components/fieldErrorClasses';
import { reportFirstInvalid, useFieldAlert } from '../../../components/useFieldAlert';
import { lessonTitleError, lessonTitleMessages } from '../../gestao/courses/courseRules';
import { emailError, emailMessages, normalizeEmail, normalizeName, readText } from '../../gestao/inputRules';
import {
  type ClassDraft,
  type NamedTeacher,
  isGone,
  refreshLiveClasses,
  scheduleApi,
  scheduleFailureMessage,
  scheduleFailureMessages,
  storeScheduledClass,
} from './scheduleApi';
import type { ScheduledClass, Teacher } from './scheduleContract';
import {
  classLengths,
  defaultStart,
  lengthText,
  startError,
  startFieldsOf,
  startMessages,
  startsAtOf,
  teacherName,
} from './scheduleRules';

interface ClassDialogProps {
  /** Without one, «Agendar aula». The one it opened with: a change made meanwhile is refused, never overwritten. */
  readonly liveClass?: ScheduledClass | undefined;
  /** Who may give a class: every teacher for an admin, only the person for anyone else. */
  readonly teachers: readonly Teacher[];
  readonly isAdmin: boolean;
  readonly ownId: string;
  /** Where focus goes when the class that opened this is gone. */
  readonly afterGoneRef: RefObject<HTMLElement | null>;
  readonly onDone: (status: string, saved: ScheduledClass) => void;
  readonly onCancel: () => void;
}

interface Errors {
  readonly title?: string | undefined;
  readonly start?: string | undefined;
  readonly zoomEmail?: string | undefined;
}

const startErrorId = 'agenda-inicio-erro';

/** «Agendar aula» and «Editar aula». The server decides everything again, and whose class it is. */
export function ClassDialog({ liveClass, teachers, isAdmin, ownId, afterGoneRef, onDone, onCancel }: ClassDialogProps) {
  const queryClient = useQueryClient();
  const titleRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const [initial] = useState(() => (liveClass === undefined ? defaultStart(Date.now()) : startFieldsOf(liveClass.startsAt)));
  const [errors, setErrors] = useState<Errors>({});
  const firstChoice = teachers.find(({ id }) => id === ownId) ?? teachers[0];
  const [hostId, setHostId] = useState(liveClass === undefined ? firstChoice?.id : liveClass.host?.id);
  const teacher = teachers.find(({ id }) => id === hostId);
  const [zoomEmail, setZoomEmail] = useState(teacher?.zoomEmail ?? '');
  const picksTeacher = isAdmin && liveClass === undefined;
  const chooseTeacher = (chosen: Teacher | undefined) => {
    setHostId(chosen?.id);
    setZoomEmail(chosen?.zoomEmail ?? '');
  };

  // The list is read again behind the dialog. A chosen teacher who left it would stay chosen out
  // of sight, the browser showing another: the choice goes back to the first one, in sight.
  if (picksTeacher && teacher === undefined && hostId !== firstChoice?.id) {
    chooseTeacher(firstChoice);
  }
  const fieldAlert = useFieldAlert();
  const save = useMutation({
    mutationFn: ({ draft, named }: { readonly draft: ClassDraft; readonly named: NamedTeacher | undefined }) =>
      liveClass === undefined ? scheduleApi.create(draft, named) : scheduleApi.update(liveClass.id, draft, liveClass.version),
    onSuccess: (saved) => {
      storeScheduledClass(queryClient, saved);
    },
    onError: (error) => {
      if (isGone(error)) {
        returnFocusRef.current = afterGoneRef.current;
      }
      refreshLiveClasses(queryClient);
    },
    gcTime: 0,
  });
  const lengths =
    liveClass === undefined || classLengths.includes(liveClass.durationMinutes)
      ? classLengths
      : [...classLengths, liveClass.durationMinutes].sort((a, b) => a - b);

  const submit = (form: FormData) => {
    const title = readText(form, 'title');
    const start = { date: readText(form, 'date'), time: readText(form, 'time') };
    const moved = liveClass === undefined || start.date !== initial.date || start.time !== initial.time;
    const next: Errors = {
      title: lessonTitleError(title),
      start: moved ? startError(start, Date.now()) : undefined,
      zoomEmail: picksTeacher ? emailError(zoomEmail) : undefined,
    };

    save.reset();
    flushSync(() => {
      setErrors(next);
      fieldAlert.clear();
    });
    if (
      reportFirstInvalid(
        [
          { input: titleRef.current, error: next.title },
          { input: dateRef.current, error: next.start },
          { input: emailRef.current, error: next.zoomEmail },
        ],
        fieldAlert.announceLater,
      )
    ) {
      return;
    }
    save.mutate(
      {
        draft: {
          title: normalizeName(title),
          // A start left alone goes back as it came.
          startsAt: moved ? startsAtOf(start) : liveClass.startsAt,
          durationMinutes: Number(readText(form, 'durationMinutes')),
        },
        named: picksTeacher && hostId !== undefined ? { hostId, zoomEmail: normalizeEmail(zoomEmail) } : undefined,
      },
      {
        // Only while the page is open: who left it meanwhile is never brought back.
        onSuccess: (saved) => {
          onDone(liveClass === undefined ? 'Aula agendada.' : 'Aula salva.', saved);
        },
      },
    );
  };

  return (
    <FormDialog
      title={liveClass === undefined ? 'Agendar aula' : 'Editar aula'}
      submitLabel={liveClass === undefined ? 'Agendar' : 'Salvar'}
      pendingLabel={liveClass === undefined ? 'Agendando…' : 'Salvando…'}
      pending={save.isPending}
      error={save.isError ? scheduleFailureMessage(save.error) : undefined}
      errorMessages={scheduleFailureMessages}
      fieldAlert={fieldAlert.text}
      onSubmit={submit}
      onCancel={onCancel}
      initialFocusRef={titleRef}
      returnFocusRef={returnFocusRef}
      size="lg"
    >
      <TextField
        ref={titleRef}
        label="Título da aula"
        name="title"
        defaultValue={liveClass?.title ?? ''}
        autoComplete="off"
        required
        error={errors.title}
        errorMessages={lessonTitleMessages}
      />
      <div className="flex flex-col gap-2">
        {/* Level at the foot: a label on two lines never lowers its own field alone. */}
        <div className="grid items-end gap-x-4 gap-y-6 sm:grid-cols-3">
          <TextField
            ref={dateRef}
            label="Data"
            name="date"
            type="date"
            defaultValue={initial.date}
            required
            error={errors.start}
            errorShownIn={startErrorId}
          />
          <TextField
            label="Horário (de Brasília)"
            name="time"
            type="time"
            defaultValue={initial.time}
            required
            error={errors.start}
            errorShownIn={startErrorId}
          />
          <SelectField label="Duração" name="durationMinutes" defaultValue={liveClass?.durationMinutes ?? 60}>
            {lengths.map((minutes) => (
              <option key={minutes} value={minutes}>
                {lengthText(minutes)}
              </option>
            ))}
          </SelectField>
        </div>
        <ReservedMessage
          id={startErrorId}
          messages={startMessages}
          message={errors.start}
          messageClassName={fieldErrorClasses()}
        />
      </div>
      {picksTeacher ? (
        <div className="grid gap-x-4 gap-y-6 sm:grid-cols-[2fr_3fr]">
          <SelectField
            label="Professor"
            name="hostId"
            value={hostId}
            onChange={(event) => {
              chooseTeacher(teachers.find(({ id }) => id === event.currentTarget.value));
            }}
          >
            {teachers.map((item) => (
              <option key={item.id} value={item.id}>
                {teacherName(item)}
              </option>
            ))}
          </SelectField>
          <TextField
            ref={emailRef}
            label="E-mail no Zoom"
            name="zoomEmail"
            type="email"
            value={zoomEmail}
            onChange={(event) => {
              setZoomEmail(event.currentTarget.value);
            }}
            autoComplete="off"
            required
            hint="A aula é iniciada em nome deste usuário do Zoom."
            error={errors.zoomEmail}
            errorMessages={emailMessages}
          />
        </div>
      ) : (
        <div className="flex flex-col gap-1 rounded-pill bg-plant-black/40 px-4 py-3 text-sm">
          {isAdmin && liveClass?.host != null && (
            <p>
              Professor: <span className="font-semibold wrap-anywhere">{teacherName(liveClass.host)}</span>. Para trocar o
              professor, cancele a aula e agende outra.
            </p>
          )}
          {teacher !== undefined && (
            <p>
              E-mail no Zoom: <span className="font-semibold wrap-anywhere">{teacher.zoomEmail}</span>.
              {!isAdmin && ' Para mudar, fale com um admin.'}
            </p>
          )}
          {liveClass?.host === null && <p>Esta aula não tem professor.</p>}
        </div>
      )}
      {liveClass === undefined && (
        <p className="text-sm">
          Aberta a quem vê a Academia OG. Um admin restringe em «Gestão» › «Aulas ao vivo».
        </p>
      )}
    </FormDialog>
  );
}
