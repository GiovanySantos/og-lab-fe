import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type SubmitEvent, useId, useState } from 'react';

import { Button } from '../../../../components/Button';
import { CheckboxField } from '../../../../components/CheckboxField';
import { useErrorToast } from '../../../../components/errorToast';
import { fieldErrorClasses, fieldFillClasses } from '../../../../components/fieldErrorClasses';
import { ReservedMessage } from '../../../../components/ReservedMessage';
import { TextAreaField } from '../../../../components/TextAreaField';
import { TextField } from '../../../../components/TextField';
import { useToast } from '../../../../components/toastContext';
import type { TeachingResponse } from '../../api/recordedCoursesContract';
import { type VideoRequestInput, createVideoRequest, requestFailureMessage, requestFailureMessages, teachingKeys } from './teachingApi';
import { useUploadServices } from './uploadServices';
import { conversionFailureMessage } from './videoConverter';
import { type FileRefusal, type VideoProbe, estimatedOutputBytes, formatBytes, formatDuration, refuseFile } from './videoRules';
import { FieldNeedMark } from '../../../../components/FieldNeed';

interface RequestFormProps {
  readonly teaching: TeachingResponse;
  readonly titleId: string;
}

/**
 * The assignment term's placeholder: PENDING LEGAL REVIEW (spec §1, `academy_teacher_terms`).
 * Kept short on purpose until the owner's lawyer sends the real text.
 */
export const termText =
  'Ao pedir uma aula, você autoriza o OG Lab a guardar o vídeo e a mostrá-lo aos membros da Academia enquanto o curso existir. Você continua autor da aula e pode pedir a retirada a qualquer momento.';

const titleMax = 80;
const summaryMax = 600;

type FileState =
  | { readonly kind: 'none' }
  | { readonly kind: 'reading' }
  | { readonly kind: 'read'; readonly probe: VideoProbe }
  | { readonly kind: 'refused'; readonly message: string };

function refusalMessage(refusal: FileRefusal, probe: VideoProbe, teaching: TeachingResponse): string {
  switch (refusal) {
    case 'tooLong':
      return `Este vídeo tem ${formatDuration(probe.durationSeconds)}; o limite é ${formatDuration(teaching.limits.maxDurationSeconds)} por aula.`;
    case 'tooLarge':
      return `Depois de convertido, este vídeo teria cerca de ${formatBytes(estimatedOutputBytes(probe.durationSeconds))}; o limite é ${formatBytes(teaching.limits.maxSizeBytes)} por aula.`;
    case 'noSpace':
      return 'Não há espaço de vídeo livre para esta aula agora.';
  }
}

interface FieldErrors {
  readonly title?: string | undefined;
  readonly summary?: string | undefined;
  readonly file?: string | undefined;
  readonly term?: string | undefined;
}

const titleErrors = ['Dê um título à aula.', `Use até ${String(titleMax)} caracteres, em uma linha.`];
const summaryErrors = [`Use até ${String(summaryMax)} caracteres.`];
const fileErrors = ['Escolha o vídeo da aula.', 'Espere a leitura do vídeo terminar.'];
const termError = 'Aceite o termo para fazer o primeiro pedido.';

function textOf(value: FormDataEntryValue | null): string {
  return typeof value === 'string' ? value.normalize('NFC').trim() : '';
}

function countOf(value: string): number {
  return Array.from(value.normalize('NFC').trim()).length;
}

/**
 * «Pedir aula»: course, module, title, summary and the video file, whose length the browser
 * reads on the spot (nothing is sent yet); what passes the Academia's limits is refused at once.
 * The first request asks for the term. The video goes up only after an admin approves.
 */
