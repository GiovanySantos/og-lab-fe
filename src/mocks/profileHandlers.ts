import { HttpResponse, http } from 'msw';

import erasureAdmin from '../../contracts/profile/v1/erasure.admin.json';
import erasureDefault from '../../contracts/profile/v1/erasure.default.json';
import erasurePasswordWrong from '../../contracts/profile/v1/erasure.password-wrong.json';
import exportDefault from '../../contracts/profile/v1/export.default.json';
import forbidden from '../../contracts/profile/v1/forbidden.json';
import invalidInput from '../../contracts/profile/v1/invalid-input.json';
import nicknameTaken from '../../contracts/profile/v1/nickname-taken.json';
import passwordCurrentWrong from '../../contracts/profile/v1/password.current-wrong.json';
import passwordDefault from '../../contracts/profile/v1/password.default.json';
import passwordWeak from '../../contracts/profile/v1/password.weak.json';
import photoUnusable from '../../contracts/profile/v1/photo.unusable.json';
import legalOutdated from '../../contracts/profile/v1/legal.outdated.json';
import profileDefault from '../../contracts/profile/v1/profile.default.json';
import unavailable from '../../contracts/profile/v1/unavailable.json';
import codeRequired from '../../contracts/second-factor/v1/code-required.json';
import { newPasswordError } from '../features/auth/passwordRule';
import { adminRoleId } from '../features/gestao/api/adminContract';
import { profilePaths } from '../features/perfil/api/profileApi';
import type { Pronoun } from '../features/perfil/api/profileContract';
import { legalVersions } from '../features/legal/legalTexts';
import { hasExactKeys } from '../lib/json';
import { mockAccessCheck, refuseRequest } from './accessCheck';
import { isMockAvatar } from './mediaHandlers';
import { type MockAccount, anaId, brunoId, mockAccounts } from './mockDirectory';
import {
  type ContractFixture,
  type SessionScenario,
  bearerToken,
  endMockSessionsOf,
  fixtureResponse,
  mockAccountOf,
  mockCodeRequired,
  noContentResponse,
} from './sessionHandlers';

/**
 * `default`: every account has its nickname (Ana is `@aninha`, «ela», as in the fixtures;
 * Bruno `@bruno`, «ele»). `new`: no account has a nickname or a pronoun yet, so the first
 * sign-in asks for the nickname. `unnamed`: as `new`, and no account has a name either
 * (`profile.unnamed.json`), so the first sign-in asks for the name too. `terms`: as `default`,
 * but no account has accepted the terms and the privacy notice in force yet, so every signed-in
 * page asks for it first (reading 14); every other scenario reads them accepted. `error`: every
 * route answers 503. An account without a name in the directory (daniel.rocha) always reads `""`.
 */
export type ProfileScenario = 'default' | 'new' | 'unnamed' | 'terms' | 'error';

const profileScenarios: readonly ProfileScenario[] = ['default', 'new', 'unnamed', 'terms', 'error'];

export function readProfileScenario(value: string | null): ProfileScenario {
  return profileScenarios.find((scenario) => scenario === value) ?? 'default';
}

/** The current password the mock refuses with `password.current-wrong.json`; any other is right. */
export const mockWrongCurrentPassword = 'senhaerrada';

interface MockProfile {
  /** True until a name is saved, in the `unnamed` scenario. */
  unnamed: boolean;
  nickname: string | null;
  pronoun: Pronoun | null;
}

// Staff and authority words and the reserved prefixes (docs/specs/diaries.md); a sample, enough for the mock.
const reservedWords = ['admin', 'moderador', 'moderadora', 'suporte', 'gestor', 'equipe', 'oficial', 'dono', 'fundador'];
const reservedPrefixes = ['oglab', 'admin', 'suporte'];

const seededProfiles: Readonly<Record<string, MockProfile>> = {
  [anaId]: { unnamed: false, nickname: profileDefault.body.profile.nickname, pronoun: 'ela' },
  [brunoId]: { unnamed: false, nickname: 'bruno', pronoun: 'ele' },
};

let scenarioInUse: ProfileScenario = 'default';
const profiles = new Map<string, MockProfile>();
/** The accounts that left the activity metrics (reading 12); every other one is counted. */
const leftActivityMetrics = new Set<string>();
/** Each account's photo (reading 13); an account not here has none. */
const photos = new Map<string, string>();
/** The accounts that accepted the versions in force in the `terms` scenario. */
const acceptedLegal = new Set<string>();

/** Back to the scenario's state (after each test, and when the dev worker starts). */
export function resetMockProfiles(scenario: ProfileScenario = 'default'): void {
  scenarioInUse = scenario;
  profiles.clear();
  leftActivityMetrics.clear();
  photos.clear();
  acceptedLegal.clear();
}

function photoBody(account: MockAccount) {
  return { photo: { imageId: photos.get(account.id) ?? null } };
}

function legalBody(account: MockAccount) {
  return { legal: { ...legalVersions, accepted: scenarioInUse !== 'terms' || acceptedLegal.has(account.id) } };
}

function privacyBody(account: MockAccount) {
  return { privacy: { activityMetrics: !leftActivityMetrics.has(account.id) } };
}

function profileOf(account: MockAccount): MockProfile {
  let profile = profiles.get(account.id);

  if (profile === undefined) {
    const seeded = seededProfiles[account.id];
    profile =
      (scenarioInUse === 'default' || scenarioInUse === 'terms') && seeded !== undefined
        ? { ...seeded }
        : { unnamed: scenarioInUse === 'unnamed', nickname: null, pronoun: null };
    profiles.set(account.id, profile);
  }
  return profile;
}

