import { describe, expect, it } from 'vitest';

import request from '../../../contracts/beta/v1/report.request.json';
import { parseReportBody } from './betaContract';
import { dropFromOutbox, keepInOutbox, outboxKey, outboxLimit, outboxStorage, readOutbox } from './outbox';

const report = parseReportBody(request.body);
if (report === null) {
  throw new Error('The contract’s request is not a report');
}

function memory() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

describe('the outbox', () => {
  it('keeps a report once per client id, and drops it', () => {
    const storage = memory();
    expect(keepInOutbox(storage, report)).toBe(true);
    expect(keepInOutbox(storage, { ...report, text: 'again' })).toBe(true);
    expect(readOutbox(storage)).toEqual([{ ...report, text: 'again' }]);
    dropFromOutbox(storage, report.clientId);
    expect(readOutbox(storage)).toEqual([]);
  });

  it('keeps the newest ten', () => {
    const storage = memory();
    for (let index = 0; index < outboxLimit + 2; index += 1) {
      keepInOutbox(storage, { ...report, clientId: String(index) });
    }
    expect(readOutbox(storage).map((entry) => entry.clientId)).toEqual(Array.from({ length: 10 }, (_, index) => String(index + 2)));
  });

  it('reads nothing from a broken or missing store, and says when it cannot keep', () => {
    const storage = memory();
    storage.setItem(outboxKey, '{');
    expect(readOutbox(storage)).toEqual([]);
    storage.setItem(outboxKey, '{}');
    expect(readOutbox(storage)).toEqual([]);
    storage.setItem(outboxKey, JSON.stringify([{ nope: true }]));
    expect(readOutbox(storage)).toEqual([]);
    expect(readOutbox(null)).toEqual([]);
    expect(keepInOutbox(null, report)).toBe(false);
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    expect(keepInOutbox(full, report)).toBe(false);
  });

  it('is the browser’s localStorage', () => {
    expect(outboxStorage()).toBe(window.localStorage);
  });
});
