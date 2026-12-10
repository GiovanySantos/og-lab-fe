import { HttpResponse, http } from 'msw';

import forbidden from '../../contracts/home/v1/forbidden.json';
import invalidInput from '../../contracts/home/v1/invalid-input.json';
import noContent from '../../contracts/home/v1/no-content.json';
import notFound from '../../contracts/home/v1/not-found.json';
import noticesDefault from '../../contracts/home/v1/notices.default.json';
import rulesPending from '../../contracts/home/v1/rules.pending.json';
import stale from '../../contracts/home/v1/stale.json';
import unavailable from '../../contracts/home/v1/unavailable.json';
import { homePaths } from '../features/inicio/api/homeApi';
import type { Notice, Rules } from '../features/inicio/api/homeContract';
import { hasExactKeys } from '../lib/json';
import { mockAccessCheck, refuseRequest } from './accessCheck';
import { type MockAccount, isMockAdmin } from './mockDirectory';
import {
  type SessionScenario,
  bearerToken,
  fixtureResponse,
  mockAccountOf,
  noContentResponse,
} from './sessionHandlers';

/** `default`: the fixture's four notices, published in the last day; `empty`: none; `error`: 503. */
export type NoticesScenario = 'default' | 'empty' | 'error';

/**
 * `accepted`: the fixture's version 2, accepted by every account; `pending`: the same version,
 * accepted by no one; `none`: no version was ever published; `error`: every rules route answers 503.
 */
export type RulesScenario = 'accepted' | 'pending' | 'none' | 'error';

const noticesScenarios: readonly NoticesScenario[] = ['default', 'empty', 'error'];
const rulesScenarios: readonly RulesScenario[] = ['accepted', 'pending', 'none', 'error'];

export function readNoticesScenario(value: string | null): NoticesScenario {
  return noticesScenarios.find((scenario) => scenario === value) ?? 'default';
}

export function readRulesScenario(value: string | null): RulesScenario {
  return rulesScenarios.find((scenario) => scenario === value) ?? 'accepted';
}

const dayMs = 24 * 60 * 60 * 1000;

interface HomeState {
  notices: Notice[];
  rules: Rules | null;
  /** Who accepted which version, as `${accountId}:${version}`. */
  acceptances: Set<string>;
  /** The version the `accepted` scenario counts as accepted by every account. */
  acceptedByEveryone: number | null;
  nextId: number;
}

/**
 * The fixture's notices moved so the newest was published two hours ago, keeping their spacing,
 * so they are valid whenever the mock runs; `expiresAt` stays `publishedAt` plus 24 hours.
 */
function seededNotices(now: number): Notice[] {
  const newest = Math.max(...noticesDefault.body.notices.map((notice) => Date.parse(notice.publishedAt)));
  const shift = now - 2 * 60 * 60 * 1000 - newest;

  return noticesDefault.body.notices.map((notice) => {
    const published = Date.parse(notice.publishedAt) + shift;
    return { ...notice, publishedAt: new Date(published).toISOString(), expiresAt: new Date(published + dayMs).toISOString() };
  });
}

function seed(notices: NoticesScenario, rules: RulesScenario, now: number): HomeState {
  const current = rules === 'none' ? null : rulesPending.body.rules;

  return {
    notices: notices === 'default' ? seededNotices(now) : [],
    rules: current,
    acceptances: new Set(),
    acceptedByEveryone: rules === 'accepted' && current !== null ? current.version : null,
    nextId: 1,
  };
}

let state: HomeState = seed('default', 'accepted', Date.now());

/** Back to the scenarios' state (after each test, and when the dev worker starts). */
export function resetMockHome(notices: NoticesScenario = 'default', rules: RulesScenario = 'accepted'): void {
  state = seed(notices, rules, Date.now());
}

function valid(now: number): Notice[] {
  return state.notices
    .filter((notice) => Date.parse(notice.expiresAt) > now)
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt) || a.id.localeCompare(b.id));
}

function accepted(account: MockAccount): boolean {
  const version = state.rules?.version;

  return (
    version !== undefined &&
    (state.acceptedByEveryone === version || state.acceptances.has(`${account.id}:${String(version)}`))
  );
}

function rulesBody(account: MockAccount) {
  return { rules: state.rules, accepted: accepted(account) };
}

const noStore = { 'Cache-Control': 'no-store' };

function clean(value: unknown, max: number, lineBreaks: boolean): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const text = value.normalize('NFC').trim();
  const forbiddenCharacter = lineBreaks ? /[\p{Cf}]|(?!\n)\p{Cc}/u : /[\p{Cc}\p{Cf}]/u;
  const length = Array.from(text).length;

  return length === 0 || length > max || forbiddenCharacter.test(text) ? null : text;
}

async function readJson(request: Request, keys: readonly string[]): Promise<Readonly<Record<string, unknown>> | null> {
  const data: unknown = await request.json().catch(() => null);
  return hasExactKeys(data, keys) ? data : null;
}

