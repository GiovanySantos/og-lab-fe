import { getResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import diariesDefault from '../../contracts/diaries/v1/diaries.default.json';
import forbidden from '../../contracts/diaries/v1/forbidden.json';
import imageUnusable from '../../contracts/diaries/v1/image-unusable.json';
import invalidInput from '../../contracts/diaries/v1/invalid-input.json';
import messagesDefault from '../../contracts/diaries/v1/messages.default.json';
import nicknameRequired from '../../contracts/diaries/v1/nickname-required.json';
import notFound from '../../contracts/diaries/v1/not-found.json';
import rateLimited from '../../contracts/diaries/v1/rate-limited.json';
import stale from '../../contracts/diaries/v1/stale.json';
import unavailable from '../../contracts/diaries/v1/unavailable.json';
import unauthorized from '../../contracts/auth/v1/unauthorized.json';
import { diaryPaths } from '../features/diarios/api/diariesApi';
import {
  parseDiaryBody,
  parseDiaryPage,
  parseMessageBody,
  parseMessageChanges,
  parseMessagePage,
  parsePinnedBody,
} from '../features/diarios/api/diariesContract';
import {
  type DiariesScenario,
  type DiaryWriteScenario,
  type MessagesScenario,
  diariesHandlers,
  mockDeleteAs,
  mockDiaryIds,
  mockEditAs,
  mockPostAs,
  mockReported,
  readDiariesScenario,
  readDiaryWriteScenario,
  readMessagesScenario,
  readPinnedScenario,
  resetMockDiaries,
  touchMockDiary,
} from './diariesHandlers';
import { mediaHandlers } from './mediaHandlers';
import { anaId, brunoId, findMockAccount } from './mockDirectory';
import { resetMockProfiles } from './profileHandlers';
import { issueMockSession } from './sessionHandlers';

const northern = diariesDefault.body.diaries[0]?.id ?? '';
const cobalo = diariesDefault.body.diaries[1]?.id ?? '';
const anaMessage = messagesDefault.body.messages[0]?.id ?? '';
const cobaloMessage = messagesDefault.body.messages[1]?.id ?? '';
const missing = '00000000-0000-4000-8000-00000000ffff';

function adminToken(): string {
  const bruno = findMockAccount(brunoId);
  if (bruno !== undefined) {
    bruno.mustChangePassword = false;
  }
  return issueMockSession(brunoId);
}

function request(method: string, path: string, token: string | null, body?: unknown, crossSite = false): Request {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token !== null) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (crossSite) {
    headers['Sec-Fetch-Site'] = 'cross-site';
  }
  return new Request(new URL(path, window.location.origin), {
    method,
    headers,
    body: body === undefined ? null : JSON.stringify(body),
  });
}

async function send(
  sent: Request,
  scenarios: { diaries?: DiariesScenario; messages?: MessagesScenario; writes?: DiaryWriteScenario } = {},
) {
  const response = await getResponse(diariesHandlers({ diaries: 'default', ...scenarios }), sent);
  if (response === undefined) {
    throw new Error(`No handler answered ${sent.method} ${sent.url}`);
  }
  const body: unknown = response.status === 204 ? null : await response.json();
  return { status: response.status, body };
}

const draft = { title: 'Indoor de verão', strains: ['Haze'], visibility: 'members' };

