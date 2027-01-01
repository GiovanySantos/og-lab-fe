import type { LiveSummary } from '../api/liveSummaryContract';

/*
 * What the in-app notice of the live classes remembers between reads of `GET /academy/live`
 * (contract, readings chosen 8): which classes the reader asked «Lembrar» for (the summary's
 * `now` carries no `reminded`, so the flag is kept from the reads where the class was still in
 * `upcoming`), whether «Me avise da próxima» was on, the classes already seen, the notices the
 * reader dismissed, and the notice showing. Kept on this device only, behind `try`/`catch`: it
 * holds class ids, never anything about a person.
 */

/** A class opened that the reader was waiting for, or a class was scheduled after «Me avise da próxima». */
export type LiveNotice =
  | { readonly kind: 'started'; readonly reason: 'reminder' | 'next'; readonly classId: string; readonly title: string }
  | { readonly kind: 'scheduled'; readonly classId: string; readonly title: string; readonly startsAt: string };

export interface NoticeMemory {
  readonly reminded: readonly string[];
  readonly notifyNext: boolean;
  /** The classes of the last read, `now` and `upcoming`; `null` before the first. */
  readonly known: readonly string[] | null;
  readonly dismissed: readonly string[];
  readonly notice: LiveNotice | null;
}

export const emptyMemory: NoticeMemory = { reminded: [], notifyNext: false, known: null, dismissed: [], notice: null };

export const noticeStorageKey = 'oglab-academia-ao-vivo-avisos';

const isTextList = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === 'string');

function readNotice(value: unknown): LiveNotice | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const notice: Record<string, unknown> = { ...value };
  const { kind, reason, classId, title, startsAt } = notice;

  if (typeof classId !== 'string' || typeof title !== 'string') {
    return null;
  }
  if (kind === 'started' && (reason === 'reminder' || reason === 'next')) {
    return { kind, reason, classId, title };
  }
  return kind === 'scheduled' && typeof startsAt === 'string' ? { kind, classId, title, startsAt } : null;
}

/** The memory kept on this device, or an empty one when there is none or it cannot be read. */
export function loadMemory(storage?: Pick<Storage, 'getItem'>): NoticeMemory {
  try {
    const parsed: unknown = JSON.parse((storage ?? localStorage).getItem(noticeStorageKey) ?? 'null');

    if (typeof parsed !== 'object' || parsed === null) {
      return emptyMemory;
    }

    const stored: Record<string, unknown> = { ...parsed };
    const { reminded, notifyNext, known, dismissed, notice } = stored;

    return {
      reminded: isTextList(reminded) ? reminded : [],
      notifyNext: notifyNext === true,
      known: isTextList(known) ? known : null,
      dismissed: isTextList(dismissed) ? dismissed : [],
      notice: readNotice(notice),
    };
  } catch {
    return emptyMemory;
  }
}

/**
 * Keeps the memory on this device; a browser that refuses storage keeps it for this page only.
 * With nothing to remember (no reminded or closed class, «Me avise da próxima» off, no notice)
 * it writes nothing and takes away what was kept: the classes seen matter only while «Me avise
 * da próxima» is on.
 */
export function saveMemory(memory: NoticeMemory, storage?: Pick<Storage, 'setItem' | 'removeItem'>): void {
  const empty = memory.reminded.length === 0 && memory.dismissed.length === 0 && !memory.notifyNext && memory.notice === null;

  try {
    const target = storage ?? localStorage;

    if (empty) {
      target.removeItem(noticeStorageKey);
    } else {
      target.setItem(noticeStorageKey, JSON.stringify(memory));
    }
  } catch {
    // Private mode or a full storage: the notice still works until the page is closed.
  }
}

/**
 * The memory after a new read of the summary, and the notice it shows: «Sua aula começou» while
 * a reminded class is `now`; after «Me avise da próxima» turned itself off, the new class, open
 * («Uma aula ao vivo começou») or to come («Nova aula ao vivo marcada»). A notice the reader
 * dismissed does not come back; one about a room stops once the room is no longer `now`.
 */
export function advanceMemory(memory: NoticeMemory, summary: LiveSummary): NoticeMemory {
  const ids = [...(summary.now === null ? [] : [summary.now.id]), ...summary.upcoming.map((item) => item.id)];
  const unreminded = new Set(summary.upcoming.filter((item) => !item.reminded).map((item) => item.id));
  const reminded = [...new Set([...memory.reminded, ...summary.upcoming.filter((item) => item.reminded).map((item) => item.id)])].filter(
    (id) => ids.includes(id) && !unreminded.has(id),
  );
  const dismissed = memory.dismissed.filter((id) => ids.includes(id));
  const known = new Set(memory.known ?? ids);
  let notice = memory.notice;

  // A room that is no longer open, or a class no longer listed, takes its notice with it.
  if (notice !== null && (notice.kind === 'started' ? summary.now?.id !== notice.classId : !ids.includes(notice.classId))) {
    notice = null;
  }

  const { now } = summary;

  if (now !== null && reminded.includes(now.id) && !dismissed.includes(now.id)) {
    notice = { kind: 'started', reason: 'reminder', classId: now.id, title: now.title };
  } else if (memory.notifyNext && !summary.notifyNext) {
    const fresh = summary.upcoming.find((item) => !known.has(item.id));

    if (now !== null && !known.has(now.id)) {
      notice = { kind: 'started', reason: 'next', classId: now.id, title: now.title };
    } else if (fresh !== undefined) {
      notice = { kind: 'scheduled', classId: fresh.id, title: fresh.title, startsAt: fresh.startsAt };
    }
  }
  return { reminded, notifyNext: summary.notifyNext, known: ids, dismissed, notice };
}

/** The memory once the reader closed the notice: it does not come back for that class. */
export function dismissNotice(memory: NoticeMemory): NoticeMemory {
  return memory.notice === null ? memory : { ...memory, dismissed: [...memory.dismissed, memory.notice.classId], notice: null };
}
