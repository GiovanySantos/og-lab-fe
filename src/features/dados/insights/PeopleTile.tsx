import { useId } from 'react';

import { Tile, TileTitle } from '../../../components/Tile';
import type { useDiaryInsights } from '../api/dataApi';
import { DataState } from '../DataState';
import { formatCount } from '../dataFormat';
import { formatNickname } from '../insightsFormat';
import { RankList } from './RankList';

interface PeopleTileProps {
  readonly diaries: ReturnType<typeof useDiaryInsights>;
  readonly className?: string;
}

/**
 * «Destaques»: who wrote the most in the period and the diaries read by most people other than
 * their owner. People appear by @apelido alone (owner, 2026-12-12), never by name.
 */
export function PeopleTile({ diaries, className = '' }: PeopleTileProps) {
  const titleId = useId();

  return (
    <Tile tone="dark" labelledBy={titleId} className={className}>
      <TileTitle id={titleId}>Destaques</TileTitle>
      <DataState query={diaries} loading="Carregando os destaques…">
        {(data) => (
          <div className="flex min-h-0 flex-col gap-2.5">
            <h3 className="text-sm font-semibold">Quem mais escreve</h3>
            {data.topWriters.length === 0 ? (
              <p className="text-sm">Ninguém escreveu no período.</p>
            ) : (
              <RankList
                label="Quem mais escreve"
                items={data.topWriters.map((writer, index) => ({
                  key: `${String(index)} ${writer.nickname ?? ''}`,
                  label: formatNickname(writer.nickname),
                  value: writer.messages,
                  text: writer.messages === 1 ? '1 mensagem' : `${formatCount(writer.messages)} mensagens`,
                }))}
              />
            )}
            <h3 className="text-sm font-semibold">Diários mais lidos</h3>
            {data.mostRead.length === 0 ? (
              <p className="text-sm">Nenhum diário lido por outras pessoas ainda.</p>
            ) : (
              <RankList
                label="Diários mais lidos"
                items={data.mostRead.map((diary, index) => ({
                  key: `${String(index)} ${diary.title}`,
                  label: diary.title,
                  detail: diary.ownerNickname === null ? 'de alguém sem @apelido' : `de @${diary.ownerNickname}`,
                  value: diary.readers,
                  text: diary.readers === 1 ? '1 leitor' : `${formatCount(diary.readers)} leitores`,
                }))}
              />
            )}
          </div>
        )}
      </DataState>
    </Tile>
  );
}
