import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { requestJson } from '../../../lib/http';
import {
  type AdminAccount,
  type AdminLiveClass,
  type AdminRole,
  parseAccountBody,
  parseAccountsPage,
  parseLiveClassBody,
  parseLiveClasses,
  parseMe,
  parseNoContent,
  parseRoleBody,
  parseRoles,
} from './adminContract';

/** The backend's `/admin` routes (`contracts/admin/v1/`), on the app's own origin. */
export const adminPaths = {
  accounts: '/admin/accounts',
  account: (id: string) => `/admin/accounts/${encodeURIComponent(id)}`,
  accountRoles: (id: string) => `/admin/accounts/${encodeURIComponent(id)}/roles`,
  me: '/admin/me',
  roles: '/admin/roles',
  role: (id: string) => `/admin/roles/${encodeURIComponent(id)}`,
  liveClasses: '/admin/live-classes',
  liveClassRoles: (id: string) => `/admin/live-classes/${encodeURIComponent(id)}/roles`,
} as const;

/** Every staff read sits under `['admin']`, so a write invalidates exactly what it can change. */
export const adminKeys = {
  all: ['admin'] as const,
  accounts: () => ['admin', 'accounts'] as const,
  accountsPage: (search: string | null, page: number) => ['admin', 'accounts', { search, page }] as const,
  roles: () => ['admin', 'roles'] as const,
  me: () => ['admin', 'me'] as const,
  liveClasses: () => ['admin', 'live-classes'] as const,
};

/** `GET /admin/accounts`: `search` only when there is one, `page` always. */
export function accountsUrl(search: string | null, page: number): string {
  const params = new URLSearchParams();

  if (search !== null) {
    params.set('search', search);
  }
  params.set('page', String(page));
  return `${adminPaths.accounts}?${params.toString()}`;
}

/** A page of accounts; the previous page stays on screen while the next one loads. */
export function useAccountsPage(search: string | null, page: number) {
  return useQuery({
    queryKey: adminKeys.accountsPage(search, page),
    queryFn: ({ signal }) =>
      requestJson('GET', accountsUrl(search, page), { parse: parseAccountsPage, signal }),
    placeholderData: keepPreviousData,
  });
}

export function useRoles() {
  return useQuery({
    queryKey: adminKeys.roles(),
    queryFn: ({ signal }) => requestJson('GET', adminPaths.roles, { parse: parseRoles, signal }),
  });
}

/** Whether the signed-in admin is the superadmin, which decides the actions «Pessoa» offers on admins. */
export function useAdminMe() {
  return useQuery({
    queryKey: adminKeys.me(),
    queryFn: ({ signal }) => requestJson('GET', adminPaths.me, { parse: parseMe, signal }),
  });
}

export function useAdminLiveClasses() {
  return useQuery({
    queryKey: adminKeys.liveClasses(),
    queryFn: ({ signal }) => requestJson('GET', adminPaths.liveClasses, { parse: parseLiveClasses, signal }),
  });
}

/** The part of a staff read a screen looks at to choose its state. */
export interface StaffRead {
  readonly data: unknown;
  readonly isError: boolean;
  readonly isFetching: boolean;
}

/**
 * A read with nothing to show that failed and is not running again: the screen shows its
 * `ReadFailure`. While it runs again the failure is hidden and the status says «Carregando…».
 */
export function readFailed(read: StaffRead): boolean {
  return read.data === undefined && read.isError && !read.isFetching;
}

/** Writes are never cancelled from the screen: once sent, their answer always lands. */
function writeSignal(): AbortSignal {
  return new AbortController().signal;
}

export interface NewAccount {
  readonly email: string;
  readonly displayName: string;
  readonly roleIds: readonly string[];
}

/** Role sets carry the set the screen showed, so a write over someone else's change is refused (M3). */
export interface RoleSetChange {
  readonly roleIds: readonly string[];
  readonly expectedRoleIds: readonly string[];
}

export const adminApi = {
  /** Creates the account and sends the invite e-mail; no password passes through the panel. */
  createAccount: (account: NewAccount): Promise<AdminAccount> =>
    requestJson('POST', adminPaths.accounts, { body: account, parse: parseAccountBody, signal: writeSignal() }),
  renameAccount: (id: string, displayName: string): Promise<AdminAccount> =>
    requestJson('PATCH', adminPaths.account(id), {
      body: { displayName },
      parse: parseAccountBody,
      signal: writeSignal(),
    }),
  deactivateAccount: (id: string): Promise<AdminAccount> =>
    requestJson('POST', `${adminPaths.account(id)}/deactivate`, {
      body: {},
      parse: parseAccountBody,
      signal: writeSignal(),
    }),
  reactivateAccount: (id: string): Promise<AdminAccount> =>
    requestJson('POST', `${adminPaths.account(id)}/reactivate`, {
      body: {},
      parse: parseAccountBody,
      signal: writeSignal(),
    }),
  /** Locks the password, ends the sessions and sends the recovery e-mail: a 202 with no body. */
  resetPassword: (id: string): Promise<null> =>
    requestJson('POST', `${adminPaths.account(id)}/password-reset`, {
      body: {},
      parse: parseNoContent,
      signal: writeSignal(),
    }),
  /** The superadmin erases the account at once and for good: a 204 with no body. */
  eraseAccount: (id: string): Promise<null> =>
    requestJson('DELETE', adminPaths.account(id), { parse: parseNoContent, signal: writeSignal() }),
  setAccountRoles: (id: string, change: RoleSetChange): Promise<AdminAccount> =>
    requestJson('PUT', adminPaths.accountRoles(id), { body: change, parse: parseAccountBody, signal: writeSignal() }),
  createRole: (name: string): Promise<AdminRole> =>
    requestJson('POST', adminPaths.roles, { body: { name }, parse: parseRoleBody, signal: writeSignal() }),
  renameRole: (id: string, name: string): Promise<AdminRole> =>
    requestJson('PATCH', adminPaths.role(id), { body: { name }, parse: parseRoleBody, signal: writeSignal() }),
  deleteRole: (id: string): Promise<null> =>
    requestJson('DELETE', adminPaths.role(id), { parse: parseNoContent, signal: writeSignal() }),
  setLiveClassRoles: (id: string, change: RoleSetChange): Promise<AdminLiveClass> =>
    requestJson('PUT', adminPaths.liveClassRoles(id), {
      body: change,
      parse: parseLiveClassBody,
      signal: writeSignal(),
    }),
};
