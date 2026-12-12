import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState } from 'react';

import { Button } from '../../../components/Button';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { IconButton } from '../../../components/IconButton';
import { TileMessage } from '../../../components/TileMessage';
import { formatVideoTime } from '../../academia/player/videoTime';
import { CourseDialog } from './CourseDialog';
import { LessonDialog } from './LessonDialog';
import { LessonActionIcon } from './LessonActionIcon';
import { StatusChip } from './StatusChip';
import {
  adminCourseKeys,
  courseFailureMessage,
  coursesApi,
  deletionFailureMessages,
  dropAdminCourse,
  storeAdminCourse,
} from './coursesApi';
import { type AdminCourse, type AdminLesson, type CourseStatus, courseLessonsMax } from './coursesContract';

interface AdminCoursePanelProps {
  readonly course: AdminCourse;
  /** `null` while the videos are not set up: no lesson can be added or changed. */
  readonly driveAccount: string | null;
  /** «Novo curso», where focus goes once this course is deleted. */
  readonly afterDeleteRef: React.RefObject<HTMLElement | null>;
  readonly onStatus: (status: string) => void;
  readonly onDeleted: (status: string) => void;
}

type PanelDialog =
  | { readonly kind: 'edit' }
  | { readonly kind: 'delete' }
  | { readonly kind: 'lesson'; readonly lesson: AdminLesson | undefined }
  | { readonly kind: 'deleteLesson'; readonly lesson: AdminLesson };

type Direction = 'up' | 'down';

/** The chosen course: its data and state, its actions, and its lessons in their order. */
export function AdminCoursePanel({ course, driveAccount, afterDeleteRef, onStatus, onDeleted }: AdminCoursePanelProps) {
  const queryClient = useQueryClient();
  const lessonsId = useId();
  const addLessonRef = useRef<HTMLButtonElement>(null);
  const [dialog, setDialog] = useState<PanelDialog | null>(null);
  const close = () => {
    setDialog(null);
  };
  const done = (status: string) => {
    setDialog(null);
    onStatus(status);
  };
  const publish = useMutation({
    mutationFn: (status: CourseStatus) => coursesApi.setStatus(course.id, status),
    onSuccess: (saved) => {
      storeAdminCourse(queryClient, saved);
      onStatus(saved.status === 'published' ? 'Curso publicado.' : 'Curso voltou para rascunho.');
    },
    // A toast, as the successes: a message between the buttons and the list would move it.
    onError: (error) => {
      onStatus(courseFailureMessage(error));
      void queryClient.invalidateQueries({ queryKey: adminCourseKeys.list });
    },
    gcTime: 0,
  });
  const published = course.status === 'published';
  const canPublish = published || course.lessons.length > 0;
  const full = course.lessons.length >= courseLessonsMax;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <h2 className="text-card-title font-bold wrap-anywhere">{course.title}</h2>
        <StatusChip status={course.status} />
      </div>
      <p className="wrap-anywhere text-green-gray">{course.description === '' ? 'Sem descrição.' : course.description}</p>
      <div className="flex flex-wrap gap-2.5">
        <Button
          variant={published ? 'secondary' : 'primary'}
          unavailable={!canPublish}
          onClick={() => {
            if (!publish.isPending) {
              publish.mutate(published ? 'draft' : 'published');
            }
          }}
        >
          {published ? 'Voltar para rascunho' : 'Publicar curso'}
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            setDialog({ kind: 'edit' });
          }}
        >
          Editar curso
        </Button>
        <Button
          variant="danger"
          onClick={() => {
            setDialog({ kind: 'delete' });
          }}
        >
          Excluir curso
        </Button>
      </div>
      {!published && (
        <p className="text-sm text-green-gray">
          {canPublish ? 'Só admins veem este curso até você publicar.' : 'Adicione uma aula para poder publicar.'}
        </p>
      )}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2.5">
        <h3 id={lessonsId} className="text-item font-semibold">
          Aulas, na ordem em que aparecem
        </h3>
        <Button
          ref={addLessonRef}
          variant="secondary"
          unavailable={driveAccount === null || full}
          onClick={() => {
            setDialog({ kind: 'lesson', lesson: undefined });
          }}
        >
          Adicionar aula
        </Button>
      </div>
      {full && <p className="text-sm text-green-gray">Um curso tem no máximo {courseLessonsMax} aulas.</p>}
      {course.lessons.length === 0 ? (
        <TileMessage
          role="status"
          title="Nenhuma aula ainda."
          hint="Adicione a primeira com o link do vídeo no Google Drive."
        />
      ) : (
        <LessonRows
          course={course}
          labelledBy={lessonsId}
          canEdit={driveAccount !== null}
          onStatus={onStatus}
          onEdit={(lesson) => {
            setDialog({ kind: 'lesson', lesson });
          }}
          onDelete={(lesson) => {
            setDialog({ kind: 'deleteLesson', lesson });
          }}
        />
      )}
      {dialog?.kind === 'edit' && <CourseDialog course={course} onDone={done} onCancel={close} />}
      {dialog?.kind === 'lesson' && driveAccount !== null && (
        <LessonDialog course={course} lesson={dialog.lesson} driveAccount={driveAccount} onDone={done} onCancel={close} />
      )}
      {dialog?.kind === 'delete' && (
        <DeleteCourse course={course} afterFocusRef={afterDeleteRef} onDeleted={onDeleted} onCancel={close} />
      )}
      {dialog?.kind === 'deleteLesson' && (
        <DeleteLesson lesson={dialog.lesson} afterFocusRef={addLessonRef} onDone={done} onCancel={close} />
      )}
    </>
  );
}

