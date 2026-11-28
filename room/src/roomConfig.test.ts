import { describe, expect, it, vi } from 'vitest';

import { appOrigin, devAppOrigin, readAppOrigin } from './roomConfig';

const roomOrigin = 'https://sala.oglab.example';

describe('readAppOrigin in a build', () => {
  it('returns an https origin on a public host', () => {
    vi.stubEnv('DEV', false);

    expect(readAppOrigin({ VITE_APP_ORIGIN: 'https://app.oglab.example' }, roomOrigin)).toBe(
      'https://app.oglab.example',
    );
  });

  it.each([
    ['an absent value', undefined],
    ['an empty value', ''],
    ['a blank value', '   '],
    ['http', 'http://app.oglab.example'],
    ['a loopback host', 'https://127.0.0.1:5173'],
    ['localhost', 'https://localhost:5173'],
    ['a path', 'https://app.oglab.example/academia'],
    ['a trailing slash', 'https://app.oglab.example/'],
    ['a query', 'https://app.oglab.example?x=1'],
    ['a hash', 'https://app.oglab.example#x'],
    ['credentials', 'https://user:pass@app.oglab.example'],
    ['another scheme', 'ftp://app.oglab.example'],
    ['something that is not a URL', 'app.oglab.example'],
    ["the room's own origin", roomOrigin],
  ])('returns null for %s', (_case, value) => {
    vi.stubEnv('DEV', false);

    expect(readAppOrigin({ VITE_APP_ORIGIN: value }, roomOrigin)).toBeNull();
  });
});

describe('readAppOrigin in DEV and Vitest', () => {
  it('falls back to the app dev server when the value is absent', () => {
    expect(readAppOrigin({}, 'http://127.0.0.1:5174')).toBe(devAppOrigin);
    expect(readAppOrigin({ VITE_APP_ORIGIN: '' }, 'http://127.0.0.1:5174')).toBe('http://127.0.0.1:5173');
  });

  it.each([['http://127.0.0.1:5173'], ['http://[::1]:5173'], ['https://127.0.0.1:5173']])(
    'returns the loopback origin %s',
    (value) => {
      expect(readAppOrigin({ VITE_APP_ORIGIN: value }, 'http://127.0.0.1:5174')).toBe(value);
    },
  );

  it.each([
    ['a public host', 'https://app.oglab.example'],
    ['localhost', 'http://localhost:5173'],
    ['a trailing slash', 'http://127.0.0.1:5173/'],
    ["the room's own origin", 'http://127.0.0.1:5174'],
  ])('returns null for %s', (_case, value) => {
    expect(readAppOrigin({ VITE_APP_ORIGIN: value }, 'http://127.0.0.1:5174')).toBeNull();
  });
});

describe('appOrigin', () => {
  it('reads VITE_APP_ORIGIN from the environment against the page origin', () => {
    vi.stubEnv('VITE_APP_ORIGIN', 'http://[::1]:5173');

    expect(appOrigin()).toBe('http://[::1]:5173');
  });

  it('falls back to the app dev server when nothing is set', () => {
    expect(appOrigin()).toBe(devAppOrigin);
  });

  it('returns null in a build when nothing is set', () => {
    vi.stubEnv('DEV', false);

    expect(appOrigin()).toBeNull();
  });
});
