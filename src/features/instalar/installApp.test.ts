import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  dismissInstallTile,
  installPlatform,
  installState,
  installTileDismissed,
  installTileStorageKey,
  isInstalledApp,
  openInstallPrompt,
  resetInstallState,
  startInstallPrompt,
  subscribeInstallState,
} from './installApp';

const iPhoneSafari =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';
const androidChrome =
  'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const desktopChrome =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const iPadSafari =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15';

/** A `beforeinstallprompt` as Chrome hands it. */
function promptEvent(prompt: () => Promise<unknown>): Event {
  return Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt });
}

afterEach(() => {
  resetInstallState();
  window.localStorage.clear();
});

describe('installPlatform', () => {
  it.each([
    ['an iPhone', iPhoneSafari, 'ios'],
    ['an iPod', iPhoneSafari.replace('iPhone;', 'iPod touch;'), 'ios'],
    ['an Android phone', androidChrome, 'android'],
    ['a desktop', desktopChrome, null],
    ['an iPad, which says it is a Mac', iPadSafari, null],
  ])('knows %s', (_case, userAgent, platform) => {
    expect(installPlatform(userAgent)).toBe(platform);
  });
});

describe('isInstalledApp', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(window.navigator, 'standalone');
  });

  it('is the installed app when the page shows standalone', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(display-mode: standalone)' }));

    expect(isInstalledApp(window)).toBe(true);
  });

  it("is the installed app on an iPhone that says so with Safari's own flag", () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    Object.defineProperty(window.navigator, 'standalone', { value: true, configurable: true });

    expect(isInstalledApp(window)).toBe(true);
  });

  it('is a browser tab otherwise', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));

    expect(isInstalledApp(window)).toBe(false);
  });
});

describe("Chrome's install prompt", () => {
  it('keeps the prompt, stopping Chrome\'s own bar, and tells who listens', () => {
    const target = new EventTarget();
    const listener = vi.fn();
    const unsubscribe = subscribeInstallState(listener);
    const event = promptEvent(() => Promise.resolve());

    startInstallPrompt(target);
    target.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(installState().prompt).toBe(event);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it('ignores an event with no prompt', () => {
    const target = new EventTarget();
    const event = new Event('beforeinstallprompt', { cancelable: true });

    startInstallPrompt(target);
    target.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(installState().prompt).toBeNull();
  });

  it('drops the prompt once the app is installed', () => {
    const target = new EventTarget();

    startInstallPrompt(target);
    target.dispatchEvent(promptEvent(() => Promise.resolve()));
    target.dispatchEvent(new Event('appinstalled'));

    expect(installState()).toEqual({ prompt: null, installed: true });
  });

  it('opens the prompt once, then has none', async () => {
    const target = new EventTarget();
    const prompt = vi.fn(() => Promise.resolve());

    startInstallPrompt(target);
    target.dispatchEvent(promptEvent(prompt));

    await expect(openInstallPrompt()).resolves.toBe(true);
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(installState().prompt).toBeNull();
    await expect(openInstallPrompt()).resolves.toBe(false);
  });

  it('says it did not open when the prompt fails', async () => {
    const target = new EventTarget();

    startInstallPrompt(target);
    target.dispatchEvent(promptEvent(() => Promise.reject(new Error('already shown'))));

    await expect(openInstallPrompt()).resolves.toBe(false);
  });
});

describe('«Agora não» on this device', () => {
  it('is remembered in localStorage', () => {
    expect(installTileDismissed()).toBe(false);
    dismissInstallTile();

    expect(window.localStorage.getItem(installTileStorageKey)).toBe('1');
    expect(installTileDismissed()).toBe(true);
  });

  it('shows the tile and forgets the choice when the storage fails', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };

    expect(installTileDismissed(broken)).toBe(false);
    expect(() => {
      dismissInstallTile(broken);
    }).not.toThrow();
  });

  it('works with no storage at all', () => {
    const storage = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('private window');
    });

    expect(installTileDismissed()).toBe(false);
    expect(() => {
      dismissInstallTile();
    }).not.toThrow();
    storage.mockRestore();
  });
});
