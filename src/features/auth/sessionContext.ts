import { createContext } from 'react';

import type {
  Credentials,
  EmailLinkResult,
  EmailLinkType,
  PasswordChangeResult,
  PasswordRecoveryResult,
  SignInResult,
} from './authClient';
import type { SessionState } from './sessionState';

export interface SessionContextValue {
  readonly state: SessionState;
  readonly signIn: (credentials: Credentials) => Promise<SignInResult>;
  /** Resolves `true` once the server confirmed; on `false` the session stays. */
  readonly signOut: () => Promise<boolean>;
  /** «Tentar novamente» of `restoreFailed`: the state stays until the answer arrives. */
  readonly retryRestore: () => Promise<void>;
  /** «Entrar com e-mail e senha» of `restoreFailed`: no request, straight to the login form. */
  readonly abandonRestore: () => void;
  readonly changePassword: (newPassword: string) => Promise<PasswordChangeResult>;
  readonly requestPasswordRecovery: (email: string, captchaToken: string) => Promise<PasswordRecoveryResult>;
  /** On success the person is signed in, with the password still to set. */
  readonly verifyEmailLink: (tokenHash: string, type: EmailLinkType) => Promise<EmailLinkResult>;
}

export const SessionContext = createContext<SessionContextValue | null>(null);
