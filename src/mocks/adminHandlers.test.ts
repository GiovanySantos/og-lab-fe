import { getResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import accountCreate from '../../contracts/admin/v1/account-create.default.json';
import accountsDefault from '../../contracts/admin/v1/accounts.default.json';
import accountsEmpty from '../../contracts/admin/v1/accounts.empty.json';
import accountDelete from '../../contracts/admin/v1/account-delete.default.json';
import emailTaken from '../../contracts/admin/v1/email-taken.json';
import forbidden from '../../contracts/admin/v1/forbidden.json';
import inactive from '../../contracts/admin/v1/inactive.json';
import invalidInput from '../../contracts/admin/v1/invalid-input.json';
import lastAdmin from '../../contracts/admin/v1/last-admin.json';
import liveClassDefault from '../../contracts/admin/v1/live-class.default.json';
import liveClassesDefault from '../../contracts/admin/v1/live-classes.default.json';
import meDefault from '../../contracts/admin/v1/me.default.json';
import meSuperadmin from '../../contracts/admin/v1/me.superadmin.json';
import nameTaken from '../../contracts/admin/v1/name-taken.json';
import notFound from '../../contracts/admin/v1/not-found.json';
import passwordReset from '../../contracts/admin/v1/password-reset.default.json';
import roleGuardsLive from '../../contracts/admin/v1/role-guards-live.json';
import rolesDefault from '../../contracts/admin/v1/roles.default.json';
import self from '../../contracts/admin/v1/self.json';
import stale from '../../contracts/admin/v1/stale.json';
import systemRole from '../../contracts/admin/v1/system-role.json';
import targetIsAdmin from '../../contracts/admin/v1/target-is-admin.json';
import unavailable from '../../contracts/admin/v1/unavailable.json';
import passwordChangeRequired from '../../contracts/auth/v1/password-change-required.json';
import unauthorized from '../../contracts/auth/v1/unauthorized.json';
import { accountsUrl, adminPaths } from '../features/gestao/api/adminApi';
import { adminRoleId, parseAccountBody, superadminRoleId } from '../features/gestao/api/adminContract';
import { type AdminScenario, adminHandlers } from './adminHandlers';
import { anaId, brunoId, eduardaId, findMockAccount, seedSuperadminDemo } from './mockDirectory';
import { mockMails } from './mockMailbox';
import { isLiveMockAccessToken, issueMockSession } from './sessionHandlers';

const turmaId = '5c8e2f47-1a3b-4d6e-9f80-7b1c2d3e4f50';
const mentoriaId = 'a7d3e9b1-4c2f-4a8e-b5d6-0e1f2a3b4c5d';

/** Bruno after his own password is set: an active admin with no pending change. */
function adminToken(): string {
  const bruno = findMockAccount(brunoId);
  if (bruno !== undefined) {
    bruno.mustChangePassword = false;
  }
  return issueMockSession(brunoId);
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

async function answer(sent: Request, admin: AdminScenario = 'default') {
  const response = await getResponse(adminHandlers({ admin }), sent);

  if (response === undefined) {
    throw new Error(`No handler answered ${sent.method} ${sent.url}`);
  }
  return response;
}

async function expectFixture(
  sent: Request,
  fixture: { readonly status: number; readonly body: unknown },
  admin: AdminScenario = 'default',
) {
  const response = await answer(sent, admin);

  expect(response.status).toBe(fixture.status);
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  if (fixture.body === null) {
    expect(await response.text()).toBe('');
  } else {
    await expect(response.json()).resolves.toEqual(fixture.body);
  }
}

describe('the staff mock against contracts/admin/v1', () => {
  it('lists the fixtures as they are', async () => {
    const token = adminToken();

    await expectFixture(request('GET', accountsUrl(null, 1), token), accountsDefault);
    await expectFixture(request('GET', accountsUrl('ninguém', 1), token), accountsEmpty);
    await expectFixture(request('GET', adminPaths.roles, token), rolesDefault);
    await expectFixture(request('GET', adminPaths.liveClasses, token), liveClassesDefault);
  });

  it('refuses a missing token, a pending change and a non-admin, in that order', async () => {
    await expectFixture(request('GET', adminPaths.roles, null), unauthorized);
    await expectFixture(request('GET', adminPaths.roles, issueMockSession(brunoId)), passwordChangeRequired);
    await expectFixture(request('GET', adminPaths.roles, issueMockSession(anaId)), forbidden);
  });

  it.each([
    ['a 1-character search', accountsUrl('a', 1)],
    ['page 0', `${adminPaths.accounts}?page=0`],
    ['page 1.5', `${adminPaths.accounts}?page=1.5`],
  ])('answers %s with the 400', async (_case, path) => {
    await expectFixture(request('GET', path, adminToken()), invalidInput);
  });

  it.each([
    ['error', unavailable],
    ['forbidden', forbidden],
  ] as const)('answers every route in the %s scenario with its fixture', async (scenario, fixture) => {
    const response = await answer(request('GET', adminPaths.roles, adminToken()), scenario);

    expect(response.status).toBe(fixture.status);
    await expect(response.json()).resolves.toEqual(fixture.body);
  });

  it('creates an account and sends its invite, once per e-mail, with no password in the answer', async () => {
    const token = adminToken();
    const created = await answer(
      request('POST', adminPaths.accounts, token, { email: 'Elisa.Prado@example.com ', displayName: 'Elisa Prado', roleIds: [turmaId] }),
    );

    expect(created.status).toBe(accountCreate.status);
    const account = parseAccountBody(await created.json());
    expect(account).toMatchObject({ email: 'elisa.prado@example.com', status: 'active', mustChangePassword: true, roleIds: [turmaId] });
    expect(mockMails().map(({ to, type }) => ({ to, type }))).toEqual([{ to: 'elisa.prado@example.com', type: 'invite' }]);
    expect(mockMails()[0]?.path).toMatch(/^\/definir-senha\?token_hash=[0-9a-f]{56}&type=invite$/);

    await expectFixture(
      request('POST', adminPaths.accounts, token, { email: 'elisa.prado@example.com', displayName: 'Elisa', roleIds: [] }),
      emailTaken,
    );
  });

  it('refuses the self and last-admin cases and a stale role set', async () => {
    const token = adminToken();

    await expectFixture(request('POST', `${adminPaths.account(brunoId)}/deactivate`, token, {}), self);
    await expectFixture(request('POST', `${adminPaths.account(brunoId)}/password-reset`, token, {}), self);
    await expectFixture(
      request('PUT', adminPaths.accountRoles(brunoId), token, { roleIds: [], expectedRoleIds: [adminRoleId] }),
      lastAdmin,
    );
    await expectFixture(
      request('PUT', adminPaths.accountRoles(anaId), token, { roleIds: [], expectedRoleIds: [] }),
      stale,
    );
  });

  it('refuses to deactivate, reset or take admin from another admin, ahead of a stale set', async () => {
    const token = adminToken();
    const ana = findMockAccount(anaId);
    if (ana === undefined) {
      throw new Error('Ana is missing from the mock directory');
    }
    ana.roleIds.push(adminRoleId);
    const anaRoles = [...ana.roleIds];

    await expectFixture(request('POST', `${adminPaths.account(anaId)}/deactivate`, token, {}), targetIsAdmin);
    await expectFixture(request('POST', `${adminPaths.account(anaId)}/password-reset`, token, {}), targetIsAdmin);
    await expectFixture(
      request('PUT', adminPaths.accountRoles(anaId), token, { roleIds: [turmaId], expectedRoleIds: anaRoles }),
      targetIsAdmin,
    );
    await expectFixture(
      request('PUT', adminPaths.accountRoles(anaId), token, { roleIds: [], expectedRoleIds: [] }),
      targetIsAdmin,
    );
    expect(ana.status).toBe('active');
    expect(ana.mustChangePassword).toBe(false);
    expect([...ana.roleIds].sort()).toEqual([...anaRoles].sort());

    // Adding a role to another admin, keeping `admin`, stays allowed; renaming or reactivating one does
    // not, as og-lab-be refuses both since the security review of 2026-12-09 (L-1).
    const kept = await answer(
      request('PUT', adminPaths.accountRoles(anaId), token, {
        roleIds: [...anaRoles, mentoriaId],
        expectedRoleIds: anaRoles,
      }),
    );
    expect(kept.status).toBe(200);
    await expectFixture(request('POST', `${adminPaths.account(anaId)}/reactivate`, token, {}), targetIsAdmin);
    await expectFixture(request('PATCH', adminPaths.account(anaId), token, { displayName: 'Ana Admin' }), targetIsAdmin);
  });

  it('lets an admin drop their own admin role while another admin remains', async () => {
    const token = adminToken();
    findMockAccount(anaId)?.roleIds.push(adminRoleId);

    const response = await answer(
      request('PUT', adminPaths.accountRoles(brunoId), token, { roleIds: [], expectedRoleIds: [adminRoleId] }),
    );

    expect(response.status).toBe(200);
  });

  it('resets a password by e-mail: a 202 with no body, the sessions ended and a recovery link sent', async () => {
    const anaToken = issueMockSession(anaId);
    const response = await answer(request('POST', `${adminPaths.account(anaId)}/password-reset`, adminToken(), {}));

    expect(response.status).toBe(passwordReset.status);
    await expect(response.text()).resolves.toBe('');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(findMockAccount(anaId)).toMatchObject({ status: 'active', mustChangePassword: true });
    expect(isLiveMockAccessToken(anaToken)).toBe(false);
    expect(mockMails().map(({ to, type }) => ({ to, type }))).toEqual([{ to: 'ana.souza@example.com', type: 'recovery' }]);
  });

  it('resends the invite, not a recovery, to an account that never set a password (session v1, readings chosen 12)', async () => {
    const token = adminToken();
    const created = parseAccountBody(
      await (await answer(request('POST', adminPaths.accounts, token, { email: 'elisa.prado@example.com', displayName: 'Elisa Prado', roleIds: [] }))).json(),
    );

    const response = await answer(request('POST', `${adminPaths.account(created.id)}/password-reset`, token, {}));

    expect(response.status).toBe(passwordReset.status);
    expect(mockMails().map(({ type }) => type)).toEqual(['invite', 'invite']);
  });

  it('refuses to reset an inactive account, and sends nothing', async () => {
    const carla = '9d4a6b12-7e3c-4f5a-8b9e-1c2d3e4f5a6b';

    await expectFixture(request('POST', `${adminPaths.account(carla)}/password-reset`, adminToken(), {}), inactive);
    expect(findMockAccount(carla)).toMatchObject({ status: 'inactive', mustChangePassword: false });
    expect(mockMails()).toEqual([]);
  });

  it('guards the system role, unique names and the classes a role alone opens', async () => {
    const token = adminToken();

    await expectFixture(request('POST', adminPaths.roles, token, { name: 'turma 2026' }), nameTaken);
    await expectFixture(request('PATCH', adminPaths.role(adminRoleId), token, { name: 'Equipe' }), systemRole);
    await expectFixture(request('DELETE', adminPaths.role(adminRoleId), token), systemRole);
    await expectFixture(request('DELETE', adminPaths.role(turmaId), token), roleGuardsLive);
    await expectFixture(request('DELETE', adminPaths.role(mentoriaId), token), { status: 204, body: null });
  });

  it('sets a class role set against the one the screen showed', async () => {
    const token = adminToken();

    await expectFixture(
      request('PUT', adminPaths.liveClassRoles('lvc_8n2w5t'), token, { roleIds: [turmaId], expectedRoleIds: [turmaId] }),
      liveClassDefault,
    );
    await expectFixture(
      request('PUT', adminPaths.liveClassRoles('lvc_8n2w5t'), token, { roleIds: [], expectedRoleIds: [] }),
      stale,
    );
  });

  it('answers me.default.json to an admin who is not the superadmin, and refuses an erasure', async () => {
    const token = adminToken();

    await expectFixture(request('GET', adminPaths.me, token), meDefault);
    await expectFixture(request('DELETE', adminPaths.account(anaId), token), forbidden);
    expect(findMockAccount(anaId)).toBeDefined();
  });

  describe('the superadmin scenario (readings chosen 13 and 14)', () => {
    it('seeds Bruno as the superadmin and Eduarda as another admin, once', () => {
      seedSuperadminDemo();
      seedSuperadminDemo();

      expect(findMockAccount(brunoId)?.roleIds).toEqual([adminRoleId, superadminRoleId]);
      expect(findMockAccount(eduardaId)?.roleIds).toEqual([adminRoleId]);
    });

    it('answers me.superadmin.json', async () => {
      await expectFixture(request('GET', adminPaths.me, adminToken()), meSuperadmin, 'superadmin');
    });

    it('lets the superadmin rename, deactivate, reactivate, reset and take admin from another admin', async () => {
      const token = adminToken();
      const path = adminPaths.account(eduardaId);

      expect((await answer(request('PATCH', path, token, { displayName: 'Eduarda R.' }), 'superadmin')).status).toBe(200);
      expect((await answer(request('POST', `${path}/deactivate`, token, {}), 'superadmin')).status).toBe(200);
      expect((await answer(request('POST', `${path}/reactivate`, token, {}), 'superadmin')).status).toBe(200);
      await expectFixture(request('POST', `${path}/password-reset`, token, {}), passwordReset, 'superadmin');
      const demoted = await answer(
        request('PUT', adminPaths.accountRoles(eduardaId), token, { roleIds: [], expectedRoleIds: [adminRoleId] }),
        'superadmin',
      );
      expect(parseAccountBody(await demoted.json()).roleIds).toEqual([]);
    });

    it('never gives or takes superadmin, nor lets the superadmin drop admin', async () => {
      const token = adminToken();
      const own = [adminRoleId, superadminRoleId];

      await expectFixture(
        request('PUT', adminPaths.accountRoles(anaId), token, { roleIds: [turmaId, superadminRoleId], expectedRoleIds: [turmaId] }),
        systemRole,
        'superadmin',
      );
      await expectFixture(
        request('PUT', adminPaths.accountRoles(brunoId), token, { roleIds: [superadminRoleId], expectedRoleIds: own }),
        systemRole,
        'superadmin',
      );
      await expectFixture(
        request('POST', adminPaths.accounts, token, {
          email: 'nova.pessoa@example.com',
          displayName: 'Nova Pessoa',
          roleIds: [superadminRoleId],
        }),
        systemRole,
        'superadmin',
      );
    });

    it('refuses every action on the superadmin by another admin', async () => {
      seedSuperadminDemo();
      const eduarda = issueMockSession(eduardaId);
      const path = adminPaths.account(brunoId);

      await expectFixture(request('PATCH', path, eduarda, { displayName: 'Bruno' }), targetIsAdmin, 'superadmin');
      await expectFixture(request('POST', `${path}/deactivate`, eduarda, {}), targetIsAdmin, 'superadmin');
      await expectFixture(request('POST', `${path}/password-reset`, eduarda, {}), targetIsAdmin, 'superadmin');
      await expectFixture(
        request('PUT', adminPaths.accountRoles(brunoId), eduarda, {
          roleIds: [adminRoleId, superadminRoleId, turmaId],
          expectedRoleIds: [adminRoleId, superadminRoleId],
        }),
        targetIsAdmin,
        'superadmin',
      );
    });

    it('erases another admin, never itself, and answers not-found on a repeat', async () => {
      const token = adminToken();

      await expectFixture(request('DELETE', adminPaths.account(brunoId), token), self, 'superadmin');
      await expectFixture(request('DELETE', adminPaths.account(eduardaId), token), accountDelete, 'superadmin');
      expect(findMockAccount(eduardaId)).toBeUndefined();
      await expectFixture(request('DELETE', adminPaths.account(eduardaId), token), notFound, 'superadmin');
    });
  });
});
