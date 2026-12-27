import { HttpResponse, http } from 'msw';

import forbidden from '../../contracts/community/v1/forbidden.json';
import groupTaken from '../../contracts/community/v1/group-taken.json';
import imageUnusable from '../../contracts/community/v1/image-unusable.json';
import invalidInput from '../../contracts/community/v1/invalid-input.json';
import managedTabDeleted from '../../contracts/community/v1/managed-tab.deleted.json';
import messagesDefault from '../../contracts/community/v1/messages.default.json';
import nameTaken from '../../contracts/community/v1/name-taken.json';
import nicknameRequired from '../../contracts/community/v1/nickname-required.json';
import noContent from '../../contracts/community/v1/no-content.json';
import notFound from '../../contracts/community/v1/not-found.json';
import pinnedDefault from '../../contracts/community/v1/pinned.default.json';
import pinsFull from '../../contracts/community/v1/pins-full.json';
import rateLimited from '../../contracts/community/v1/rate-limited.json';
import tabDefault from '../../contracts/community/v1/tab.default.json';
import tabsDefault from '../../contracts/community/v1/tabs.default.json';
import unavailable from '../../contracts/community/v1/unavailable.json';
import reportsDefault from '../../contracts/diaries/v1/reports.default.json';
import type { AccessAction } from '../features/access/accessContract';
import { communityPaths } from '../features/comunidade/api/communityPaths';
import { type CommunityMessage, type CommunityTab, type ManagedTab, slugOf } from '../features/comunidade/api/communityContract';
import { parseReports } from '../features/gestao/reports/reportsContract';
import type { MessageImage } from '../features/media/api/messageImage';
import { hasExactKeys } from '../lib/json';
import { mockAccessCheck, refuseRequest } from './accessCheck';
import { decide } from './accessStore';
import { mockPinnedDiscussionCount } from './discussionsHandlers';
import { mockAttachMessageImage } from './mediaHandlers';
import { type MockAccount, anaId, isMockAdmin } from './mockDirectory';
import { mockNicknameOf } from './profileHandlers';
import { refuseBySecondFactor } from './secondFactorGate';
import { type SessionScenario, bearerToken, fixtureResponse, mockAccountOf, noContentResponse } from './sessionHandlers';

/**
 * `default`: the twelve tabs of `tabs.default.json`, with the fixtures' feed in «Encontros e
 * eventos» and a message in «Apresente-se», «Mural de recados» and «Boteco»; `quiet`: the twelve
 * tabs, none with a message; `empty`: no tab the reader may see (`tabs.empty.json`); `error`:
 * every community route answers 503.
 */
export type CommunityScenario = 'default' | 'quiet' | 'empty' | 'error';

/** Every write answers this: `default` lets them through. */
export type CommunityWriteScenario = 'default' | 'forbidden' | 'rate-limited' | 'error';

const communityScenarios: readonly CommunityScenario[] = ['default', 'quiet', 'empty', 'error'];
const writeScenarios: readonly CommunityWriteScenario[] = ['default', 'forbidden', 'rate-limited', 'error'];

export function readCommunityScenario(value: string | null): CommunityScenario {
  return communityScenarios.find((scenario) => scenario === value) ?? 'default';
}

export function readCommunityWriteScenario(value: string | null): CommunityWriteScenario {
  return writeScenarios.find((scenario) => scenario === value) ?? 'default';
}

interface StoredTab {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly group: { readonly id: string; readonly name: string };
}

interface StoredMessage {
  readonly id: string;
  readonly tabId: string;
  readonly author: string;
  text: string;
  /** The message's one image, which never changes until a removal deletes it (readings chosen 8). */
  image: MessageImage | null;
  readonly createdAt: string;
  editedAt: string | null;
  removal: { readonly by: string; readonly reason: string } | null;
}

