import { pageTemplate } from '../../lib/clientErrors';

/**
 * The closed beta's «caixa-preta» (docs/specs/beta.md): the last steps in the app, read only when a
 * tester sends a report. `main.tsx` starts it before the app, so it keeps recording when the app's
 * own code fails, and it keeps its steps in `sessionStorage`, so a page reloaded after a freeze
 * still has the steps before it. It never keeps what a person typed, a request or response body,
 * a query string, a cookie, a header but `x-request-id`, a token or a password.
 */
export const journalKinds = ['page', 'tap', 'request', 'error', 'notice', 'network', 'visibility'] as const;

export type JournalKind = (typeof journalKinds)[number];

export interface JournalEntry {
  /** Milliseconds since the Unix epoch. */
  readonly time: number;
  readonly kind: JournalKind;
  readonly text: string;
  /** A failed request, an error or a failure notice on screen. */
  readonly bad: boolean;
}

/** The most steps kept (contracts/beta/v1/). */
export const journalLimit = 80;
/** A step older than a day is dropped: beta v1 takes a day of steps at most. */
export const journalSpanMs = 86_400_000;
export const journalStorageKey = 'oglab.beta.journal';
const maxText = 200;

let entries: JournalEntry[] = [];
let storage: Pick<Storage, 'getItem' | 'setItem'> | null = null;
let now: () => number = () => Date.now();

