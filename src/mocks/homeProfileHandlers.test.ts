import { getResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import homeForbidden from '../../contracts/home/v1/forbidden.json';
import homeInvalid from '../../contracts/home/v1/invalid-input.json';
import homeUnavailable from '../../contracts/home/v1/unavailable.json';
import stale from '../../contracts/home/v1/stale.json';
import profileForbidden from '../../contracts/profile/v1/forbidden.json';
import profileInvalid from '../../contracts/profile/v1/invalid-input.json';
import profileUnavailable from '../../contracts/profile/v1/unavailable.json';
import unauthorized from '../../contracts/auth/v1/unauthorized.json';
import { homePaths } from '../features/inicio/api/homeApi';
import { parseNoticeBody, parseNotices, parseRulesReading } from '../features/inicio/api/homeContract';
import { profilePaths } from '../features/perfil/api/profileApi';
import { parseProfileBody } from '../features/perfil/api/profileContract';
import { type NoticesScenario, type RulesScenario, homeHandlers, resetMockHome } from './homeHandlers';
import { brunoId, findMockAccount } from './mockDirectory';
import { type ProfileScenario, profileHandlers, resetMockProfiles } from './profileHandlers';
import { issueMockSession } from './sessionHandlers';

function adminToken(): string {
  const bruno = findMockAccount(brunoId);
  if (bruno !== undefined) {
    bruno.mustChangePassword = false;
  }
  return issueMockSession(brunoId);
}

function request(method: string, path: string, token: string | null, body?: unknown, crossSite = false): Request {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token !== null) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (crossSite) {
    headers['Sec-Fetch-Site'] = 'cross-site';
  }
  return new Request(new URL(path, window.location.origin), {
    method,
    headers,
    body: body === undefined ? null : JSON.stringify(body),
  });
}

async function home(sent: Request, notices: NoticesScenario = 'default', rules: RulesScenario = 'accepted') {
  const response = await getResponse(homeHandlers({ notices, rules }), sent);
  if (response === undefined) {
    throw new Error(`No handler answered ${sent.method} ${sent.url}`);
  }
  const body: unknown = response.status === 204 ? null : await response.json();
  return { status: response.status, body };
}

async function profile(sent: Request, scenario: ProfileScenario = 'default') {
  const response = await getResponse(profileHandlers({ profile: scenario }), sent);
  if (response === undefined) {
    throw new Error(`No handler answered ${sent.method} ${sent.url}`);
  }
  const body: unknown = response.status === 204 ? null : await response.json();
  return { status: response.status, body };
}

describe('the home mock against contracts/home/v1', () => {
  it('answers readings in the contract’s shapes, newest notice first', async () => {
    const token = issueMockSession();
    const notices = await home(request('GET', homePaths.notices, token));

    expect(parseNotices(notices.body).map((notice) => notice.title)[0]).toBe('Aula ao vivo hoje às 20h');
    expect(parseRulesReading((await home(request('GET', homePaths.rules, token))).body).accepted).toBe(true);
    expect((await home(request('GET', homePaths.notices, null))).body).toEqual(unauthorized.body);
  });

  it('refuses a member’s notice write and a cross-site write', async () => {
    const member = issueMockSession();
    const draft = { title: 'Título', text: 'Texto' };

    expect((await home(request('POST', homePaths.notices, member, draft))).body).toEqual(homeForbidden.body);
    expect((await home(request('POST', homePaths.notices, adminToken(), draft, true))).body).toEqual(homeForbidden.body);
  });

  it('checks inputs, keeps the dates on an edit and versions the rules', async () => {
    const admin = adminToken();

    expect((await home(request('POST', homePaths.notices, admin, { title: '', text: 'x' }))).body).toEqual(homeInvalid.body);
    expect((await home(request('PUT', homePaths.notice('nao-uuid'), admin, { title: 't', text: 'x' }))).body).toEqual(
      homeInvalid.body,
    );

    const created = parseNoticeBody((await home(request('POST', homePaths.notices, admin, { title: 'A', text: 'B' }))).body);
    expect(Date.parse(created.expiresAt) - Date.parse(created.publishedAt)).toBe(24 * 60 * 60 * 1000);
    const edited = parseNoticeBody(
      (await home(request('PUT', homePaths.notice(created.id), admin, { title: 'A2', text: 'B' }))).body,
    );
    expect(edited.publishedAt).toBe(created.publishedAt);
    expect((await home(request('DELETE', homePaths.notice(created.id), admin))).status).toBe(204);
    expect((await home(request('DELETE', homePaths.notice(created.id), admin))).status).toBe(404);

    expect((await home(request('PUT', homePaths.rules, admin, { text: 'Nova', expectedVersion: 1 }))).body).toEqual(stale.body);
    const saved = parseRulesReading((await home(request('PUT', homePaths.rules, admin, { text: 'Nova', expectedVersion: 2 }))).body);
    expect(saved).toMatchObject({ accepted: true, rules: { version: 3, text: 'Nova' } });
  });

  it('records an acceptance per version and refuses an old one', async () => {
    resetMockHome('default', 'pending');
    const token = issueMockSession();

    expect((await home(request('POST', homePaths.acceptRules, token, { version: 1 }))).body).toEqual(stale.body);
    expect((await home(request('POST', homePaths.acceptRules, token, { version: 2 }))).status).toBe(204);
    expect(parseRulesReading((await home(request('GET', homePaths.rules, token))).body).accepted).toBe(true);
  });

  it('answers 503 in the error scenarios and nothing on an empty board', async () => {
    const token = issueMockSession();

    expect((await home(request('GET', homePaths.notices, token), 'error')).body).toEqual(homeUnavailable.body);
    expect((await home(request('GET', homePaths.rules, token), 'default', 'error')).body).toEqual(homeUnavailable.body);
    resetMockHome('empty', 'none');
    expect(parseNotices((await home(request('GET', homePaths.notices, token))).body)).toEqual([]);
    expect(parseRulesReading((await home(request('GET', homePaths.rules, token))).body).rules).toBeNull();
  });
});

describe('the profile mock against contracts/profile/v1', () => {
  it('answers the profile, and no nickname in the new scenario', async () => {
    const token = issueMockSession();

    expect(parseProfileBody((await profile(request('GET', profilePaths.profile, token))).body).nickname).toBe('aninha');
    resetMockProfiles('new');
    expect(parseProfileBody((await profile(request('GET', profilePaths.profile, token))).body).nickname).toBeNull();
    expect((await profile(request('GET', profilePaths.profile, token), 'error')).body).toEqual(profileUnavailable.body);
  });

  it('checks inputs and the origin', async () => {
    const token = issueMockSession();

    expect((await profile(request('PUT', profilePaths.pronoun, token, { pronoun: 'they' }))).body).toEqual(profileInvalid.body);
    expect(
      (await profile(request('PUT', profilePaths.identity, token, { displayName: 'Ana', nickname: 'a' }))).body,
    ).toEqual(profileInvalid.body);
    expect((await profile(request('PUT', profilePaths.pronoun, token, { pronoun: 'elu' }, true))).body).toEqual(
      profileForbidden.body,
    );
    expect(
      (await profile(request('POST', profilePaths.password, token, { currentPassword: '', newPassword: 'x' }))).body,
    ).toEqual(profileInvalid.body);
  });
});