interface State {
  /** `empty`: the tabs exist, but none is open to the reader's view. */
  hidden: boolean;
  /** The groups and tabs in their order: the seeded ones, then the admins' (readings chosen 12). */
  groups: { readonly id: string; readonly name: string }[];
  tabs: StoredTab[];
  /** The archived tabs' ids (readings chosen 13). */
  archived: Set<string>;
  messages: StoredMessage[];
  /** When each account last read each tab, as `${accountId}:${tabId}`. */
  reads: Map<string, string>;
  /** Each account's pinned tabs, the most recent last. */
  pins: Map<string, string[]>;
  /** Open reports, by `${reporterKey}:${messageId}`: the reporter's account id, or `seed:<nickname>`. */
  reports: Map<string, { readonly messageId: string; readonly reporter: string; readonly at: string }>;
  feedVersions: Map<string, number>;
  messageVersions: Map<string, number>;
  deletions: { readonly tabId: string; readonly messageId: string; readonly version: number }[];
  /** The removals, for the tests: what the audit log would hold. */
  removals: { readonly messageId: string; readonly by: string; readonly reason: string }[];
  nextId: number;
}

/** The twelve tabs and three groups og-lab-be's migration seeds, in order (readings chosen 2). */
const seededTabs: readonly StoredTab[] = tabsDefault.body.tabs.map(({ id, name, description, group }) => ({ id, name, description, group }));

const uuid = (n: number) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;

/** The fixture's reported message in «Boteco» (`contracts/diaries/v1/reports.default.json`, readings chosen 20). */
const reportedEntry = parseReports(reportsDefault.body).flatMap((entry) => (entry.source === 'community' ? [entry] : []))[0];

/** The newest message of each listed tab of the fixture, as a stored message. */
function lastMessagesOfFixture(): StoredMessage[] {
  return tabsDefault.body.tabs.flatMap((tab, index) => {
    const last = tab.lastMessage;

    if (last === null || tab.id === tabDefault.body.tab.id) {
      return [];
    }
    return [
      {
        id: uuid(0x7000 + index),
        tabId: tab.id,
        author: last.author.nickname,
        text: last.text ?? 'Passo contato de fornecedor, chama no privado.',
        image: null,
        createdAt: last.createdAt,
        editedAt: null,
        removal: last.removed ? { by: 'moderacao', reason: 'Venda não é permitida.' } : null,
      },
    ];
  });
}

function seed(scenario: CommunityScenario): State {
  const state: State = {
    hidden: scenario === 'empty',
    groups: seededTabs.flatMap((tab, index) => (seededTabs.findIndex((item) => item.group.id === tab.group.id) === index ? [tab.group] : [])),
    tabs: [...seededTabs],
    archived: new Set(),
    messages: [],
    reads: new Map(),
    pins: new Map(),
    reports: new Map(),
    feedVersions: new Map(),
    messageVersions: new Map(),
    deletions: [],
    removals: [],
    nextId: 1,
  };

  if (scenario !== 'default') {
    return state;
  }

  const feedTab = tabDefault.body.tab.id;

  for (const item of messagesDefault.body.messages) {
    state.messages.push({
      id: item.id,
      tabId: feedTab,
      author: item.author.nickname,
      text: item.text ?? 'Vende-se clone, chama no privado.',
      image: item.image,
      createdAt: item.createdAt,
      editedAt: item.editedAt,
      removal: item.removed ? { by: 'moderacao', reason: 'Venda não é permitida.' } : null,
    });
  }
  state.messages.push(...lastMessagesOfFixture());
  if (reportedEntry !== undefined) {
    state.messages.push({
      id: reportedEntry.messageId,
      tabId: reportedEntry.tab.id,
      author: reportedEntry.author.nickname,
      text: reportedEntry.text,
      image: reportedEntry.image,
      createdAt: reportedEntry.sentAt,
      editedAt: null,
      removal: null,
    });
    for (const [index, reporter] of reportedEntry.reporters.entries()) {
      const at = index === 0 ? reportedEntry.firstReportedAt : reportedEntry.lastReportedAt;
      state.reports.set(`seed:${reporter}:${reportedEntry.messageId}`, { messageId: reportedEntry.messageId, reporter, at });
    }
  }
  state.messages.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  for (const message of state.messages) {
    touchIn(state, message);
  }
  // Ana's reads and pin, so her tabs read as `tabs.default.json` and `pinned.default.json` say.
  for (const tab of tabsDefault.body.tabs) {
    state.reads.set(`${anaId}:${tab.id}`, tab.hasNew ? '2026-12-01T00:00:00.000Z' : '2026-12-23T00:00:00.000Z');
  }
  state.pins.set(
    anaId,
    pinnedDefault.body.tabs.map((tab) => tab.id),
  );
  return state;
}

