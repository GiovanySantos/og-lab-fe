import { describe, expect, it } from 'vitest';

import { academiaReleased } from './academiaRelease';

describe('academiaReleased', () => {
  it.each([
    ['oglab.app.br', false],
    ['beta.oglab.app.br', true],
    ['127.0.0.1', true],
  ])('on %s is %s', (hostname, released) => {
    expect(academiaReleased(hostname)).toBe(released);
  });
});
