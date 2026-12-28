import { HttpResponse, http } from 'msw';

import accountDelete from '../../contracts/admin/v1/account-delete.default.json';
import emailTaken from '../../contracts/admin/v1/email-taken.json';
import forbidden from '../../contracts/admin/v1/forbidden.json';
import inactive from '../../contracts/admin/v1/inactive.json';
import invalidInput from '../../contracts/admin/v1/invalid-input.json';
import lastAdmin from '../../contracts/admin/v1/last-admin.json';
import nameTaken from '../../contracts/admin/v1/name-taken.json';
import notFound from '../../contracts/admin/v1/not-found.json';
import passwordReset from '../../contracts/admin/v1/password-reset.default.json';
import roleDelete from '../../contracts/admin/v1/role-delete.default.json';
import roleGuardsLive from '../../contracts/admin/v1/role-guards-live.json';
import self from '../../contracts/admin/v1/self.json';
import stale from '../../contracts/admin/v1/stale.json';
import systemRole from '../../contracts/admin/v1/system-role.json';
import targetIsAdmin from '../../contracts/admin/v1/target-is-admin.json';
import unavailable from '../../contracts/admin/v1/unavailable.json';
import { adminPaths } from '../features/gestao/api/adminApi';
import { readPage, searchError } from '../features/gestao/inputRules';
import { hasExactKeys } from '../lib/json';
import { mockAccessCheck, refuseRequest } from './accessCheck';
import * as store from './adminStore';
import { isMockAdmin, seedSuperadminDemo } from './mockDirectory';
import { refuseBySecondFactor } from './secondFactorGate';
import {
  type ContractFixture,
  type SessionScenario,
  bearerToken,
  endMockSessionsOf,
  fixtureResponse,
  mockAccountOf,
} from './sessionHandlers';

/**
 * `error`: every route answers 503; `forbidden`: every route answers 403 `forbidden.json`;
 * `superadmin`: Bruno Lima also holds `superadmin`, and Eduarda Rocha is another admin.
 */
export type AdminScenario = 'default' | 'error' | 'forbidden' | 'superadmin';

const adminScenarios: readonly AdminScenario[] = ['default', 'error', 'forbidden', 'superadmin'];

const refusalFixtures: Readonly<Record<store.Refusal, ContractFixture>> = {
  invalidInput,
  notFound,
  emailTaken,
  self,
  targetIsAdmin,
  lastAdmin,
  stale,
  nameTaken,
  systemRole,
  roleGuardsLive,
  inactive,
};

const noStore = { 'Cache-Control': 'no-store' };

function answer<T>(outcome: store.Outcome<T>, status = 200) {
  if (!outcome.ok) {
    return fixtureResponse(refusalFixtures[outcome.refusal]);
  }
  return outcome.value === null
    ? fixtureResponse(roleDelete)
    : HttpResponse.json(outcome.value, { status, headers: noStore });
}

interface Caller {
  readonly actorId: string;
}

type Route = (request: Request, params: Readonly<Record<string, string | readonly string[] | undefined>>, caller: Caller) => Response | Promise<Response>;

/** The checks every `/admin` route runs first, as the backend does: token, pending change, admin role. */
function guarded(scenarios: { readonly admin: AdminScenario; readonly session: SessionScenario }, route: Route) {
  return async ({ request, params }: { readonly request: Request; readonly params: Readonly<Record<string, string | readonly string[] | undefined>> }) => {
    if (scenarios.admin === 'error') {
      return fixtureResponse(unavailable);
    }
    if (scenarios.admin === 'superadmin') {
      seedSuperadminDemo();
    }

    const refused = await refuseRequest(request, scenarios.session === 'expired', mockAccessCheck);

    if (refused !== null) {
      return refused;
    }

    const account = mockAccountOf(bearerToken(request));

    if (scenarios.admin === 'forbidden' || account === null || !isMockAdmin(account)) {
      return fixtureResponse(forbidden);
    }
    return refuseBySecondFactor(bearerToken(request), account.id) ?? route(request, params, { actorId: account.id });
  };
}

async function body(request: Request, keys: readonly string[]): Promise<Readonly<Record<string, unknown>> | null> {
  const data: unknown = await request.json().catch(() => null);
  return hasExactKeys(data, keys) ? data : null;
}

function param(params: Readonly<Record<string, string | readonly string[] | undefined>>, name: string): string {
  const value = params[name];
  return typeof value === 'string' ? value : '';
}

/**
 * The staff routes of `contracts/admin/v1/` over the mock directory, for development and
 * tests. No `delay()`, so tests can run them under fake timers.
 */
