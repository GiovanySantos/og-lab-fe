import { describe, expect, it } from 'vitest';

import accountDelete from '../../../../contracts/admin/v1/account-delete.default.json';
import accountCreate from '../../../../contracts/admin/v1/account-create.default.json';
import accountDefault from '../../../../contracts/admin/v1/account.default.json';
import accountsDefault from '../../../../contracts/admin/v1/accounts.default.json';
import accountsEmpty from '../../../../contracts/admin/v1/accounts.empty.json';
import emailTaken from '../../../../contracts/admin/v1/email-taken.json';
import forbidden from '../../../../contracts/admin/v1/forbidden.json';
import inactive from '../../../../contracts/admin/v1/inactive.json';
import lastAdmin from '../../../../contracts/admin/v1/last-admin.json';
import liveClassDefault from '../../../../contracts/admin/v1/live-class.default.json';
import liveClassesDefault from '../../../../contracts/admin/v1/live-classes.default.json';
import meDefault from '../../../../contracts/admin/v1/me.default.json';
import meSuperadmin from '../../../../contracts/admin/v1/me.superadmin.json';
import nameTaken from '../../../../contracts/admin/v1/name-taken.json';
import notFound from '../../../../contracts/admin/v1/not-found.json';
import passwordReset from '../../../../contracts/admin/v1/password-reset.default.json';
import roleCreate from '../../../../contracts/admin/v1/role-create.default.json';
import roleDelete from '../../../../contracts/admin/v1/role-delete.default.json';
import roleGuardsLive from '../../../../contracts/admin/v1/role-guards-live.json';
import roleDefault from '../../../../contracts/admin/v1/role.default.json';
import rolesDefault from '../../../../contracts/admin/v1/roles.default.json';
import self from '../../../../contracts/admin/v1/self.json';
import stale from '../../../../contracts/admin/v1/stale.json';
import systemRole from '../../../../contracts/admin/v1/system-role.json';
import targetIsAdmin from '../../../../contracts/admin/v1/target-is-admin.json';
import { HttpError } from '../../../lib/http';
import {
  adminRoleId,
  parseAccountBody,
  superadminRoleId,
  parseAccountsPage,
  parseLiveClassBody,
  parseLiveClasses,
  parseMe,
  parseNoContent,
  parseRoleBody,
  parseRoles,
} from './adminContract';
import { adminFailureMessage, adminRefusal, adminRefusals } from './adminErrors';

const account = accountsDefault.body.accounts[0];

