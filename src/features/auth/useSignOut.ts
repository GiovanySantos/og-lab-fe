import { useRef, useState } from 'react';

import { useSession } from './useSession';

export const signOutFailureMessage = 'Não foi possível sair agora. Verifique a conexão e tente de novo.';

export interface SignOutState {
  /** True while the request runs: the control reads «Saindo…». */
  readonly pending: boolean;
  /**
   * How many attempts failed. Each failure mounts a new alert (`key={failures}`), so a repeat is
   * read again; nothing is shown while it is 0 or while a new attempt runs.
   */
  readonly failures: number;
  readonly signOut: () => void;
}

/**
 * «Sair», which waits for the server (spec «Screens»): pending while the request runs, then the
 * login page; when the server does not confirm, the session stays and the failure count grows.
 * A second press while one runs does nothing.
 */
export function useSignOut(): SignOutState {
  const { signOut } = useSession();
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [failures, setFailures] = useState(0);

  const run = async () => {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    setPending(true);
    const confirmed = await signOut();
    inFlight.current = false;
    if (!confirmed) {
      setPending(false);
      setFailures((count) => count + 1);
    }
  };

  return { pending, failures, signOut: () => void run() };
}
