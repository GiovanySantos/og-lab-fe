import { adminRoleId } from '../features/gestao/api/adminContract';
import { emailError, normalizeEmail, normalizeName, roleNameError, displayNameError } from '../features/gestao/inputRules';
import { sendMockLink } from './mockMailbox';
import {
  type MockAccount,
  type MockRole,
  findMockAccount,
  isMockAdmin,
  mockAccounts,
  mockLiveClasses,
  mockRoles,
} from './mockDirectory';

/**
 * The staff routes' rules over the mock directory, as og-lab-be applies them: input checks,
 * self, target-is-admin and last-admin refusals, stale role sets, the system role and the classes a role
 * guards. Each operation returns a body or the name of the contract's refusal.
 */
export type Refusal =
  | 'invalidInput'
  | 'notFound'
  | 'emailTaken'
  | 'self'
  | 'targetIsAdmin'
  | 'lastAdmin'
  | 'stale'
  | 'nameTaken'
  | 'systemRole'
  | 'roleGuardsLive'
  | 'inactive';

export type Outcome<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly refusal: Refusal };

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
let created = 0;

const ok = <T>(value: T): Outcome<T> => ({ ok: true, value });
const refuse = <T>(refusal: Refusal): Outcome<T> => ({ ok: false, refusal });

function sortedIds(ids: readonly string[]): string[] {
  return [...ids].sort();
}

function newId(): string {
  created += 1;
  return `7a1b3c5d-9e2f-4a6b-8c0d-${String(created).padStart(12, '0')}`;
}

export function accountView(account: MockAccount) {
  const { id, email, displayName, status, mustChangePassword, roleIds, createdAt } = account;
  return { id, email, displayName, status, mustChangePassword, roleIds: sortedIds(roleIds), createdAt };
}

export function roleView(role: MockRole) {
  return {
    id: role.id,
    name: role.name,
    isSystem: role.isSystem,
    accountCount: mockAccounts().filter((account) => account.roleIds.includes(role.id)).length,
    liveClassCount: mockLiveClasses().filter((liveClass) => liveClass.roleIds.includes(role.id)).length,
  };
}

/** By the lower-cased name, accounts without one last (readings chosen 3). */
function compareNames(a: string | null, b: string | null): number {
  if (a === b) {
    return 0;
  }
  if (a === null || b === null) {
    return a === null ? 1 : -1;
  }
  return a.toLowerCase().localeCompare(b.toLowerCase());
}

export function listAccounts(search: string | null, page: number) {
  const term = search?.toLowerCase() ?? null;
  const matches = mockAccounts()
    .filter(
      (account) =>
        term === null || account.email.includes(term) || (account.displayName?.toLowerCase().includes(term) ?? false),
    )
    .sort((a, b) => compareNames(a.displayName, b.displayName) || a.email.localeCompare(b.email));
  const pageSize = 25;

  return {
    accounts: matches.slice((page - 1) * pageSize, page * pageSize).map(accountView),
    page,
    pageSize,
    total: matches.length,
  };
}

export function listRoles() {
  const roles = [...mockRoles()].sort((a, b) =>
    a.id === adminRoleId ? -1 : b.id === adminRoleId ? 1 : a.name.toLowerCase().localeCompare(b.name.toLowerCase()),
  );
  return { roles: roles.map(roleView) };
}

export function listLiveClasses() {
  const liveClasses = [...mockLiveClasses()].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  return { liveClasses: liveClasses.map((liveClass) => ({ ...liveClass, roleIds: sortedIds(liveClass.roleIds) })) };
}

/** `roleIds` and `expectedRoleIds`: arrays of at most 50 UUIDs with no repeat (N11). */
export function readIdSet(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length > 50) {
    return null;
  }

  const ids = value.filter((id): id is string => typeof id === 'string' && uuid.test(id));
  return ids.length === value.length && new Set(ids).size === ids.length ? ids : null;
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}

function allRolesExist(ids: readonly string[]): boolean {
  return ids.every((id) => mockRoles().some((role) => role.id === id));
}

function isLastActiveAdmin(account: MockAccount): boolean {
  const activeAdmins = mockAccounts().filter((other) => other.status === 'active' && other.roleIds.includes(adminRoleId));
  return activeAdmins.length === 1 && activeAdmins[0] === account;
}

export function createAccount(email: string, displayName: string, roleIds: readonly string[]) {
  if (emailError(email) !== undefined || displayNameError(displayName) !== undefined || !allRolesExist(roleIds)) {
    return refuse<never>('invalidInput');
  }
  if (mockAccounts().some((account) => account.email === normalizeEmail(email))) {
    return refuse<never>('emailTaken');
  }

  const account: MockAccount = {
    id: newId(),
    email: normalizeEmail(email),
    displayName: normalizeName(displayName),
    status: 'active',
    mustChangePassword: true,
    passwordSet: false,
    roleIds: sortedIds(roleIds),
    createdAt: new Date().toISOString(),
  };
  mockAccounts().push(account);
  // GoTrue's invite: the account has no password until the person sets one from the e-mail.
  sendMockLink(account, 'invite');
  return ok({ account: accountView(account) });
}

