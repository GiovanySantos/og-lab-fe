/**
 * The app's Content-Security-Policy adds only these two directives (spec «CSP», M2): the room
 * is the only page the app may frame, and nothing may frame the app. It names no Zoom origin,
 * since Zoom's code runs only in the room. In development the dev server sends it; in
 * production hosting sends it from the same checked origin (`dist/_headers`). A build with no
 * room origin (`null`, the v0) may frame nothing at all: `frame-src 'none'`. Only the dev server
 * passes `extraFrameSources` (Turnstile's origin, `devServerCsp`).
 */
export function appCsp(roomOrigin: string | null, extraFrameSources: readonly string[] = []): string {
  const sources = [...(roomOrigin === null ? [] : [roomOrigin]), ...extraFrameSources].map(singleSource);
  const frameSource = sources.length === 0 ? "'none'" : sources.join(' ');

  return [`frame-src ${frameSource}`, "frame-ancestors 'none'"].join('; ');
}

/** One source expression: anything that could end it or start another is refused (T7-L2). */
function singleSource(source: string): string {
  if (source === '' || /[\s;,'*]/.test(source)) {
    throw new Error('A CSP source must be one origin, with no space, comma, semicolon, quote or wildcard.');
  }
  return source;
}
