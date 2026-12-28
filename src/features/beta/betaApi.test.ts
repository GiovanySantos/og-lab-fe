import { HttpResponse, http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import request from '../../../contracts/beta/v1/report.request.json';
import { connectSession } from '../../lib/session';
import { recordRequests } from '../../test/authMocks';
import { server } from '../../test/server';
import { createFakeAuthClient } from '../../test/testAuthClient';
import { deliverReport, sendReport, sendTimeoutMs, tokenForReport } from './betaApi';
import { betaReportsPath, parseReportBody } from './betaContract';

const report = parseReportBody(request.body);
if (report === null) {
  throw new Error('The contract’s request is not a report');
}

function answer(status: number, body: Parameters<typeof HttpResponse.json>[0] = { error: 'x' }) {
  server.use(http.post(betaReportsPath, () => HttpResponse.json(body, { status })));
}

afterEach(() => {
  vi.useRealTimers();
});

describe('sending a report', () => {
  it('posts the contract’s body, with the token when there is one', async () => {
    const requests = recordRequests(betaReportsPath);
    await expect(sendReport(report, 'token-1')).resolves.toEqual({ kind: 'stored', reference: 'R-0042' });
    await expect(sendReport(report, null)).resolves.toEqual({ kind: 'stored', reference: 'R-0042' });

    expect(await requests[0]?.json()).toEqual(request.body);
    expect(requests[0]?.headers.get('Authorization')).toBe('Bearer token-1');
    expect(requests[0]?.headers.get('Content-Type')).toBe('application/json');
    expect(requests[1]?.headers.get('Authorization')).toBeNull();
  });

  it('tells a retry from a refusal', async () => {
    answer(201, { reference: 'nope' });
    await expect(sendReport(report, null)).resolves.toEqual({ kind: 'retry' });
    answer(201, 'not json');
    await expect(sendReport(report, null)).resolves.toEqual({ kind: 'retry' });
    for (const status of [429, 503, 500]) {
      answer(status);
      await expect(sendReport(report, null)).resolves.toEqual({ kind: 'retry' });
    }
    for (const status of [400, 403]) {
      answer(status);
      await expect(sendReport(report, null)).resolves.toEqual({ kind: 'refused' });
    }
    answer(422);
    await expect(sendReport(report, null)).resolves.toEqual({ kind: 'image-refused' });
    server.use(http.post(betaReportsPath, () => HttpResponse.error()));
    await expect(sendReport(report, null)).resolves.toEqual({ kind: 'retry' });
  });

  it('gives up on a send that takes too long', async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn<typeof fetch>(
      (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('aborted', 'AbortError'));
          });
        }),
    );
    const result = sendReport(report, null, fetcher);
    await vi.advanceTimersByTimeAsync(sendTimeoutMs);
    await expect(result).resolves.toEqual({ kind: 'retry' });
  });

  it('sends again without the image when og-lab-be refuses it', async () => {
    const bodies: unknown[] = [];
    server.use(
      http.post(betaReportsPath, async ({ request: sent }) => {
        const body: unknown = await sent.json();
        bodies.push(body);
        return bodies.length === 1 ? HttpResponse.json({ error: 'x' }, { status: 422 }) : HttpResponse.json({ reference: 'R-0100' }, { status: 201 });
      }),
    );
    const withImage = { ...report, imageId: '9a1b2c3d-0000-4000-8000-000000000001' };
    await expect(deliverReport(withImage, 't')).resolves.toEqual({ kind: 'stored', reference: 'R-0100' });
    expect(bodies).toEqual([withImage, report]);

    answer(422);
    await expect(deliverReport(report, null)).resolves.toEqual({ kind: 'image-refused' });
  });
});

describe('the token of a report', () => {
  it('is the session’s, or none', async () => {
    await expect(tokenForReport()).resolves.toBeNull();
    connectSession(createFakeAuthClient('student'));
    await expect(tokenForReport()).resolves.toEqual(expect.any(String));
    connectSession(createFakeAuthClient(null));
    await expect(tokenForReport()).resolves.toBeNull();
  });

  it('is none when the session fails or is too slow', async () => {
    const failing = { getAccessToken: () => Promise.reject(new Error('x')), reportUnauthorized: vi.fn(), reportPasswordChangeRequired: vi.fn() };
    connectSession(failing);
    await expect(tokenForReport()).resolves.toBeNull();

    vi.useFakeTimers();
    connectSession({ ...failing, getAccessToken: () => new Promise<string>(() => undefined) });
    const token = tokenForReport(100);
    await vi.advanceTimersByTimeAsync(100);
    await expect(token).resolves.toBeNull();
  });
});
