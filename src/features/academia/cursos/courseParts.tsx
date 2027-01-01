import type { ReactNode } from 'react';
import { Link } from 'react-router';

import type { LessonRow } from '../api/recordedCoursesContract';
import { cursosPaths } from './cursosPaths';
import { lessonStateText } from './courseText';

const iconPaths = {
  back: 'M15 6l-6 6 6 6',
  play: 'M8 5v14l11-7z',
  book: 'M2 5h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H2zM22 5h-7a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h8z',
  check: 'M5 12l5 5L20 7',
  lock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4',
  leaf: 'M5 19C5 10 11 4 20 4c0 9-6 15-15 15zM5 19l8-8',
  alert: 'M12 4 2.5 20h19zM12 10v4M12 17h.01',
} as const;

export type CourseIconName = keyof typeof iconPaths;

/** The mockups' line icons, decorative: the text next to them carries the meaning. */
export function CourseIcon({ name, size = 20, strokeWidth = 1.8 }: { readonly name: CourseIconName; readonly size?: number; readonly strokeWidth?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={name === 'play' ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="flex-none"
    >
      <path d={iconPaths[name]} />
    </svg>
  );
}

/** The way back, at a tile's top: a text link with a chevron, 44 px tall. */
export function TileBackLink({ to, label }: { readonly to: string; readonly label: string }) {
  return (
    <Link
      to={to}
      className="inline-flex min-h-11 flex-none items-center gap-1 self-start rounded-sm font-semibold text-success-green hover:underline"
    >
      <CourseIcon name="back" size={18} />
      {label}
    </Link>
  );
}

/** A static chip on a tile: 26 px, `plant-black` at 40 %. */
export function Chip({ children }: { readonly children: ReactNode }) {
  return (
    <span className="inline-flex min-h-6.5 items-center gap-1 rounded-full border border-transparent bg-plant-black/40 px-2.5 text-xs font-semibold">
      {children}
    </span>
  );
}

/**
 * A mosaic progress bar: an 8 px `plant-black` track with a fill, no outline (filled, never
 * outlined); forced colours draw the track's edge and the fill in `Highlight`.
 */
export function MosaicProgress({ label, percent, fill = 'green' }: { readonly label: string; readonly percent: number; readonly fill?: 'green' | 'white' }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className="h-2 w-full min-w-0 flex-none overflow-hidden rounded-full border border-transparent bg-plant-black/35"
    >
      <div
        className={`h-full rounded-full ${fill === 'green' ? 'bg-success-green' : 'bg-off-white'} forced-colors:bg-[color:Highlight] forced-colors:forced-color-adjust-none`}
        style={{ width: `${String(percent)}%` }}
      />
    </div>
  );
}

/** A group's small caps title inside a list tile: «Módulo 2 · Manejo», with an optional chip. */
export function GroupHeading({ id, children, chip }: { readonly id: string; readonly children: string; readonly chip?: ReactNode }) {
  return (
    <div className="mt-1 flex items-center justify-between gap-2">
      <h3 id={id} className="text-xs font-bold tracking-[0.08em] uppercase">
        {children}
      </h3>
      {chip}
    </div>
  );
}

function LessonMark({ row, current }: { readonly row: LessonRow; readonly current: boolean }) {
  if (row.locked) {
    return (
      <span className="flex w-6.5 flex-none justify-center">
        <CourseIcon name="lock" size={18} />
      </span>
    );
  }
  if (row.completed) {
    return (
      <span aria-hidden="true" className="flex size-6.5 flex-none items-center justify-center rounded-full bg-off-white text-tile-deep-green">
        <CourseIcon name="check" size={16} strokeWidth={2.6} />
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`flex size-6.5 flex-none items-center justify-center rounded-full border-2 ${current ? 'border-off-white' : 'border-off-white/60'}`}
    >
      {current && <span className="size-2.5 rounded-full bg-off-white" />}
    </span>
  );
}

interface LessonRowItemProps {
  readonly row: LessonRow;
  /** The note at the row's end: its length, where the reader stopped, why it is closed. */
  readonly note: string;
  /** The row told apart by its fill: the lesson open (`page`) or the one «Continuar» opens (`step`). */
  readonly current?: 'page' | 'step' | undefined;
}

/**
 * A lesson in a list: a 50 px pill with its mark, number, title and note. An open lesson is a
 * link to its page; a locked one is plain text, dimmed, never a link.
 */
export function LessonRowItem({ row, note, current }: LessonRowItemProps) {
  const isCurrent = current !== undefined;
  const classes = `flex min-h-12.5 items-center gap-3 rounded-[1.375rem] border py-1 pr-4 pl-3 ${
    isCurrent ? 'border-transparent bg-off-white/14 forced-colors:border-[Highlight]' : 'border-transparent bg-plant-black/28'
  }`;
  const hover = isCurrent ? '' : 'hover:bg-off-white/10';
  const body = (
    <>
      <LessonMark row={row} current={isCurrent} />
      <span className={`min-w-0 flex-1 wrap-break-word ${isCurrent ? 'font-semibold' : 'font-medium'}`}>
        <span className="text-off-white/85">{row.number}</span> {row.title}
        <span className="sr-only">{lessonStateText(row, current === 'page')}</span>
      </span>{' '}
      <span className="max-w-[45%] flex-none text-right text-[0.8125rem] text-off-white/85">{note}</span>
    </>
  );

  return (
    <li>
      {row.locked ? (
        <div className={`${classes} opacity-72`}>{body}</div>
      ) : (
        <Link to={cursosPaths.lesson(row.id)} aria-current={current} className={`${classes} ${hover}`}>
          {body}
        </Link>
      )}
    </li>
  );
}
