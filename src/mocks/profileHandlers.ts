import { HttpResponse, http } from 'msw';

import forbidden from '../../contracts/profile/v1/forbidden.json';
import invalidInput from '../../contracts/profile/v1/invalid-input.json';
import nicknameTaken from '../../contracts/profile/v1/nickname-taken.json';
import passwordCurrentWrong from '../../contracts/profile/v1/password.current-wrong.json';
import passwordDefault from '../../contracts/profile/v1/password.default.json';
import passwordWeak from '../../contracts/profile/v1/password.weak.json';
import profileDefault from '../../contracts/profile/v1/profile.default.json';
import unavailable from '../../contracts/profile/v1/unavailable.json';
import { newPasswordError } from '../features/auth/passwordRule';
import { profilePaths } from '../features/perfil/api/profileApi';
import type { Pronoun } from '../features/perfil/api/profileContract';
import { hasExactKeys } from '../lib/json';
import { mockAccessCheck, refuseRequest } from './accessCheck';
import { type MockAccount, anaId, brunoId, mockAccounts } from './mockDirectory';
import {
  type ContractFixture,
  type SessionScenario,
  bearerToken,
  endMockSessionsOf,
  fixtureResponse,
  mockAccountOf,
  noContentResponse,
} from './sessionHandlers';

/**
 * `default`: every account has its nickname (Ana is `@aninha`, «ela», as in the fixtures;
 * Bruno `@bruno`, «ele»). `new`: no account has a nickname or a pronoun yet, so the first
 * sign-in asks for the nickname. `error`: every route answers 503.
 */
export type ProfileScenario = 'default' | 'new' | 'error';

const profileScenarios: readonly ProfileScenario[] = ['default', 'new', 'error'];

export function readProfileScenario(value: string | null): ProfileScenario {
  return profileScenarios.find((scenario) => scenario === value) ?? 'default';
}

/** The current password the mock refuses with `password.current-wrong.json`; any other is right. */
export const mockWrongCurrentPassword = 'senhaerrada';

interface MockProfile {
  nickname: string | null;
  pronoun: Pronoun | null;
}

// Staff and authority words and the reserved prefixes (docs/specs/diaries.md); a sample, enough for the mock.
const reservedWords = ['admin', 'moderador', 'moderadora', 'suporte', 'gestor', 'equipe', 'oficial', 'dono', 'fundador'];
const reservedPrefixes = ['oglab', 'admin', 'suporte'];

const seededProfiles: Readonly<Record<string, MockProfile>> = {
  [anaId]: { nickname: profileDefault.body.profile.nickname, pronoun: 'ela' },
  [brunoId]: { nickname: 'bruno', pronoun: 'ele' },
};

let scenarioInUse: ProfileScenario = 'default';
const profiles = new Map<string, MockProfile>();

/** Back to the scenario's state (after each test, and when the dev worker starts). */
export function resetMockProfiles(scenario: ProfileScenario = 'default'): void {
  scenarioInUse = scenario;
  profiles.clear();
}

function profileOf(account: MockAccount): MockProfile {
  let profile = profiles.get(account.id);

  if (profile === undefined) {
    const seeded = seededProfiles[account.id];
    profile =
      scenarioInUse === 'new' || seeded === undefined ? { nickname: null, pronoun: null } : { ...seeded };
    profiles.set(account.id, profile);
  }
  return profile;
}

function profileBody(account: MockAccount) {
  const { nickname, pronoun } = profileOf(account);

  return {
    profile: {
      // The contract's name is a string; an account without one shows its e-mail's local part.
      displayName: account.displayName ?? account.email.split('@')[0] ?? '',
      email: account.email,
      nickname,
      pronoun,
    },
  };
}

const noStore = { 'Cache-Control': 'no-store' };

function plain(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[._-]/g, '');
}

