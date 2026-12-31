import { useId } from 'react';

import { ProgressBar } from '../../../components/ProgressBar';
import { Tile, TileTitle } from '../../../components/Tile';
import type { useVoiceUsage } from '../api/dataApi';
import { type VoiceAppUsage, voiceNeedsAttention } from '../api/dataContract';
import { DataState } from '../DataState';
import { formatCount, formatDataInstant, formatDollars, formatGigabytes, formatShare } from '../dataFormat';

interface VoiceTileProps {
  readonly voice: ReturnType<typeof useVoiceUsage>;
  readonly className?: string;
}

/**
 * «Canais e aulas ao vivo» (docs/specs/voice.md, «Dados» › «Saúde»): the month's Realtime traffic
 * of «Canais» and of the Academia's live classes together against the shared free 1,000 GB, each
 * app on its own line, «Canais»' rooms now and the month's forecast. Gold from 80 % of the free
 * tier or when the forecast passes it, both on the total (data v1, `voice`).
 */
export function VoiceTile({ voice, className = '' }: VoiceTileProps) {
  const titleId = useId();
  const warning = voice.data !== undefined && voiceNeedsAttention(voice.data);

  return (
    <Tile tone={warning ? 'gold' : 'dark'} labelledBy={titleId} className={className}>
      <TileTitle id={titleId}>Canais e aulas ao vivo</TileTitle>
      <DataState query={voice} loading="Carregando os canais e as aulas ao vivo…">
        {(data) => {
          const { used, limit } = data.total.egressBytes;
          const percent = limit === 0 ? 100 : Math.min(100, Math.round((used / limit) * 100));
          const over = data.total.forecastBytes > limit;

          return (
            <div className="flex min-h-0 flex-col gap-2.5 md:scroll-inside">
              <div className="flex flex-col gap-1">
                <p className="flex flex-wrap justify-between gap-x-2 text-sm">
                  <span className="font-semibold">Faixa grátis do mês</span>
                  <span className="tabular-nums">{formatShare(used, limit)}</span>
                </p>
                <ProgressBar label="Faixa grátis do mês" percent={percent} />
                <p className="text-sm tabular-nums">
                  {formatGigabytes(used)} de {formatGigabytes(limit)} grátis no mês, somando os dois
                </p>
              </div>
              <ul aria-label="Uso por app" className="flex flex-col gap-1 text-sm">
                <AppLine name="Canais" app={{ egressBytes: data.egressBytes.used, forecastBytes: data.forecastBytes }} />
                <AppLine name="Academia" app={data.academy} />
              </ul>
              <p className="text-sm">
                Agora nos Canais: {formatCount(data.rooms.open)} {data.rooms.open === 1 ? 'sala' : 'salas'},{' '}
                {formatCount(data.rooms.people)} {data.rooms.people === 1 ? 'pessoa' : 'pessoas'},{' '}
                {formatCount(data.rooms.micsOn)} {data.rooms.micsOn === 1 ? 'microfone ligado' : 'microfones ligados'}.
              </p>
              <p className="text-sm">
                {over
                  ? `Previsão do mês: uns ${formatGigabytes(data.total.forecastBytes)}, cerca de ${formatDollars(data.costUsd.forecast)} acima da faixa grátis.`
                  : `Previsão do mês: uns ${formatGigabytes(data.total.forecastBytes)}, dentro da faixa grátis.`}
              </p>
              {data.costUsd.month > 0 && (
                <p className="text-sm font-semibold">
                  Custo no mês: {formatDollars(data.costUsd.month)} até agora; previsão de {formatDollars(data.costUsd.forecast)}.
                </p>
              )}
              <p className="text-sm">A faixa grátis volta a zero em {formatDataInstant(data.resetsAt)}.</p>
            </div>
          );
        }}
      </DataState>
    </Tile>
  );
}

/** One Realtime app's month on one line, as «Plano gratuito hoje» lists its Workers. */
function AppLine({ name, app }: { readonly name: string; readonly app: VoiceAppUsage | null }) {
  return (
    <li className="flex flex-wrap justify-between gap-x-2">
      <span className="font-semibold">{name}</span>
      <span className="tabular-nums">
        {app === null
          ? 'ainda não configurada'
          : `${formatGigabytes(app.egressBytes)} · previsão ${formatGigabytes(app.forecastBytes)}`}
      </span>
    </li>
  );
}