/** The account's nickname in the mock profiles, for the diaries mock; `null` while it has none. */
export function mockNicknameOf(account: MockAccount): string | null {
  return profileOf(account).nickname;
}

function profileBody(account: MockAccount) {
  const { unnamed, nickname, pronoun } = profileOf(account);

  return {
    profile: {
      // An account without a name reads "" (contract, «The model»).
      displayName: unnamed ? '' : (account.displayName ?? ''),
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
    http.get(profilePaths.privacy, on((_request, account) => HttpResponse.json(privacyBody(account), { headers: noStore }))),
    http.put(
      profilePaths.privacy,
      on(async (request, account) => {
        const activityMetrics = (await readJson(request, ['activityMetrics']))?.['activityMetrics'];

        if (typeof activityMetrics !== 'boolean') {
          return fixtureResponse(invalidInput);
        }
        if (activityMetrics) {
          leftActivityMetrics.delete(account.id);
        } else {
          leftActivityMetrics.add(account.id);
        }
        return HttpResponse.json(privacyBody(account), { headers: noStore });
      }),
    ),
    http.get(profilePaths.photo, on((_request, account) => HttpResponse.json(photoBody(account), { headers: noStore }))),
    http.put(
      profilePaths.photo,
      on(async (request, account) => {
        const body = await readJson(request, ['imageId']);
        const imageId = body?.['imageId'];

        if (imageId === null) {
          photos.delete(account.id);
        } else if (typeof imageId !== 'string') {
          return fixtureResponse(invalidInput);
        } else if (imageId !== photos.get(account.id)) {
          // Any avatar the mock handed out, as og-lab-be takes one still pending.
          if (!isMockAvatar(imageId)) {
            return fixtureResponse(photoUnusable);
          }
          photos.set(account.id, imageId);
        }
        return HttpResponse.json(photoBody(account), { headers: noStore });
      }),
    ),
    http.get(
      profilePaths.photos,
      on((request) => {
        const query = new URL(request.url).searchParams;
        const nicknames = (query.get('nicknames') ?? '').split(',').map((nickname) => nickname.toLowerCase());
        const wellFormed = nicknames.length <= 50 && nicknames.every((nickname) => /^[a-z0-9][a-z0-9_.]{2,19}$/.test(nickname));

        if ([...query.keys()].some((key) => key !== 'nicknames') || query.getAll('nicknames').length !== 1 || !wellFormed) {
          return fixtureResponse(invalidInput);
        }

        // One entry per distinct nickname, in order; null for one with no photo or no account (reading 15).
        const found = [...new Set(nicknames)].map((nickname) => {
          const owner = mockAccounts().find((account) => profileOf(account).nickname === nickname);
          return { nickname, imageId: owner === undefined ? null : (photos.get(owner.id) ?? null) };
        });
        return HttpResponse.json({ photos: found }, { headers: noStore });
      }),
    ),
    http.get(profilePaths.legal, on((_request, account) => HttpResponse.json(legalBody(account), { headers: noStore }))),
    http.put(
      profilePaths.legal,
      on(async (request, account) => {
        const body = await readJson(request, ['termsVersion', 'privacyVersion', 'adult']);
        const termsVersion = body?.['termsVersion'];
        const privacyVersion = body?.['privacyVersion'];

        if (typeof termsVersion !== 'string' || typeof privacyVersion !== 'string' || body?.['adult'] !== true) {
          return fixtureResponse(invalidInput);
        }
        if (termsVersion !== legalVersions.termsVersion || privacyVersion !== legalVersions.privacyVersion) {
          return fixtureResponse(legalOutdated);
        }
        acceptedLegal.add(account.id);
        return HttpResponse.json(legalBody(account), { headers: noStore });
      }),
    ),
    // Ana's export, whoever asks: the mock keeps no data of its own to gather.
    http.get(profilePaths.export, on(() => fixtureResponse(exportDefault))),
    http.put(
      profilePaths.identity,
      on(async (request, account) => {
        const body = await readJson(request, ['displayName', 'nickname']);
        const displayName = typeof body?.['displayName'] === 'string' ? body['displayName'].normalize('NFC').trim() : '';
        const nickname = typeof body?.['nickname'] === 'string' ? body['nickname'].toLowerCase() : '';

        if (
          displayName === '' ||
          displayName.length > 64 ||
          /[\p{Cc}\p{Cf}]/u.test(displayName) ||
          !/^[a-z0-9][a-z0-9_.]{2,19}$/.test(nickname)
        ) {
          return fixtureResponse(invalidInput);
        }
        if (nicknameIsTaken(nickname, account)) {
          return fixtureResponse(nicknameTaken);
        }
        account.displayName = displayName;
        profileOf(account).unnamed = false;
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
        // Supabase refuses a new password from an `aal1` session of an account with a device.
        if (mockCodeRequired(bearerToken(request), account.id)) {
          return fixtureResponse(codeRequired);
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
    http.post(
      profilePaths.erasure,
      on(async (request, account) => {
        const password = (await readJson(request, ['password']))?.['password'];

        if (typeof password !== 'string' || password === '') {
          return fixtureResponse(invalidInput);
        }
        if (password === mockWrongCurrentPassword) {
          return fixtureResponse(erasurePasswordWrong);
        }
        if (account.roleIds.includes(adminRoleId)) {
          return fixtureResponse(erasureAdmin);
        }
        // Every session ends, this one included; the mock forgets nothing else.
        endMockSessionsOf(account.id);
        return fixtureResponse(erasureDefault);
      }),
    ),
  ];
}
