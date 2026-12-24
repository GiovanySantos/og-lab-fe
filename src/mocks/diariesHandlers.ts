import { HttpResponse, http } from 'msw';

import diariesDefault from '../../contracts/diaries/v1/diaries.default.json';
import reportsDefault from '../../contracts/diaries/v1/reports.default.json';
import forbidden from '../../contracts/diaries/v1/forbidden.json';
import invalidInput from '../../contracts/diaries/v1/invalid-input.json';
import messagesDefault from '../../contracts/diaries/v1/messages.default.json';
import nicknameRequired from '../../contracts/diaries/v1/nickname-required.json';
import noContent from '../../contracts/diaries/v1/no-content.json';
import notFound from '../../contracts/diaries/v1/not-found.json';
import rateLimited from '../../contracts/diaries/v1/rate-limited.json';
import stale from '../../contracts/diaries/v1/stale.json';
import unavailable from '../../contracts/diaries/v1/unavailable.json';
import imageUnusable from '../../contracts/diaries/v1/image-unusable.json';
import accessSelf from '../../contracts/access/v1/self.json';
import accessTargetIsAdmin from '../../contracts/access/v1/target-is-admin.json';
import { diaryPaths } from '../features/diarios/api/diariesApi';
import { reportPaths } from '../features/gestao/reports/reportsApi';
import { type MessageReportEntry, type ReportEntry, parseReports, reportId } from '../features/gestao/reports/reportsContract';
import type { Diary, DiaryMessage, DiaryVisibility, MessageImage } from '../features/diarios/api/diariesContract';
import { hasExactKeys } from '../lib/json';
import { mockAccessCheck, refuseRequest } from './accessCheck';
import { type MockAccount, anaId, isMockAdmin, mockAccounts } from './mockDirectory';
import { type MockCommunityReport, mockCommunityReportQueue, mockResolveCommunityReport } from './communityHandlers';
import { type MockDiscussionReport, mockDiscussionReportQueue, mockResolveDiscussionReport } from './discussionsHandlers';
import { type MockPartnerReport, mockPartnerReportQueue, mockResolvePartnerReport } from './partnersHandlers';
import { mockAttachMessageImage } from './mediaHandlers';
import { mockNicknameOf } from './profileHandlers';
import { type MockRoomReportEntry, mockResolveRoomReport, mockRoomReportQueue } from './roomHandlers';
import {
  type SessionScenario,
  bearerToken,
  fixtureResponse,
  mockAccountOf,
  noContentResponse,
} from './sessionHandlers';

/**
 * `default`: the fixture's two diaries and four more; `empty`: none; `many`: 45, so the list
 * loads in three pages as it scrolls; `error`: every diary route answers 503.
 */
export type DiariesScenario = 'default' | 'empty' | 'many' | 'error';

/**
 * The feed of every diary. `default`: the fixture's messages and a few more over three days;
 * `empty`: no messages; `many`: 75 messages by eight authors, one with a 20-character nickname, in «Northern Lights no armário», read
 * in three pages as the reader scrolls up; `error`: the messages route answers 503.
 */
export type MessagesScenario = 'default' | 'empty' | 'many' | 'error';

/** `default`: Ana has «Northern Lights no armário» pinned, as in the fixtures; `none`: nobody has a pin. */
export type PinnedScenario = 'default' | 'none';

/**
 * The admins' report queue. `default`: three reported messages, the fixture's among them, one by
 * an admin (Bruno); `empty`: none; `error`: `GET /admin/reports` answers 503.
 */
export type ReportsScenario = 'default' | 'empty' | 'error';

/** Every write answers this: `default` lets them through; `stale` refuses only the settings' save. */
export type DiaryWriteScenario = 'default' | 'stale' | 'forbidden' | 'rate-limited' | 'error';

const diariesScenarios: readonly DiariesScenario[] = ['default', 'empty', 'many', 'error'];
const messagesScenarios: readonly MessagesScenario[] = ['default', 'empty', 'many', 'error'];
const pinnedScenarios: readonly PinnedScenario[] = ['default', 'none'];
const reportsScenarios: readonly ReportsScenario[] = ['default', 'empty', 'error'];
const writeScenarios: readonly DiaryWriteScenario[] = ['default', 'stale', 'forbidden', 'rate-limited', 'error'];

export function readDiariesScenario(value: string | null): DiariesScenario {
  return diariesScenarios.find((scenario) => scenario === value) ?? 'default';
}

export function readMessagesScenario(value: string | null): MessagesScenario {
  return messagesScenarios.find((scenario) => scenario === value) ?? 'default';
}

export function readPinnedScenario(value: string | null): PinnedScenario {
  return pinnedScenarios.find((scenario) => scenario === value) ?? 'default';
}

export function readReportsScenario(value: string | null): ReportsScenario {
  return reportsScenarios.find((scenario) => scenario === value) ?? 'default';
}

export function readDiaryWriteScenario(value: string | null): DiaryWriteScenario {
  return writeScenarios.find((scenario) => scenario === value) ?? 'default';
}

interface StoredDiary {
  readonly id: string;
  title: string;
  strains: string[];
  visibility: DiaryVisibility;
  readonly owner: string;
  readonly createdAt: string;
  updatedAt: string;
}

export interface StoredMessage {
  readonly id: string;
  readonly diaryId: string;
  readonly author: string;
  text: string;
  /** The message's one image, which never changes (readings chosen 19). */
  readonly image: MessageImage | null;
  readonly createdAt: string;
  editedAt: string | null;
}

interface StoredReport {
  readonly messageId: string;
  readonly reporter: string;
  readonly at: string;
}

/** What a suspension from «Denúncias» recorded, for the tests. */
export interface MockSuspension {
  readonly duration: '7d' | '30d' | 'none';
  readonly reason: string;
  readonly deleteMessage: boolean;
}

