import { describe, expect, it } from 'vitest';

import { defaultRedirect, isLoginPath, safeRedirect } from './safeRedirect';

describe('safeRedirect', () => {
  it.each([
    '/academia',
    '/academia?courses=empty',
    '/academia?courses=empty&liveClasses=error#aulas',
    '/endereco-inexistente',
    '/',
    `/${'a'.repeat(2047)}`,
  ])('returns the internal path %s unchanged', (voltar) => {
    expect(safeRedirect(voltar)).toBe(voltar);
  });

  it.each([
    ['a missing value', null],
    ['an absent value', undefined],
    ['an empty value', ''],
    ['another origin', 'https://evil.example'],
    ['a protocol-relative URL', '//evil.example'],
    ['a backslash', '/\\evil.example'],
    ['a dot segment that resolves to two slashes', '/.//evil.example'],
    ['a parent segment that resolves to two slashes', '/a/..//evil.example'],
    ['encoded dot segments', '/%2e%2e//evil.example'],
    ['a dot segment that would resolve inside the app', '/a/../academia'],
    ['a script URL', 'javascript:alert(1)'],
    ['a leading space', ' /academia'],
    ['a tab', '/acad\temia'],
    ['a line break', '/academia\n'],
    ['a relative path', 'academia'],
    ['an empty query', '/academia?'],
    ['an empty fragment', '/academia#'],
    ['the login page', '/entrar?voltar=/academia'],
    ['the login page in capitals', '/Entrar'],
    ['the login page with a trailing slash', '/entrar/'],
    ['the login page percent-encoded', '/%65ntrar'],
    ['a path that cannot be decoded', '/academia%'],
    ['a value over 2048 characters', `/${'a'.repeat(2048)}`],
  ])('falls back to the home page for %s', (_case, voltar) => {
    expect(safeRedirect(voltar)).toBe(defaultRedirect);
  });
});

describe('isLoginPath', () => {
  it.each(['/entrar', '/Entrar', '/ENTRAR/', '/entrar//', '/%65ntrar'])('counts %s as the login page', (path) => {
    expect(isLoginPath(path)).toBe(true);
  });

  it.each(['/', '/academia', '/entrar-agora', '/%'])('does not count %s', (path) => {
    expect(isLoginPath(path)).toBe(false);
  });
});