function touchIn(target: State, message: StoredMessage): void {
  const version = (target.feedVersions.get(message.tabId) ?? 0) + 1;

  target.feedVersions.set(message.tabId, version);
  target.messageVersions.set(message.id, version);
}

let state: State = seed('default');

/** Back to the scenario's state (after each test, and when the dev worker starts). */
export function resetMockCommunity(scenario: CommunityScenario = 'default'): void {
  state = seed(scenario);
}

function touch(message: StoredMessage): void {
  touchIn(state, message);
}

function mockId(): string {
  state.nextId += 1;
  return uuid(0x9200_0000 + state.nextId);
}

interface Reader {
  readonly account: MockAccount;
  readonly nickname: string | null;
}

/** An archived tab: `view` for admins alone, nothing else for anyone (readings chosen 13). */
const can = (reader: Reader, tabId: string, action: AccessAction) =>
  !state.hidden &&
  (state.archived.has(tabId) ? action === 'view' && isMockAdmin(reader.account) : decide(reader.account.id, `comunidade.${tabId}`, action).allowed);

const weekMs = 7 * 24 * 60 * 60 * 1000;

function tabBody(tab: StoredTab, reader: Reader): CommunityTab {
  const inTab = state.messages.filter((item) => item.tabId === tab.id);
  const last = inTab.at(-1);
  const live = inTab.filter((item) => item.removal === null);
  const seen = state.reads.get(`${reader.account.id}:${tab.id}`) ?? new Date(Date.now() - weekMs).toISOString();

  return {
    id: tab.id,
    name: tab.name,
    description: tab.description,
    group: tab.group,
    lastMessage:
      last === undefined
        ? null
        : {
            author: { nickname: last.author },
            text: last.removal === null ? last.text : null,
            hasImage: last.removal === null && last.image !== null,
            removed: last.removal !== null,
            createdAt: last.createdAt,
          },
    lastActivityAt: live.at(-1)?.createdAt ?? null,
    hasNew: live.some((item) => item.author !== reader.nickname && item.createdAt > seen),
    pinned: (state.pins.get(reader.account.id) ?? []).includes(tab.id),
    canPost: can(reader, tab.id, 'participate'),
  };
}

function messageBody(message: StoredMessage, reader: Reader): CommunityMessage {
  const mine = message.author === reader.nickname;

  if (message.removal !== null) {
    return {
      id: message.id,
      author: { nickname: message.author },
      text: null,
      image: null,
      createdAt: message.createdAt,
      editedAt: message.editedAt,
      removed: true,
      canEdit: false,
      canDelete: false,
      canReport: false,
      canRemove: false,
    };
  }
  return {
    id: message.id,
    author: { nickname: message.author },
    text: message.text,
    image: message.image,
    createdAt: message.createdAt,
    editedAt: message.editedAt,
    removed: false,
    canEdit: mine,
    canDelete: mine,
    canReport: !mine && can(reader, message.tabId, 'participate'),
    canRemove: can(reader, message.tabId, 'moderate'),
  };
}

const noStore = { 'Cache-Control': 'no-store' };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const lowerUuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const slugPattern = /^[a-z0-9-]{1,40}$/;

function cleanOne(value: unknown, min: number, max: number, lineBreaks: boolean): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const text = value.normalize('NFC').trim();
  const forbiddenCharacter = lineBreaks ? /[\p{Cf}]|(?!\n)\p{Cc}/u : /[\p{Cc}\p{Cf}]/u;
  const length = Array.from(text).length;

  return length < min || length > max || forbiddenCharacter.test(text) ? null : text;
}

/** A text that may be empty, as beside an image: 0 to `max` characters after NFC and trimming. */
function cleanOptional(value: unknown, max: number): string | null {
  return typeof value === 'string' && value.normalize('NFC').trim() === '' ? '' : cleanOne(value, 1, max, true);
}

async function readJson(request: Request, keys: readonly string[]): Promise<Readonly<Record<string, unknown>> | null> {
  const data: unknown = await request.json().catch(() => null);
  return hasExactKeys(data, keys) ? data : null;
}

