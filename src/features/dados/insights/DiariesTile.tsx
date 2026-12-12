import { useId } from 'react';

import { Tile, TileTitle } from '../../../components/Tile';
import type { useDiaryInsights } from '../api/dataApi';
import { BarChart } from '../BarChart';
import { DataState } from '../DataState';
import { formatCount, formatShare } from '../dataFormat';
import { dayLabel, periodDays } from '../insightsFormat';
import { Stat } from './Stat';

interface DiariesTileProps {
  readonly diaries: ReturnType<typeof useDiaryInsights>;
  readonly className?: string;
}

/**
 * «Diários»: the diaries alive and stalled, the period's messages and how much of them is
 * conversation in someone else's diary, then the messages per day (America/Sao_Paulo), every
 * day of the period drawn, the quiet ones empty.
 */
export function DiariesTile({ diaries, className = '' }: DiariesTileProps) {
  const titleId = useId();

  return (
    <Tile tone="dark" labelledBy={titleId} className={className}>
      <TileTitle id={titleId}>Diários</TileTitle>
      <DataState query={diaries} loading="Carregando os diários…">
        {(data) => {
          const byDay = new Map(data.perDay.map((entry) => [entry.day, entry.messages]));
          const bars = periodDays(data.generatedAt, data.range).map((day) => ({
            key: day,
            label: dayLabel(day),
            value: byDay.get(day) ?? 0,
          }));

          return (
            <div className="flex flex-col gap-2.5">
              <dl className="grid grid-cols-2 gap-2.5 lg:grid-cols-5">
                <Stat
                  name="Diários"
                  value={formatCount(data.diaries.total)}
                  note={`${formatCount(data.diaries.public)} públicos · ${formatCount(data.diaries.new)} novos`}
                />
                <Stat
                  name="Vivos"
                  value={formatCount(data.diaries.alive)}
                  note={`com atividade em 7 dias · ${formatCount(data.diaries.stalled)} parados há 30`}
                />
                <Stat
                  name="Mensagens"
                  value={formatCount(data.messages.inPeriod)}
                  note={`${formatCount(data.messages.total)} no total · ${formatCount(data.messages.edited)} editadas`}
                />
                <Stat
                  name="Conversa"
                  value={formatShare(data.messages.inOthersDiaries, data.messages.inPeriod)}
                  note="das mensagens em diários de outras pessoas"
                />
                <Stat
                  name="Quem escreveu"
                  value={formatCount(data.messages.writers)}
                  note={
                    data.messages.averageLength === null
                      ? `${formatCount(data.diaries.pinnedBy)} com diário fixado`
                      : `${formatCount(data.messages.averageLength)} caracteres por mensagem`
                  }
                />
              </dl>
              <BarChart caption="Mensagens por dia" unit="mensagens" bars={bars} barClass="bg-success-green" className="h-44" />
            </div>
          );
        }}
      </DataState>
    </Tile>
  );
}
