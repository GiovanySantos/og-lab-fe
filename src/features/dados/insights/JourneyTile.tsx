import { useId } from 'react';

import { Tile, TileTitle } from '../../../components/Tile';
import type { useJourneyInsights } from '../api/dataApi';
import type { InsightRange } from '../api/insightsContract';
import { DataState } from '../DataState';
import { formatCount, formatShare } from '../dataFormat';
import { formatHours, insightRangeLabels, journeyStepLabels } from '../insightsFormat';
import { RankList } from './RankList';

interface JourneyTileProps {
  readonly journey: ReturnType<typeof useJourneyInsights>;
  readonly range: InsightRange;
  readonly className?: string;
}

/**
 * «Jornada»: of the accounts created in the period, how many reached each milestone, in the
 * order a member usually does. Hidden below five new accounts, so nobody can be told apart.
 */
export function JourneyTile({ journey, range, className = '' }: JourneyTileProps) {
  const titleId = useId();

  return (
    <Tile tone="green" labelledBy={titleId} className={className}>
      <TileTitle id={titleId}>Jornada</TileTitle>
      <DataState query={journey} loading="Carregando a jornada…">
        {(data) => (
          <div className="flex min-h-0 flex-col gap-2.5">
            <p className="text-sm">
              {data.accounts === 1 ? '1 conta nova' : `${formatCount(data.accounts)} contas novas`} {insightRangeLabels[range].long}.
            </p>
            {data.steps.length === 0 ? (
              <p role="status" className="text-sm">
                Com menos de 5 contas novas, a jornada fica oculta para que ninguém seja identificado.
              </p>
            ) : (
              <>
                <RankList
                  label="Marcos da jornada"
                  max={data.accounts}
                  items={data.steps.map((step) => ({
                    key: step.id,
                    label: journeyStepLabels[step.id],
                    value: step.accounts,
                    text: `${formatCount(step.accounts)} · ${formatShare(step.accounts, data.accounts)}`,
                  }))}
                />
                <p className="text-sm">
                  {data.medianHoursToFirstSignIn === null
                    ? 'Nenhuma conta nova entrou ainda.'
                    : `Do cadastro ao primeiro login: mediana de ${formatHours(data.medianHoursToFirstSignIn)}.`}
                </p>
              </>
            )}
          </div>
        )}
      </DataState>
    </Tile>
  );
}