/** `{ "text" }` or `{ "text", "imageId" }`: the text (empty beside an image) and the id; `null` for any other body. */
async function readPost(request: Request): Promise<{ readonly text: string | null; readonly imageId: string | null | undefined } | null> {
  const data: unknown = await request.json().catch(() => null);

  if (hasExactKeys(data, ['text', 'imageId'])) {
    const imageId = data['imageId'];
    return {
      text: cleanOptional(data['text'], 4000),
      imageId: typeof imageId === 'string' && lowerUuidPattern.test(imageId) ? imageId : undefined,
    };
  }
  return hasExactKeys(data, ['text']) ? { text: cleanOne(data['text'], 1, 4000, true), imageId: null } : null;
}

type Params = Readonly<Record<string, string | readonly string[] | undefined>>;
type Route = (request: Request, reader: Reader, params: Params) => Response | Promise<Response>;

function param(params: Params, name: string): string {
  const value = params[name];
  return typeof value === 'string' ? value : '';
}

const cursorOf = (offset: number) => `p${String(offset)}`;

function offsetOf(cursor: string | null): number | null {
  if (cursor === null) {
    return 0;
  }
  const match = /^p(\d{1,6})$/.exec(cursor);
  return match === null ? null : Number(match[1]);
}

const feedPageSize = 50;
const maxFeedChanges = 100;
/** At most 10 pinned feeds of every kind, the discussions' included (readings chosen 5). */
const maxPins = 10;

function closeReports(messageId: string): void {
  for (const [key, report] of state.reports) {
    if (report.messageId === messageId) {
      state.reports.delete(key);
    }
  }
}

/** The moderation's removal: the message stays as a placeholder, its image goes (readings chosen 6 and 8). */
function removeMessage(message: StoredMessage, by: string, reason: string): void {
  message.removal = { by, reason };
  message.image = null;
  state.removals.push({ messageId: message.id, by, reason });
  touch(message);
  closeReports(message.id);
}

function managedBody(tab: StoredTab): ManagedTab {
  const inTab = state.messages.filter((item) => item.tabId === tab.id);

  return {
    id: tab.id,
    name: tab.name,
    description: tab.description,
    group: tab.group,
    archived: state.archived.has(tab.id),
    messageCount: inTab.length,
    imageCount: inTab.filter((item) => item.image !== null).length,
  };
}

/** A new tab's input (readings chosen 12): its name, description and place, or `null` when off-contract. */
async function readNewTab(
  request: Request,
): Promise<{ readonly name: string; readonly description: string; readonly groupId: string | null; readonly groupName: string | null } | null> {
  const data: unknown = await request.json().catch(() => null);
  const byId = hasExactKeys(data, ['name', 'description', 'groupId']);

  if (!byId && !hasExactKeys(data, ['name', 'description', 'groupName'])) {
    return null;
  }

  const name = cleanOne(data['name'], 1, 40, false);
  const description = typeof data['description'] === 'string' && data['description'].trim() === '' ? '' : cleanOne(data['description'], 1, 300, false);
  const groupId = byId && typeof data['groupId'] === 'string' && slugPattern.test(data['groupId']) ? data['groupId'] : null;
  const groupName = byId ? null : cleanOne(data['groupName'], 1, 60, false);

  if (name === null || slugOf(name) === '' || description === null || (byId ? groupId === null : groupName === null || slugOf(groupName) === '')) {
    return null;
  }
  return { name, description, groupId, groupName };
}

/** Deletes a tab and every trace of it: messages, reads, pins, reports, versions, an emptied group (readings chosen 12). */
function deleteTab(tabId: string): void {
  const gone = new Set(state.messages.filter((item) => item.tabId === tabId).map((item) => item.id));
  const tab = state.tabs.find((item) => item.id === tabId);

  state.messages = state.messages.filter((item) => item.tabId !== tabId);
  for (const messageId of gone) {
    closeReports(messageId);
    state.messageVersions.delete(messageId);
  }
  for (const key of [...state.reads.keys()].filter((item) => item.endsWith(`:${tabId}`))) {
    state.reads.delete(key);
  }
  for (const [account, pinned] of state.pins) {
    state.pins.set(
      account,
      pinned.filter((id) => id !== tabId),
    );
  }
  state.feedVersions.delete(tabId);
  state.deletions = state.deletions.filter((item) => item.tabId !== tabId);
  state.removals = state.removals.filter((item) => !gone.has(item.messageId));
  state.archived.delete(tabId);
  state.tabs = state.tabs.filter((item) => item.id !== tabId);
  if (tab !== undefined && !state.tabs.some((item) => item.group.id === tab.group.id)) {
    state.groups = state.groups.filter((group) => group.id !== tab.group.id);
  }
}

