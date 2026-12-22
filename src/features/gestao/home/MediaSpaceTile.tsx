import { useId, useRef } from 'react';

import { Button } from '../../../components/Button';
import { ProgressBar } from '../../../components/ProgressBar';
import { ErrorMessage } from '../../../components/QueryStates';
import { ReservedCopies } from '../../../components/ReservedMessage';
import { Tile, TileTitle } from '../../../components/Tile';
import type { useMediaSpace } from '../../media/api/mediaApi';
import { type SpaceState, isMediaRefusal } from '../../media/api/mediaContract';
import { noStaffAccessMessage } from '../api/adminErrors';
import { readFailed } from '../api/adminApi';
import { ReadFailure } from '../ReadFailure';
import { envLabel, spaceChips, spacePercent, stateSentence, stateSentences, usageLine } from './mediaSpaceText';

interface MediaSpaceTileProps {
  readonly space: ReturnType<typeof useMediaSpace>;
  /** Opens «Espaço de imagens e vídeos». */
  readonly onReview: () => void;
  readonly className?: string;
}

const chipFills: Readonly<Record<SpaceState, string>> = {
  open: 'bg-plant-black/45',
  warning: 'bg-tile-dark/15',
  paused: 'bg-alert-surface text-off-white',
};

const chipText = 'text-sm font-bold whitespace-nowrap';

/**
 * «Imagens e vídeos» (media v1, reading 8): the space the environment's images take against its
 * ceiling, a chip with the state, «Revisar ›», which opens the decision, a bar and a line with
 * the numbers and what the state means. Gold near the limit and while paused, the dark tile
 * otherwise. The chip and the line keep the room of their longest text, so a decision that
 * changes the state never resizes the tile.
 */
export function MediaSpaceTile({ space, onReview, className = '' }: MediaSpaceTileProps) {
  const titleId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const failed = readFailed(space);
  const data = space.data;
  const gold = data !== undefined && data.state !== 'open';

  return (
    <Tile tone={gold ? 'gold' : 'dark'} labelledBy={titleId} className={className}>
      <div className="flex min-h-11 flex-wrap items-center gap-2.5">
        <TileTitle id={titleId} titleRef={headingRef}>
          Imagens e vídeos
        </TileTitle>
        {data !== undefined && (
          <span
            className={`inline-grid h-7 flex-none items-center rounded-full border border-transparent px-2.5 ${chipFills[data.state]}`}
          >
            <ReservedCopies messages={Object.values(spaceChips)} className={chipText} />
            <span className={`col-start-1 row-start-1 justify-self-center ${chipText}`}>{spaceChips[data.state]}</span>
          </span>
        )}
        {/* Kept one button tall while the space loads, so nothing moves when it appears. */}
        <div className="ml-auto min-h-11.5">
          {data !== undefined && (
            <Button variant={gold ? 'on-gold' : 'secondary'} onClick={onReview} className="gap-1.5">
              Revisar <span aria-hidden="true">›</span>
            </Button>
          )}
        </div>
      </div>
      {data === undefined && !failed && (
        <p role="status" className="text-sm">
          Carregando o espaço de imagens e vídeos…
        </p>
      )}
      {failed &&
        (isMediaRefusal(space.error, 'forbidden') ? (
          <ErrorMessage>{noStaffAccessMessage}</ErrorMessage>
        ) : (
          <ReadFailure
            key={space.errorUpdatedAt}
            error={space.error}
            message="Não foi possível carregar o espaço de imagens e vídeos."
            focusRef={headingRef}
            onRetry={() => void space.refetch()}
          />
        ))}
      {data !== undefined && (
        <>
          <ProgressBar label={`Espaço usado: ${envLabel(data.env)}`} percent={Math.min(100, spacePercent(data))} />
          <div className="grid">
            {/* Semibold copies: never shorter than the line, whose first part is semibold. */}
            <ReservedCopies
              messages={stateSentences(data).map((sentence) => `${usageLine(data)}. ${sentence}`)}
              className="text-sm font-semibold"
            />
            <p className="col-start-1 row-start-1 text-sm">
              <span className="font-semibold">{usageLine(data)}.</span> {stateSentence(data)}
            </p>
          </div>
        </>
      )}
    </Tile>
  );
}
