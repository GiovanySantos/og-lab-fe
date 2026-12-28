import accountsDefault from '../../contracts/admin/v1/accounts.default.json';
import liveClassesDefault from '../../contracts/admin/v1/live-classes.default.json';
import rolesDefault from '../../contracts/admin/v1/roles.default.json';
import createMustChange from '../../contracts/session/v1/create.must-change-password.json';
import { adminRoleId, superadminRoleId } from '../features/gestao/api/adminContract';
import { resetMockMailbox } from './mockMailbox';

/**
 * The people, roles and live classes behind the session and staff mocks, seeded from the
 * fixtures: Ana Souza is a student holding «Turma 2026»; Bruno Lima holds `admin` and is at his
 * first sign-in with a temporary password (session v1, readings chosen 7); Carla Mendes is
 * inactive; daniel.rocha has no name and no `account_status` row. Development and tests only.
 */
export interface MockAccount {
  readonly id: string;
  readonly email: string;
  displayName: string | null;
  status: 'active' | 'inactive';
  mustChangePassword: boolean;
  /** False until an invited person sets a first password: a reset or recovery then resends the invite. */
  passwordSet: boolean;
  roleIds: string[];
  readonly createdAt: string;
}

export interface MockRole {
  readonly id: string;
  name: string;
  readonly isSystem: boolean;
}

export interface MockLiveClass {
  readonly id: string;
  readonly title: string;
  readonly startsAt: string;
  readonly status: 'scheduled' | 'live';
  roleIds: string[];
}

export const anaId = accountsDefault.body.accounts[0]?.id ?? '';
export const brunoId = createMustChange.body.session.user.id;

interface Directory {
  accounts: MockAccount[];
  roles: MockRole[];
  liveClasses: MockLiveClass[];
}

function seed(): Directory {
  return {
    accounts: accountsDefault.body.accounts.map((account) => ({
      ...account,
      status: account.status === 'active' ? 'active' : 'inactive',
      mustChangePassword: account.id === brunoId ? true : account.mustChangePassword,
      passwordSet: true,
      roleIds: [...account.roleIds],
    })),
    roles: rolesDefault.body.roles.map(({ id, name, isSystem }) => ({ id, name, isSystem })),
    liveClasses: liveClassesDefault.body.liveClasses.map((liveClass) => ({
      ...liveClass,
      status: liveClass.status === 'live' ? 'live' : 'scheduled',
      roleIds: [...liveClass.roleIds],
    })),
  };
}

let directory = seed();

/** Back to the fixtures' state (after each test, and when the dev worker starts). */
export function resetMockDirectory(): void {
  directory = seed();
  resetMockMailbox();
}

export function mockAccounts(): MockAccount[] {
  return directory.accounts;
}

export function mockRoles(): MockRole[] {
  return directory.roles;
}

export function mockLiveClasses(): MockLiveClass[] {
  return directory.liveClasses;
}

export function findMockAccount(id: string): MockAccount | undefined {
  return directory.accounts.find((account) => account.id === id);
}

export function findMockAccountByEmail(email: string): MockAccount | undefined {
  const wanted = email.trim().toLowerCase();
  return directory.accounts.find((account) => account.email === wanted);
}

export function isMockAdmin(account: MockAccount): boolean {
  return account.roleIds.includes(adminRoleId);
}

export function isMockSuperadmin(account: MockAccount): boolean {
  return account.roleIds.includes(superadminRoleId);
}

/** Eduarda Rocha, the second admin of the `admin=superadmin` scenario. */
export const eduardaId = '2d4f6a8c-0e1b-4c3d-9e5f-7a9b1c3d5e7f';

/**
 * The `admin=superadmin` scenario (staff v1, readings chosen 13): Bruno Lima also holds the
 * system role `superadmin`, and Eduarda Rocha is another active admin he may act on. Runs once
 * per directory; `resetMockDirectory` undoes it.
 */
export function seedSuperadminDemo(): void {
  if (directory.roles.some((role) => role.id === superadminRoleId)) {
    return;
  }
  directory.roles.push({ id: superadminRoleId, name: 'superadmin', isSystem: true });
  findMockAccount(brunoId)?.roleIds.push(superadminRoleId);
  directory.accounts.push({
    id: eduardaId,
    email: 'eduarda.rocha@example.com',
    displayName: 'Eduarda Rocha',
    status: 'active',
    mustChangePassword: false,
    passwordSet: true,
    roleIds: [adminRoleId],
    createdAt: '2026-11-20T15:42:10.000Z',
  });
}

/** Removes the account and everything that names it: the superadmin's erasure. */
export function eraseMockAccount(id: string): void {
  directory.accounts = directory.accounts.filter((account) => account.id !== id);
}

