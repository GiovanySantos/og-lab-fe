import { HttpResponse, type JsonBodyType, http } from 'msw';

import forbidden from '../../contracts/access/v1/forbidden.json';
import invalidInput from '../../contracts/access/v1/invalid-input.json';
import notFound from '../../contracts/access/v1/not-found.json';
import self from '../../contracts/access/v1/self.json';
import stale from '../../contracts/access/v1/stale.json';
import targetIsAdmin from '../../contracts/access/v1/target-is-admin.json';
import unavailable from '../../contracts/access/v1/unavailable.json';
import { hasExactKeys } from '../lib/json';
import { mockAccessCheck, refuseRequest } from './accessCheck';
import * as store from './accessStore';
import { isMockAdmin } from './mockDirectory';
import { type ContractFixture, type SessionScenario, bearerToken, fixtureResponse, mockAccountOf } from './sessionHandlers';

/** The access routes of `contracts/access/v1/`. */
export const accessPaths = {
  me: '/access/me',
  catalog: '/admin/access/catalog',
  rules: '/admin/access/rules',
  levels: '/admin/access/levels',
  check: '/admin/access/check',
  accounts: '/admin/access/accounts',
} as const;

/** `error`: every route answers 503; `forbidden`: every `/admin/access` route answers 403. */
export type AccessScenario = 'default' | 'error' | 'forbidden';

const accessScenarios: readonly AccessScenario[] = ['default', 'error', 'forbidden'];

const refusalFixtures: Readonly<Record<store.AccessRefusal, ContractFixture>> = {
  invalidInput,
  notFound,
  self,
  targetIsAdmin,
  stale,
};

const noStore = { 'Cache-Control': 'no-store' };

function answer<T extends JsonBodyType>(outcome: store.AccessOutcome<T>, status = 200) {
  return outcome.ok ? HttpResponse.json(outcome.value, { status, headers: noStore }) : fixtureResponse(refusalFixtures[outcome.refusal]);
}

type Params = Readonly<Record<string, string | readonly string[] | undefined>>;
type Route = (request: Request, params: Params, actorId: string) => Response | Promise<Response>;

interface Scenarios {
  readonly access: AccessScenario;
  readonly session: SessionScenario;
}

/** The backend's first checks: token, pending change, then the admin role for `/admin/access`. */
function guarded(scenarios: Scenarios, adminOnly: boolean, route: Route) {
  return async ({ request, params }: { readonly request: Request; readonly params: Params }) => {
    if (scenarios.access === 'error') {
      return fixtureResponse(unavailable);
    }

    const refused = await refuseRequest(request, scenarios.session === 'expired', mockAccessCheck);

    if (refused !== null) {
      return refused;
    }

    const account = mockAccountOf(bearerToken(request));

    if (account === null || (adminOnly && (scenarios.access === 'forbidden' || !isMockAdmin(account)))) {
      return fixtureResponse(forbidden);
    }
    return route(request, params, account.id);
  };
}

async function body(request: Request, keys: readonly string[]): Promise<Readonly<Record<string, unknown>> | null> {
  const data: unknown = await request.json().catch(() => null);
  return hasExactKeys(data, keys) ? data : null;
}

function param(params: Params, name: string): string {
  const value = params[name];
  return typeof value === 'string' ? value : '';
}

function readLevels(value: unknown): { id: string; minXp: number }[] | null {
  if (!Array.isArray(value)) {
    return null;
  }

  const levels = value.flatMap((item: unknown) =>
    hasExactKeys(item, ['id', 'minXp']) && typeof item['id'] === 'string' && typeof item['minXp'] === 'number'
      ? [{ id: item['id'], minXp: item['minXp'] }]
      : [],
  );
  return levels.length === value.length ? levels : null;
}

/**
 * The access routes of `contracts/access/v1/` over the mock directory, for development and
 * tests. No `delay()`, so tests can run them under fake timers.
 */
