import { HttpResponse, http } from 'msw';

import discussionsDefault from '../../contracts/discussions/v1/discussions.default.json';
import forbidden from '../../contracts/discussions/v1/forbidden.json';
import forumsDefault from '../../contracts/discussions/v1/forums.default.json';
import hasReplies from '../../contracts/discussions/v1/has-replies.json';
import imageUnusable from '../../contracts/discussions/v1/image-unusable.json';
import invalidInput from '../../contracts/discussions/v1/invalid-input.json';
import locked from '../../contracts/discussions/v1/locked.json';
import messagesDefault from '../../contracts/discussions/v1/messages.default.json';
import nicknameRequired from '../../contracts/discussions/v1/nickname-required.json';
import noContent from '../../contracts/discussions/v1/no-content.json';
import notFound from '../../contracts/discussions/v1/not-found.json';
import pinsFull from '../../contracts/discussions/v1/pins-full.json';
import rateLimited from '../../contracts/discussions/v1/rate-limited.json';
import stale from '../../contracts/discussions/v1/stale.json';
import unavailable from '../../contracts/discussions/v1/unavailable.json';
import reportsDefault from '../../contracts/diaries/v1/reports.default.json';
import type { AccessAction } from '../features/access/accessContract';
import { discussionPaths } from '../features/discussoes/api/discussionPaths';
import type { Discussion, DiscussionMessage, DiscussionStatus, Forum, MessageImage } from '../features/discussoes/api/discussionsContract';
import { parseReports } from '../features/gestao/reports/reportsContract';
import { hasExactKeys } from '../lib/json';
import { mockAccessCheck, refuseRequest } from './accessCheck';
import { decide } from './accessStore';
import { mockAttachMessageImage } from './mediaHandlers';
import { type MockAccount, anaId } from './mockDirectory';
import { mockNicknameOf } from './profileHandlers';
import { type SessionScenario, bearerToken, fixtureResponse, mockAccountOf, noContentResponse } from './sessionHandlers';

/**
 * `default`: the fixtures' discussions in «Dúvidas» and more in each topic and in the breeders'
 * forum; `empty`: no discussion; `error`: every discussions route answers 503.
 */
export type DiscussionsScenario = 'default' | 'empty' | 'error';

/** Every write answers this: `default` lets them through; `stale` refuses only the saves that name `expectedUpdatedAt`. */
export type DiscussionWriteScenario = 'default' | 'stale' | 'forbidden' | 'rate-limited' | 'error';

const discussionsScenarios: readonly DiscussionsScenario[] = ['default', 'empty', 'error'];
const writeScenarios: readonly DiscussionWriteScenario[] = ['default', 'stale', 'forbidden', 'rate-limited', 'error'];

export function readDiscussionsScenario(value: string | null): DiscussionsScenario {
  return discussionsScenarios.find((scenario) => scenario === value) ?? 'default';
}

export function readDiscussionWriteScenario(value: string | null): DiscussionWriteScenario {
  return writeScenarios.find((scenario) => scenario === value) ?? 'default';
}

interface StoredForum {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly topics: readonly { readonly id: string; readonly name: string }[];
}

interface StoredDiscussion {
  readonly id: string;
  forumId: string;
  topicIds: string[];
  title: string;
  readonly author: string;
  status: DiscussionStatus;
  locked: boolean;
  featured: boolean;
  answerMessageId: string | null;
  readonly createdAt: string;
  updatedAt: string;
  removed: boolean;
}

interface StoredMessage {
  readonly id: string;
  readonly discussionId: string;
  readonly author: string;
  text: string;
  /** The message's one image, which never changes until a removal deletes it (readings chosen 15). */
  image: MessageImage | null;
  readonly createdAt: string;
  editedAt: string | null;
  readonly isOpening: boolean;
  removal: { readonly by: string; readonly reason: string } | null;
}

interface State {
  discussions: StoredDiscussion[];
  messages: StoredMessage[];
  /** When each account last read each discussion, as `${accountId}:${discussionId}`. */
  reads: Map<string, string>;
  /** Each account's pinned discussions, the most recent last. */
  pins: Map<string, string[]>;
  /** Open reports, by `${reporterKey}:${messageId}`: the reporter's account id, or `seed:<nickname>`. */
  reports: Map<string, { readonly messageId: string; readonly reporter: string; readonly at: string }>;
  feedVersions: Map<string, number>;
  messageVersions: Map<string, number>;
  deletions: { readonly discussionId: string; readonly messageId: string; readonly version: number }[];
  /** The removals, for the tests: what the audit log would hold. */
  removals: { readonly targetId: string; readonly by: string; readonly reason: string }[];
  nextId: number;
}

const forums: readonly StoredForum[] = forumsDefault.body.forums.map(({ id, name, description, topics }) => ({
  id,
  name,
  description,
  topics: topics.map((topic) => ({ id: topic.id, name: topic.name })),
}));

const uuid = (n: number) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;
const otherAuthors = ['cobalo', 'zion', 'stoned', 'grower_sp', 'clorofilhas', 'ganjalf'] as const;
const hour = 60 * 60 * 1000;

