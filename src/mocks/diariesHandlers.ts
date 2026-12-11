import { HttpResponse, http } from 'msw';

import diariesDefault from '../../contracts/diaries/v1/diaries.default.json';
import forbidden from '../../contracts/diaries/v1/forbidden.json';
import invalidInput from '../../contracts/diaries/v1/invalid-input.json';
import messagesDefault from '../../contracts/diaries/v1/messages.default.json';
import nicknameRequired from '../../contracts/diaries/v1/nickname-required.json';
import noContent from '../../contracts/diaries/v1/no-content.json';
import notFound from '../../contracts/diaries/v1/not-found.json';
import rateLimited from '../../contracts/diaries/v1/rate-limited.json';
import stale from '../../contracts/diaries/v1/stale.json';
import unavailable from '../../contracts/diaries/v1/unavailable.json';
import { diaryPaths } from '../features/diarios/api/diariesApi';
import type { Diary, DiaryMessage, DiaryVisibility } from '../features/diarios/api/diariesContract';
import { hasExactKeys } from '../lib/json';
import { mockAccessCheck, refuseRequest } from './accessCheck';
import { type MockAccount, anaId, isMockAdmin } from './mockDirectory';
import { mockNicknameOf } from './profileHandlers';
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
 * `empty`: no messages; `many`: 75 messages in «Northern Lights no armário», read in three pages
 * as the reader scrolls up; `error`: the messages route answers 503.
 */
export type MessagesScenario = 'default' | 'empty' | 'many' | 'error';

/** `default`: Ana has «Northern Lights no armário» pinned, as in the fixtures; `none`: nobody has a pin. */
export type PinnedScenario = 'default' | 'none';

/** Every write answers this: `default` lets them through; `stale` refuses only the settings' save. */
export type DiaryWriteScenario = 'default' | 'stale' | 'forbidden' | 'rate-limited' | 'error';

const diariesScenarios: readonly DiariesScenario[] = ['default', 'empty', 'many', 'error'];
const messagesScenarios: readonly MessagesScenario[] = ['default', 'empty', 'many', 'error'];
const pinnedScenarios: readonly PinnedScenario[] = ['default', 'none'];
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

interface StoredMessage {
  readonly id: string;
  readonly diaryId: string;
  readonly author: string;
  text: string;
  readonly createdAt: string;
  editedAt: string | null;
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
  /** `${accountId}:${messageId}`: a reader reports a message at most once. */
  reports: Set<string>;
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
  { id: uuid(0xe1), author: 'zion', text: 'Fica de olho na umidade agora que esfriou. Aqui o meu passou de 70% e precisei de exaustor.', createdAt: '2026-12-08T13:30:00.000Z', editedAt: null },
  { id: uuid(0xe2), author: 'clorofilhas', text: 'Concordo. E vale abrir um pouco a copa pra circular ar embaixo.', createdAt: '2026-12-08T14:05:00.000Z', editedAt: null },
  { id: uuid(0xe3), author: 'aninha', text: 'Fiz LST hoje nas duas maiores.\nVou mandar notícias amanhã.', createdAt: '2026-12-09T00:40:00.000Z', editedAt: null },
  { id: uuid(0xe4), author: 'aninha', text: 'Responderam bem ao LST: copa mais plana, todas as pontas na mesma altura.', createdAt: '2026-12-09T10:55:00.000Z', editedAt: null },
];

function seededMessages(scenario: MessagesScenario): StoredMessage[] {
  if (scenario === 'empty') {
    return [];
  }
  if (scenario === 'many') {
    return Array.from({ length: 75 }, (_, index) => ({
      id: uuid(0x2000 + index),
      diaryId: northernId,
      author: index % 3 === 0 ? 'cobalo' : 'aninha',
      text: `Mensagem ${String(index + 1)} do diário.`,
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
      createdAt: message.createdAt,
      editedAt: message.editedAt,
    })),
    ...extraMessages.map((message) => ({ ...message, diaryId: northernId })),
    {
      id: uuid(0xe5),
      diaryId: cobaloIndoor?.id ?? '',
      author: 'cobalo',
      text: 'Primeira semana de flora. Baixei a umidade para 50%.',
      createdAt: cobaloIndoor?.lastActivityAt ?? '2026-12-07T21:10:00.000Z',
      editedAt: null,
    },
  ];
}

