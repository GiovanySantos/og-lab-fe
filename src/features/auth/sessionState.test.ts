import { describe, expect, it } from 'vitest';

import { initialSignedOutReason } from './sessionState';

function navigation(type: string) {
  return { getEntriesByType: (entryType: string) => (entryType === 'navigation' ? [{ type }] : []) };
}

describe('initialSignedOutReason', () => {
  it('reads a reload of a private page as an expired session', () => {
    expect(initialSignedOutReason('/academia', navigation('reload'))).toBe('expired');
  });

  it.each(['/entrar', '/Entrar/'])('shows no notice on a reload of the login page (%s)', (path) => {
    expect(initialSignedOutReason(path, navigation('reload'))).toBe('initial');
  });

  it('reads a plain navigation as a first visit', () => {
    expect(initialSignedOutReason('/academia', navigation('navigate'))).toBe('initial');
  });

  it.each([
    ['no Performance API', undefined],
    ['no getEntriesByType', {}],
    ['no navigation entry', { getEntriesByType: () => [] }],
    [
      'a throwing Performance API',
      {
        getEntriesByType: () => {
          throw new Error('unsupported');
        },
      },
    ],
  ])('reads a first visit with %s', (_case, timing) => {
    expect(initialSignedOutReason('/academia', timing)).toBe('initial');
  });
});
