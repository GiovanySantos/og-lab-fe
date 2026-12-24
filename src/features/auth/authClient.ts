import { NetworkError, requestTimeoutMs } from '../../lib/http';
import { isRecord } from '../../lib/json';
import type { SessionLink } from '../../lib/session';
import { type SessionBody, type SignedInUser, parseSessionBody } from './authContract';
import { sessionRequest } from './sessionRequest';

export type { SignedInUser } from './authContract';

export type AuthFailureKind = 'invalidCredentials' | 'invalidInput' | 'rateLimited' | 'unavailable';

export interface AuthFailure {
  readonly kind: AuthFailureKind;
}

export type SignInResult =
  | { readonly ok: true; readonly user: SignedInUser }
  | { readonly ok: false; readonly failure: AuthFailure };

export interface Credentials {
  readonly email: string;
  readonly password: string;
  /** «Manter conectado»: a cookie that outlives the browser, up to 7 days. */
  readonly remember: boolean;
}

/** `failed`: 403, 429, 5xx, a timeout, a network failure or an off-contract body. */
export type RestoreResult =
  | { readonly status: 'signedIn'; readonly user: SignedInUser }
  | { readonly status: 'signedOut' }
  | { readonly status: 'failed' };

/** `codeRequired`: an admin with a device must confirm a code first (second factor v1). */
export type PasswordChangeFailure = 'weak' | 'codeRequired' | 'rateLimited' | 'unavailable';

/** `codeInvalid`: a wrong or expired code, never told apart (second factor v1, readings chosen 1). */
export type SecondFactorFailure = 'codeInvalid' | 'rateLimited' | 'unavailable';

export type SecondFactorResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly failure: SecondFactorFailure };

/** The `error` of `contracts/second-factor/v1/code-required.json`, told apart by the exact string. */
export const codeRequiredError = 'This session must confirm a code from a registered device.';

/**
 * `captchaFailed`: Turnstile refused the token (`password-recovery.captcha-failed.json`);
 * `invalidInput`: any other 400; 403 and 5xx read as `unavailable`.
 */
export type PasswordRecoveryFailure = 'captchaFailed' | 'invalidInput' | 'rateLimited' | 'unavailable';

/**
 * The `error` of `contracts/session/v1/password-recovery.captcha-failed.json`, which tells this
 * 400 from `invalid-input.json`'s by the exact string (readings chosen 13).
 */
export const captchaFailedError = 'The captcha could not be verified.';

export type PasswordRecoveryResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly failure: PasswordRecoveryFailure };

/** The two links the e-mails carry (`contracts/session/v1/README.md`, «E-mail links»). */
export type EmailLinkType = 'invite' | 'recovery';

/** `invalidLink`: expired, used, unknown or malformed, never told apart (readings chosen 10). */
export type EmailLinkFailure = 'invalidLink' | 'rateLimited' | 'unavailable';

export type EmailLinkResult =
  | { readonly ok: true; readonly user: SignedInUser }
  | { readonly ok: false; readonly failure: EmailLinkFailure };

export type PasswordChangeResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly failure: PasswordChangeFailure };

/**
 * What the session client tells the UI on its own: the session ended (a refused refresh), the
 * cookie now belongs to another account (M10), the person's flags changed, or a refresh after
 * a 401 succeeded, so the failed reads can run again.
 */
export type AuthChange =
  | { readonly type: 'sessionEnded' }
  | { readonly type: 'accountSwitched' }
  | { readonly type: 'userChanged'; readonly user: SignedInUser }
  | { readonly type: 'sessionRenewed' };

export interface AuthClient extends SessionLink {
  /** Through the refresh route: the httpOnly cookie is the only thing that survives a reload. */
  restore(): Promise<RestoreResult>;
  /** Never rejects. */
  signIn(credentials: Credentials): Promise<SignInResult>;
  /** Never rejects; `true` only once the server confirmed, and only then does the session end here. */
  signOut(): Promise<boolean>;
  /** The forced change; never rejects. */
  changePassword(newPassword: string): Promise<PasswordChangeResult>;
  /**
   * «Esqueci minha senha», with the Turnstile token of this one request: the same success whether
   * or not the account exists; never rejects.
   */
  requestPasswordRecovery(email: string, captchaToken: string): Promise<PasswordRecoveryResult>;
  /** An e-mailed link, verified only now, on the person's click; signs in like `signIn`. Never rejects. */
  verifyEmailLink(tokenHash: string, type: EmailLinkType): Promise<EmailLinkResult>;
  /**
   * A code from a registered device (second factor v1): on success the session's new token, at
   * `aal2`, replaces the current one. Never rejects.
   */
  confirmSecondFactor(factorId: string, code: string): Promise<SecondFactorResult>;
  onChange(listener: (change: AuthChange) => void): () => void;
  /** Stops the refresh timer and forgets the session (tests, hot reload). */
  dispose(): void;
}

