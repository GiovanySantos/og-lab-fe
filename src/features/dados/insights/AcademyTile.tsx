import { useId } from 'react';

import { Tile, TileTitle } from '../../../components/Tile';
import type { useAcademyInsights } from '../api/dataApi';
import { DataState } from '../DataState';
import { formatCount, formatDataInstant, formatShare } from '../dataFormat';
import { RankList } from './RankList';

interface AcademyTileProps {
  readonly academy: ReturnType<typeof useAcademyInsights>;
  readonly className?: string;
}

/** «Aulas ao vivo»: of the people each class was open to, how many joined; and the classes to come. */
export function AcademyTile({ academy, className = '' }: AcademyTileProps) {
  const titleId = useId();

  return (
    <Tile tone="deep-green" labelledBy={titleId} className={className}>
      <TileTitle id={titleId}>Aulas ao vivo</TileTitle>
      <DataState query={academy} loading="Carregando as aulas…">
        {(data) => (
          <div className="flex min-h-0 flex-col gap-2.5">
            <p className="text-sm">
              {data.upcoming === 1 ? '1 aula marcada' : `${formatCount(data.upcoming)} aulas marcadas`} para os próximos dias.
            </p>
            {data.classes.length === 0 ? (
              <p role="status" className="text-sm">
                Nenhuma aula ao vivo aconteceu no período.
              </p>
            ) : (
              <RankList
                label="Entradas por aula"
                max={100}
                items={data.classes.map((item) => ({
                  key: `${item.startsAt} ${item.title}`,
                  label: item.title,
                  detail: formatDataInstant(item.startsAt),
                  value: item.eligible === 0 ? 0 : (item.joined / item.eligible) * 100,
                  text: `${formatCount(item.joined)} de ${formatCount(item.eligible)} · ${formatShare(item.joined, item.eligible)}`,
                }))}
              />
            )}
          </div>
        )}
      </DataState>
    </Tile>
  );
}
