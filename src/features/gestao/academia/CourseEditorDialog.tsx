import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ChangeEvent, useId, useState } from 'react';

import { Button } from '../../../components/Button';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { Dialog } from '../../../components/Dialog';
import { ErrorMessage } from '../../../components/QueryStates';
import type { AdminAcademyResponse, AdminCourse } from '../../academia/api/recordedCoursesContract';
import { useImage } from '../../media/api/mediaApi';
import { readFailed } from '../api/adminApi';
import { academyAdminApi, academyAdminKeys, useAdminCourse } from './academyAdminApi';
import { academyFailureMessage, academyFailureMessages } from './academyAdminErrors';
import { CourseDetailsForm } from './CourseDetailsForm';
import { CourseModulesEditor } from './CourseModulesEditor';
import { type CourseWrites, useCourseWrites } from './useCourseWrites';

interface CourseEditorDialogProps {
  readonly courseId: string;
  readonly overview: AdminAcademyResponse;
  readonly onDone: (message: string) => void;
  readonly onClose: () => void;
}

const coverTypes = ['image/jpeg', 'image/png', 'image/webp'];
const coverMaxBytes = 5 * 1_048_576;
const coverIdPattern = /^\/media\/images\/(.+)$/;

/** «Publicado», «Rascunho · 4 de 6 aulas com vídeo» */
function statusLine(course: AdminCourse): string {
  const lessons = course.modules.flatMap((module) => module.lessons);
  const ready = lessons.filter((lesson) => lesson.videoState === 'ready').length;
  const counts = `${String(ready)} de ${String(lessons.length)} ${lessons.length === 1 ? 'aula' : 'aulas'} com vídeo`;
  return `${course.status === 'published' ? 'Publicado' : 'Rascunho'} · ${counts}`;
}

/**
 * The course editor (academy v1, readings 3 and 15), opened from «Trilhas e cursos»: the status
 * with «Publicar curso» or «Despublicar», «Dados do curso», «Capa», «Módulos e aulas» and
 * «Excluir curso», confirmed first. Every write answers the whole course, which replaces the one
 * on screen; the footer keeps the last write's status or refusal in view.
 */
export function CourseEditorDialog({ courseId, overview, onDone, onClose }: CourseEditorDialogProps) {
  const course = useAdminCourse(courseId);
  const writes = useCourseWrites(courseId);
  const queryClient = useQueryClient();
  const [deleting, setDeleting] = useState(false);
  const removal = useMutation({
    mutationFn: () => academyAdminApi.deleteCourse(courseId),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: academyAdminKeys.course(courseId) });
      void queryClient.invalidateQueries({ queryKey: academyAdminKeys.overview() });
      onDone(`Curso ${course.data?.title ?? ''} excluído.`);
    },
    gcTime: 0,
  });
  const data = course.data;

  if (deleting && data !== undefined) {
    return (
      <ConfirmDialog
        title={`Excluir o curso ${data.title}?`}
        message="Os módulos, as aulas, os vídeos e o progresso dos alunos neste curso também saem. Isto não se desfaz."
        confirmLabel="Excluir curso"
        pendingLabel="Excluindo…"
        tone="danger"
        pending={removal.isPending}
        error={removal.isError ? academyFailureMessage(removal.error) : undefined}
        errorMessages={academyFailureMessages}
        onConfirm={() => {
          removal.mutate();
        }}
        onCancel={() => {
          removal.reset();
          setDeleting(false);
        }}
      />
    );
  }

  return (
    <Dialog
      title={data === undefined ? 'Curso' : `Curso ${data.title}`}
      onDismiss={onClose}
      busy={writes.pending}
      size="lg"
      footer={
        <>
          <div className="basis-full">
            <p role="alert" className={writes.error === null ? 'sr-only' : 'rounded-lg border border-transparent bg-alert-surface px-4 py-3'}>
              {writes.error ?? ''}
            </p>
            <p role="status" className={writes.error === null && writes.status !== '' ? 'text-sm' : 'sr-only'}>
              {writes.error === null ? writes.status : ''}
            </p>
          </div>
          <Button variant="secondary" onClick={onClose}>
            Fechar
          </Button>
        </>
      }
    >
      {data === undefined && !readFailed(course) && (
        <p role="status" className="mt-4">
          Carregando o curso…
        </p>
      )}
      {readFailed(course) && (
        <div className="mt-4">
          <ErrorMessage onRetry={() => void course.refetch()}>{academyFailureMessage(course.error)}</ErrorMessage>
        </div>
      )}
      {data !== undefined && (
        <div className="mt-4 flex flex-col gap-8">
          <StatusSection course={data} writes={writes} />
          <section aria-label="Dados do curso" className="flex flex-col gap-4">
            <h3 className="text-lg font-bold">Dados do curso</h3>
            <CourseDetailsForm key={data.version} course={data} overview={overview} writes={writes} />
          </section>
          <CoverSection course={data} writes={writes} />
          <section aria-label="Módulos e aulas" className="flex flex-col gap-4">
            <h3 className="text-lg font-bold">Módulos e aulas</h3>
            <CourseModulesEditor course={data} writes={writes} />
          </section>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <Button
              variant="danger"
              onClick={() => {
                setDeleting(true);
              }}
            >
              Excluir curso
            </Button>
            <p className="text-sm text-green-gray">Pede confirmação antes.</p>
          </div>
        </div>
      )}
    </Dialog>
  );
}

