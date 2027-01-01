import { useId } from 'react';

import { Tile, TileTitle } from '../../../components/Tile';
import type { AppEnvironment } from '../../../lib/appEnvironment';
import { useAcademyUsage } from '../../dados/api/dataApi';
import {
  type AcademyUsage,
  academyNeedsAttention,
  academyVideoNeedsAttention,
  committedPersonHours,
} from '../../dados/api/dataContract';
import { DataState } from '../../dados/DataState';
import { academyCapSentence, formatMonth } from '../../dados/dataFormat';
import { PersonHoursMeter } from '../../dados/saude/PersonHoursMeter';
import { VideoSpaceMeter } from '../../dados/saude/VideoSpaceMeter';

interface UsageTileProps {
  /** The environment the app runs in (`appEnvironmentOf`): its own database's classes. */
  readonly env: AppEnvironment;
  readonly className?: string;
}

const envNames: Readonly<Record<AppEnvironment, string>> = { prod: 'Produção', beta: 'Beta' };

/** The chip's words: the person-hours' cap first, then the videos' ceiling; `null` while neither is near. */
function usageChip(usage: AcademyUsage): string | null {
  if (committedPersonHours(usage) > usage.personHours.cap) {
    return 'Acima do teto';
  }
  if (academyNeedsAttention(usage)) {
    return 'Perto do teto';
  }
  if (usage.video.usedBytes >= usage.video.ceilingBytes) {
    return 'Vídeos no teto';
  }
  return academyVideoNeedsAttention(usage.video) ? 'Vídeos perto do teto' : null;
}

/**
 * «Uso da Academia», the usage slot of «Gestão › Academia» (the Academia's shared contract,
 * section 6): the app's own environment's person-hours of the month, used and scheduled against
 * the cap, and the recorded lessons' videos against their ceiling, read from «Dados»'
 * `GET /admin/data/health/academy` (data v1, `academy`), the same answer «Saúde» shows. Gold like
 * every live tile of the Academia; near or past either limit a `tile-dark` chip says so.
 */
export function UsageTile({ env, className = '' }: UsageTileProps) {
  const titleId = useId();
  const academy = useAcademyUsage(env);
  const chip = academy.data === undefined ? null : usageChip(academy.data);

  return (
    <Tile tone="gold" labelledBy={titleId} className={className}>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <TileTitle id={titleId}>Uso da Academia</TileTitle>
        {chip !== null && (
          <span className="inline-flex h-7 items-center rounded-full border border-transparent bg-tile-dark/15 px-2.5 text-sm font-semibold">
            {chip}
          </span>
        )}
      </div>
      <DataState query={academy} loading="Carregando o uso da Academia…">
        {(data) => {
          const sentence = academyCapSentence(data);

          return (
            <div className="flex min-h-0 flex-col gap-2.5 md:scroll-inside">
              <p className="text-sm">
                {envNames[data.env]} · {formatMonth(data.month)}
              </p>
              <ul aria-label="Uso da Academia" className="flex flex-col gap-2.5">
                <li className="flex flex-col gap-1">
                  <PersonHoursMeter label="Pessoas-hora do mês" hours={data.personHours} />
                  {sentence !== null && <p className="text-sm font-semibold">{sentence}</p>}
                </li>
                <li>
                  <VideoSpaceMeter label="Espaço dos vídeos" video={data.video} />
                </li>
              </ul>
            </div>
          );
        }}
      </DataState>
    </Tile>
  );
}
