/** A part of the video that was played, in seconds from its start. */
export interface Stretch {
  readonly from: number;
  readonly to: number;
}

/**
 * `stretches` with one more part played: in the video's order, never overlapping, parts that
 * touch joined. What is seen twice counts once, and what was jumped over is never in the list
 * (docs/specs/courses.md, «90 %»).
 */
export function addStretch(stretches: readonly Stretch[], from: number, to: number): readonly Stretch[] {
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) {
    return stretches;
  }

  const apart = stretches.filter((stretch) => stretch.to < from || stretch.from > to);
  const touched = stretches.filter((stretch) => stretch.to >= from && stretch.from <= to);
  const joined: Stretch = {
    from: Math.min(from, ...touched.map((stretch) => stretch.from)),
    to: Math.max(to, ...touched.map((stretch) => stretch.to)),
  };

  return [...apart, joined].sort((one, other) => one.from - other.from);
}

/** How many different seconds of the video the stretches cover. */
export function watchedSeconds(stretches: readonly Stretch[]): number {
  return stretches.reduce((total, { from, to }) => total + (to - from), 0);
}
