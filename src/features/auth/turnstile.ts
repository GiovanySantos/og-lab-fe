import { isRecord } from '../../lib/json';
import { turnstilePolicyName, turnstileScriptUrl } from '../../lib/turnstile';

/** The options of `turnstile.render` the recovery page uses (Turnstile's client-side rendering). */
export interface TurnstileRenderOptions {
  readonly sitekey: string;
  readonly action: string;
  readonly theme: 'dark';
  readonly language: string;
  readonly size: 'flexible' | 'compact';
  readonly appearance: 'always';
  readonly 'refresh-expired': 'auto';
  readonly 'response-field': false;
  readonly callback: (token: string) => void;
  readonly 'expired-callback': () => void;
  readonly 'timeout-callback': () => void;
  readonly 'error-callback': (code: string) => boolean;
}

/** The part of `window.turnstile` the page calls. */
export interface TurnstileApi {
  render(container: HTMLElement, options: TurnstileRenderOptions): string | null | undefined;
  reset(widgetId: string): void;
  remove(widgetId: string): void;
}

/** A load that gets no answer after this long counts as failed, so the page never waits forever. */
export const turnstileLoadTimeoutMs = 15_000;

function isTurnstileApi(value: unknown): value is TurnstileApi {
  return (
    isRecord(value) &&
    typeof value['render'] === 'function' &&
    typeof value['reset'] === 'function' &&
    typeof value['remove'] === 'function'
  );
}

/** `window.turnstile` once Turnstile's script ran, or `null`. */
export function readTurnstile(): TurnstileApi | null {
  const value: unknown = Reflect.get(window, 'turnstile');
  return isTurnstileApi(value) ? value : null;
}

interface ScriptUrlPolicy {
  createScriptURL(input: string): unknown;
}

interface PolicyFactory {
  createPolicy(name: string, rules: { createScriptURL(input: string): string }): unknown;
}

function isPolicyFactory(value: unknown): value is PolicyFactory {
  return isRecord(value) && typeof value['createPolicy'] === 'function';
}

function isScriptUrlPolicy(value: unknown): value is ScriptUrlPolicy {
  return isRecord(value) && typeof value['createScriptURL'] === 'function';
}

/** Created once per document: a second `createPolicy` with the same name would throw. */
let policy: ScriptUrlPolicy | null = null;

/**
 * Turnstile's script URL as the sink accepts it. The recovery page's CSP allows exactly one
 * Trusted Types policy, `oglab-turnstile`, which turns exactly `turnstileScriptUrl` into a script
 * URL and refuses anything else; a browser without Trusted Types takes the plain string. Throws
 * where the CSP allows no policy (a page reached without its own document, see
 * `ForgotPasswordPage`).
 */
function scriptUrl(): unknown {
  const factory: unknown = Reflect.get(window, 'trustedTypes');

  if (!isPolicyFactory(factory)) {
    return turnstileScriptUrl;
  }
  if (policy === null) {
    const created = factory.createPolicy(turnstilePolicyName, {
      createScriptURL(input) {
        if (input !== turnstileScriptUrl) {
          throw new TypeError('Only the Turnstile script may load through this policy');
        }
        return input;
      },
    });
    if (!isScriptUrlPolicy(created)) {
      throw new TypeError('The Trusted Types policy has an unexpected shape');
    }
    policy = created;
  }
  return policy.createScriptURL(turnstileScriptUrl);
}

let loading: Promise<TurnstileApi> | null = null;

/**
 * Loads Turnstile's script once per document, only when the recovery page asks for it, and
 * resolves with `window.turnstile`. A failure (blocked, offline, a timeout) rejects and is
 * forgotten, so «Tentar novamente» loads it afresh.
 */
export function loadTurnstile(timeoutMs: number = turnstileLoadTimeoutMs): Promise<TurnstileApi> {
  const ready = readTurnstile();

  if (ready !== null) {
    return Promise.resolve(ready);
  }
  if (loading !== null) {
    return loading;
  }

  let src: unknown;

  try {
    src = scriptUrl();
  } catch (error) {
    return Promise.reject(error instanceof Error ? error : new Error('Turnstile could not be loaded'));
  }

  const promise = new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script');
    const timer = setTimeout(() => {
      fail(new Error('Turnstile did not load in time'));
    }, timeoutMs);

    function fail(error: Error): void {
      clearTimeout(timer);
      script.remove();
      loading = null;
      reject(error);
    }

    script.async = true;
    script.addEventListener('load', () => {
      const api = readTurnstile();

      if (api === null) {
        fail(new Error('Turnstile loaded without its API'));
        return;
      }
      clearTimeout(timer);
      resolve(api);
    });
    script.addEventListener('error', () => {
      fail(new Error('Turnstile could not be loaded'));
    });
    // `Reflect.set`, since the sink takes the policy's TrustedScriptURL, not only a string.
    Reflect.set(script, 'src', src);
    document.head.append(script);
  });

  loading = promise;
  return promise;
}

/** Tests only: forgets the policy and any load, as a new document would. */
export function resetTurnstileLoader(): void {
  policy = null;
  loading = null;
}
