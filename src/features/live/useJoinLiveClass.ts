import { useMutation } from '@tanstack/react-query';

import { postJson } from '../../lib/http';
import { type LiveJoin, parseJoinResponse } from './liveContract';
import { liveJoinPath } from './livePaths';

/** Above the backend's own 15 s deadline, so its 503 arrives before the app gives up. */
export const joinTimeoutMs = 20_000;

export interface JoinVariables {
  readonly classId: string;
  /** Aborted when the page leaves before the answer. */
  readonly signal: AbortSignal;
}

/**
 * The join request. It is never retried, since each try may register the student at Zoom
 * again; it is sent even when the browser reports offline, and its result is not cached. The
 * body goes straight to `handOff` and the mutation returns nothing, so the signature, the
 * passcode, `tk` and the e-mail never reach React state or the mutation cache.
 */
export function useJoinLiveClass(handOff: (join: LiveJoin) => void) {
  return useMutation({
    mutationFn: async ({ classId, signal }: JoinVariables): Promise<void> => {
      handOff(await postJson(liveJoinPath(classId), parseJoinResponse, signal, joinTimeoutMs));
    },
    retry: false,
    networkMode: 'always',
    gcTime: 0,
    // The live page says what failed in its own states; the join is not a form.
    meta: { errorToast: false },
  });
}
