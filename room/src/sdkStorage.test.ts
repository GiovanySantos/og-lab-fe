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
      storage.setItem('ZWFzeS04NDUxMjM3OTA2MQ', btoa('{"WEB_CLIENT_IV_STATE":{}}'));
      storage.setItem('ZWFzeS1sb2NhbC1zdG9yYWdl', 'e30');
      storage.setItem('X19zdG9yYWdlX3Byb2JlX18=', '_');
      storage.setItem('showLogin', '');
      storage.setItem('userSettingColorMode', 'default');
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

/** Base64 without padding, as 6.10.5 names its `easy-` caches. */
function sdkName(text: string): string {
  return btoa(text).replace(/=+$/, '');
}

describe('isSdkKey', () => {
  it.each([['WEB_CLIENT_TK'], ['WEB_CLIENT_ZSK'], ['WEB-CLIENT_ZAK'], ['WEB-CLIENT-TRACKING-IDS']])(
    'matches %s',
    (key) => {
      expect(isSdkKey(key)).toBe(true);
    },
  );

  // What T9 found on the room's origin after Client View closed (L2).
  it.each([
    ['ZWFzeS1sb2NhbC1zdG9yYWdl'],
    ['ZWFzeS04NDUxMjM3OTA2MQ'],
    ['X19zdG9yYWdlX3Byb2JlX18='],
    ['showLogin'],
    ['userSettingColorMode'],
  ])('matches %s, which T9 found after Client View', (key) => {
    expect(isSdkKey(key)).toBe(true);
  });

  it.each([['easy-local-storage'], ['easy-84512379061'], ['easy-987654321012'], ['easy-x'], ['easy-~']])(
    'matches the base64 name of %s',
    (name) => {
      expect(isSdkKey(sdkName(name))).toBe(true);
    },
  );

  it.each([
    ['WEB_SDK_COMPONENT_VIEW_MAXIMUM_VIDEOS'],
    ['isFirstVisit'],
    ['web_client_tk'],
    ['XWEB_CLIENT_TK'],
    ['oglab-room-ended'],
    [sdkName('easy')],
    ['xshowLogin'],
    ['showLoginX'],
  ])('leaves %s alone', (key) => {
    expect(isSdkKey(key)).toBe(false);
  });
});
