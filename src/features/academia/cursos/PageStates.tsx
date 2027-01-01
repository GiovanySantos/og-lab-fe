import { PageTitle } from '../../../components/PageTitle';
import { Tile, TilePlaceholder } from '../../../components/Tile';
import { isContractError } from '../../../lib/httpErrors';
import { BodyState } from '../../diarios/diaryParts';
import { RetryButton } from '../../parceiros/partnerParts';
import { learningErrors } from './api/learningApi';
import { CourseIcon, TileBackLink } from './courseParts';
import { cursosPaths } from './cursosPaths';

/** The two tiles' room while the course or the lesson loads: still bars, nothing moves. */
export function LoadingTiles({ title, what }: { readonly title: string; readonly what: string }) {
  return (
    <div role="status" className="grid gap-2.5 md:h-full md:min-h-0 md:grid-cols-12 md:grid-rows-[minmax(0,1fr)]">
      <PageTitle className="sr-only">{title}</PageTitle>
      <span className="sr-only">{what}</span>
      <Tile tone="dark" as="div" className="h-96 md:order-2 md:col-span-7 md:h-auto">
        <TilePlaceholder className="h-11 w-48" />
        <TilePlaceholder className="h-36" />
        <TilePlaceholder className="h-9 w-3/4" />
      </Tile>
      <Tile tone="deep-green" as="div" className="h-72 md:order-1 md:col-span-5 md:h-auto">
        <TilePlaceholder className="h-12.5" />
        <TilePlaceholder className="h-12.5" />
        <TilePlaceholder className="h-12.5" />
      </Tile>
    </div>
  );
}

interface FailedTileProps {
  readonly title: string;
  readonly error: Error;
  /** What the page shows: «o curso», «a aula». */
  readonly what: string;
  /** The way back when the failure is not a 404 of a course: the course of a locked lesson. */
  readonly back?: { readonly to: string; readonly label: string } | undefined;
  readonly onRetry: () => void;
}

/** A course or lesson that is not there, is locked, or failed to load: one tile that says so. */
export function FailedTile({ title, error, what, back, onRetry }: FailedTileProps) {
  const missing = isContractError(error, 404, learningErrors.notFound);
  const locked = isContractError(error, 403, learningErrors.lessonLocked);

  return (
    <div className="flex flex-col gap-2.5 md:h-full md:min-h-0">
      <PageTitle className="sr-only">{title}</PageTitle>
      <Tile tone="dark" label={title} className="md:min-h-0 md:flex-1">
        <TileBackLink to={back?.to ?? cursosPaths.academia} label={back?.label ?? 'Academia OG'} />
        {missing && (
          <BodyState role="alert" icon={<CourseIcon name="alert" />} title={`Não encontramos ${what}.`} hint="Talvez tenha saído do ar ou seja só para outro nível ou plano." />
        )}
        {locked && (
          <BodyState role="alert" icon={<CourseIcon name="lock" />} title="Esta aula ainda está fechada." hint="Ela abre quando você concluir as aulas do módulo anterior." />
        )}
        {!missing && !locked && (
          <BodyState role="alert" icon={<CourseIcon name="alert" />} title={`Não foi possível carregar ${what}.`} hint="Tente de novo em alguns segundos.">
            <RetryButton onRetry={onRetry} />
          </BodyState>
        )}
      </Tile>
    </div>
  );
}
