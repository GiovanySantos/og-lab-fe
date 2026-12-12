import { HttpError } from '../../../lib/httpErrors';
import { hasExactKeys } from '../../../lib/json';
import {
  DiariesContractError,
  type FeedChanges,
  isCursor,
  isInstant,
  parseAuthor,
  parseFeedChanges,
  parseStrains,
} from '../api/diaryFields';

/**
 * A public diary (`contracts/diaries/v1/`, «The model»): the diary without anything about a
 * reader, its visibility or its settings. Only the owner's nickname names a person.
 */
export interface PublicDiary {
  readonly id: string;
  readonly title: string;
  readonly strains: readonly string[];
  readonly owner: { readonly nickname: string };
  readonly createdAt: string;
  readonly lastActivityAt: string;
}

/** A public message: no reader flags, so nothing on the page can act on it. */
export interface PublicMessage {
  readonly id: string;
  readonly author: { readonly nickname: string };
  readonly text: string;
  readonly createdAt: string;
  readonly editedAt: string | null;
}

export interface PublicDiaryPage {
  readonly diaries: readonly PublicDiary[];
  readonly nextCursor: string | null;
}

export interface PublicMessagePage {
  readonly messages: readonly PublicMessage[];
  readonly nextBefore: string | null;
}

const publicDiaryKeys = ['id', 'title', 'strains', 'owner', 'createdAt', 'lastActivityAt'] as const;

export function parsePublicDiary(value: unknown): PublicDiary {
  if (!hasExactKeys(value, publicDiaryKeys)) {
    throw new DiariesContractError('A public diary without exactly its six keys');
  }

  const { id, title, createdAt, lastActivityAt } = value;

  if (typeof id !== 'string' || typeof title !== 'string') {
    throw new DiariesContractError('A public diary whose id or title is not a string');
  }
  if (!isInstant(createdAt) || !isInstant(lastActivityAt)) {
    throw new DiariesContractError('A public diary whose dates are not instants');
  }
  return {
    id,
    title,
    strains: parseStrains(value['strains']),
    owner: parseAuthor(value['owner'], 'An owner'),
    createdAt,
    lastActivityAt,
  };
}

const publicMessageKeys = ['id', 'author', 'text', 'createdAt', 'editedAt'] as const;

export function parsePublicMessage(value: unknown): PublicMessage {
  if (!hasExactKeys(value, publicMessageKeys)) {
    throw new DiariesContractError('A public message without exactly its five keys');
  }

  const { id, text, createdAt, editedAt } = value;

  if (typeof id !== 'string' || typeof text !== 'string') {
    throw new DiariesContractError('A public message whose id or text is not a string');
  }
  if (!isInstant(createdAt) || (editedAt !== null && !isInstant(editedAt))) {
    throw new DiariesContractError('A public message whose dates are not instants');
  }
  return { id, author: parseAuthor(value['author'], 'An author'), text, createdAt, editedAt };
}

/** `public-diaries.default.json`. */
export function parsePublicDiaryPage(data: unknown): PublicDiaryPage {
  if (!hasExactKeys(data, ['diaries', 'nextCursor']) || !Array.isArray(data['diaries'])) {
    throw new DiariesContractError('A public list body without exactly «diaries» and «nextCursor»');
  }

  const nextCursor = data['nextCursor'];

  if (!isCursor(nextCursor)) {
    throw new DiariesContractError('A public list whose cursor is off-contract');
  }
  return { diaries: data['diaries'].map(parsePublicDiary), nextCursor };
}

/** `public-diary.default.json`: `{ "diary": … }`. */
export function parsePublicDiaryBody(data: unknown): PublicDiary {
  if (!hasExactKeys(data, ['diary'])) {
    throw new DiariesContractError('A public diary body without exactly the key «diary»');
  }
  return parsePublicDiary(data['diary']);
}

/** `public-messages.default.json`. */
export function parsePublicMessagePage(data: unknown): PublicMessagePage {
  if (!hasExactKeys(data, ['messages', 'nextBefore']) || !Array.isArray(data['messages'])) {
    throw new DiariesContractError('A public feed body without exactly «messages» and «nextBefore»');
  }

  const nextBefore = data['nextBefore'];

  if (!isCursor(nextBefore)) {
    throw new DiariesContractError('A public feed whose cursor is off-contract');
  }
  return { messages: data['messages'].map(parsePublicMessage), nextBefore };
}

/** `public-changes.default.json`. */
export function parsePublicMessageChanges(data: unknown): FeedChanges<PublicMessage> {
  return parseFeedChanges(data, parsePublicMessage);
}

/**
 * `public-not-found.json`: an unknown, private or malformed id, and any refused input, all alike,
 * so the page cannot tell a private diary from one that never existed.
 */
export function isPublicNotFound(error: unknown): boolean {
  return error instanceof HttpError && error.status === 404;
}

/** `public-rate-limited.json`: the per-IP limit. */
export function isPublicRateLimited(error: unknown): boolean {
  return error instanceof HttpError && error.status === 429;
}