function StatusSection({ course, writes }: { readonly course: AdminCourse; readonly writes: CourseWrites }) {
  const published = course.status === 'published';

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-[1.375rem] border border-transparent bg-plant-black/32 py-2.5 pr-2.5 pl-4">
      <p className="min-w-0 flex-[1_1_12rem] font-semibold">{statusLine(course)}</p>
      <Button
        variant={published ? 'secondary' : 'primary'}
        onClick={() => {
          writes.run(
            () => academyAdminApi.publishCourse(course.id, !published),
            published ? 'Curso despublicado: os alunos não o veem mais.' : 'Curso publicado: os alunos já o veem.',
          );
        }}
      >
        {published ? 'Despublicar' : 'Publicar curso'}
      </Button>
    </div>
  );
}

function CoverSection({ course, writes }: { readonly course: AdminCourse; readonly writes: CourseWrites }) {
  const inputId = useId();
  const [fileError, setFileError] = useState<string | null>(null);
  const coverId = course.coverUrl === null ? null : (coverIdPattern.exec(course.coverUrl)?.[1] ?? null);
  const image = useImage(coverId);

  const choose = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';

    if (file === undefined) {
      return;
    }
    if (!coverTypes.includes(file.type)) {
      setFileError('Escolha uma imagem JPEG, PNG ou WebP.');
      return;
    }
    if (file.size > coverMaxBytes) {
      setFileError('A capa pode ter até 5 MB.');
      return;
    }
    setFileError(null);
    writes.run(() => academyAdminApi.uploadCover(course.id, file), 'Capa salva.');
  };

  return (
    <section aria-label="Capa" className="flex flex-col gap-3">
      <h3 className="text-lg font-bold">Capa</h3>
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex aspect-video w-40 flex-none items-center justify-center overflow-hidden rounded-[1.125rem] bg-tile-green text-sm">
          {image.url === null ? <span>{coverId === null ? 'Sem capa' : 'Capa'}</span> : <img src={image.url} alt="Capa atual do curso" className="size-full object-cover" />}
        </div>
        <div className="flex min-w-0 flex-[1_1_14rem] flex-col gap-2">
          <label htmlFor={inputId} className="font-semibold">
            {coverId === null ? 'Enviar capa' : 'Trocar capa'}
          </label>
          <input
            id={inputId}
            type="file"
            accept={coverTypes.join(',')}
            onChange={choose}
            className="min-h-11 text-sm file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-lg file:border-0 file:bg-off-white/12 file:px-4 file:font-semibold file:text-off-white"
          />
          <p className="text-sm text-green-gray">JPEG, PNG ou WebP, até 5 MB. O servidor remove os metadados da imagem antes de guardar.</p>
          {fileError !== null && (
            <p role="alert" className="text-sm font-semibold">
              {fileError}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
