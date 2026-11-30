import { afterEach, describe, expect, it } from 'vitest';

import type { RoomStatus } from './handshake';
import { forgetRoomEnded, isFinalRoomStatus, noteRoomEnded, takeRoomEnded } from './roomEnd';
import { isSdkKey } from './sdkStorage';

afterEach(() => {
  sessionStorage.clear();
});

const blocked = {
  get sessionStorage(): Storage {
    throw new DOMException('Storage is blocked.', 'SecurityError');
  },
};

describe('the room end note', () => {
  it('says once that the room ended, and then forgets it', () => {
    noteRoomEnded(window);

    expect(takeRoomEnded(window)).toBe(true);
    expect(takeRoomEnded(window)).toBe(false);
  });

  it('says nothing when the room never noted its end', () => {
    expect(takeRoomEnded(window)).toBe(false);
  });

  it('is forgotten when a new room document starts', () => {
    noteRoomEnded(window);
    forgetRoomEnded(window);

    expect(takeRoomEnded(window)).toBe(false);
  });

  it('holds no data, and is not an SDK key, so clearing the SDK keys keeps it', () => {
    noteRoomEnded(window);

    const keys = Array.from({ length: sessionStorage.length }, (_, index) => sessionStorage.key(index) ?? '');

    expect(keys).toHaveLength(1);
    expect(sessionStorage.getItem(keys[0] ?? '')).toBe('1');
    expect(isSdkKey(keys[0] ?? '')).toBe(false);
  });

  it('notes nothing and reads nothing from a blocked storage', () => {
    expect(() => {
      noteRoomEnded(blocked);
      forgetRoomEnded(blocked);
    }).not.toThrow();
    expect(takeRoomEnded(blocked)).toBe(false);
  });
});

describe('isFinalRoomStatus', () => {
  it.each<[RoomStatus, boolean]>([
    ['connecting', false],
    ['waiting', false],
    ['connected', false],
    ['reconnecting', false],
    ['closed', true],
    ['load-failed', true],
    ['join-failed', true],
    ['expired', true],
  ])('%s is final: %s', (status, final) => {
    expect(isFinalRoomStatus(status)).toBe(final);
  });
});