/** Collapses white space and cuts to `max` code points, with «…» when cut. */
export function clip(text: string, max: number = maxText): string {
  const points = Array.from(
    text
      .replace(/\p{Cc}/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  );
  return points.length > max ? `${points.slice(0, max - 1).join('')}…` : points.join('');
}

function isEntry(value: unknown): value is JournalEntry {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  if (!('time' in value) || !('kind' in value) || !('text' in value) || !('bad' in value)) {
    return false;
  }
  const { time, kind, text, bad } = value;
  return (
    typeof time === 'number' &&
    journalKinds.some((option) => option === kind) &&
    typeof text === 'string' &&
    typeof bad === 'boolean'
  );
}

function save(): void {
  try {
    storage?.setItem(journalStorageKey, JSON.stringify(entries));
  } catch {
    // A full or blocked storage only loses the steps after a reload.
  }
}

const emailPattern = /[^\s@<>()"',;:]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;

/** Any e-mail address in a step's text, a member's row in «Gestão» for one, becomes «[e-mail]». */
export function redact(text: string): string {
  return text.replace(emailPattern, '[e-mail]');
}

/** Adds a step, keeping the newest `journalLimit` of the last day. */
export function note(kind: JournalKind, text: string, bad = false): void {
  const time = now();
  entries = [...entries, { time, kind, text: clip(redact(text)), bad }]
    .filter((entry) => time - entry.time <= journalSpanMs)
    .slice(-journalLimit);
  save();
}

export function journalEntries(): readonly JournalEntry[] {
  return entries;
}

/** A path with every segment that is not a plain word as `:id`, and no query string. */
export const templateOf = pageTemplate;

/** The accessible name of a tapped control, never a field's value. */
function nameOf(element: Element): string {
  return clip(element.getAttribute('aria-label') ?? element.textContent, 60);
}

/** The window as the journal reads it; `window` in the app, a stand-in in the tests. */
export interface JournalWindow {
  readonly location: Pick<Location, 'pathname' | 'origin'>;
  readonly document: Document;
  readonly sessionStorage: Pick<Storage, 'getItem' | 'setItem'>;
  addEventListener(type: string, listener: (event: Event) => void): void;
  setInterval(handler: () => void, ms: number): unknown;
  setTimeout(handler: () => void, ms: number): unknown;
  fetch: typeof fetch;
}

/** Restores the steps kept by this tab, then forgets the state of an earlier start (tests). */
export function resetJournal(target: Pick<JournalWindow, 'sessionStorage'> | null, clock: () => number = () => Date.now()): void {
  now = clock;
  storage = null;
  entries = [];
  try {
    storage = target?.sessionStorage ?? null;
    const kept: unknown = JSON.parse(storage?.getItem(journalStorageKey) ?? '[]');
    entries = Array.isArray(kept) ? kept.filter(isEntry).slice(-journalLimit) : [];
  } catch {
    entries = [];
  }
}

/** The request line of beta v1: `GET /diaries → 503 em 28 ms (id)`. */
export function requestLine(method: string, path: string, status: number, ms: number, requestId: string | null): string {
  return `${method} ${path} → ${String(status)} em ${String(ms)} ms${requestId === null ? '' : ` (${requestId})`}`;
}

/**
 * Starts recording on `target`: the page's path, taps on controls, uncaught errors, the network
 * going and coming back, leaving and coming back to the app, the alerts and dialogs' titles the
 * app shows, and every `fetch` with its method, path template, status, time and request id.
 * The report's own controls (`data-beta-reporter`) and its request are left out.
 */
export function startJournal(target: JournalWindow, clock: () => number = () => Date.now()): void {
  resetJournal(target, clock);
  const { document } = target;

  let lastPath = '';
  const notePage = () => {
    const path = target.location.pathname;
    if (path !== lastPath) {
      lastPath = path;
      note('page', templateOf(path));
    }
  };
  notePage();
  // React Router moves with the History API, which fires no event; a short poll sees every move.
  target.setInterval(notePage, 500);

  document.addEventListener(
    'click',
    (event) => {
      const control =
        event.target instanceof Element
          ? event.target.closest('button, a, [role="tab"], [role="menuitem"], [role="option"], summary')
          : null;
      if (control !== null && control.closest('[data-beta-reporter]') === null) {
        note('tap', nameOf(control));
      }
    },
    { capture: true },
  );

  target.addEventListener('error', (event: Event) => {
    const error: unknown = 'error' in event ? event.error : undefined;
    note('error', error instanceof Error ? `${error.name}: ${error.message}` : 'Error: erro sem detalhes', true);
  });
  target.addEventListener('unhandledrejection', (event: Event) => {
    const reason: unknown = 'reason' in event ? event.reason : undefined;
    note('error', reason instanceof Error ? `${reason.name}: ${reason.message} (promessa)` : 'NonError: promessa rejeitada', true);
  });
  // A reload or a navigation away cancels every request in flight, and the browser rejects each
  // one as if the network had failed. Those are not failures: from `beforeunload` until the page
  // is gone, or a second later if something kept it, a request with no answer is left out.
  let leaving = false;
  target.addEventListener('beforeunload', () => {
    leaving = true;
    target.setTimeout(() => {
      leaving = false;
    }, 1000);
  });
  target.addEventListener('online', () => {
    note('network', 'voltou a ficar on-line');
  });
  target.addEventListener('offline', () => {
    note('network', 'ficou off-line', true);
  });
  document.addEventListener('visibilitychange', () => {
    note('visibility', document.visibilityState === 'visible' ? 'voltou para o app' : 'saiu do app');
  });

  // What the person saw: the alerts' texts and the dialogs' titles, each once.
  const seen = new WeakMap<Element, string>();
  new MutationObserver(() => {
    for (const element of document.querySelectorAll('[role="alert"], dialog[open] > h2')) {
      const text = clip(element.textContent, 160);
      if (text !== '' && seen.get(element) !== text && element.closest('[data-beta-reporter]') === null) {
        seen.set(element, text);
        note('notice', element.matches('[role="alert"]') ? text : `janela «${text}»`, element.matches('[role="alert"]'));
      }
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });

  const originalFetch = target.fetch.bind(target);
  target.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const started = clock();
    const url = new URL(input instanceof Request ? input.url : String(input), target.location.origin);
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const own = url.origin === target.location.origin;
    const path = own ? templateOf(url.pathname) : url.host;

    if (own && url.pathname.startsWith('/beta/')) {
      return originalFetch(input, init);
    }
    try {
      const response = await originalFetch(input, init);
      note('request', requestLine(method, path, response.status, clock() - started, response.headers.get('x-request-id')), response.status >= 400);
      return response;
    } catch (error) {
      const name = typeof error === 'object' && error !== null && 'name' in error && typeof error.name === 'string' ? error.name : 'Error';
      // An AbortError is the app giving up on a request (a query no screen needs any more): not a
      // failure either.
      if (name !== 'AbortError' && !leaving) {
        note('request', `${method} ${path} → sem resposta (${name})`, true);
      }
      throw error;
    }
  };
}
