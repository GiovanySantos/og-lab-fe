import { HttpResponse, http } from 'msw';

import audiencesDefault from '../../contracts/library/v1/audiences.default.json';
import chapterDefault from '../../contracts/library/v1/chapter.default.json';
import forbidden from '../../contracts/library/v1/forbidden.json';
import imageUnusable from '../../contracts/library/v1/image-unusable.json';
import invalidInput from '../../contracts/library/v1/invalid-input.json';
import limitReached from '../../contracts/library/v1/limit-reached.json';
import marksDefault from '../../contracts/library/v1/marks.default.json';
import nicknameRequired from '../../contracts/library/v1/nickname-required.json';
import notFound from '../../contracts/library/v1/not-found.json';
import stale from '../../contracts/library/v1/stale.json';
import textAuthor from '../../contracts/library/v1/text.author.json';
import textsDefault from '../../contracts/library/v1/texts.default.json';
import unavailable from '../../contracts/library/v1/unavailable.json';
import {
  holdsImage,
  type Audience,
  type Block,
  type BlockType,
  blockTypes,
  type ChapterStatus,
  chapterStatuses,
  type CoverColor,
  coverColors,
  type Emphasis,
  isLibraryId,
  libraryLimits,
  type MarkColor,
  markColors,
  reviewAnswers,
  parseAudience,
  parseChapter,
  parseMark,
  type TextProgress,
  type TextSource,
  textSources,
  type TextStatus,
  textStatuses,
} from '../features/biblioteca/api/libraryContract';
import { libraryPaths } from '../features/biblioteca/api/libraryPaths';
import { addDays, nextIntervals, todayInSaoPaulo, weekOf } from '../features/biblioteca/revisao/reviewSchedule';
import { hasExactKeys, isRecord } from '../lib/json';
import { mockAccessCheck, refuseRequest } from './accessCheck';
import { decide } from './accessStore';
import { mockAttachLibraryImage, mockLibraryImagePending } from './mediaHandlers';
import type { MockAccount } from './mockDirectory';
import { isMockAdmin } from './mockDirectory';
import { mockNicknameOf } from './profileHandlers';
import { type SessionScenario, bearerToken, fixtureResponse, mockAccountOf } from './sessionHandlers';

/**
 * `default`: the three texts of `texts.default.json` on the shelf, each with chapters (the
 * second chapter of «Solo vivo na prática» is `chapter.default.json`'s); `empty`: no text;
 * `error`: every library route answers 503.
 */
export type LibraryScenario = 'default' | 'empty' | 'error';

const libraryScenarios: readonly LibraryScenario[] = ['default', 'empty', 'error'];

export function readLibraryScenario(value: string | null): LibraryScenario {
  return libraryScenarios.find((scenario) => scenario === value) ?? 'default';
}

const noStore = { 'Cache-Control': 'no-store' };

interface StoredChapter {
  readonly id: string;
  title: string;
  status: ChapterStatus;
  version: number;
  blocks: Block[];
  updatedAt: string;
}

interface StoredText {
  readonly id: string;
  title: string;
  author: string;
  topic: string;
  description: string;
  cover: CoverColor;
  readonly source: TextSource;
  /** The account that created it in the mock; `null` for the seeded texts. */
  readonly creatorId: string | null;
  readonly creatorNickname: string;
  status: TextStatus;
  audience: Audience;
  publishedAt: string | null;
  updatedAt: string;
  chapters: StoredChapter[];
}

let texts: StoredText[] = [];
/** Each reader's place, by `<account id>:<text id>`. */
const places = new Map<string, TextProgress>();
let nextId = 1;

interface StoredMark {
  readonly id: string;
  readonly accountId: string;
  readonly textId: string;
  readonly chapterId: string;
  readonly blockId: string;
  readonly start: number;
  readonly end: number;
  readonly quote: string;
  color: MarkColor;
  note: string;
  topic: string | null;
  hidden: string | null;
  /** The review's step and due date while `hidden` is set (reading 17). */
  intervalDays: number;
  dueOn: string;
  readonly createdAt: string;
  updatedAt: string;
}

/** Every reader's marks (reading 14), and the accounts that got the fixture's marks already. */
let marks: StoredMark[] = [];
const seededMarks = new Set<string>();
let marksSeedOn = true;
/** Each account's cards answered per day, and its goal (reading 18). */
const reviewDays = new Map<string, Map<string, number>>();
const reviewGoals = new Map<string, number>();

/** A fresh lower-case UUID of the mock's own, never one of the fixtures'. */
function mockId(): string {
  const tail = (nextId++).toString(16).padStart(12, '0');
  return `7b1a0000-0000-4000-8000-${tail}`;
}

const now = () => new Date().toISOString();

const filler = [
  'Este capítulo é um exemplo do mock: o texto real vem do Professor que escreveu o livro.',
  'Leia no seu ritmo. O ponto onde você parou fica salvo e volta quando você abrir o texto de novo.',
  'Cada parágrafo é um bloco: selecione um trecho dele para marcar, anotar ou fixar como tópico.',
];

function fillerChapter(title: string, status: ChapterStatus): StoredChapter {
  return {
    id: mockId(),
    title,
    status,
    version: 1,
    blocks: filler.map((text) => ({ id: mockId(), type: 'paragraph', level: null, ordered: null, text, image: null, emphasis: [] })),
    updatedAt: '2026-12-20T14:00:00.000Z',
  };
}