export function accessHandlers(scenarios: { readonly access: AccessScenario; readonly session?: SessionScenario }) {
  const all: Scenarios = { access: scenarios.access, session: scenarios.session ?? 'default' };
  const admin = (route: Route) => guarded(all, true, route);
  const account = `${accessPaths.accounts}/:id`;

  return [
    http.get(accessPaths.me, guarded(all, false, (_request, _params, actorId) => HttpResponse.json(store.myAccess(actorId), { headers: noStore }))),
    http.get(accessPaths.catalog, admin(() => HttpResponse.json(store.catalog(), { headers: noStore }))),
    http.get(accessPaths.rules, admin(() => HttpResponse.json(store.listRules(), { headers: noStore }))),
    http.put(`${accessPaths.rules}/:targetId/:action`, admin(async (request, params) => {
      const data = await body(request, ['rule', 'expectedRule']);
      const rule = store.readRule(data?.['rule']);
      const expected = store.readRule(data?.['expectedRule']);

      return rule === undefined || expected === undefined
        ? fixtureResponse(invalidInput)
        : answer(store.setRule(param(params, 'targetId'), param(params, 'action'), rule, expected));
    })),
    http.put(accessPaths.levels, admin(async (request) => {
      const data = await body(request, ['levels', 'expectedLevels']);
      const levels = readLevels(data?.['levels']);
      const expected = readLevels(data?.['expectedLevels']);

      return levels === null || expected === null ? fixtureResponse(invalidInput) : answer(store.setLevels(levels, expected));
    })),
    http.get(accessPaths.check, admin((request) => {
      const query = new URL(request.url).searchParams;
      const keys = [...query.keys()];
      const wanted = ['accountId', 'targetId', 'action'];

      if (keys.length !== wanted.length || !wanted.every((key) => keys.includes(key))) {
        return fixtureResponse(invalidInput);
      }
      return answer(store.check(query.get('accountId') ?? '', query.get('targetId') ?? '', query.get('action') ?? ''));
    })),
    http.get(account, admin((_request, params) => answer(store.getAccountAccess(param(params, 'id'))))),
    http.put(`${account}/level`, admin(async (request, params) => {
      const data = await body(request, ['levelId', 'expectedLevelId']);
      const levelId = data?.['levelId'];
      const expected = data?.['expectedLevelId'];

      return typeof levelId === 'string' && typeof expected === 'string'
        ? answer(store.setLevel(param(params, 'id'), levelId, expected))
        : fixtureResponse(invalidInput);
    })),
    http.put(`${account}/plan`, admin(async (request, params) => {
      const data = await body(request, ['planId', 'expectedPlanId']);
      const planId = data?.['planId'];
      const expected = data?.['expectedPlanId'];

      return typeof planId === 'string' && typeof expected === 'string'
        ? answer(store.setPlan(param(params, 'id'), planId, expected))
        : fixtureResponse(invalidInput);
    })),
    http.put(`${account}/standing`, admin(async (request, params, actorId) => {
      const data = await body(request, ['state', 'until', 'reason', 'expectedState']);

      return data === null
        ? fixtureResponse(invalidInput)
        : answer(store.setStanding(actorId, param(params, 'id'), { state: data['state'], until: data['until'], reason: data['reason'] }, data['expectedState']));
    })),
    http.put(`${account}/progression`, admin(async (request, params) => {
      const data = await body(request, ['frozen', 'expectedFrozen']);
      const frozen = data?.['frozen'];
      const expected = data?.['expectedFrozen'];

      return typeof frozen === 'boolean' && typeof expected === 'boolean'
        ? answer(store.setProgression(param(params, 'id'), frozen, expected))
        : fixtureResponse(invalidInput);
    })),
    http.post(`${account}/xp-adjustments`, admin(async (request, params) => {
      const data = await body(request, ['delta', 'reason']);
      const delta = data?.['delta'];

      return typeof delta === 'number' ? answer(store.adjustXp(param(params, 'id'), delta, data?.['reason'])) : fixtureResponse(invalidInput);
    })),
    http.post(`${account}/overrides`, admin(async (request, params, actorId) => {
      const data = await body(request, ['targetId', 'action', 'effect', 'reason', 'expiresAt']);

      return data === null
        ? fixtureResponse(invalidInput)
        : answer(
            store.addOverride(actorId, param(params, 'id'), {
              targetId: data['targetId'],
              action: data['action'],
              effect: data['effect'],
              reason: data['reason'],
              expiresAt: data['expiresAt'],
            }),
            201,
          );
    })),
    http.delete(`${account}/overrides/:overrideId`, admin((_request, params) =>
      answer(store.removeOverride(param(params, 'id'), param(params, 'overrideId'))),
    )),
  ];
}

export function readAccessScenario(value: string | null): AccessScenario {
  return accessScenarios.find((scenario) => scenario === value) ?? 'default';
}
