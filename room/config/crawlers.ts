/**
 * Nothing of OGLAB may be found by a search engine or read by an AI crawler (owner, 2026-12-06).
 * Three layers say so to the crawlers that listen: `robots.txt` (room/public/robots.txt, the
 * same file as the app's), this directive as the `X-Robots-Tag` header, and the same directive in
 * every page's `<meta name="robots">`. This is the room's copy of the app's config/crawlers.ts,
 * since the room cannot import the app's config; config/duplicates.test.ts holds them identical.
 */
export const robotsDirective = 'noindex, nofollow, noarchive, nosnippet, noimageindex';

/** The meta tag every built page carries in its head. */
export const robotsMeta = `<meta name="robots" content="${robotsDirective}" />`;