/** More discussions, so every topic and the breeders' forum have some. */
function moreDiscussions(): { readonly discussion: StoredDiscussion; readonly replies: number }[] {
  const duvidas = forums[0]?.topics ?? [];
  // Two in each topic, so the forum's list loads in two pages.
  const inTopics = [...duvidas, ...duvidas].map((topic, index) => ({
    discussion: {
      id: uuid(0x5000 + index),
      forumId: 'duvidas',
      topicIds: [topic.id],
      title: `Dúvida de ${topic.name.toLocaleLowerCase('pt-BR')} número ${String(index + 1)}`,
      author: otherAuthors[index % otherAuthors.length] ?? 'zion',
      status: index % 4 === 0 ? ('resolved' as const) : ('open' as const),
      locked: false,
      featured: false,
      answerMessageId: null,
      createdAt: new Date(Date.UTC(2026, 11, 1, 12) - index * 9 * hour).toISOString(),
      updatedAt: new Date(Date.UTC(2026, 11, 1, 12) - index * 9 * hour).toISOString(),
      removed: false,
    },
    replies: index % 3,
  }));
  const breeders = [0, 1, 2].map((index) => ({
    discussion: {
      id: uuid(0x5100 + index),
      forumId: 'breeders',
      topicIds: [],
      title: ['Polinizando Mimosa com Runtz', 'Como guardar pólen por meses', 'Seleção de machos: o que olhar'][index] ?? '',
      author: otherAuthors[index] ?? 'zion',
      status: 'open' as const,
      locked: false,
      featured: false,
      answerMessageId: null,
      createdAt: new Date(Date.UTC(2026, 11, 12, 22) - index * 30 * hour).toISOString(),
      updatedAt: new Date(Date.UTC(2026, 11, 12, 22) - index * 30 * hour).toISOString(),
      removed: false,
    },
    replies: 2 - index,
  }));
  return [...inTopics, ...breeders];
}

