import { hasExactKeys } from '../../../lib/json';

/** Staff contract v1: fixtures and readings in `contracts/admin/v1/`. */

/** The system role «admin», with its fixed id; it is never renamed or deleted. */
export const adminRoleId = '00000000-0000-4000-8000-000000000001';

/**
 * The system role «superadmin», on top of `admin` (readings chosen 13): one account at most,
 * given only by the operator, which acts on the other admins and erases accounts.
 */
export const superadminRoleId = '00000000-0000-4000-8000-000000000002';

export type AccountStatus = 'active' | 'inactive';

export interface AdminAccount {
  readonly id: string;
  readonly email: string;
  readonly displayName: string | null;
  /** `inactive` also covers an account with no `account_status` row. */
  readonly status: AccountStatus;
  readonly mustChangePassword: boolean;
  /** Distinct ids, in ascending order (readings chosen 2). */
  readonly roleIds: readonly string[];
  readonly createdAt: string;
}

export interface AccountsPage {
  readonly accounts: readonly AdminAccount[];
  readonly page: number;
  readonly pageSize: number;
  /** Every match, across pages. */
  readonly total: number;
}

export interface AdminRole {
  readonly id: string;
  readonly name: string;
  readonly isSystem: boolean;
  readonly accountCount: number;
  readonly liveClassCount: number;
}

export type AdminLiveClassStatus = 'scheduled' | 'live';

export interface AdminLiveClass {
  readonly id: string;
  readonly title: string;
  readonly startsAt: string;
  readonly status: AdminLiveClassStatus;
  readonly roleIds: readonly string[];
}

/** `GET /admin/me`: the signed-in admin's own standing in «Gestão». */
export interface AdminMe {
  readonly isSuperadmin: boolean;
}

