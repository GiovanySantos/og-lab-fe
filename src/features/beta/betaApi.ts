import { currentSessionLink } from '../../lib/session';
import { type ReportBody, betaReportsPath, parseReference } from './betaContract';

/**
 * What became of one send of a report (contracts/beta/v1/): kept by og-lab-be under `reference`;
 * to try again later (no answer, 429, 503, any other 5xx); refused for its image (422), so it goes
 * again without one; or refused for good (400, 403), which no retry fixes.
 */
export type SendResult =
  | { readonly kind: 'stored'; readonly reference: string }
  | { readonly kind: 'retry' }
  | { readonly kind: 'image-refused' }
  | { readonly kind: 'refused' };

/** How long a send may take before it counts as no answer. */
export const sendTimeoutMs = 20_000;

/**
 * The session's token, when there is one and it comes in time; without it the report goes with no
 * account, which og-lab-be accepts (no image then). The session belongs to the app, so any of its
 * failures only drops the token.
 */
export async function tokenForReport(timeoutMs = 3_000): Promise<string | null> {
  const link = currentSessionLink();
  if (link === null) {
    return null;
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      link.getAccessToken(),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => {
          resolve(null);
        }, timeoutMs);
      }),
    ]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * `POST /beta/reports` with the browser's own `fetch`, never the app's HTTP layer, so a fault there
 * cannot stop a report. A refused token is not reported to the session: og-lab-be stores the
 * report without an account instead.
 */
export async function sendReport(body: ReportBody, token: string | null, fetcher: typeof fetch = fetch): Promise<SendResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, sendTimeoutMs);
  try {
    const response = await fetcher(new URL(betaReportsPath, window.location.origin), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token === null ? {} : { Authorization: `Bearer ${token}` }) },
      body: JSON.stringify(body),
      credentials: 'same-origin',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (response.status === 200 || response.status === 201) {
      const reference = parseReference(await response.json().catch(() => null));
      return reference === null ? { kind: 'retry' } : { kind: 'stored', reference };
    }
    if (response.status === 422) {
      return { kind: 'image-refused' };
    }
    return response.status === 429 || response.status >= 500 ? { kind: 'retry' } : { kind: 'refused' };
  } catch {
    return { kind: 'retry' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Sends `body`, and once more without its image when og-lab-be refuses the image (a pending image
 * expired while the report waited in the outbox, or the session ended).
 */
export async function deliverReport(body: ReportBody, token: string | null, fetcher: typeof fetch = fetch): Promise<SendResult> {
  const result = await sendReport(body, token, fetcher);
  return result.kind === 'image-refused' && body.imageId !== null
    ? sendReport({ ...body, imageId: null }, token, fetcher)
    : result;
}
