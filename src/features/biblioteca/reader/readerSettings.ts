import { isRecord } from '../../../lib/json';
import { readReadingFont } from '../../../lib/readingFont';

/**
 * The Foco reader's settings (the canvas approved on 2026-12-28, «Ajustes de leitura»): the
 * page's theme, the font, the text size, the space between lines, the column's width and, since
 * 2026-12-29, whether the chapter scrolls or turns as pages («Leitura»). They
 * are kept on this device only, in `localStorage`, behind `try`/`catch`: a failure to read or
 * write them falls back to the defaults and never breaks the page. With no choice saved, the
 * font follows the reading font of the account menu, so OpenDyslexic stays OpenDyslexic.
 */
export const readerThemes = ['escuro', 'papel', 'sepia'] as const;
export const readerFonts = ['roboto', 'literata', 'dyslexic'] as const;
export const readerSpacings = ['justo', 'normal', 'folgado'] as const;
export const readerWidths = ['estreita', 'media', 'larga'] as const;
/** How a chapter is read: scrolled as one long page, or turned as pages (approved 2026-12-29). */
export const readerLayouts = ['rolando', 'paginas'] as const;

export type ReaderTheme = (typeof readerThemes)[number];
export type ReaderFont = (typeof readerFonts)[number];
export type ReaderSpacing = (typeof readerSpacings)[number];
export type ReaderWidth = (typeof readerWidths)[number];
export type ReaderLayout = (typeof readerLayouts)[number];

/** The text sizes, in px, from the smallest; `size` is an index into them. */
export const readerSizes = [16, 18, 20, 22, 24] as const;

export interface ReaderSettings {
  readonly theme: ReaderTheme;
  readonly font: ReaderFont;
  readonly size: number;
  readonly spacing: ReaderSpacing;
  readonly width: ReaderWidth;
  readonly layout: ReaderLayout;
}

export const readerSettingsStorageKey = 'oglab.reader';

/** The part of `Storage` this module uses, so a test can hand it a fake. */
interface SettingsStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

function deviceStorage(): SettingsStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function defaultReaderSettings(): ReaderSettings {
  return { theme: 'escuro', font: readReadingFont() === 'dyslexic' ? 'dyslexic' : 'roboto', size: 1, spacing: 'normal', width: 'media', layout: 'rolando' };
}

function pick<T extends string>(values: readonly T[], value: unknown, fallback: T): T {
  return values.find((candidate) => candidate === value) ?? fallback;
}

function savedRecord(storage: SettingsStorage | null): Readonly<Record<string, unknown>> | null {
  try {
    const saved: unknown = JSON.parse(storage?.getItem(readerSettingsStorageKey) ?? 'null');

    return isRecord(saved) ? saved : null;
  } catch {
    return null;
  }
}

/** The saved settings, each one that is missing or unknown replaced by its default. */
export function readReaderSettings(storage: SettingsStorage | null = deviceStorage()): ReaderSettings {
  const defaults = defaultReaderSettings();
  const record = savedRecord(storage);

  if (record === null) {
    return defaults;
  }

  const size = record['size'];

  return {
    theme: pick(readerThemes, record['theme'], defaults.theme),
    font: pick(readerFonts, record['font'], defaults.font),
    size: typeof size === 'number' && Number.isInteger(size) && size >= 0 && size < readerSizes.length ? size : defaults.size,
    spacing: pick(readerSpacings, record['spacing'], defaults.spacing),
    width: pick(readerWidths, record['width'], defaults.width),
    layout: pick(readerLayouts, record['layout'], defaults.layout),
  };
}

/** Keeps the settings on this device; a failed write is ignored (they still apply to this page). */
export function saveReaderSettings(settings: ReaderSettings, storage: SettingsStorage | null = deviceStorage()): void {
  try {
    storage?.setItem(readerSettingsStorageKey, JSON.stringify(settings));
  } catch {
    // Not remembered, nothing more.
  }
}

let literataLoad: Promise<unknown> | null = null;
let dyslexicLoad: Promise<unknown> | null = null;

/**
 * Literata (`@fontsource-variable/literata`, OFL-1.1) and OpenDyslexic are self-hosted and
 * load the first time the reader asks for them, never before. A failure only leaves Roboto.
 */
export function loadReaderFont(font: ReaderFont): Promise<unknown> {
  if (font === 'literata') {
    literataLoad ??= Promise.all([import('@fontsource-variable/literata/wght.css'), import('@fontsource-variable/literata/wght-italic.css')]).catch(
      () => undefined,
    );
    return literataLoad;
  }
  if (font === 'dyslexic') {
    dyslexicLoad ??= import('../../../styles/openDyslexic.css').catch(() => undefined);
    return dyslexicLoad;
  }
  return Promise.resolve();
}