function seed(diaries: DiariesScenario, messages: MessagesScenario, pinned: PinnedScenario): DiariesState {
  const list =
    diaries === 'empty'
      ? []
      : diaries === 'many'
        ? [...stored(asDiary(northernLights)), ...manyDiaries()]
        : [...stored(asDiary(northernLights)), ...stored(asDiary(cobaloIndoor)), ...moreDiaries.map((diary) => ({ ...diary, strains: [...diary.strains] }))];
  const ids = new Set(list.map((diary) => diary.id));

  return {
    diaries: list,
    messages: seededMessages(messages).filter((message) => ids.has(message.diaryId)),
    pins: new Map(pinned === 'default' && ids.has(northernId) ? [[anaId, northernId]] : []),
    reads: new Map(),
    // The fixture's `hasNew`: the reader has not seen Cobalo's last message.
    seenBefore: new Map([[cobaloIndoor?.id ?? '', '2026-12-01T00:00:00.000Z']]),
    reports: new Set(),
    nextId: 1,
  };
}

let state: DiariesState = seed('default', 'default', 'default');

/** Back to the scenarios' state (after each test, and when the dev worker starts). */
export function resetMockDiaries(
  diaries: DiariesScenario = 'default',
  messages: MessagesScenario = 'default',
  pinned: PinnedScenario = 'default',
): void {
  state = seed(diaries, messages, pinned);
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

function cleanOne(value: unknown, max: number, lineBreaks: boolean): string | null {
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
 * The member routes of `contracts/diaries/v1/` over an in-memory store, for development and
 * tests. The public routes and the admins' report queue come with the second part of Diários.
 * No `delay()`, so tests can run them under fake timers.
 */
export function diariesHandlers(scenarios: {
  readonly diaries: DiariesScenario;
  readonly messages?: MessagesScenario;
  readonly writes?: DiaryWriteScenario;
  readonly session?: SessionScenario;
}) {
  const writes = scenarios.writes ?? 'default';

  const guard =
    (route: Route, options: { readonly feed?: boolean; readonly settings?: boolean } = {}) =>
    async ({ request, params }: { readonly request: Request; readonly params: Params }) => {
      if (scenarios.diaries === 'error' || (options.feed === true && scenarios.messages === 'error')) {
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
        state.messages = state.messages.filter((message) => message.diaryId !== diary.id);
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
    http.post(
      `${diaryPaths.list}/:id/messages`,
      guard(async (request, reader, params) => {
        const diary = findDiary(params);

        if (diary instanceof Response) {
          return diary;
        }

        const text = cleanOne((await readJson(request, ['text']))?.['text'], 4000, true);

        if (text === null) {
          return fixtureResponse(invalidInput);
        }
        if (reader.nickname === null) {
          return fixtureResponse(nicknameRequired);
        }

        const message: StoredMessage = {
          id: mockId(),
          diaryId: diary.id,
          author: reader.nickname,
          text,
          createdAt: new Date().toISOString(),
          editedAt: null,
        };
        state.messages.push(message);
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

        const text = cleanOne((await readJson(request, ['text']))?.['text'], 4000, true);

        if (text === null) {
          return fixtureResponse(invalidInput);
        }
        if (message.author !== reader.nickname) {
          return fixtureResponse(forbidden);
        }
        message.text = text;
        message.editedAt = new Date().toISOString();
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
        state.messages = state.messages.filter((item) => item.id !== message.id);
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
        state.reports.add(`${reader.account.id}:${message.id}`);
        return noContentResponse(noContent);
      }),
    ),
  ];
}

/** Tests: whether this account reported this message. */
export function mockReported(accountId: string, messageId: string): boolean {
  return state.reports.has(`${accountId}:${messageId}`);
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