interface DiariesState {
  diaries: StoredDiary[];
  messages: StoredMessage[];
  /** The one pinned diary of each account, by account id. */
  pins: Map<string, string>;
  /** When each account last read each diary, as `${accountId}:${diaryId}`. */
  reads: Map<string, string>;
  /** Until read, a diary counts as read at this instant, so its newer messages are new. */
  seenBefore: Map<string, string>;
  /**
   * The open reports, by `${reporterKey}:${messageId}`: a reader reports a message at most once.
   * The key is the reporter's account id, or `seed:<nickname>` for the seeded ones.
   */
  reports: Map<string, StoredReport>;
  /** Whether the queue shows the fixtures' seeded reports, the discussions' included. */
  seededQueue: boolean;
  /** The suspensions «Denúncias» set, by account id. */
  suspensions: Map<string, MockSuspension>;
  /** Each diary's `feedVersion` (contract, readings chosen 15); a diary never changed is at 0. */
  feedVersions: Map<string, number>;
  /** The version at which each message was last posted or edited; a seeded one is at 0. */
  messageVersions: Map<string, number>;
  /** Every deleted message, with its diary and the version its deletion made. */
  deletions: { readonly diaryId: string; readonly messageId: string; readonly version: number }[];
  nextId: number;
}

const [northernLights, cobaloIndoor] = diariesDefault.body.diaries;
const northernId = northernLights?.id ?? '';

function stored(source: Diary | undefined): StoredDiary[] {
  return source === undefined
    ? []
    : [
        {
          id: source.id,
          title: source.title,
          strains: [...source.strains],
          visibility: source.visibility,
          owner: source.owner.nickname,
          createdAt: source.createdAt,
          updatedAt: source.updatedAt,
        },
      ];
}

function asDiary(value: (typeof diariesDefault.body.diaries)[number] | undefined): Diary | undefined {
  return value === undefined ? undefined : { ...value, visibility: value.visibility === 'public' ? 'public' : 'members' };
}

const uuid = (n: number) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;

/** More fictitious diaries, as on the approved prototype (decisions, 2026-12-11). */
const moreDiaries: readonly StoredDiary[] = [
  { id: uuid(0xd1), title: 'Orgânico na varanda', strains: ['Jack Herer'], visibility: 'public', owner: 'clorofilhas', createdAt: '2026-11-18T10:00:00.000Z', updatedAt: '2026-11-18T10:00:00.000Z' },
  { id: uuid(0xd2), title: 'Seleção de fenótipo', strains: ['Mimosa', 'Runtz', 'Gelato 41'], visibility: 'members', owner: 'ganjalf', createdAt: '2026-11-15T10:00:00.000Z', updatedAt: '2026-11-15T10:00:00.000Z' },
  { id: uuid(0xd3), title: 'Zion: solo vivo', strains: ['Amnesia Haze'], visibility: 'public', owner: 'zion', createdAt: '2026-11-10T10:00:00.000Z', updatedAt: '2026-11-10T10:00:00.000Z' },
  { id: uuid(0xd4), title: 'Mãe de clones 2026', strains: ['Northern Lights', 'Skunk #1'], visibility: 'members', owner: 'aninha', createdAt: '2026-11-08T10:00:00.000Z', updatedAt: '2026-11-08T10:00:00.000Z' },
];

const strainPool = ['Northern Lights', 'Blue Dream', 'Gorilla Glue', 'Jack Herer', 'Amnesia Haze', 'White Widow', 'Durban Poison', 'Critical Auto'];
const ownerPool = ['cobalo', 'zion', 'clorofilhas', 'ganjalf', 'stoned', 'aninha'];

function manyDiaries(): StoredDiary[] {
  return Array.from({ length: 45 }, (_, index) => {
    const created = new Date(Date.UTC(2026, 10, 30, 12) - index * 6 * 60 * 60 * 1000).toISOString();
    return {
      id: uuid(0x1000 + index),
      title: `Diário de teste ${String(index + 1)}`,
      strains: [strainPool[index % strainPool.length] ?? 'Skunk #1'],
      visibility: index % 3 === 0 ? 'public' : 'members',
      owner: ownerPool[index % ownerPool.length] ?? 'zion',
      createdAt: created,
      updatedAt: created,
    };
  });
}

const extraMessages: readonly Omit<StoredMessage, 'diaryId'>[] = [
  { id: uuid(0xe1), author: 'zion', text: 'Fica de olho na umidade agora que esfriou. Aqui o meu passou de 70% e precisei de exaustor.', image: null, createdAt: '2026-12-08T13:30:00.000Z', editedAt: null },
  { id: uuid(0xe2), author: 'clorofilhas', text: 'Concordo. E vale abrir um pouco a copa pra circular ar embaixo.', image: null, createdAt: '2026-12-08T14:05:00.000Z', editedAt: null },
  { id: uuid(0xe3), author: 'aninha', text: 'Fiz LST hoje nas duas maiores.\nVou mandar notícias amanhã.', image: null, createdAt: '2026-12-09T00:40:00.000Z', editedAt: null },
  { id: uuid(0xe4), author: 'aninha', text: 'Responderam bem ao LST: copa mais plana, todas as pontas na mesma altura.', image: null, createdAt: '2026-12-09T10:55:00.000Z', editedAt: null },
];

/** A nickname of the longest length (20 characters), for the layout audit at 320 px. */
export const longNickname = 'umapelidobemcomprido';

/** The `many` feed's authors, each with a tone of their own in the feed (decisions, 2026-12-11). */
const manyAuthors = ['aninha', 'cobalo', 'zion', 'clorofilhas', 'stoned', 'ganjalf', 'bruno', longNickname] as const;

/** Messages in two more diaries, reported in the `default` queue (as on the part 2 prototype). */
const reportedMessages: readonly StoredMessage[] = [
  { id: uuid(0xe6), diaryId: uuid(0xd3), author: 'stoned', text: 'Vendo sementes, chama no privado que eu passo o contato.', image: null, createdAt: '2026-12-06T21:14:00.000Z', editedAt: null },
  { id: uuid(0xe7), diaryId: uuid(0xd1), author: 'bruno', text: 'Olha o link do meu canal pra mais dicas: www.exemplo.com/canal', image: null, createdAt: '2026-12-05T11:30:00.000Z', editedAt: null },
];

