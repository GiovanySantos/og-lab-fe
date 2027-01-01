import type { AcademyVideoSpace } from '../api/dataContract';
import { formatBytes, formatCount, formatDecimal, formatShare, videoSpaceSentence } from '../dataFormat';

interface VideoSpaceMeterProps {
  /** Unique on the page, such as «Espaço dos vídeos: Produção». */
  readonly label: string;
  readonly video: AcademyVideoSpace;
}

/**
 * The recorded lessons' videos against their ceiling (data v1, `academy.video`): used bytes as one
 * bar in `currentColor` at 80 % on the 15 % track, so it reads on the dark tile and on gold alike,
 * as `PersonHoursMeter` does, then the hours of lesson and the ready videos it holds. The bar is
 * one image named with its numbers; the same numbers are the text around it.
 */
export function VideoSpaceMeter({ label, video }: VideoSpaceMeterProps) {
  const share = video.ceilingBytes === 0 ? 100 : Math.min(100, (video.usedBytes / video.ceilingBytes) * 100);
  const sentence = videoSpaceSentence(video);

  return (
    <div className="flex flex-col gap-1">
      <p className="flex flex-wrap justify-between gap-x-2 text-sm">
        <span className="font-semibold">Vídeos das aulas gravadas</span>
        <span className="tabular-nums">
          {formatBytes(video.usedBytes)} de {formatBytes(video.ceilingBytes)} ({formatShare(video.usedBytes, video.ceilingBytes)})
        </span>
      </p>
      <div
        role="img"
        aria-label={`${label}: ${formatBytes(video.usedBytes)} usados de ${formatBytes(video.ceilingBytes)}`}
        className="flex h-2.5 w-full overflow-hidden rounded-full border border-transparent bg-current/15"
      >
        <div className="h-full bg-current/80 forced-colors:bg-[CanvasText]" style={{ width: `${String(share)}%` }} />
      </div>
      <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-sm tabular-nums">
        <span>{formatDecimal(video.storedHours)} h de aula guardadas</span>
        <span>{video.readyVideos === 1 ? '1 vídeo' : `${formatCount(video.readyVideos)} vídeos`}</span>
      </p>
      {sentence !== null && <p className="text-sm font-semibold">{sentence}</p>}
    </div>
  );
}
