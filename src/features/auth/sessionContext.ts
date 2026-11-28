import { createContext } from 'react';

import type { Credentials, SignInResult } from './authClient';
import type { SessionState } from './sessionState';

export interface SessionContextValue {
  readonly state: SessionState;
  readonly signIn: (credentials: Credentials) => Promise<SignInResult>;
  readonly signOut: () => void;
}

export const SessionContext = createContext<SessionContextValue | null>(null);
