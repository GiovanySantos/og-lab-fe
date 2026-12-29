import { hasExactKeys } from '../../../lib/json';
import { isInstant } from '../../diarios/api/diaryFields';

/*
 * The runtime validator of `contracts/library/v1/`: every body the app reads is checked here
 * before a screen sees it, and anything off-contract throws `LibraryContractError`. The bodies
 * the app sends are built here too, so they keep the contract's shapes.
 */

export class LibraryContractError extends Error {
  override readonly name = 'LibraryContractError';
}

export const coverColors = ['verde', 'terra', 'ambar', 'azul', 'vinho', 'grafite'] as const;
export const textSources = ['pdf', 'epub', 'docx', 'txt', 'md', 'app'] as const;
export const textStatuses = ['draft', 'published', 'archived'] as const;
export const chapterStatuses = ['draft', 'published'] as const;
export const blockTypes = ['heading', 'paragraph', 'quote', 'list', 'note', 'image', 'page'] as const;

export type CoverColor = (typeof coverColors)[number];
export type TextSource = (typeof textSources)[number];
export type TextStatus = (typeof textStatuses)[number];
export type ChapterStatus = (typeof chapterStatuses)[number];
export type BlockType = (typeof blockTypes)[number];

/** A mark's four colours (reading 14), in the toolbar's order. */
export const markColors = ['importante', 'definicao', 'duvida', 'revisar'] as const;
export type MarkColor = (typeof markColors)[number];

/** A review's three answers (reading 17), in the buttons' order. */
export const reviewAnswers = ['forgot', 'hard', 'easy'] as const;
export type ReviewAnswer = (typeof reviewAnswers)[number];

/** The input limits of «Requests», checked by the forms before a write. */
export const libraryLimits = {
  textTitle: 120,
  author: 120,
  topic: 40,
  description: 600,
  chapterTitle: 200,
  heading: 300,
  blockText: 20_000,
  listLines: 200,
  caption: 300,
  blocks: 2000,
  chapterCharacters: 200_000,
  emphasis: 200,
  roles: 50,
  quote: 2000,
  note: 2000,
  markTopic: 80,
  hidden: 60,
  goalMin: 1,
  goalMax: 100,
  markOffset: 40_000,
  marks: 5000,
  queryMin: 2,
  query: 100,
} as const;

/** Where the reader stopped, and how much of the text they read (0 to 100). */
export interface TextProgress {
  readonly chapterId: string;
  readonly blockId: string;
  readonly percent: number;
}

/** Who may read a text: `null` for every member who may view the Biblioteca. */
export type Audience = {
  readonly levelAndPlan: { readonly minLevelId: string; readonly minPlanId: string } | null;
  readonly roleIds: readonly string[];
} | null;

/** One choice of `GET /library/audiences`: a level, a plan or a role, by name. */
export interface AudienceChoice {
  readonly id: string;
  readonly name: string;
}

/** What an audience may name (library v1, reading 13). */
export interface AudienceOptions {
  readonly levels: readonly AudienceChoice[];
  readonly plans: readonly AudienceChoice[];
  readonly roles: readonly AudienceChoice[];
}

export interface TextSummary {
  readonly id: string;
  readonly title: string;
  readonly author: string;
  readonly topic: string;
  readonly description: string;
  readonly cover: CoverColor;
  readonly source: TextSource;
  readonly creatorNickname: string;
  readonly chapterCount: number;
  readonly readingMinutes: number;
  readonly publishedAt: string | null;
  readonly updatedAt: string;
}

/** A text of the shelf, with the reader's place. */
export interface ShelfText extends TextSummary {
  readonly progress: TextProgress | null;
}

/** A text the reader created (`GET /library/mine`). */
export interface MyText extends TextSummary {
  readonly status: TextStatus;
}

export interface ChapterEntry {
  readonly id: string;
  readonly title: string;
  readonly status: ChapterStatus;
  readonly wordCount: number;
}

