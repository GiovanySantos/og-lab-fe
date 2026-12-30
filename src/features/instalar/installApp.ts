/**
 * Installing OGLAB on a phone (docs/decisions/2026-12-30-install-button.md): the app is a web
 * app (public/manifest.webmanifest), and this module knows the phone, whether the app is already
 * open as the installed one, and Chrome's install prompt, kept so one tap opens it later.
 *
 * Only phones get the offer: an iPhone, where Safari has no install prompt a page can open, so
 * the steps are shown, and Android, where Chrome hands the page its prompt (`beforeinstallprompt`)
 * and a tap opens it; a browser that does not hand it shows the steps too. The desktop never does.
 */
export type InstallPlatform = 'ios' | 'android';

/** The phone, by its user agent: an iPhone or iPod, or Android; anything else gets no offer. */
export function installPlatform(userAgent: string): InstallPlatform | null {
  if (/\b(?:iPhone|iPod)\b/.test(userAgent)) {
    return 'ios';
  }
  return /\bAndroid\b/.test(userAgent) ? 'android' : null;
}

/** Whether the page runs as the installed app: standalone (Chrome, Safari) or Safari's own flag. */
export function isInstalledApp(target: Pick<Window, 'matchMedia' | 'navigator'>): boolean {
  const { navigator } = target;

  return (
    target.matchMedia('(display-mode: standalone)').matches || ('standalone' in navigator && navigator.standalone === true)
  );
}

/** Chrome's `beforeinstallprompt` event: `prompt()` opens the install dialog, once. */
export interface InstallPromptEvent extends Event {
  prompt: () => Promise<unknown>;
}

function isInstallPromptEvent(event: Event): event is InstallPromptEvent {
  return 'prompt' in event && typeof event.prompt === 'function';
}

export interface InstallState {
  /** Chrome's prompt, kept until it is used or the app is installed. */
  readonly prompt: InstallPromptEvent | null;
  /** The app was installed from this page (`appinstalled`). */
  readonly installed: boolean;
}

let state: InstallState = { prompt: null, installed: false };
const listeners = new Set<() => void>();

function setState(next: InstallState): void {
  state = next;
  for (const listener of listeners) {
    listener();
  }
}

export function installState(): InstallState {
  return state;
}

export function subscribeInstallState(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Started by `src/main.tsx` before the app renders, since Chrome may hand the prompt as the page
 * loads. Keeping it (`preventDefault`) stops Chrome's own bar at the bottom: the page offers it.
 */
export function startInstallPrompt(target: Pick<Window, 'addEventListener'>): void {
  target.addEventListener('beforeinstallprompt', (event) => {
    if (isInstallPromptEvent(event)) {
      event.preventDefault();
      setState({ ...state, prompt: event });
    }
  });
  target.addEventListener('appinstalled', () => {
    setState({ prompt: null, installed: true });
  });
}

/**
 * Opens Chrome's prompt, if there is one: `true` when it opened. A prompt opens only once, so it
 * is dropped either way; Chrome hands a new one if the person says no and comes back later.
 */
export async function openInstallPrompt(): Promise<boolean> {
  const { prompt } = state;

  if (prompt === null) {
    return false;
  }
  setState({ ...state, prompt: null });
  try {
    await prompt.prompt();
    return true;
  } catch {
    return false;
  }
}

/** For the tests: back to a page that got no prompt. */
export function resetInstallState(): void {
  setState({ prompt: null, installed: false });
}

export const installTileStorageKey = 'oglab.installTileDismissed';

/** The part of `Storage` read and written here, so a test can hand it a fake. */
interface DismissStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

function deviceStorage(): DismissStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Whether «Agora não» hid the tile of «Início» on this device; unreadable storage shows it. */
export function installTileDismissed(storage: DismissStorage | null = deviceStorage()): boolean {
  try {
    return storage?.getItem(installTileStorageKey) === '1';
  } catch {
    return false;
  }
}

/** Remembers «Agora não» on this device; a failed write only forgets it. */
export function dismissInstallTile(storage: DismissStorage | null = deviceStorage()): void {
  try {
    storage?.setItem(installTileStorageKey, '1');
  } catch {
    // The tile still hides on this page.
  }
}