/** The fixture's diary report: the queue's discussion report is `discussionsHandlers.ts`'. */
const diaryReport = parseReports(reportsDefault.body).flatMap((entry) => (entry.source === 'diary' ? [entry] : []))[0];

/** The fixture's report and two more: by nickname, with the instant of each report. */
const seededReports: readonly { readonly messageId: string; readonly reporter: string; readonly at: string }[] = [
  ...(diaryReport?.reporters.map((reporter, index) => ({
    messageId: diaryReport.messageId,
    reporter,
    at: index === 0 ? diaryReport.firstReportedAt : diaryReport.lastReportedAt,
  })) ?? []),
  { messageId: uuid(0xe6), reporter: 'aninha', at: '2026-12-06T21:40:00.000Z' },
  { messageId: uuid(0xe6), reporter: 'zion', at: '2026-12-07T08:10:00.000Z' },
  { messageId: uuid(0xe6), reporter: 'clorofilhas', at: '2026-12-08T09:30:00.000Z' },
  { messageId: uuid(0xe7), reporter: 'clorofilhas', at: '2026-12-05T12:05:00.000Z' },
  { messageId: uuid(0xe7), reporter: 'zion', at: '2026-12-05T13:00:00.000Z' },
];

function seededMessages(scenario: MessagesScenario): StoredMessage[] {
  if (scenario === 'empty') {
    return [];
  }
  if (scenario === 'many') {
    return Array.from({ length: 75 }, (_, index) => ({
      id: uuid(0x2000 + index),
      diaryId: northernId,
      author: manyAuthors[index % manyAuthors.length] ?? 'aninha',
      text: `Mensagem ${String(index + 1)} do diário.`,
      image: null,
      createdAt: new Date(Date.UTC(2026, 10, 20, 12) + index * 5 * 60 * 60 * 1000).toISOString(),
      editedAt: null,
    }));
  }
  return [
    ...messagesDefault.body.messages.map((message) => ({
      id: message.id,
      diaryId: northernId,
      author: message.author.nickname,
      text: message.text,
      image: message.image,
      createdAt: message.createdAt,
      editedAt: message.editedAt,
    })),
    ...extraMessages.map((message) => ({ ...message, diaryId: northernId })),
    {
      id: uuid(0xe5),
      diaryId: cobaloIndoor?.id ?? '',
      author: 'cobalo',
      text: 'Primeira semana de flora. Baixei a umidade para 50%.',
      image: null,
      createdAt: cobaloIndoor?.lastActivityAt ?? '2026-12-07T21:10:00.000Z',
      editedAt: null,
    },
    ...reportedMessages,
  ];
}

function seed(
  diaries: DiariesScenario,
  messages: MessagesScenario,
  pinned: PinnedScenario,
  reports: ReportsScenario,
): DiariesState {
  const list =
    diaries === 'empty'
      ? []
      : diaries === 'many'
        ? [...stored(asDiary(northernLights)), ...manyDiaries()]
        : [...stored(asDiary(northernLights)), ...stored(asDiary(cobaloIndoor)), ...moreDiaries.map((diary) => ({ ...diary, strains: [...diary.strains] }))];
  const ids = new Set(list.map((diary) => diary.id));
  const seededFeed = seededMessages(messages).filter((message) => ids.has(message.diaryId));
  const messageIds = new Set(seededFeed.map((message) => message.id));

  return {
    diaries: list,
    messages: seededFeed,
    pins: new Map(pinned === 'default' && ids.has(northernId) ? [[anaId, northernId]] : []),
    reads: new Map(),
    // The fixture's `hasNew`: the reader has not seen Cobalo's last message.
    seenBefore: new Map([[cobaloIndoor?.id ?? '', '2026-12-01T00:00:00.000Z']]),
    reports: new Map(
      (reports === 'empty' ? [] : seededReports)
        .filter((item) => messageIds.has(item.messageId))
        .map((item) => [`seed:${item.reporter}:${item.messageId}`, item]),
    ),
    seededQueue: reports !== 'empty',
    suspensions: new Map(),
    feedVersions: new Map(),
    messageVersions: new Map(),
    deletions: [],
    nextId: 1,
  };
}

let state: DiariesState = seed('default', 'default', 'default', 'default');

/** Back to the scenarios' state (after each test, and when the dev worker starts). */
export function resetMockDiaries(
  diaries: DiariesScenario = 'default',
  messages: MessagesScenario = 'default',
  pinned: PinnedScenario = 'default',
  reports: ReportsScenario = 'default',
): void {
  state = seed(diaries, messages, pinned, reports);
}

/** The diary's next `feedVersion`, now its current one. */
function bumpFeed(diaryId: string): number {
  const version = (state.feedVersions.get(diaryId) ?? 0) + 1;

  state.feedVersions.set(diaryId, version);
  return version;
}

/** A message posted or edited: it joins the changes after the version this makes. */
function touchMessage(message: StoredMessage): void {
  state.messageVersions.set(message.id, bumpFeed(message.diaryId));
}

/** The changes route caps a listing at this many; past it the answer is a reset. */
const maxFeedChanges = 100;

/**
 * What changed in a diary's feed since `since` (contract, readings chosen 15), shared by the
 * member and the public routes: `null` when `since` is not a `feedVersion`.
 */
export function mockFeedChanges(
  diaryId: string,
  since: string | null,
): { readonly feedVersion: string; readonly reset: boolean; readonly messages: readonly StoredMessage[]; readonly deletedIds: readonly string[] } | null {
  const current = state.feedVersions.get(diaryId) ?? 0;
  const feedVersion = String(current);

  if (since === null) {
    return { feedVersion, reset: false, messages: [], deletedIds: [] };
  }
  if (!/^(0|[1-9][0-9]{0,17})$/.test(since)) {
    return null;
  }

  const from = Number(since);
  const messages = state.messages
    .filter((message) => message.diaryId === diaryId && (state.messageVersions.get(message.id) ?? 0) > from)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  const deletedIds = state.deletions.filter((item) => item.diaryId === diaryId && item.version > from).map((item) => item.messageId);

  if (from > current || messages.length + deletedIds.length > maxFeedChanges) {
    return { feedVersion, reset: true, messages: [], deletedIds: [] };
  }
  return { feedVersion, reset: false, messages, deletedIds };
}