/**
 * The routes of `contracts/community/v1/` over an in-memory store, for development and tests.
 * Access is decided by the access mock (`accessStore.ts`) on each tab's page, as og-lab-be does.
 * No `delay()`, so tests can run them under fake timers.
 */
export function communityHandlers(scenarios: {
  readonly community: CommunityScenario;
  readonly writes?: CommunityWriteScenario;
  readonly session?: SessionScenario;
}) {
  const writes = scenarios.writes ?? 'default';

  const guard =
    (route: Route) =>
    async ({ request, params }: { readonly request: Request; readonly params: Params }) => {
      if (scenarios.community === 'error') {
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
      if (request.method !== 'GET') {
        if (request.headers.get('Sec-Fetch-Site') === 'cross-site' || writes === 'forbidden') {
          return fixtureResponse(forbidden);
        }
        if (writes === 'rate-limited') {
          return fixtureResponse(rateLimited);
        }
        if (writes === 'error') {
          return fixtureResponse(unavailable);
        }
      }
      return route(request, { account, nickname: mockNicknameOf(account) }, params);
    };

  /** The tab named by the path, if the reader may view it, or the answer that refuses it. */
  const findTab = (params: Params, reader: Reader): StoredTab | Response => {
    const id = param(params, 'tabId');

    if (!slugPattern.test(id)) {
      return fixtureResponse(invalidInput);
    }

    const tab = state.tabs.find((item) => item.id === id);

    return tab === undefined || !can(reader, tab.id, 'view') ? fixtureResponse(notFound) : tab;
  };

  /** Both the tab and the message of the path, or the answer that refuses them. */
  const findBoth = (params: Params, reader: Reader): readonly [StoredTab, StoredMessage] | Response => {
    const tab = findTab(params, reader);

    if (tab instanceof Response) {
      return tab;
    }

    const id = param(params, 'messageId');

    if (!uuidPattern.test(id)) {
      return fixtureResponse(invalidInput);
    }

    const message = state.messages.find((item) => item.id === id && item.tabId === tab.id);

    return message === undefined ? fixtureResponse(notFound) : [tab, message];
  };

  const tabAnswer = (tab: StoredTab, reader: Reader) => HttpResponse.json({ tab: tabBody(tab, reader) }, { headers: noStore });

  const messageAnswer = (message: StoredMessage, reader: Reader, status = 200) =>
    HttpResponse.json({ message: messageBody(message, reader) }, { status, headers: noStore });

  const tabPath = `${communityPaths.tabs}/:tabId`;
  const messagePath = `${tabPath}/messages/:messageId`;

  /** The admins' routes: the member's checks, then the admin role and the second factor (readings chosen 12). */
  const adminGuard =
    (route: (request: Request, params: Params) => Response | Promise<Response>) =>
    async ({ request, params }: { readonly request: Request; readonly params: Params }) => {
      if (scenarios.community === 'error') {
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

      if (account === null || !isMockAdmin(account) || (request.method !== 'GET' && writes === 'forbidden')) {
        return fixtureResponse(forbidden);
      }

      const secondFactor = refuseBySecondFactor(bearerToken(request), account.id);

      if (secondFactor !== null) {
        return secondFactor;
      }
      if (request.method !== 'GET' && writes === 'rate-limited') {
        return fixtureResponse(rateLimited);
      }
      if (request.method !== 'GET' && writes === 'error') {
        return fixtureResponse(unavailable);
      }
      return route(request, params);
    };

  /** The tab of an admin's path, archived ones included, or the answer that refuses it. */
  const managedTab = (params: Params): StoredTab | Response => {
    const id = param(params, 'tabId');

    if (!slugPattern.test(id)) {
      return fixtureResponse(invalidInput);
    }
    return state.tabs.find((item) => item.id === id) ?? fixtureResponse(notFound);
  };

  const managedAnswer = (tab: StoredTab, status = 200) => HttpResponse.json({ tab: managedBody(tab) }, { status, headers: noStore });

  return [
    http.get(
      communityPaths.managed,
      adminGuard(() => HttpResponse.json({ groups: state.groups, tabs: state.tabs.map(managedBody) }, { headers: noStore })),
    ),
    http.post(
      communityPaths.managed,
      adminGuard(async (request) => {
        const input = await readNewTab(request);

        if (input === null) {
          return fixtureResponse(invalidInput);
        }

        const id = slugOf(input.name);
        const group =
          input.groupId === null ? { id: slugOf(input.groupName ?? ''), name: input.groupName ?? '' } : state.groups.find((item) => item.id === input.groupId);

        if (group === undefined) {
          return fixtureResponse(notFound);
        }
        if (state.tabs.some((item) => item.id === id)) {
          return fixtureResponse(nameTaken);
        }
        if (input.groupId === null && state.groups.some((item) => item.id === group.id)) {
          return fixtureResponse(groupTaken);
        }

        const tab: StoredTab = { id, name: input.name, description: input.description, group };
        const last = state.tabs.findLastIndex((item) => item.group.id === group.id);

        if (input.groupId === null) {
          state.groups.push(group);
        }
        state.tabs.splice(last === -1 ? state.tabs.length : last + 1, 0, tab);
        return managedAnswer(tab, 201);
      }),
    ),
    http.put(
      `${communityPaths.managed}/:tabId/archived`,
      adminGuard(async (request, params) => {
        const archived = (await readJson(request, ['archived']))?.['archived'];
        const tab = managedTab(params);

        if (tab instanceof Response) {
          return tab;
        }
        if (typeof archived !== 'boolean') {
          return fixtureResponse(invalidInput);
        }
        if (archived) {
          state.archived.add(tab.id);
        } else {
          state.archived.delete(tab.id);
        }
        return managedAnswer(tab);
      }),
    ),
    http.delete(
      `${communityPaths.managed}/:tabId`,
      adminGuard((_request, params) => {
        const tab = managedTab(params);

        if (tab instanceof Response) {
          return tab;
        }
        deleteTab(tab.id);
        return noContentResponse(managedTabDeleted);
      }),
    ),
    http.get(
      communityPaths.tabs,
      guard((_request, reader) =>
        HttpResponse.json({ tabs: state.tabs.filter((tab) => can(reader, tab.id, 'view')).map((tab) => tabBody(tab, reader)) }, { headers: noStore }),
      ),
    ),
    http.get(
      communityPaths.pinned,
      guard((_request, reader) => {
        const pinned = [...(state.pins.get(reader.account.id) ?? [])]
          .reverse()
          .map((id) => state.tabs.find((tab) => tab.id === id))
          .filter((tab): tab is StoredTab => tab !== undefined && can(reader, tab.id, 'view'));

        return HttpResponse.json({ tabs: pinned.map((tab) => tabBody(tab, reader)) }, { headers: noStore });
      }),
    ),
    http.get(
      tabPath,
      guard((_request, reader, params) => {
        const tab = findTab(params, reader);
        return tab instanceof Response ? tab : tabAnswer(tab, reader);
      }),
    ),
    http.put(
      `${tabPath}/pin`,
      guard(async (request, reader, params) => {
        const tab = findTab(params, reader);

        if (tab instanceof Response) {
          return tab;
        }

        const pinned = (await readJson(request, ['pinned']))?.['pinned'];
        const current = state.pins.get(reader.account.id) ?? [];

        if (typeof pinned !== 'boolean') {
          return fixtureResponse(invalidInput);
        }
        if (pinned && !current.includes(tab.id)) {
          if (current.length + mockPinnedDiscussionCount(reader.account.id) >= maxPins) {
            return fixtureResponse(pinsFull);
          }
          state.pins.set(reader.account.id, [...current, tab.id]);
        } else if (!pinned) {
          state.pins.set(
            reader.account.id,
            current.filter((id) => id !== tab.id),
          );
        }
        return tabAnswer(tab, reader);
      }),
    ),
    http.post(
      `${tabPath}/read`,
      guard((_request, reader, params) => {
        const tab = findTab(params, reader);

        if (tab instanceof Response) {
          return tab;
        }
        state.reads.set(`${reader.account.id}:${tab.id}`, new Date().toISOString());
        return noContentResponse(noContent);
      }),
    ),
    http.get(
      `${tabPath}/messages`,
      guard((request, reader, params) => {
        const tab = findTab(params, reader);

        if (tab instanceof Response) {
          return tab;
        }

        const url = new URL(request.url);
        const keys = [...url.searchParams.keys()];
        const before = offsetOf(url.searchParams.get('before'));

        if (keys.some((key) => key !== 'before') || keys.length > 1 || before === null) {
          return fixtureResponse(invalidInput);
        }

        const newestFirst = state.messages
          .filter((item) => item.tabId === tab.id)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
        const page = newestFirst.slice(before, before + feedPageSize).reverse();
        const next = before + feedPageSize < newestFirst.length ? cursorOf(before + feedPageSize) : null;

        return HttpResponse.json({ messages: page.map((item) => messageBody(item, reader)), nextBefore: next }, { headers: noStore });
      }),
    ),
    http.get(
      `${tabPath}/changes`,
      guard((request, reader, params) => {
        const tab = findTab(params, reader);

        if (tab instanceof Response) {
          return tab;
        }

        const url = new URL(request.url);
        const keys = [...url.searchParams.keys()];
        const since = url.searchParams.get('since');
        const current = state.feedVersions.get(tab.id) ?? 0;
        const feedVersion = String(current);

        if (keys.some((key) => key !== 'since') || keys.length > 1 || (since !== null && !/^(0|[1-9][0-9]{0,17})$/.test(since))) {
          return fixtureResponse(invalidInput);
        }
        if (since === null) {
          return HttpResponse.json({ feedVersion, reset: false, messages: [], deletedIds: [] }, { headers: noStore });
        }

        const from = Number(since);
        const messages = state.messages
          .filter((item) => item.tabId === tab.id && (state.messageVersions.get(item.id) ?? 0) > from)
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
        const deletedIds = state.deletions.filter((item) => item.tabId === tab.id && item.version > from).map((item) => item.messageId);
        const reset = from > current || messages.length + deletedIds.length > maxFeedChanges;

        return HttpResponse.json(
          {
            feedVersion,
            reset,
            messages: reset ? [] : messages.map((item) => messageBody(item, reader)),
            deletedIds: reset ? [] : deletedIds,
          },
          { headers: noStore },
        );
      }),
    ),
    http.post(
      `${tabPath}/messages`,
      guard(async (request, reader, params) => {
        const tab = findTab(params, reader);

        if (tab instanceof Response) {
          return tab;
        }

        const post = await readPost(request);

        if (post === null || post.text === null || post.imageId === undefined) {
          return fixtureResponse(invalidInput);
        }
        if (!can(reader, tab.id, 'participate')) {
          return fixtureResponse(forbidden);
        }
        if (reader.nickname === null) {
          return fixtureResponse(nicknameRequired);
        }

        // A refused post attaches nothing: the image is attached only once every other check passed.
        const image = post.imageId === null ? null : mockAttachMessageImage(post.imageId);

        if (image === null && post.imageId !== null) {
          return fixtureResponse(imageUnusable);
        }

        const message: StoredMessage = {
          id: mockId(),
          tabId: tab.id,
          author: reader.nickname,
          text: post.text,
          image,
          createdAt: new Date().toISOString(),
          editedAt: null,
          removal: null,
        };
        state.messages.push(message);
        touch(message);
        return messageAnswer(message, reader, 201);
      }),
    ),
    http.put(
      messagePath,
      guard(async (request, reader, params) => {
        const found = findBoth(params, reader);

        if (found instanceof Response) {
          return found;
        }

        const [, message] = found;
        const raw = (await readJson(request, ['text']))?.['text'];
        // A message with an image may be left with no text (readings chosen 8).
        const text = message.image === null ? cleanOne(raw, 1, 4000, true) : cleanOptional(raw, 4000);

        if (text === null) {
          return fixtureResponse(invalidInput);
        }
        if (message.author !== reader.nickname || message.removal !== null || state.archived.has(message.tabId)) {
          return fixtureResponse(forbidden);
        }
        if (message.text !== text) {
          message.text = text;
          message.editedAt = new Date().toISOString();
          touch(message);
        }
        return messageAnswer(message, reader);
      }),
    ),
    http.delete(
      messagePath,
      guard((_request, reader, params) => {
        const found = findBoth(params, reader);

        if (found instanceof Response) {
          return found;
        }

        const [tab, message] = found;

        if (message.author !== reader.nickname || message.removal !== null || state.archived.has(tab.id)) {
          return fixtureResponse(forbidden);
        }
        const version = (state.feedVersions.get(tab.id) ?? 0) + 1;
        state.feedVersions.set(tab.id, version);
        state.deletions.push({ tabId: tab.id, messageId: message.id, version });
        state.messages = state.messages.filter((item) => item.id !== message.id);
        closeReports(message.id);
        return noContentResponse(noContent);
      }),
    ),
    http.post(
      `${messagePath}/removal`,
      guard(async (request, reader, params) => {
        const found = findBoth(params, reader);

        if (found instanceof Response) {
          return found;
        }

        const [tab, message] = found;
        const reason = cleanOne((await readJson(request, ['reason']))?.['reason'], 1, 500, false);

        if (reason === null) {
          return fixtureResponse(invalidInput);
        }
        if (!can(reader, tab.id, 'moderate') || message.removal !== null) {
          return fixtureResponse(forbidden);
        }
        removeMessage(message, reader.nickname ?? reader.account.id, reason);
        return noContentResponse(noContent);
      }),
    ),
    http.post(
      `${messagePath}/reports`,
      guard((_request, reader, params) => {
        const found = findBoth(params, reader);

        if (found instanceof Response) {
          return found;
        }

        const [tab, message] = found;

        if (message.author === reader.nickname || message.removal !== null || !can(reader, tab.id, 'participate')) {
          return fixtureResponse(forbidden);
        }
        const key = `${reader.account.id}:${message.id}`;
        state.reports.set(key, state.reports.get(key) ?? { messageId: message.id, reporter: reader.nickname ?? '', at: new Date().toISOString() });
        return noContentResponse(noContent);
      }),
    ),
  ];
}

/** Tests: whether this account reported this message. */
export function mockCommunityReported(accountId: string, messageId: string): boolean {
  return state.reports.has(`${accountId}:${messageId}`);
}

/** Tests: the removals, as the audit log would hold them. */
export function mockCommunityRemovals(): readonly { readonly messageId: string; readonly by: string; readonly reason: string }[] {
  return state.removals;
}

/** Tests and development: another member writes in a tab, as if from another browser, maybe with an image. */
export function mockPostAs(tabId: string, author: string, text: string, image: MessageImage | null = null): string {
  const message: StoredMessage = {
    id: mockId(),
    tabId,
    author,
    text,
    image,
    createdAt: new Date().toISOString(),
    editedAt: null,
    removal: null,
  };

  state.messages.push(message);
  touch(message);
  return message.id;
}

/** A community message with open reports, as the admins' queue reads it (`diariesHandlers.ts`). */
export interface MockCommunityReport {
  readonly messageId: string;
  readonly tab: { readonly id: string; readonly name: string };
  readonly author: string;
  readonly text: string;
  readonly image: MessageImage | null;
  readonly sentAt: string;
  readonly reports: readonly { readonly reporter: string; readonly at: string }[];
}

/**
 * The community messages with open reports; without the fixture's seeded reports when `seeded`
 * is false (the queue's «empty» scenario).
 */
export function mockCommunityReportQueue(seeded = true): readonly MockCommunityReport[] {
  const byMessage = new Map<string, { readonly reporter: string; readonly at: string }[]>();

  for (const [key, report] of state.reports) {
    if (!seeded && key.startsWith('seed:')) {
      continue;
    }
    byMessage.set(report.messageId, [...(byMessage.get(report.messageId) ?? []), report]);
  }
  return [...byMessage.entries()].flatMap(([messageId, reports]) => {
    const message = state.messages.find((item) => item.id === messageId);
    const tab = state.tabs.find((item) => item.id === message?.tabId);

    return message === undefined || tab === undefined || message.removal !== null
      ? []
      : [{ messageId, tab: { id: tab.id, name: tab.name }, author: message.author, text: message.text, image: message.image, sentAt: message.createdAt, reports }];
  });
}

/**
 * Resolves a reported community message from the queue (`contracts/diaries/v1/`, readings chosen
 * 20): `ignore` closes its reports; `remove` is the moderation's removal, with `reason`. `false`
 * when the message has no open report.
 */
export function mockResolveCommunityReport(messageId: string, action: 'ignore' | 'remove', by: string, reason: string): boolean {
  const message = state.messages.find((item) => item.id === messageId);

  if (message === undefined || !mockCommunityReportQueue().some((item) => item.messageId === messageId)) {
    return false;
  }
  if (action === 'remove') {
    removeMessage(message, by, reason);
  }
  closeReports(messageId);
  return true;
}
