import { describe, expect, it } from 'vitest';

import { type EnvCommand, checkPublicOrigin, findSecrets } from './publicChecks';

const name = 'VITE_APP_ORIGIN';
// Built from parts so this source holds no JWT-shaped literal of its own.
const jwt = ['eyJhbGciOiJIUzI1NiJ9', 'eyJyb2xlIjoiYW5vbiJ9', 'c2ln'].join('.');

describe('checkPublicOrigin', () => {
  it.each([
    ['an https origin on a public host in a build', 'https://app.oglab.example', 'build'],
    ['an https origin with a port in a build', 'https://app.oglab.example:8443', 'build'],
    ['the app dev server on 127.0.0.1 in serve', 'http://127.0.0.1:5173', 'serve'],
    ['the app dev server on [::1] in serve', 'http://[::1]:5173', 'serve'],
    ['https on a loopback address in serve', 'https://127.0.0.1:5173', 'serve'],
  ] as const)('accepts %s', (_case, value, command) => {
    expect(checkPublicOrigin(name, value, command)).toEqual([]);
  });

  it.each([
    ['http in a build', 'http://app.oglab.example', 'build', 'must use https in a build'],
    ['a public host over http in serve', 'http://app.oglab.example', 'serve', 'must point at 127.0.0.1 or [::1]'],
    ['a public host over https in serve', 'https://app.oglab.example', 'serve', 'must point at 127.0.0.1 or [::1]'],
    ['localhost in serve', 'http://localhost:5173', 'serve', 'must point at 127.0.0.1 or [::1]'],
    ['127.0.0.1 in a build', 'https://127.0.0.1:5173', 'build', 'must not point at a loopback host'],
    ['[::1] in a build', 'https://[::1]:5173', 'build', 'must not point at a loopback host'],
    ['localhost in a build', 'https://localhost', 'build', 'must not point at a loopback host'],
    ['a .localhost name in a build', 'https://app.localhost', 'build', 'must not point at a loopback host'],
    ['another 127/8 address in a build', 'https://127.1.2.3', 'build', 'must not point at a loopback host'],
    ['an IPv4-mapped loopback in a build', 'https://[::ffff:7f00:1]', 'build', 'must not point at a loopback host'],
    ['the unspecified address in a build', 'https://0.0.0.0', 'build', 'must not point at a loopback host'],
    ['a path', 'https://app.oglab.example/academia', 'build', 'must be exactly an origin'],
    ['a trailing slash', 'https://app.oglab.example/', 'build', 'must be exactly an origin'],
    ['a query', 'https://app.oglab.example?x=1', 'build', 'must be exactly an origin'],
    ['a hash', 'https://app.oglab.example#top', 'build', 'must be exactly an origin'],
    ['a path in serve', 'http://127.0.0.1:5173/', 'serve', 'must be exactly an origin'],
    ['an uppercase host', 'https://App.Oglab.Example', 'build', 'must be exactly an origin'],
    ['a default port', 'https://app.oglab.example:443', 'build', 'must be exactly an origin'],
    ['credentials', 'https://user:pass@app.oglab.example', 'build', 'must not carry credentials'],
    ['credentials in serve', 'http://user:pass@127.0.0.1:5173', 'serve', 'must not carry credentials'],
    ['another scheme', 'ftp://app.oglab.example', 'build', 'must be an http(s) origin'],
    ['a websocket scheme', 'wss://app.oglab.example', 'build', 'must be an http(s) origin'],
    ['something that is not a URL', 'app.oglab.example', 'build', 'is not a valid URL'],
  ] as const)('rejects %s', (_case, value, command: EnvCommand, problem) => {
    const problems = checkPublicOrigin(name, value, command).join('\n');

    expect(problems).toContain(problem);
    expect(problems).toContain(name);
    // Names only: a value never reaches the build log.
    expect(problems).not.toContain(value);
  });

  it('never prints the host or the credentials of a rejected value', () => {
    const problems = checkPublicOrigin(name, 'http://user:hunter2@app.oglab.example/x', 'build').join('\n');

    expect(problems).not.toContain('hunter2');
    expect(problems).not.toContain('app.oglab.example');
  });
});

describe('findSecrets', () => {
  it('finds a Supabase secret key, a publishable key and a JWT-shaped string', () => {
    expect(findSecrets('const k="sb_secret_abc";')).toEqual(['a Supabase secret key (sb_secret_)']);
    expect(findSecrets('const k="sb_publishable_abc";')).toEqual(['a Supabase publishable key (sb_publishable_)']);
    expect(findSecrets(`signature:"${jwt}"`)).toEqual(['a JWT-shaped string']);
  });

  it('finds nothing in ordinary code', () => {
    expect(findSecrets('const view="component";postMessage({type:"ready"},origin)')).toEqual([]);
  });
});
