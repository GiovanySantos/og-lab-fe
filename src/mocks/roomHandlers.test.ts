import { getResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import forbidden from '../../contracts/creator-rooms/v1/forbidden.json';
import imageUnusable from '../../contracts/creator-rooms/v1/image-unusable.json';
import invalidInput from '../../contracts/creator-rooms/v1/invalid-input.json';
import notFound from '../../contracts/creator-rooms/v1/not-found.json';
import rateLimited from '../../contracts/creator-rooms/v1/rate-limited.json';
import unavailable from '../../contracts/creator-rooms/v1/unavailable.json';
import uploadDefault from '../../contracts/media/v1/upload.default.json';
import { roomPaths } from '../features/parceiros/room/roomApi';
import { parseRoomChanges, parseRoomMessageBody, parseRoomMessagePage } from '../features/parceiros/room/roomContract';
import { addOverride } from './accessStore';
import { resetMockMedia } from './mediaHandlers';
import { anaId, brunoId } from './mockDirectory';
import { type PartnerWriteScenario, type PartnersScenario, mockPauseSpace, resetMockPartners } from './partnersHandlers';
import { roomHandlers } from './roomHandlers';
import { canalRoomId, mockRoomPostAs, mockRoomReports, roomPageSize } from './roomStore';
import { issueMockSession } from './sessionHandlers';

const growbox = '7a1c0e2f-3b4d-4e5f-8a6b-0c1d2e3f4a01';
const cobaloMessage = 'c1a2b3c4-d5e6-4f7a-8b9c-0d1e2f3a4b03';
const anaMessage = 'c1a2b3c4-d5e6-4f7a-8b9c-0d1e2f3a4b02';
const missing = '00000000-0000-4000-8000-00000000ffff';

async function send(
  method: string,
  path: string,
  body?: unknown,
  scenarios: { partners?: PartnersScenario; writes?: PartnerWriteScenario } = {},
  options: { readonly crossSite?: boolean; readonly token?: string } = {},
) {
  const headers: Record<string, string> = { Authorization: `Bearer ${options.token ?? issueMockSession()}`, 'Content-Type': 'application/json' };
  if (options.crossSite === true) {
    headers['Sec-Fetch-Site'] = 'cross-site';
  }
  const response = await getResponse(
    roomHandlers({ partners: 'default', ...scenarios }),
    new Request(new URL(path, window.location.origin), {
      method,
      headers,
      body: body === undefined ? null : typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
  if (response === undefined) {
    throw new Error(`No handler answered ${method} ${path}`);
  }
  const data: unknown = response.status === 204 ? null : await response.json();
  return { status: response.status, body: data };
}

const refusedWith = (fixture: { readonly status: number; readonly body: unknown }) => ({ status: fixture.status, body: fixture.body });

describe('the creator rooms mock against contracts/creator-rooms/v1', () => {
  it('reads the room page by page, and its changes', async () => {
    for (let index = 0; index < roomPageSize; index += 1) {
      mockRoomPostAs(canalRoomId, 'zion', `Mensagem ${String(index + 1)}.`);
    }
    const newest = parseRoomMessagePage((await send('GET', roomPaths.messages(canalRoomId))).body);
    expect(newest.messages).toHaveLength(roomPageSize);
    expect(newest.nextBefore).not.toBeNull();
    const older = parseRoomMessagePage((await send('GET', `${roomPaths.messages(canalRoomId)}?before=${newest.nextBefore ?? ''}`)).body);
    expect(older.messages.map((message) => message.isCreator)).toEqual([true, false, false, true]);
    expect(older.nextBefore).toBeNull();
    expect(await send('GET', `${roomPaths.messages(canalRoomId)}?before=m.${missing}`)).toEqual(refusedWith(invalidInput));
    expect(await send('GET', `${roomPaths.messages(canalRoomId)}?before=x&x=1`)).toEqual(refusedWith(invalidInput));
    expect(await send('GET', `${roomPaths.messages(canalRoomId)}?before=${'a'.repeat(201)}`)).toEqual(refusedWith(invalidInput));

    const version = parseRoomChanges((await send('GET', roomPaths.changes(canalRoomId))).body);
    expect(version).toMatchObject({ reset: false, messages: [], deletedIds: [] });
    const since = Number(version.feedVersion) - 1;
    expect(parseRoomChanges((await send('GET', `${roomPaths.changes(canalRoomId)}?since=${String(since)}`)).body).messages).toHaveLength(1);
    expect(parseRoomChanges((await send('GET', `${roomPaths.changes(canalRoomId)}?since=9999`)).body).reset).toBe(true);
    expect(parseRoomChanges((await send('GET', `${roomPaths.changes(canalRoomId)}?since=0`)).body).reset).toBe(false);
    expect(await send('GET', `${roomPaths.changes(canalRoomId)}?since=01`)).toEqual(refusedWith(invalidInput));
  });

  it('writes, edits, deletes and reports as the contract’s readers may', async () => {
    const created = await send('POST', roomPaths.messages(canalRoomId), { text: '  Nova.  ' });
    expect(created.status).toBe(201);
    const message = parseRoomMessageBody(created.body);
    expect(message).toMatchObject({ text: 'Nova.', author: { nickname: 'aninha' }, canEdit: true, canDelete: true, canReport: false });

    expect(parseRoomMessageBody((await send('PUT', roomPaths.message(canalRoomId, message.id), { text: 'Editada.' })).body).editedAt).not.toBeNull();
    expect(await send('PUT', roomPaths.message(canalRoomId, cobaloMessage), { text: 'Não é minha.' })).toEqual(refusedWith(forbidden));
    expect(await send('PUT', roomPaths.message(canalRoomId, missing), { text: 'x' })).toEqual(refusedWith(notFound));
    expect(await send('DELETE', roomPaths.message(canalRoomId, cobaloMessage))).toEqual(refusedWith(forbidden));
    expect(await send('DELETE', roomPaths.message(canalRoomId, missing))).toEqual(refusedWith(notFound));
    expect((await send('DELETE', roomPaths.message(canalRoomId, message.id))).status).toBe(204);

    expect(await send('POST', roomPaths.reports(canalRoomId, anaMessage))).toEqual(refusedWith(forbidden));
    expect(await send('POST', roomPaths.reports(canalRoomId, missing))).toEqual(refusedWith(notFound));
    expect(await send('POST', roomPaths.reports(canalRoomId, cobaloMessage), { x: 1 })).toEqual(refusedWith(invalidInput));
    expect((await send('POST', roomPaths.reports(canalRoomId, cobaloMessage))).status).toBe(204);
    expect((await send('POST', roomPaths.reports(canalRoomId, cobaloMessage))).status).toBe(204);
    expect(mockRoomReports()[0]?.reports.map((report) => report.reporter)).toEqual(['zion', 'aninha']);
  });

  it('posts a message with a pending message image once, its text then optional, and keeps the image on edits', async () => {
    resetMockMedia();
    const imageId = uploadDefault.body.image.id;
    const created = await send('POST', roomPaths.messages(canalRoomId), { text: '  ', imageId });
    expect(created.status).toBe(201);
    const message = parseRoomMessageBody(created.body);
    expect(message).toMatchObject({ text: '', image: { id: imageId } });

    expect(await send('POST', roomPaths.messages(canalRoomId), { text: 'De novo', imageId })).toEqual(refusedWith(imageUnusable));
    expect(await send('POST', roomPaths.messages(canalRoomId), { text: 'x', imageId: imageId.toUpperCase() })).toEqual(refusedWith(invalidInput));
    expect(await send('POST', roomPaths.messages(canalRoomId), { text: 'x', imageId: 3 })).toEqual(refusedWith(invalidInput));
    expect(await send('POST', roomPaths.messages(canalRoomId), { text: 'a'.repeat(4001), imageId })).toEqual(refusedWith(invalidInput));

    const edited = await send('PUT', roomPaths.message(canalRoomId, message.id), { text: 'Legenda' });
    expect(parseRoomMessageBody(edited.body)).toMatchObject({ text: 'Legenda', image: { id: imageId } });
    expect(parseRoomMessageBody((await send('PUT', roomPaths.message(canalRoomId, message.id), { text: '' })).body).text).toBe('');
  });

  it('refuses malformed input before anything else', async () => {
    for (const body of [{ text: '' }, { text: 'a'.repeat(4001) }, { text: 'a\u200bb' }, { text: 1 }, { text: 'x', y: 1 }, '{', 'x'.repeat(17_000)]) {
      expect(await send('POST', roomPaths.messages(canalRoomId), body)).toEqual(refusedWith(invalidInput));
    }
    expect(await send('GET', roomPaths.messages('x'))).toEqual(refusedWith(invalidInput));
    expect(await send('DELETE', roomPaths.message(canalRoomId, 'x'))).toEqual(refusedWith(invalidInput));
    expect(await send('PUT', roomPaths.message(canalRoomId, anaMessage), { text: '' })).toEqual(refusedWith(invalidInput));
  });

  it('answers not-found outside an open creator’s room, and forbidden without the section', async () => {
    expect(await send('GET', roomPaths.messages(growbox))).toEqual(refusedWith(notFound));
    expect(await send('GET', roomPaths.messages(missing))).toEqual(refusedWith(notFound));
    mockPauseSpace(canalRoomId);
    expect(await send('GET', roomPaths.messages(canalRoomId))).toEqual(refusedWith(notFound));
    resetMockPartners();

    addOverride(brunoId, anaId, { targetId: 'parceiros.criadores', action: 'view', effect: 'deny', reason: 'Teste.', expiresAt: null });
    expect(await send('GET', roomPaths.messages(canalRoomId), undefined, {}, { token: issueMockSession(anaId) })).toEqual(refusedWith(forbidden));
  });

  it('follows the Parceiros scenarios', async () => {
    expect(await send('GET', roomPaths.messages(canalRoomId), undefined, { partners: 'error' })).toEqual(refusedWith(unavailable));
    expect(await send('POST', roomPaths.messages(canalRoomId), { text: 'x' }, { writes: 'forbidden' })).toEqual(refusedWith(forbidden));
    expect(await send('POST', roomPaths.messages(canalRoomId), { text: 'x' }, {}, { crossSite: true })).toEqual(refusedWith(forbidden));
    expect(await send('POST', roomPaths.messages(canalRoomId), { text: 'x' }, { writes: 'rate-limited' })).toEqual(refusedWith(rateLimited));
    expect(await send('POST', roomPaths.messages(canalRoomId), { text: 'x' }, { writes: 'error' })).toEqual(refusedWith(unavailable));
    resetMockPartners('empty');
    expect(await send('GET', roomPaths.messages(canalRoomId))).toEqual(refusedWith(notFound));
  });
});
