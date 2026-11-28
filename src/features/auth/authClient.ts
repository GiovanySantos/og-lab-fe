import {
  type AuthChangeEvent,
  GoTrueClient,
  type GoTrueClientOptions,
  type Session,
  type SupportedStorage,
  isAuthRetryableFetchError,
} from '@supabase/auth-js';

import { NetworkError, TimeoutError, requestTimeoutMs } from '../../lib/http';
import type { SessionLink } from '../../lib/session';
import type { AuthConfig } from './authConfig';
import { classifyAuthError, toSignedInUser } from './authContract';

export interface SignedInUser {
  readonly id: string;
  readonly email: string;
}

export type AuthFailureKind = 'invalidCredentials' | 'invalidInput' | 'rateLimited' | 'unavailable';

export interface AuthFailure {
  readonly kind: AuthFailureKind;
}

export type SignInResult =
  | { readonly ok: true; readonly user: SignedInUser }
  | { readonly ok: false; readonly failure: AuthFailure };

export interface AuthChange {
  readonly type: 'sessionEnded';
}

export interface Credentials {
  readonly email: string;
  readonly password: string;
}

export interface AuthClient extends SessionLink {
  /** Memory only: always `null` at boot until the httpOnly cookie follow-up exists. */
  restore(): Promise<SignedInUser | null>;
  /** Never rejects. */
  signIn(credentials: Credentials): Promise<SignInResult>;
  /** Never rejects; the session is dropped before any request. */
  signOut(): Promise<void>;
  onChange(listener: (change: AuthChange) => void): () => void;
  /** Disposes every auth-js client this adapter created (tests, hot reload). */
  dispose(): Promise<void>;
}

/** The fixed options of every session's `GoTrueClient` (criterion 12). */
export const authClientOptions = {
  persistSession: false,
  autoRefreshToken: true,
  detectSessionInUrl: false,
  // Debug logs print whole sessions, tokens included.
  debug: false,
  // `initialize()` is awaited explicitly, before the session exists.
  skipAutoInitialize: true,
} as const satisfies GoTrueClientOptions;

const unavailable: SignInResult = { ok: false, failure: { kind: 'unavailable' } };

/** Storage keys stay unique across adapters too: auth-js warns about two clients on one key. */
let instanceCount = 0;

interface SessionSlot {
  readonly generation: number;
  readonly auth: GoTrueClient;
  /** The token API calls carry; written only synchronously, by the forwarder and the adapter. */
  accessToken: string | null;
}

/**
 * The `AuthClient` over Supabase Auth. Each session gets its own `GoTrueClient`, so a
 * pending sign-out of an old session can never touch a newer one. A generation number,
 * bumped by every sign-in, sign-out and session end before any `await`, decides which
 * instance's events and results still count.
 */
