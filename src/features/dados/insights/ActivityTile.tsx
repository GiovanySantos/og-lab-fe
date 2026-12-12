import { useId } from 'react';

import { Tile, TileTitle } from '../../../components/Tile';
import type { useActivityInsights } from '../api/dataApi';
import { BarChart } from '../BarChart';
import { DataState } from '../DataState';
import { formatCount, formatShare } from '../dataFormat';
import { contentKindLabels, dayLabel, formatGroup } from '../insightsFormat';
import { Stat } from './Stat';

interface ActivityTileProps {
  readonly activity: ReturnType<typeof useActivityInsights>;
  readonly className?: string;
}

/**
 * «Membros ativos»: who opened the app today, in 7 and in 30 days, how many of the month's come
 * on an average day, the members at risk, then the active members per day of the period and the
 * views of each kind of content. An active day is the date alone, counted since the signal
 * started; a group of fewer than five reads «menos de 5».
 */
export function ActivityTile({ activity, className = '' }: ActivityTileProps) {
  const titleId = useId();

  return (
    <Tile tone="green" labelledBy={titleId} className={className}>
      <TileTitle id={titleId}>Membros ativos</TileTitle>
      <DataState query={activity} loading="Carregando os membros ativos…">
        {(data) => {
          const total = data.perDay.reduce((sum, entry) => sum + entry.members, 0);
          const average = data.perDay.length === 0 ? 0 : total / data.perDay.length;
          const bars = data.perDay.map((entry) => ({
            key: entry.day,
            label: dayLabel(entry.day),
            value: entry.members,
          }));
          const views = data.views.filter((item) => item.views > 0 || item.kind === 'diary' || item.kind === 'live_class');

          return (
            <div className="flex flex-col gap-2.5">
              <dl className="grid grid-cols-2 gap-2.5 lg:grid-cols-5">
                <Stat name="Hoje" value={formatCount(data.today)} note="abriram o app" />
                <Stat name="Em 7 dias" value={formatCount(data.lastSevenDays)} note="pessoas diferentes" />
                <Stat name="Em 30 dias" value={formatCount(data.lastThirtyDays)} note="pessoas diferentes" />
                <Stat
                  name="Frequência"
                  value={formatShare(Math.round(average), data.lastThirtyDays)}
                  note="dos ativos em 30 dias vêm num dia comum"
                />
                <Stat name="Em risco" value={formatGroup(data.atRisk)} note="vinham antes e sumiram há 14 dias" />
              </dl>
              <BarChart caption="Membros ativos por dia" unit="membros" bars={bars} barClass="bg-off-white" className="h-36" />
              <div className="flex flex-col gap-1 rounded-[1.375rem] bg-plant-black/25 px-4 py-2.5 text-sm">
                <h3 className="font-semibold">Conteúdo visto no período</h3>
                <ul aria-label="Conteúdo visto no período" className="grid gap-x-6 gap-y-0.5 sm:grid-cols-2">
                  {views.map((item) => (
                    <li key={item.kind} className="flex justify-between gap-2">
                      <span>{contentKindLabels[item.kind]}</span>
                      <span className="tabular-nums whitespace-nowrap">
                        {formatCount(item.views)} {item.views === 1 ? 'visita' : 'visitas'} · {formatGroup(item.members)} pessoas
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          );
        }}
      </DataState>
    </Tile>
  );
}