describe('the diaries mock against contracts/diaries/v1', () => {
  it('lists a feed’s changes since a version (readings chosen 15)', async () => {
    const token = issueMockSession();
    resetMockDiaries();
    const changes = (since?: string) =>
      send(request('GET', since === undefined ? diaryPaths.changes(northern) : `${diaryPaths.changes(northern)}?since=${since}`, token));

    expect(parseMessageChanges((await changes()).body)).toEqual({ feedVersion: '0', reset: false, messages: [], deletedIds: [] });
    const posted = mockPostAs(northern, 'zion', 'Nova');
    mockEditAs(cobaloMessage, 'Editada');
    mockEditAs(missing, 'Nada');
    mockDeleteAs(anaMessage);
    const since0 = parseMessageChanges((await changes('0')).body);
    expect(since0.feedVersion).toBe('3');
    expect(since0.messages.map((item) => item.id)).toEqual([cobaloMessage, posted]);
    expect(since0.messages[0]?.canReport).toBe(true);
    expect(since0.deletedIds).toEqual([anaMessage]);
    expect(parseMessageChanges((await changes('3')).body).messages).toEqual([]);
    expect(parseMessageChanges((await changes('9')).body).reset).toBe(true);
    for (const since of ['01', 'x', '-1', '1'.repeat(19)]) {
      expect((await changes(since)).body).toEqual(invalidInput.body);
    }
    expect((await send(request('GET', `${diaryPaths.changes(northern)}?since=1&since=2`, token))).body).toEqual(invalidInput.body);
    expect((await send(request('GET', `${diaryPaths.changes(northern)}?before=1`, token))).body).toEqual(invalidInput.body);
    expect((await send(request('GET', diaryPaths.changes(missing), token))).status).toBe(404);
    expect((await send(request('GET', diaryPaths.changes(northern), token), { messages: 'error' })).status).toBe(503);
  });

  it('reads the scenarios from the query, falling back to the default', () => {
    expect(readDiariesScenario('many')).toBe('many');
    expect(readDiariesScenario('x')).toBe('default');
    expect(readMessagesScenario('empty')).toBe('empty');
    expect(readMessagesScenario(null)).toBe('default');
    expect(readPinnedScenario('none')).toBe('none');
    expect(readPinnedScenario(null)).toBe('default');
    expect(readDiaryWriteScenario('stale')).toBe('stale');
    expect(readDiaryWriteScenario('y')).toBe('default');
  });

  it('lists the diaries newest activity first, searching and filtering', async () => {
    const token = issueMockSession();
    const all = parseDiaryPage((await send(request('GET', diaryPaths.list, token))).body);

    expect(all.diaries).toHaveLength(6);
    expect(all.nextCursor).toBeNull();
    expect(all.diaries.map((diary) => diary.lastActivityAt)).toEqual(
      all.diaries.map((diary) => diary.lastActivityAt).toSorted().toReversed(),
    );
    const mine = parseDiaryPage((await send(request('GET', `${diaryPaths.list}?scope=mine`, token))).body);
    expect(mine.diaries.map((diary) => diary.owner.nickname)).toEqual(['aninha', 'aninha']);
    // Accents and case do not matter, nor the @ of a nickname.
    const byStrain = parseDiaryPage((await send(request('GET', `${diaryPaths.list}?q=GORILLA`, token))).body);
    expect(byStrain.diaries.map((diary) => diary.id)).toEqual([cobalo]);
    const byNick = parseDiaryPage((await send(request('GET', `${diaryPaths.list}?q=%40zion`, token))).body);
    expect(byNick.diaries).toHaveLength(1);
    const byTitle = parseDiaryPage((await send(request('GET', `${diaryPaths.list}?q=mae`, token))).body);
    expect(byTitle.diaries[0]?.title).toBe('Mãe de clones 2026');
    expect(all.diaries.find((diary) => diary.id === cobalo)?.hasNew).toBe(true);
  });

  it('pages a long list and refuses an unknown query', async () => {
    const token = issueMockSession();
    resetMockDiaries('many');
    const first = parseDiaryPage((await send(request('GET', diaryPaths.list, token), { diaries: 'many' })).body);
    expect(first.diaries).toHaveLength(20);
    const second = parseDiaryPage(
      (await send(request('GET', `${diaryPaths.list}?cursor=${first.nextCursor ?? ''}`, token), { diaries: 'many' })).body,
    );
    expect(second.diaries[0]?.id).not.toBe(first.diaries[0]?.id);

    for (const query of ['?sort=new', '?scope=others', '?cursor=zz', '?q=a&q=b', `?q=${'a'.repeat(81)}`]) {
      expect((await send(request('GET', `${diaryPaths.list}${query}`, token))).body).toEqual(invalidInput.body);
    }
  });

  it('answers the error scenarios and refuses a request without a session', async () => {
    const token = issueMockSession();
    expect((await send(request('GET', diaryPaths.list, token), { diaries: 'error' })).body).toEqual(unavailable.body);
    expect((await send(request('GET', diaryPaths.messages(northern), token), { messages: 'error' })).body).toEqual(
      unavailable.body,
    );
    expect((await send(request('GET', diaryPaths.list, null))).body).toEqual(unauthorized.body);
  });

  it('reads one diary and the pinned one', async () => {
    const token = issueMockSession();
    expect(parseDiaryBody((await send(request('GET', diaryPaths.diary(northern), token))).body).isOwner).toBe(true);
    expect((await send(request('GET', diaryPaths.diary(missing), token))).body).toEqual(notFound.body);
    expect((await send(request('GET', diaryPaths.diary('nope'), token))).body).toEqual(invalidInput.body);
    expect(parsePinnedBody((await send(request('GET', diaryPaths.pinned, token))).body)?.id).toBe(northern);

    resetMockDiaries('default', 'default', 'none');
    expect(parsePinnedBody((await send(request('GET', diaryPaths.pinned, token))).body)).toBeNull();
  });

  it('creates a diary, and asks for a nickname first', async () => {
    const token = issueMockSession();
    const created = await send(request('POST', diaryPaths.list, token, draft));
    expect(created.status).toBe(201);
    expect(parseDiaryBody(created.body)).toMatchObject({ title: 'Indoor de verão', isOwner: true, pinned: false });
    expect((await send(request('POST', diaryPaths.list, token, { ...draft, strains: [] }))).body).toEqual(invalidInput.body);

    resetMockProfiles('new');
    expect((await send(request('POST', diaryPaths.list, issueMockSession(), draft))).body).toEqual(nicknameRequired.body);
  });

  it('saves the settings of an owned diary against the version read', async () => {
    const token = issueMockSession();
    const read = parseDiaryBody((await send(request('GET', diaryPaths.diary(northern), token))).body);
    const unchanged = await send(
      request('PUT', diaryPaths.diary(northern), token, { title: read.title, strains: read.strains, visibility: read.visibility, expectedUpdatedAt: read.updatedAt }),
    );
    expect(parseDiaryBody(unchanged.body).updatedAt).toBe(read.updatedAt);

    const saved = parseDiaryBody(
      (await send(request('PUT', diaryPaths.diary(northern), token, { ...draft, expectedUpdatedAt: read.updatedAt }))).body,
    );
    expect(saved.title).toBe('Indoor de verão');
    expect(saved.updatedAt).not.toBe(read.updatedAt);

    touchMockDiary(northern, 'Outra aba');
    expect(
      (await send(request('PUT', diaryPaths.diary(northern), token, { ...draft, expectedUpdatedAt: saved.updatedAt }))).body,
    ).toEqual(stale.body);
    expect((await send(request('PUT', diaryPaths.diary(cobalo), token, { ...draft, expectedUpdatedAt: 'x' }))).body).toEqual(
      forbidden.body,
    );
    expect((await send(request('PUT', diaryPaths.diary(northern), token, draft))).body).toEqual(invalidInput.body);
  });

  it('answers the write scenarios and refuses a cross-site write', async () => {
    const token = issueMockSession();
    const settings = { ...draft, expectedUpdatedAt: 'x' };
    expect((await send(request('PUT', diaryPaths.diary(northern), token, settings), { writes: 'stale' })).body).toEqual(stale.body);
    expect((await send(request('POST', diaryPaths.list, token, draft), { writes: 'stale' })).status).toBe(201);
    expect((await send(request('POST', diaryPaths.list, token, draft), { writes: 'forbidden' })).body).toEqual(forbidden.body);
    expect((await send(request('POST', diaryPaths.list, token, draft), { writes: 'rate-limited' })).body).toEqual(rateLimited.body);
    expect((await send(request('POST', diaryPaths.list, token, draft), { writes: 'error' })).body).toEqual(unavailable.body);
    expect((await send(request('POST', diaryPaths.list, token, draft, true))).body).toEqual(forbidden.body);
  });

  it('keeps one pinned diary per account', async () => {
    const token = issueMockSession();
    const pinned = parseDiaryBody((await send(request('PUT', diaryPaths.pin(cobalo), token, { pinned: true }))).body);
    expect(pinned.pinned).toBe(true);
    expect(parseDiaryBody((await send(request('GET', diaryPaths.diary(northern), token))).body).pinned).toBe(false);
    // Unpinning another diary leaves the pinned one alone.
    await send(request('PUT', diaryPaths.pin(northern), token, { pinned: false }));
    expect(parsePinnedBody((await send(request('GET', diaryPaths.pinned, token))).body)?.id).toBe(cobalo);
    await send(request('PUT', diaryPaths.pin(cobalo), token, { pinned: false }));
    expect(parsePinnedBody((await send(request('GET', diaryPaths.pinned, token))).body)).toBeNull();
    expect((await send(request('PUT', diaryPaths.pin(cobalo), token, { pinned: 'yes' }))).body).toEqual(invalidInput.body);
    expect((await send(request('PUT', diaryPaths.pin(missing), token, { pinned: true }))).body).toEqual(notFound.body);
  });

  it('marks a diary read', async () => {
    const token = issueMockSession();
    expect((await send(request('POST', diaryPaths.read(cobalo), token))).status).toBe(204);
    expect(parseDiaryBody((await send(request('GET', diaryPaths.diary(cobalo), token))).body).hasNew).toBe(false);
    expect((await send(request('POST', diaryPaths.read(missing), token))).body).toEqual(notFound.body);
  });

  it('deletes a diary for its owner or an admin only', async () => {
    const ana = issueMockSession();
    expect((await send(request('DELETE', diaryPaths.diary(cobalo), ana))).body).toEqual(forbidden.body);
    expect((await send(request('DELETE', diaryPaths.diary(northern), ana))).status).toBe(204);
    expect(mockDiaryIds()).not.toContain(northern);
    expect(parsePinnedBody((await send(request('GET', diaryPaths.pinned, ana))).body)).toBeNull();
    expect((await send(request('DELETE', diaryPaths.diary(cobalo), adminToken()))).status).toBe(204);
    expect((await send(request('DELETE', diaryPaths.diary(missing), ana))).body).toEqual(notFound.body);
  });

  it('pages the feed newest page first, each page oldest first', async () => {
    const token = issueMockSession();
    resetMockDiaries('default', 'many');
    const latest = parseMessagePage((await send(request('GET', diaryPaths.messages(northern), token))).body);
    expect(latest.messages).toHaveLength(30);
    expect(latest.messages.at(-1)?.text).toBe('Mensagem 75 do diário.');
    const older = parseMessagePage(
      (await send(request('GET', `${diaryPaths.messages(northern)}?before=${latest.nextBefore ?? ''}`, token))).body,
    );
    expect(older.messages.at(-1)?.text).toBe('Mensagem 45 do diário.');
    expect((await send(request('GET', `${diaryPaths.messages(northern)}?after=p0`, token))).body).toEqual(invalidInput.body);
    expect((await send(request('GET', diaryPaths.messages(missing), token))).body).toEqual(notFound.body);
  });

  it('sends, edits, deletes and reports messages by who may', async () => {
    const ana = issueMockSession();
    const feed = parseMessagePage((await send(request('GET', diaryPaths.messages(northern), ana))).body);
    expect(feed.messages.find((message) => message.id === anaMessage)).toMatchObject({ canEdit: true, canReport: false });
    expect(feed.messages.find((message) => message.id === cobaloMessage)).toMatchObject({ canEdit: false, canDelete: true });

    const sent = await send(request('POST', diaryPaths.messages(northern), ana, { text: ' Linha 1\nLinha 2 ' }));
    expect(sent.status).toBe(201);
    expect(parseMessageBody(sent.body).text).toBe('Linha 1\nLinha 2');
    expect((await send(request('POST', diaryPaths.messages(northern), ana, { text: ' ' }))).body).toEqual(invalidInput.body);
    expect((await send(request('POST', diaryPaths.messages(missing), ana, { text: 'oi' }))).body).toEqual(notFound.body);

    const edited = parseMessageBody(
      (await send(request('PUT', diaryPaths.message(northern, anaMessage), ana, { text: 'Corrigido' }))).body,
    );
    expect(edited.editedAt).not.toBeNull();
    expect((await send(request('PUT', diaryPaths.message(northern, cobaloMessage), ana, { text: 'x' }))).body).toEqual(
      forbidden.body,
    );
    expect((await send(request('PUT', diaryPaths.message(northern, anaMessage), ana, { text: '' }))).body).toEqual(
      invalidInput.body,
    );
    expect((await send(request('PUT', diaryPaths.message(northern, missing), ana, { text: 'x' }))).body).toEqual(notFound.body);
    expect((await send(request('PUT', diaryPaths.message(missing, anaMessage), ana, { text: 'x' }))).body).toEqual(notFound.body);

    expect((await send(request('POST', diaryPaths.reports(northern, anaMessage), ana))).body).toEqual(forbidden.body);
    const bruno = adminToken();
    expect((await send(request('POST', diaryPaths.reports(northern, anaMessage), bruno))).status).toBe(204);
    expect(mockReported(brunoId, anaMessage)).toBe(true);
    expect(mockReported(anaId, anaMessage)).toBe(false);
    expect((await send(request('POST', diaryPaths.reports(northern, 'x'), bruno))).body).toEqual(invalidInput.body);

    // The diary's owner deletes another member's message; the other member cannot delete hers.
    expect((await send(request('DELETE', diaryPaths.message(northern, anaMessage), bruno))).body).toEqual(forbidden.body);
    expect((await send(request('DELETE', diaryPaths.message(northern, cobaloMessage), ana))).status).toBe(204);
    expect((await send(request('DELETE', diaryPaths.message(northern, cobaloMessage), ana))).body).toEqual(notFound.body);

    resetMockProfiles('new');
    expect((await send(request('POST', diaryPaths.messages(northern), issueMockSession(), { text: 'oi' }))).body).toEqual(
      nicknameRequired.body,
    );
  });

  it('posts a message with a pending message image once, and lets its text be empty (readings chosen 19)', async () => {
    const ana = issueMockSession();
    const uploaded = await getResponse(
      mediaHandlers(),
      new Request(new URL('/media/images?use=message', window.location.origin), {
        method: 'POST',
        headers: { 'Content-Type': 'image/png', Authorization: `Bearer ${ana}` },
        body: new Uint8Array([1, 2, 3]),
      }),
    );
    const upload: unknown = await uploaded?.json();
    const imageId = typeof upload === 'object' && upload !== null && 'image' in upload && typeof upload.image === 'object' && upload.image !== null && 'id' in upload.image ? String(upload.image.id) : '';

    const sent = await send(request('POST', diaryPaths.messages(northern), ana, { text: '  ', imageId }));
    expect(sent.status).toBe(201);
    const message = parseMessageBody(sent.body);
    expect(message).toMatchObject({ text: '', image: { id: imageId, width: 2048, height: 1536 } });
    // Attached already: the same answer as for any other id.
    expect((await send(request('POST', diaryPaths.messages(northern), ana, { text: 'x', imageId }))).body).toEqual(imageUnusable.body);
    expect((await send(request('POST', diaryPaths.messages(northern), ana, { text: 'x', imageId: missing }))).body).toEqual(imageUnusable.body);
    expect((await send(request('POST', diaryPaths.messages(northern), ana, { text: 'x', imageId: imageId.toUpperCase() }))).body).toEqual(invalidInput.body);
    expect((await send(request('POST', diaryPaths.messages(northern), ana, { text: 'x', imageId: 7 }))).body).toEqual(invalidInput.body);
    expect((await send(request('POST', diaryPaths.messages(northern), ana, { text: 'x', other: 1 }))).body).toEqual(invalidInput.body);

    // An edit may empty the text of a message with an image only.
    const emptied = parseMessageBody((await send(request('PUT', diaryPaths.message(northern, message.id), ana, { text: 'Legenda' }))).body);
    expect(emptied.text).toBe('Legenda');
    expect(parseMessageBody((await send(request('PUT', diaryPaths.message(northern, message.id), ana, { text: '' }))).body).text).toBe('');
    expect((await send(request('PUT', diaryPaths.message(northern, anaMessage), ana, { text: '' }))).body).toEqual(invalidInput.body);

    // The feed carries it; the image's bytes are what was sent.
    const feed = parseMessagePage((await send(request('GET', diaryPaths.messages(northern), ana))).body);
    expect(feed.messages.find((item) => item.id === message.id)?.image?.id).toBe(imageId);
    const bytes = await getResponse(mediaHandlers(), new Request(new URL(`/media/images/${imageId}`, window.location.origin)));
    expect(new Uint8Array(await bytes?.arrayBuffer() ?? new ArrayBuffer(0))).toEqual(new Uint8Array([1, 2, 3]));
    expect(bytes?.headers.get('Content-Type')).toBe('image/png');
  });
});
