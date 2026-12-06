/**
 * Nothing of OGLAB may be found by a search engine or read by an AI crawler (owner, 2026-12-06).
 * Three layers say so to the crawlers that listen: `robots.txt` (public/robots.txt, the same
 * file in room/public/), this directive as the `X-Robots-Tag` header, and the same directive in
 * every page's `<meta name="robots">`. Crawlers that ignore them meet the sign-in: almost
 * everything needs a session, which og-lab-be checks. The room keeps a copy of this file
 * (room/config/crawlers.ts), which config/duplicates.test.ts holds identical.
 */
export const robotsDirective = 'noindex, nofollow, noarchive, nosnippet, noimageindex';

/** The meta tag every built page carries in its head. */
export const robotsMeta = `<meta name="robots" content="${robotsDirective}" />`;