/** A message leaves its diary for good, and its open reports close (contract, readings chosen 5). */
function removeMessage(messageId: string): void {
  const removed = state.messages.find((message) => message.id === messageId);

  if (removed !== undefined) {
    state.deletions.push({ diaryId: removed.diaryId, messageId, version: bumpFeed(removed.diaryId) });
  }
  state.messages = state.messages.filter((message) => message.id !== messageId);
  for (const [key, report] of state.reports) {
    if (report.messageId === messageId) {
      state.reports.delete(key);
    }
  }
}

/** The fixture's author account, for `@cobalo`, who has no account in the mock directory. */
const fixtureAuthor = diaryReport?.author;

/** The community entry's author account, for `@stoned`, who has none either (readings chosen 20). */
const communityAuthor = parseReports(reportsDefault.body).flatMap((entry) => (entry.source === 'community' ? [entry.author] : []))[0];

/** The account behind a nickname: a directory account that holds it, else a stable fictitious id. */
function authorAccount(nickname: string): { readonly accountId: string; readonly isAdmin: boolean } {
  const account = mockAccounts().find((candidate) => mockNicknameOf(candidate) === nickname);

  if (account !== undefined) {
    return { accountId: account.id, isAdmin: isMockAdmin(account) };
  }
  if (fixtureAuthor !== undefined && nickname === fixtureAuthor.nickname) {
    return { accountId: fixtureAuthor.accountId, isAdmin: false };
  }
  if (communityAuthor !== undefined && nickname === communityAuthor.nickname) {
    return { accountId: communityAuthor.accountId, isAdmin: false };
  }
  const sum = Array.from(nickname).reduce((total, character) => total * 31 + (character.codePointAt(0) ?? 0), 7) % 0xffffff;
  return { accountId: uuid(0xa000_0000 + sum), isAdmin: false };
}

/** The open queue, the most recently reported first (readings chosen 6). */
function reportQueue() {
  const byMessage = new Map<string, StoredReport[]>();

  for (const report of state.reports.values()) {
    byMessage.set(report.messageId, [...(byMessage.get(report.messageId) ?? []), report]);
  }
  return [...byMessage.entries()]
    .flatMap(([messageId, reports]): ReportEntry[] => {
      const message = state.messages.find((item) => item.id === messageId);
      const diary = state.diaries.find((item) => item.id === message?.diaryId);

      if (message === undefined || diary === undefined) {
        return [];
      }
      const times = reports.map((report) => report.at).sort();
      return [
        {
          messageId,
          source: 'diary',
          diary: { id: diary.id, title: diary.title },
          discussion: null,
          isOpening: false,
          author: { ...authorAccount(message.author), nickname: message.author },
          text: message.text,
          image: message.image,
          sentAt: message.createdAt,
          firstReportedAt: times[0] ?? message.createdAt,
          lastReportedAt: times.at(-1) ?? message.createdAt,
          reporters: [...new Set(reports.map((report) => report.reporter))],
        },
      ];
    })
    .concat(mockDiscussionReportQueue(state.seededQueue).map(discussionEntry))
    .concat(mockPartnerReportQueue(state.seededQueue).map(partnerEntry))
    .concat(mockRoomReportQueue(state.seededQueue).map(roomEntry))
    .concat(mockCommunityReportQueue(state.seededQueue).map(communityEntry))
    .sort((a, b) => b.lastReportedAt.localeCompare(a.lastReportedAt) || reportId(a).localeCompare(reportId(b)));
}

/** A room message's reports, as a queue entry (`contracts/diaries/v1/`, readings chosen 18). */
function roomEntry(report: MockRoomReportEntry): MessageReportEntry {
  const times = report.reports.map((item) => item.at);

  return {
    messageId: report.messageId,
    source: 'room',
    room: report.room,
    author: { ...authorAccount(report.author), nickname: report.author },
    text: report.text,
    image: report.image,
    sentAt: report.sentAt,
    firstReportedAt: times[0] ?? report.sentAt,
    lastReportedAt: times.at(-1) ?? report.sentAt,
    reporters: [...new Set(report.reports.map((item) => item.reporter))],
  };
}

/** A community message's reports, as a queue entry (`contracts/diaries/v1/`, readings chosen 20). */
function communityEntry(report: MockCommunityReport): MessageReportEntry {
  const times = report.reports.map((item) => item.at).sort();

  return {
    messageId: report.messageId,
    source: 'community',
    tab: report.tab,
    author: { ...authorAccount(report.author), nickname: report.author },
    text: report.text,
    image: report.image,
    sentAt: report.sentAt,
    firstReportedAt: times[0] ?? report.sentAt,
    lastReportedAt: times.at(-1) ?? report.sentAt,
    reporters: [...new Set(report.reports.map((item) => item.reporter))],
  };
}

/** A partner space's reports, as a queue entry (`contracts/diaries/v1/`, readings chosen 17). */
function partnerEntry(report: MockPartnerReport): ReportEntry {
  const items = report.reports.map((item) => ({ reporter: item.reporter, text: item.text, reportedAt: item.at }));

  return {
    source: 'partner',
    partner: report.partner,
    owner: { nickname: report.owner },
    firstReportedAt: items[0]?.reportedAt ?? '',
    lastReportedAt: items.at(-1)?.reportedAt ?? '',
    reports: items,
  };
}