function seed(): StoredText[] {
  const fixture = parseChapter(chapterDefault.body.chapter);

  return textsDefault.body.texts.map((shelf, index) => {
    const chapters: StoredChapter[] =
      index === 0
        ? textAuthor.body.text.chapters.map((entry) =>
            entry.id === fixture.id
              ? { id: fixture.id, title: fixture.title, status: fixture.status, version: fixture.version, blocks: [...fixture.blocks], updatedAt: fixture.updatedAt }
              : { ...fillerChapter(entry.title, entry.status === 'draft' ? 'draft' : 'published'), id: entry.id },
          )
        : [fillerChapter('Introdução', 'published'), fillerChapter('Primeiros passos', 'published')];

    return {
      id: shelf.id,
      title: shelf.title,
      author: shelf.author,
      topic: shelf.topic,
      description: shelf.description,
      cover: coverColors.find((color) => color === shelf.cover.color) ?? 'verde',
      source: textSources.find((source) => source === shelf.source) ?? 'app',
      creatorId: null,
      creatorNickname: shelf.createdBy.nickname,
      status: 'published',
      audience: null,
      publishedAt: shelf.publishedAt,
      updatedAt: shelf.updatedAt,
      chapters,
    };
  });
}

/** Starts the library mock again from its scenario, with no saved place. */
export function resetMockLibrary(scenario: LibraryScenario = 'default'): void {
  nextId = 1;
  places.clear();
  marks = [];
  seededMarks.clear();
  reviewDays.clear();
  reviewGoals.clear();
  marksSeedOn = scenario === 'default';
  texts = scenario === 'default' ? seed() : [];
}

resetMockLibrary();

type Verdict = 'author' | 'moderator' | 'reader' | null;

function holds(account: MockAccount, action: 'view' | 'participate' | 'create-content' | 'moderate'): boolean {
  return decide(account.id, 'biblioteca', action).allowed;
}

function isAuthor(account: MockAccount, text: StoredText): boolean {
  return text.creatorId === account.id && holds(account, 'create-content');
}

/** The audience allows the reader: the mock reads a role rule, and lets a level and plan through. */
function audienceAllows(account: MockAccount, audience: Audience): boolean {
  return audience === null || audience.levelAndPlan !== null || audience.roleIds.some((role) => account.roleIds.includes(role));
}

/** How the reader may read the text (reading 3), or `null` when they may not. */
function verdictOf(account: MockAccount, text: StoredText): Verdict {
  if (isAuthor(account, text) || isMockAdmin(account)) {
    return 'author';
  }
  if (holds(account, 'moderate')) {
    return 'moderator';
  }

  const open = text.status === 'published' && text.chapters.some((chapter) => chapter.status === 'published');

  return open && holds(account, 'view') && audienceAllows(account, text.audience) ? 'reader' : null;
}

function openChapters(text: StoredText, verdict: Verdict): StoredChapter[] {
  return verdict === 'reader' ? text.chapters.filter((chapter) => chapter.status === 'published') : text.chapters;
}

function wordsOf(chapter: StoredChapter): number {
  return chapter.blocks.reduce((sum, block) => sum + block.text.split(/\s+/).filter((word) => word !== '').length, 0);
}

function summaryOf(text: StoredText, verdict: Verdict) {
  const chapters = openChapters(text, verdict);
  const words = chapters.reduce((sum, chapter) => sum + wordsOf(chapter), 0);

  return {
    id: text.id,
    title: text.title,
    author: text.author,
    topic: text.topic,
    description: text.description,
    cover: { color: text.cover },
    source: text.source,
    createdBy: { nickname: text.creatorNickname },
    chapterCount: chapters.length,
    readingMinutes: Math.ceil(words / 200),
    publishedAt: text.publishedAt,
    updatedAt: text.updatedAt,
  };
}

function textBody(account: MockAccount, text: StoredText, verdict: Verdict) {
  const author = isAuthor(account, text);

  return {
    text: {
      ...summaryOf(text, verdict),
      progress: places.get(`${account.id}:${text.id}`) ?? null,
      status: text.status,
      audience: author ? text.audience : null,
      canEdit: author,
      canArchive: author || holds(account, 'moderate'),
      chapters: openChapters(text, verdict).map((chapter) => ({
        id: chapter.id,
        title: chapter.title,
        status: chapter.status,
        wordCount: wordsOf(chapter),
      })),
    },
  };
}

function chapterBody(text: StoredText, chapter: StoredChapter, verdict: Verdict) {
  const open = openChapters(text, verdict);
  const at = open.findIndex((each) => each.id === chapter.id);

  return {
    chapter: {
      id: chapter.id,
      textId: text.id,
      title: chapter.title,
      status: chapter.status,
      version: chapter.version,
      blocks: chapter.blocks,
      previousId: open[at - 1]?.id ?? null,
      nextId: open[at + 1]?.id ?? null,
      updatedAt: chapter.updatedAt,
    },
  };
}

/** A trimmed NFC line of `min` to `max` characters with no control or format character. */
function line(value: unknown, min: number, max: number, lineFeeds = false): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const text = value.normalize('NFC').trim();
  const refused = /[\p{Cc}\p{Cf}]/u.test(lineFeeds ? text.replaceAll('\n', '') : text);
  const length = Array.from(text).length;

  return refused || length < min || length > max ? null : text;
}

