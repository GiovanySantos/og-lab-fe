import { getResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import forbidden from '../../contracts/admin/v1/forbidden.json';
import invalidInput from '../../contracts/admin/v1/invalid-input.json';
import notFound from '../../contracts/admin/v1/not-found.json';
import self from '../../contracts/admin/v1/self.json';
import passwordChangeRequired from '../../contracts/auth/v1/password-change-required.json';
import sessionInvalidInput from '../../contracts/session/v1/invalid-input.json';
import unauthorized from '../../contracts/auth/v1/unauthorized.json';
import accountRemoveDefault from '../../contracts/second-factor/v1/account-remove.default.json';
import accountDefault from '../../contracts/second-factor/v1/account.default.json';
import accountNone from '../../contracts/second-factor/v1/account.none.json';
import codeInvalid from '../../contracts/second-factor/v1/code-invalid.json';
import codeRequired from '../../contracts/second-factor/v1/code-required.json';
import enrollDefault from '../../contracts/second-factor/v1/enroll.default.json';
import enrollmentRequired from '../../contracts/second-factor/v1/enrollment-required.json';
import factorNameTaken from '../../contracts/second-factor/v1/factor-name-taken.json';
import lastFactor from '../../contracts/second-factor/v1/last-factor.json';
import recentCodeRequired from '../../contracts/second-factor/v1/recent-code-required.json';
import removeDefault from '../../contracts/second-factor/v1/remove.default.json';
import statusCodeRequired from '../../contracts/second-factor/v1/status.code-required.json';
import statusEnrollmentRequired from '../../contracts/second-factor/v1/status.enrollment-required.json';
import statusOff from '../../contracts/second-factor/v1/status.off.json';
import tooManyFactors from '../../contracts/second-factor/v1/too-many-factors.json';
import verifyDefault from '../../contracts/second-factor/v1/verify.default.json';
import verifyRemember from '../../contracts/second-factor/v1/verify.remember.json';
import { sessionPaths } from '../features/auth/authClient';
import { parseSessionBody } from '../features/auth/authContract';
import { adminPaths } from '../features/gestao/api/adminApi';
import { adminRoleId } from '../features/gestao/api/adminContract';
import { profilePaths } from '../features/perfil/api/profileApi';
import { secondFactorPaths } from '../features/secondFactor/api/secondFactorApi';
import { adminHandlers } from './adminHandlers';
import { dataHandlers } from './dataHandlers';
import { anaId, brunoId, findMockAccount } from './mockDirectory';
import { profileHandlers } from './profileHandlers';
import { secondFactorHandlers } from './secondFactorHandlers';
import {
  mockDevicesOf,
  mockGoodCode,
  mockRequiredFrom,
  readSecondFactorScenario,
  resetMockSecondFactor,
  startMockEnrollment,
} from './secondFactorStore';
import { issueMockSession, sessionHandlers } from './sessionHandlers';

const celularId = '7a3e9c15-2b4d-4f6a-8c1e-5d9b0a7f3e24';
const tabletId = 'c4f81b2e-6d3a-4e9c-b05f-2a7d9e1c8b63';
const enrollId = enrollDefault.body.enrollment.factorId;

const handlers = () => [
  ...secondFactorHandlers(),
  ...sessionHandlers(),
  ...adminHandlers({ admin: 'default' }),
  ...dataHandlers({ data: 'default' }),
  ...profileHandlers({ profile: 'default' }),
];

/** Bruno, his own password set, at `aal1` unless `codeAt` says when he confirmed a code. */
function brunoToken(codeAt: number | null = null): string {
  const bruno = findMockAccount(brunoId);
  if (bruno !== undefined) {
    bruno.mustChangePassword = false;
  }
  return issueMockSession(brunoId, codeAt);
}

function request(method: string, path: string, token: string | null, body?: unknown): Request {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token !== null) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return new Request(new URL(path, window.location.origin), {
    method,
    headers,
    body: body === undefined ? null : JSON.stringify(body),
  });
}

async function answer(sent: Request) {
  const response = await getResponse(handlers(), sent);
  if (response === undefined) {
    throw new Error(`No handler answered ${sent.method} ${sent.url}`);
  }
  return response;
}

