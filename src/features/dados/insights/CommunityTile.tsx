import { useId } from 'react';

import { Tile, TileTitle } from '../../../components/Tile';
import type { useCommunityInsights } from '../api/dataApi';
import type { InsightRange } from '../api/insightsContract';
import { DataState } from '../DataState';
import { formatCount, formatDataInstant, formatShare } from '../dataFormat';
import { endReasonLabel, formatGroup, insightRangeLabels } from '../insightsFormat';
import { Stat } from './Stat';

interface CommunityTileProps {
  readonly community: ReturnType<typeof useCommunityInsights>;
  readonly range: InsightRange;
  readonly className?: string;
}

/**
 * «Comunidade»: who the members are and how they come back. Five numbers on cards, then the
 * levels, plans, pronouns and why sessions ended, as short lists; a group of fewer than five
 * active accounts reads «menos de 5».
 */
export function CommunityTile({ community, range, className = '' }: CommunityTileProps) {
  const titleId = useId();

  return (
    <Tile tone="deep-green" labelledBy={titleId} className={className}>
      <TileTitle id={titleId}>Comunidade</TileTitle>
      <DataState query={community} loading="Carregando a comunidade…">
        {(data) => (
          <div className="flex min-h-0 flex-col gap-2.5">
            <dl className="grid grid-cols-2 gap-2.5 lg:grid-cols-5">
              <Stat
                name="Membros ativos"
                value={formatCount(data.members.active)}
                note={`${formatCount(data.members.new)} novos ${insightRangeLabels[range].long} · ${formatCount(data.members.inactive)} inativos`}
              />
              <Stat
                name="Entraram no período"
                value={formatCount(data.signIns.members)}
                note={`${formatCount(data.signIns.sessions)} logins · ${formatShare(data.signIns.remembered, data.signIns.sessions)} com «Manter conectado»`}
              />
              <Stat
                name="Ativos em 7 dias"
                value={formatCount(data.signIns.lastSevenDays)}
                note={`${formatShare(data.signIns.lastSevenDays, data.members.active)} dos membros ativos`}
              />
              <Stat
                name="Com @apelido"
                value={formatShare(data.profiles.withNickname, data.members.active)}
                note={`${formatCount(data.profiles.withNickname)} membros ativos`}
              />
              {data.rules === null ? (
                <Stat name="Regras aceitas" value="—" note="Nenhuma versão publicada" />
              ) : (
                <Stat
                  name="Regras aceitas"
                  value={formatShare(data.rules.accepted, data.members.active)}
                  note={`Versão ${formatCount(data.rules.version)}, de ${formatDataInstant(data.rules.publishedAt).slice(0, 10)}`}
                />
              )}
            </dl>
            <div className="grid gap-2.5 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <Breakdown
                title="Níveis"
                rows={data.levels.map((level) => ({ key: level.id, label: level.name, value: formatGroup(level.members) }))}
              />
              <Breakdown
                title="Planos"
                rows={data.plans.map((plan) => ({ key: plan.id, label: plan.name, value: formatGroup(plan.members) }))}
              />
              <Breakdown
                title="Pronomes"
                rows={[
                  { key: 'ela', label: 'ela', value: formatGroup(data.profiles.pronouns.ela) },
                  { key: 'ele', label: 'ele', value: formatGroup(data.profiles.pronouns.ele) },
                  { key: 'elu', label: 'elu', value: formatGroup(data.profiles.pronouns.elu) },
                  { key: 'none', label: 'sem pronome', value: formatGroup(data.profiles.pronouns.none) },
                ]}
              />
              <Breakdown
                title="Sessões encerradas"
                empty="Nenhuma no período."
                rows={data.signIns.endReasons.map((item) => ({
                  key: item.reason,
                  label: endReasonLabel(item.reason),
                  value: formatCount(item.count),
                }))}
              />
            </div>
          </div>
        )}
      </DataState>
    </Tile>
  );
}

interface BreakdownProps {
  readonly title: string;
  readonly rows: readonly { readonly key: string; readonly label: string; readonly value: string }[];
  readonly empty?: string;
}

function Breakdown({ title, rows, empty = '' }: BreakdownProps) {
  const id = useId();

  return (
    <div className="flex flex-col gap-1 rounded-[1.375rem] bg-plant-black/25 px-4 py-2.5">
      <h3 id={id} className="font-semibold">
        {title}
      </h3>
      {rows.length === 0 ? (
        <p>{empty}</p>
      ) : (
        <ul aria-labelledby={id} className="flex flex-col gap-0.5">
          {rows.map((row) => (
            <li key={row.key} className="flex justify-between gap-2">
              <span>{row.label}</span>
              <span className="tabular-nums whitespace-nowrap">{row.value}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