function seed(scenario: DiscussionsScenario): State {
  const state: State = {
    discussions: [],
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

  if (scenario === 'empty') {
    return state;
  }

  const [opening, ...feed] = messagesDefault.body.messages;
  const fixtureDiscussions = discussionsDefault.body.discussions.map((item) => ({
    discussion: {
      id: item.id,
      forumId: item.forum.id,
      topicIds: item.topics.map((topic) => topic.id),
      title: item.title,
      author: item.author.nickname,
      status: item.status === 'resolved' ? ('resolved' as const) : ('open' as const),
      locked: item.locked,
      featured: item.featured,
      answerMessageId: item.answerMessageId,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      removed: false,
    },
    replies: item.replyCount,
  }));
  const first = fixtureDiscussions[1]?.discussion.id ?? '';

  for (const { discussion, replies } of [...fixtureDiscussions, ...moreDiscussions()]) {
    state.discussions.push(discussion);
    if (discussion.id === first) {
      // The fixture's feed, as `messages.default.json` has it.
      for (const item of [opening, ...feed]) {
        if (item !== undefined) {
          state.messages.push({
            id: item.id,
            discussionId: first,
            author: item.author.nickname,
            text: item.text ?? 'Vende-se clone, chama no privado.',
            image: item.image,
            createdAt: item.createdAt,
            editedAt: item.editedAt,
            isOpening: item.isOpening,
            removal: item.removed ? { by: 'moderacao', reason: 'Venda não é permitida.' } : null,
          });
        }
      }
      continue;
    }
    state.messages.push({
      id: uuid(0x6000 + state.messages.length),
      discussionId: discussion.id,
      author: discussion.author,
      text: `${discussion.title}. Alguém já passou por isso?`,
      image: null,
      createdAt: discussion.createdAt,
      editedAt: null,
      isOpening: true,
      removal: null,
    });
    for (let index = 0; index < replies; index += 1) {
      const id = uuid(0x6000 + state.messages.length);
      state.messages.push({
        id,
        discussionId: discussion.id,
        author: otherAuthors[(index + 1) % otherAuthors.length] ?? 'zion',
        text: `Resposta ${String(index + 1)}.`,
        image: null,
        createdAt: new Date(Date.parse(discussion.createdAt) + (index + 1) * hour).toISOString(),
        editedAt: null,
        isOpening: false,
        removal: null,
      });
      if (discussion.status === 'resolved' && discussion.answerMessageId === null && index === 0) {
        discussion.answerMessageId = id;
      }
    }
    if (discussion.status === 'resolved' && replies === 0) {
      discussion.answerMessageId = null;
    }
  }
  // The fixture's resolved discussion points at a reply the seed made up: point it at its first.
  for (const discussion of state.discussions) {
    if (discussion.answerMessageId !== null && !state.messages.some((item) => item.id === discussion.answerMessageId)) {
      discussion.answerMessageId = state.messages.find((item) => item.discussionId === discussion.id && !item.isOpening)?.id ?? null;
    }
  }
  // The report of `contracts/diaries/v1/reports.default.json` on @cobalo's reply.
  for (const entry of parseReports(reportsDefault.body)) {
    if (entry.source === 'discussion' && state.messages.some((item) => item.id === entry.messageId)) {
      for (const reporter of entry.reporters) {
        state.reports.set(`seed:${reporter}:${entry.messageId}`, { messageId: entry.messageId, reporter, at: entry.lastReportedAt });
      }
    }
  }
  state.pins.set(anaId, [first]);
  state.reads.set(`${anaId}:${first}`, '2026-12-13T09:45:00.000Z');
  return state;
}

let state: State = seed('default');

/** Back to the scenario's state (after each test, and when the dev worker starts). */
export function resetMockDiscussions(scenario: DiscussionsScenario = 'default'): void {
  state = seed(scenario);
}

function bumpFeed(discussionId: string): number {
  const version = (state.feedVersions.get(discussionId) ?? 0) + 1;

  state.feedVersions.set(discussionId, version);
  return version;
}

function touchMessage(message: StoredMessage): void {
  state.messageVersions.set(message.id, bumpFeed(message.discussionId));
}

function mockId(): string {
  state.nextId += 1;
  return uuid(0x9100_0000 + state.nextId);
}

interface Reader {
  readonly account: MockAccount;
  readonly nickname: string | null;
}

const can = (reader: Reader, forumId: string, action: AccessAction) => decide(reader.account.id, `discussoes.${forumId}`, action).allowed;

const live = (discussionId: string) => state.messages.filter((item) => item.discussionId === discussionId && item.removal === null);

function lastActivity(discussion: StoredDiscussion): string {
  return live(discussion.id).reduce((latest, item) => (item.createdAt > latest ? item.createdAt : latest), discussion.createdAt);
}

const replyCount = (discussion: StoredDiscussion) => live(discussion.id).filter((item) => !item.isOpening).length;

const weekMs = 7 * 24 * hour;

function hasNew(discussion: StoredDiscussion, reader: Reader): boolean {
  const seen = state.reads.get(`${reader.account.id}:${discussion.id}`) ?? new Date(Date.now() - weekMs).toISOString();

  return live(discussion.id).some((item) => item.author !== reader.nickname && item.createdAt > seen);
}

const forumOf = (id: string) => forums.find((forum) => forum.id === id);

function discussionBody(discussion: StoredDiscussion, reader: Reader): Discussion {
  const forum = forumOf(discussion.forumId);
  const mine = discussion.author === reader.nickname;
  const moderate = can(reader, discussion.forumId, 'moderate');

  return {
    id: discussion.id,
    forum: { id: discussion.forumId, name: forum?.name ?? '' },
    topics: (forum?.topics ?? []).filter((topic) => discussion.topicIds.includes(topic.id)),
    title: discussion.title,
    author: { nickname: discussion.author },
    status: discussion.status,
    locked: discussion.locked,
    featured: discussion.featured,
    answerMessageId: discussion.answerMessageId,
    replyCount: replyCount(discussion),
    createdAt: discussion.createdAt,
    lastActivityAt: lastActivity(discussion),
    updatedAt: discussion.updatedAt,
    pinned: (state.pins.get(reader.account.id) ?? []).includes(discussion.id),
    hasNew: hasNew(discussion, reader),
    can: {
      edit: mine || moderate,
      delete: mine && state.messages.every((item) => item.discussionId !== discussion.id || item.author === discussion.author),
      resolve: mine || moderate,
      reply: moderate || (!discussion.locked && can(reader, discussion.forumId, 'participate')),
      moderate,
    },
  };
}

function messageBody(message: StoredMessage, discussion: StoredDiscussion, reader: Reader): DiscussionMessage {
  const mine = message.author === reader.nickname;

  if (message.removal !== null) {
    return {
      id: message.id,
      author: { nickname: message.author },
      text: null,
      image: null,
      createdAt: message.createdAt,
      editedAt: message.editedAt,
      isOpening: message.isOpening,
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
    isOpening: message.isOpening,
    removed: false,
    canEdit: mine && !discussion.locked,
    canDelete: mine && !message.isOpening,
    canReport: !mine && can(reader, discussion.forumId, 'participate'),
    canRemove: !message.isOpening && can(reader, discussion.forumId, 'moderate'),
  };
}

function forumBody(forum: StoredForum, reader: Reader): Forum {
  const inForum = state.discussions.filter((item) => item.forumId === forum.id && !item.removed);
  const latest = inForum.map(lastActivity).reduce<string | null>((max, at) => (max === null || at > max ? at : max), null);

  return {
    id: forum.id,
    name: forum.name,
    description: forum.description,
    topics: forum.topics.map((topic) => {
      const tagged = inForum.filter((item) => item.topicIds.includes(topic.id));
      return { ...topic, discussionCount: tagged.length, hasNew: tagged.some((item) => hasNew(item, reader)) };
    }),
    discussionCount: inForum.length,
    lastActivityAt: latest,
    hasNew: inForum.some((item) => hasNew(item, reader)),
    canCreate: can(reader, forum.id, 'create-space'),
  };
}

function plain(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');
}

const noStore = { 'Cache-Control': 'no-store' };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const slugPattern = /^[a-z0-9-]{1,40}$/;
const instantPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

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

/** An `imageId`: a UUID in lower case (readings chosen 15). */
const lowerUuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * A body of exactly `keys`, or of `keys` and `imageId` (readings chosen 15): its fields, the
 * `imageId` (`null` without one, `undefined` when it is not a lower-case UUID) and its `text`,
 * which may be empty beside an image; `null` for any other body.
 */
async function readPost(
  request: Request,
  keys: readonly string[],
): Promise<{ readonly fields: Readonly<Record<string, unknown>>; readonly imageId: string | null | undefined; readonly text: string | null } | null> {
  const data: unknown = await request.json().catch(() => null);

  if (hasExactKeys(data, [...keys, 'imageId'])) {
    const imageId = data['imageId'];
    return {
      fields: data,
      imageId: typeof imageId === 'string' && lowerUuidPattern.test(imageId) ? imageId : undefined,
      text: cleanOptional(data['text'], 4000),
    };
  }
  return hasExactKeys(data, keys) ? { fields: data, imageId: null, text: cleanOne(data['text'], 1, 4000, true) } : null;
}

/** A refused post attaches nothing: the image is attached only once every other check passed. */
function attach(imageId: string | null): MessageImage | null | Response {
  if (imageId === null) {
    return null;
  }
  return mockAttachMessageImage(imageId) ?? fixtureResponse(imageUnusable);
}

async function readJson(request: Request, keys: readonly string[]): Promise<Readonly<Record<string, unknown>> | null> {
  const data: unknown = await request.json().catch(() => null);
  return hasExactKeys(data, keys) ? data : null;
}

/** 1 to 3 distinct topics of `forum`, or none in a forum without topics; `null` when off-contract. */
function readTopicIds(value: unknown, forum: StoredForum): string[] | null {
  if (!Array.isArray(value) || !value.every((id): id is string => typeof id === 'string' && slugPattern.test(id))) {
    return null;
  }

  const ids = [...new Set(value)];
  const known = ids.every((id) => forum.topics.some((topic) => topic.id === id));
  const size = forum.topics.length === 0 ? ids.length === 0 : ids.length >= 1 && ids.length <= 3;

  return ids.length === value.length && known && size ? ids : null;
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

const listPageSize = 20;
const feedPageSize = 50;
const maxFeedChanges = 100;
const maxPins = 10;

/** A message leaves for good: its open reports close, and an answer it was is cleared. */
function deleteMessage(message: StoredMessage): void {
  state.deletions.push({ discussionId: message.discussionId, messageId: message.id, version: bumpFeed(message.discussionId) });
  state.messages = state.messages.filter((item) => item.id !== message.id);
  closeReports(message.id);
  clearAnswer(message.id);
}

function closeReports(messageId: string): void {
  for (const [key, report] of state.reports) {
    if (report.messageId === messageId) {
      state.reports.delete(key);
    }
  }
}

function clearAnswer(messageId: string): void {
  for (const discussion of state.discussions) {
    if (discussion.answerMessageId === messageId) {
      discussion.answerMessageId = null;
    }
  }
}

/**
 * The routes of `contracts/discussions/v1/` over an in-memory store, for development and tests.
 * Access is decided by the access mock (`accessStore.ts`) on each forum's page, as og-lab-be does.
 * No `delay()`, so tests can run them under fake timers.
 */
export function discussionsHandlers(scenarios: {
  readonly discussions: DiscussionsScenario;
  readonly writes?: DiscussionWriteScenario;
  readonly session?: SessionScenario;
}) {
  const writes = scenarios.writes ?? 'default';

  const guard =
    (route: Route, options: { readonly expectsUpdatedAt?: boolean } = {}) =>
    async ({ request, params }: { readonly request: Request; readonly params: Params }) => {
      if (scenarios.discussions === 'error') {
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
        if (writes === 'stale' && options.expectsUpdatedAt === true) {
          return fixtureResponse(stale);
        }
      }
      return route(request, { account, nickname: mockNicknameOf(account) }, params);
    };

  /** The discussion named by the path, if the reader may view it, or the answer that refuses it. */
  const findDiscussion = (params: Params, reader: Reader): StoredDiscussion | Response => {
    const id = param(params, 'id');

    if (!uuidPattern.test(id)) {
      return fixtureResponse(invalidInput);
    }

    const discussion = state.discussions.find((item) => item.id === id && !item.removed);

    return discussion === undefined || !can(reader, discussion.forumId, 'view') ? fixtureResponse(notFound) : discussion;
  };

  const findMessage = (discussion: StoredDiscussion, params: Params): StoredMessage | Response => {
    const id = param(params, 'messageId');

    if (!uuidPattern.test(id)) {
      return fixtureResponse(invalidInput);
    }
    return state.messages.find((item) => item.id === id && item.discussionId === discussion.id) ?? fixtureResponse(notFound);
  };

  /** Both the discussion and the message of the path, or the answer that refuses them. */
  const findBoth = (params: Params, reader: Reader): readonly [StoredDiscussion, StoredMessage] | Response => {
    const discussion = findDiscussion(params, reader);

    if (discussion instanceof Response) {
      return discussion;
    }

    const message = findMessage(discussion, params);

    return message instanceof Response ? message : [discussion, message];
  };

  const visibleForums = (reader: Reader) => forums.filter((forum) => can(reader, forum.id, 'view'));

  const answer = (discussion: StoredDiscussion, reader: Reader, status = 200) =>
    HttpResponse.json({ discussion: discussionBody(discussion, reader) }, { status, headers: noStore });

  const messageAnswer = (message: StoredMessage, discussion: StoredDiscussion, reader: Reader, status = 200) =>
    HttpResponse.json({ message: messageBody(message, discussion, reader) }, { status, headers: noStore });

  const removeWith = async (request: Request, reader: Reader, targetId: string): Promise<string | null> => {
    const reason = cleanOne((await readJson(request, ['reason']))?.['reason'], 1, 500, false);

    if (reason !== null) {
      state.removals.push({ targetId, by: reader.nickname ?? reader.account.id, reason });
    }
    return reason;
  };

  return [
    http.get(
      discussionPaths.forums,
      guard((_request, reader) => HttpResponse.json({ forums: visibleForums(reader).map((forum) => forumBody(forum, reader)) }, { headers: noStore })),
    ),
    http.get(
      discussionPaths.pinned,
      guard((_request, reader) => {
        const pinned = [...(state.pins.get(reader.account.id) ?? [])]
          .reverse()
          .map((id) => state.discussions.find((item) => item.id === id && !item.removed))
          .filter((item): item is StoredDiscussion => item !== undefined && can(reader, item.forumId, 'view'));

        return HttpResponse.json({ discussions: pinned.map((item) => discussionBody(item, reader)) }, { headers: noStore });
      }),
    ),
    http.get(
      discussionPaths.list,
      guard((request, reader) => {
        const url = new URL(request.url);
        const keys = [...url.searchParams.keys()];
        const forumId = url.searchParams.get('forum');
        const topicId = url.searchParams.get('topic');
        const filter = url.searchParams.get('filter') ?? 'all';
        const q = (url.searchParams.get('q') ?? '').normalize('NFC').trim();
        const offset = offsetOf(url.searchParams.get('cursor'));

        if (
          keys.some((key) => !['forum', 'topic', 'filter', 'q', 'cursor'].includes(key)) ||
          new Set(keys).size !== keys.length ||
          (forumId !== null && !slugPattern.test(forumId)) ||
          (topicId !== null && (forumId === null || !slugPattern.test(topicId))) ||
          !['all', 'unanswered', 'resolved', 'mine'].includes(filter) ||
          Array.from(q).length > 80 ||
          offset === null
        ) {
          return fixtureResponse(invalidInput);
        }

        const visible = visibleForums(reader);
        const forum = forumId === null ? null : visible.find((item) => item.id === forumId);

        if (forum === undefined || (topicId !== null && !forum?.topics.some((topic) => topic.id === topicId))) {
          return fixtureResponse(notFound);
        }

        const needle = plain(q.replace(/^@/, ''));
        const opening = (discussion: StoredDiscussion) => state.messages.find((item) => item.discussionId === discussion.id && item.isOpening)?.text ?? '';
        const matching = state.discussions
          .filter((item) => !item.removed && (forum === null ? visible.some((candidate) => candidate.id === item.forumId) : item.forumId === forum.id))
          .filter((item) => topicId === null || item.topicIds.includes(topicId))
          .filter(
            (item) =>
              filter === 'all' ||
              (filter === 'unanswered' && replyCount(item) === 0) ||
              (filter === 'resolved' && item.status === 'resolved') ||
              (filter === 'mine' && item.author === reader.nickname),
          )
          .filter((item) => needle === '' || [item.title, item.author, opening(item)].some((field) => plain(field).includes(needle)))
          .map((item) => discussionBody(item, reader))
          .sort(
            (a, b) =>
              (forum !== null ? Number(b.featured) - Number(a.featured) : 0) ||
              b.lastActivityAt.localeCompare(a.lastActivityAt) ||
              a.id.localeCompare(b.id),
          );
        const page = matching.slice(offset, offset + listPageSize);
        const next = offset + listPageSize < matching.length ? cursorOf(offset + listPageSize) : null;

        return HttpResponse.json({ discussions: page, nextCursor: next }, { headers: noStore });
      }),
    ),
    http.post(
      discussionPaths.list,
      guard(async (request, reader) => {
        const post = await readPost(request, ['forumId', 'topicIds', 'title', 'text']);
        const body = post?.fields;
        const forumId = body?.['forumId'];
        const title = cleanOne(body?.['title'], 3, 120, false);
        const text = post?.text ?? null;
        const imageId = post?.imageId;

        if (typeof forumId !== 'string' || !slugPattern.test(forumId) || title === null || text === null || imageId === undefined) {
          return fixtureResponse(invalidInput);
        }

        const forum = visibleForums(reader).find((item) => item.id === forumId);

        if (forum === undefined) {
          return fixtureResponse(notFound);
        }

        const topicIds = readTopicIds(body?.['topicIds'], forum);

        if (topicIds === null) {
          return fixtureResponse(invalidInput);
        }
        if (!can(reader, forum.id, 'create-space')) {
          return fixtureResponse(forbidden);
        }
        if (reader.nickname === null) {
          return fixtureResponse(nicknameRequired);
        }

        const image = attach(imageId);

        if (image instanceof Response) {
          return image;
        }

        const now = new Date().toISOString();
        const discussion: StoredDiscussion = {
          id: mockId(),
          forumId: forum.id,
          topicIds,
          title,
          author: reader.nickname,
          status: 'open',
          locked: false,
          featured: false,
          answerMessageId: null,
          createdAt: now,
          updatedAt: now,
          removed: false,
        };
        const opening: StoredMessage = {
          id: mockId(),
          discussionId: discussion.id,
          author: reader.nickname,
          text,
          image,
          createdAt: now,
          editedAt: null,
          isOpening: true,
          removal: null,
        };

        state.discussions.push(discussion);
        state.messages.push(opening);
        touchMessage(opening);
        state.reads.set(`${reader.account.id}:${discussion.id}`, now);
        return answer(discussion, reader, 201);
      }),
    ),
    http.get(
      `${discussionPaths.list}/:id`,
      guard((_request, reader, params) => {
        const discussion = findDiscussion(params, reader);
        return discussion instanceof Response ? discussion : answer(discussion, reader);
      }),
    ),
    http.put(
      `${discussionPaths.list}/:id`,
      guard(
        async (request, reader, params) => {
          const discussion = findDiscussion(params, reader);

          if (discussion instanceof Response) {
            return discussion;
          }

          const body = await readJson(request, ['title', 'topicIds', 'expectedUpdatedAt']);
          const title = cleanOne(body?.['title'], 3, 120, false);
          const topicIds = readTopicIds(body?.['topicIds'], forumOf(discussion.forumId) ?? { id: '', name: '', description: '', topics: [] });
          const expected = body?.['expectedUpdatedAt'];

          if (title === null || topicIds === null || typeof expected !== 'string' || !instantPattern.test(expected)) {
            return fixtureResponse(invalidInput);
          }
          if (!discussionBody(discussion, reader).can.edit) {
            return fixtureResponse(forbidden);
          }
          if (expected !== discussion.updatedAt) {
            return fixtureResponse(stale);
          }
          if (title !== discussion.title || topicIds.join() !== discussion.topicIds.join()) {
            Object.assign(discussion, { title, topicIds, updatedAt: new Date().toISOString() });
          }
          return answer(discussion, reader);
        },
        { expectsUpdatedAt: true },
      ),
    ),
    http.delete(
      `${discussionPaths.list}/:id`,
      guard((_request, reader, params) => {
        const discussion = findDiscussion(params, reader);

        if (discussion instanceof Response) {
          return discussion;
        }
        if (discussion.author !== reader.nickname) {
          return fixtureResponse(forbidden);
        }
        if (!discussionBody(discussion, reader).can.delete) {
          return fixtureResponse(hasReplies);
        }
        state.discussions = state.discussions.filter((item) => item.id !== discussion.id);
        for (const message of state.messages.filter((item) => item.discussionId === discussion.id)) {
          deleteMessage(message);
        }
        for (const [accountId, pinned] of state.pins) {
          state.pins.set(accountId, pinned.filter((id) => id !== discussion.id));
        }
        return noContentResponse(noContent);
      }),
    ),
    http.put(
      `${discussionPaths.list}/:id/status`,
      guard(async (request, reader, params) => {
        const discussion = findDiscussion(params, reader);

        if (discussion instanceof Response) {
          return discussion;
        }

        const body = await readJson(request, ['status', 'answerMessageId']);
        const status = body?.['status'];
        const answerId = body?.['answerMessageId'];
        const reply = state.messages.find(
          (item) => item.id === answerId && item.discussionId === discussion.id && !item.isOpening && item.removal === null,
        );

        if (
          (status !== 'open' && status !== 'resolved') ||
          (answerId !== null && (typeof answerId !== 'string' || !uuidPattern.test(answerId))) ||
          (status === 'open' && answerId !== null) ||
          (answerId !== null && reply === undefined)
        ) {
          return fixtureResponse(invalidInput);
        }
        if (!discussionBody(discussion, reader).can.resolve) {
          return fixtureResponse(forbidden);
        }
        if (status !== discussion.status || (reply?.id ?? null) !== discussion.answerMessageId) {
          Object.assign(discussion, { status, answerMessageId: reply?.id ?? null, updatedAt: new Date().toISOString() });
        }
        return answer(discussion, reader);
      }),
    ),
    http.put(
      `${discussionPaths.list}/:id/moderation`,
      guard(
        async (request, reader, params) => {
          const discussion = findDiscussion(params, reader);

          if (discussion instanceof Response) {
            return discussion;
          }

          const body = await readJson(request, ['locked', 'featured', 'forumId', 'expectedUpdatedAt']);
          const isLocked = body?.['locked'];
          const featured = body?.['featured'];
          const forumId = body?.['forumId'];
          const expected = body?.['expectedUpdatedAt'];

          if (
            typeof isLocked !== 'boolean' ||
            typeof featured !== 'boolean' ||
            typeof forumId !== 'string' ||
            !slugPattern.test(forumId) ||
            typeof expected !== 'string' ||
            !instantPattern.test(expected)
          ) {
            return fixtureResponse(invalidInput);
          }

          const target = visibleForums(reader).find((item) => item.id === forumId);

          if (target === undefined) {
            return fixtureResponse(notFound);
          }
          if (!can(reader, discussion.forumId, 'moderate') || !can(reader, target.id, 'moderate')) {
            return fixtureResponse(forbidden);
          }
          if (expected !== discussion.updatedAt) {
            return fixtureResponse(stale);
          }

          const moved = target.id !== discussion.forumId;

          if (moved || isLocked !== discussion.locked || featured !== discussion.featured) {
            Object.assign(discussion, {
              locked: isLocked,
              featured,
              forumId: target.id,
              topicIds: moved ? [] : discussion.topicIds,
              updatedAt: new Date().toISOString(),
            });
          }
          return answer(discussion, reader);
        },
        { expectsUpdatedAt: true },
      ),
    ),
    http.post(
      `${discussionPaths.list}/:id/removal`,
      guard(async (request, reader, params) => {
        const discussion = findDiscussion(params, reader);

        if (discussion instanceof Response) {
          return discussion;
        }
        if (!can(reader, discussion.forumId, 'moderate')) {
          return fixtureResponse(forbidden);
        }
        if ((await removeWith(request, reader, discussion.id)) === null) {
          return fixtureResponse(invalidInput);
        }
        discussion.removed = true;
        for (const message of state.messages.filter((item) => item.discussionId === discussion.id)) {
          closeReports(message.id);
          message.image = null;
        }
        return noContentResponse(noContent);
      }),
    ),
    http.put(
      `${discussionPaths.list}/:id/pin`,
      guard(async (request, reader, params) => {
        const discussion = findDiscussion(params, reader);

        if (discussion instanceof Response) {
          return discussion;
        }

        const pinned = (await readJson(request, ['pinned']))?.['pinned'];
        const current = state.pins.get(reader.account.id) ?? [];

        if (typeof pinned !== 'boolean') {
          return fixtureResponse(invalidInput);
        }
        if (pinned && !current.includes(discussion.id)) {
          if (current.length >= maxPins) {
            return fixtureResponse(pinsFull);
          }
          state.pins.set(reader.account.id, [...current, discussion.id]);
        } else if (!pinned) {
          state.pins.set(reader.account.id, current.filter((id) => id !== discussion.id));
        }
        return answer(discussion, reader);
      }),
    ),
    http.post(
      `${discussionPaths.list}/:id/read`,
      guard((_request, reader, params) => {
        const discussion = findDiscussion(params, reader);

        if (discussion instanceof Response) {
          return discussion;
        }
        state.reads.set(`${reader.account.id}:${discussion.id}`, new Date().toISOString());
        return noContentResponse(noContent);
      }),
    ),
    http.get(
      `${discussionPaths.list}/:id/messages`,
      guard((request, reader, params) => {
        const discussion = findDiscussion(params, reader);

        if (discussion instanceof Response) {
          return discussion;
        }

        const url = new URL(request.url);
        const keys = [...url.searchParams.keys()];
        const before = offsetOf(url.searchParams.get('before'));

        if (keys.some((key) => key !== 'before') || keys.length > 1 || before === null) {
          return fixtureResponse(invalidInput);
        }

        const newestFirst = state.messages
          .filter((item) => item.discussionId === discussion.id)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
        const page = newestFirst.slice(before, before + feedPageSize).reverse();
        const next = before + feedPageSize < newestFirst.length ? cursorOf(before + feedPageSize) : null;

        return HttpResponse.json({ messages: page.map((item) => messageBody(item, discussion, reader)), nextBefore: next }, { headers: noStore });
      }),
    ),
    http.get(
      `${discussionPaths.list}/:id/changes`,
      guard((request, reader, params) => {
        const discussion = findDiscussion(params, reader);

        if (discussion instanceof Response) {
          return discussion;
        }

        const url = new URL(request.url);
        const keys = [...url.searchParams.keys()];
        const since = url.searchParams.get('since');
        const current = state.feedVersions.get(discussion.id) ?? 0;
        const feedVersion = String(current);

        if (keys.some((key) => key !== 'since') || keys.length > 1 || (since !== null && !/^(0|[1-9][0-9]{0,17})$/.test(since))) {
          return fixtureResponse(invalidInput);
        }
        if (since === null) {
          return HttpResponse.json({ feedVersion, reset: false, messages: [], deletedIds: [] }, { headers: noStore });
        }

        const from = Number(since);
        const messages = state.messages
          .filter((item) => item.discussionId === discussion.id && (state.messageVersions.get(item.id) ?? 0) > from)
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
        const deletedIds = state.deletions.filter((item) => item.discussionId === discussion.id && item.version > from).map((item) => item.messageId);
        const reset = from > current || messages.length + deletedIds.length > maxFeedChanges;

        return HttpResponse.json(
          {
            feedVersion,
            reset,
            messages: reset ? [] : messages.map((item) => messageBody(item, discussion, reader)),
            deletedIds: reset ? [] : deletedIds,
          },
          { headers: noStore },
        );
      }),
    ),
    http.post(
      `${discussionPaths.list}/:id/messages`,
      guard(async (request, reader, params) => {
        const discussion = findDiscussion(params, reader);

        if (discussion instanceof Response) {
          return discussion;
        }

        const post = await readPost(request, ['text']);
        const text = post?.text ?? null;
        const imageId = post?.imageId;

        if (text === null || imageId === undefined) {
          return fixtureResponse(invalidInput);
        }

        const moderate = can(reader, discussion.forumId, 'moderate');

        if (!moderate && !can(reader, discussion.forumId, 'participate')) {
          return fixtureResponse(forbidden);
        }
        if (discussion.locked && !moderate) {
          return fixtureResponse(locked);
        }
        if (reader.nickname === null) {
          return fixtureResponse(nicknameRequired);
        }

        const image = attach(imageId);

        if (image instanceof Response) {
          return image;
        }

        const message: StoredMessage = {
          id: mockId(),
          discussionId: discussion.id,
          author: reader.nickname,
          text,
          image,
          createdAt: new Date().toISOString(),
          editedAt: null,
          isOpening: false,
          removal: null,
        };
        state.messages.push(message);
        touchMessage(message);
        return messageAnswer(message, discussion, reader, 201);
      }),
    ),
    http.put(
      `${discussionPaths.list}/:id/messages/:messageId`,
      guard(async (request, reader, params) => {
        const found = findBoth(params, reader);

        if (found instanceof Response) {
          return found;
        }

        const [discussion, message] = found;
        const raw = (await readJson(request, ['text']))?.['text'];
        // A message with an image may be left with no text (readings chosen 15).
        const text = message.image === null ? cleanOne(raw, 1, 4000, true) : cleanOptional(raw, 4000);

        if (text === null) {
          return fixtureResponse(invalidInput);
        }
        if (message.author !== reader.nickname || message.removal !== null) {
          return fixtureResponse(forbidden);
        }
        if (discussion.locked) {
          return fixtureResponse(locked);
        }
        if (message.text !== text) {
          message.text = text;
          message.editedAt = new Date().toISOString();
          touchMessage(message);
        }
        return messageAnswer(message, discussion, reader);
      }),
    ),
    http.delete(
      `${discussionPaths.list}/:id/messages/:messageId`,
      guard((_request, reader, params) => {
        const found = findBoth(params, reader);

        if (found instanceof Response) {
          return found;
        }

        const [, message] = found;

        if (message.author !== reader.nickname || message.isOpening || message.removal !== null) {
          return fixtureResponse(forbidden);
        }
        deleteMessage(message);
        return noContentResponse(noContent);
      }),
    ),
    http.post(
      `${discussionPaths.list}/:id/messages/:messageId/removal`,
      guard(async (request, reader, params) => {
        const found = findBoth(params, reader);

        if (found instanceof Response) {
          return found;
        }

        const [discussion, message] = found;

        if (!can(reader, discussion.forumId, 'moderate') || message.isOpening || message.removal !== null) {
          return fixtureResponse(forbidden);
        }

        const reason = await removeWith(request, reader, message.id);

        if (reason === null) {
          return fixtureResponse(invalidInput);
        }
        message.removal = { by: reader.nickname ?? reader.account.id, reason };
        // The removal deletes the image at once (readings chosen 15).
        message.image = null;
        touchMessage(message);
        closeReports(message.id);
        clearAnswer(message.id);
        return noContentResponse(noContent);
      }),
    ),
    http.post(
      `${discussionPaths.list}/:id/messages/:messageId/reports`,
      guard((_request, reader, params) => {
        const found = findBoth(params, reader);

        if (found instanceof Response) {
          return found;
        }

        const [discussion, message] = found;

        if (message.author === reader.nickname || message.removal !== null || !can(reader, discussion.forumId, 'participate')) {
          return fixtureResponse(forbidden);
        }
        const key = `${reader.account.id}:${message.id}`;
        state.reports.set(key, state.reports.get(key) ?? { messageId: message.id, reporter: reader.nickname ?? '', at: new Date().toISOString() });
        return noContentResponse(noContent);
      }),
    ),
  ];
}

/**
 * How many discussions this account has pinned: Comunidade's mock counts them too, since a reader
 * has at most 10 pinned feeds of every kind (`contracts/community/v1/`, readings chosen 5).
 */
export function mockPinnedDiscussionCount(accountId: string): number {
  return (state.pins.get(accountId) ?? []).length;
}

/** Tests: whether this account reported this message. */
export function mockDiscussionReported(accountId: string, messageId: string): boolean {
  return state.reports.has(`${accountId}:${messageId}`);
}

/** Tests: the removals the moderation made, as the audit log would hold them. */
export function mockDiscussionRemovals(): readonly { readonly targetId: string; readonly by: string; readonly reason: string }[] {
  return state.removals;
}

/** Tests and development: another member replies, as if from another browser, maybe with an image. */
export function mockReplyAs(discussionId: string, author: string, text: string, image: MessageImage | null = null): string {
  const message: StoredMessage = {
    id: mockId(),
    discussionId,
    author,
    text,
    image,
    createdAt: new Date().toISOString(),
    editedAt: null,
    isOpening: false,
    removal: null,
  };

  state.messages.push(message);
  touchMessage(message);
  return message.id;
}

/** A discussion message with open reports, as the admins' queue reads it (`diariesHandlers.ts`). */
export interface MockDiscussionReport {
  readonly messageId: string;
  readonly discussion: { readonly id: string; readonly title: string; readonly forum: { readonly id: string; readonly name: string } };
  readonly isOpening: boolean;
  readonly author: string;
  readonly text: string;
  /** The message's image, which the queue shows (diaries v1, readings chosen 19). */
  readonly image: MessageImage | null;
  readonly sentAt: string;
  readonly reports: readonly { readonly reporter: string; readonly at: string }[];
}

/**
 * The discussion messages with open reports, in a discussion that is not removed; without the
 * fixture's seeded reports when `seeded` is false (the queue's «empty» scenario).
 */
export function mockDiscussionReportQueue(seeded = true): readonly MockDiscussionReport[] {
  const byMessage = new Map<string, { readonly reporter: string; readonly at: string }[]>();

  for (const [key, report] of state.reports) {
    if (!seeded && key.startsWith('seed:')) {
      continue;
    }
    byMessage.set(report.messageId, [...(byMessage.get(report.messageId) ?? []), report]);
  }
  return [...byMessage.entries()].flatMap(([messageId, reports]) => {
    const message = state.messages.find((item) => item.id === messageId);
    const discussion = state.discussions.find((item) => item.id === message?.discussionId && !item.removed);
    const forum = forumOf(discussion?.forumId ?? '');

    return message === undefined || discussion === undefined || forum === undefined || message.removal !== null
      ? []
      : [
          {
            messageId,
            discussion: { id: discussion.id, title: discussion.title, forum: { id: forum.id, name: forum.name } },
            isOpening: message.isOpening,
            author: message.author,
            text: message.text,
            image: message.image,
            sentAt: message.createdAt,
            reports,
          },
        ];
  });
}

/**
 * Resolves a reported discussion message from the queue (`contracts/diaries/v1/`, readings chosen
 * 16): `ignore` closes its reports; `remove` is the moderation's removal, with `reason`, and on the
 * opening message removes the discussion. `false` when the message has no open report.
 */
export function mockResolveDiscussionReport(messageId: string, action: 'ignore' | 'remove', by: string, reason: string): boolean {
  const entry = mockDiscussionReportQueue().find((item) => item.messageId === messageId);
  const message = state.messages.find((item) => item.id === messageId);
  const discussion = state.discussions.find((item) => item.id === message?.discussionId);

  if (entry === undefined || message === undefined || discussion === undefined) {
    return false;
  }
  if (action === 'remove' && message.isOpening) {
    discussion.removed = true;
    state.removals.push({ targetId: discussion.id, by, reason });
    for (const item of state.messages.filter((candidate) => candidate.discussionId === discussion.id)) {
      closeReports(item.id);
      item.image = null;
    }
    return true;
  }
  if (action === 'remove') {
    message.removal = { by, reason };
    message.image = null;
    state.removals.push({ targetId: message.id, by, reason });
    touchMessage(message);
    clearAnswer(message.id);
  }
  closeReports(message.id);
  return true;
}
