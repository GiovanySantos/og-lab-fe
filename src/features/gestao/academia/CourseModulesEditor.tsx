import { type SubmitEvent, useEffect, useRef, useState } from 'react';

import { Button } from '../../../components/Button';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { TextField } from '../../../components/TextField';
import { TextLink } from '../../../components/TextLink';
import type { AdminCourse, AdminLesson, AdminModule } from '../../academia/api/recordedCoursesContract';
import { academyAdminApi } from './academyAdminApi';
import { lessonVideoText, teacherUploadPath } from './academyAdminText';
import { formText, titleError } from './academyFormRules';
import type { CourseWrites } from './useCourseWrites';

interface TitleFormProps {
  /** The field's label, such as «Novo nome do módulo Manejo». */
  readonly label: string;
  readonly submitLabel: string;
  /** The button's accessible name, where several forms share its label. */
  readonly submitName?: string;
  readonly initial?: string;
  readonly onSubmit: (title: string) => void;
  readonly onCancel?: (() => void) | undefined;
}

/** One title on one line with its button: a rename, or a new module or lesson. */
function TitleForm({ label, submitLabel, submitName, initial = '', onSubmit, onCancel }: TitleFormProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | undefined>(undefined);
  const renames = onCancel !== undefined;

  // A rename opens in place of the row's buttons: focus goes to its field.
  useEffect(() => {
    if (renames) {
      inputRef.current?.focus();
    }
  }, [renames]);

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();

    const title = formText(new FormData(event.currentTarget), 'title');
    const found = titleError(title);

    setError(found);
    if (found !== undefined) {
      inputRef.current?.focus();
      return;
    }
    onSubmit(title);
    // A new module or lesson empties the field for the next one (`reset()` would bring back the last value React synced).
    if (!renames && inputRef.current !== null) {
      inputRef.current.value = '';
    }
  };

  return (
    <form method="post" noValidate onSubmit={submit} className="flex flex-wrap items-end gap-2">
      <TextField need="required"
        ref={inputRef}
        label={label}
        labelHidden
        placeholder={label}
        name="title"
        autoComplete="off"
        defaultValue={initial}
        error={error}
        className="min-w-0 flex-[1_1_12rem]"
      />
      <Button type="submit" variant="secondary" aria-label={submitName}>
        {submitLabel}
      </Button>
      {onCancel !== undefined && (
        <Button variant="secondary" onClick={onCancel}>
          Cancelar
        </Button>
      )}
    </form>
  );
}

type Removal = { readonly kind: 'module'; readonly module: AdminModule } | { readonly kind: 'lesson'; readonly lesson: AdminLesson };

interface CourseModulesEditorProps {
  readonly course: AdminCourse;
  readonly writes: CourseWrites;
}

const rowActions = 'flex flex-wrap gap-1.5';
const smallButton = 'min-h-11 px-3 text-sm';

/**
 * «Módulos e aulas»: each module in order with its lessons, and for each «Renomear», «Subir»,
 * «Descer» and «Excluir» (confirmed first); «Nova aula» under each module and «Novo módulo» at
 * the end. A lesson's video comes from its teacher's request («Enviar aula»), not from here.
 */
