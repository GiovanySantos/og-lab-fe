import { afterEach, describe, expect, it } from 'vitest';

import { clearSdkStorage, isSdkKey } from './sdkStorage';

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

function keysOf(storage: Storage): string[] {
  return Array.from({ length: storage.length }, (_, index) => storage.key(index) ?? '');
}

describe('clearSdkStorage', () => {
  it('removes every SDK key from both storages and keeps everything else', () => {
    for (const storage of [localStorage, sessionStorage]) {
      storage.setItem('WEB_CLIENT_TK', btoa('fake-registrant-token'));
      storage.setItem('WEB_CLIENT_USER_EMAIL', btoa('aluna@alunos.oglab.invalid'));
      storage.setItem('WEB-CLIENT_MTK', 'fake-meeting-token');
      storage.setItem('WEB-CLIENT-MEETING-TOKENS', '[]');
      storage.setItem('isFirstVisit', 'false');
    }

    clearSdkStorage(window);

    for (const storage of [localStorage, sessionStorage]) {
      expect(keysOf(storage)).toEqual(['isFirstVisit']);
    }
  });

  it('clears the storage it can reach when the other one is blocked', () => {
    sessionStorage.setItem('WEB_CLIENT_TK', 'x');

    clearSdkStorage({
      get localStorage(): Storage {
        throw new DOMException('Storage is blocked.', 'SecurityError');
      },
      sessionStorage,
    });

    expect(sessionStorage.getItem('WEB_CLIENT_TK')).toBeNull();
  });
});

describe('isSdkKey', () => {
  it.each([['WEB_CLIENT_TK'], ['WEB_CLIENT_ZSK'], ['WEB-CLIENT_ZAK'], ['WEB-CLIENT-TRACKING-IDS']])(
    'matches %s',
    (key) => {
      expect(isSdkKey(key)).toBe(true);
    },
  );

  it.each([['WEB_SDK_COMPONENT_VIEW_MAXIMUM_VIDEOS'], ['isFirstVisit'], ['web_client_tk'], ['XWEB_CLIENT_TK']])(
    'leaves %s alone',
    (key) => {
      expect(isSdkKey(key)).toBe(false);
    },
  );
});
