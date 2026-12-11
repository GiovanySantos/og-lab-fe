/**
 * The public diaries (docs/specs/diaries.md, «Public diaries»), readable without a session: the
 * list at `/public/diaries`, each diary at `/public/diaries/:id`. `/public` is the app's own
 * prefix, never a backend one (`contracts/diaries/v1/`, readings chosen 14).
 */
export const publicDiariesPath = '/public/diaries';

export function publicDiaryPath(id: string): string {
  return `${publicDiariesPath}/${encodeURIComponent(id)}`;
}

/**
 * Whether an address belongs to the public pages, which load on their own, without the session
 * or the members' area (`src/main.tsx`): `/public` and everything under it.
 */
export function isPublicPagePath(pathname: string): boolean {
  return pathname === '/public' || pathname.startsWith('/public/');
}
