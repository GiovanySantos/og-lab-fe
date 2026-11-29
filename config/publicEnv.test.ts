import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  type EmittedBundle,
  type EnvCommand,
  checkEnvPrefix,
  checkPublicEnv,
  checkPublicOrigin,
  checkedLiveRoomOrigin,
  findRoomModules,
  findSecrets,
  publicEnvGuard,
} from './publicEnv';

// From the string, so Vitest's jsdom URL never reaches node:url.
const appDir = dirname(dirname(fileURLToPath(import.meta.url)));

const url = 'https://abcdefghijklmnop.supabase.co';
const publishableKey = 'sb_publishable_0123456789abcdef';
const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoiYW5vbiJ9.c2ln';
const roomName = 'VITE_LIVE_ROOM_ORIGIN';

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

describe('VITE_LIVE_ROOM_ORIGIN (spec T7, criterion 18)', () => {
  it.each([
    ['an https origin on a public host in a build', 'https://room.oglab.example', 'build'],
    ['an https origin with a port in a build', 'https://room.oglab.example:8443', 'build'],
    ['the room dev server on 127.0.0.1 in serve', 'http://127.0.0.1:5174', 'serve'],
    ['the room dev server on [::1] in serve', 'http://[::1]:5174', 'serve'],
  ] as const)('accepts %s', (_case, value, command) => {
    expect(checkPublicEnv({ [roomName]: value }, command)).toEqual([]);
  });

  it.each([
    ['http in a build', 'http://room.oglab.example', 'build', 'must use https in a build'],
    ['a public host over http in serve', 'http://room.oglab.example', 'serve', 'must point at 127.0.0.1 or [::1]'],
    ['a public host over https in serve', 'https://room.oglab.example', 'serve', 'must point at 127.0.0.1 or [::1]'],
    ['localhost in serve', 'http://localhost:5174', 'serve', 'must point at 127.0.0.1 or [::1]'],
    ['127.0.0.1 in a build', 'https://127.0.0.1:5174', 'build', 'must not point at a loopback host'],
    ['[::1] in a build', 'https://[::1]:5174', 'build', 'must not point at a loopback host'],
    ['localhost in a build', 'https://localhost', 'build', 'must not point at a loopback host'],
    ['another 127/8 address in a build', 'https://127.1.2.3', 'build', 'must not point at a loopback host'],
    ['a path', 'https://room.oglab.example/sala', 'build', 'must be exactly an origin'],
    ['a trailing slash', 'https://room.oglab.example/', 'build', 'must be exactly an origin'],
    ['a query', 'https://room.oglab.example?x=1', 'build', 'must be exactly an origin'],
    ['a hash', 'https://room.oglab.example#top', 'build', 'must be exactly an origin'],
    ['a trailing slash in serve', 'http://127.0.0.1:5174/', 'serve', 'must be exactly an origin'],
    ['surrounding spaces', ' https://room.oglab.example ', 'build', 'must be exactly an origin'],
    ['credentials', 'https://user:pass@room.oglab.example', 'build', 'must not carry credentials'],
    ['credentials in serve', 'http://user:pass@127.0.0.1:5174', 'serve', 'must not carry credentials'],
    ['another scheme', 'ftp://room.oglab.example', 'build', 'must be an http(s) origin'],
    ['something that is not a URL', 'room.oglab.example', 'build', 'is not a valid URL'],
  ] as const)('rejects %s, naming the variable and never its value', (_case, value, command: EnvCommand, problem) => {
    const problems = checkPublicEnv({ [roomName]: value }, command).join('\n');

    expect(problems).toContain(problem);
    expect(problems).toContain(roomName);
    expect(problems).not.toContain(value.trim());
  });

  it('never prints the host or the credentials of a rejected value', () => {
    const problems = checkPublicOrigin(roomName, 'http://user:hunter2@room.oglab.example/x', 'build').join('\n');

    expect(problems).not.toContain('hunter2');
    expect(problems).not.toContain('room.oglab.example');
  });

  it.each([
    ['empty', ''],
    ['blank', '  '],
  ])('counts an %s value as absent, so the build passes', (_case, value) => {
    expect(checkPublicEnv({ [roomName]: value }, 'build')).toEqual([]);
  });

  it('frames the room dev server when the value is absent, and the checked value when set', () => {
    expect(checkedLiveRoomOrigin({}, 'serve')).toBe('http://127.0.0.1:5174');
    expect(checkedLiveRoomOrigin({ [roomName]: '' }, 'serve')).toBe('http://127.0.0.1:5174');
    expect(checkedLiveRoomOrigin({ [roomName]: 'http://[::1]:5174' }, 'serve')).toBe('http://[::1]:5174');
  });

  it('returns no origin for the CSP when the check fails, and never prints the value', () => {
    const value = 'http://127.0.0.1:5174/;script-src';
    const check = () => checkedLiveRoomOrigin({ [roomName]: value }, 'serve');

    expect(check).toThrow('VITE_LIVE_ROOM_ORIGIN must be exactly an origin');
    expect(check).not.toThrow(value);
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

describe('publicEnvGuard', () => {
  /** A stand-in for the bundler's plugin context: `this.error` fails the build. */
  function buildContext() {
    return {
      error: vi.fn((message: string): never => {
        throw new Error(message);
      }),
    };
  }

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('fails on a VITE_ name other than the three allowed, naming it and never its value', () => {
    vi.stubEnv('VITE_EXTRA_FLAG', 'value-kept-out-of-logs');
    const guard = publicEnvGuard();
    const check = () => {
      guard.configResolved({ mode: 'production', envDir: false, command: 'build' });
    };

    expect(check).toThrow('VITE_EXTRA_FLAG is not allowed');
    expect(check).not.toThrow('value-kept-out-of-logs');
  });

  it('accepts VITE_LIVE_ROOM_ORIGIN set in the environment, and fails on one that breaks the rule', () => {
    vi.stubEnv(roomName, 'https://room.oglab.example');
    const guard = publicEnvGuard();

    expect(() => {
      guard.configResolved({ mode: 'production', envDir: false, command: 'build' });
    }).not.toThrow();

    vi.stubEnv(roomName, 'https://room.oglab.example/sala');

    expect(() => {
      guard.configResolved({ mode: 'production', envDir: false, command: 'build' });
    }).toThrow('VITE_LIVE_ROOM_ORIGIN must be exactly an origin');
  });

  it('fails on another envPrefix and passes the default configuration', () => {
    const guard = publicEnvGuard();

    expect(() => {
      guard.configResolved({ mode: 'production', envDir: false, envPrefix: 'APP_', command: 'build' });
    }).toThrow('envPrefix must stay "VITE_".');
    expect(() => {
      guard.configResolved({ mode: 'production', envDir: false, command: 'build' });
    }).not.toThrow();
  });

  it('fails the build on an index.html asset holding a JWT-shaped string', () => {
    const guard = publicEnvGuard();
    const context = buildContext();
    const bundle: EmittedBundle = {
      'assets/index.js': { type: 'chunk', fileName: 'assets/index.js', code: 'console.log(1);' },
      'index.html': { type: 'asset', fileName: 'index.html', source: `<meta content="${jwt}">` },
    };

    expect(() => {
      guard.generateBundle.handler.call(context, {}, bundle);
    }).toThrow('index.html contains a JWT-shaped string.');
    expect(context.error).toHaveBeenCalledOnce();
  });

  it('reads binary assets as text and passes a clean bundle', () => {
    const guard = publicEnvGuard();
    const context = buildContext();
    const clean: EmittedBundle = {
      'index.html': { type: 'asset', fileName: 'index.html', source: '<title>OGLAB</title>' },
      'logo.png': { type: 'asset', fileName: 'logo.png', source: new TextEncoder().encode(jwt) },
    };
    const binarySecret: EmittedBundle = {
      'manifest.json': {
        type: 'asset',
        fileName: 'manifest.json',
        source: new TextEncoder().encode('{"key":"sb_secret_abc"}'),
      },
    };

    guard.generateBundle.handler.call(context, {}, clean);
    expect(context.error).not.toHaveBeenCalled();
    expect(() => {
      guard.generateBundle.handler.call(context, {}, binarySecret);
    }).toThrow('manifest.json contains a Supabase secret key (sb_secret_).');
  });

  it.each([
    ['a room source', { moduleIds: [join(appDir, 'src/main.tsx'), join(appDir, 'room/src/zoomRoom.ts')] }],
    ['the bundled SDK', { moduleIds: [join(appDir, 'node_modules/@zoom/meetingsdk/embedded.js')] }],
    ['the SDK left as an import', { imports: ['@zoom/meetingsdk'] }],
    ['the SDK left as a dynamic import', { dynamicImports: ['@zoom/meetingsdk/embedded'] }],
  ])('fails the build on a chunk holding %s (CR-M2)', (_case, modules) => {
    const guard = publicEnvGuard();
    const context = buildContext();
    const bundle: EmittedBundle = {
      'assets/live.js': { type: 'chunk', fileName: 'assets/live.js', code: '', ...modules },
    };

    expect(() => {
      guard.generateBundle.handler.call(context, {}, bundle);
    }).toThrow("assets/live.js holds 1 module(s) of the room or of @zoom/");
  });

  it("passes the app's own modules and finds none of the room in them", () => {
    const guard = publicEnvGuard();
    const context = buildContext();
    const chunk = {
      type: 'chunk',
      fileName: 'assets/index.js',
      code: '',
      moduleIds: [join(appDir, 'src/features/live/roomMeetingClient.ts'), '\0vite/modulepreload-polyfill.js'],
      imports: ['assets/vendor.js'],
    } as const;

    guard.generateBundle.handler.call(context, {}, { 'assets/index.js': chunk });

    expect(context.error).not.toHaveBeenCalled();
    expect(findRoomModules(chunk)).toEqual([]);
    expect(findRoomModules({ ...chunk, moduleIds: ['C:\\oglab\\room\\src\\main.ts'] }, 'C:\\oglab')).toEqual([
      'C:\\oglab\\room\\src\\main.ts',
    ]);
  });

  it('fails the build on a file copied from public/ to the output directory', () => {
    const guard = publicEnvGuard();
    const context = buildContext();
    const dir = mkdtempSync(join(tmpdir(), 'oglab-public-env-'));
    // Scanned in generateBundle already, so the output scan skips it.
    const bundle: EmittedBundle = {
      'assets/index.js': { type: 'chunk', fileName: 'assets/index.js', code: '' },
    };

    try {
      mkdirSync(join(dir, 'assets'));
      writeFileSync(join(dir, 'assets', 'index.js'), `const token = "${jwt}";`);
      writeFileSync(join(dir, 'robots.txt'), 'User-agent: *');
      guard.writeBundle.handler.call(context, { dir }, bundle);
      expect(context.error).not.toHaveBeenCalled();

      mkdirSync(join(dir, 'config'));
      writeFileSync(join(dir, 'config', 'keys.json'), '{"key":"sb_secret_abc"}');
      expect(() => {
        guard.writeBundle.handler.call(context, { dir }, bundle);
      }).toThrow('config/keys.json contains a Supabase secret key (sb_secret_).');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
