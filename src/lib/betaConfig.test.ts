import { describe, expect, it } from 'vitest';

import { closedBetaFrom, parseBetaConfig } from './betaConfig';

describe('the closed beta switch', () => {
  it('is on unless the Worker variable reads off', () => {
    expect(closedBetaFrom({})).toBe(true);
    expect(closedBetaFrom({ CLOSED_BETA: 'on' })).toBe(true);
    expect(closedBetaFrom({ CLOSED_BETA: ' Off ' })).toBe(false);
  });

  it('reads only an explicit false as off, so a failure never hides the report', () => {
    expect(parseBetaConfig({ closedBeta: false })).toBe(false);
    expect(parseBetaConfig({ closedBeta: true })).toBe(true);
    expect(parseBetaConfig(null)).toBe(true);
    expect(parseBetaConfig({ closedBeta: 'false' })).toBe(true);
    expect(parseBetaConfig('off')).toBe(true);
  });
});