export function createSupabaseAuthClient(config: AuthConfig): AuthClient {
  let latestGeneration = 0;
  let current: SessionSlot | null = null;
  const instances = new Set<GoTrueClient>();
  const listeners = new Set<(change: AuthChange) => void>();

  const isLive = (slot: SessionSlot) => slot.generation === latestGeneration;
  const isCurrent = (slot: SessionSlot) => current === slot && isLive(slot);

  function createInstance(): GoTrueClient {
    instanceCount += 1;
    const auth = new GoTrueClient({
      ...authClientOptions,
      url: `${config.url}/auth/v1`,
      headers: { apikey: config.publishableKey },
      storageKey: `oglab-auth-${String(instanceCount)}`,
      storage: createMemoryStorage(),
      fetch: fetchWithTimeout(requestTimeoutMs),
    });
    instances.add(auth);
    return auth;
  }

  async function disposeInstance(auth: GoTrueClient): Promise<void> {
    // Initialization installs the visibility listener and the ticker in its `finally`, so an
    // instance is disposed only once it has settled.
    await auth.initialize();
    await auth.dispose();
    instances.delete(auth);
  }

  /** Disposes an instance and, when asked, revokes its session. Never rejects. */
  async function retire(auth: GoTrueClient, revoke: boolean): Promise<void> {
    // Never call into auth-js synchronously from inside one of its own callbacks.
    await Promise.resolve();
    try {
      await disposeInstance(auth);
      if (revoke) {
        await auth.signOut({ scope: 'local' });
      }
    } catch {
      // Best effort: the adapter no longer uses this instance either way.
    }
  }

  function emit(change: AuthChange): void {
    for (const listener of [...listeners]) {
      try {
        listener(change);
      } catch {
        // One listener's failure must not keep the others from hearing about it.
      }
    }
  }

  /** Once per slot: it stops being current, listeners hear `sessionEnded`, the instance goes. */
  function endSession(slot: SessionSlot, revoke: boolean): void {
    if (!isCurrent(slot)) {
      return;
    }
    current = null;
    latestGeneration += 1;
    slot.accessToken = null;
    emit({ type: 'sessionEnded' });
    void retire(slot.auth, revoke);
  }

  /** Synchronous and never throwing: auth-js awaits callbacks and fails its own operation on a throw. */
  function forwardEvents(slot: SessionSlot) {
    return (event: AuthChangeEvent, session: Session | null): void => {
      try {
        if (!isLive(slot)) {
          return;
        }
        if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
          slot.accessToken = session?.access_token ?? null;
        } else if (event === 'SIGNED_OUT') {
          // A refresh rejected after the token really expired: nothing is left to revoke.
          slot.accessToken = null;
          endSession(slot, false);
        }
      } catch {
        // Nothing to recover: the slot keeps its previous state.
      }
    };
  }

  async function signIn({ email, password }: Credentials): Promise<SignInResult> {
    latestGeneration += 1;
    const generation = latestGeneration;
    const previous = current;
    current = null;
    if (previous !== null) {
      previous.accessToken = null;
      void retire(previous.auth, true);
    }

    let auth: GoTrueClient | null = null;
    try {
      auth = createInstance();
      const slot: SessionSlot = { generation, auth, accessToken: null };
      await auth.initialize();
      auth.onAuthStateChange(forwardEvents(slot));

      const { data, error } = await auth.signInWithPassword({ email, password });

      if (error !== null) {
        void retire(auth, false);
        return { ok: false, failure: { kind: classifyAuthError(error) } };
      }

      const user = toSignedInUser(data.user);

      if (user === null || !isLive(slot)) {
        // A 200 without a usable user, or a sign-in overtaken by another one or by «Sair».
        void retire(auth, true);
        return unavailable;
      }

      slot.accessToken = data.session.access_token;
      current = slot;
      return { ok: true, user };
    } catch {
      if (auth !== null) {
        void retire(auth, true);
      }
      return unavailable;
    }
  }

  async function getAccessToken(): Promise<string | null> {
    const slot = current;

    if (slot === null) {
      return null;
    }

    const { data, error } = await slot.auth.getSession();

    if (!isCurrent(slot)) {
      return null;
    }
    if (data.session !== null) {
      // Defensive: the forwarder normally has it already; `reportUnauthorized` compares with it.
      slot.accessToken = data.session.access_token;
      return data.session.access_token;
    }
    if (error !== null && isAuthRetryableFetchError(error)) {
      // auth-js only gets here once the token has really expired; the session is kept.
      throw new NetworkError('The session could not be refreshed now', { cause: error });
    }
    // No session while the adapter had one: a rejected refresh, possibly a cached failure
    // that auth-js reports without SIGNED_OUT.
    endSession(slot, false);
    return null;
  }

  function reportUnauthorized(rejectedToken: string): void {
    const slot = current;

    if (slot?.accessToken !== rejectedToken) {
      return;
    }
    slot.accessToken = null;
    endSession(slot, true);
  }

  async function signOut(): Promise<void> {
    const slot = current;
    current = null;
    latestGeneration += 1;

    if (slot === null) {
      return;
    }
    slot.accessToken = null;
    await retire(slot.auth, true);
  }

  return {
    restore: () => Promise.resolve(null),
    signIn,
    signOut,
    getAccessToken,
    reportUnauthorized,
    onChange(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async dispose() {
      latestGeneration += 1;
      current = null;
      const all = [...instances];
      await Promise.all(
        all.map(async (auth) => {
          try {
            await disposeInstance(auth);
          } catch {
            // Disposal is best effort too.
          }
        }),
      );
    },
  };
}

/** For a production build without configuration: sign-in answers "unavailable", nothing crashes. */
export function createUnavailableAuthClient(): AuthClient {
  console.warn('Supabase Auth is not configured, so sign-in is unavailable.');

  return {
    restore: () => Promise.resolve(null),
    signIn: () => Promise.resolve(unavailable),
    signOut: () => Promise.resolve(),
    getAccessToken: () => Promise.resolve(null),
    reportUnauthorized: () => undefined,
    onChange: () => () => undefined,
    dispose: () => Promise.resolve(),
  };
}

/** Statuses whose `Response` cannot carry a body, not even an empty one. */
const nullBodyStatuses: ReadonlySet<number> = new Set([101, 103, 204, 205, 304]);

/**
 * auth-js has no request timeout of its own; a timeout reaches it as a failed request. The
 * timer covers the body too: auth-js reads it after `fetch` resolves, so the body is read
 * here and handed back in a new `Response`.
 */
export function fetchWithTimeout(timeoutMs: number): typeof fetch {
  return async (input, init) => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort(new TimeoutError(`Auth request: no response after ${String(timeoutMs)} ms`));
    }, timeoutMs);

    try {
      const response = await fetch(input, { ...init, signal: controller.signal });
      const body = nullBodyStatuses.has(response.status) ? null : await response.arrayBuffer();

      return new Response(body, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      });
    } finally {
      clearTimeout(timer);
    }
  };
}

/** Never used while `persistSession` is false (library fact 1); kept so intent survives an upgrade. */
function createMemoryStorage(): SupportedStorage {
  const items = new Map<string, string>();

  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value);
    },
    removeItem: (key) => {
      items.delete(key);
    },
  };
}
