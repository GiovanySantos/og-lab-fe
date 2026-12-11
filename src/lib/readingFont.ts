/**
 * The reading font a person chooses in the account menu (decisions, 2026-12-11): Roboto, the
 * app's font, or OpenDyslexic. The choice is kept on this device only, in `localStorage`: no
 * profile field holds it yet. Any failure to read or write it (a private window, blocked
 * storage) falls back to Roboto and never breaks the page.
 */
export type ReadingFont = 'default' | 'dyslexic';

export const readingFontStorageKey = 'oglab.readingFont';

/** The part of `Storage` this module uses, so a test can hand it a fake. */
interface FontStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

function deviceStorage(): FontStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** The stored choice, or Roboto when there is none or it cannot be read. */
export function readReadingFont(storage: FontStorage | null = deviceStorage()): ReadingFont {
  try {
    return storage?.getItem(readingFontStorageKey) === 'dyslexic' ? 'dyslexic' : 'default';
  } catch {
    return 'default';
  }
}

/** Keeps the choice on this device; Roboto is kept as no entry. A failed write is ignored. */
export function saveReadingFont(font: ReadingFont, storage: FontStorage | null = deviceStorage()): void {
  try {
    if (font === 'dyslexic') {
      storage?.setItem(readingFontStorageKey, 'dyslexic');
    } else {
      storage?.removeItem(readingFontStorageKey);
    }
  } catch {
    // The choice still applies to this page; it is only not remembered.
  }
}

let dyslexicFontLoad: Promise<unknown> | null = null;

/**
 * OpenDyslexic's self-hosted faces (`@fontsource/opendyslexic`, OFL-1.1), loaded the first time
 * it is chosen and never before, so a person who keeps Roboto never downloads it.
 */
function loadDyslexicFont(): Promise<unknown> {
  dyslexicFontLoad ??= Promise.all([import('@fontsource/opendyslexic/400.css'), import('@fontsource/opendyslexic/700.css')]);
  return dyslexicFontLoad;
}

/**
 * Applies a reading font to the document: `data-font="dyslexic"` on the root swaps the font
 * tokens (`src/styles/index.css`); Roboto is the root without it. When OpenDyslexic cannot load,
 * the page goes back to Roboto.
 */
export function applyReadingFont(font: ReadingFont, root: HTMLElement = document.documentElement): Promise<void> {
  if (font === 'default') {
    delete root.dataset['font'];
    return Promise.resolve();
  }
  root.dataset['font'] = 'dyslexic';
  return loadDyslexicFont().then(
    () => undefined,
    () => {
      dyslexicFontLoad = null;
      delete root.dataset['font'];
    },
  );
}
