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
 * OpenDyslexic's self-hosted faces (`@fontsource/opendyslexic`, OFL-1.1), scaled to Roboto in
 * `src/styles/openDyslexic.css`, loaded the first time it is chosen and never before, so a
 * person who keeps Roboto never downloads it.
 */
function loadDyslexicFont(): Promise<unknown> {
  dyslexicFontLoad ??= import('../styles/openDyslexic.css');
  return dyslexicFontLoad;
}

/** The part of `document.fonts` this module uses, so a test can hand it a fake; jsdom has none. */
export interface FontLoader {
  load: (font: string, text?: string) => Promise<unknown>;
}

/**
 * The longest the first render waits for OpenDyslexic's two faces. Past it the page is drawn in
 * Roboto and swaps when they arrive (`font-display: swap`), so a slow network never holds the
 * page back for long.
 */
export const dyslexicFacesWaitMs = 1500;

// The text the faces are asked for: a letter, since the space is left to Roboto (`unicode-range`)
// and a request for it alone would load no face.
const dyslexicFaces = ['400 1em "OpenDyslexic OG"', '700 1em "OpenDyslexic OG"'];

function documentFonts(): FontLoader | undefined {
  return 'fonts' in document ? document.fonts : undefined;
}

/**
 * Waits for OpenDyslexic's regular and bold faces, at most `dyslexicFacesWaitMs`. Text laid out
 * before they arrive is laid out again in them, and a page drawn in Roboto first would move
 * («Layout stability»). A face that fails to load only means Roboto shows meanwhile.
 */
function dyslexicFacesLoaded(fonts: FontLoader | undefined): Promise<void> {
  if (fonts === undefined) {
    return Promise.resolve();
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, dyslexicFacesWaitMs);
  });
  const faces = Promise.all(dyslexicFaces.map((face) => fonts.load(face, 'a'))).then(
    () => undefined,
    () => undefined,
  );
  return Promise.race([faces, timeout]).finally(() => {
    clearTimeout(timer);
  });
}

/**
 * Applies a reading font to the document: `data-font="dyslexic"` on the root swaps the font
 * tokens (`src/styles/index.css`); Roboto is the root without it. When OpenDyslexic cannot load,
 * the page goes back to Roboto. The promise settles once OpenDyslexic's faces are ready (or
 * after `dyslexicFacesWaitMs`), so `main.tsx` renders the first time in the chosen font.
 */
export function applyReadingFont(
  font: ReadingFont,
  root: HTMLElement = document.documentElement,
  fonts: FontLoader | undefined = documentFonts(),
): Promise<void> {
  if (font === 'default') {
    delete root.dataset['font'];
    return Promise.resolve();
  }
  root.dataset['font'] = 'dyslexic';
  return loadDyslexicFont().then(
    () => dyslexicFacesLoaded(fonts),
    () => {
      dyslexicFontLoad = null;
      delete root.dataset['font'];
    },
  );
}