async function expectFixture(sent: Request, fixture: { readonly status: number; readonly body: unknown }) {
  const response = await answer(sent);

  expect(response.status).toBe(fixture.status);
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  if (fixture.body === null) {
    expect(await response.text()).toBe('');
  } else {
    await expect(response.json()).resolves.toEqual(fixture.body);
  }
}

async function confirm(token: string, factorId: string, code = mockGoodCode) {
  const response = await answer(request('POST', sessionPaths.secondFactor, token, { factorId, code }));
  const body: unknown = await response.json();
  return { response, body, token: parseSessionBody(body)?.accessToken ?? '' };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('the second factor store', () => {
  it('reads the scenario from the address, `off` otherwise', () => {
    expect(readSecondFactorScenario('two')).toBe('two');
    expect(readSecondFactorScenario('team')).toBe('team');
    expect(readSecondFactorScenario('nope')).toBe('off');
    expect(readSecondFactorScenario(null)).toBe('off');
  });

  it('seeds each scenario', () => {
    expect(mockDevicesOf(brunoId)).toEqual([]);
    resetMockSecondFactor('on');
    expect(mockDevicesOf(brunoId).map(({ id }) => id)).toEqual([celularId]);
    resetMockSecondFactor('two');
    expect(mockDevicesOf(brunoId).map(({ id }) => id)).toEqual([celularId, tabletId]);
    resetMockSecondFactor('required');
    expect(Date.parse(mockRequiredFrom() ?? '')).toBeLessThan(Date.now());
    resetMockSecondFactor('team');
    expect(findMockAccount(anaId)?.roleIds).toContain(adminRoleId);
    expect(mockDevicesOf(anaId).map(({ id }) => id)).toEqual([celularId]);
  });

  it('gives each registration after the first an id of its own, and keeps only the last one open', () => {
    expect(startMockEnrollment(brunoId, 'Celular')).toEqual({ ok: true, factorId: enrollId });

    const second = startMockEnrollment(brunoId, 'Tablet');
    expect(second.ok && second.factorId).not.toBe(enrollId);
  });
});

describe('GET /admin/second-factor', () => {
  it('answers the fixtures for no device, a device at aal1 and the requirement started', async () => {
    // The mock's requirement date moves with the clock (seven days ahead, or past for `required`).
    const at = <T extends { readonly body: { readonly secondFactor: object } }>(fixture: T) => ({
      ...fixture,
      body: { secondFactor: { ...fixture.body.secondFactor, requiredFrom: mockRequiredFrom() } },
    });
    await expectFixture(request('GET', secondFactorPaths.status, brunoToken()), at(statusOff));
    resetMockSecondFactor('on');
    await expectFixture(request('GET', secondFactorPaths.status, brunoToken()), at(statusCodeRequired));
    resetMockSecondFactor('required');
    await expectFixture(request('GET', secondFactorPaths.status, brunoToken()), at(statusEnrollmentRequired));
  });

  it('answers aal2 once a code is confirmed', async () => {
    resetMockSecondFactor('on');
    const response = await answer(request('GET', secondFactorPaths.status, brunoToken(Date.now())));

    await expect(response.json()).resolves.toMatchObject({ secondFactor: { level: 'aal2', codeRequired: false } });
  });

  it('answers during a pending password change, and refuses no token and a non-admin', async () => {
    const pending = issueMockSession(brunoId);

    expect((await answer(request('GET', secondFactorPaths.status, pending))).status).toBe(200);
    await expectFixture(request('POST', secondFactorPaths.factors, pending, { name: 'Celular' }), passwordChangeRequired);
    await expectFixture(request('GET', secondFactorPaths.status, null), unauthorized);
    await expectFixture(request('GET', secondFactorPaths.status, issueMockSession(anaId)), forbidden);
  });
});

describe('POST /admin/second-factor/factors', () => {
  it('answers the fixture for a first device', async () => {
    await expectFixture(request('POST', secondFactorPaths.factors, brunoToken(), { name: ' Celular ' }), enrollDefault);
  });

  it.each([
    ['no name', {}],
    ['an empty name', { name: '  ' }],
    ['a name over 32 characters', { name: 'x'.repeat(33) }],
    ['a control character', { name: 'Cel\u0007' }],
    ['a name that is not text', { name: 3 }],
  ])('refuses %s', async (_, body) => {
    await expectFixture(request('POST', secondFactorPaths.factors, brunoToken(), body), invalidInput);
  });

  it('refuses a body that is not JSON', async () => {
    const sent = new Request(new URL(secondFactorPaths.factors, window.location.origin), {
      method: 'POST',
      headers: { Authorization: `Bearer ${brunoToken()}` },
      body: 'not json',
    });
    await expectFixture(sent, invalidInput);
  });

  it('asks an account with a device for a code first, then refuses a taken name and a sixth device', async () => {
    resetMockSecondFactor('on');
    await expectFixture(request('POST', secondFactorPaths.factors, brunoToken(), { name: 'Tablet' }), codeRequired);

    let raised = brunoToken(Date.now());
    await expectFixture(request('POST', secondFactorPaths.factors, raised, { name: 'Celular' }), factorNameTaken);
    for (const name of ['A', 'B', 'C', 'D']) {
      const started = await answer(request('POST', secondFactorPaths.factors, raised, { name }));
      const { enrollment } = parseEnrollment(await started.json());
      const confirmed = await confirm(raised, enrollment);
      expect(confirmed.response.status).toBe(200);
      raised = confirmed.token;
    }
    expect(mockDevicesOf(brunoId)).toHaveLength(5);
    await expectFixture(request('POST', secondFactorPaths.factors, raised, { name: 'E' }), tooManyFactors);
  });
});

function parseEnrollment(body: unknown): { readonly enrollment: string } {
  const factorId: unknown =
    typeof body === 'object' && body !== null && 'enrollment' in body && typeof body.enrollment === 'object' && body.enrollment !== null && 'factorId' in body.enrollment
      ? body.enrollment.factorId
      : null;
  return { enrollment: typeof factorId === 'string' ? factorId : '' };
}

describe('POST /session/second-factor', () => {
  it('turns a registration into a device and raises the session', async () => {
    const token = brunoToken();
    await answer(request('POST', secondFactorPaths.factors, token, { name: 'Celular' }));

    const { response, body, token: raised } = await confirm(token, enrollId);

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(body).toEqual({ session: { ...verifyDefault.body.session, accessToken: raised } });
    expect(mockDevicesOf(brunoId).map(({ id, name }) => ({ id, name }))).toEqual([{ id: enrollId, name: 'Celular' }]);
    // The old token ended.
    await expectFixture(request('GET', secondFactorPaths.status, token), unauthorized);
    await expect((await answer(request('GET', secondFactorPaths.status, raised))).json()).resolves.toMatchObject({
      secondFactor: { level: 'aal2' },
    });
  });

  it('confirms a code from an existing device, and answers the remembered template for a remembered session', async () => {
    resetMockSecondFactor('on');
    const signedIn = await answer(
      request('POST', sessionPaths.create, null, { email: findMockAccount(brunoId)?.email, password: 'x', remember: true }),
    );
    const bruno = findMockAccount(brunoId);
    if (bruno !== undefined) {
      bruno.mustChangePassword = false;
    }
    const token = parseSessionBody(await signedIn.json())?.accessToken ?? '';
    const { response, body } = await confirm(token, celularId);

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ session: { user: verifyRemember.body.session.user } });
  });

  it('refuses a wrong code, a device that is not the account\u2019s and a code off its shape', async () => {
    resetMockSecondFactor('on');
    const token = brunoToken();

    await expectFixture(request('POST', sessionPaths.secondFactor, token, { factorId: celularId, code: '000000' }), codeInvalid);
    await expectFixture(request('POST', sessionPaths.secondFactor, token, { factorId: tabletId, code: mockGoodCode }), codeInvalid);
    await expectFixture(request('POST', sessionPaths.secondFactor, token, { factorId: celularId, code: '12345' }), sessionInvalidInput);
    await expectFixture(request('POST', sessionPaths.secondFactor, token, { factorId: 'x', code: mockGoodCode }), sessionInvalidInput);
    await expectFixture(request('POST', sessionPaths.secondFactor, token, { factorId: celularId }), sessionInvalidInput);
    await expectFixture(request('POST', sessionPaths.secondFactor, token, { factorId: 3, code: 123456 }), sessionInvalidInput);
  });

  it('answers 401 with no session', async () => {
    await expectFixture(request('POST', sessionPaths.secondFactor, null, { factorId: celularId, code: mockGoodCode }), unauthorized);
    await expectFixture(request('POST', sessionPaths.secondFactor, 'gone', { factorId: celularId, code: mockGoodCode }), unauthorized);
  });
});