function readAudience(value: unknown): Audience | undefined {
  try {
    const audience = parseAudience(value);

    return audience !== null && audience.levelAndPlan === null && audience.roleIds.length === 0 ? undefined : audience;
  } catch {
    return undefined;
  }
}

interface DetailsInput {
  readonly title: string;
  readonly author: string;
  readonly topic: string;
  readonly description: string;
  readonly cover: CoverColor;
  readonly audience: Audience;
}

function readDetails(body: unknown, withSource: boolean): (DetailsInput & { readonly source: TextSource | null }) | null {
  const keys = ['title', 'author', 'topic', 'description', 'cover', 'audience', ...(withSource ? ['source'] : [])];

  if (!hasExactKeys(body, keys) || !hasExactKeys(body['cover'], ['color'])) {
    return null;
  }

  const title = line(body['title'], 1, libraryLimits.textTitle);
  const author = line(body['author'], 0, libraryLimits.author);
  const topic = line(body['topic'], 0, libraryLimits.topic);
  const description = line(body['description'], 0, libraryLimits.description, true);
  const cover = coverColors.find((color) => isRecord(body['cover']) && color === body['cover']['color']);
  const source = withSource ? (textSources.find((each) => each === body['source']) ?? undefined) : null;
  const audience = readAudience(body['audience']);

  if (title === null || author === null || topic === null || description === null || cover === undefined || source === undefined || audience === undefined) {
    return null;
  }
  return { title, author, topic, description, cover, audience, source };
}

function readEmphasis(value: unknown, length: number): Emphasis[] | null {
  if (!Array.isArray(value) || value.length > libraryLimits.emphasis) {
    return null;
  }

  const spans: Emphasis[] = [];

  for (const span of value) {
    const style = isRecord(span) ? (['bold', 'italic'] as const).find((each) => each === span['style']) : undefined;

    if (!hasExactKeys(span, ['start', 'end', 'style']) || style === undefined) {
      return null;
    }

    const { start, end } = span;

    if (typeof start !== 'number' || typeof end !== 'number' || !Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start >= end || end > length) {
      return null;
    }
    spans.push({ start, end, style });
  }
  return spans;
}

interface BlockInputRead {
  readonly id: string | null;
  readonly type: BlockType;
  readonly level: 2 | 3 | null;
  readonly ordered: boolean | null;
  readonly text: string;
  readonly imageId: string | null;
  readonly emphasis: Emphasis[];
}

function readBlock(value: unknown): BlockInputRead | null {
  if (!hasExactKeys(value, ['id', 'type', 'level', 'ordered', 'text', 'imageId', 'emphasis'])) {
    return null;
  }

  const type = blockTypes.find((each) => each === value['type']);
  const { id, level, ordered, imageId } = value;

  if (type === undefined || (id !== null && !isLibraryId(id))) {
    return null;
  }

  const lines = type === 'list' && typeof value['text'] === 'string' ? value['text'].split('\n') : [];
  const text =
    type === 'heading'
      ? line(value['text'], 1, libraryLimits.heading)
      : type === 'image'
        ? line(value['text'], 0, libraryLimits.caption)
        : line(value['text'], type === 'page' ? 0 : 1, libraryLimits.blockText, true);
  const shapeOk =
    (type === 'heading' ? level === 2 || level === 3 : level === null) &&
    (type === 'list' ? typeof ordered === 'boolean' && lines.length <= libraryLimits.listLines && lines.every((each) => each.trim() !== '') : ordered === null) &&
    (holdsImage(type) ? isLibraryId(imageId) : imageId === null);
  const emphasis = text === null ? null : readEmphasis(value['emphasis'], text.length);

  if (text === null || !shapeOk || emphasis === null || ((type === 'heading' || holdsImage(type)) && emphasis.length > 0)) {
    return null;
  }
  return {
    id,
    type,
    level: level === 2 || level === 3 ? level : null,
    ordered: typeof ordered === 'boolean' ? ordered : null,
    text,
    imageId: isLibraryId(imageId) ? imageId : null,
    emphasis,
  };
}

function readSave(body: unknown): { title: string; expectedVersion: number; blocks: BlockInputRead[] } | null {
  if (!hasExactKeys(body, ['title', 'expectedVersion', 'blocks']) || !Array.isArray(body['blocks']) || body['blocks'].length > libraryLimits.blocks) {
    return null;
  }

  const title = line(body['title'], 1, libraryLimits.chapterTitle);
  const { expectedVersion } = body;
  const blocks = body['blocks'].map(readBlock);
  const read = blocks.filter((block): block is BlockInputRead => block !== null);
  const ids = read.flatMap((block) => (block.id === null ? [] : [block.id]));
  const characters = read.reduce((sum, block) => sum + block.text.length, 0);

  if (
    title === null ||
    typeof expectedVersion !== 'number' ||
    !Number.isInteger(expectedVersion) ||
    expectedVersion < 1 ||
    read.length !== blocks.length ||
    new Set(ids).size !== ids.length ||
    characters > libraryLimits.chapterCharacters
  ) {
    return null;
  }
  return { title, expectedVersion, blocks: read };
}

const textCharacters = (text: StoredText) =>
  text.chapters.reduce((sum, chapter) => sum + chapter.blocks.reduce((inner, block) => inner + block.text.length, 0), 0);