describe('the staff contract validator', () => {
  it('reads every success fixture as it is', () => {
    expect(parseAccountsPage(accountsDefault.body)).toEqual(accountsDefault.body);
    expect(parseAccountsPage(accountsEmpty.body)).toEqual(accountsEmpty.body);
    expect(parseAccountBody(accountDefault.body)).toEqual(accountDefault.body.account);
    expect(parseAccountBody(accountCreate.body)).toEqual(accountCreate.body.account);
    expect(parseNoContent(passwordReset.body)).toBeNull();
    expect(parseRoles(rolesDefault.body)).toEqual(rolesDefault.body.roles);
    expect(parseRoleBody(roleCreate.body)).toEqual(roleCreate.body.role);
    expect(parseRoleBody(roleDefault.body)).toEqual(roleDefault.body.role);
    expect(parseLiveClasses(liveClassesDefault.body)).toEqual(liveClassesDefault.body.liveClasses);
    expect(parseLiveClassBody(liveClassDefault.body)).toEqual(liveClassDefault.body.liveClass);
    expect(parseNoContent(roleDelete.body)).toBeNull();
    expect(parseNoContent(accountDelete.body)).toBeNull();
    expect(parseMe(meDefault.body)).toEqual(meDefault.body.me);
    expect(parseMe(meSuperadmin.body)).toEqual({ isSuperadmin: true });
  });

  it.each([
    ['a missing flag', { me: {} }],
    ['a flag that is not a boolean', { me: { isSuperadmin: 'true' } }],
    ['an extra key', { me: { isSuperadmin: false, roleIds: [] } }],
    ['no me', { isSuperadmin: true }],
  ])('refuses a me with %s', (_case, body) => {
    expect(() => parseMe(body)).toThrow();
  });

  it('names the superadmin role by its fixed id (readings chosen 13)', () => {
    expect(superadminRoleId).toBe('00000000-0000-4000-8000-000000000002');
  });

  it('finds no password in a create or a reset, and refuses one that carries it', () => {
    expect(accountCreate.status).toBe(201);
    expect(passwordReset).toMatchObject({ status: 202, body: null });
    expect(() => parseAccountBody({ ...accountCreate.body, temporaryPassword: 'Hq7tWk3mZp9xRd4N' })).toThrow();
    expect(() => parseNoContent({ temporaryPassword: 'b8YcVn2jTs6fKe5G' })).toThrow();
  });

  it('names the admin role by its fixed id, as the fixtures do', () => {
    expect(rolesDefault.body.roles[0]).toMatchObject({ id: adminRoleId, name: 'admin', isSystem: true });
  });

  it.each([
    ['an extra key', { account: { ...account, password: 'x' } }],
    ['a missing key', { account: { ...account, createdAt: undefined } }],
    ['another status', { account: { ...account, status: 'blocked' } }],
    ['a repeated role id', { account: { ...account, roleIds: [adminRoleId, adminRoleId] } }],
    ['a role id that is not a UUID', { account: { ...account, roleIds: ['admin'] } }],
    ['a local creation time', { account: { ...account, createdAt: '2026-11-10T10:20:05-03:00' } }],
    ['an empty name', { account: { ...account, displayName: '' } }],
  ])('refuses an account with %s', (_case, body) => {
    expect(() => parseAccountBody(body)).toThrow();
  });

  it.each([
    ['a UTC start', { liveClasses: [{ ...liveClassesDefault.body.liveClasses[0], startsAt: '2026-11-12T22:00:00Z' }] }],
    ['an ended class', { liveClasses: [{ ...liveClassesDefault.body.liveClasses[0], status: 'ended' }] }],
    ['a negative count', { roles: [{ ...rolesDefault.body.roles[0], accountCount: -1 }] }],
  ])('refuses a list with %s', (_case, body) => {
    expect(() => ('roles' in body ? parseRoles(body) : parseLiveClasses(body))).toThrow();
  });
});

describe('the staff refusals', () => {
  it.each([
    ['forbidden', forbidden],
    ['notFound', notFound],
    ['emailTaken', emailTaken],
    ['self', self],
    ['targetIsAdmin', targetIsAdmin],
    ['lastAdmin', lastAdmin],
    ['stale', stale],
    ['nameTaken', nameTaken],
    ['systemRole', systemRole],
    ['roleGuardsLive', roleGuardsLive],
    ['inactive', inactive],
  ] as const)('tells %s apart by its fixture status and exact string', (name, fixture) => {
    expect(adminRefusals[name]).toEqual({ status: fixture.status, error: fixture.body.error });
    expect(adminRefusal(new HttpError(fixture.status, fixture.body.error))).toBe(name);
  });

  it('never shows the server text, and words a refusal for its action when asked', () => {
    const error = new HttpError(self.status, self.body.error);

    expect(adminFailureMessage(error)).toBe('Você não pode fazer isso na sua própria conta.');
    expect(adminFailureMessage(error, { self: 'Você não pode desativar a sua própria conta.' })).toBe(
      'Você não pode desativar a sua própria conta.',
    );
    expect(adminFailureMessage(new HttpError(targetIsAdmin.status, targetIsAdmin.body.error))).toBe(
      'Não é possível fazer isso com outra conta de admin.',
    );
    expect(adminFailureMessage(new HttpError(lastAdmin.status, lastAdmin.body.error))).toBe(
      'Esta é a última conta ativa com o cargo admin: dê o cargo admin a outra conta antes.',
    );
    expect(adminFailureMessage(new HttpError(503, 'Staff area is temporarily unavailable.'))).toBe(
      'Não foi possível concluir agora. Tente de novo em instantes.',
    );
    expect(adminFailureMessage(new HttpError(409, 'Something new.'))).toBe(
      'Não foi possível concluir agora. Tente de novo em instantes.',
    );
  });
});
