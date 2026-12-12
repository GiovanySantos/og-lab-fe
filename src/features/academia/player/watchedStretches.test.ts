import { describe, expect, it } from 'vitest';

import { type Stretch, addStretch, watchedSeconds } from './watchedStretches';

function stretches(...pairs: readonly (readonly [number, number])[]): readonly Stretch[] {
  return pairs.reduce<readonly Stretch[]>((all, [from, to]) => addStretch(all, from, to), []);
}

describe('watched stretches', () => {
  it('joins stretches that touch, as the player reports them', () => {
    expect(stretches([0, 0.25], [0.25, 0.5], [0.5, 0.75])).toEqual([{ from: 0, to: 0.75 }]);
  });

  it('keeps apart what was jumped over', () => {
    expect(stretches([0, 10], [90, 95])).toEqual([
      { from: 0, to: 10 },
      { from: 90, to: 95 },
    ]);
  });

  it('counts a stretch seen twice once', () => {
    const seen = stretches([0, 10], [5, 12], [2, 4]);

    expect(seen).toEqual([{ from: 0, to: 12 }]);
    expect(watchedSeconds(seen)).toBe(12);
  });

  it('joins every stretch a new one covers', () => {
    expect(stretches([0, 2], [4, 6], [8, 10], [1, 9])).toEqual([{ from: 0, to: 10 }]);
  });

  it('keeps the order of the video, whatever the order they were seen in', () => {
    expect(stretches([50, 60], [0, 10], [20, 30])).toEqual([
      { from: 0, to: 10 },
      { from: 20, to: 30 },
      { from: 50, to: 60 },
    ]);
  });

  it.each([
    ['backwards', 10, 5],
    ['empty', 5, 5],
    ['not a number', Number.NaN, 5],
    ['endless', 0, Number.POSITIVE_INFINITY],
  ])('ignores a stretch that is %s', (_case, from, to) => {
    const before = stretches([0, 3]);

    expect(addStretch(before, from, to)).toBe(before);
  });

  it('sums the seconds of separate stretches', () => {
    expect(watchedSeconds([])).toBe(0);
    expect(watchedSeconds(stretches([0, 10], [20, 25]))).toBe(15);
  });
});
