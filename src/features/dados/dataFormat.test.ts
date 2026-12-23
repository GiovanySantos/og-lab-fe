import { describe, expect, it } from 'vitest';

import {
  bucketLabel,
  formatBytes,
  formatCount,
  formatDecimal,
  formatMs,
  formatShare,
  fullSeries,
  readEnvironment,
  readRange,
  targetLabel,
} from './dataFormat';

describe('the data screen’s formats', () => {
  it('writes numbers the Brazilian way, with «—» for nothing to show', () => {
    expect(formatCount(2880)).toBe('2.880');
    expect(formatDecimal(0.71)).toBe('0,71');
    expect(formatShare(286, 288)).toBe('99,31 %');
    expect(formatShare(1, 0)).toBe('—');
    expect(formatMs(42)).toBe('42 ms');
    expect(formatMs(null)).toBe('—');
  });

  it('writes sizes in binary units, to one decimal', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1023)).toBe('1.023 B');
    expect(formatBytes(38_410)).toBe('37,5 KB');
    expect(formatBytes(1_288_490_188)).toBe('1,2 GB');
    expect(formatBytes(10_737_418_240)).toBe('10 GB');
    expect(formatBytes(5 * 1024 ** 5)).toBe('5.120 TB');
  });

  it('names targets and buckets', () => {
    expect(targetLabel('api-health')).toBe('API');
    expect(targetLabel('site-beta')).toBe('Site (beta)');
    expect(targetLabel('outro')).toBe('outro');
    expect(bucketLabel('2026-12-12T15:00:00.000Z', 60)).toBe('12:00');
    expect(bucketLabel('2026-12-12T18:00:00.000Z', 360)).toBe('12/12 15:00');
    // A day starts at 00:00 UTC, the free plan's day, and is named in UTC.
    expect(bucketLabel('2026-12-12T00:00:00.000Z', 1440)).toBe('12/12');
  });

  it('reads the period and the environment from the address, with defaults', () => {
    expect(readEnvironment('beta')).toBe('beta');
    expect(readEnvironment('dev')).toBe('prod');
    expect(readEnvironment(null)).toBe('prod');
    expect(readRange('7d')).toBe('7d');
    expect(readRange('2h')).toBe('24h');
  });

  it('fills the buckets a series leaves out, from the period’s start to generatedAt', () => {
    const series = [{ start: '2026-12-12T14:00:00.000Z', value: 3 }];
    const full = fullSeries(series, '2026-12-12T15:30:00.000Z', 120, 60, (start) => ({ start, value: 0 }));

    expect(full).toEqual([
      { start: '2026-12-12T13:00:00.000Z', value: 0 },
      { start: '2026-12-12T14:00:00.000Z', value: 3 },
      { start: '2026-12-12T15:00:00.000Z', value: 0 },
    ]);
  });
});
