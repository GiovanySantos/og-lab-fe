import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  type FontLoader,
  applyReadingFont,
  dyslexicFacesWaitMs,
  readReadingFont,
  readingFontStorageKey,
  saveReadingFont,
} from './readingFont';

function fakeStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
}

function brokenStorage() {
  const fail = () => {
    throw new Error('Storage is blocked');
  };
  return { getItem: fail, setItem: fail, removeItem: fail };
}

afterEach(() => {
  delete document.documentElement.dataset['font'];
  vi.useRealTimers();
});

describe('the reading font', () => {
  it('is Roboto when nothing is stored, OpenDyslexic once chosen', () => {
    const storage = fakeStorage();

    expect(readReadingFont(storage)).toBe('default');
    saveReadingFont('dyslexic', storage);
    expect(storage.values.get(readingFontStorageKey)).toBe('dyslexic');
    expect(readReadingFont(storage)).toBe('dyslexic');
    saveReadingFont('default', storage);
    expect(storage.values.has(readingFontStorageKey)).toBe(false);
    expect(readReadingFont(storage)).toBe('default');
  });

  it('falls back to Roboto when the stored value is unknown or storage fails', () => {
    expect(readReadingFont(fakeStorage({ [readingFontStorageKey]: 'comic' }))).toBe('default');
    expect(readReadingFont(brokenStorage())).toBe('default');
    expect(readReadingFont(null)).toBe('default');
    expect(() => {
      saveReadingFont('dyslexic', brokenStorage());
    }).not.toThrow();
  });

  it('marks the document root for OpenDyslexic and clears it for Roboto', async () => {
    await applyReadingFont('dyslexic');
    expect(document.documentElement.dataset['font']).toBe('dyslexic');

    await applyReadingFont('default');
    expect(document.documentElement).not.toHaveAttribute('data-font');
  });

  it('settles once the regular and bold OpenDyslexic faces have loaded', async () => {
    const requested: string[] = [];
    let finish: (value: unknown) => void = () => undefined;
    const loaded = new Promise<unknown>((resolve) => {
      finish = resolve;
    });
    const fonts: FontLoader = {
      load: (font, text) => {
        requested.push(`${font} ${String(text)}`);
        return loaded;
      },
    };
    let settled = false;
    const applied = applyReadingFont('dyslexic', document.documentElement, fonts).then(() => {
      settled = true;
    });

    await vi.waitFor(() => {
      expect(requested).toEqual(['400 1em "OpenDyslexic OG" a', '700 1em "OpenDyslexic OG" a']);
    });
    expect(settled).toBe(false);
    finish([]);
    await applied;
    expect(settled).toBe(true);
  });

  it('stops waiting for the faces after a while, or when one fails', async () => {
    vi.useFakeTimers();
    const stalled = applyReadingFont('dyslexic', document.documentElement, { load: () => new Promise(() => undefined) });
    await vi.advanceTimersByTimeAsync(dyslexicFacesWaitMs);
    await expect(stalled).resolves.toBeUndefined();
    vi.useRealTimers();

    await expect(
      applyReadingFont('dyslexic', document.documentElement, { load: () => Promise.reject(new Error('Network')) }),
    ).resolves.toBeUndefined();
    expect(document.documentElement.dataset['font']).toBe('dyslexic');
  });
});