export interface LibraryText extends ShelfText {
  readonly status: TextStatus;
  readonly audience: Audience;
  readonly canEdit: boolean;
  readonly canArchive: boolean;
  readonly chapters: readonly ChapterEntry[];
}

export interface Emphasis {
  readonly start: number;
  readonly end: number;
  readonly style: 'bold' | 'italic';
}

export interface BlockImage {
  readonly id: string;
  readonly width: number;
  readonly height: number;
}

export interface Block {
  readonly id: string;
  readonly type: BlockType;
  readonly level: 2 | 3 | null;
  readonly ordered: boolean | null;
  readonly text: string;
  readonly image: BlockImage | null;
  readonly emphasis: readonly Emphasis[];
}

export interface Chapter {
  readonly id: string;
  readonly textId: string;
  readonly title: string;
  readonly status: ChapterStatus;
  readonly version: number;
  readonly blocks: readonly Block[];
  readonly previousId: string | null;
  readonly nextId: string | null;
  readonly updatedAt: string;
}

/** A text's details, as `PUT /library/texts/{textId}` takes them. */
export interface TextDetails {
  readonly title: string;
  readonly author: string;
  readonly topic: string;
  readonly description: string;
  readonly cover: CoverColor;
  readonly audience: Audience;
}

export interface NewText extends TextDetails {
  readonly source: TextSource;
}

/** A block as a chapter's save sends it: `id` null for a new one. */
export interface BlockInput {
  readonly id: string | null;
  readonly type: BlockType;
  readonly level: 2 | 3 | null;
  readonly ordered: boolean | null;
  readonly text: string;
  readonly imageId: string | null;
  readonly emphasis: readonly Emphasis[];
}

export interface ChapterSave {
  readonly title: string;
  readonly expectedVersion: number;
  readonly blocks: readonly BlockInput[];
}

