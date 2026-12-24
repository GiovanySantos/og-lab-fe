import messagesDefault from '../../contracts/creator-rooms/v1/messages.default.json';
import overviewDefault from '../../contracts/partners/v1/overview.default.json';
import reportsDefault from '../../contracts/diaries/v1/reports.default.json';
import { parseReports } from '../features/gestao/reports/reportsContract';
import type { MessageImage } from '../features/media/api/messageImage';
import { parseOverviewBody } from '../features/parceiros/api/partnersContract';

/**
 * The messages of the creators' rooms behind the room mocks (`contracts/creator-rooms/v1/`): the
 * fixture's four messages in the room of «@canal.do.cultivo», the one message the overview names in
 * Laura Verde's, and the fixture's open report. No access rule lives here: `roomHandlers.ts` decides
 * who reads and writes, and `partnersHandlers.ts` which rooms are open. Development and tests only.
 */
export interface StoredRoomMessage {
  readonly id: string;
  readonly roomId: string;
  /** The author's nickname. */
  readonly author: string;
  text: string;
  /** The message's one image, which never changes (contract, readings chosen 9). */
  readonly image: MessageImage | null;
  readonly createdAt: string;
  editedAt: string | null;
}

interface StoredRoomReport {
  readonly messageId: string;
  readonly reporter: string;
  readonly at: string;
}

interface RoomState {
  messages: StoredRoomMessage[];
  /** Each room's `feedVersion` (contract, readings chosen 3); a room never changed is at 0. */
  feedVersions: Map<string, number>;
  /** The version each message's last post or edit made. */
  messageVersions: Map<string, number>;
  deletions: { readonly roomId: string; readonly messageId: string; readonly version: number }[];
  /** Open reports, by `${reporter}:${messageId}`, or `seed:${reporter}:${messageId}` for the seeded ones. */
  reports: Map<string, StoredRoomReport>;
  nextId: number;
}

/** `@canal.do.cultivo`'s room, the room of the contract's fixtures. */
export const canalRoomId = '7a1c0e2f-3b4d-4e5f-8a6b-0c1d2e3f4a09';

/** The nickname that owns Laura Verde's space in the mocks. */
export const lauraNickname = 'laura.verde';

const lauraSummary = parseOverviewBody(overviewDefault.body).sections.flatMap((section) => section.partners).find((partner) => partner.name === 'Laura Verde');

function seed(empty: boolean): RoomState {
  const state: RoomState = { messages: [], feedVersions: new Map(), messageVersions: new Map(), deletions: [], reports: new Map(), nextId: 1 };

  if (empty) {
    return state;
  }

  const fixture = messagesDefault.body.messages.map(({ id, author, text, image, createdAt, editedAt }) => ({
    id,
    roomId: canalRoomId,
    author: author.nickname,
    text,
    image,
    createdAt,
    editedAt,
  }));

  state.messages.push(...fixture);
  if (lauraSummary !== undefined && lauraSummary.lastMessage !== null) {
    state.messages.push({
      id: '7a1c0e2f-3b4d-4e5f-8a6b-00000000c001',
      roomId: lauraSummary.id,
      author: lauraNickname,
      text: lauraSummary.lastMessage.text,
      image: null,
      createdAt: lauraSummary.lastMessage.createdAt,
      editedAt: null,
    });
  }
  for (const message of state.messages) {
    touch(state, message);
  }
  for (const entry of parseReports(reportsDefault.body)) {
    if (entry.source === 'room') {
      for (const [index, reporter] of entry.reporters.entries()) {
        const at = index === 0 ? entry.firstReportedAt : entry.lastReportedAt;
        state.reports.set(`seed:${reporter}:${entry.messageId}`, { messageId: entry.messageId, reporter, at });
      }
    }
  }
  return state;
}

/** The room's next `feedVersion`, now its current one. */
function bump(state: RoomState, roomId: string): number {
  const version = (state.feedVersions.get(roomId) ?? 0) + 1;

  state.feedVersions.set(roomId, version);
  return version;
}

function touch(state: RoomState, message: StoredRoomMessage): void {
  state.messageVersions.set(message.id, bump(state, message.roomId));
}

let state = seed(false);

/** Back to the fixtures' state, or to rooms with no message (Parceiros' `empty` scenario). */
export function resetMockRooms(empty = false): void {
  state = seed(empty);
}

const byTime = (a: StoredRoomMessage, b: StoredRoomMessage) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);

/** The room's messages, oldest first. */
export function mockRoomMessages(roomId: string): readonly StoredRoomMessage[] {
  return state.messages.filter((message) => message.roomId === roomId).sort(byTime);
}

/** A summary's `lastMessage` (partners v1, «Summary»): the room's newest message, or `null`. */
export function mockLastRoomMessage(roomId: string): { readonly text: string; readonly createdAt: string } | null {
  const newest = mockRoomMessages(roomId).at(-1);

  return newest === undefined ? null : { text: newest.text, createdAt: newest.createdAt };
}

export function findMockRoomMessage(roomId: string, messageId: string): StoredRoomMessage | undefined {
  return state.messages.find((message) => message.id === messageId && message.roomId === roomId);
}

/** The mocks' page size: small, so a room fills more than one page in the tests. */
export const roomPageSize = 20;
const cursorPrefix = 'm.';

