// The local GoTrue is a real `node:http` server here, so this file proves the wiring of the
// `local` branch. Node's types reach it through `tsconfig.test-node.json`.
import { type IncomingMessage, createServer } from 'node:http';

import { getResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import coursesDefault from '../../contracts/academy/v1/courses.default.json';
import unauthorized from '../../contracts/auth/v1/unauthorized.json';
import { academyPaths } from '../features/academia/api/academyQueries';
import { type DevAuthSource, readDevAuthSource } from '../features/auth/authConfig';
import { devHandlers } from './devHandlers';
import { issueMockSession } from './mockSessions';

const publishableKey = 'sb_publishable_local_test';
const knownToken = 'local-access-token-1';

interface SeenRequest {
  readonly method: string | undefined;
  readonly path: string | undefined;
  readonly apikey: string | undefined;
  readonly authorization: string | undefined;
}

function header(request: IncomingMessage, name: string): string | undefined {
  const value = request.headers[name];
  return typeof value === 'string' ? value : undefined;
}

/** The local GoTrue's `GET /auth/v1/user`, on 127.0.0.1: it knows one token and records every request. */
async function startStandIn() {
  const seen: SeenRequest[] = [];

  const standIn = createServer((request, response) => {
    const authorization = header(request, 'authorization');
    seen.push({ method: request.method, path: request.url, apikey: header(request, 'apikey'), authorization });

    const live = authorization === `Bearer ${knownToken}`;
    response.writeHead(live ? 200 : 403, { 'Content-Type': 'application/json' });
    response.end(
      JSON.stringify(live ? { id: '00000000-0000-4000-8000-000000000001' } : { code: 'bad_jwt' }),
    );
  });

  await new Promise<void>((resolve) => {
    standIn.listen(0, '127.0.0.1', resolve);
  });
  const address = standIn.address();
  if (address === null || typeof address === 'string') {
    throw new Error('The stand-in has no TCP address');
  }

  return {
    url: `http://127.0.0.1:${String(address.port)}`,
    seen,
    close: () =>
      new Promise<void>((resolve) => {
        standIn.closeAllConnections();
        standIn.close(() => {
          resolve();
        });
      }),
  };
}

let standIn: Awaited<ReturnType<typeof startStandIn>>;
let localSource: DevAuthSource;

function coursesRequest(token: string): Request {
  return new Request(new URL(academyPaths.courses, window.location.origin), {
    headers: { Authorization: `Bearer ${token}` },
  });
}

beforeEach(async () => {
  standIn = await startStandIn();
  localSource = readDevAuthSource({
    VITE_SUPABASE_URL: standIn.url,
    VITE_SUPABASE_PUBLISHABLE_KEY: publishableKey,
  });
});

afterEach(async () => {
  await standIn.close();
});

describe('devHandlers with the local Supabase', () => {
  it('serves the fixtures to a token the local GoTrue knows, after asking it', async () => {
    expect(localSource.kind).toBe('local');

    const response = await getResponse(
      devHandlers(new URLSearchParams(), localSource),
      coursesRequest(knownToken),
    );

    expect(response?.status).toBe(200);
    await expect(response?.json()).resolves.toEqual(coursesDefault.body);
    expect(standIn.seen).toEqual([
      { method: 'GET', path: '/auth/v1/user', apikey: publishableKey, authorization: `Bearer ${knownToken}` },
    ]);
  });

  it('refuses a live token of the auth mock, because the local GoTrue decides', async () => {
    const mockToken = issueMockSession().accessToken;

    const response = await getResponse(
      devHandlers(new URLSearchParams(), localSource),
      coursesRequest(mockToken),
    );

    expect(response?.status).toBe(unauthorized.status);
    await expect(response?.json()).resolves.toEqual(unauthorized.body);
    expect(standIn.seen.map((request) => request.authorization)).toEqual([`Bearer ${mockToken}`]);
  });
});
