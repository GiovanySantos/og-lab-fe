import { useId, useRef } from 'react';

import { Button } from '../../../components/Button';
import { ButtonLink } from '../../../components/ButtonLink';
import { Tile, TileTitle } from '../../../components/Tile';
import { schedulePagePath } from '../../academia/academiaPaths';
import { readFailed, type useAdminLiveClasses, type useRoles } from '../api/adminApi';
import { formatReportInstant } from '../reports/reportFormat';
import { ReadFailure } from '../ReadFailure';
import { byStart, ruleText } from '../roleSets';

interface LiveClassesTileProps {
  readonly liveClasses: ReturnType<typeof useAdminLiveClasses>;
  readonly roles: ReturnType<typeof useRoles>;
  /** Opens «Acesso às aulas ao vivo». */
  readonly onEdit: () => void;
  /** Whether «Agenda de aulas» exists here: only where the Academia OG is released. */
  readonly agenda: boolean;
  readonly className?: string;
}

/**
 * «Aulas ao vivo»: how many have not ended, «Agenda ›», where classes are scheduled, «Acesso ›»,
 * which opens «Acesso às aulas ao vivo» once the classes and the roles are there, and each class
 * in the order it starts, with its date and its rule in words. From `md` the classes scroll
 * inside the tile. The buttons' names are short so they share the title's line.
 */
export function LiveClassesTile({ liveClasses, roles, onEdit, agenda, className = '' }: LiveClassesTileProps) {
  const titleId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const classesFailed = readFailed(liveClasses);
  const rolesFailed = readFailed(roles);
  const classes = liveClasses.data;
  const roleList = roles.data;
  const ready = classes !== undefined && roleList !== undefined;

  const retry = () => {
    if (classesFailed) {
      void liveClasses.refetch();
    }
    if (rolesFailed) {
      void roles.refetch();
    }
  };

  return (
    <Tile tone="green" labelledBy={titleId} className={className}>
      <div className="flex min-h-11 flex-wrap items-center gap-2.5">
        <TileTitle id={titleId} titleRef={headingRef}>
          Aulas ao vivo
        </TileTitle>
        {classes !== undefined && (
          <span className="inline-flex h-7 min-w-7 flex-none items-center justify-center rounded-full border border-transparent bg-plant-black/45 px-2.5 text-sm font-bold">
            {classes.length}
            <span className="sr-only">{classes.length === 1 ? ' aula' : ' aulas'}</span>
          </span>
        )}
        {/* Kept one button tall while the lists load, so nothing moves when it appears. */}
        <div className="ml-auto flex min-h-11.5 flex-wrap justify-end gap-2.5">
          {agenda && (
            <ButtonLink variant="secondary" to={schedulePagePath} className="gap-1.5">
              Agenda <span aria-hidden="true">›</span>
            </ButtonLink>
          )}
          {ready && (
            <Button variant="secondary" onClick={onEdit} aria-label="Acesso às aulas ao vivo" className="gap-1.5">
              Acesso <span aria-hidden="true">›</span>
            </Button>
          )}
        </div>
      </div>
      {!ready && !classesFailed && !rolesFailed && (
        <p role="status" className="text-sm">
          Carregando aulas ao vivo…
        </p>
      )}
      {(classesFailed || rolesFailed) && (
        <ReadFailure
          key={classesFailed ? liveClasses.errorUpdatedAt : roles.errorUpdatedAt}
          error={classesFailed ? liveClasses.error : roles.error}
          message={classesFailed ? 'Não foi possível carregar as aulas ao vivo.' : 'Não foi possível carregar os cargos.'}
          focusRef={headingRef}
          onRetry={retry}
        />
      )}
      {ready && classes.length === 0 && (
        <p role="status" className="text-sm">
          Nenhuma aula ao vivo agendada.
        </p>
      )}
      {ready && classes.length > 0 && (
        <ul aria-label="Aulas ao vivo" className="flex min-h-0 flex-col gap-1.5 md:flex-1 md:scroll-inside">
          {byStart(classes).map((liveClass) => (
            <li key={liveClass.id} className="flex flex-col gap-0.5 rounded-pill bg-plant-black/32 px-4 py-2">
              <span className="text-item font-semibold wrap-break-word">
                {liveClass.title}{' '}
                <span className="font-normal whitespace-nowrap">
                  · <time dateTime={liveClass.startsAt}>{formatReportInstant(liveClass.startsAt)}</time>
                </span>
              </span>
              <span className="text-sm">{ruleText(liveClass.roleIds, roleList)}</span>
            </li>
          ))}
        </ul>
      )}
    </Tile>
  );
}