describe('POST /admin/second-factor/factors/{id}/remove', () => {
  it('asks for a code from the last 5 minutes', async () => {
    resetMockSecondFactor('two');
    await expectFixture(request('POST', secondFactorPaths.remove(tabletId), brunoToken(), {}), recentCodeRequired);
    await expectFixture(request('POST', secondFactorPaths.remove(tabletId), brunoToken(Date.now() - 6 * 60 * 1000), {}), recentCodeRequired);
  });

  it('removes a device but never the last one, and knows only the account\u2019s own', async () => {
    resetMockSecondFactor('two');
    const raised = brunoToken(Date.now());

    await expectFixture(request('POST', secondFactorPaths.remove('x'), raised, {}), invalidInput);
    await expectFixture(request('POST', secondFactorPaths.remove(enrollId), raised, {}), notFound);
    await expectFixture(request('POST', secondFactorPaths.remove(tabletId), raised, {}), removeDefault);
    await expectFixture(request('POST', secondFactorPaths.remove(celularId), raised, {}), lastFactor);
    expect(mockDevicesOf(brunoId).map(({ id }) => id)).toEqual([celularId]);
  });
});

describe('another account\u2019s second factor', () => {
  it('lists the devices and removes them all', async () => {
    resetMockSecondFactor('team');
    const raised = brunoToken(Date.now());

    await expectFixture(request('GET', secondFactorPaths.account(anaId), raised), accountDefault);
    await expectFixture(request('POST', secondFactorPaths.accountRemove(anaId), raised, {}), accountRemoveDefault);
    await expectFixture(request('GET', secondFactorPaths.account(anaId), raised), accountNone);
  });

  it('refuses an unknown account and the caller\u2019s own', async () => {
    const token = brunoToken();
    const unknown = '00000000-0000-4000-8000-000000000000';

    await expectFixture(request('GET', secondFactorPaths.account(unknown), token), notFound);
    await expectFixture(request('POST', secondFactorPaths.accountRemove(unknown), token, {}), notFound);
    await expectFixture(request('POST', secondFactorPaths.accountRemove(brunoId), token, {}), self);
  });

  it('asks the caller for a code, or a device once the requirement started', async () => {
    resetMockSecondFactor('on');
    await expectFixture(request('GET', secondFactorPaths.account(anaId), brunoToken()), codeRequired);
    await expectFixture(request('POST', secondFactorPaths.accountRemove(anaId), brunoToken(), {}), codeRequired);
    resetMockSecondFactor('required');
    await expectFixture(request('GET', secondFactorPaths.account(anaId), brunoToken()), enrollmentRequired);
  });
});

