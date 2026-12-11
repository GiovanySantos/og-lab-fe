import { useQuery } from '@tanstack/react-query';

import { requestJson } from '../../lib/http';
import { type AccessAction, type MyAccess, parseMyAccess } from './accessContract';

/** The signed-in person's own access (`contracts/access/v1/`, `GET /access/me`). */
export const myAccessPath = '/access/me';

export const accessKeys = {
  me: ['access', 'me'] as const,
};

/**
 * Every page the signed-in person may open, with its actions. It only shapes the screen: every
 * route of og-lab-be decides again (docs/specs/diaries.md, «Access»).
 */
export function useMyAccess() {
  return useQuery({
    queryKey: accessKeys.me,
    queryFn: ({ signal }) => requestJson('GET', myAccessPath, { parse: parseMyAccess, signal }),
  });
}

/** Whether `access` allows `action` on the page `pageId`; an admin may do everything (reading 1). */
export function mayAct(access: MyAccess, pageId: string, action: AccessAction): boolean {
  return access.isAdmin || access.pages.some((page) => page.id === pageId && page.actions.includes(action));
}