interface LessonRowsProps {
  readonly course: AdminCourse;
  readonly labelledBy: string;
  readonly canEdit: boolean;
  readonly onStatus: (status: string) => void;
  readonly onEdit: (lesson: AdminLesson) => void;
  readonly onDelete: (lesson: AdminLesson) => void;
}

/** The lessons with «Subir», «Descer», «Editar» and «Excluir»: buttons, so keyboard and touch reorder too. */
function LessonRows({ course, labelledBy, canEdit, onStatus, onEdit, onDelete }: LessonRowsProps) {
  const queryClient = useQueryClient();
  const listRef = useRef<HTMLOListElement>(null);
  const moved = useRef<{ readonly id: string; readonly direction: Direction } | null>(null);
  const { lessons } = course;
  const reorder = useMutation({
    mutationFn: ({ lessonIds }: { readonly lessonIds: readonly string[]; readonly lesson: AdminLesson; readonly direction: Direction }) =>
      coursesApi.reorder(course.id, lessonIds),
    onSuccess: (saved, { lesson, direction }) => {
      moved.current = { id: lesson.id, direction };
      storeAdminCourse(queryClient, saved);
      const place = saved.lessons.findIndex((item) => item.id === lesson.id) + 1;
      onStatus(`«${lesson.title}» agora é a aula ${String(place)} de ${String(saved.lessons.length)}.`);
    },
    // A toast, as the successes: a message between the buttons and the list would move it.
    onError: (error) => {
      onStatus(courseFailureMessage(error));
      void queryClient.invalidateQueries({ queryKey: adminCourseKeys.list });
    },
    gcTime: 0,
  });

  // A row that moves may lose focus: it goes back to the button used, or to the other one at an end.
  useEffect(() => {
    const last = moved.current;

    if (last !== null) {
      moved.current = null;
      const buttons = [...(listRef.current?.querySelectorAll<HTMLButtonElement>('button[data-move]') ?? [])].filter(
        (button) => button.dataset['lesson'] === last.id && !button.disabled,
      );
      (buttons.find((button) => button.dataset['move'] === last.direction) ?? buttons[0])?.focus();
    }
  }, [lessons]);

  const move = (index: number, direction: Direction) => {
    const lesson = lessons[index];
    const other = lessons[index + (direction === 'up' ? -1 : 1)];

    if (lesson === undefined || other === undefined || reorder.isPending) {
      return;
    }
    const lessonIds = lessons.map(({ id }) => (id === lesson.id ? other.id : id === other.id ? lesson.id : id));
    reorder.mutate({ lessonIds, lesson, direction });
  };

  return (
    <ol
      ref={listRef}
      aria-labelledby={labelledBy}
      className="flex min-h-0 flex-col gap-2 md:min-h-32 md:flex-1 md:scroll-inside md:pr-1"
    >
      {lessons.map((lesson, index) => (
        <li
          key={lesson.id}
          className="flex flex-wrap items-center gap-x-3.5 gap-y-1 rounded-pill bg-plant-black/28 px-4 py-2.5"
        >
          <span
            aria-hidden="true"
            className="flex size-9 flex-none items-center justify-center rounded-full bg-plant-black/40 text-item font-bold"
          >
            {index + 1}
          </span>
          <div className="min-w-0 flex-1 basis-40">
            <p className="text-item font-semibold wrap-anywhere">{lesson.title}</p>
            <p className="text-sm wrap-anywhere">
              {formatVideoTime(lesson.durationSeconds)} · {lesson.videoName}
            </p>
          </div>
          <div className="flex gap-1">
            <IconButton
              label={`Subir: ${lesson.title}`}
              icon={<LessonActionIcon name="up" />}
              data-move="up"
              data-lesson={lesson.id}
              disabled={index === 0}
              tooltip="above"
              className="disabled:invisible"
              onClick={() => {
                move(index, 'up');
              }}
            />
            <IconButton
              label={`Descer: ${lesson.title}`}
              icon={<LessonActionIcon name="down" />}
              data-move="down"
              data-lesson={lesson.id}
              disabled={index === lessons.length - 1}
              tooltip="above"
              className="disabled:invisible"
              onClick={() => {
                move(index, 'down');
              }}
            />
            <IconButton
              label={`Editar: ${lesson.title}`}
              icon={<LessonActionIcon name="edit" />}
              disabled={!canEdit}
              tooltip="above"
              className="disabled:invisible"
              onClick={() => {
                onEdit(lesson);
              }}
            />
            <IconButton
              label={`Excluir: ${lesson.title}`}
              icon={<LessonActionIcon name="delete" />}
              tooltip="above"
              onClick={() => {
                onDelete(lesson);
              }}
            />
          </div>
        </li>
      ))}
    </ol>
  );
}

