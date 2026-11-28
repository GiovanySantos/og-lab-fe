/**
 * The Meeting SDK's keys. 6.10.5 writes `WEB_CLIENT_*` keys, `WEB_CLIENT_TK` among them with
 * `tk` in plain text, and also `WEB-CLIENT…` keys such as `WEB-CLIENT_MTK` and
 * `WEB-CLIENT-MEETING-TOKENS`, so both spellings go.
 */
const sdkKeyPattern = /^WEB[-_]CLIENT[-_]/;

export function isSdkKey(key: string): boolean {
  return sdkKeyPattern.test(key);
}

/** The room origin's two storages; reading either can throw when the browser blocks it. */
export type StorageWindow = Pick<Window, 'localStorage' | 'sessionStorage'>;

/**
 * Removes every SDK key from both storages of the room's origin (spec A12, M3), before
 * `init` and after leaving. A storage the browser blocks holds nothing to remove.
 */
export function clearSdkStorage(win: StorageWindow): void {
  for (const storage of [readStorage(() => win.localStorage), readStorage(() => win.sessionStorage)]) {
    if (storage === null) {
      continue;
    }

    const keys: string[] = [];

    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);

      if (key !== null && isSdkKey(key)) {
        keys.push(key);
      }
    }
    for (const key of keys) {
      storage.removeItem(key);
    }
  }
}

function readStorage(read: () => Storage): Storage | null {
  try {
    return read();
  } catch {
    return null;
  }
}