export function adminHandlers(scenarios: { readonly admin: AdminScenario; readonly session?: SessionScenario }) {
  const on = (route: Route) => guarded({ admin: scenarios.admin, session: scenarios.session ?? 'default' }, route);

  return [
    http.get(adminPaths.accounts, on((request) => {
      const url = new URL(request.url);
      const search = url.searchParams.get('search');
      const page = url.searchParams.get('page') ?? '1';

      if ((search !== null && (searchError(search) !== undefined || search.trim() === '')) || readPage(page) !== Number(page)) {
        return fixtureResponse(invalidInput);
      }
      return HttpResponse.json(store.listAccounts(search?.trim() ?? null, Number(page)), { headers: noStore });
    })),
    http.post(adminPaths.accounts, on(async (request) => {
      const data = await body(request, ['email', 'displayName', 'roleIds']);
      const roleIds = store.readIdSet(data?.['roleIds']);
      const email = data?.['email'];
      const displayName = data?.['displayName'];

      if (typeof email !== 'string' || typeof displayName !== 'string' || roleIds === null) {
        return fixtureResponse(invalidInput);
      }
      return answer(store.createAccount(email, displayName, roleIds), 201);
    })),
    http.patch(`${adminPaths.accounts}/:id`, on(async (request, params, { actorId }) => {
      const displayName = (await body(request, ['displayName']))?.['displayName'];

      return typeof displayName === 'string'
        ? answer(store.renameAccount(actorId, param(params, 'id'), displayName))
        : fixtureResponse(invalidInput);
    })),
    http.post(`${adminPaths.accounts}/:id/:action`, on((_request, params, { actorId }) => {
      const id = param(params, 'id');
      const action = param(params, 'action');

      if (action === 'deactivate' || action === 'reactivate') {
        return answer(store.setActive(actorId, id, action === 'reactivate'));
      }
      if (action !== 'password-reset') {
        return fixtureResponse(notFound);
      }

      const reset = store.resetPassword(actorId, id);

      if (!reset.ok) {
        return answer(reset);
      }
      endMockSessionsOf(id);
      return fixtureResponse(passwordReset);
    })),
    http.put(`${adminPaths.accounts}/:id/roles`, on(async (request, params, { actorId }) => {
      const data = await body(request, ['roleIds', 'expectedRoleIds']);
      const roleIds = store.readIdSet(data?.['roleIds']);
      const expected = store.readIdSet(data?.['expectedRoleIds']);

      return roleIds === null || expected === null
        ? fixtureResponse(invalidInput)
        : answer(store.setAccountRoles(actorId, param(params, 'id'), roleIds, expected));
    })),
    http.delete(`${adminPaths.accounts}/:id`, on((_request, params, { actorId }) => {
      if (!store.me(actorId).me.isSuperadmin) {
        return fixtureResponse(forbidden);
      }

      const id = param(params, 'id');
      const erased = store.eraseAccount(actorId, id);

      if (!erased.ok) {
        return answer(erased);
      }
      endMockSessionsOf(id);
      return fixtureResponse(accountDelete);
    })),
    http.get(adminPaths.me, on((_request, _params, { actorId }) => HttpResponse.json(store.me(actorId), { headers: noStore }))),
    http.get(adminPaths.roles, on(() => HttpResponse.json(store.listRoles(), { headers: noStore }))),
    http.post(adminPaths.roles, on(async (request) => {
      const name = (await body(request, ['name']))?.['name'];
      return typeof name === 'string' ? answer(store.createRole(name), 201) : fixtureResponse(invalidInput);
    })),
    http.patch(`${adminPaths.roles}/:id`, on(async (request, params) => {
      const name = (await body(request, ['name']))?.['name'];
      return typeof name === 'string' ? answer(store.renameRole(param(params, 'id'), name)) : fixtureResponse(invalidInput);
    })),
    http.delete(`${adminPaths.roles}/:id`, on((_request, params) => answer(store.deleteRole(param(params, 'id'))))),
    http.get(adminPaths.liveClasses, on(() => HttpResponse.json(store.listLiveClasses(), { headers: noStore }))),
    http.put(`${adminPaths.liveClasses}/:id/roles`, on(async (request, params) => {
      const data = await body(request, ['roleIds', 'expectedRoleIds']);
      const roleIds = store.readIdSet(data?.['roleIds']);
      const expected = store.readIdSet(data?.['expectedRoleIds']);

      return roleIds === null || expected === null
        ? fixtureResponse(invalidInput)
        : answer(store.setLiveClassRoles(param(params, 'id'), roleIds, expected));
    })),
  ];
}

export function readAdminScenario(value: string | null): AdminScenario {
  return adminScenarios.find((scenario) => scenario === value) ?? 'default';
}
