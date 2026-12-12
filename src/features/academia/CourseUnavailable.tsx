import { useRef } from 'react';

import { PageTitle } from '../../components/PageTitle';
import { Tile } from '../../components/Tile';
import { TileBackLink } from '../../components/TileBackLink';
import { TileMessage } from '../../components/TileMessage';
import { HttpError } from '../../lib/http';
import { academiaPath } from './academiaPaths';

interface CourseUnavailableProps {
  readonly query: {
    readonly error: unknown;
    readonly isError: boolean;
    readonly isFetching: boolean;
    readonly refetch: () => Promise<unknown>;
  };
  /** The course answered, without the lesson the address names. */
  readonly lessonGone?: boolean;
}

/** A course's or a lesson's page before the course is there: loading, gone or failed. */
export function CourseUnavailable({ query, lessonGone = false }: CourseUnavailableProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const failed = lessonGone || (query.isError && !query.isFetching);
  // 400: the address holds no course's id, so there is nothing to try again.
  const gone = lessonGone || (query.error instanceof HttpError && [400, 404].includes(query.error.status));

  return (
    <>
      <title>Curso · Academia OG · OGLAB</title>
      <PageTitle className="sr-only" titleRef={titleRef}>Curso</PageTitle>
      <Tile tone="dark" label="Curso" className="mt-6 min-h-80 md:mt-0 md:min-h-0 md:flex-1">
        <TileBackLink to={academiaPath}>Voltar à Academia OG</TileBackLink>
        {!failed && <TileMessage role="status" title="Carregando curso…" />}
        {failed && gone && (
          <TileMessage
            role="alert"
            title={lessonGone ? 'Esta aula não está mais disponível.' : 'Este curso não está mais disponível.'}
            hint="Veja os outros cursos na Academia OG."
          />
        )}
        {failed && !gone && (
          <TileMessage
            role="alert"
            title="Não foi possível carregar o curso."
            onRetry={() => {
              // The button goes away while the course loads.
              titleRef.current?.focus();
              void query.refetch();
            }}
          />
        )}
      </Tile>
    </>
  );
}