/** The fixture's marks whose block still exists, given once to each reader of the default scenario. */
function seedMarksOf(accountId: string): void {
  if (!marksSeedOn || seededMarks.has(accountId)) {
    return;
  }
  seededMarks.add(accountId);
  for (const value of marksDefault.body.marks) {
    const mark = parseMark(value);

    if (mark.blockId !== null) {
      marks.push({ ...mark, id: mockId(), accountId, blockId: mark.blockId, intervalDays: 1, dueOn: todayInSaoPaulo() });
    }
  }
}

function blockOf(text: StoredText, mark: StoredMark): Block | undefined {
  return text.chapters.find((chapter) => chapter.id === mark.chapterId)?.blocks.find((block) => block.id === mark.blockId);
}

function markBody(text: StoredText, mark: StoredMark) {
  const block = blockOf(text, mark);

  return {
    id: mark.id,
    textId: mark.textId,
    chapterId: mark.chapterId,
    blockId: block === undefined ? null : mark.blockId,
    start: mark.start,
    end: mark.end,
    quote: mark.quote,
    color: mark.color,
    note: mark.note,
    topic: mark.topic,
    hidden: mark.hidden,
    changed: block?.text.includes(mark.quote) !== true,
    createdAt: mark.createdAt,
    updatedAt: mark.updatedAt,
  };
}

/** The reader's marks in the chapters of `text` they can open, in reading order (reading 15). */
function marksIn(accountId: string, text: StoredText, verdict: Verdict): StoredMark[] {
  const chapters = openChapters(text, verdict);
  const placeOf = (mark: StoredMark): [number, number, number] => {
    const chapter = chapters.findIndex((each) => each.id === mark.chapterId);
    const block = chapters[chapter]?.blocks.findIndex((each) => each.id === mark.blockId) ?? -1;

    return [chapter, block === -1 ? Number.MAX_SAFE_INTEGER : block, mark.start];
  };

  return marks
    .filter((mark) => mark.accountId === accountId && mark.textId === text.id && chapters.some((chapter) => chapter.id === mark.chapterId))
    .sort((a, b) => {
      const [ca, ba, sa] = placeOf(a);
      const [cb, bb, sb] = placeOf(b);
      return ca - cb || ba - bb || sa - sb;
    });
}

interface MarkChangeInput {
  readonly color: MarkColor;
  readonly note: string;
  readonly topic: string | null;
  readonly hidden: string | null;
}

/** A mark's colour, note, topic and hidden word as sent; `null` when any is off-contract. */
function readMarkChange(body: Readonly<Record<string, unknown>>): MarkChangeInput | null {
  const color = markColors.find((each) => each === body['color']);
  const note = body['note'] === '' ? '' : line(body['note'], 1, libraryLimits.note, true);
  const topic = body['topic'] === null ? null : line(body['topic'], 1, libraryLimits.markTopic);
  const hidden = body['hidden'] === null ? null : line(body['hidden'], 1, libraryLimits.hidden);
  const off = (body['topic'] !== null && topic === null) || (body['hidden'] !== null && (hidden === null || /\s/u.test(hidden)));

  return color === undefined || note === null || off ? null : { color, note, topic, hidden };
}

/** The schedule a change gives a mark: a first review tomorrow, kept while a word stays hidden. */
function scheduleOf(mark: Pick<StoredMark, 'hidden' | 'intervalDays' | 'dueOn'> | null, hidden: string | null): Pick<StoredMark, 'intervalDays' | 'dueOn'> {
  return mark !== null && mark.hidden !== null && hidden !== null
    ? { intervalDays: mark.intervalDays, dueOn: mark.dueOn }
    : { intervalDays: 1, dueOn: addDays(todayInSaoPaulo(), 1) };
}

/** Every mark of the account in the texts and chapters it may open now, in the notebook's order. */
function notebookOf(account: MockAccount) {
  const latest = (text: StoredText) =>
    marks.filter((mark) => mark.accountId === account.id && mark.textId === text.id).reduce((max, mark) => (mark.updatedAt > max ? mark.updatedAt : max), '');

  return texts
    .flatMap((text) => {
      const verdict = verdictOf(account, text);
      const own = verdict === null ? [] : marksIn(account.id, text, verdict);

      return own.length === 0 ? [] : [{ text, own, latest: latest(text) }];
    })
    .sort((a, b) => b.latest.localeCompare(a.latest))
    .flatMap(({ text, own }) =>
      own.map((mark) => ({
        stored: mark,
        body: {
          ...markBody(text, mark),
          textTitle: text.title,
          chapterTitle: text.chapters.find((chapter) => chapter.id === mark.chapterId)?.title ?? '',
        },
      })),
    );
}

/** The words of a search, lower case and without accents. */
function folded(value: string): string {
  return value.normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase();
}

async function readJson(request: Request): Promise<unknown> {
  return request.json().catch(() => undefined);
}

function noContent() {
  return new HttpResponse(null, { status: 204, headers: noStore });
}

/**
 * The library routes of `contracts/library/v1/`, behind the member checks and the mock's own
 * access rules on `biblioteca` (`accessStore`): with the fixture's rules every member reads and
 * marks, and only admins and Professors write, as og-lab-be's seed (reading 2). No `delay()`.
 */
