import { hasExactKeys } from '../../../lib/json';
import { type MessageImage, readMessageImage } from '../../media/api/messageImage';

/*
 * The field checks shared by the members' and the public shapes of `contracts/diaries/v1/`, with
 * no request code, so the public pages load them without the members' client.
 */

export class DiariesContractError extends Error {
  override readonly name = 'DiariesContractError';
}

export function isInstant(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

export function parseAuthor(value: unknown, what: string): { readonly nickname: string } {
  if (!hasExactKeys(value, ['nickname']) || typeof value['nickname'] !== 'string') {
    throw new DiariesContractError(`${what} without exactly a string «nickname»`);
  }
  return { nickname: value['nickname'] };
}

export function parseStrains(value: unknown): readonly string[] {
  if (!Array.isArray(value) || value.length === 0 || !value.every((strain) => typeof strain === 'string')) {
    throw new DiariesContractError('A diary whose strains are not a non-empty list of strings');
  }
  return value.filter((strain): strain is string => typeof strain === 'string');
}

/** An opaque page cursor: `null` on the last page, else 1 to 200 characters. */
export function isCursor(value: unknown): value is string | null {
  return value === null || (typeof value === 'string' && value.length > 0 && value.length <= 200);
}

/**
 * What changed in a feed since a `feedVersion` (`contracts/diaries/v1/`, readings chosen 15):
 * the messages posted or edited, in their current state and oldest first, and the ids deleted.
 * `reset` means the changes could not be listed, so the feed is read again.
 */
export interface FeedChanges<T> {
  readonly feedVersion: string;
  readonly reset: boolean;
  readonly messages: readonly T[];
  readonly deletedIds: readonly string[];
}

/** A `feedVersion`: 1 to 18 decimal digits, no leading zero but `0` alone. */
export function isFeedVersion(value: unknown): value is string {
  return typeof value === 'string' && /^(0|[1-9][0-9]{0,17})$/.test(value);
}

/** A changes body, its messages read by `parseItem` (the member's or the public shape). */
export function parseFeedChanges<T>(data: unknown, parseItem: (value: unknown) => T): FeedChanges<T> {
  if (!hasExactKeys(data, ['feedVersion', 'reset', 'messages', 'deletedIds'])) {
    throw new DiariesContractError('A changes body without exactly its four keys');
  }

  const { feedVersion, reset, messages, deletedIds } = data;

  if (!isFeedVersion(feedVersion) || typeof reset !== 'boolean') {
    throw new DiariesContractError('A changes body whose version or reset is off-contract');
  }
  if (!Array.isArray(messages) || !Array.isArray(deletedIds) || !deletedIds.every((id) => typeof id === 'string')) {
    throw new DiariesContractError('A changes body whose lists are off-contract');
  }
  return {
    feedVersion,
    reset,
    messages: messages.map(parseItem),
    deletedIds: deletedIds.filter((id): id is string => typeof id === 'string'),
  };
}

export type { MessageImage } from '../../media/api/messageImage';

/** A message's `image`: `null`, or exactly `{ id, width, height }` (`readMessageImage`). */
export function parseMessageImage(value: unknown, what: string): MessageImage | null {
  const image = readMessageImage(value);

  if (image === undefined) {
    throw new DiariesContractError(`${what} whose image is not null or exactly «id», «width» and «height» of the contract`);
  }
  return image;
}