/** A discussion message's reports, as a queue entry (`contracts/diaries/v1/`, readings chosen 16). */
function discussionEntry(report: MockDiscussionReport): MessageReportEntry {
  const times = report.reports.map((item) => item.at).sort();

  return {
    messageId: report.messageId,
    source: 'discussion',
    diary: null,
    discussion: report.discussion,
    isOpening: report.isOpening,
    author: { ...authorAccount(report.author), nickname: report.author },
    text: report.text,
    image: report.image,
    sentAt: report.sentAt,
    firstReportedAt: times[0] ?? report.sentAt,
    lastReportedAt: times.at(-1) ?? report.sentAt,
    reporters: [...new Set(report.reports.map((item) => item.reporter))],
  };
}

/** The public diaries of the store, for the public routes (`publicDiariesHandlers.ts`). */
export function mockPublicDiaries() {
  return state.diaries
    .filter((diary) => diary.visibility === 'public')
    .map((diary) => ({
      id: diary.id,
      title: diary.title,
      strains: [...diary.strains],
      owner: { nickname: diary.owner },
      createdAt: diary.createdAt,
      lastActivityAt: lastActivity(diary),
    }));
}

/**
 * A diary's messages, oldest first, in their public shape: no image, and a message that is only
 * an image left out (readings chosen 19).
 */
export function mockPublicMessages(diaryId: string) {
  return state.messages
    .filter((message) => message.diaryId === diaryId && message.text !== '')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
    .map((message) => ({
      id: message.id,
      author: { nickname: message.author },
      text: message.text,
      createdAt: message.createdAt,
      editedAt: message.editedAt,
    }));
}

function mockId(): string {
  state.nextId += 1;
  return uuid(0x9000_0000 + state.nextId);
}

const listPageSize = 20;
const feedPageSize = 30;

function lastActivity(diary: StoredDiary): string {
  const times = state.messages.filter((message) => message.diaryId === diary.id).map((message) => message.createdAt);
  return times.reduce((latest, time) => (time > latest ? time : latest), diary.createdAt);
}

interface Reader {
  readonly account: MockAccount;
  readonly nickname: string | null;
}

function hasNew(diary: StoredDiary, reader: Reader): boolean {
  const seen = state.reads.get(`${reader.account.id}:${diary.id}`) ?? state.seenBefore.get(diary.id);

  return (
    seen !== undefined &&
    state.messages.some(
      (message) => message.diaryId === diary.id && message.author !== reader.nickname && message.createdAt > seen,
    )
  );
}

function diaryBody(diary: StoredDiary, reader: Reader): Diary {
  const isOwner = diary.owner === reader.nickname;

  return {
    id: diary.id,
    title: diary.title,
    strains: [...diary.strains],
    visibility: diary.visibility,
    owner: { nickname: diary.owner },
    createdAt: diary.createdAt,
    lastActivityAt: lastActivity(diary),
    updatedAt: diary.updatedAt,
    isOwner,
    canDelete: isOwner || isMockAdmin(reader.account),
    pinned: state.pins.get(reader.account.id) === diary.id,
    hasNew: hasNew(diary, reader),
  };
}

function messageBody(message: StoredMessage, diary: StoredDiary, reader: Reader): DiaryMessage {
  const mine = message.author === reader.nickname;

  return {
    id: message.id,
    author: { nickname: message.author },
    text: message.text,
    image: message.image,
    createdAt: message.createdAt,
    editedAt: message.editedAt,
    canEdit: mine,
    canDelete: mine || diary.owner === reader.nickname,
    canReport: !mine,
  };
}

/** Lower case, no accents: the list's search (contract, readings chosen 3). */
function plain(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');
}

const noStore = { 'Cache-Control': 'no-store' };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** An `imageId`: a UUID in lower case (readings chosen 19). */
const lowerUuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function cleanOne(value: unknown, max: number, lineBreaks: boolean): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const text = value.normalize('NFC').trim();
  const forbiddenCharacter = lineBreaks ? /[\p{Cf}]|(?!\n)\p{Cc}/u : /[\p{Cc}\p{Cf}]/u;
  const length = Array.from(text).length;

  return length === 0 || length > max || forbiddenCharacter.test(text) ? null : text;
}

/** A text that may be empty, as beside an image: 0 to `max` characters after NFC and trimming. */
function cleanText(value: unknown, max: number): string | null {
  return value === '' || (typeof value === 'string' && value.normalize('NFC').trim() === '') ? '' : cleanOne(value, max, true);
}

async function readJson(request: Request, keys: readonly string[]): Promise<Readonly<Record<string, unknown>> | null> {
  const data: unknown = await request.json().catch(() => null);
  return hasExactKeys(data, keys) ? data : null;
}

interface Draft {
  readonly title: string;
  readonly strains: string[];
  readonly visibility: DiaryVisibility;
}

function readDraft(body: Readonly<Record<string, unknown>> | null): Draft | null {
  const title = cleanOne(body?.['title'], 80, false);
  const visibility = body?.['visibility'];
  const rawStrains = body?.['strains'];

  if (title === null || (visibility !== 'members' && visibility !== 'public') || !Array.isArray(rawStrains)) {
    return null;
  }

  const strains = rawStrains.map((strain) => cleanOne(strain, 60, false));
  const valid = strains.filter((strain): strain is string => strain !== null);
  const distinct = new Set(valid.map((strain) => strain.toLocaleLowerCase('pt-BR')));

  if (valid.length !== strains.length || valid.length === 0 || valid.length > 10 || distinct.size !== valid.length) {
    return null;
  }
  return { title, strains: valid, visibility };
}

type Params = Readonly<Record<string, string | readonly string[] | undefined>>;
type Route = (request: Request, reader: Reader, params: Params) => Response | Promise<Response>;

function param(params: Params, name: string): string {
  const value = params[name];
  return typeof value === 'string' ? value : '';
}

/** The cursor of the page at `offset`: opaque to the app. */
const cursorOf = (offset: number) => `p${String(offset)}`;

function offsetOf(cursor: string | null): number | null {
  if (cursor === null) {
    return 0;
  }
  const match = /^p(\d{1,6})$/.exec(cursor);
  return match === null ? null : Number(match[1]);
}

