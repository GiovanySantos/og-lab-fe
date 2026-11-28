import { useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { AuthClient, Credentials, SignInResult } from './authClient';
import { SessionContext, type SessionContextValue } from './sessionContext';
import type { SessionState, SignedOutReason } from './sessionState';

interface AuthProviderProps {
  readonly client: AuthClient;
  /** The reason shown when `restore()` finds no session (see `initialSignedOutReason`). */
  readonly startReason: SignedOutReason;
  /** Tests start signed in or out directly, without `restore()`. */
  readonly initialState?: SessionState | undefined;
  readonly children: ReactNode;
}

/**
 * Owns the session state. The client was connected to the HTTP layer before the first
 * render (`connectSession` in `App.tsx`); this provider only reflects it in the UI.
 */
export function AuthProvider({ client, startReason, initialState, children }: AuthProviderProps) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<SessionState>(initialState ?? { status: 'restoring' });
  // Read by event handlers, which must act on the latest state, not the one they closed over.
  const stateRef = useRef(state);

  const commit = useCallback((next: SessionState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  useEffect(() => {
    if (stateRef.current.status !== 'restoring') {
      return undefined;
    }
    let stale = false;

    const restore = async () => {
      const user = await client.restore().catch(() => null);
      if (!stale) {
        commit(user === null ? { status: 'signedOut', reason: startReason } : { status: 'signedIn', user });
      }
    };
    void restore();

    return () => {
      stale = true;
    };
  }, [client, commit, startReason]);

  useEffect(
    () =>
      // The only change is `sessionEnded`; it counts only while signed in.
      client.onChange(() => {
        if (stateRef.current.status !== 'signedIn') {
          return;
        }
        commit({ status: 'signedOut', reason: 'expired' });
        queryClient.clear();
      }),
    [client, commit, queryClient],
  );

  const signIn = useCallback(
    async (credentials: Credentials): Promise<SignInResult> => {
      const result = await client.signIn(credentials);

      if (result.ok) {
        queryClient.clear();
        commit({ status: 'signedIn', user: result.user });
      }
      return result;
    },
    [client, commit, queryClient],
  );

  const signOut = useCallback(() => {
    commit({ status: 'signedOut', reason: 'loggedOut' });
    queryClient.clear();
    void client.signOut();
  }, [client, commit, queryClient]);

  const value = useMemo<SessionContextValue>(
    () => ({ state, signIn, signOut }),
    [state, signIn, signOut],
  );

  return <SessionContext value={value}>{children}</SessionContext>;
}