/** The session routes of `contracts/session/v1/`, on the app's own origin. */
export const sessionPaths = {
  create: '/session',
  refresh: '/session/refresh',
  logout: '/session/logout',
  password: '/session/password',
  /** Public: sends a recovery e-mail, or nothing, with the same 202 (readings chosen 9). */
  passwordRecovery: '/session/password-recovery',
  /** Public: turns an e-mailed link into a session with a pending change, on POST only. */
  emailLink: '/session/email-link',
  /** An admin's code from a registered device: answers a new session body at `aal2`. */
  secondFactor: '/session/second-factor',
} as const;

/** `max(expiresIn − 60, 30)` seconds: the refresh runs this long after a token arrives. */
export function refreshDelaySeconds(expiresIn: number): number {
  return Math.max(expiresIn - 60, 30);
}

interface CurrentSession {
  readonly token: string;
  readonly user: SignedInUser;
  /** `Date.now()` from which a token request refreshes first. */
  readonly refreshAt: number;
  readonly expiresAt: number;
  /** Issued by the refresh a 401 started: a 401 for this token ends the session instead of looping. */
  readonly afterUnauthorized: boolean;
}

type RefreshOutcome =
  | { readonly kind: 'session'; readonly body: SessionBody }
  | { readonly kind: 'noSession' }
  | { readonly kind: 'failed' };

const unavailable: SignInResult = { ok: false, failure: { kind: 'unavailable' } };

const signInFailures: Readonly<Partial<Record<number, AuthFailureKind>>> = {
  400: 'invalidInput',
  401: 'invalidCredentials',
  429: 'rateLimited',
};

/**
 * The session over og-lab-be's `/session` routes (spec «Session client»). The refresh token
 * lives only in the backend's httpOnly cookie, which the browser sends by itself; the access
 * token and its expiry live only in this closure. Every refresh, `restore()` included, is
 * single-flight, and a generation number, bumped by sign-in, sign-out and the session's end,
 * decides whether a refresh that comes back still counts.
 */