/**
 * The member routes and the admins' report queue of `contracts/diaries/v1/` over an in-memory
 * store, for development and tests; the public routes are `publicDiariesHandlers.ts`, over the
 * same store.
 * No `delay()`, so tests can run them under fake timers.
 */
export function diariesHandlers(scenarios: {
  readonly diaries: DiariesScenario;
  readonly messages?: MessagesScenario;
  readonly writes?: DiaryWriteScenario;
  readonly reports?: ReportsScenario;
  readonly session?: SessionScenario;
}) {
  const writes = scenarios.writes ?? 'default';

  const guard =
    (route: Route, options: { readonly feed?: boolean; readonly settings?: boolean; readonly admin?: boolean } = {}) =>
    async ({ request, params }: { readonly request: Request; readonly params: Params }) => {
      if (
        (options.admin !== true && scenarios.diaries === 'error') ||
        (options.feed === true && scenarios.messages === 'error') ||
        (options.admin === true && request.method === 'GET' && scenarios.reports === 'error')
      ) {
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
      // The admins' queue reads the role on each request (contract, «Requests»).
      if (options.admin === true && !isMockAdmin(account)) {
        return fixtureResponse(forbidden);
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
        if (writes === 'stale' && options.settings === true) {
          return fixtureResponse(stale);
        }
      }
      return route(request, { account, nickname: mockNicknameOf(account) }, params);
    };

  /** The diary named by the path, or the answer that refuses it. */
  const findDiary = (params: Params): StoredDiary | Response => {
    const id = param(params, 'id');

    if (!uuidPattern.test(id)) {
      return fixtureResponse(invalidInput);
    }
    return state.diaries.find((diary) => diary.id === id) ?? fixtureResponse(notFound);
  };

  const findMessage = (diary: StoredDiary, params: Params): StoredMessage | Response => {
    const id = param(params, 'messageId');

    if (!uuidPattern.test(id)) {
      return fixtureResponse(invalidInput);
    }
    return state.messages.find((message) => message.id === id && message.diaryId === diary.id) ?? fixtureResponse(notFound);
  };

  const diaryAnswer = (diary: StoredDiary, reader: Reader, status = 200) =>
    HttpResponse.json({ diary: diaryBody(diary, reader) }, { status, headers: noStore });

  return [
    http.get(
      reportPaths.list,
      guard(() => HttpResponse.json({ reports: reportQueue() }, { headers: noStore }), { admin: true }),
    ),
    http.post(
      `${reportPaths.list}/:messageId/:action`,
      guard(
        async (request, reader, params) => {
          const messageId = param(params, 'messageId');
          const action = param(params, 'action');

          if (!uuidPattern.test(messageId) || !['ignore', 'delete-message', 'suspend', 'pause'].includes(action)) {
            return fixtureResponse(invalidInput);
          }

          const found = reportQueue().find((item) => reportId(item) === messageId);
          let suspension: MockSuspension | null = null;
          let pauseReason: string | null = null;

          if (action === 'pause') {
            pauseReason = cleanOne((await readJson(request, ['reason']))?.['reason'], 500, false);

            if (pauseReason === null) {
              return fixtureResponse(invalidInput);
            }
          } else if (action === 'suspend') {
            const body = await readJson(request, ['duration', 'reason', 'deleteMessage']);
            const duration = body?.['duration'];
            const reason = cleanOne(body?.['reason'], 500, false);
            const deleteMessage = body?.['deleteMessage'];

            if (
              (duration !== '7d' && duration !== '30d' && duration !== 'none') ||
              reason === null ||
              typeof deleteMessage !== 'boolean'
            ) {
              return fixtureResponse(invalidInput);
            }
            suspension = { duration, reason, deleteMessage };
          } else if ((await request.text()) !== '') {
            return fixtureResponse(invalidInput);
          }
          // A partner space takes `ignore` and `pause`; a message every action but `pause` (readings chosen 17).
          if (found?.source === 'partner') {
            if (action !== 'ignore' && pauseReason === null) {
              return fixtureResponse(notFound);
            }
            mockResolvePartnerReport(messageId, pauseReason === null ? 'ignore' : 'pause', reader.nickname ?? reader.account.id, pauseReason ?? '');
            return noContentResponse(noContent);
          }

          const entry = found;

          if (entry === undefined || pauseReason !== null) {
            return fixtureResponse(notFound);
          }
          if (suspension !== null) {
            if (entry.author.accountId === reader.account.id) {
              return fixtureResponse(accessSelf);
            }
            if (entry.author.isAdmin) {
              return fixtureResponse(accessTargetIsAdmin);
            }
            state.suspensions.set(entry.author.accountId, suspension);
          }
          const remove = action === 'delete-message' || suspension?.deleteMessage === true;

          if (entry.source === 'room') {
            mockResolveRoomReport(messageId, remove ? 'delete' : 'ignore');
            return noContentResponse(noContent);
          }
          if (entry.source === 'community') {
            mockResolveCommunityReport(messageId, remove ? 'remove' : 'ignore', reader.account.id, suspension?.reason ?? 'Removida em «Denúncias».');
            return noContentResponse(noContent);
          }
          if (entry.source === 'discussion') {
            mockResolveDiscussionReport(
              messageId,
              remove ? 'remove' : 'ignore',
              reader.account.id,
              suspension?.reason ?? 'Removida em «Denúncias».',
            );
            return noContentResponse(noContent);
          }
          if (remove) {
            removeMessage(messageId);
          }
          for (const [key, report] of state.reports) {
            if (report.messageId === messageId) {
              state.reports.delete(key);
            }
          }
          return noContentResponse(noContent);
        },
        { admin: true },
      ),
    ),
    http.get(
      diaryPaths.list,
      guard((request, reader) => {
        const url = new URL(request.url);
        const keys = [...url.searchParams.keys()];
        const scope = url.searchParams.get('scope') ?? 'all';
        const q = (url.searchParams.get('q') ?? '').normalize('NFC').trim();
        const offset = offsetOf(url.searchParams.get('cursor'));

        if (
          keys.some((key) => !['scope', 'q', 'cursor'].includes(key)) ||
          new Set(keys).size !== keys.length ||
          (scope !== 'all' && scope !== 'mine') ||
          Array.from(q).length > 80 ||
          offset === null
        ) {
          return fixtureResponse(invalidInput);
        }

        const needle = plain(q.replace(/^@/, ''));
        const matching = state.diaries
          .filter((diary) => scope === 'all' || diary.owner === reader.nickname)
          .filter(
            (diary) =>
              needle === '' || [diary.owner, diary.title, ...diary.strains].some((field) => plain(field).includes(needle)),
          )
          .map((diary) => diaryBody(diary, reader))
          .sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt) || a.id.localeCompare(b.id));
        const page = matching.slice(offset, offset + listPageSize);
        const next = offset + listPageSize < matching.length ? cursorOf(offset + listPageSize) : null;

        return HttpResponse.json({ diaries: page, nextCursor: next }, { headers: noStore });
      }),
    ),
    http.post(
      diaryPaths.list,
      guard(async (request, reader) => {
        const draft = readDraft(await readJson(request, ['title', 'strains', 'visibility']));

        if (draft === null) {
          return fixtureResponse(invalidInput);
        }
        if (reader.nickname === null) {
          return fixtureResponse(nicknameRequired);
        }

        const now = new Date().toISOString();
        const diary: StoredDiary = { id: mockId(), ...draft, owner: reader.nickname, createdAt: now, updatedAt: now };
        state.diaries.push(diary);
        return diaryAnswer(diary, reader, 201);
      }),
    ),
    http.get(
      diaryPaths.pinned,
      guard((_request, reader) => {
        const pinned = state.diaries.find((diary) => diary.id === state.pins.get(reader.account.id));
        return HttpResponse.json({ diary: pinned === undefined ? null : diaryBody(pinned, reader) }, { headers: noStore });
      }),
    ),
    http.get(
      `${diaryPaths.list}/:id`,
      guard((_request, reader, params) => {
        const diary = findDiary(params);
        return diary instanceof Response ? diary : diaryAnswer(diary, reader);
      }),
    ),
    http.put(
      `${diaryPaths.list}/:id`,
      guard(
        async (request, reader, params) => {
          const diary = findDiary(params);

          if (diary instanceof Response) {
            return diary;
          }

          const body = await readJson(request, ['title', 'strains', 'visibility', 'expectedUpdatedAt']);
          const draft = readDraft(body);
          const expected = body?.['expectedUpdatedAt'];

          if (draft === null || typeof expected !== 'string') {
            return fixtureResponse(invalidInput);
          }
          if (diary.owner !== reader.nickname) {
            return fixtureResponse(forbidden);
          }
          if (expected !== diary.updatedAt) {
            return fixtureResponse(stale);
          }

          const changed =
            draft.title !== diary.title ||
            draft.visibility !== diary.visibility ||
            draft.strains.join('\n') !== diary.strains.join('\n');

          if (changed) {
            Object.assign(diary, draft, { updatedAt: new Date().toISOString() });
          }
          return diaryAnswer(diary, reader);
        },
        { settings: true },
      ),
    ),
    http.delete(
      `${diaryPaths.list}/:id`,
      guard((_request, reader, params) => {
        const diary = findDiary(params);

        if (diary instanceof Response) {
          return diary;
        }
        if (diary.owner !== reader.nickname && !isMockAdmin(reader.account)) {
          return fixtureResponse(forbidden);
        }
        state.diaries = state.diaries.filter((item) => item.id !== diary.id);
        for (const message of state.messages.filter((item) => item.diaryId === diary.id)) {
          removeMessage(message.id);
        }
        for (const [accountId, pinned] of state.pins) {
          if (pinned === diary.id) {
            state.pins.delete(accountId);
          }
        }
        return noContentResponse(noContent);
      }),
    ),
    http.put(
      `${diaryPaths.list}/:id/pin`,
      guard(async (request, reader, params) => {
        const diary = findDiary(params);

        if (diary instanceof Response) {
          return diary;
        }

        const pinned = (await readJson(request, ['pinned']))?.['pinned'];

        if (typeof pinned !== 'boolean') {
          return fixtureResponse(invalidInput);
        }
        if (pinned) {
          state.pins.set(reader.account.id, diary.id);
        } else if (state.pins.get(reader.account.id) === diary.id) {
          state.pins.delete(reader.account.id);
        }
        return diaryAnswer(diary, reader);
      }),
    ),
    http.post(
      `${diaryPaths.list}/:id/read`,
      guard((_request, reader, params) => {
        const diary = findDiary(params);

        if (diary instanceof Response) {
          return diary;
        }
        state.reads.set(`${reader.account.id}:${diary.id}`, new Date().toISOString());
        return noContentResponse(noContent);
      }),
    ),
    http.get(
      `${diaryPaths.list}/:id/messages`,
      guard(
        (request, reader, params) => {
          const diary = findDiary(params);

          if (diary instanceof Response) {
            return diary;
          }

          const url = new URL(request.url);
          const keys = [...url.searchParams.keys()];
          const before = offsetOf(url.searchParams.get('before'));

          if (keys.some((key) => key !== 'before') || keys.length > 1 || before === null) {
            return fixtureResponse(invalidInput);
          }

          // Newest first by offset; each page is sent oldest first (readings chosen 2).
          const newestFirst = state.messages
            .filter((message) => message.diaryId === diary.id)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
          const page = newestFirst.slice(before, before + feedPageSize).reverse();
          const next = before + feedPageSize < newestFirst.length ? cursorOf(before + feedPageSize) : null;

          return HttpResponse.json(
            { messages: page.map((message) => messageBody(message, diary, reader)), nextBefore: next },
            { headers: noStore },
          );
        },
        { feed: true },
      ),
    ),
    http.get(
      `${diaryPaths.list}/:id/changes`,
      guard(
        (request, reader, params) => {
          const diary = findDiary(params);

          if (diary instanceof Response) {
            return diary;
          }

          const url = new URL(request.url);
          const keys = [...url.searchParams.keys()];
          const changes = keys.every((key) => key === 'since') && keys.length <= 1 ? mockFeedChanges(diary.id, url.searchParams.get('since')) : null;

          if (changes === null) {
            return fixtureResponse(invalidInput);
          }
          return HttpResponse.json(
            { ...changes, messages: changes.messages.map((message) => messageBody(message, diary, reader)) },
            { headers: noStore },
          );
        },
        { feed: true },
      ),
    ),
    http.post(
      `${diaryPaths.list}/:id/messages`,
      guard(async (request, reader, params) => {
        const diary = findDiary(params);

        if (diary instanceof Response) {
          return diary;
        }

        const body: unknown = await request.json().catch(() => null);
        const withImage = hasExactKeys(body, ['text', 'imageId']);
        const fields = withImage || hasExactKeys(body, ['text']) ? body : null;
        const imageId = fields?.['imageId'];
        const text = withImage ? cleanText(fields?.['text'], 4000) : cleanOne(fields?.['text'], 4000, true);

        if (text === null || (withImage && (typeof imageId !== 'string' || !lowerUuidPattern.test(imageId)))) {
          return fixtureResponse(invalidInput);
        }
        if (reader.nickname === null) {
          return fixtureResponse(nicknameRequired);
        }

        // Only the sender's own pending `message` image may be attached, once (readings chosen 19).
        const image = typeof imageId === 'string' ? mockAttachMessageImage(imageId) : null;

        if (typeof imageId === 'string' && image === null) {
          return fixtureResponse(imageUnusable);
        }

        const message: StoredMessage = {
          id: mockId(),
          diaryId: diary.id,
          author: reader.nickname,
          text,
          image,
          createdAt: new Date().toISOString(),
          editedAt: null,
        };
        state.messages.push(message);
        touchMessage(message);
        return HttpResponse.json({ message: messageBody(message, diary, reader) }, { status: 201, headers: noStore });
      }),
    ),
    http.put(
      `${diaryPaths.list}/:id/messages/:messageId`,
      guard(async (request, reader, params) => {
        const diary = findDiary(params);
        const message = diary instanceof Response ? diary : findMessage(diary, params);

        if (diary instanceof Response || message instanceof Response) {
          return message instanceof Response ? message : fixtureResponse(notFound);
        }

        const raw = (await readJson(request, ['text']))?.['text'];
        // A message with an image may be left with no text (readings chosen 19).
        const text = message.image === null ? cleanOne(raw, 4000, true) : cleanText(raw, 4000);

        if (text === null) {
          return fixtureResponse(invalidInput);
        }
        if (message.author !== reader.nickname) {
          return fixtureResponse(forbidden);
        }
        if (message.text !== text) {
          message.text = text;
          message.editedAt = new Date().toISOString();
          touchMessage(message);
        }
        return HttpResponse.json({ message: messageBody(message, diary, reader) }, { headers: noStore });
      }),
    ),
    http.delete(
      `${diaryPaths.list}/:id/messages/:messageId`,
      guard((_request, reader, params) => {
        const diary = findDiary(params);
        const message = diary instanceof Response ? diary : findMessage(diary, params);

        if (diary instanceof Response || message instanceof Response) {
          return message instanceof Response ? message : fixtureResponse(notFound);
        }
        if (message.author !== reader.nickname && diary.owner !== reader.nickname) {
          return fixtureResponse(forbidden);
        }
        removeMessage(message.id);
        return noContentResponse(noContent);
      }),
    ),
    http.post(
      `${diaryPaths.list}/:id/messages/:messageId/reports`,
      guard((_request, reader, params) => {
        const diary = findDiary(params);
        const message = diary instanceof Response ? diary : findMessage(diary, params);

        if (diary instanceof Response || message instanceof Response) {
          return message instanceof Response ? message : fixtureResponse(notFound);
        }
        if (message.author === reader.nickname) {
          return fixtureResponse(forbidden);
        }
        if (reader.nickname !== null) {
          const key = `${reader.account.id}:${message.id}`;
          state.reports.set(key, state.reports.get(key) ?? { messageId: message.id, reporter: reader.nickname, at: new Date().toISOString() });
        }
        return noContentResponse(noContent);
      }),
    ),
  ];
}

