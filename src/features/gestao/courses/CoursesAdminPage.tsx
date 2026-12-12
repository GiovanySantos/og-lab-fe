import { useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';

import { Button } from '../../../components/Button';
import { PageTitle } from '../../../components/PageTitle';
import { Tile } from '../../../components/Tile';
import { TileBackLink } from '../../../components/TileBackLink';
import { TileMessage } from '../../../components/TileMessage';
import { ToastProvider } from '../../../components/Toast';
import { useToast } from '../../../components/toastContext';
import { useMediaQuery } from '../../../lib/useMediaQuery';
import { lessonsText } from '../../academia/courseText';
import { readFailed } from '../api/adminApi';
import { adminRefusal, noStaffAccessMessage } from '../api/adminErrors';
import { adminCoursePath, gestaoPaths } from '../gestaoPaths';
import { AdminCoursePanel } from './AdminCoursePanel';
import { CourseDialog } from './CourseDialog';
import { StatusChip } from './StatusChip';
import { useAdminCourses } from './coursesApi';
import type { AdminCourse } from './coursesContract';

/** The side-by-side layout, from `md` (48rem), as Diários. */
const wideQuery = '(min-width: 48rem)';

/**
 * «Gestão» › «Cursos» (docs/specs/courses.md, «Management»), admins only (the route sits behind
 * `RequireAdmin`, and og-lab-be checks the role on every request). From `md` the courses (five
 * columns) and the chosen one (seven) side by side, as tall as the window; the first course opens
 * there. Below `md` they are separate screens, `/gestao/cursos` and `/gestao/cursos/:courseId`.
 */
export function CoursesAdminPage() {
  return (
    <ToastProvider>
      <CoursesAdmin />
    </ToastProvider>
  );
}

function CoursesAdmin() {
  const { courseId } = useParams();
  const navigate = useNavigate();
  const showToast = useToast();
  const wide = useMediaQuery(wideQuery, true);
  const courses = useAdminCourses();
  const [creating, setCreating] = useState(false);
  const newCourseRef = useRef<HTMLButtonElement>(null);
  const list = courses.data?.courses;
  const first = list?.[0];
  const open = list?.find((course) => course.id === courseId);

  // From `md`, `/gestao/cursos` shows the first course beside the list.
  useEffect(() => {
    if (wide && courseId === undefined && first !== undefined) {
      void navigate(adminCoursePath(first.id), { replace: true });
    }
  }, [wide, courseId, first, navigate]);

  return (
    <>
      <title>Cursos · Gestão · OGLAB</title>
      <PageTitle className="sr-only" focusPath={wide ? gestaoPaths.courses : (courseId ?? gestaoPaths.courses)}>
        Cursos
      </PageTitle>
      <div className="mt-6 flex flex-col gap-2.5 md:mt-0 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-[minmax(0,1fr)]">
        {(wide || courseId === undefined) && (
          <CoursesTile
            query={courses}
            selectedId={wide ? courseId : undefined}
            newCourseRef={newCourseRef}
            onCreate={() => {
              setCreating(true);
            }}
          />
        )}
        {(wide || courseId !== undefined) && (
          <Tile tone="dark" label="Curso escolhido" className="md:col-span-7 md:min-h-0">
            {!wide && <TileBackLink to={gestaoPaths.courses}>Cursos</TileBackLink>}
            {open !== undefined ? (
              <AdminCoursePanel
                key={open.id}
                course={open}
                driveAccount={courses.data?.driveAccount ?? null}
                onStatus={showToast}
                onDeleted={(status) => {
                  showToast(status);
                  void navigate(gestaoPaths.courses, { replace: true });
                  newCourseRef.current?.focus();
                }}
              />
            ) : (
              <TileMessage role="status" title={emptyPanelText(courses, courseId)} />
            )}
          </Tile>
        )}
      </div>
      {creating && (
        <CourseDialog
          onDone={(status, saved) => {
            setCreating(false);
            showToast(status);
            void navigate(adminCoursePath(saved.id));
          }}
          onCancel={() => {
            setCreating(false);
          }}
        />
      )}
    </>
  );
}

function emptyPanelText(courses: ReturnType<typeof useAdminCourses>, courseId: string | undefined): string {
  if (courses.data === undefined) {
    return readFailed(courses) ? 'Os cursos não foram carregados.' : 'Carregando…';
  }
  return courseId === undefined || courses.data.courses.length === 0
    ? 'Crie o primeiro curso em «Novo curso».'
    : 'Este curso não existe mais.';
}

interface CoursesTileProps {
  readonly query: ReturnType<typeof useAdminCourses>;
  readonly selectedId: string | undefined;
  readonly newCourseRef: React.RefObject<HTMLButtonElement | null>;
  readonly onCreate: () => void;
}

function CoursesTile({ query, selectedId, newCourseRef, onCreate }: CoursesTileProps) {
  const titleId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const courses = query.data?.courses;
  const failed = readFailed(query);
  const noAccess = failed && adminRefusal(query.error) === 'forbidden';

  return (
    <Tile tone="deep-green" labelledBy={titleId} className="md:col-span-5 md:min-h-0">
      <TileBackLink to={gestaoPaths.home}>Gestão</TileBackLink>
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2.5">
        <h2 ref={headingRef} id={titleId} tabIndex={-1} className="text-card-title font-bold">
          Cursos
        </h2>
        <Button ref={newCourseRef} onClick={onCreate}>
          Novo curso
        </Button>
      </div>
      {query.data?.driveAccount === null && (
        <p className="rounded-pill bg-plant-black/40 px-4 py-3 text-sm">
          Os vídeos ainda não estão configurados neste ambiente: falta a chave do Google Drive. Dá para criar cursos, mas
          não aulas.
        </p>
      )}
      {courses === undefined && !failed && <TileMessage role="status" title="Carregando cursos…" />}
      {failed && (
        <TileMessage
          role="alert"
          title={noAccess ? noStaffAccessMessage : 'Não foi possível carregar os cursos.'}
          onRetry={
            noAccess
              ? undefined
              : () => {
                  headingRef.current?.focus();
                  void query.refetch();
                }
          }
        />
      )}
      {courses?.length === 0 && (
        <TileMessage role="status" title="Nenhum curso ainda." hint="Crie o primeiro em «Novo curso»." />
      )}
      {courses !== undefined && courses.length > 0 && (
        <ul aria-labelledby={titleId} className="flex min-h-0 flex-col gap-2 md:flex-1 md:scroll-inside md:pr-1">
          {courses.map((course) => (
            <li key={course.id}>
              <CourseRow course={course} selected={course.id === selectedId} />
            </li>
          ))}
        </ul>
      )}
    </Tile>
  );
}

function CourseRow({ course, selected }: { readonly course: AdminCourse; readonly selected: boolean }) {
  return (
    <Link
      to={adminCoursePath(course.id)}
      aria-current={selected ? 'true' : undefined}
      className={`flex min-h-16 items-center gap-3.5 rounded-pill border border-transparent px-4 py-2.5 ${
        selected ? 'bg-off-white/14 forced-colors:outline-2' : 'bg-plant-black/28 hover:bg-plant-black/44 active:bg-plant-black/50'
      }`}
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-item font-semibold wrap-anywhere">{course.title}</span>
        <span className="text-sm">{lessonsText(course.lessons.length)}</span>
      </span>
      <StatusChip status={course.status} />
    </Link>
  );
}
