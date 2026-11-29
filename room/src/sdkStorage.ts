/**
 * The Meeting SDK's keys. 6.10.5 writes `WEB_CLIENT_*` keys, `WEB_CLIENT_TK` among them with
 * `tk` in plain text, and also `WEB-CLIENT…` keys such as `WEB-CLIENT_MTK` and
 * `WEB-CLIENT-MEETING-TOKENS`, so both spellings go. T9 found more after Client View, none
 * holding a secret (L2): keys named in base64, `easy-<meeting number>` and
 * `easy-local-storage` (`ZWFzeS…`, the SDK's own cache) and `__storage_probe__`
 * (`X19zdG9yYWdlX3Byb2JlX18`), and the plain `showLogin` and `userSettingColorMode`.
 */
const sdkKeyPattern = new RegExp(
  [
    '^WEB[-_]CLIENT[-_]',
    // base64 of `easy-`: the next character's top bits make the third base64 digit 0 to 3.
    '^ZWFzeS[0-3]',
    '^X19zdG9yYWdlX3Byb2JlX18',
    '^(?:showLogin|userSettingColorMode)$',
  ].join('|'),
);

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