export function createSessionClient(timeoutMs: number = requestTimeoutMs): AuthClient {
  let current: CurrentSession | null = null;
  let generation = 0;
  let inflight: Promise<RefreshOutcome> | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** The session whose 401 is being handled, so a second 401 for its token joins it. */
  let handlingUnauthorized: CurrentSession | null = null;
  const listeners = new Set<(change: AuthChange) => void>();

  function emit(change: AuthChange): void {
    for (const listener of [...listeners]) {
      try {
        listener(change);
      } catch {
        // One listener's failure must not keep the others from hearing about it.
      }
    }
  }

  function stopTimer(): void {
    clearTimeout(timer);
    timer = undefined;
  }

  function adopt(body: SessionBody, afterUnauthorized = false): void {
    const now = Date.now();
    const delayMs = refreshDelaySeconds(body.expiresIn) * 1000;

    current = {
      token: body.accessToken,
      user: body.user,
      refreshAt: now + delayMs,
      expiresAt: now + body.expiresIn * 1000,
      afterUnauthorized,
    };
    stopTimer();
    timer = setTimeout(() => {
      void refreshSession();
    }, delayMs);
  }

  function forget(): void {
    current = null;
    generation += 1;
    stopTimer();
  }

  function endSession(type: 'sessionEnded' | 'accountSwitched'): void {
    if (current === null) {
      return;
    }
    forget();
    emit({ type });
  }

  /** Applies a refresh's answer once, for every caller that shares it. */
  function applyRefresh(outcome: RefreshOutcome): void {
    const session = current;

    if (session === null) {
      if (outcome.kind === 'session') {
        adopt(outcome.body);
      }
      return;
    }
    if (outcome.kind === 'noSession') {
      endSession('sessionEnded');
      return;
    }
    if (outcome.kind === 'failed') {
      return;
    }
    if (outcome.body.user.id !== session.user.id) {
      // Another tab signed in as someone else: this tab's data must never meet that token.
      endSession('accountSwitched');
      return;
    }
    adopt(outcome.body);
    if (!sameUser(session.user, outcome.body.user)) {
      emit({ type: 'userChanged', user: outcome.body.user });
    }
  }

  function refreshSession(): Promise<RefreshOutcome> {
    if (inflight === null) {
      const startGeneration = generation;
      inflight = requestRefresh().then((outcome) => {
        inflight = null;
        if (generation === startGeneration) {
          applyRefresh(outcome);
        }
        return outcome;
      });
    }
    return inflight;
  }

  async function requestRefresh(): Promise<RefreshOutcome> {
    try {
      const { status, data } = await sessionRequest(sessionPaths.refresh, {}, null, timeoutMs);
      const body = status === 200 ? parseSessionBody(data) : null;

      if (body !== null) {
        return { kind: 'session', body };
      }
      return status === 401 ? { kind: 'noSession' } : { kind: 'failed' };
    } catch {
      return { kind: 'failed' };
    }
  }

  /** Read through a call, so a check before an `await` never narrows what comes after it. */
  function currentSession(): CurrentSession | null {
    return current;
  }

  async function restore(): Promise<RestoreResult> {
    const before = currentSession();

    if (before !== null) {
      return { status: 'signedIn', user: before.user };
    }

    const outcome = await refreshSession();
    const adopted = currentSession();

    if (adopted !== null) {
      return { status: 'signedIn', user: adopted.user };
    }
    return outcome.kind === 'noSession' ? { status: 'signedOut' } : { status: 'failed' };
  }

  async function getAccessToken(): Promise<string | null> {
    const session = current;

    if (session === null) {
      return null;
    }

    const now = Date.now();

    if (now < session.refreshAt && now < session.expiresAt) {
      return session.token;
    }
    await refreshSession();

    const after = currentSession();

    if (after !== session) {
      // Renewed, or ended (`null`): either way the answer is the session as it is now.
      return after?.token ?? null;
    }
    if (Date.now() < session.expiresAt) {
      return session.token;
    }
    throw new NetworkError('The session could not be refreshed now');
  }

  function reportUnauthorized(rejectedToken: string): void {
    const session = current;

    if (session?.token !== rejectedToken || handlingUnauthorized === session) {
      return;
    }
    if (session.afterUnauthorized) {
      endSession('sessionEnded');
      return;
    }
    handlingUnauthorized = session;
    void refreshSession().then(() => {
      handlingUnauthorized = null;
      if (current === session) {
        // The refresh failed without ending the session (429, 503, offline): it still ends here.
        endSession('sessionEnded');
      } else if (current !== null) {
        current = { ...current, afterUnauthorized: true };
        emit({ type: 'sessionRenewed' });
      }
    });
  }

  function reportPasswordChangeRequired(): void {
    if (current === null || current.user.mustChangePassword) {
      return;
    }
    current = { ...current, user: { ...current.user, mustChangePassword: true } };
    emit({ type: 'userChanged', user: current.user });
  }

  async function signIn({ email, password, remember }: Credentials): Promise<SignInResult> {
    generation += 1;
    const startGeneration = generation;

    try {
      const { status, data } = await sessionRequest(
        sessionPaths.create,
        { email, password, remember },
        null,
        timeoutMs,
      );

      if (generation !== startGeneration) {
        // Overtaken by another sign-in or by «Sair».
        return unavailable;
      }
      if (status !== 200) {
        return { ok: false, failure: { kind: signInFailures[status] ?? 'unavailable' } };
      }

      const body = parseSessionBody(data);

      if (body === null) {
        return unavailable;
      }
      adopt(body);
      return { ok: true, user: body.user };
    } catch {
      return unavailable;
    }
  }

  async function signOut(): Promise<boolean> {
    const token = current?.token ?? null;

    try {
      const { status } = await sessionRequest(sessionPaths.logout, {}, token, timeoutMs);

      if (status !== 204) {
        return false;
      }
    } catch {
      return false;
    }
    forget();
    return true;
  }

  async function changePassword(newPassword: string): Promise<PasswordChangeResult> {
    let token: string | null;

    try {
      token = await getAccessToken();
    } catch {
      return { ok: false, failure: 'unavailable' };
    }
    if (token === null) {
      return { ok: false, failure: 'unavailable' };
    }
    try {
      const { status, data } = await sessionRequest(sessionPaths.password, { newPassword }, token, timeoutMs);

      // 409: no change is pending any more, so the person may go on as after a success.
      if (status === 204 || status === 409) {
        markPasswordChanged();
        return { ok: true };
      }
      if (status === 401) {
        reportUnauthorized(token);
      }
      if (status === 403 && isRecord(data) && data['error'] === codeRequiredError) {
        return { ok: false, failure: 'codeRequired' };
      }
      return { ok: false, failure: status === 422 ? 'weak' : status === 429 ? 'rateLimited' : 'unavailable' };
    } catch {
      return { ok: false, failure: 'unavailable' };
    }
  }

  async function requestPasswordRecovery(email: string, captchaToken: string): Promise<PasswordRecoveryResult> {
    try {
      const { status, data } = await sessionRequest(
        sessionPaths.passwordRecovery,
        { email, captchaToken },
        null,
        timeoutMs,
      );

      if (status === 202) {
        return { ok: true };
      }
      if (status === 400) {
        const captchaFailed = isRecord(data) && data['error'] === captchaFailedError;
        return { ok: false, failure: captchaFailed ? 'captchaFailed' : 'invalidInput' };
      }
      return { ok: false, failure: status === 429 ? 'rateLimited' : 'unavailable' };
    } catch {
      return { ok: false, failure: 'unavailable' };
    }
  }

  async function verifyEmailLink(tokenHash: string, type: EmailLinkType): Promise<EmailLinkResult> {
    generation += 1;
    const startGeneration = generation;

    try {
      const { status, data } = await sessionRequest(sessionPaths.emailLink, { tokenHash, type }, null, timeoutMs);

      if (generation !== startGeneration) {
        return { ok: false, failure: 'unavailable' };
      }
      if (status !== 200) {
        // A malformed token (400) is as dead as an expired one.
        const failure = status === 401 || status === 400 ? 'invalidLink' : status === 429 ? 'rateLimited' : 'unavailable';
        return { ok: false, failure };
      }

      const body = parseSessionBody(data);

      if (body === null) {
        return { ok: false, failure: 'unavailable' };
      }
      adopt(body);
      return { ok: true, user: body.user };
    } catch {
      return { ok: false, failure: 'unavailable' };
    }
  }

  async function confirmSecondFactor(factorId: string, code: string): Promise<SecondFactorResult> {
    const before = currentSession();
    let token: string | null;

    try {
      token = await getAccessToken();
    } catch {
      return { ok: false, failure: 'unavailable' };
    }
    if (before === null || token === null) {
      return { ok: false, failure: 'unavailable' };
    }

    const startGeneration = generation;

    try {
      const { status, data } = await sessionRequest(sessionPaths.secondFactor, { factorId, code }, token, timeoutMs);

      if (generation !== startGeneration) {
        // Signed out, or signed in again, meanwhile: this answer no longer belongs to the session.
        return { ok: false, failure: 'unavailable' };
      }
      if (status === 200) {
        return adoptConfirmed(parseSessionBody(data));
      }
      if (status === 401) {
        reportUnauthorized(token);
      }
      // A malformed code (400) is as wrong as a wrong one: the form checks the six digits first.
      const failure = status === 422 || status === 400 ? 'codeInvalid' : status === 429 ? 'rateLimited' : 'unavailable';
      return { ok: false, failure };
    } catch {
      return { ok: false, failure: 'unavailable' };
    }
  }

  /** The `aal2` session of a confirmed code, for the same account only. */
  function adoptConfirmed(body: SessionBody | null): SecondFactorResult {
    const session = current;

    if (body === null || session === null) {
      return { ok: false, failure: 'unavailable' };
    }
    if (body.user.id !== session.user.id) {
      endSession('accountSwitched');
      return { ok: false, failure: 'unavailable' };
    }
    adopt(body);
    if (!sameUser(session.user, body.user)) {
      emit({ type: 'userChanged', user: body.user });
    }
    return { ok: true };
  }

  function markPasswordChanged(): void {
    if (current === null || !current.user.mustChangePassword) {
      return;
    }
    current = { ...current, user: { ...current.user, mustChangePassword: false } };
    emit({ type: 'userChanged', user: current.user });
  }

  return {
    restore,
    signIn,
    signOut,
    changePassword,
    requestPasswordRecovery,
    verifyEmailLink,
    confirmSecondFactor,
    getAccessToken,
    reportUnauthorized,
    reportPasswordChangeRequired,
    onChange(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose() {
      forget();
      listeners.clear();
    },
  };
}

function sameUser(a: SignedInUser, b: SignedInUser): boolean {
  return (
    a.id === b.id &&
    a.email === b.email &&
    a.displayName === b.displayName &&
    a.isAdmin === b.isAdmin &&
    a.mustChangePassword === b.mustChangePassword
  );
}