export function libraryHandlers(scenarios: { readonly library: LibraryScenario; readonly session?: SessionScenario }) {
  const member = async (request: Request): Promise<Response | MockAccount> => {
    const refused = await refuseRequest(request, scenarios.session === 'expired', mockAccessCheck);

    if (refused !== null) {
      return refused;
    }
    if (scenarios.library === 'error') {
      return fixtureResponse(unavailable);
    }
    return mockAccountOf(bearerToken(request)) ?? fixtureResponse(forbidden);
  };

  /** The text the reader may read, with how; else the answer to send. */
  const readable = async (
    request: Request,
    textId: unknown,
  ): Promise<Response | { account: MockAccount; text: StoredText; verdict: Exclude<Verdict, null> }> => {
    const account = await member(request);

    if (account instanceof Response) {
      return account;
    }
    if (!isLibraryId(textId)) {
      return fixtureResponse(invalidInput);
    }

    const text = texts.find((each) => each.id === textId);
    const verdict = text === undefined ? null : verdictOf(account, text);

    return text === undefined || verdict === null ? fixtureResponse(notFound) : { account, text, verdict };
  };

  /** The text the reader authors; else the answer to send. */
  const authored = async (request: Request, textId: unknown): Promise<Response | { account: MockAccount; text: StoredText }> => {
    const found = await readable(request, textId);

    if (found instanceof Response) {
      return found;
    }
    return isAuthor(found.account, found.text) || isMockAdmin(found.account) ? found : fixtureResponse(forbidden);
  };

  const touch = (text: StoredText) => {
    text.updatedAt = now();
  };

  return [
    http.get(libraryPaths.texts, async ({ request }) => {
      const account = await member(request);

      if (account instanceof Response) {
        return account;
      }

      const shelf = texts
        .filter((text) => text.status === 'published' && text.chapters.some((chapter) => chapter.status === 'published'))
        .flatMap((text) => {
          const verdict = verdictOf(account, text);
          return verdict === null ? [] : [{ ...summaryOf(text, verdict), progress: places.get(`${account.id}:${text.id}`) ?? null }];
        })
        .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''));

      return HttpResponse.json({ texts: shelf }, { headers: noStore });
    }),
    http.get(libraryPaths.mine, async ({ request }) => {
      const account = await member(request);

      if (account instanceof Response) {
        return account;
      }
      if (!holds(account, 'create-content')) {
        return fixtureResponse(forbidden);
      }

      const mine = texts
        .filter((text) => text.creatorId === account.id)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map((text) => ({ ...summaryOf(text, 'author'), status: text.status }));

      return HttpResponse.json({ texts: mine }, { headers: noStore });
    }),
    http.get(libraryPaths.audiences, async ({ request }) => {
      const account = await member(request);

      if (account instanceof Response) {
        return account;
      }
      return holds(account, 'create-content') ? fixtureResponse(audiencesDefault) : fixtureResponse(forbidden);
    }),
    http.post(libraryPaths.texts, async ({ request }) => {
      const account = await member(request);

      if (account instanceof Response) {
        return account;
      }

      const input = readDetails(await readJson(request), true);

      if (input === null || input.source === null) {
        return fixtureResponse(invalidInput);
      }
      if (!holds(account, 'create-content')) {
        return fixtureResponse(forbidden);
      }

      const nickname = mockNicknameOf(account);

      if (nickname === null) {
        return fixtureResponse(nicknameRequired);
      }

      const text: StoredText = {
        ...input,
        source: input.source,
        id: mockId(),
        creatorId: account.id,
        creatorNickname: nickname,
        status: 'draft',
        publishedAt: null,
        updatedAt: now(),
        chapters: [],
      };

      texts = [text, ...texts];
      return HttpResponse.json(textBody(account, text, 'author'), { status: 201, headers: noStore });
    }),
    http.get('/library/texts/:textId', async ({ request, params }) => {
      const found = await readable(request, params['textId']);

      return found instanceof Response ? found : HttpResponse.json(textBody(found.account, found.text, found.verdict), { headers: noStore });
    }),
    http.put('/library/texts/:textId', async ({ request, params }) => {
      const input = readDetails(await readJson(request), false);
      const found = await authored(request, params['textId']);

      if (found instanceof Response) {
        return found;
      }
      if (input === null) {
        return fixtureResponse(invalidInput);
      }

      Object.assign(found.text, { title: input.title, author: input.author, topic: input.topic, description: input.description, cover: input.cover, audience: input.audience });
      touch(found.text);
      return HttpResponse.json(textBody(found.account, found.text, 'author'), { headers: noStore });
    }),
    http.put('/library/texts/:textId/status', async ({ request, params }) => {
      const body = await readJson(request);
      const status = hasExactKeys(body, ['status']) ? textStatuses.find((each) => each === body['status']) : undefined;
      const found = await readable(request, params['textId']);

      if (found instanceof Response) {
        return found;
      }
      if (status === undefined) {
        return fixtureResponse(invalidInput);
      }

      const author = isAuthor(found.account, found.text) || isMockAdmin(found.account);

      if (!author && !(status === 'archived' && holds(found.account, 'moderate'))) {
        return fixtureResponse(forbidden);
      }
      if (found.text.status !== status) {
        found.text.status = status;
        found.text.publishedAt = status === 'published' ? (found.text.publishedAt ?? now()) : found.text.publishedAt;
        touch(found.text);
      }
      return HttpResponse.json(textBody(found.account, found.text, found.verdict), { headers: noStore });
    }),
    http.delete('/library/texts/:textId', async ({ request, params }) => {
      const found = await authored(request, params['textId']);

      if (found instanceof Response) {
        return found;
      }
      texts = texts.filter((text) => text.id !== found.text.id);
      marks = marks.filter((mark) => mark.textId !== found.text.id);
      return noContent();
    }),
    http.get('/library/marks', async ({ request }) => {
      const account = await member(request);

      if (account instanceof Response) {
        return account;
      }
      if (!holds(account, 'participate')) {
        return fixtureResponse(forbidden);
      }
      seedMarksOf(account.id);
      return HttpResponse.json({ marks: notebookOf(account).map((entry) => entry.body) }, { headers: noStore });
    }),
    http.get('/library/reviews', async ({ request }) => {
      const account = await member(request);

      if (account instanceof Response) {
        return account;
      }
      if (!holds(account, 'participate')) {
        return fixtureResponse(forbidden);
      }
      seedMarksOf(account.id);

      const today = todayInSaoPaulo();
      const inReview = notebookOf(account).filter((entry) => entry.stored.hidden !== null);
      const due = inReview
        .filter((entry) => entry.stored.dueOn <= today)
        .sort((a, b) => a.stored.dueOn.localeCompare(b.stored.dueOn))
        .slice(0, 100)
        .map((entry) => ({ mark: entry.body, intervalDays: entry.stored.intervalDays, dueOn: entry.stored.dueOn, next: nextIntervals(entry.stored.intervalDays) }));
      const days = reviewDays.get(account.id) ?? new Map<string, number>();
      const upcoming = Array.from({ length: 7 }, (_, index) => addDays(today, index + 1))
        .map((date) => ({ date, cards: inReview.filter((entry) => entry.stored.dueOn === date).length }))
        .filter((day) => day.cards > 0);

      return HttpResponse.json(
        { due, goal: reviewGoals.get(account.id) ?? 10, week: weekOf(today).map((date) => ({ date, cards: days.get(date) ?? 0 })), upcoming },
        { headers: noStore },
      );
    }),
    http.post('/library/reviews/:markId', async ({ request, params }) => {
      const body = await readJson(request);
      const account = await member(request);

      if (account instanceof Response) {
        return account;
      }

      const answer = hasExactKeys(body, ['answer']) ? reviewAnswers.find((each) => each === body['answer']) : undefined;

      if (answer === undefined || !isLibraryId(params['markId'])) {
        return fixtureResponse(invalidInput);
      }
      if (!holds(account, 'participate')) {
        return fixtureResponse(forbidden);
      }

      const entry = notebookOf(account).find((each) => each.stored.id === params['markId'] && each.stored.hidden !== null);

      if (entry === undefined) {
        return fixtureResponse(notFound);
      }

      const today = todayInSaoPaulo();

      if (entry.stored.dueOn > today) {
        return fixtureResponse(stale);
      }

      const days = reviewDays.get(account.id) ?? new Map<string, number>();
      entry.stored.intervalDays = nextIntervals(entry.stored.intervalDays)[answer];
      entry.stored.dueOn = addDays(today, entry.stored.intervalDays);
      days.set(today, (days.get(today) ?? 0) + 1);
      reviewDays.set(account.id, days);
      return HttpResponse.json(
        { review: { markId: entry.stored.id, intervalDays: entry.stored.intervalDays, dueOn: entry.stored.dueOn } },
        { headers: noStore },
      );
    }),
    http.put('/library/reviews/goal', async ({ request }) => {
      const body = await readJson(request);
      const account = await member(request);

      if (account instanceof Response) {
        return account;
      }

      const goal = hasExactKeys(body, ['cardsPerDay']) ? body['cardsPerDay'] : undefined;

      if (typeof goal !== 'number' || !Number.isInteger(goal) || goal < libraryLimits.goalMin || goal > libraryLimits.goalMax) {
        return fixtureResponse(invalidInput);
      }
      if (!holds(account, 'participate')) {
        return fixtureResponse(forbidden);
      }
      reviewGoals.set(account.id, goal);
      return noContent();

    }),
    http.get('/library/texts/:textId/marks', async ({ request, params }) => {
      const found = await readable(request, params['textId']);

      if (found instanceof Response) {
        return found;
      }
      if (!holds(found.account, 'participate')) {
        return fixtureResponse(forbidden);
      }
      seedMarksOf(found.account.id);
      return HttpResponse.json(
        { marks: marksIn(found.account.id, found.text, found.verdict).map((mark) => markBody(found.text, mark)) },
        { headers: noStore },
      );
    }),
    http.post('/library/texts/:textId/marks', async ({ request, params }) => {
      const body = await readJson(request);
      const found = await readable(request, params['textId']);

      if (found instanceof Response) {
        return found;
      }

      const keys = ['chapterId', 'blockId', 'start', 'end', 'quote', 'color', 'note', 'topic', 'hidden'];
      const fields = hasExactKeys(body, keys) ? body : null;
      const change = fields === null ? null : readMarkChange(fields);
      const { chapterId, blockId, start, end, quote } = fields ?? {};

      if (
        fields === null ||
        change === null ||
        !isLibraryId(chapterId) ||
        !isLibraryId(blockId) ||
        typeof start !== 'number' ||
        typeof end !== 'number' ||
        !Number.isInteger(start) ||
        !Number.isInteger(end) ||
        start < 0 ||
        end <= start ||
        end > libraryLimits.markOffset ||
        typeof quote !== 'string' ||
        quote.trim() === '' ||
        Array.from(quote).length > libraryLimits.quote
      ) {
        return fixtureResponse(invalidInput);
      }
      if (!holds(found.account, 'participate')) {
        return fixtureResponse(forbidden);
      }

      const chapter = openChapters(found.text, found.verdict).find((each) => each.id === chapterId);

      if (chapter === undefined) {
        return fixtureResponse(notFound);
      }

      const block = chapter.blocks.find((each) => each.id === blockId);

      if (block === undefined || block.type === 'image' || !block.text.includes(quote) || (change.hidden !== null && !quote.includes(change.hidden))) {
        return fixtureResponse(invalidInput);
      }
      seedMarksOf(found.account.id);
      if (marks.filter((mark) => mark.accountId === found.account.id).length >= libraryLimits.marks) {
        return fixtureResponse(limitReached);
      }

      const at = now();
      const mark: StoredMark = { id: mockId(), accountId: found.account.id, textId: found.text.id, chapterId, blockId, start, end, quote, ...change, ...scheduleOf(null, change.hidden), createdAt: at, updatedAt: at };

      marks.push(mark);
      return HttpResponse.json({ mark: markBody(found.text, mark) }, { status: 201, headers: noStore });
    }),
    http.put('/library/marks/:markId', async ({ request, params }) => {
      const body = await readJson(request);
      const account = await member(request);

      if (account instanceof Response) {
        return account;
      }

      const change = hasExactKeys(body, ['color', 'note', 'topic', 'hidden']) ? readMarkChange(body) : null;

      if (change === null || !isLibraryId(params['markId'])) {
        return fixtureResponse(invalidInput);
      }
      if (!holds(account, 'participate')) {
        return fixtureResponse(forbidden);
      }

      const mark = marks.find((each) => each.id === params['markId'] && each.accountId === account.id);
      const text = texts.find((each) => each.id === mark?.textId);

      if (mark === undefined || text === undefined) {
        return fixtureResponse(notFound);
      }
      if (change.hidden !== null && !mark.quote.includes(change.hidden)) {
        return fixtureResponse(invalidInput);
      }
      Object.assign(mark, change, scheduleOf(mark, change.hidden), { updatedAt: now() });
      return HttpResponse.json({ mark: markBody(text, mark) }, { headers: noStore });
    }),
    http.delete('/library/marks/:markId', async ({ request, params }) => {
      const account = await member(request);

      if (account instanceof Response) {
        return account;
      }
      if (!isLibraryId(params['markId'])) {
        return fixtureResponse(invalidInput);
      }
      if (!holds(account, 'participate')) {
        return fixtureResponse(forbidden);
      }
      if (!marks.some((mark) => mark.id === params['markId'] && mark.accountId === account.id)) {
        return fixtureResponse(notFound);
      }
      marks = marks.filter((mark) => mark.id !== params['markId']);
      return noContent();
    }),
    http.get('/library/texts/:textId/search', async ({ request, params }) => {
      const found = await readable(request, params['textId']);

      if (found instanceof Response) {
        return found;
      }

      const query = new URL(request.url).searchParams;
      const q = [...query.keys()].length === 1 ? line(query.get('q'), libraryLimits.queryMin, libraryLimits.query) : null;

      if (q === null) {
        return fixtureResponse(invalidInput);
      }

      const words = folded(q).split(/\s+/).map((word) => (word.length > 4 ? word.slice(0, -2) : word));
      const results = openChapters(found.text, found.verdict)
        .flatMap((chapter) =>
          chapter.blocks
            .filter((block) => words.every((word) => folded(block.text).includes(word)))
            .map((block) => ({ chapterId: chapter.id, blockId: block.id, excerpt: block.text.slice(0, 300) })),
        )
        .slice(0, 50);

      return HttpResponse.json({ results }, { headers: noStore });
    }),
    http.put('/library/texts/:textId/progress', async ({ request, params }) => {
      const body = await readJson(request);
      const found = await readable(request, params['textId']);

      if (found instanceof Response) {
        return found;
      }

      const { chapterId, blockId, percent } = isRecord(body) ? body : {};

      if (
        !hasExactKeys(body, ['chapterId', 'blockId', 'percent']) ||
        !isLibraryId(chapterId) ||
        !isLibraryId(blockId) ||
        typeof percent !== 'number' ||
        !Number.isInteger(percent) ||
        percent < 0 ||
        percent > 100
      ) {
        return fixtureResponse(invalidInput);
      }

      const chapter = openChapters(found.text, found.verdict).find((each) => each.id === chapterId);

      if (chapter === undefined || !chapter.blocks.some((block) => block.id === blockId)) {
        return fixtureResponse(notFound);
      }
      places.set(`${found.account.id}:${found.text.id}`, { chapterId, blockId, percent });
      return noContent();
    }),
    http.put('/library/texts/:textId/chapters', async ({ request, params }) => {
      const body = await readJson(request);
      const found = await authored(request, params['textId']);

      if (found instanceof Response) {
        return found;
      }

      const ids = hasExactKeys(body, ['chapterIds']) && Array.isArray(body['chapterIds']) ? body['chapterIds'] : null;
      const current = new Set(found.text.chapters.map((chapter) => chapter.id));

      if (ids === null || ids.length !== current.size || new Set(ids).size !== ids.length || !ids.every((each) => typeof each === 'string' && current.has(each))) {
        return fixtureResponse(invalidInput);
      }
      found.text.chapters = ids.flatMap((each) => found.text.chapters.filter((chapter) => chapter.id === each));
      touch(found.text);
      return HttpResponse.json(textBody(found.account, found.text, 'author'), { headers: noStore });
    }),
    http.post('/library/texts/:textId/chapters', async ({ request, params }) => {
      const body = await readJson(request);
      const found = await authored(request, params['textId']);

      if (found instanceof Response) {
        return found;
      }

      const title = hasExactKeys(body, ['title']) ? line(body['title'], 1, libraryLimits.chapterTitle) : null;

      if (title === null) {
        return fixtureResponse(invalidInput);
      }
      if (found.text.chapters.length >= 300) {
        return fixtureResponse(limitReached);
      }

      const chapter: StoredChapter = { id: mockId(), title, status: 'draft', version: 1, blocks: [], updatedAt: now() };

      found.text.chapters.push(chapter);
      touch(found.text);
      return HttpResponse.json(chapterBody(found.text, chapter, 'author'), { status: 201, headers: noStore });
    }),
    http.get('/library/texts/:textId/chapters/:chapterId', async ({ request, params }) => {
      const found = await readable(request, params['textId']);

      if (found instanceof Response) {
        return found;
      }

      const chapter = openChapters(found.text, found.verdict).find((each) => each.id === params['chapterId']);

      return chapter === undefined ? fixtureResponse(notFound) : HttpResponse.json(chapterBody(found.text, chapter, found.verdict), { headers: noStore });
    }),
    http.put('/library/texts/:textId/chapters/:chapterId', async ({ request, params }) => {
      const save = readSave(await readJson(request));
      const found = await authored(request, params['textId']);

      if (found instanceof Response) {
        return found;
      }
      if (save === null) {
        return fixtureResponse(invalidInput);
      }

      const chapter = found.text.chapters.find((each) => each.id === params['chapterId']);

      if (chapter === undefined) {
        return fixtureResponse(notFound);
      }
      if (save.expectedVersion !== chapter.version) {
        return fixtureResponse(stale);
      }

      const kept = new Map(chapter.blocks.map((block) => [block.id, block]));

      if (save.blocks.some((block) => block.id !== null && !kept.has(block.id))) {
        return fixtureResponse(invalidInput);
      }
      // Reading 7: a block keeps its image; a new one must be a pending library image the mock handed out.
      const newImages = save.blocks.filter((block) => holdsImage(block.type) && kept.get(block.id ?? '')?.image?.id !== block.imageId);
      if (newImages.some((block) => !mockLibraryImagePending(block.imageId ?? ''))) {
        return fixtureResponse(imageUnusable);
      }
      const otherImages = found.text.chapters.filter((each) => each !== chapter).reduce((sum, each) => sum + each.blocks.filter((block) => block.image !== null).length, 0);
      if (otherImages + save.blocks.filter((block) => holdsImage(block.type)).length > 300) {
        return fixtureResponse(limitReached);
      }

      const others = textCharacters(found.text) - chapter.blocks.reduce((sum, block) => sum + block.text.length, 0);
      const characters = save.blocks.reduce((sum, block) => sum + block.text.length, 0);

      if (others + characters > 2_000_000) {
        return fixtureResponse(limitReached);
      }
      chapter.title = save.title;
      chapter.blocks = save.blocks.map((block) => ({
        id: block.id ?? mockId(),
        type: block.type,
        level: block.level,
        ordered: block.ordered,
        text: block.text,
        image: holdsImage(block.type) ? (kept.get(block.id ?? '')?.image ?? mockAttachLibraryImage(block.imageId ?? '')) : null,
        emphasis: block.emphasis,
      }));
      chapter.version += 1;
      chapter.updatedAt = now();
      touch(found.text);
      return HttpResponse.json(chapterBody(found.text, chapter, 'author'), { headers: noStore });
    }),
    http.put('/library/texts/:textId/chapters/:chapterId/status', async ({ request, params }) => {
      const body = await readJson(request);
      const found = await authored(request, params['textId']);

      if (found instanceof Response) {
        return found;
      }

      const status = hasExactKeys(body, ['status']) ? chapterStatuses.find((each) => each === body['status']) : undefined;
      const chapter = found.text.chapters.find((each) => each.id === params['chapterId']);

      if (status === undefined) {
        return fixtureResponse(invalidInput);
      }
      if (chapter === undefined) {
        return fixtureResponse(notFound);
      }
      if (chapter.status !== status) {
        chapter.status = status;
        chapter.updatedAt = now();
        touch(found.text);
      }
      return HttpResponse.json(chapterBody(found.text, chapter, 'author'), { headers: noStore });
    }),
    http.delete('/library/texts/:textId/chapters/:chapterId', async ({ request, params }) => {
      const found = await authored(request, params['textId']);

      if (found instanceof Response) {
        return found;
      }
      if (!found.text.chapters.some((each) => each.id === params['chapterId'])) {
        return fixtureResponse(notFound);
      }
      found.text.chapters = found.text.chapters.filter((each) => each.id !== params['chapterId']);
      marks = marks.filter((mark) => mark.chapterId !== params['chapterId']);
      touch(found.text);
      return noContent();
    }),
  ];
}
