import { useId } from 'react';

import { Tile, TileTitle } from '../../../components/Tile';
import type { useHealthErrors } from '../api/dataApi';
import type { ErrorGroup, ErrorOccurrence } from '../api/dataContract';
import { DataState } from '../DataState';
import { formatCount, formatDataInstant } from '../dataFormat';

interface ErrorsTileProps {
  readonly errors: ReturnType<typeof useHealthErrors>;
  readonly className?: string;
}

/**
 * «Erros»: the 5xx answers of the period, grouped by failure and place, most first, each with
 * the backend's own frames where it was thrown; then, folded, the newest ones with the request
 * id that finds each in Workers Logs. Gold while there is any, so it is seen first.
 */
export function ErrorsTile({ errors, className = '' }: ErrorsTileProps) {
  const titleId = useId();
  const any = (errors.data?.groups.length ?? 0) > 0;

  return (
    <Tile tone={any ? 'gold' : 'dark'} labelledBy={titleId} className={className}>
      <TileTitle id={titleId}>Erros</TileTitle>
      <DataState query={errors} loading="Carregando os erros…">
        {(data) =>
          data.groups.length === 0 ? (
            <p role="status" className="text-sm">
              Nenhum erro 5xx no período.
            </p>
          ) : (
            <div className="flex min-h-0 flex-col gap-2.5 md:scroll-inside">
              <ul aria-label="Erros agrupados" className="flex flex-col gap-1.5">
                {data.groups.map((group) => (
                  <li key={`${group.errorClass} ${group.frames} ${group.method} ${group.route}`}>
                    <Group group={group} />
                  </li>
                ))}
              </ul>
              <details className="text-sm">
                <summary className="min-h-11 cursor-pointer content-center font-semibold">
                  Últimas ocorrências ({formatCount(data.recent.length)})
                </summary>
                <ul aria-label="Últimas ocorrências" className="flex flex-col gap-1">
                  {data.recent.map((occurrence) => (
                    <li key={`${occurrence.requestId} ${occurrence.at}`}>
                      <Occurrence occurrence={occurrence} />
                    </li>
                  ))}
                </ul>
              </details>
            </div>
          )
        }
      </DataState>
    </Tile>
  );
}

function Group({ group }: { readonly group: ErrorGroup }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-[1.375rem] bg-tile-dark/14 px-4 py-2">
      <p className="flex items-baseline justify-between gap-2">
        <span className="font-semibold break-all">{group.errorClass === '' ? 'Resposta 5xx sem exceção' : group.errorClass}</span>
        <span className="text-sm whitespace-nowrap tabular-nums">{group.count === 1 ? '1 vez' : `${formatCount(group.count)} vezes`}</span>
      </p>
      <p className="text-sm">
        <span className="font-mono break-all">
          {group.method} {group.route}
        </span>{' '}
        · última em {formatDataInstant(group.lastSeenAt)}
      </p>
      {group.frames !== '' && <p className="font-mono text-xs break-all">{group.frames}</p>}
    </div>
  );
}

function Occurrence({ occurrence }: { readonly occurrence: ErrorOccurrence }) {
  return (
    <p>
      {formatDataInstant(occurrence.at)} · {occurrence.status} ·{' '}
      <span className="font-mono break-all">
        {occurrence.method} {occurrence.route}
      </span>
      {occurrence.errorClass === '' ? '' : ` · ${occurrence.errorClass}`} · id{' '}
      <span className="font-mono break-all select-all">{occurrence.requestId}</span>
      {occurrence.version === '' ? '' : ` · versão ${occurrence.version.slice(0, 8)}`}
    </p>
  );
}
