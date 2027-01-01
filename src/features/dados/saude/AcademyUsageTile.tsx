import { useId } from 'react';

import { Tile, TileTitle } from '../../../components/Tile';
import type { useAcademyUsage } from '../api/dataApi';
import { academyNeedsAttention } from '../api/dataContract';
import { DataState } from '../DataState';
import { academyCapSentence, formatDecimal, formatGigabytes } from '../dataFormat';
import { PersonHoursMeter } from './PersonHoursMeter';

interface AcademyUsageTileProps {
  readonly academy: ReturnType<typeof useAcademyUsage>;
  readonly className?: string;
}

/**
 * «Academia ao vivo» (data v1, `academy`): the environment's person-hours of the month, used and
 * scheduled against the cap, then the GB the Academia's Realtime app sent per person-hour, the
 * measure beside the plan's estimate. Dark, gold from 80 % of the cap and past it.
 */
export function AcademyUsageTile({ academy, className = '' }: AcademyUsageTileProps) {
  const titleId = useId();
  const warning = academy.data !== undefined && academyNeedsAttention(academy.data);

  return (
    <Tile tone={warning ? 'gold' : 'dark'} labelledBy={titleId} className={className}>
      <TileTitle id={titleId}>Academia ao vivo</TileTitle>
      <DataState query={academy} loading="Carregando as aulas ao vivo da Academia…">
        {(data) => {
          const sentence = academyCapSentence(data);
          const estimate = formatDecimal(data.estimatedGbPerPersonHour);

          return (
            <div className="flex min-h-0 flex-col gap-2.5 md:scroll-inside">
              <PersonHoursMeter label={`Pessoas-hora do mês: ${data.env === 'prod' ? 'Produção' : 'Beta'}`} hours={data.personHours} />
              {sentence !== null && <p className="text-sm font-semibold">{sentence}</p>}
              <p className="text-sm">
                <span className="font-semibold">GB por pessoa-hora:</span>{' '}
                {data.gbPerPersonHour === null
                  ? `sem medição ainda, estimativa ${estimate}`
                  : `medido ${formatDecimal(data.gbPerPersonHour)}, estimativa ${estimate}`}
              </p>
              <p className="text-sm">
                {data.egressBytes === null
                  ? 'Realtime da Academia ainda não configurado.'
                  : `Realtime da Academia: ${formatGigabytes(data.egressBytes)} no mês, nos dois ambientes.`}
              </p>
            </div>
          );
        }}
      </DataState>
    </Tile>
  );
}
