import { getResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import unauthorized from '../../contracts/auth/v1/unauthorized.json';
import forbidden from '../../contracts/media/v1/forbidden.json';
import invalidInput from '../../contracts/media/v1/invalid-input.json';
import paused from '../../contracts/media/v1/paused.json';
import ceilingTooLow from '../../contracts/media/v1/space.ceiling-too-low.json';
import spaceDefault from '../../contracts/media/v1/space.default.json';
import spacePaused from '../../contracts/media/v1/space.paused.json';
import uploadsOpen from '../../contracts/media/v1/uploads.open.json';
import uploadsPaused from '../../contracts/media/v1/uploads.paused.json';
import { parseMediaSpace } from '../features/media/api/mediaContract';
import { devHandlers } from './devHandlers';
import { mediaHandlers, mockMediaSpace, readMediaScenario, resetMockMedia } from './mediaHandlers';
import { brunoId, findMockAccount } from './mockDirectory';
import { issueMockSession } from './sessionHandlers';

function adminToken(): string {
  const bruno = findMockAccount(brunoId);
  if (bruno !== undefined) {
    bruno.mustChangePassword = false;
  }
  return issueMockSession(brunoId);
}

function request(method: string, path: string, token: string | null, body?: BodyInit, type = 'application/json'): Request {
  const headers: Record<string, string> = { 'Content-Type': type };
  if (token !== null) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return new Request(new URL(path, window.location.origin), { method, headers, body: body ?? null });
}

const handlers = mediaHandlers();

describe('the media mock, reading 8', () => {
  it('reads the scenario from the address, «open» by default', () => {
    expect(readMediaScenario('paused')).toBe('paused');
    expect(readMediaScenario('warning')).toBe('warning');
    expect(readMediaScenario('bloqueado')).toBe('open');
    expect(readMediaScenario(null)).toBe('open');
  });

  it('says whether uploads are paused to any live session, and 401 without one', async () => {
    const open = await getResponse(handlers, request('GET', '/media/uploads', issueMockSession()));
    await expect(open?.json()).resolves.toEqual(uploadsOpen.body);

    resetMockMedia('paused');
    const shut = await getResponse(handlers, request('GET', '/media/uploads', issueMockSession()));
    await expect(shut?.json()).resolves.toEqual(uploadsPaused.body);

    const anonymous = await getResponse(handlers, request('GET', '/media/uploads', null));
    expect(anonymous?.status).toBe(unauthorized.status);
    const expired = await getResponse(mediaHandlers({ session: 'expired' }), request('GET', '/media/uploads', issueMockSession()));
    expect(expired?.status).toBe(unauthorized.status);
  });

  it('answers the space to an admin only', async () => {
    const admin = await getResponse(handlers, request('GET', '/admin/media/space', adminToken()));
    await expect(admin?.json()).resolves.toEqual(spaceDefault.body);

    const member = await getResponse(handlers, request('GET', '/admin/media/space', issueMockSession()));
    expect(member?.status).toBe(forbidden.status);
    await expect(member?.json()).resolves.toEqual(forbidden.body);

    const write = await getResponse(handlers, request('PUT', '/admin/media/space', issueMockSession(), JSON.stringify({ ceilingBytes: 9e9, held: false })));
    expect(write?.status).toBe(forbidden.status);
    const anonymous = await getResponse(handlers, request('PUT', '/admin/media/space', null));
    expect(anonymous?.status).toBe(unauthorized.status);
  });

  it('refuses a decision outside the contract, and one that releases nothing', async () => {
    resetMockMedia('paused');
    const put = async (body: string) => getResponse(handlers, request('PUT', '/admin/media/space', adminToken(), body));

    for (const body of ['{}', 'x', JSON.stringify({ ceilingBytes: 999_999_999, held: false }), JSON.stringify({ ceilingBytes: 9e9, held: 'no' }), JSON.stringify({ ceilingBytes: 9.5e9 + 0.5, held: false })]) {
      expect((await put(body))?.status).toBe(invalidInput.status);
    }
    const tooLow = await put(JSON.stringify({ ceilingBytes: 9e9, held: false }));
    expect(tooLow?.status).toBe(ceilingTooLow.status);
    await expect(tooLow?.json()).resolves.toEqual(ceilingTooLow.body);
    expect(mockMediaSpace()).toEqual(parseMediaSpace(spacePaused.body));

    const kept = await put(JSON.stringify({ ceilingBytes: 9e9, held: true }));
    expect(parseMediaSpace(await kept?.json()).state).toBe('paused');

    const warning = await put(JSON.stringify({ ceilingBytes: 1e10, held: false }));
    const space = parseMediaSpace(await warning?.json());
    expect(space).toMatchObject({ state: 'warning', ceilingBytes: 1e10, held: false });
    expect(space.lastDecision).toMatchObject({ by: 'Bruno Lima', ceilingBytes: 1e10, held: false });
  });

  it('answers paused.json to an upload while paused, after checking its inputs', async () => {
    resetMockMedia('paused');
    const image = new Uint8Array(16);

    const refused = await getResponse(handlers, request('POST', '/media/images?use=avatar', issueMockSession(), image, 'image/png'));
    expect(refused?.status).toBe(paused.status);
    await expect(refused?.json()).resolves.toEqual(paused.body);
    const invalid = await getResponse(handlers, request('POST', '/media/images?use=banner', issueMockSession(), image, 'image/png'));
    expect(invalid?.status).toBe(invalidInput.status);

    resetMockMedia();
    const sent = await getResponse(handlers, request('POST', '/media/images?use=avatar', issueMockSession(), image, 'image/png'));
    expect(sent?.status).toBe(201);
  });

  it('serves the routes from the development handlers too', async () => {
    const served = await getResponse(devHandlers(new URLSearchParams('media=paused'), 'mock'), request('GET', '/admin/media/space', adminToken()));
    expect(served?.status).toBe(200);
  });
});
