import { setPasswordPath } from '../src/features/auth/authPaths.ts';
import { robotsDirective } from './crawlers.ts';
import { findSecrets } from './publicEnv.ts';

/**
 * The static audit of the built app and room (spec criterion 37, Q4 (a)): what a strict CSP
 * would block, or what must never ship, read from the files themselves. Each function returns
 * the problems found, by file name, never quoting the file's text.
 */

/** A source that leaves the page's own origin: a scheme or a protocol-relative URL. */
function isExternal(url: string): boolean {
  return /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(url.trim());
}

function attribute(tag: string, name: string): string | null {
  const match = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag);
  return match === null ? null : (match[1] ?? match[2] ?? match[3] ?? '');
}

/**
 * No inline script, inline style, event-handler attribute or `javascript:` URL, and every
 * script and stylesheet from the same origin.
 */
export function auditHtml(fileName: string, html: string): string[] {
  const problems: string[] = [];

  for (const [, openTag = '', content = ''] of html.matchAll(/(<script\b[^>]*>)([\s\S]*?)<\/script>/gi)) {
    const src = attribute(openTag, 'src');

    if (src === null || content.trim() !== '') {
      problems.push(`${fileName}: an inline script`);
    } else if (isExternal(src)) {
      problems.push(`${fileName}: a script from another origin`);
    }
  }
  if (/<style\b/i.test(html)) {
    problems.push(`${fileName}: an inline <style>`);
  }
  for (const [tag] of html.matchAll(/<[a-z][^>]*>/gi)) {
    if (/\sstyle\s*=/i.test(tag)) {
      problems.push(`${fileName}: a style attribute`);
    }
    if (/\son[a-z]+\s*=/i.test(tag)) {
      problems.push(`${fileName}: an event-handler attribute`);
    }
    if (/^<link\b/i.test(tag) && /\brel\s*=\s*["']?(?:stylesheet|modulepreload|preload)\b/i.test(tag)) {
      const href = attribute(tag, 'href');

      if (href !== null && isExternal(href)) {
        problems.push(`${fileName}: a stylesheet or preload from another origin`);
      }
    }
  }
  if (/javascript:/i.test(html)) {
    problems.push(`${fileName}: a javascript: URL`);
  }
  return problems;
}

/** No font inlined as a `data:` URL, which `font-src 'self'` refuses. */
export function auditCss(fileName: string, css: string): string[] {
  return /url\(\s*["']?data:(?:font\/|application\/(?:x-)?font)/i.test(css) ? [`${fileName}: a data: font`] : [];
}

/** No `eval(` or `new Function(` in the app's own chunks, which `script-src 'self'` refuses. */
export function auditAppChunk(fileName: string, code: string): string[] {
  const problems: string[] = [];

  if (/(?<![\w$.])eval\s*\(/.test(code)) {
    problems.push(`${fileName}: eval(`);
  }
  if (/\bnew\s+Function\s*\(/.test(code)) {
    problems.push(`${fileName}: new Function(`);
  }
  return problems;
}

/** Text that must never ship: Supabase keys of any kind and JWT-shaped strings. */
export function auditSecrets(fileName: string, text: string): string[] {
  return findSecrets(text).map((found) => `${fileName}: ${found}`);
}

/** The `robots.txt` group that bars every crawler from everything. */
const disallowAll = /^User-agent: \*\r?\nDisallow: \/\r?$/m;

/**
 * Nothing may be indexed or read by an AI crawler (config/crawlers.ts): every page carries
 * `<meta name="robots">` with the directive, and the folder serves a `robots.txt` that
 * disallows everything to every crawler.
 */
export function auditCrawlers(label: string, files: readonly BuiltFile[]): string[] {
  const meta = new RegExp(`<meta\\s+name="robots"\\s+content="${robotsDirective}"`);
  const problems = files
    .filter(({ fileName, text }) => fileName.endsWith('.html') && !meta.test(text))
    .map(({ fileName }) => `${label}/${fileName}: no <meta name="robots"> with "${robotsDirective}"`);
  const robots = files.find(({ fileName }) => fileName === 'robots.txt');

  if (robots === undefined) {
    problems.push(`${label}: no robots.txt`);
  } else if (!disallowAll.test(robots.text)) {
    problems.push(`${label}/robots.txt: does not disallow everything to every crawler`);
  }
  return problems;
}

/** The headers of a `_headers` file's `/*` block, by name. */
function everyResponseHeaders(text: string): Map<string, string> {
  return blockHeaders(text, '/*');
}

/** The headers of a `_headers` file's block for `path`, by name. */
function blockHeaders(text: string, path: string): Map<string, string> {
  const headers = new Map<string, string>();
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim() === path);

  for (const line of start === -1 ? [] : lines.slice(start + 1)) {
    const match = /^\s+([A-Za-z-]+):\s*(.*?)\s*$/.exec(line);
    if (match === null) {
      break;
    }
    headers.set(match[1] ?? '', match[2] ?? '');
  }
  return headers;
}

/** What both `_headers` files must send on every response, whatever else differs. */
function auditSharedHeaders(name: string, headers: ReadonlyMap<string, string>): string[] {
  const problems: string[] = [];
  const expected: readonly (readonly [string, string])[] = [
    ['X-Robots-Tag', robotsDirective],
    ['X-Content-Type-Options', 'nosniff'],
    ['Cross-Origin-Opener-Policy', 'same-origin'],
    ['Cross-Origin-Resource-Policy', 'same-origin'],
  ];

  for (const [header, value] of expected) {
    if (headers.get(header) !== value) {
      problems.push(`${name}: no ${header} with "${value}"`);
    }
  }
  if (!headers.has('Permissions-Policy')) {
    problems.push(`${name}: no Permissions-Policy`);
  }
  if (headers.has('Cross-Origin-Embedder-Policy')) {
    problems.push(`${name}: a Cross-Origin-Embedder-Policy, which the room and Zoom do not opt in to`);
  }
  return problems;
}

/** Every powerful feature the app's Permissions-Policy turns off (config/baseHeaders.ts). */
const appDeniedFeatures = ['camera', 'microphone', 'geolocation', 'display-capture', 'payment', 'usb'];

/**
 * The headers hosting sends (Cloudflare reads `_headers` from the assets directory, written by
 * the build from config/securityHeaders.ts): the file must exist and its `/*` block carry the
 * crawler directive as `X-Robots-Tag`, the isolation headers, a Permissions-Policy that turns
 * the powerful features off, no referrer, and a Content-Security-Policy that frames nothing
 * into the app and enforces Trusted Types; and `/definir-senha`, whose address carries an
 * e-mailed token, must never be cached.
 */
export function auditHostingHeaders(label: string, files: readonly BuiltFile[]): string[] {
  const file = files.find(({ fileName }) => fileName === '_headers');

  if (file === undefined) {
    return [`${label}: no _headers`];
  }

  const name = `${label}/_headers`;
  const headers = everyResponseHeaders(file.text);
  const csp = headers.get('Content-Security-Policy') ?? '';
  const permissions = (headers.get('Permissions-Policy') ?? '').split(/,\s*/);
  const problems = auditSharedHeaders(name, headers);

  if (!csp.includes("frame-ancestors 'none'")) {
    problems.push(`${name}: no Content-Security-Policy with frame-ancestors 'none'`);
  }
  if (!csp.includes("require-trusted-types-for 'script'") || !csp.includes("trusted-types 'none'")) {
    problems.push(`${name}: no Content-Security-Policy that enforces Trusted Types`);
  }
  if (headers.get('X-Frame-Options') !== 'DENY') {
    problems.push(`${name}: no X-Frame-Options with "DENY"`);
  }
  if (headers.get('Referrer-Policy') !== 'no-referrer') {
    problems.push(`${name}: no Referrer-Policy with "no-referrer"`);
  }
  if (blockHeaders(file.text, setPasswordPath).get('Cache-Control') !== 'no-store') {
    problems.push(`${name}: no Cache-Control with "no-store" for ${setPasswordPath}`);
  }
  for (const feature of appDeniedFeatures) {
    if (headers.has('Permissions-Policy') && !permissions.includes(`${feature}=()`)) {
      problems.push(`${name}: a Permissions-Policy that does not turn ${feature} off`);
    }
  }
  return problems;
}

/**
 * The room's hosting headers (`room/dist/_headers`, written from room/config/roomHeaders.ts):
 * the same shared headers, a CSP whose `frame-ancestors` names one origin (the app's) and no
 * `X-Frame-Options`, which would stop the app framing the room.
 */
export function auditRoomHeaders(label: string, files: readonly BuiltFile[]): string[] {
  const file = files.find(({ fileName }) => fileName === '_headers');

  if (file === undefined) {
    return [`${label}: no _headers`];
  }

  const name = `${label}/_headers`;
  const headers = everyResponseHeaders(file.text);
  const problems = auditSharedHeaders(name, headers);

  const ancestors = (headers.get('Content-Security-Policy') ?? '')
    .split(';')
    .map((directive) => directive.trim().split(/\s+/))
    .find(([directive]) => directive === 'frame-ancestors');

  if (ancestors?.length !== 2 || !/^https?:\/\/[^\s'*]+$/.test(ancestors[1] ?? '')) {
    problems.push(`${name}: no Content-Security-Policy with frame-ancestors set to the app origin`);
  }
  if (headers.has('X-Frame-Options')) {
    problems.push(`${name}: an X-Frame-Options, which stops the app framing the room`);
  }
  return problems;
}

export interface BuiltFile {
  /** Relative to its build folder, with forward slashes. */
  readonly fileName: string;
  readonly text: string;
}

/** Every check for one build folder; `appChunks` adds the eval check, which the room's Zoom SDK cannot pass. */
export function auditBuild(label: string, files: readonly BuiltFile[], appChunks: boolean): string[] {
  const perFile = files.flatMap(({ fileName, text }) => {
    const name = `${label}/${fileName}`;
    const byKind = fileName.endsWith('.html')
      ? auditHtml(name, text)
      : fileName.endsWith('.css')
        ? auditCss(name, text)
        : fileName.endsWith('.js') && appChunks
          ? auditAppChunk(name, text)
          : [];

    return [...byKind, ...auditSecrets(name, text)];
  });

  return [...perFile, ...auditCrawlers(label, files)];
}