function nicknameIsTaken(nickname: string, owner: MockAccount): boolean {
  const bare = plain(nickname);

  if (reservedWords.includes(bare) || reservedPrefixes.some((prefix) => bare.startsWith(prefix))) {
    return true;
  }
  return mockAccounts().some((account) => account.id !== owner.id && profileOf(account).nickname === nickname);
}

async function readJson(request: Request, keys: readonly string[]): Promise<Readonly<Record<string, unknown>> | null> {
  const data: unknown = await request.json().catch(() => null);
  return hasExactKeys(data, keys) ? data : null;
}

type Route = (request: Request, account: MockAccount) => Response | Promise<Response>;

/**
 * The routes of `contracts/profile/v1/` over the mock directory, for development and tests.
 * Writes check the origin as og-lab-be does (E2): a cross-site request gets `forbidden.json`.
 */
export function profileHandlers(scenarios: { readonly profile: ProfileScenario; readonly session?: SessionScenario }) {
  const on =
    (route: Route) =>
    async ({ request }: { readonly request: Request }) => {
      if (scenarios.profile === 'error') {
        return fixtureResponse(unavailable);
      }

      const refused = await refuseRequest(request, scenarios.session === 'expired', mockAccessCheck);

      if (refused !== null) {
        return refused;
      }
      if (request.method !== 'GET' && request.headers.get('Sec-Fetch-Site') === 'cross-site') {
        return fixtureResponse(forbidden);
      }

      const account = mockAccountOf(bearerToken(request));
      return account === null ? fixtureResponse(unavailable) : route(request, account);
    };

  return [
    http.get(profilePaths.profile, on((_request, account) => HttpResponse.json(profileBody(account), { headers: noStore }))),
    http.put(
      profilePaths.identity,
      on(async (request, account) => {
        const body = await readJson(request, ['displayName', 'nickname']);
        const displayName = typeof body?.['displayName'] === 'string' ? body['displayName'].normalize('NFC').trim() : '';
        const nickname = typeof body?.['nickname'] === 'string' ? body['nickname'].toLowerCase() : '';

        if (
          displayName === '' ||
          Array.from(displayName).length > 80 ||
          /[\p{Cc}\p{Cf}]/u.test(displayName) ||
          !/^[a-z0-9][a-z0-9_.]{2,19}$/.test(nickname)
        ) {
          return fixtureResponse(invalidInput);
        }
        if (nicknameIsTaken(nickname, account)) {
          return fixtureResponse(nicknameTaken);
        }
        account.displayName = displayName;
        profileOf(account).nickname = nickname;
        return HttpResponse.json(profileBody(account), { headers: noStore });
      }),
    ),
    http.put(
      profilePaths.pronoun,
      on(async (request, account) => {
        const pronoun = (await readJson(request, ['pronoun']))?.['pronoun'];

        if (pronoun !== null && pronoun !== 'ela' && pronoun !== 'ele' && pronoun !== 'elu') {
          return fixtureResponse(invalidInput);
        }
        profileOf(account).pronoun = pronoun;
        return HttpResponse.json(profileBody(account), { headers: noStore });
      }),
    ),
    http.post(
      profilePaths.password,
      on(async (request, account) => {
        const body = await readJson(request, ['currentPassword', 'newPassword']);
        const current = body?.['currentPassword'];
        const next = body?.['newPassword'];

        if (typeof current !== 'string' || typeof next !== 'string' || current === '' || next === '') {
          return fixtureResponse(invalidInput);
        }
        // The current password first, so the rule is never revealed to someone who lacks it.
        if (current === mockWrongCurrentPassword) {
          return fixtureResponse(passwordCurrentWrong);
        }

        const weak: ContractFixture | null =
          newPasswordError(next) !== undefined || /oglab|og lab/i.test(next) || next === current ? passwordWeak : null;

        if (weak !== null) {
          return fixtureResponse(weak);
        }
        endMockSessionsOf(account.id, bearerToken(request));
        return noContentResponse(passwordDefault);
      }),
    ),
  ];
}