/** Tests: whether this account reported this message. */
export function mockReported(accountId: string, messageId: string): boolean {
  return state.reports.has(`${accountId}:${messageId}`);
}

/** Tests: the suspension «Denúncias» set on this account, if any. */
export function mockSuspensionOf(accountId: string): MockSuspension | undefined {
  return state.suspensions.get(accountId);
}

/** Tests and development: another member posts in a diary, as if from another browser. */
export function mockPostAs(diaryId: string, author: string, text: string, image: MessageImage | null = null): string {
  const message: StoredMessage = { id: mockId(), diaryId, author, text, image, createdAt: new Date().toISOString(), editedAt: null };

  state.messages.push(message);
  touchMessage(message);
  return message.id;
}

/** Tests: a message's author edits it from another browser. */
export function mockEditAs(messageId: string, text: string): void {
  const message = state.messages.find((item) => item.id === messageId);

  if (message !== undefined) {
    message.text = text;
    message.editedAt = new Date().toISOString();
    touchMessage(message);
  }
}

/** Tests: a message is deleted from another browser. */
export function mockDeleteAs(messageId: string): void {
  removeMessage(messageId);
}

/** Tests: whether a message is still in its diary. */
export function mockMessageExists(messageId: string): boolean {
  return state.messages.some((message) => message.id === messageId);
}

/** Tests: changes a diary's settings as another tab would, behind the page's back. */
export function touchMockDiary(id: string, title: string): void {
  const diary = state.diaries.find((item) => item.id === id);

  if (diary !== undefined) {
    diary.title = title;
    diary.updatedAt = new Date(Date.parse(diary.updatedAt) + 60_000).toISOString();
  }
}

/** Tests: the ids of the diaries in the store. */
export function mockDiaryIds(): readonly string[] {
  return state.diaries.map((diary) => diary.id);
}