describe('the gate on «Gestão», «Dados» and the password changes', () => {
  it('refuses the staff and data routes until a code is confirmed', async () => {
    resetMockSecondFactor('on');
    await expectFixture(request('GET', adminPaths.roles, brunoToken()), codeRequired);
    await expectFixture(request('GET', '/admin/data/health/summary?env=prod&range=24h', brunoToken()), codeRequired);
    expect((await answer(request('GET', adminPaths.roles, brunoToken(Date.now())))).status).toBe(200);
  });

  it('refuses them with enrollment-required once the requirement started', async () => {
    resetMockSecondFactor('required');
    await expectFixture(request('GET', adminPaths.roles, brunoToken()), enrollmentRequired);
  });

  it('asks for a code before a new password, on the profile and at first sign-in', async () => {
    resetMockSecondFactor('on');
    await expectFixture(
      request('POST', profilePaths.password, brunoToken(), { currentPassword: 'a', newPassword: 'b' }),
      codeRequired,
    );
    const bruno = findMockAccount(brunoId);
    if (bruno !== undefined) {
      bruno.mustChangePassword = true;
    }
    await expectFixture(request('POST', sessionPaths.password, issueMockSession(brunoId), { newPassword: 'x' }), codeRequired);
  });
});

describe('the requirement date', () => {
  it('starts the requirement once its instant passes', async () => {
    expect((await answer(request('GET', adminPaths.roles, brunoToken()))).status).toBe(200);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(Date.parse(mockRequiredFrom() ?? '') + 1000));
    await expectFixture(request('GET', adminPaths.roles, brunoToken()), enrollmentRequired);
  });
});
