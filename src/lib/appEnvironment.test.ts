import { describe, expect, it } from 'vitest';

import { appEnvironmentOf } from './appEnvironment';

describe('appEnvironmentOf', () => {
  it('is beta on the beta host only', () => {
    expect(appEnvironmentOf('beta.oglab.app.br')).toBe('beta');
    expect(appEnvironmentOf('BETA.oglab.app.br')).toBe('beta');
  });

  it('is production everywhere else', () => {
    expect(appEnvironmentOf('oglab.app.br')).toBe('prod');
    expect(appEnvironmentOf('localhost')).toBe('prod');
    expect(appEnvironmentOf('beta.oglab.app.br.example.com')).toBe('prod');
  });
});
