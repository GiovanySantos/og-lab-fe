import { afterEach, describe, expect, it, vi } from 'vitest';

import { mockAuthConfig, readAuthConfig } from './authConfig';

const projectUrl = 'https://abcdefghijklmnop.supabase.co';
const publishableKey = 'sb_publishable_0123456789abcdef';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('readAuthConfig', () => {
  it('reads both values in a production build, without a trailing slash', () => {
    vi.stubEnv('DEV', false);

    expect(
      readAuthConfig({
        VITE_SUPABASE_URL: `${projectUrl}/`,
        VITE_SUPABASE_PUBLISHABLE_KEY: publishableKey,
      }),
    ).toEqual({ url: projectUrl, publishableKey });
  });

  it.each([
    ['both absent', {}],
    ['both empty', { VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '' }],
    ['the key empty', { VITE_SUPABASE_URL: projectUrl, VITE_SUPABASE_PUBLISHABLE_KEY: ' ' }],
    ['the URL absent', { VITE_SUPABASE_PUBLISHABLE_KEY: publishableKey }],
  ])('has no configuration in production with %s', (_case, values) => {
    vi.stubEnv('DEV', false);

    expect(readAuthConfig(values)).toBeNull();
  });

  it('always uses the mocks in development and tests, even with values set', () => {
    expect(readAuthConfig({})).toBe(mockAuthConfig);
    expect(
      readAuthConfig({ VITE_SUPABASE_URL: projectUrl, VITE_SUPABASE_PUBLISHABLE_KEY: publishableKey }),
    ).toBe(mockAuthConfig);
  });
});
