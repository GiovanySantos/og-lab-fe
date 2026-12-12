import { requestJson } from './http';

/**
 * The browser errors the members' app reports to og-lab-be (`contracts/telemetry/v1/`; owner,
 * 2026-12-12: «Dados», the plan's decision 2). A report names nobody: the error's class, the
 * app bundle's own frames and the page's route template, never a message, a URL, a query string
 * or anything a person typed. It goes to og-lab-be alone, as every request of the app.
 */
export interface ClientErrorReport {
  readonly kind: 'error' | 'rejection';
  readonly errorClass: string;
  readonly frames: string;
  readonly page: string;
}

/** The most reports one page load sends; the same report is never sent twice. */
export const maxReportsPerPage = 5;

const maxFrames = 5;
const maxFramesLength = 400;

/** Chrome's `    at fn (url:line:col)` or `    at url:line:col`; Firefox's and Safari's `fn@url:line:col`. */
const chromeFrame = /^\s*at (?:(.+?) \()?(.+?):(\d+):\d+\)?$/;
const geckoFrame = /^(.*?)@(.+?):(\d+):\d+$/;

function clean(text: string): string {
  return text.replace(/[^\w.$<>-]/g, '');
}

/**
 * The frames of `stack` in the app's own bundle (`<origin>/assets/…`): function name, file name
 * and line, innermost first, at most five, joined by ` < `. Frames of the browser, of extensions
 * or of another origin are dropped, and so is the message on the first line.
 */
export function ownFrames(stack: string | undefined, origin: string): string {
  const assets = `${origin}/assets/`;
  const frames: string[] = [];

  for (const line of (stack ?? '').split('\n')) {
    const match = chromeFrame.exec(line) ?? geckoFrame.exec(line.trim());
    const url = match?.[2];

    if (match === null || url === undefined || !url.startsWith(assets)) {
      continue;
    }

    const file = clean(url.slice(assets.length).replace(/[?#].*$/, ''));
    const name = clean((match[1] ?? '').replace(/^(async|new) /, ''));
    frames.push(`${name === '' ? '' : `${name}@`}${file}:${match[3] ?? ''}`);

    if (frames.length === maxFrames) {
      break;
    }
  }

  return frames.join(' < ').slice(0, maxFramesLength);
}

/**
 * The page as a route template: every segment that is not a plain word (an id, a nickname, a
 * percent-escape) becomes `:id`, so no value a person chose or typed leaves the browser.
 */
export function pageTemplate(pathname: string): string {
  const segments = pathname
    .split('/')
    .filter((segment) => segment !== '')
    .map((segment) => (/^[a-z][a-z-]{0,39}$/.test(segment) ? segment : ':id'));

  return `/${segments.join('/')}`.slice(0, 120);
}

/** The class name of what was thrown: `NonError` for a value that is not an Error. */
function errorClassOf(reason: unknown): string {
  if (!(reason instanceof Error)) {
    return 'NonError';
  }

  const name = reason.constructor.name;
  return /^[A-Za-z_$][\w$.]{0,79}$/.test(name) ? name : 'Error';
}

export function reportOf(kind: ClientErrorReport['kind'], reason: unknown, origin: string, pathname: string): ClientErrorReport {
  return {
    kind,
    errorClass: errorClassOf(reason),
    frames: reason instanceof Error ? ownFrames(reason.stack, origin) : '',
    page: pageTemplate(pathname),
  };
}

/** Sends one report; a failure, the lack of a session included, is dropped. */
export async function sendClientError(report: ClientErrorReport): Promise<void> {
  await requestJson('POST', '/telemetry/client-errors', {
    body: report,
    parse: () => null,
    signal: new AbortController().signal,
  });
}

/** What the reporter reads of an `error` or an `unhandledrejection` event. */
export interface ErrorSignal {
  readonly error?: unknown;
  readonly reason?: unknown;
}

export type ErrorListener = (event: ErrorSignal) => void;

/** The part of `window` the reporter listens on. */
export interface ErrorWindow {
  readonly location: { readonly origin: string; readonly pathname: string };
  readonly addEventListener: (type: 'error' | 'unhandledrejection', listener: ErrorListener) => void;
  readonly removeEventListener: (type: 'error' | 'unhandledrejection', listener: ErrorListener) => void;
}

/**
 * Listens for uncaught errors and unhandled rejections and sends each new report, at most
 * `maxReportsPerPage` per page load; a failed send is dropped and never reported in turn.
 * Returns the function that stops listening.
 */
export function startErrorReporting(target: ErrorWindow, send: (report: ClientErrorReport) => Promise<void> = sendClientError) {
  const sent = new Set<string>();

  const report = (kind: ClientErrorReport['kind'], reason: unknown) => {
    const next = reportOf(kind, reason, target.location.origin, target.location.pathname);
    const key = JSON.stringify(next);

    if (sent.size >= maxReportsPerPage || sent.has(key)) {
      return;
    }
    sent.add(key);
    send(next).catch(() => undefined);
  };
  const onError: ErrorListener = (event) => {
    report('error', event.error);
  };
  const onRejection: ErrorListener = (event) => {
    report('rejection', event.reason);
  };

  target.addEventListener('error', onError);
  target.addEventListener('unhandledrejection', onRejection);
  return () => {
    target.removeEventListener('error', onError);
    target.removeEventListener('unhandledrejection', onRejection);
  };
}