export class AdminContractError extends Error {
  override readonly name = 'AdminContractError';
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const accountKeys = ['id', 'email', 'displayName', 'status', 'mustChangePassword', 'roleIds', 'createdAt'];
const roleKeys = ['id', 'name', 'isSystem', 'accountCount', 'liveClassCount'];
const liveClassKeys = ['id', 'title', 'startsAt', 'status', 'roleIds'];
// The class's own offset, as academy v1 sends it; never `Z`.
const dateTimeWithOffset = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?[+-]\d{2}:\d{2}$/;
// GoTrue's creation instant as `toISOString()` writes it.
const utcInstant = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

export function parseAccountsPage(data: unknown): AccountsPage {
  const body = exact(data, ['accounts', 'page', 'pageSize', 'total'], 'body');

  return {
    accounts: list(body['accounts'], 'accounts', parseAccount),
    page: wholeNumber(body['page'], 'page', 1),
    pageSize: wholeNumber(body['pageSize'], 'pageSize', 1),
    total: wholeNumber(body['total'], 'total', 0),
  };
}

export function parseAccountBody(data: unknown): AdminAccount {
  return parseAccount(exact(data, ['account'], 'body')['account'], 'account');
}

export function parseRoles(data: unknown): readonly AdminRole[] {
  return list(exact(data, ['roles'], 'body')['roles'], 'roles', parseRole);
}

export function parseRoleBody(data: unknown): AdminRole {
  return parseRole(exact(data, ['role'], 'body')['role'], 'role');
}

export function parseLiveClasses(data: unknown): readonly AdminLiveClass[] {
  return list(exact(data, ['liveClasses'], 'body')['liveClasses'], 'liveClasses', parseLiveClass);
}

export function parseLiveClassBody(data: unknown): AdminLiveClass {
  return parseLiveClass(exact(data, ['liveClass'], 'body')['liveClass'], 'liveClass');
}

export function parseMe(data: unknown): AdminMe {
  const me = exact(exact(data, ['me'], 'body')['me'], ['isSuperadmin'], 'me');

  return { isSuperadmin: bool(me['isSuperadmin'], 'me.isSuperadmin') };
}

/** A 202 or a 204: nothing to read. */
export function parseNoContent(data: unknown): null {
  if (data !== null) {
    throw new AdminContractError('body: expected no content');
  }
  return null;
}

function parseAccount(value: unknown, path: string): AdminAccount {
  const account = exact(value, accountKeys, path);
  const status = account['status'];
  const createdAt = text(account['createdAt'], `${path}.createdAt`);

  if (status !== 'active' && status !== 'inactive') {
    throw new AdminContractError(`${path}.status: expected active or inactive`);
  }
  if (!utcInstant.test(createdAt)) {
    throw new AdminContractError(`${path}.createdAt: expected a UTC instant`);
  }
  return {
    id: id(account['id'], `${path}.id`),
    email: text(account['email'], `${path}.email`),
    displayName: account['displayName'] === null ? null : text(account['displayName'], `${path}.displayName`),
    status,
    mustChangePassword: bool(account['mustChangePassword'], `${path}.mustChangePassword`),
    roleIds: idSet(account['roleIds'], `${path}.roleIds`),
    createdAt,
  };
}

function parseRole(value: unknown, path: string): AdminRole {
  const role = exact(value, roleKeys, path);

  return {
    id: id(role['id'], `${path}.id`),
    name: text(role['name'], `${path}.name`),
    isSystem: bool(role['isSystem'], `${path}.isSystem`),
    accountCount: wholeNumber(role['accountCount'], `${path}.accountCount`, 0),
    liveClassCount: wholeNumber(role['liveClassCount'], `${path}.liveClassCount`, 0),
  };
}

function parseLiveClass(value: unknown, path: string): AdminLiveClass {
  const liveClass = exact(value, liveClassKeys, path);
  const status = liveClass['status'];
  const startsAt = text(liveClass['startsAt'], `${path}.startsAt`);

  if (status !== 'scheduled' && status !== 'live') {
    throw new AdminContractError(`${path}.status: expected scheduled or live`);
  }
  if (!dateTimeWithOffset.test(startsAt) || Number.isNaN(Date.parse(startsAt))) {
    throw new AdminContractError(`${path}.startsAt: expected a date-time with its offset`);
  }
  return {
    id: text(liveClass['id'], `${path}.id`),
    title: text(liveClass['title'], `${path}.title`),
    startsAt,
    status,
    roleIds: idSet(liveClass['roleIds'], `${path}.roleIds`),
  };
}

function exact(value: unknown, keys: readonly string[], path: string): Readonly<Record<string, unknown>> {
  if (!hasExactKeys(value, keys)) {
    throw new AdminContractError(`${path}: expected exactly ${keys.join(', ')}`);
  }
  return value;
}

function list<T>(value: unknown, path: string, parse: (item: unknown, path: string) => T): readonly T[] {
  if (!Array.isArray(value)) {
    throw new AdminContractError(`${path}: expected a list`);
  }
  return value.map((item: unknown, index) => parse(item, `${path}[${String(index)}]`));
}

function text(value: unknown, path: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new AdminContractError(`${path}: expected a non-empty string`);
  }
  return value;
}

function id(value: unknown, path: string): string {
  const candidate = text(value, path);

  if (!uuid.test(candidate)) {
    throw new AdminContractError(`${path}: expected a lower-case UUID`);
  }
  return candidate;
}

function idSet(value: unknown, path: string): readonly string[] {
  const ids = list(value, path, id);

  if (new Set(ids).size !== ids.length) {
    throw new AdminContractError(`${path}: expected distinct ids`);
  }
  return ids;
}

function bool(value: unknown, path: string): boolean {
  if (typeof value !== 'boolean') {
    throw new AdminContractError(`${path}: expected a boolean`);
  }
  return value;
}

function wholeNumber(value: unknown, path: string, min: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min) {
    throw new AdminContractError(`${path}: expected a whole number from ${String(min)}`);
  }
  return value;
}
