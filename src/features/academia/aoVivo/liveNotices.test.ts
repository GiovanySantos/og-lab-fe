import { describe, expect, it } from 'vitest';

import type { LiveNow, LiveSummary, UpcomingClass } from '../api/liveSummaryContract';
import { advanceMemory, dismissNotice, emptyMemory, loadMemory, noticeStorageKey, saveMemory } from './liveNotices';

const upcoming = (id: string, reminded = false): UpcomingClass => ({
  id,
  title: `Aula ${id}`,
  teacher: { nickname: 'prof_ana' },
  startsAt: '2027-01-10T18:00:00Z',
  durationMinutes: 60,
  capacity: 30,
  reminded,
});

const open = (id: string): LiveNow => ({
  id,
  title: `Aula ${id}`,
  teacher: { nickname: 'prof_ana' },
  startedAt: '2027-01-10T18:00:00Z',
  endsAt: '2027-01-10T19:00:00Z',
  people: 3,
  capacity: 30,
  sample: [],
});

const summary = (now: LiveNow | null, list: readonly UpcomingClass[], notifyNext = false): LiveSummary => ({
  now,
  upcoming: list,
  notifyNext,
  canSchedule: false,
});

const a = 'lc-aaaaaaaaaaaa';
const b = 'lc-bbbbbbbbbbbb';

describe('the memory of the live notice', () => {
  it('tells the reader when a reminded class opens, until the room closes', () => {
    const waiting = advanceMemory(emptyMemory, summary(null, [upcoming(a, true), upcoming(b)]));

    expect(waiting.reminded).toEqual([a]);
    expect(waiting.notice).toBeNull();

    const started = advanceMemory(waiting, summary(open(a), [upcoming(b)]));

    expect(started.notice).toEqual({ kind: 'started', reason: 'reminder', classId: a, title: `Aula ${a}` });
    expect(advanceMemory(started, summary(null, [upcoming(b)])).notice).toBeNull();
  });

  it('forgets a reminder turned off and a class no longer listed', () => {
    const waiting = advanceMemory(emptyMemory, summary(null, [upcoming(a, true)]));

    expect(advanceMemory(waiting, summary(null, [upcoming(a, false)])).reminded).toEqual([]);
    expect(advanceMemory(waiting, summary(null, [])).reminded).toEqual([]);
    expect(advanceMemory(waiting, summary(open(b), [])).notice).toBeNull();
  });

  it('does not bring back a notice the reader dismissed', () => {
    const started = advanceMemory(advanceMemory(emptyMemory, summary(null, [upcoming(a, true)])), summary(open(a), []));
    const dismissed = dismissNotice(started);

    expect(dismissed.notice).toBeNull();
    expect(dismissed.dismissed).toEqual([a]);
    expect(advanceMemory(dismissed, summary(open(a), [])).notice).toBeNull();
    expect(dismissNotice(dismissed)).toBe(dismissed);
  });

  it('tells the new class once «Me avise da próxima» turned itself off', () => {
    const asked = advanceMemory(emptyMemory, summary(null, [], true));
    const scheduled = advanceMemory(asked, summary(null, [upcoming(a)], false));

    expect(scheduled.notice).toEqual({ kind: 'scheduled', classId: a, title: `Aula ${a}`, startsAt: '2027-01-10T18:00:00Z' });
    expect(advanceMemory(scheduled, summary(null, [upcoming(a)])).notice).toEqual(scheduled.notice);
    expect(advanceMemory(scheduled, summary(null, [])).notice).toBeNull();
    expect(advanceMemory(asked, summary(open(b), [], false)).notice).toEqual({ kind: 'started', reason: 'next', classId: b, title: `Aula ${b}` });
  });

  it('says nothing when the reader turned «Me avise da próxima» off with no new class', () => {
    const asked = advanceMemory(emptyMemory, summary(null, [upcoming(a)], true));

    expect(advanceMemory(asked, summary(null, [upcoming(a)], false)).notice).toBeNull();
    expect(advanceMemory(asked, summary(open(a), [], false)).notice).toBeNull();
  });

  it('keeps the memory on the device, and reads anything else as empty', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
    };
    const started = advanceMemory(advanceMemory(emptyMemory, summary(null, [upcoming(a, true)])), summary(open(a), []));
    const scheduled = advanceMemory(advanceMemory(emptyMemory, summary(null, [], true)), summary(null, [upcoming(b)]));

    expect(loadMemory(storage)).toEqual(emptyMemory);
    saveMemory(advanceMemory(emptyMemory, summary(null, [upcoming(b)])), storage);
    expect(store.size).toBe(0);
    saveMemory(started, storage);
    expect(loadMemory(storage)).toEqual(started);
    saveMemory(scheduled, storage);
    expect(loadMemory(storage)).toEqual(scheduled);
    saveMemory(emptyMemory, storage);
    expect(store.size).toBe(0);

    for (const text of ['{', '7', JSON.stringify({ reminded: 3, known: 'x', notice: { kind: 'started', classId: a, title: 't', reason: 'x' } })]) {
      store.set(noticeStorageKey, text);
      expect(loadMemory(storage)).toEqual(emptyMemory);
    }
    store.set(noticeStorageKey, JSON.stringify({ notice: { kind: 'scheduled', classId: a, title: 't' } }));
    expect(loadMemory(storage).notice).toBeNull();
    store.set(noticeStorageKey, JSON.stringify({ notice: 'x' }));
    expect(loadMemory(storage).notice).toBeNull();
    store.set(noticeStorageKey, JSON.stringify({ notice: { kind: 'started', classId: 1 } }));
    expect(loadMemory(storage).notice).toBeNull();
  });

  it('works on with a browser that refuses storage', () => {
    const refusing = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };

    expect(loadMemory(refusing)).toEqual(emptyMemory);
    expect(() => {
      saveMemory(emptyMemory, refusing);
      saveMemory({ ...emptyMemory, notifyNext: true }, refusing);
    }).not.toThrow();
  });

  it('uses the browser storage by default', () => {
    saveMemory({ ...emptyMemory, reminded: [a] });
    expect(loadMemory().reminded).toEqual([a]);
    localStorage.removeItem(noticeStorageKey);
  });
});
