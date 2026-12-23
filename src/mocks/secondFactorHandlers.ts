import { HttpResponse, http } from 'msw';

import forbidden from '../../contracts/admin/v1/forbidden.json';
import invalidInput from '../../contracts/admin/v1/invalid-input.json';
import notFound from '../../contracts/admin/v1/not-found.json';
import self from '../../contracts/admin/v1/self.json';
import passwordChangeRequired from '../../contracts/auth/v1/password-change-required.json';
import accountRemoveDefault from '../../contracts/second-factor/v1/account-remove.default.json';
import codeRequired from '../../contracts/second-factor/v1/code-required.json';
import enrollDefault from '../../contracts/second-factor/v1/enroll.default.json';
import factorNameTaken from '../../contracts/second-factor/v1/factor-name-taken.json';
import lastFactor from '../../contracts/second-factor/v1/last-factor.json';
import recentCodeRequired from '../../contracts/second-factor/v1/recent-code-required.json';
import removeDefault from '../../contracts/second-factor/v1/remove.default.json';
import tooManyFactors from '../../contracts/second-factor/v1/too-many-factors.json';
import { secondFactorPaths } from '../features/secondFactor/api/secondFactorApi';
import { hasExactKeys } from '../lib/json';
import { unauthorizedResponse } from './accessCheck';
import { type MockAccount, findMockAccount, isMockAdmin } from './mockDirectory';
import { refuseBySecondFactor } from './secondFactorGate';
import {
  mockDevicesOf,
  mockRequiredFrom,
  mockRequirementStarted,
  removeAllMockDevices,
  removeMockDevice,
  startMockEnrollment,
} from './secondFactorStore';
import { bearerToken, fixtureResponse, mockAccountOf, mockSessionCodeAt } from './sessionHandlers';

const noStore = { 'Cache-Control': 'no-store' };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** «A code from the last 5 minutes» (contract, «Removing a device»). */
const recentMs = 5 * 60 * 1000;

type Params = Readonly<Record<string, string | readonly string[] | undefined>>;

interface Caller {
  readonly account: MockAccount;
  readonly token: string;
}

type Route = (request: Request, params: Params, caller: Caller) => Response | Promise<Response>;

/** Token, admin role and, unless `duringPasswordChange`, no pending password change. */
function admin(route: Route, duringPasswordChange = false) {
  return async ({ request, params }: { readonly request: Request; readonly params: Params }) => {
    const token = bearerToken(request);
    const account = mockAccountOf(token);

    if (token === null || account === null) {
      return unauthorizedResponse();
    }
    if (account.mustChangePassword && !duringPasswordChange) {
      return fixtureResponse(passwordChangeRequired);
    }
    if (!isMockAdmin(account)) {
      return fixtureResponse(forbidden);
    }
    return route(request, params, { account, token });
  };
}

function param(params: Params, name: string): string {
  const value = params[name];
  return typeof value === 'string' ? value : '';
}

/** The device name rule: trimmed, 1 to 32 characters, no control or format character. */
function deviceName(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const name = value.normalize('NFC').trim();
  return name.length >= 1 && name.length <= 32 && !/[\p{Cc}\p{Cf}]/u.test(name) ? name : null;
}

function statusBody({ account, token }: Caller) {
  const factors = mockDevicesOf(account.id);
  const level = mockSessionCodeAt(token) === null ? 'aal1' : 'aal2';

  return {
    secondFactor: {
      level,
      codeRequired: factors.length > 0 && level === 'aal1',
      enrollmentRequired: factors.length === 0 && mockRequirementStarted(),
      requiredFrom: mockRequiredFrom(),
      factors,
    },
  };
}

/** The `/admin` routes of `contracts/second-factor/v1/`, for development and tests. No `delay()`. */
export function secondFactorHandlers() {
  return [
    http.get(
      secondFactorPaths.status,
      admin((_request, _params, caller) => HttpResponse.json(statusBody(caller), { headers: noStore }), true),
    ),
    http.post(
      secondFactorPaths.factors,
      admin(async (request, _params, { account, token }) => {
        const body: unknown = await request.json().catch(() => null);
        const name = hasExactKeys(body, ['name']) ? deviceName(body['name']) : null;

        if (name === null) {
          return fixtureResponse(invalidInput);
        }
        if (mockDevicesOf(account.id).length > 0 && mockSessionCodeAt(token) === null) {
          return fixtureResponse(codeRequired);
        }

        const outcome = startMockEnrollment(account.id, name);

        if (!outcome.ok) {
          return fixtureResponse(outcome.refusal === 'nameTaken' ? factorNameTaken : tooManyFactors);
        }
        return HttpResponse.json(
          { enrollment: { ...enrollDefault.body.enrollment, factorId: outcome.factorId } },
          { status: enrollDefault.status, headers: noStore },
        );
      }),
    ),
    http.post(
      `${secondFactorPaths.status}/factors/:id/remove`,
      admin((_request, params, { account, token }) => {
        const id = param(params, 'id');

        if (!uuid.test(id)) {
          return fixtureResponse(invalidInput);
        }

        const codeAt = mockSessionCodeAt(token);

        if (codeAt === null || codeAt === undefined || Date.now() - codeAt > recentMs) {
          return fixtureResponse(recentCodeRequired);
        }

        const outcome = removeMockDevice(account.id, id);

        if (outcome === 'notFound') {
          return fixtureResponse(notFound);
        }
        return fixtureResponse(outcome === 'last' ? lastFactor : removeDefault);
      }),
    ),
    http.get(
      '/admin/accounts/:id/second-factor',
      admin((_request, params, { account, token }) => {
        const target = findMockAccount(param(params, 'id'));
        const gated = refuseBySecondFactor(token, account.id);

        if (gated !== null) {
          return gated;
        }
        if (target === undefined) {
          return fixtureResponse(notFound);
        }
        return HttpResponse.json({ secondFactor: { factors: mockDevicesOf(target.id) } }, { headers: noStore });
      }),
    ),
    http.post(
      '/admin/accounts/:id/second-factor/remove',
      admin((_request, params, { account, token }) => {
        const target = findMockAccount(param(params, 'id'));
        const gated = refuseBySecondFactor(token, account.id);

        if (gated !== null) {
          return gated;
        }
        if (target === undefined) {
          return fixtureResponse(notFound);
        }
        if (target.id === account.id) {
          return fixtureResponse(self);
        }
        removeAllMockDevices(target.id);
        return fixtureResponse(accountRemoveDefault);
      }),
    ),
  ];
}
