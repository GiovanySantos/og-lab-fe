import { useId } from 'react';

import { Tile, TileTitle } from '../../../components/Tile';
import type { AppEnvironment } from '../../../lib/appEnvironment';
import { useAcademyUsage } from '../../dados/api/dataApi';
import { academyNeedsAttention, committedPersonHours } from '../../dados/api/dataContract';
import { DataState } from '../../dados/DataState';
import { academyCapSentence, formatMonth } from '../../dados/dataFormat';
import { PersonHoursMeter } from '../../dados/saude/PersonHoursMeter';

interface UsageTileProps {
  /** The environment the app runs in (`appEnvironmentOf`): its own database's classes. */
  readonly env: AppEnvironment;
  readonly className?: string;
}

const envNames: Readonly<Record<AppEnvironment, string>> = { prod: 'Produção', beta: 'Beta' };

/**
 * «Aulas ao vivo no mês», the usage slot of «Gestão › Academia» (the Academia's shared contract,
 * section 6): the app's own environment's person-hours of the month, used and scheduled against
 * the cap, read from «Dados»' `GET /admin/data/health/academy` (data v1, `academy`), the same
 * answer «Saúde» shows. Gold like every live tile of the Academia; near or past the cap a
 * `tile-dark` chip says so. The stored video bytes will join it as a second meter in the list.
 */
export function UsageTile({ env, className = '' }: UsageTileProps) {
  const titleId = useId();
  const academy = useAcademyUsage(env);

  return (
    <Tile tone="gold" labelledBy={titleId} className={className}>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <TileTitle id={titleId}>Aulas ao vivo no mês</TileTitle>
        {academy.data !== undefined && academyNeedsAttention(academy.data) && (
          <span className="inline-flex h-7 items-center rounded-full border border-transparent bg-tile-dark/15 px-2.5 text-sm font-semibold">
            {committedPersonHours(academy.data) > academy.data.personHours.cap
              ? 'Acima do teto'
              : 'Perto do teto'}
          </span>
        )}
      </div>
      <DataState query={academy} loading="Carregando as aulas ao vivo do mês…">
        {(data) => {
          const sentence = academyCapSentence(data);

          return (
            <div className="flex min-h-0 flex-col gap-2.5 md:scroll-inside">
              <p className="text-sm">
                {envNames[data.env]} · {formatMonth(data.month)}
              </p>
              <ul aria-label="Uso da Academia" className="flex flex-col gap-2.5">
                <li>
                  <PersonHoursMeter label="Pessoas-hora do mês" hours={data.personHours} />
                </li>
              </ul>
              {sentence !== null && <p className="text-sm font-semibold">{sentence}</p>}
            </div>
          );
        }}
      </DataState>
    </Tile>
  );
}
