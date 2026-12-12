import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { Button } from '../../../components/Button';
import { FormDialog } from '../../../components/FormDialog';
import { panelClasses } from '../../../components/panelClasses';
import { ReservedCopies, ReservedMessage } from '../../../components/ReservedMessage';
import { TextField } from '../../../components/TextField';
import { reportFirstInvalid, useFieldAlert } from '../../../components/useFieldAlert';
import { formatVideoTime } from '../../academia/player/videoTime';
import { normalizeName, readText } from '../inputRules';
import { lessonTitleError, lessonTitleMessages, linkUnchecked, videoLinkError, videoLinkMessages } from './courseRules';
import {
  type LessonDraft,
  adminCourseKeys,
  courseFailureMessage,
  coursesApi,
  lessonFailureMessages,
  storeAdminCourse,
  videoFailureMessages,
} from './coursesApi';
import type { AdminCourse, AdminLesson, CheckedVideo } from './coursesContract';

interface LessonDialogProps {
  readonly course: AdminCourse;
  /** Without one, «Adicionar aula». */
  readonly lesson?: AdminLesson | undefined;
  /** Whom the files are shared with in Drive. */
  readonly driveAccount: string;
  readonly onDone: (status: string) => void;
  readonly onCancel: () => void;
}

/** A link the server read, with what it found there. */
interface Checked {
  readonly link: string;
  readonly video: CheckedVideo;
}

const answerAlertClasses = `${panelClasses('alert')} px-4 py-3 justify-self-stretch`;

/**
 * «Adicionar aula» and «Editar aula»: the title and the video's Drive link, which «Verificar
 * link» reads before the lesson can be saved. The server checks it again when it saves.
 */