export function RequestForm({ teaching, titleId }: RequestFormProps) {
  const services = useUploadServices();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const fileInputId = useId();
  const fileHintId = useId();
  const [courseId, setCourseId] = useState(teaching.courses[0]?.id ?? '');
  const course = teaching.courses.find((item) => item.id === courseId);
  const openModules = course?.modules.filter((module) => module.lessons < module.limit) ?? [];
  const [moduleId, setModuleId] = useState(openModules[0]?.id ?? '');
  const [file, setFile] = useState<FileState>({ kind: 'none' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formKey, setFormKey] = useState(0);

  const mutation = useMutation({
    mutationFn: (input: VideoRequestInput) => createVideoRequest(input, new AbortController().signal),
    meta: { errorToast: false },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: teachingKeys.teaching });
      setFile({ kind: 'none' });
      setErrors({});
      setFormKey((key) => key + 1);
      showToast('Pedido enviado. A resposta aparece aqui.');
    },
  });
  const failure = mutation.isError ? requestFailureMessage(mutation.error) : undefined;
  useErrorToast(failure);

  const readFile = async (chosen: File) => {
    setFile({ kind: 'reading' });
    try {
      const probe = await (await services.loadConverter()).probe(chosen);
      const refusal = refuseFile(probe, teaching.limits, teaching.space);
      setFile(refusal === null ? { kind: 'read', probe } : { kind: 'refused', message: refusalMessage(refusal, probe, teaching) });
    } catch (error) {
      setFile({ kind: 'refused', message: conversionFailureMessage(error) });
    }
  };

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const title = textOf(data.get('title'));
    const summary = textOf(data.get('summary'));
    const next: { -readonly [K in keyof FieldErrors]: FieldErrors[K] } = {};
    if (title === '') {
      next.title = titleErrors[0];
    } else if (countOf(title) > titleMax || /[\n\r]/.test(title)) {
      next.title = titleErrors[1];
    }
    if (countOf(summary) > summaryMax) {
      next.summary = summaryErrors[0];
    }
    if (file.kind === 'none') {
      next.file = fileErrors[0];
    } else if (file.kind === 'reading') {
      next.file = fileErrors[1];
    }
    if (!teaching.termAccepted && data.get('acceptTerm') !== 'on') {
      next.term = termError;
    }
    setErrors(next);
    if (Object.keys(next).length > 0 || file.kind !== 'read' || moduleId === '') {
      return;
    }
    mutation.mutate({
      courseId,
      moduleId,
      title,
      summary,
      durationSeconds: file.probe.durationSeconds,
      sizeBytes: estimatedOutputBytes(file.probe.durationSeconds),
      ...(teaching.termAccepted ? {} : { acceptTerm: true as const }),
    });
  };

  const selectClasses = `h-11.5 w-full rounded-[1.375rem] px-4 ${fieldFillClasses}`;
  const fileNote =
    file.kind === 'reading'
      ? 'Lendo o vídeo…'
      : file.kind === 'read'
        ? `${formatDuration(file.probe.durationSeconds)} · cerca de ${formatBytes(estimatedOutputBytes(file.probe.durationSeconds))} depois de convertido${file.probe.hasAudio ? '' : ' · sem som'}`
        : `Até ${formatDuration(teaching.limits.maxDurationSeconds)} por aula. O vídeo só é enviado depois da aprovação.`;

  return (
    <form
      key={formKey}
      noValidate
      onSubmit={submit}
      onInput={(event) => {
        const field = event.target;
        if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
          if (field.name === 'title' || field.name === 'summary' || field.name === 'acceptTerm') {
            const key = field.name === 'acceptTerm' ? 'term' : field.name;
            setErrors((current) => ({ ...current, [key]: undefined }));
          }
        }
      }} aria-labelledby={titleId} className="flex min-h-0 flex-1 flex-col gap-2.5">
      <h2 id={titleId} tabIndex={-1} className="text-card-title font-bold">
        Pedir aula
      </h2>
      <div className="grid gap-2.5 lg:grid-cols-2">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline gap-x-1.5">
            <label htmlFor={`${fileInputId}-curso`} className="font-semibold">
              Curso
            </label>
            <FieldNeedMark need="required" />
          </div>
          <select
            id={`${fileInputId}-curso`}
            name="courseId"
            value={courseId}
            className={selectClasses}
            onChange={(event) => {
              const nextCourse = teaching.courses.find((item) => item.id === event.currentTarget.value);
              setCourseId(event.currentTarget.value);
              setModuleId(nextCourse?.modules.find((module) => module.lessons < module.limit)?.id ?? '');
            }}
          >
            {teaching.courses.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline gap-x-1.5">
            <label htmlFor={`${fileInputId}-modulo`} className="font-semibold">
              Módulo
            </label>
            <FieldNeedMark need="required" />
          </div>
          <select
            id={`${fileInputId}-modulo`}
            name="moduleId"
            value={moduleId}
            className={selectClasses}
            onChange={(event) => {
              setModuleId(event.currentTarget.value);
            }}
          >
            {course?.modules.map((module) => (
              <option key={module.id} value={module.id} disabled={module.lessons >= module.limit}>
                {module.title} ({String(module.lessons)} de {String(module.limit)} aulas
                {module.lessons >= module.limit ? ', cheio' : ''})
              </option>
            ))}
          </select>
        </div>
      </div>
      <TextField need="required" label="Título da aula" name="title" error={errors.title} errorMessages={titleErrors} autoComplete="off" />
      <TextAreaField need="optional"
        label="Resumo"
        name="summary"
        maxLength={summaryMax}
        error={errors.summary}
        errorMessages={summaryErrors}
        sizeClassName="min-h-20"
      />
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline gap-x-1.5">
          <label htmlFor={fileInputId} className="font-semibold">
            Vídeo da aula
          </label>
          <FieldNeedMark need="required" />
        </div>
        <input
          id={fileInputId}
          type="file"
          accept="video/*"
          aria-describedby={fileHintId}
          aria-invalid={errors.file !== undefined || file.kind === 'refused'}
          className="min-h-11 rounded-[1.375rem] bg-plant-black/30 px-4 py-2.5 file:mr-3 file:rounded-full file:border-0 file:bg-off-white file:px-3 file:py-1 file:font-semibold file:text-plant-black"
          onChange={(event) => {
            const chosen = event.currentTarget.files?.[0];
            setErrors((current) => ({ ...current, file: undefined }));
            if (chosen === undefined) {
              setFile({ kind: 'none' });
            } else {
              void readFile(chosen);
            }
          }}
        />
        <p id={fileHintId} role="status" className="text-sm">
          {file.kind === 'refused' ? '' : fileNote}
        </p>
        {(file.kind === 'refused' || errors.file !== undefined) && (
          <p role="alert" className={fieldErrorClasses()}>
            {file.kind === 'refused' ? file.message : errors.file}
          </p>
        )}
      </div>
      {!teaching.termAccepted && (
        <div className="flex flex-col gap-1 rounded-[1.375rem] bg-plant-black/25 px-4 py-3">
          <p className="font-semibold">Termo de cessão das aulas</p>
          <p className="text-sm">{termText}</p>
          <CheckboxField label="Li e aceito o termo" name="acceptTerm" />
          {errors.term !== undefined && (
            <p role="alert" className={fieldErrorClasses()}>
              {errors.term}
            </p>
          )}
        </div>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-2.5">
        <ReservedMessage
          role="alert"
          messages={requestFailureMessages}
          message={failure}
          messageClassName="text-sm"
          className="min-w-0 flex-1"
        />
        <Button type="submit" unavailable={mutation.isPending || file.kind === 'refused'} className="ml-auto">
          {mutation.isPending ? 'Enviando…' : 'Enviar pedido'}
        </Button>
      </div>
    </form>
  );
}