export function CourseModulesEditor({ course, writes }: CourseModulesEditorProps) {
  const [renaming, setRenaming] = useState<string | null>(null);
  const [removal, setRemoval] = useState<Removal | null>(null);

  const moveModule = (module: AdminModule, position: number) => {
    writes.run(
      () => academyAdminApi.updateModule(module.id, { title: module.title, position, expectedVersion: module.version }),
      `Módulo ${module.title} movido para a posição ${String(position)}.`,
    );
  };
  const moveLesson = (module: AdminModule, lesson: AdminLesson, position: number) => {
    writes.run(
      () =>
        academyAdminApi.updateLesson(lesson.id, {
          moduleId: module.id,
          position,
          title: lesson.title,
          summary: lesson.summary,
          supportTextId: lesson.supportText?.id ?? null,
          expectedVersion: lesson.version,
        }),
      `Aula ${lesson.title} movida para a posição ${String(position)}.`,
    );
  };

  return (
    <div className="flex flex-col gap-3">
      {course.modules.length === 0 && <p className="text-sm">Nenhum módulo ainda. Crie o primeiro abaixo.</p>}
      <ol aria-label="Módulos" className="flex flex-col gap-3">
        {course.modules.map((module, moduleIndex) => (
          <li key={module.id} className="flex flex-col gap-2 rounded-[1.375rem] border border-transparent bg-plant-black/32 p-4">
            {renaming === module.id ? (
              <TitleForm
                label={`Novo nome do módulo ${module.title}`}
                submitLabel="Salvar nome"
                initial={module.title}
                onSubmit={(title) => {
                  setRenaming(null);
                  writes.run(
                    () => academyAdminApi.updateModule(module.id, { title, position: moduleIndex + 1, expectedVersion: module.version }),
                    `Módulo renomeado: ${title}.`,
                  );
                }}
                onCancel={() => {
                  setRenaming(null);
                }}
              />
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="min-w-0 flex-[1_1_10rem] font-semibold wrap-break-word">
                  Módulo {moduleIndex + 1}: {module.title}
                </h4>
                <div className={rowActions}>
                  <Button variant="secondary" className={smallButton} aria-label={`Renomear o módulo ${module.title}`} onClick={() => { setRenaming(module.id); }}>
                    Renomear
                  </Button>
                  {moduleIndex > 0 && (
                    <Button variant="secondary" className={smallButton} aria-label={`Subir o módulo ${module.title}`} onClick={() => { moveModule(module, moduleIndex); }}>
                      Subir
                    </Button>
                  )}
                  {moduleIndex < course.modules.length - 1 && (
                    <Button variant="secondary" className={smallButton} aria-label={`Descer o módulo ${module.title}`} onClick={() => { moveModule(module, moduleIndex + 2); }}>
                      Descer
                    </Button>
                  )}
                  <Button variant="danger" className={smallButton} aria-label={`Excluir o módulo ${module.title}`} onClick={() => { setRemoval({ kind: 'module', module }); }}>
                    Excluir
                  </Button>
                </div>
              </div>
            )}
            {module.lessons.length > 0 && (
              <ol aria-label={`Aulas do módulo ${module.title}`} className="flex flex-col gap-1.5">
                {module.lessons.map((lesson, lessonIndex) => (
                  <li key={lesson.id} className="flex flex-col gap-1.5 rounded-[1.125rem] bg-plant-black/40 py-2 pr-2 pl-3">
                    {renaming === lesson.id ? (
                      <TitleForm
                        label={`Novo nome da aula ${lesson.title}`}
                        submitLabel="Salvar nome"
                        initial={lesson.title}
                        onSubmit={(title) => {
                          setRenaming(null);
                          writes.run(
                            () =>
                              academyAdminApi.updateLesson(lesson.id, {
                                moduleId: module.id,
                                position: lessonIndex + 1,
                                title,
                                summary: lesson.summary,
                                supportTextId: lesson.supportText?.id ?? null,
                                expectedVersion: lesson.version,
                              }),
                            `Aula renomeada: ${title}.`,
                          );
                        }}
                        onCancel={() => {
                          setRenaming(null);
                        }}
                      />
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex min-w-0 flex-[1_1_10rem] flex-col">
                          <span className="font-semibold wrap-break-word">
                            {lesson.number} {lesson.title}
                          </span>
                          <span className="text-sm">{lessonVideoText(lesson)}</span>
                        </div>
                        <div className={rowActions}>
                          <Button variant="secondary" className={smallButton} aria-label={`Renomear a aula ${lesson.title}`} onClick={() => { setRenaming(lesson.id); }}>
                            Renomear
                          </Button>
                          {lessonIndex > 0 && (
                            <Button variant="secondary" className={smallButton} aria-label={`Subir a aula ${lesson.title}`} onClick={() => { moveLesson(module, lesson, lessonIndex); }}>
                              Subir
                            </Button>
                          )}
                          {lessonIndex < module.lessons.length - 1 && (
                            <Button variant="secondary" className={smallButton} aria-label={`Descer a aula ${lesson.title}`} onClick={() => { moveLesson(module, lesson, lessonIndex + 2); }}>
                              Descer
                            </Button>
                          )}
                          <Button variant="danger" className={smallButton} aria-label={`Excluir a aula ${lesson.title}`} onClick={() => { setRemoval({ kind: 'lesson', lesson }); }}>
                            Excluir
                          </Button>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            )}
            <TitleForm
              label={`Nova aula no módulo ${module.title}`}
              submitLabel="Adicionar aula"
              submitName={`Adicionar aula ao módulo ${module.title}`}
              onSubmit={(title) => {
                writes.run(() => academyAdminApi.addLesson(module.id, title), `Aula ${title} criada, sem vídeo.`);
              }}
            />
          </li>
        ))}
      </ol>
      <TitleForm
        label="Novo módulo"
        submitLabel="Adicionar módulo"
        onSubmit={(title) => {
          writes.run(() => academyAdminApi.addModule(course.id, title), `Módulo ${title} criado.`);
        }}
      />
      <p className="text-sm">
        O vídeo de uma aula chega pelo pedido do professor, que você aprova em «Pedidos de vídeo».{' '}
        <TextLink to={teacherUploadPath}>Abrir «Enviar aula»</TextLink>
      </p>
      {removal !== null && (
        <ConfirmDialog
          title={removal.kind === 'module' ? `Excluir o módulo ${removal.module.title}?` : `Excluir a aula ${removal.lesson.title}?`}
          message={
            removal.kind === 'module'
              ? `As ${String(removal.module.lessons.length)} aulas dele, seus vídeos e o progresso dos alunos nelas também saem. Isto não se desfaz.`
              : 'O vídeo da aula e o progresso dos alunos nela também saem. Isto não se desfaz.'
          }
          confirmLabel="Excluir"
          pendingLabel="Excluindo…"
          tone="danger"
          onConfirm={() => {
            const target = removal;
            setRemoval(null);
            writes.run(
              () => (target.kind === 'module' ? academyAdminApi.deleteModule(target.module.id) : academyAdminApi.deleteLesson(target.lesson.id)),
              target.kind === 'module' ? `Módulo ${target.module.title} excluído.` : `Aula ${target.lesson.title} excluída.`,
            );
          }}
          onCancel={() => {
            setRemoval(null);
          }}
        />
      )}
    </div>
  );
}
