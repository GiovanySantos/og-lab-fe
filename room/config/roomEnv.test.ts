import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import {
  type EmittedBundle,
  checkEnvPrefix,
  checkRoomEnv,
  checkedAppOrigin,
  devAppOrigin,
  roomEnvGuard,
} from './roomEnv';

const appOrigin = 'https://app.oglab.example';
// Built from parts so this source holds no JWT-shaped literal of its own.
const jwt = ['eyJhbGciOiJIUzI1NiJ9', 'eyJyb2xlIjoiYW5vbiJ9', 'c2ln'].join('.');

/** A stand-in for the bundler's plugin context: `this.error` fails the build. */
function buildContext() {
  return {
    error: vi.fn((message: string): never => {
      throw new Error(message);
    }),
  };
}

describe('checkRoomEnv', () => {
  it.each([
    ['no variable in a build', {}, 'build'],
    ['an empty value, as in .env.example, in a build', { VITE_APP_ORIGIN: '' }, 'build'],
    ['a blank value in serve', { VITE_APP_ORIGIN: '  ' }, 'serve'],
    ['an https origin in a build', { VITE_APP_ORIGIN: appOrigin }, 'build'],
    ['the app dev server in serve', { VITE_APP_ORIGIN: 'http://127.0.0.1:5173' }, 'serve'],
    ['names without the VITE_ prefix', { HOME: '/home/x', ZOOM_SDK_CLIENT_SECRET: 'x' }, 'build'],
  ] as const)('accepts %s', (_case, env, command) => {
    expect(checkRoomEnv(env, command)).toEqual([]);
  });

  it.each([
    ['VITE_SUPABASE_URL'],
    ['VITE_SUPABASE_PUBLISHABLE_KEY'],
    ['VITE_LIVE_ROOM_ORIGIN'],
    ['VITE_ZOOM_SDK_KEY'],
  ])('rejects %s, naming it and never its value', (variable) => {
    const problems = checkRoomEnv({ [variable]: 'value-kept-out-of-logs', VITE_APP_ORIGIN: appOrigin }, 'build');

    expect(problems).toEqual([
      `${variable} is not allowed: only VITE_APP_ORIGIN may use the VITE_ prefix in the room.`,
    ]);
    expect(problems.join('\n')).not.toContain('value-kept-out-of-logs');
  });

  it.each([
    ['http in a build', 'http://app.oglab.example', 'build'],
    ['a loopback host in a build', 'https://127.0.0.1:5173', 'build'],
    ['a public host in serve', appOrigin, 'serve'],
    ['a trailing slash', `${appOrigin}/`, 'build'],
    ['credentials', 'https://user:pass@app.oglab.example', 'build'],
    ['another scheme', 'ftp://app.oglab.example', 'build'],
  ] as const)('rejects an app origin with %s, by name only', (_case, value, command) => {
    const problems = checkRoomEnv({ VITE_APP_ORIGIN: value }, command);

    expect(problems).not.toEqual([]);
    expect(problems.join('\n')).toContain('VITE_APP_ORIGIN');
    expect(problems.join('\n')).not.toContain(value);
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

describe('checkedAppOrigin', () => {
  it('returns the checked value, or the app dev server when it is absent', () => {
    expect(checkedAppOrigin({ VITE_APP_ORIGIN: appOrigin }, 'build')).toBe(appOrigin);
    expect(checkedAppOrigin({ VITE_APP_ORIGIN: 'http://[::1]:5173' }, 'serve')).toBe('http://[::1]:5173');
    expect(checkedAppOrigin({}, 'serve')).toBe(devAppOrigin);
    expect(checkedAppOrigin({ VITE_APP_ORIGIN: '' }, 'build')).toBe(devAppOrigin);
  });

  it('throws before any header is built from a value that fails, naming only the variable', () => {
    const injected = 'http://127.0.0.1:5173; script-src *';
    const check = () => checkedAppOrigin({ VITE_APP_ORIGIN: injected }, 'serve');

    expect(check).toThrow('Room environment check failed');
    expect(check).toThrow('VITE_APP_ORIGIN');
    expect(check).not.toThrow('script-src');
  });
});

describe('roomEnvGuard', () => {
  it('accepts VITE_APP_ORIGIN set through the environment', () => {
    vi.stubEnv('VITE_APP_ORIGIN', 'http://127.0.0.1:5173');

    expect(() => {
      roomEnvGuard().configResolved({ mode: 'test', envDir: false, command: 'serve' });
    }).not.toThrow();
  });

  it.each([['VITE_SUPABASE_URL'], ['VITE_SUPABASE_PUBLISHABLE_KEY'], ['VITE_LIVE_ROOM_ORIGIN'], ['VITE_EXTRA']])(
    'fails on %s set through the environment, naming it and never its value',
    (variable) => {
      vi.stubEnv(variable, 'value-kept-out-of-logs');
      const check = () => {
        roomEnvGuard().configResolved({ mode: 'production', envDir: false, command: 'build' });
      };

      expect(check).toThrow(`${variable} is not allowed`);
      expect(check).not.toThrow('value-kept-out-of-logs');
    },
  );

  it('fails on an app origin that breaks the origin rule in a build', () => {
    vi.stubEnv('VITE_APP_ORIGIN', 'http://app.oglab.example');

    expect(() => {
      roomEnvGuard().configResolved({ mode: 'production', envDir: false, command: 'build' });
    }).toThrow('VITE_APP_ORIGIN must use https in a build.');
  });

  it('fails on another envPrefix and passes the default configuration', () => {
    const guard = roomEnvGuard();

    expect(() => {
      guard.configResolved({ mode: 'production', envDir: false, envPrefix: 'APP_', command: 'build' });
    }).toThrow('envPrefix must stay "VITE_".');
    expect(() => {
      guard.configResolved({ mode: 'production', envDir: false, command: 'build' });
    }).not.toThrow();
  });

  it('fails the build on a chunk holding a JWT-shaped string', () => {
    const context = buildContext();
    const bundle: EmittedBundle = {
      'assets/zoom.js': { type: 'chunk', fileName: 'assets/zoom.js', code: `const s="${jwt}";` },
    };

    expect(() => {
      roomEnvGuard().generateBundle.handler.call(context, {}, bundle);
    }).toThrow('assets/zoom.js contains a JWT-shaped string.');
    expect(context.error).toHaveBeenCalledOnce();
  });

  it('fails the build on left.html holding a Supabase secret key, read from bytes', () => {
    const context = buildContext();
    const bundle: EmittedBundle = {
      'left.html': {
        type: 'asset',
        fileName: 'left.html',
        source: new TextEncoder().encode('<meta content="sb_secret_abc">'),
      },
    };

    expect(() => {
      roomEnvGuard().generateBundle.handler.call(context, {}, bundle);
    }).toThrow('left.html contains a Supabase secret key (sb_secret_).');
  });

  it('passes a clean bundle and skips binary files', () => {
    const context = buildContext();
    const bundle: EmittedBundle = {
      'index.html': { type: 'asset', fileName: 'index.html', source: '<title>Sala da aula ao vivo</title>' },
      'assets/index.js': { type: 'chunk', fileName: 'assets/index.js', code: 'console.log(1);' },
      'assets/av.wasm': { type: 'asset', fileName: 'assets/av.wasm', source: new TextEncoder().encode(jwt) },
    };

    roomEnvGuard().generateBundle.handler.call(context, {}, bundle);
    expect(context.error).not.toHaveBeenCalled();
  });

  it('fails the build on a written file outside the bundle, holding either pattern', () => {
    const context = buildContext();
    const dir = mkdtempSync(join(tmpdir(), 'oglab-room-env-'));
    // Scanned in generateBundle already, so the output scan skips it.
    const bundle: EmittedBundle = {
      'assets/index.js': { type: 'chunk', fileName: 'assets/index.js', code: '' },
    };

    try {
      mkdirSync(join(dir, 'assets'));
      writeFileSync(join(dir, 'assets', 'index.js'), `const token = "${jwt}";`);
      writeFileSync(join(dir, 'robots.txt'), 'User-agent: *');
      roomEnvGuard().writeBundle.handler.call(context, { dir }, bundle);
      expect(context.error).not.toHaveBeenCalled();

      writeFileSync(join(dir, 'copied.txt'), `token=${jwt}`);
      expect(() => {
        roomEnvGuard().writeBundle.handler.call(context, { dir }, bundle);
      }).toThrow('copied.txt contains a JWT-shaped string.');

      rmSync(join(dir, 'copied.txt'));
      mkdirSync(join(dir, 'config'));
      writeFileSync(join(dir, 'config', 'keys.json'), '{"key":"sb_secret_abc"}');
      expect(() => {
        roomEnvGuard().writeBundle.handler.call(context, { dir }, bundle);
      }).toThrow('config/keys.json contains a Supabase secret key (sb_secret_).');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
