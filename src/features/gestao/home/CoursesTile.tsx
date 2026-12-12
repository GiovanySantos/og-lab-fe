import { useId, useRef } from 'react';

import { ButtonLink } from '../../../components/ButtonLink';
import { Tile, TileTitle } from '../../../components/Tile';
import { readFailed } from '../api/adminApi';
import { useAdminCourses } from '../courses/coursesApi';
import { gestaoPaths } from '../gestaoPaths';
import { ReadFailure } from '../ReadFailure';

function countText(count: number, one: string, many: string): string {
  return `${String(count)} ${count === 1 ? one : many}`;
}

/** «Cursos»: how many are published and how many are drafts, and the way to manage them. */
export function CoursesTile({ className = '' }: { readonly className?: string }) {
  const titleId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const query = useAdminCourses();
  const courses = query.data?.courses;
  const published = courses?.filter((course) => course.status === 'published').length ?? 0;

  return (
    <Tile tone="deep-green" labelledBy={titleId} className={className}>
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2.5">
        <TileTitle id={titleId} titleRef={headingRef}>
          Cursos
        </TileTitle>
        <ButtonLink variant="secondary" to={gestaoPaths.courses}>
          Gerenciar cursos
        </ButtonLink>
      </div>
      {readFailed(query) ? (
        <ReadFailure
          key={query.errorUpdatedAt}
          error={query.error}
          message="Não foi possível carregar os cursos."
          focusRef={headingRef}
          onRetry={() => {
            void query.refetch();
          }}
        />
      ) : (
        <p role="status" className="text-sm">
          {courses === undefined
            ? 'Carregando cursos…'
            : `${countText(published, 'publicado', 'publicados')} · ${countText(courses.length - published, 'rascunho', 'rascunhos')}`}
        </p>
      )}
    </Tile>
  );
}
