import { describe, expect, it } from 'vitest';

import { checkEnvPrefix, checkPublicEnv, findSecrets } from './publicEnv';

const url = 'https://abcdefghijklmnop.supabase.co';
const publishableKey = 'sb_publishable_0123456789abcdef';

describe('checkPublicEnv', () => {
  it.each([
    ['neither variable', {}, 'build'],
    ['both empty, as in .env.example', { VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '' }, 'build'],
    ['both, valid', { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: publishableKey }, 'build'],
    [
      'a local http project on the dev server',
      { VITE_SUPABASE_URL: 'http://127.0.0.1:54321', VITE_SUPABASE_PUBLISHABLE_KEY: publishableKey },
      'serve',
    ],
    ['names without the VITE_ prefix', { HOME: '/home/x', SUPABASE_SECRET: 'x' }, 'build'],
  ] as const)('accepts %s', (_case, env, command) => {
    expect(checkPublicEnv(env, command)).toEqual([]);
  });

  it.each([
    ['another VITE_ name', { VITE_API_KEY: 'value-kept-out-of-logs' }, 'VITE_API_KEY is not allowed'],
    [
      'a secret key',
      { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_0123456789' },
      'must be a publishable key',
    ],
    [
      'a legacy JWT key',
      { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: 'eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoiYW5vbiJ9.x' },
      'must be a publishable key',
    ],
    [
      'http in a build',
      { VITE_SUPABASE_URL: 'http://abcdefghijklmnop.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: publishableKey },
      'must use https in a build',
    ],
    [
      'a URL with credentials',
      { VITE_SUPABASE_URL: 'https://user:pass@abcdefghijklmnop.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: publishableKey },
      'must not carry credentials',
    ],
    [
      'a URL that is not http(s)',
      { VITE_SUPABASE_URL: 'ftp://abcdefghijklmnop.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: publishableKey },
      'must be an http(s) URL',
    ],
    [
      'something that is not a URL',
      { VITE_SUPABASE_URL: 'supabase', VITE_SUPABASE_PUBLISHABLE_KEY: publishableKey },
      'is not a valid URL',
    ],
    ['the URL alone', { VITE_SUPABASE_URL: url }, 'Set both'],
    ['the key alone', { VITE_SUPABASE_PUBLISHABLE_KEY: publishableKey }, 'Set both'],
    ['the key with an empty URL', { VITE_SUPABASE_URL: ' ', VITE_SUPABASE_PUBLISHABLE_KEY: publishableKey }, 'Set both'],
  ])('rejects %s', (_case, env, problem) => {
    const problems = checkPublicEnv(env, 'build');

    expect(problems.join('\n')).toContain(problem);
    // Names only: a value never reaches the build log.
    for (const value of Object.values(env).filter((entry) => entry.trim() !== '')) {
      expect(problems.join('\n')).not.toContain(value);
    }
  });

  it('rejects an http URL in development too when it carries credentials', () => {
    expect(
      checkPublicEnv(
        { VITE_SUPABASE_URL: 'http://a:b@127.0.0.1:54321', VITE_SUPABASE_PUBLISHABLE_KEY: publishableKey },
        'serve',
      ),
    ).toEqual(['VITE_SUPABASE_URL must not carry credentials.']);
  });
});

describe('checkEnvPrefix', () => {
  it.each([[undefined], ['VITE_'], [['VITE_']]])('accepts %j', (envPrefix) => {
    expect(checkEnvPrefix(envPrefix)).toEqual([]);
  });

  it.each([['APP_'], [['VITE_', 'APP_']], [['']]])('rejects %j', (envPrefix) => {
    expect(checkEnvPrefix(envPrefix)).toEqual(['envPrefix must stay "VITE_".']);
  });
});

describe('findSecrets', () => {
  it('finds a secret key and a JWT-shaped string in emitted text', () => {
    expect(findSecrets('const k="sb_secret_abc";')).toEqual(['a Supabase secret key (sb_secret_)']);
    expect(findSecrets('Authorization:"Bearer eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoiYW5vbiJ9.c2ln"')).toEqual([
      'a JWT-shaped string',
    ]);
  });

  it('finds nothing in ordinary code, the publishable key included', () => {
    expect(findSecrets('const key="sb_publishable_abc";fetch(url,{headers:{apikey:key}})')).toEqual([]);
  });
});