/**
 * A page of the room (contract, readings chosen 2): without `before` the newest messages, with it
 * the ones older than the message the cursor names; oldest first within the page. `null` when
 * `before` names no message of the room.
 */
export function mockRoomPage(roomId: string, before: string | null): { readonly messages: readonly StoredRoomMessage[]; readonly nextBefore: string | null } | null {
  const all = mockRoomMessages(roomId);
  let end = all.length;

  if (before !== null) {
    const index = before.startsWith(cursorPrefix) ? all.findIndex((message) => message.id === before.slice(cursorPrefix.length)) : -1;

    if (index < 0) {
      return null;
    }
    end = index;
  }

  const start = Math.max(0, end - roomPageSize);
  const messages = all.slice(start, end);
  const oldest = messages[0];

  return { messages, nextBefore: start > 0 && oldest !== undefined ? `${cursorPrefix}${oldest.id}` : null };
}

/** The changes route caps a listing at this many; past it the answer is a reset. */
const maxChanges = 100;

/** What changed in a room since `since` (contract, readings chosen 3); `null` when `since` is not a `feedVersion`. */
export function mockRoomChanges(
  roomId: string,
  since: string | null,
): { readonly feedVersion: string; readonly reset: boolean; readonly messages: readonly StoredRoomMessage[]; readonly deletedIds: readonly string[] } | null {
  const current = state.feedVersions.get(roomId) ?? 0;
  const feedVersion = String(current);

  if (since === null) {
    return { feedVersion, reset: false, messages: [], deletedIds: [] };
  }
  if (!/^(0|[1-9][0-9]{0,17})$/.test(since)) {
    return null;
  }

  const from = Number(since);
  const messages = mockRoomMessages(roomId).filter((message) => (state.messageVersions.get(message.id) ?? 0) > from);
  const deletedIds = state.deletions.filter((item) => item.roomId === roomId && item.version > from).map((item) => item.messageId);

  if (from > current || messages.length + deletedIds.length > maxChanges) {
    return { feedVersion, reset: true, messages: [], deletedIds: [] };
  }
  return { feedVersion, reset: false, messages, deletedIds };
}

function mockId(): string {
  state.nextId += 1;
  return `7a1c0e2f-3b4d-4e5f-8a6b-${(0xc000_0000 + state.nextId).toString(16).padStart(12, '0')}`;
}

/** A new message, a millisecond after the room's newest so the order holds within one clock tick. */
export function mockPostRoomMessage(roomId: string, author: string, text: string, image: MessageImage | null = null): StoredRoomMessage {
  const newest = mockRoomMessages(roomId).at(-1);
  const now = Date.now();
  const createdAt = new Date(newest === undefined ? now : Math.max(now, Date.parse(newest.createdAt) + 1)).toISOString();
  const message: StoredRoomMessage = { id: mockId(), roomId, author, text, image, createdAt, editedAt: null };

  state.messages.push(message);
  touch(state, message);
  return message;
}

export function mockEditRoomMessage(message: StoredRoomMessage, text: string): void {
  message.text = text;
  message.editedAt = new Date().toISOString();
  touch(state, message);
}

/** A message leaves its room for good, and its open reports close (contract, readings chosen 4). */
export function mockDeleteRoomMessage(message: StoredRoomMessage): void {
  state.messages = state.messages.filter((item) => item.id !== message.id);
  state.deletions.push({ roomId: message.roomId, messageId: message.id, version: bump(state, message.roomId) });
  closeRoomReports(message.id);
}

/** A reader's report; a repeat changes nothing (contract, readings chosen 5). */
export function mockReportRoomMessage(message: StoredRoomMessage, reporter: string): void {
  const key = `${reporter}:${message.id}`;

  if (!state.reports.has(key) && !state.reports.has(`seed:${key}`)) {
    state.reports.set(key, { messageId: message.id, reporter, at: new Date().toISOString() });
  }
}

export function closeRoomReports(messageId: string): void {
  for (const [key, report] of state.reports) {
    if (report.messageId === messageId) {
      state.reports.delete(key);
    }
  }
}

/** A room message with open reports, for the admins' queue (`contracts/diaries/v1/`, readings chosen 18). */
export interface MockRoomReport {
  readonly message: StoredRoomMessage;
  /** Oldest first. */
  readonly reports: readonly { readonly reporter: string; readonly at: string }[];
}

/** The room messages with open reports; without the seeded ones when `seeded` is false (the queue's «empty» scenario). */
export function mockRoomReports(seeded = true): readonly MockRoomReport[] {
  const byMessage = new Map<string, StoredRoomReport[]>();

  for (const [key, report] of state.reports) {
    if (seeded || !key.startsWith('seed:')) {
      byMessage.set(report.messageId, [...(byMessage.get(report.messageId) ?? []), report]);
    }
  }
  return [...byMessage.entries()].flatMap(([messageId, reports]) => {
    const message = state.messages.find((item) => item.id === messageId);

    return message === undefined
      ? []
      : [{ message, reports: reports.map(({ reporter, at }) => ({ reporter, at })).sort((a, b) => a.at.localeCompare(b.at)) }];
  });
}

/** Tests: a message another member posts, behind the page's back, maybe with an image. */
export function mockRoomPostAs(roomId: string, author: string, text: string, image: MessageImage | null = null): string {
  return mockPostRoomMessage(roomId, author, text, image).id;
}
