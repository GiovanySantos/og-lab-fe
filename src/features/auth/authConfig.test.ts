import { afterEach, describe, expect, it, vi } from 'vitest';

import { readLiveRoomOrigin } from './authConfig';

afterEach(() => {
  vi.unstubAllEnvs();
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
