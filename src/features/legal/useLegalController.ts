import { useQuery } from '@tanstack/react-query';

import { TimeoutError, requestTimeoutMs } from '../../lib/http';
import { type LegalController, legalConfigPath, parseLegalConfig } from '../../lib/legalConfig';

/**
 * Who operates this installation, from the hosting Worker (`GET /app-config/legal`): public, read
 * at runtime, never built into the code. Rejects on any other answer, a timeout or `signal`.
 */
export async function fetchLegalController(signal: AbortSignal, timeoutMs: number = requestTimeoutMs): Promise<LegalController> {
  const controller = new AbortController();
  const abort = () => {
    controller.abort(signal.reason);
  };
  const timer = setTimeout(() => {
    controller.abort(new TimeoutError(`${legalConfigPath}: no response after ${String(timeoutMs)} ms`));
  }, timeoutMs);

  signal.addEventListener('abort', abort, { once: true });
  try {
    const response = await fetch(new URL(legalConfigPath, window.location.origin), {
      headers: { Accept: 'application/json' },
      credentials: 'same-origin',
      cache: 'no-store',
      signal: controller.signal,
    });
    const parsed = parseLegalConfig(response.ok ? await response.json() : null);

    if (parsed === null) {
      throw new Error(`${legalConfigPath}: off-contract answer`);
    }
    return parsed;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', abort);
  }
}

export const legalControllerKey = ['app-config', 'legal'] as const;

/** The operator, for the privacy notice and the terms; the pages show «a informar» for what is unset or unread. */
export function useLegalController() {
  return useQuery({
    queryKey: legalControllerKey,
    queryFn: ({ signal }) => fetchLegalController(signal),
    staleTime: Infinity,
  });
}
