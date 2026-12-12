import { useId } from 'react';

import { Tile, TileTitle } from '../../../components/Tile';
import type { useDiaryInsights } from '../api/dataApi';
import { DataState } from '../DataState';
import { formatCount } from '../dataFormat';
import { RankList } from './RankList';

interface StrainsTileProps {
  readonly diaries: ReturnType<typeof useDiaryInsights>;
  readonly className?: string;
}

/** «Genéticas»: how many different strains the diaries carry, and the ten in most diaries. */
export function StrainsTile({ diaries, className = '' }: StrainsTileProps) {
  const titleId = useId();

  return (
    <Tile tone="green" labelledBy={titleId} className={className}>
      <TileTitle id={titleId}>Genéticas</TileTitle>
      <DataState query={diaries} loading="Carregando as genéticas…">
        {(data) =>
          data.strains.top.length === 0 ? (
            <p role="status" className="text-sm">
              Nenhuma genética nos diários ainda.
            </p>
          ) : (
            <div className="flex min-h-0 flex-col gap-2.5">
              <p className="text-sm">{formatCount(data.strains.distinct)} genéticas diferentes nos diários.</p>
              <RankList
                label="Genéticas mais levadas"
                items={data.strains.top.map((strain) => ({
                  key: strain.name,
                  label: strain.name,
                  value: strain.diaries,
                  text: strain.diaries === 1 ? '1 diário' : `${formatCount(strain.diaries)} diários`,
                }))}
              />
            </div>
          )
        }
      </DataState>
    </Tile>
  );
}
