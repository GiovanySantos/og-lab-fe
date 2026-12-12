import { useId } from 'react';

import { Tile, TileTitle } from '../../../components/Tile';
import type { useModerationInsights } from '../api/dataApi';
import { DataState } from '../DataState';
import { formatCount, formatDecimal } from '../dataFormat';
import { formatHours, staffActionLabel } from '../insightsFormat';

interface ModerationTileProps {
  readonly moderation: ReturnType<typeof useModerationInsights>;
  readonly className?: string;
}

/**
 * «Moderação»: the period's reports against the messages written, how long they took to
 * resolve and how they ended, the reports still open and the team's own work. Gold while any
 * report is open, so it is seen first, like «Denúncias».
 */
export function ModerationTile({ moderation, className = '' }: ModerationTileProps) {
  const titleId = useId();
  const open = moderation.data !== undefined && moderation.data.open > 0;

  return (
    <Tile tone={open ? 'gold' : 'dark'} labelledBy={titleId} className={className}>
      <TileTitle id={titleId}>Moderação</TileTitle>
      <DataState query={moderation} loading="Carregando a moderação…">
        {(data) => (
          <div className="flex min-h-0 flex-col gap-1.5 text-sm">
            <p>
              <span className="font-semibold">{data.open === 1 ? '1 denúncia aberta' : `${formatCount(data.open)} denúncias abertas`}</span>{' '}
              agora.
            </p>
            <p>
              {formatCount(data.reports)} denúncias sobre {formatCount(data.reportedMessages)} mensagens
              {data.messages === 0 ? '' : ` (${formatDecimal((data.reports / data.messages) * 1000)} por mil mensagens)`}.
            </p>
            <p>
              {data.medianHoursToResolve === null
                ? 'Nenhuma denúncia resolvida no período.'
                : `Tempo até resolver: mediana de ${formatHours(data.medianHoursToResolve)}.`}
            </p>
            <p>
              Desfechos: {formatCount(data.outcomes.ignored)} {data.outcomes.ignored === 1 ? 'ignorada' : 'ignoradas'},{' '}
              {formatCount(data.outcomes.messageDeleted)} {data.outcomes.messageDeleted === 1 ? 'mensagem excluída' : 'mensagens excluídas'} e{' '}
              {formatCount(data.outcomes.authorSuspended)} {data.outcomes.authorSuspended === 1 ? 'suspensão' : 'suspensões'}. Autores
              reincidentes: {formatCount(data.repeatAuthors)}.
            </p>
            <p>Avisos publicados: {formatCount(data.notices)}.</p>
            <h3 className="font-semibold">Ações da equipe</h3>
            {data.staffActions.length === 0 ? (
              <p>Nenhuma no período.</p>
            ) : (
              <ul aria-label="Ações da equipe" className="flex flex-col gap-0.5">
                {data.staffActions.map((item) => (
                  <li key={item.action} className="flex justify-between gap-2">
                    <span>{staffActionLabel(item.action)}</span>
                    <span className="tabular-nums">{formatCount(item.count)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </DataState>
    </Tile>
  );
}