interface DeleteCourseProps {
  readonly course: AdminCourse;
  /** «Novo curso», since the button that opened this goes away. */
  readonly afterFocusRef: React.RefObject<HTMLElement | null>;
  readonly onDeleted: (status: string) => void;
  readonly onCancel: () => void;
}

function DeleteCourse({ course, afterFocusRef, onDeleted, onCancel }: DeleteCourseProps) {
  const queryClient = useQueryClient();
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const mutation = useMutation({
    mutationFn: () => coursesApi.remove(course.id),
    onSuccess: () => {
      returnFocusRef.current = afterFocusRef.current;
      onDeleted(`Curso ${course.title} excluído.`);
      dropAdminCourse(queryClient, course.id);
    },
    gcTime: 0,
  });

  return (
    <ConfirmDialog
      title={`Excluir o curso «${course.title}»?`}
      message="As aulas e o progresso dos membros neste curso serão perdidos. Os vídeos continuam no Google Drive."
      confirmLabel="Excluir curso"
      pendingLabel="Excluindo…"
      tone="danger"
      pending={mutation.isPending}
      error={mutation.isError ? courseFailureMessage(mutation.error) : undefined}
      errorMessages={deletionFailureMessages}
      onConfirm={() => {
        mutation.mutate();
      }}
      onCancel={onCancel}
      returnFocusRef={returnFocusRef}
    />
  );
}

interface DeleteLessonProps {
  readonly lesson: AdminLesson;
  /** «Adicionar aula», since the row that opened this goes away. */
  readonly afterFocusRef: React.RefObject<HTMLElement | null>;
  readonly onDone: (status: string) => void;
  readonly onCancel: () => void;
}

function DeleteLesson({ lesson, afterFocusRef, onDone, onCancel }: DeleteLessonProps) {
  const queryClient = useQueryClient();
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const mutation = useMutation({
    mutationFn: () => coursesApi.removeLesson(lesson.id),
    onSuccess: (saved) => {
      returnFocusRef.current = afterFocusRef.current;
      storeAdminCourse(queryClient, saved);
      onDone('Aula excluída.');
    },
    gcTime: 0,
  });

  return (
    <ConfirmDialog
      title={`Excluir a aula «${lesson.title}»?`}
      message="O progresso dos membros nesta aula será perdido. O vídeo continua no Google Drive."
      confirmLabel="Excluir aula"
      pendingLabel="Excluindo…"
      tone="danger"
      pending={mutation.isPending}
      error={mutation.isError ? courseFailureMessage(mutation.error) : undefined}
      errorMessages={deletionFailureMessages}
      onConfirm={() => {
        mutation.mutate();
      }}
      onCancel={onCancel}
      returnFocusRef={returnFocusRef}
    />
  );
}