export function renameAccount(id: string, displayName: string) {
  const account = findMockAccount(id);

  if (account === undefined) {
    return refuse<never>('notFound');
  }
  if (displayNameError(displayName) !== undefined) {
    return refuse<never>('invalidInput');
  }
  account.displayName = normalizeName(displayName);
  return ok({ account: accountView(account) });
}

export function setActive(actorId: string, id: string, active: boolean) {
  const account = findMockAccount(id);

  if (account === undefined) {
    return refuse<never>('notFound');
  }
  if (!active && id === actorId) {
    return refuse<never>('self');
  }
  // No admin deactivates another admin (readings chosen 12), so last-admin no longer applies here.
  if (!active && isMockAdmin(account)) {
    return refuse<never>('targetIsAdmin');
  }
  account.status = active ? 'active' : 'inactive';
  return ok({ account: accountView(account) });
}

/**
 * Locks the password and sends the recovery e-mail; the route ends the sessions. An inactive
 * account is refused, since its link would not work (staff v1, «Invites and resets by e-mail»).
 */
export function resetPassword(actorId: string, id: string) {
  const account = findMockAccount(id);

  if (account === undefined) {
    return refuse<never>('notFound');
  }
  if (id === actorId) {
    return refuse<never>('self');
  }
  if (isMockAdmin(account)) {
    return refuse<never>('targetIsAdmin');
  }
  if (account.status === 'inactive') {
    return refuse<never>('inactive');
  }
  account.mustChangePassword = true;
  sendMockLink(account, account.passwordSet ? 'recovery' : 'invite');
  return ok(null);
}

export function setAccountRoles(
  actorId: string,
  id: string,
  roleIds: readonly string[],
  expectedRoleIds: readonly string[],
) {
  const account = findMockAccount(id);

  if (account === undefined) {
    return refuse<never>('notFound');
  }
  // Taking `admin` from another admin is refused even with a stale set, as og-lab-be reads the target first.
  if (id !== actorId && isMockAdmin(account) && !roleIds.includes(adminRoleId)) {
    return refuse<never>('targetIsAdmin');
  }
  if (!sameSet(account.roleIds, expectedRoleIds)) {
    return refuse<never>('stale');
  }
  if (!allRolesExist(roleIds)) {
    return refuse<never>('invalidInput');
  }
  if (!roleIds.includes(adminRoleId) && account.status === 'active' && isLastActiveAdmin(account)) {
    return refuse<never>('lastAdmin');
  }
  account.roleIds = sortedIds(roleIds);
  return ok({ account: accountView(account) });
}

function nameTaken(name: string, exceptId: string | null): boolean {
  const wanted = normalizeName(name).toLowerCase();
  return mockRoles().some((role) => role.id !== exceptId && role.name.toLowerCase() === wanted);
}

export function createRole(name: string) {
  if (roleNameError(name) !== undefined) {
    return refuse<never>('invalidInput');
  }
  if (nameTaken(name, null)) {
    return refuse<never>('nameTaken');
  }

  const role: MockRole = { id: newId(), name: normalizeName(name), isSystem: false };
  mockRoles().push(role);
  return ok({ role: roleView(role) });
}

export function renameRole(id: string, name: string) {
  const role = mockRoles().find((candidate) => candidate.id === id);

  if (role === undefined) {
    return refuse<never>('notFound');
  }
  if (role.isSystem) {
    return refuse<never>('systemRole');
  }
  if (roleNameError(name) !== undefined) {
    return refuse<never>('invalidInput');
  }
  if (nameTaken(name, id)) {
    return refuse<never>('nameTaken');
  }
  role.name = normalizeName(name);
  return ok({ role: roleView(role) });
}

export function deleteRole(id: string) {
  const roles = mockRoles();
  const index = roles.findIndex((role) => role.id === id);
  const role = roles[index];

  if (role === undefined) {
    return refuse<never>('notFound');
  }
  if (role.isSystem) {
    return refuse<never>('systemRole');
  }
  if (mockLiveClasses().some((liveClass) => liveClass.roleIds.length === 1 && liveClass.roleIds[0] === id)) {
    return refuse<never>('roleGuardsLive');
  }
  roles.splice(index, 1);
  for (const holder of [...mockAccounts(), ...mockLiveClasses()]) {
    holder.roleIds = holder.roleIds.filter((roleId) => roleId !== id);
  }
  return ok(null);
}

export function setLiveClassRoles(id: string, roleIds: readonly string[], expectedRoleIds: readonly string[]) {
  const liveClass = mockLiveClasses().find((candidate) => candidate.id === id);

  if (liveClass === undefined) {
    return refuse<never>('notFound');
  }
  if (!sameSet(liveClass.roleIds, expectedRoleIds)) {
    return refuse<never>('stale');
  }
  if (!allRolesExist(roleIds)) {
    return refuse<never>('invalidInput');
  }
  liveClass.roleIds = sortedIds(roleIds);
  return ok({ liveClass: { ...liveClass, roleIds: sortedIds(liveClass.roleIds) } });
}