/** A reader's own mark of one passage of one block (reading 14). */
export interface Mark {
  readonly id: string;
  readonly textId: string;
  readonly chapterId: string;
  /** `null` once the block was deleted. */
  readonly blockId: string | null;
  readonly start: number;
  readonly end: number;
  readonly quote: string;
  readonly color: MarkColor;
  readonly note: string;
  /** The pinned topic's name, `null` when the mark is not pinned. */
  readonly topic: string | null;
  /** The word hidden when the mark comes back for review, `null` when it is not in review. */
  readonly hidden: string | null;
  readonly changed: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** A mark of `GET /library/marks`, with the titles of its text and chapter. */
export interface NotebookMark extends Mark {
  readonly textTitle: string;
  readonly chapterTitle: string;
}

/** What `POST /library/texts/{textId}/marks` sends. */
export interface NewMark {
  readonly chapterId: string;
  readonly blockId: string;
  readonly start: number;
  readonly end: number;
  readonly quote: string;
  readonly color: MarkColor;
  readonly note: string;
  readonly topic: string | null;
  readonly hidden: string | null;
}

/** What `PUT /library/marks/{markId}` replaces. */
export interface MarkChange {
  readonly color: MarkColor;
  readonly note: string;
  readonly topic: string | null;
  readonly hidden: string | null;
}

/** One card of `GET /library/reviews` (readings 17 and 18). */
export interface ReviewCard {
  readonly mark: NotebookMark;
  readonly intervalDays: number;
  /** `YYYY-MM-DD` in America/Sao_Paulo. */
  readonly dueOn: string;
  /** The days each answer would set. */
  readonly next: Readonly<Record<ReviewAnswer, number>>;
}

/** A date and how many cards it counts. */
export interface ReviewDay {
  readonly date: string;
  readonly cards: number;
}

/** `GET /library/reviews`. */
export interface Reviews {
  readonly due: readonly ReviewCard[];
  readonly goal: number;
  readonly week: readonly ReviewDay[];
  readonly upcoming: readonly ReviewDay[];
}

/** `POST /library/reviews/{markId}`'s answer. */
export interface ReviewAnswered {
  readonly markId: string;
  readonly intervalDays: number;
  readonly dueOn: string;
}

/** One block that matched a search in a text (reading 16). */
export interface SearchResult {
  readonly chapterId: string;
  readonly blockId: string;
  readonly excerpt: string;
}

/** The refusals' `{ error }` texts the app tells apart (the fixtures'). */
export const libraryErrors = {
  forbidden: 'This library action is not allowed.',
  notFound: 'Library text not found.',
  stale: 'The chapter changed since it was read.',
  limitReached: 'The text reached a library limit.',
  nicknameRequired: 'A nickname is required to create a text.',
  imageUnusable: 'An image cannot be attached.',
  invalidInput: 'Invalid library request.',
} as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const isLibraryId = (value: unknown): value is string => typeof value === 'string' && UUID.test(value);

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0;

function oneOf<T extends string>(values: readonly T[], value: unknown, what: string): T {
  const found = values.find((candidate) => candidate === value);

  if (found === undefined) {
    throw new LibraryContractError(`An unknown ${what}`);
  }
  return found;
}

function string(value: unknown, what: string, nonEmpty = false): string {
  if (typeof value !== 'string' || (nonEmpty && value.length === 0)) {
    throw new LibraryContractError(`A ${what} that is not a string`);
  }
  return value;
}

function id(value: unknown, what: string): string {
  if (!isLibraryId(value)) {
    throw new LibraryContractError(`A ${what} that is not a lower-case UUID`);
  }
  return value;
}

function nullableId(value: unknown, what: string): string | null {
  return value === null ? null : id(value, what);
}

function instant(value: unknown, what: string): string {
  if (!isInstant(value)) {
    throw new LibraryContractError(`A ${what} that is not an instant`);
  }
  return value;
}

function count(value: unknown, what: string): number {
  if (!isCount(value)) {
    throw new LibraryContractError(`A ${what} that is not a whole number`);
  }
  return value;
}

function list(value: unknown, what: string): readonly unknown[] {
  if (!Array.isArray(value)) {
    throw new LibraryContractError(`A ${what} that is not a list`);
  }
  return value;
}

export function parseProgress(value: unknown): TextProgress | null {
  if (value === null) {
    return null;
  }
  if (!hasExactKeys(value, ['chapterId', 'blockId', 'percent'])) {
    throw new LibraryContractError('A place without exactly its three keys');
  }

  const percent = count(value['percent'], 'percent');

  if (percent > 100) {
    throw new LibraryContractError('A percent over 100');
  }
  return { chapterId: id(value['chapterId'], 'chapter id'), blockId: id(value['blockId'], 'block id'), percent };
}

export function parseAudience(value: unknown): Audience {
  if (value === null) {
    return null;
  }
  if (!hasExactKeys(value, ['levelAndPlan', 'roleIds'])) {
    throw new LibraryContractError('An audience without exactly its two keys');
  }

  const rule = value['levelAndPlan'];
  let levelAndPlan: { minLevelId: string; minPlanId: string } | null = null;

  if (rule !== null) {
    if (!hasExactKeys(rule, ['minLevelId', 'minPlanId'])) {
      throw new LibraryContractError('A level and plan without exactly its two keys');
    }
    levelAndPlan = { minLevelId: string(rule['minLevelId'], 'level', true), minPlanId: string(rule['minPlanId'], 'plan', true) };
  }
  return { levelAndPlan, roleIds: list(value['roleIds'], 'role list').map((role) => id(role, 'role id')) };
}

const summaryKeys = [
  'id',
  'title',
  'author',
  'topic',
  'description',
  'cover',
  'source',
  'createdBy',
  'chapterCount',
  'readingMinutes',
  'publishedAt',
  'updatedAt',
] as const;

function parseSummary(value: Readonly<Record<string, unknown>>): TextSummary {
  const cover = value['cover'];
  const createdBy = value['createdBy'];

  if (!hasExactKeys(cover, ['color'])) {
    throw new LibraryContractError('A cover without exactly «color»');
  }
  if (!hasExactKeys(createdBy, ['nickname'])) {
    throw new LibraryContractError('A creator without exactly «nickname»');
  }
  return {
    id: id(value['id'], 'text id'),
    title: string(value['title'], 'title', true),
    author: string(value['author'], 'author'),
    topic: string(value['topic'], 'topic'),
    description: string(value['description'], 'description'),
    cover: oneOf(coverColors, cover['color'], 'cover colour'),
    source: oneOf(textSources, value['source'], 'source'),
    creatorNickname: string(createdBy['nickname'], 'nickname', true),
    chapterCount: count(value['chapterCount'], 'chapter count'),
    readingMinutes: count(value['readingMinutes'], 'reading time'),
    publishedAt: value['publishedAt'] === null ? null : instant(value['publishedAt'], 'publication'),
    updatedAt: instant(value['updatedAt'], 'last change'),
  };
}

function parseShelfText(value: unknown): ShelfText {
  if (!hasExactKeys(value, [...summaryKeys, 'progress'])) {
    throw new LibraryContractError('A shelf text without exactly its keys');
  }
  return { ...parseSummary(value), progress: parseProgress(value['progress']) };
}

function parseMyText(value: unknown): MyText {
  if (!hasExactKeys(value, [...summaryKeys, 'status'])) {
    throw new LibraryContractError('A text of mine without exactly its keys');
  }
  return { ...parseSummary(value), status: oneOf(textStatuses, value['status'], 'text status') };
}

function parseChapterEntry(value: unknown): ChapterEntry {
  if (!hasExactKeys(value, ['id', 'title', 'status', 'wordCount'])) {
    throw new LibraryContractError('A chapter entry without exactly its four keys');
  }
  return {
    id: id(value['id'], 'chapter id'),
    title: string(value['title'], 'chapter title', true),
    status: oneOf(chapterStatuses, value['status'], 'chapter status'),
    wordCount: count(value['wordCount'], 'word count'),
  };
}

export function parseText(value: unknown): LibraryText {
  const keys = [...summaryKeys, 'progress', 'status', 'audience', 'canEdit', 'canArchive', 'chapters'];

  if (!hasExactKeys(value, keys)) {
    throw new LibraryContractError('A text without exactly its keys');
  }
  if (typeof value['canEdit'] !== 'boolean' || typeof value['canArchive'] !== 'boolean') {
    throw new LibraryContractError('A text whose flags are not booleans');
  }
  return {
    ...parseSummary(value),
    progress: parseProgress(value['progress']),
    status: oneOf(textStatuses, value['status'], 'text status'),
    audience: parseAudience(value['audience']),
    canEdit: value['canEdit'],
    canArchive: value['canArchive'],
    chapters: list(value['chapters'], 'chapter list').map(parseChapterEntry),
  };
}

function parseEmphasis(value: unknown, length: number): Emphasis {
  if (!hasExactKeys(value, ['start', 'end', 'style'])) {
    throw new LibraryContractError('A span without exactly its three keys');
  }

  const start = count(value['start'], 'span start');
  const end = count(value['end'], 'span end');

  if (start >= end || end > length) {
    throw new LibraryContractError('A span outside its text');
  }
  return { start, end, style: oneOf(['bold', 'italic'] as const, value['style'], 'span style') };
}

function parseImage(value: unknown): BlockImage {
  if (!hasExactKeys(value, ['id', 'width', 'height'])) {
    throw new LibraryContractError('An image without exactly its three keys');
  }

  const width = count(value['width'], 'width');
  const height = count(value['height'], 'height');

  if (width === 0 || height === 0) {
    throw new LibraryContractError('An image with no size');
  }
  return { id: id(value['id'], 'image id'), width, height };
}

/** An image block and a page block (a PDF's page drawn as an image, its text hidden) hold an image. */
export function holdsImage(type: BlockType): boolean {
  return type === 'image' || type === 'page';
}

function parseBlock(value: unknown): Block {
  if (!hasExactKeys(value, ['id', 'type', 'level', 'ordered', 'text', 'image', 'emphasis'])) {
    throw new LibraryContractError('A block without exactly its seven keys');
  }

  const type = oneOf(blockTypes, value['type'], 'block type');
  const text = string(value['text'], 'block text');
  const { level, ordered, image } = value;
  const shapeOk =
    (type === 'heading' ? level === 2 || level === 3 : level === null) &&
    (type === 'list' ? typeof ordered === 'boolean' : ordered === null) &&
    (holdsImage(type) ? image !== null : image === null) &&
    (holdsImage(type) || text.length > 0);

  if (!shapeOk) {
    throw new LibraryContractError('A block whose fields do not fit its type');
  }
  return {
    id: id(value['id'], 'block id'),
    type,
    level: level === 2 || level === 3 ? level : null,
    ordered: typeof ordered === 'boolean' ? ordered : null,
    text,
    image: image === null ? null : parseImage(image),
    emphasis: list(value['emphasis'], 'span list').map((span) => parseEmphasis(span, text.length)),
  };
}

export function parseChapter(value: unknown): Chapter {
  const keys = ['id', 'textId', 'title', 'status', 'version', 'blocks', 'previousId', 'nextId', 'updatedAt'];

  if (!hasExactKeys(value, keys)) {
    throw new LibraryContractError('A chapter without exactly its keys');
  }

  const version = count(value['version'], 'version');

  if (version < 1) {
    throw new LibraryContractError('A chapter version under 1');
  }
  return {
    id: id(value['id'], 'chapter id'),
    textId: id(value['textId'], 'text id'),
    title: string(value['title'], 'chapter title', true),
    status: oneOf(chapterStatuses, value['status'], 'chapter status'),
    version,
    blocks: list(value['blocks'], 'block list').map(parseBlock),
    previousId: nullableId(value['previousId'], 'previous chapter'),
    nextId: nullableId(value['nextId'], 'next chapter'),
    updatedAt: instant(value['updatedAt'], 'last change'),
  };
}

function only(data: unknown, key: string): unknown {
  if (!hasExactKeys(data, [key])) {
    throw new LibraryContractError(`A body without exactly «${key}»`);
  }
  return data[key];
}

export const parseShelfBody = (data: unknown): readonly ShelfText[] => list(only(data, 'texts'), 'text list').map(parseShelfText);
export const parseMineBody = (data: unknown): readonly MyText[] => list(only(data, 'texts'), 'text list').map(parseMyText);
export const parseTextBody = (data: unknown): LibraryText => parseText(only(data, 'text'));
export const parseChapterBody = (data: unknown): Chapter => parseChapter(only(data, 'chapter'));

function choices(value: unknown, what: string, ids: (value: unknown, what: string) => string): readonly AudienceChoice[] {
  return list(value, `${what} list`).map((choice) => {
    if (!hasExactKeys(choice, ['id', 'name'])) {
      throw new LibraryContractError(`A ${what} without exactly its two keys`);
    }
    return { id: ids(choice['id'], `${what} id`), name: string(choice['name'], `${what} name`, true) };
  });
}

export function parseAudiencesBody(data: unknown): AudienceOptions {
  if (!hasExactKeys(data, ['levels', 'plans', 'roles'])) {
    throw new LibraryContractError('A body without exactly «levels», «plans» and «roles»');
  }

  const name = (value: unknown, what: string) => string(value, what, true);

  return { levels: choices(data['levels'], 'level', name), plans: choices(data['plans'], 'plan', name), roles: choices(data['roles'], 'role', id) };
}

/** A 204 sends no body; anything else is off-contract. */
export function parseNoContent(data: unknown): null {
  if (data !== null) {
    throw new LibraryContractError('A 204 with a body');
  }
  return null;
}

/** The body of `PUT /library/texts/{textId}`. */
export function textDetailsBody(details: TextDetails): Record<string, unknown> {
  return {
    title: details.title,
    author: details.author,
    topic: details.topic,
    description: details.description,
    cover: { color: details.cover },
    audience: details.audience,
  };
}

/** The body of `POST /library/texts`. */
export function newTextBody(text: NewText): Record<string, unknown> {
  return { ...textDetailsBody(text), source: text.source };
}

/** The body of `PUT .../chapters/{chapterId}`. */
export function chapterSaveBody(save: ChapterSave): Record<string, unknown> {
  return {
    title: save.title,
    expectedVersion: save.expectedVersion,
    blocks: save.blocks.map((block) => ({
      id: block.id,
      type: block.type,
      level: block.level,
      ordered: block.ordered,
      text: block.text,
      imageId: block.imageId,
      emphasis: block.emphasis.map((span) => ({ start: span.start, end: span.end, style: span.style })),
    })),
  };
}


const markKeys = ['id', 'textId', 'chapterId', 'blockId', 'start', 'end', 'quote', 'color', 'note', 'topic', 'hidden', 'changed', 'createdAt', 'updatedAt'] as const;

function parseMarkFields(value: Readonly<Record<string, unknown>>): Mark {
  const start = count(value['start'], 'mark start');
  const end = count(value['end'], 'mark end');
  const changed = value['changed'];
  const topic = value['topic'];
  const hidden = value['hidden'];

  if (end <= start) {
    throw new LibraryContractError('A mark that ends before it starts');
  }
  if (typeof changed !== 'boolean') {
    throw new LibraryContractError('A mark whose «changed» is not a boolean');
  }

  return {
    id: id(value['id'], 'mark id'),
    textId: id(value['textId'], 'mark text id'),
    chapterId: id(value['chapterId'], 'mark chapter id'),
    blockId: nullableId(value['blockId'], 'mark block id'),
    start,
    end,
    quote: string(value['quote'], 'mark quote', true),
    color: oneOf(markColors, value['color'], 'mark colour'),
    note: string(value['note'], 'mark note'),
    topic: topic === null ? null : string(topic, 'mark topic', true),
    hidden: hidden === null ? null : string(hidden, 'mark hidden word', true),
    changed,
    createdAt: instant(value['createdAt'], 'mark creation'),
    updatedAt: instant(value['updatedAt'], 'mark change'),
  };
}

export function parseMark(value: unknown): Mark {
  if (!hasExactKeys(value, markKeys)) {
    throw new LibraryContractError('A mark without exactly its keys');
  }
  return parseMarkFields(value);
}

function parseNotebookMark(value: unknown): NotebookMark {
  if (!hasExactKeys(value, [...markKeys, 'textTitle', 'chapterTitle'])) {
    throw new LibraryContractError('A notebook mark without exactly its keys');
  }
  return {
    ...parseMarkFields(value),
    textTitle: string(value['textTitle'], 'mark text title', true),
    chapterTitle: string(value['chapterTitle'], 'mark chapter title', true),
  };
}

function parseSearchResult(value: unknown): SearchResult {
  if (!hasExactKeys(value, ['chapterId', 'blockId', 'excerpt'])) {
    throw new LibraryContractError('A search result without exactly its keys');
  }
  return {
    chapterId: id(value['chapterId'], 'result chapter id'),
    blockId: id(value['blockId'], 'result block id'),
    excerpt: string(value['excerpt'], 'result excerpt'),
  };
}

export const parseMarksBody = (data: unknown): readonly Mark[] => list(only(data, 'marks'), 'mark list').map(parseMark);
export const parseNotebookBody = (data: unknown): readonly NotebookMark[] => list(only(data, 'marks'), 'mark list').map(parseNotebookMark);
export const parseMarkBody = (data: unknown): Mark => parseMark(only(data, 'mark'));
export const parseSearchBody = (data: unknown): readonly SearchResult[] => list(only(data, 'results'), 'result list').map(parseSearchResult);

/** The body of `POST /library/texts/{textId}/marks`. */
export function newMarkBody(mark: NewMark): Record<string, unknown> {
  return {
    chapterId: mark.chapterId,
    blockId: mark.blockId,
    start: mark.start,
    end: mark.end,
    quote: mark.quote,
    color: mark.color,
    note: mark.note,
    topic: mark.topic,
    hidden: mark.hidden,
  };
}

/** The body of `PUT /library/marks/{markId}`. */
export function markChangeBody(change: MarkChange): Record<string, unknown> {
  return { color: change.color, note: change.note, topic: change.topic, hidden: change.hidden };
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const intervals = [1, 3, 7, 14, 30] as const;

function date(value: unknown, what: string): string {
  if (typeof value !== 'string' || !DATE.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) {
    throw new LibraryContractError(`An invalid ${what}`);
  }
  return value;
}

function interval(value: unknown, what: string): number {
  const days = intervals.find((candidate) => candidate === value);
  if (days === undefined) {
    throw new LibraryContractError(`An invalid ${what}`);
  }
  return days;
}

function parseReviewDay(value: unknown): ReviewDay {
  if (!hasExactKeys(value, ['date', 'cards'])) {
    throw new LibraryContractError('A review day without exactly its keys');
  }
  return { date: date(value['date'], 'review date'), cards: count(value['cards'], 'review count') };
}

function parseReviewCard(value: unknown): ReviewCard {
  if (!hasExactKeys(value, ['mark', 'intervalDays', 'dueOn', 'next'])) {
    throw new LibraryContractError('A review card without exactly its keys');
  }
  const mark = parseNotebookMark(value['mark']);
  const next = value['next'];
  if (mark.hidden === null) {
    throw new LibraryContractError('A review card with no hidden word');
  }
  if (!hasExactKeys(next, reviewAnswers)) {
    throw new LibraryContractError('A review card without its next intervals');
  }
  return {
    mark,
    intervalDays: interval(value['intervalDays'], 'review interval'),
    dueOn: date(value['dueOn'], 'review due date'),
    next: { forgot: interval(next['forgot'], 'next interval'), hard: interval(next['hard'], 'next interval'), easy: interval(next['easy'], 'next interval') },
  };
}

export function parseReviewsBody(data: unknown): Reviews {
  if (!hasExactKeys(data, ['due', 'goal', 'week', 'upcoming'])) {
    throw new LibraryContractError('Reviews without exactly their keys');
  }
  const goal = count(data['goal'], 'review goal');
  const week = list(data['week'], 'review week').map(parseReviewDay);
  if (goal < libraryLimits.goalMin || goal > libraryLimits.goalMax || week.length !== 7) {
    throw new LibraryContractError('Reviews with an invalid goal or week');
  }
  return {
    due: list(data['due'], 'review cards').map(parseReviewCard),
    goal,
    week,
    upcoming: list(data['upcoming'], 'upcoming reviews').map(parseReviewDay),
  };
}

export function parseReviewAnsweredBody(data: unknown): ReviewAnswered {
  const review = only(data, 'review');
  if (!hasExactKeys(review, ['markId', 'intervalDays', 'dueOn'])) {
    throw new LibraryContractError('A review answer without exactly its keys');
  }
  return {
    markId: id(review['markId'], 'review mark id'),
    intervalDays: interval(review['intervalDays'], 'review interval'),
    dueOn: date(review['dueOn'], 'review due date'),
  };
}
