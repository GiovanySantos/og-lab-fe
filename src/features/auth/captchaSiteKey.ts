import { TimeoutError, requestTimeoutMs } from '../../lib/http';
import { hasExactKeys } from '../../lib/json';
import { captchaConfigPath, isTurnstileSiteKey } from '../../lib/turnstile';

/**
 * The environment's Turnstile site key, from the hosting Worker (`GET /app-config/captcha`,
 * `{ "siteKey": string }`): public, but delivered at runtime, never built into the code. Rejects
 * on any other answer, a timeout or `signal`.
 */
export async function fetchCaptchaSiteKey(signal: AbortSignal, timeoutMs: number = requestTimeoutMs): Promise<string> {
  const controller = new AbortController();
  const abort = () => {
    controller.abort(signal.reason);
  };
  const timer = setTimeout(() => {
    controller.abort(new TimeoutError(`${captchaConfigPath}: no response after ${String(timeoutMs)} ms`));
  }, timeoutMs);

  signal.addEventListener('abort', abort, { once: true });
  try {
    const response = await fetch(new URL(captchaConfigPath, window.location.origin), {
      headers: { Accept: 'application/json' },
      credentials: 'same-origin',
      cache: 'no-store',
      signal: controller.signal,
    });
    const data: unknown = response.ok ? await response.json() : null;

    if (!hasExactKeys(data, ['siteKey']) || !isTurnstileSiteKey(data['siteKey'])) {
      throw new Error(`${captchaConfigPath}: no site key`);
    }
    return data['siteKey'];
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', abort);
  }
}