export function LessonDialog({ course, lesson, driveAccount, onDone, onCancel }: LessonDialogProps) {
  const queryClient = useQueryClient();
  const titleRef = useRef<HTMLInputElement>(null);
  const linkRef = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<{ readonly title?: string | undefined; readonly link?: string | undefined }>({});
  const [link, setLink] = useState(lesson?.videoUrl ?? '');
  const [checked, setChecked] = useState<Checked | null>(
    lesson === undefined
      ? null
      : { link: lesson.videoUrl, video: { name: lesson.videoName, durationSeconds: lesson.durationSeconds } },
  );
  const fieldAlert = useFieldAlert();
  const check = useMutation({
    mutationFn: (videoUrl: string) => coursesApi.checkVideo(videoUrl),
    onSuccess: (video, videoUrl) => {
      setChecked({ link: videoUrl, video });
    },
    gcTime: 0,
  });
  const save = useMutation({
    mutationFn: (draft: LessonDraft) =>
      lesson === undefined ? coursesApi.addLesson(course.id, draft) : coursesApi.updateLesson(lesson.id, draft),
    onSuccess: (saved) => {
      storeAdminCourse(queryClient, saved);
      onDone(lesson === undefined ? 'Aula adicionada.' : 'Aula salva.');
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: adminCourseKeys.list });
    },
    gcTime: 0,
  });
  const current = link.trim();
  const video = checked !== null && checked.link === current ? checked.video : null;

  const showErrors = (next: typeof errors): boolean => {
    flushSync(() => {
      setErrors(next);
      fieldAlert.clear();
    });
    return reportFirstInvalid(
      [
        { input: titleRef.current, error: next.title },
        { input: linkRef.current, error: next.link },
      ],
      fieldAlert.announceLater,
    );
  };

  const checkLink = () => {
    if (check.isPending || save.isPending) {
      return;
    }
    save.reset();
    check.reset();
    if (!showErrors({ link: videoLinkError(current) })) {
      // The file may have changed since the last check: only the new answer counts.
      setChecked(null);
      check.mutate(current);
    }
  };

  const submit = (form: FormData) => {
    const title = readText(form, 'title');

    save.reset();
    if (
      showErrors({
        title: lessonTitleError(title),
        link: videoLinkError(current) ?? (video === null ? linkUnchecked : undefined),
      })
    ) {
      return;
    }
    save.mutate({ title: normalizeName(title), videoUrl: current });
  };

  return (
    <FormDialog
      title={lesson === undefined ? 'Adicionar aula' : 'Editar aula'}
      submitLabel={lesson === undefined ? 'Adicionar' : 'Salvar'}
      pendingLabel={lesson === undefined ? 'Adicionando…' : 'Salvando…'}
      pending={save.isPending}
      error={save.isError ? courseFailureMessage(save.error) : undefined}
      errorMessages={lessonFailureMessages}
      fieldAlert={fieldAlert.text}
      onSubmit={submit}
      onCancel={onCancel}
      initialFocusRef={titleRef}
      size="md"
    >
      <TextField
        ref={titleRef}
        label="Título da aula"
        name="title"
        defaultValue={lesson?.title ?? ''}
        autoComplete="off"
        required
        error={errors.title}
        errorMessages={lessonTitleMessages}
      />
      <DriveAccount address={driveAccount} />
      <TextField
        ref={linkRef}
        label="Link do Google Drive"
        name="videoUrl"
        type="url"
        inputMode="url"
        value={link}
        onChange={(event) => {
          setLink(event.currentTarget.value);
          check.reset();
        }}
        autoComplete="off"
        placeholder="https://drive.google.com/file/d/…"
        required
        error={errors.link}
        errorMessages={videoLinkMessages}
      />
      <div className="flex flex-col items-start gap-2.5">
        <Button variant="secondary" onClick={checkLink}>
          {check.isPending ? 'Verificando…' : 'Verificar link'}
        </Button>
        {/* One room for both answers, kept from the start: only one of them shows at a time. */}
        <div data-reserved="" className="grid self-stretch">
          <ReservedCopies messages={videoFailureMessages} className={answerAlertClasses} />
          <div role="status" data-reserved-current="" className="col-start-1 row-start-1">
            {video !== null && (
              <p className="rounded-pill border border-transparent bg-success-green/20 px-4 py-3 wrap-anywhere">
                Vídeo verificado: {video.name} · {formatVideoTime(video.durationSeconds)}
              </p>
            )}
          </div>
          <div role="alert" data-reserved-current="" className="col-start-1 row-start-1">
            {check.isError && <p className={answerAlertClasses}>{courseFailureMessage(check.error)}</p>}
          </div>
        </div>
      </div>
    </FormDialog>
  );
}

const copyMessages = {
  yes: 'Endereço copiado.',
  failed: 'Não foi possível copiar. Selecione o endereço e copie.',
} as const;

/** What to do in Drive before pasting the link, with the address to copy. */
function DriveAccount({ address }: { readonly address: string }) {
  const [copied, setCopied] = useState<'no' | 'yes' | 'failed'>('no');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied('yes');
    } catch {
      setCopied('failed');
    }
  };

  return (
    <div className="flex flex-col items-start gap-2 rounded-pill bg-plant-black/40 px-4 py-3">
      <p className="text-sm">
        No Drive, deixe o acesso geral do vídeo como «Restrito» e compartilhe com este endereço, como «Leitor»:
      </p>
      <div className="flex flex-wrap items-center gap-2.5 self-stretch">
        <p className="min-w-0 flex-1 basis-60 font-semibold wrap-anywhere">{address}</p>
        <Button
          variant="secondary"
          aria-label="Copiar o endereço"
          onClick={() => {
            void copy();
          }}
        >
          {copied === 'yes' ? 'Copiado' : 'Copiar'}
        </Button>
      </div>
      <ReservedMessage
        role="status"
        messages={Object.values(copyMessages)}
        message={copied === 'no' ? undefined : copyMessages[copied]}
        messageClassName="text-sm"
      />
    </div>
  );
}
