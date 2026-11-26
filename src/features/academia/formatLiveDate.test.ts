import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { formatLiveDate } from './formatLiveDate';

describe('formatLiveDate', () => {
  beforeEach(() => {
    // A machine zone far from every offset below proves the output ignores it.
    vi.stubEnv('TZ', 'Asia/Tokyo');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    ['2026-11-12T19:00:00-03:00', '12 nov · 19h00'],
    ['2026-11-30T23:30:00-03:00', '30 nov · 23h30'],
    ['2026-12-01T02:30:00+00:00', '1 dez · 2h30'],
    ['2026-05-03T09:05:00+01:00', '3 mai · 9h05'],
  ])('shows %s at its own offset as "%s"', (startsAt, expected) => {
    expect(formatLiveDate(startsAt)).toBe(expected);
  });

  it.each([
    ['without offset', '2026-11-12T19:00:00'],
    ['in UTC "Z"', '2026-12-01T02:30:00Z'],
  ])('rejects a date-time %s', (_case, startsAt) => {
    expect(() => formatLiveDate(startsAt)).toThrow(RangeError);
  });
});
