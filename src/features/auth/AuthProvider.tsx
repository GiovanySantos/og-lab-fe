import { useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type {
  AuthChange,
  AuthClient,
  Credentials,
  EmailLinkResult,
  EmailLinkType,
  RestoreResult,
  SecondFactorResult,
  SignInResult,
} from './authClient';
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

function stateAfterRestore(result: RestoreResult, startReason: SignedOutReason): SessionState {
  if (result.status === 'signedIn') {
    return { status: 'signedIn', user: result.user };
  }
  return result.status === 'signedOut' ? { status: 'signedOut', reason: startReason } : { status: 'restoreFailed' };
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

    // StrictMode runs this twice; the client's restore is single-flight, so one request goes.
    const restore = async () => {
      const result = await client.restore().catch((): RestoreResult => ({ status: 'failed' }));
      if (!stale) {
        commit(stateAfterRestore(result, startReason));
      }
    };
    void restore();

    return () => {
      stale = true;
    };
  }, [client, commit, startReason]);

  useEffect(
    () =>
      // Every change counts only while signed in.
      client.onChange((change: AuthChange) => {
        if (stateRef.current.status !== 'signedIn') {
          return;
        }
        if (change.type === 'userChanged') {
          commit({ status: 'signedIn', user: change.user });
        } else if (change.type === 'sessionRenewed') {
          void queryClient.invalidateQueries();
        } else {
          // `sessionEnded` or `accountSwitched`: nothing of this session may render again.
          queryClient.clear();
          commit({ status: 'signedOut', reason: 'expired' });
        }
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

  const signOut = useCallback(async () => {
    const confirmed = await client.signOut();

    if (confirmed) {
      commit({ status: 'signedOut', reason: 'loggedOut' });
      queryClient.clear();
    }
    return confirmed;
  }, [client, commit, queryClient]);

  const retryRestore = useCallback(async () => {
    const result = await client.restore().catch((): RestoreResult => ({ status: 'failed' }));

    if (stateRef.current.status === 'restoreFailed') {
      commit(stateAfterRestore(result, startReason));
    }
  }, [client, commit, startReason]);

  const abandonRestore = useCallback(() => {
    if (stateRef.current.status === 'restoreFailed') {
      commit({ status: 'signedOut', reason: 'initial' });
    }
  }, [commit]);

  const changePassword = useCallback((newPassword: string) => client.changePassword(newPassword), [client]);

  const requestPasswordRecovery = useCallback(
    (email: string, captchaToken: string) => client.requestPasswordRecovery(email, captchaToken),
    [client],
  );

  const verifyEmailLink = useCallback(
    async (tokenHash: string, type: EmailLinkType): Promise<EmailLinkResult> => {
      const result = await client.verifyEmailLink(tokenHash, type);

      if (result.ok) {
        // Like a sign-in: nothing of a session that was open before may render again.
        queryClient.clear();
        commit({ status: 'signedIn', user: result.user });
      }
      return result;
    },
    [client, commit, queryClient],
  );

  const confirmSecondFactor = useCallback(
    async (factorId: string, code: string): Promise<SecondFactorResult> => {
      const result = await client.confirmSecondFactor(factorId, code);

      if (result.ok) {
        // The new level opens «Gestão» and «Dados»: every read runs again with the new token.
        await queryClient.invalidateQueries();
      }
      return result;
    },
    [client, queryClient],
  );

  const value = useMemo<SessionContextValue>(
    () => ({
      state,
      signIn,
      signOut,
      retryRestore,
      abandonRestore,
      changePassword,
      requestPasswordRecovery,
      verifyEmailLink,
      confirmSecondFactor,
    }),
    [state, signIn, signOut, retryRestore, abandonRestore, changePassword, requestPasswordRecovery, verifyEmailLink, confirmSecondFactor],
  );

  return <SessionContext value={value}>{children}</SessionContext>;
}