async function readDraft(request: Request): Promise<{ readonly title: string; readonly text: string } | null> {
  const body = await readJson(request, ['title', 'text']);
  const title = clean(body?.['title'], 80, false);
  const text = clean(body?.['text'], 500, true);

  return title === null || text === null ? null : { title, text };
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function param(params: Readonly<Record<string, string | readonly string[] | undefined>>, name: string): string {
  const value = params[name];
  return typeof value === 'string' ? value : '';
}

type Params = Readonly<Record<string, string | readonly string[] | undefined>>;
type Route = (request: Request, account: MockAccount, params: Params) => Response | Promise<Response>;

function mockId(): string {
  state.nextId += 1;
  return `00000000-0000-4000-8000-${String(state.nextId).padStart(12, '0')}`;
}

/**
 * The routes of `contracts/home/v1/` over an in-memory board and rules, for development and
 * tests. No `delay()`, so tests can run them under fake timers.
 */
export function homeHandlers(scenarios: {
  readonly notices: NoticesScenario;
  readonly rules: RulesScenario;
  readonly session?: SessionScenario;
}) {
  const guard =
    (area: 'notices' | 'rules', role: 'member' | 'admin', route: Route) =>
    async ({ request, params }: { readonly request: Request; readonly params: Params }) => {
      if ((area === 'notices' ? scenarios.notices : scenarios.rules) === 'error') {
        return fixtureResponse(unavailable);
      }

      const refused = await refuseRequest(request, scenarios.session === 'expired', mockAccessCheck);

      if (refused !== null) {
        return refused;
      }

      const account = mockAccountOf(bearerToken(request));

      if (account === null) {
        return fixtureResponse(unavailable);
      }
      if (
        (request.method !== 'GET' && request.headers.get('Sec-Fetch-Site') === 'cross-site') ||
        (role === 'admin' && !isMockAdmin(account))
      ) {
        return fixtureResponse(forbidden);
      }
      return route(request, account, params);
    };

  return [
    http.get(
      homePaths.notices,
      guard('notices', 'member', () => HttpResponse.json({ notices: valid(Date.now()) }, { headers: noStore })),
    ),
    http.post(
      homePaths.notices,
      guard('notices', 'admin', async (request) => {
        const draft = await readDraft(request);

        if (draft === null) {
          return fixtureResponse(invalidInput);
        }

        const now = Date.now();
        const notice: Notice = {
          id: mockId(),
          ...draft,
          publishedAt: new Date(now).toISOString(),
          expiresAt: new Date(now + dayMs).toISOString(),
        };
        state.notices.push(notice);
        return HttpResponse.json({ notice }, { status: 201, headers: noStore });
      }),
    ),
    http.put(
      `${homePaths.notices}/:id`,
      guard('notices', 'admin', async (request, _account, params) => {
        const id = param(params, 'id');
        const draft = await readDraft(request);

        if (!uuidPattern.test(id) || draft === null) {
          return fixtureResponse(invalidInput);
        }

        const index = state.notices.findIndex((notice) => notice.id === id && Date.parse(notice.expiresAt) > Date.now());
        const current = state.notices[index];

        if (current === undefined) {
          return fixtureResponse(notFound);
        }

        // An edit never moves the dates (readings chosen 1).
        const notice: Notice = { ...current, ...draft };
        state.notices[index] = notice;
        return HttpResponse.json({ notice }, { headers: noStore });
      }),
    ),
    http.delete(
      `${homePaths.notices}/:id`,
      guard('notices', 'admin', (_request, _account, params) => {
        const id = param(params, 'id');

        if (!uuidPattern.test(id)) {
          return fixtureResponse(invalidInput);
        }

        const before = state.notices.length;
        state.notices = state.notices.filter((notice) => notice.id !== id || Date.parse(notice.expiresAt) <= Date.now());
        return state.notices.length === before ? fixtureResponse(notFound) : noContentResponse(noContent);
      }),
    ),
    http.get(
      homePaths.rules,
      guard('rules', 'member', (_request, account) => HttpResponse.json(rulesBody(account), { headers: noStore })),
    ),
    http.put(
      homePaths.rules,
      guard('rules', 'admin', async (request, account) => {
        const body = await readJson(request, ['text', 'expectedVersion']);
        const text = clean(body?.['text'], 10_000, true);
        const expected = body?.['expectedVersion'];

        if (text === null || typeof expected !== 'number' || !Number.isInteger(expected) || expected < 0) {
          return fixtureResponse(invalidInput);
        }
        if (expected !== (state.rules?.version ?? 0)) {
          return fixtureResponse(stale);
        }
        if (state.rules?.text !== text) {
          // Every published change is a new version, and counts as the admin's acceptance.
          state.rules = { version: expected + 1, text, publishedAt: new Date().toISOString() };
          state.acceptances.add(`${account.id}:${String(state.rules.version)}`);
        }
        return HttpResponse.json(rulesBody(account), { headers: noStore });
      }),
    ),
    http.post(
      homePaths.acceptRules,
      guard('rules', 'member', async (request, account) => {
        const version = (await readJson(request, ['version']))?.['version'];

        if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
          return fixtureResponse(invalidInput);
        }
        if (state.rules?.version !== version) {
          return fixtureResponse(stale);
        }
        state.acceptances.add(`${account.id}:${String(version)}`);
        return noContentResponse(noContent);
      }),
    ),
  ];
}

/** Tests: publishes a new version of the rules, as another admin would, while a page is open. */
export function publishMockRules(text: string): void {
  state.rules = { version: (state.rules?.version ?? 0) + 1, text, publishedAt: new Date().toISOString() };
}

/** Tests: removes a notice, as another admin or its expiry would, behind the page's back. */
export function removeMockNotice(id: string): void {
  state.notices = state.notices.filter((notice) => notice.id !== id);
}

/** Tests: the board as it is now. */
export function mockNotices(): readonly Notice[] {
  return state.notices;
}
