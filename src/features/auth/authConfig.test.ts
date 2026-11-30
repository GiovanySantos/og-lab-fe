import { afterEach, describe, expect, it, vi } from 'vitest';

import { mockAuthConfig, readAuthConfig, readDevAuthSource, readLiveRoomOrigin } from './authConfig';

const projectUrl = 'https://abcdefghijklmnop.supabase.co';
const publishableKey = 'sb_publishable_0123456789abcdef';
const pairingProblem = 'Set both VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY, or neither.';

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

  it('uses the source of readDevAuthSource in development and tests', () => {
    expect(readAuthConfig({})).toBe(mockAuthConfig);
    expect(
      readAuthConfig({
        VITE_SUPABASE_URL: 'http://127.0.0.1:54321',
        VITE_SUPABASE_PUBLISHABLE_KEY: publishableKey,
      }),
    ).toEqual({ url: 'http://127.0.0.1:54321', publishableKey });
    expect(() => readAuthConfig({ VITE_SUPABASE_URL: projectUrl })).toThrow(pairingProblem);
  });
});

describe('readDevAuthSource', () => {
  it.each([
    ['both absent', {}],
    ['both empty', { VITE_SUPABASE_URL: ' ', VITE_SUPABASE_PUBLISHABLE_KEY: '' }],
  ])('uses the auth mock with %s', (_case, values) => {
    expect(readDevAuthSource(values)).toEqual({ kind: 'mock', config: mockAuthConfig });
  });

  it.each([
    ['http://127.0.0.1:54321', 'http://127.0.0.1:54321'],
    ['http://localhost:54321', 'http://localhost:54321'],
    ['http://LOCALHOST:54321', 'http://localhost:54321'],
    ['https://127.0.0.1:54321', 'https://127.0.0.1:54321'],
    ['http://127.0.0.1:54321/', 'http://127.0.0.1:54321'],
    [' http://localhost:54321/ ', 'http://localhost:54321'],
  ])('uses the local Supabase at %s, keeping only its origin', (url, origin) => {
    expect(
      readDevAuthSource({ VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: publishableKey }),
    ).toEqual({ kind: 'local', config: { url: origin, publishableKey } });
  });

  it.each([
    ['only the URL', { VITE_SUPABASE_URL: 'http://127.0.0.1:54321' }],
    ['only the key', { VITE_SUPABASE_PUBLISHABLE_KEY: publishableKey }],
    ['the URL empty', { VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: publishableKey }],
    ['the key empty', { VITE_SUPABASE_URL: 'http://127.0.0.1:54321', VITE_SUPABASE_PUBLISHABLE_KEY: ' ' }],
  ])('refuses %s with the pairing error', (_case, values) => {
    expect(() => readDevAuthSource(values)).toThrow(pairingProblem);
  });

  it.each([
    projectUrl,
    'http://192.168.0.10:54321',
    'http://127.0.0.1.nip.io:54321',
    'http://[::1]:54321',
    'http://0.0.0.0:54321',
    'http://localhost.:54321',
    'http://sub.localhost:54321',
    'http://127.0.0.2:54321',
    'http://127.0.0.1@evil.example',
    'http://evil.example#@127.0.0.1',
    'http://localhost.evil.example',
    'ftp://127.0.0.1',
    'http://user:secret@127.0.0.1:54321',
    'http://:secret@localhost:54321',
    'http://127.0.0.1:54321/auth/v1',
    'http://127.0.0.1:54321/?apikey=x',
    'http://127.0.0.1:54321/#x',
    'not a url',
  ])('refuses %s, naming the variable but never its value', (url) => {
    let message = '';
    try {
      readDevAuthSource({ VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: publishableKey });
    } catch (error) {
      message = error instanceof Error ? error.message : '';
    }

    expect(message).toContain('VITE_SUPABASE_URL');
    expect(message).not.toContain(url);
    expect(message).not.toContain(publishableKey);
  });
});

describe('readLiveRoomOrigin', () => {
  const appOrigin = 'https://app.oglab.example';
  const devAppOrigin = 'http://127.0.0.1:5173';

  it('reads an https origin on a public host in a production build', () => {
    vi.stubEnv('DEV', false);

    expect(readLiveRoomOrigin({ VITE_LIVE_ROOM_ORIGIN: 'https://room.oglab.example' }, appOrigin)).toBe(
      'https://room.oglab.example',
    );
  });

  it.each([
    ['absent', {}],
    ['empty', { VITE_LIVE_ROOM_ORIGIN: '' }],
    ['blank', { VITE_LIVE_ROOM_ORIGIN: '  ' }],
  ])('has no room in a production build with the value %s', (_case, env) => {
    vi.stubEnv('DEV', false);

    expect(readLiveRoomOrigin(env, appOrigin)).toBeNull();
  });

  it.each([
    'http://room.oglab.example',
    'https://127.0.0.1:5174',
    'https://localhost',
    'https://[::1]:5174',
    'https://room.oglab.example/',
    'https://room.oglab.example/sala',
    'https://room.oglab.example?x=1',
    'https://room.oglab.example#x',
    'https://user:pass@room.oglab.example',
    'ftp://room.oglab.example',
    ' https://room.oglab.example',
    'room.oglab.example',
  ])('refuses %s in a production build', (value) => {
    vi.stubEnv('DEV', false);

    expect(readLiveRoomOrigin({ VITE_LIVE_ROOM_ORIGIN: value }, appOrigin)).toBeNull();
  });

  it("refuses the app's own origin, which would undo the room's isolation", () => {
    vi.stubEnv('DEV', false);

    expect(readLiveRoomOrigin({ VITE_LIVE_ROOM_ORIGIN: appOrigin }, appOrigin)).toBeNull();
  });

  it('falls back to the room dev server in development and tests when the value is absent', () => {
    expect(readLiveRoomOrigin({}, devAppOrigin)).toBe('http://127.0.0.1:5174');
    expect(readLiveRoomOrigin({ VITE_LIVE_ROOM_ORIGIN: '' }, devAppOrigin)).toBe('http://127.0.0.1:5174');
  });

  it.each(['http://127.0.0.1:5174', 'http://[::1]:5174', 'https://127.0.0.1:5174'])(
    'reads the loopback origin %s in development',
    (value) => {
      expect(readLiveRoomOrigin({ VITE_LIVE_ROOM_ORIGIN: value }, devAppOrigin)).toBe(value);
    },
  );

  it.each([
    'http://localhost:5174',
    'https://room.oglab.example',
    'http://127.0.0.1:5174/',
    'http://user:pass@127.0.0.1:5174',
  ])('refuses %s in development', (value) => {
    expect(readLiveRoomOrigin({ VITE_LIVE_ROOM_ORIGIN: value }, devAppOrigin)).toBeNull();
  });

  it("refuses the app dev server's own origin in development", () => {
    expect(readLiveRoomOrigin({ VITE_LIVE_ROOM_ORIGIN: devAppOrigin }, devAppOrigin)).toBeNull();
    expect(readLiveRoomOrigin({}, 'http://127.0.0.1:5174')).toBeNull();
  });
});
