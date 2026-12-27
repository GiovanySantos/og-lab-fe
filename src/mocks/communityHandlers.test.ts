import { getResponse } from 'msw';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import unauthorized from '../../contracts/auth/v1/unauthorized.json';
import forbidden from '../../contracts/community/v1/forbidden.json';
import groupTaken from '../../contracts/community/v1/group-taken.json';
import imageUnusable from '../../contracts/community/v1/image-unusable.json';
import invalidInput from '../../contracts/community/v1/invalid-input.json';
import managedDefault from '../../contracts/community/v1/managed.default.json';
import messagesDefault from '../../contracts/community/v1/messages.default.json';
import nameTaken from '../../contracts/community/v1/name-taken.json';
import nicknameRequired from '../../contracts/community/v1/nickname-required.json';
import notFound from '../../contracts/community/v1/not-found.json';
import pinnedDefault from '../../contracts/community/v1/pinned.default.json';
import pinsFull from '../../contracts/community/v1/pins-full.json';
import rateLimited from '../../contracts/community/v1/rate-limited.json';
import tabDefault from '../../contracts/community/v1/tab.default.json';
import tabsDefault from '../../contracts/community/v1/tabs.default.json';
import unavailable from '../../contracts/community/v1/unavailable.json';
import reportsDefault from '../../contracts/diaries/v1/reports.default.json';
import codeRequired from '../../contracts/second-factor/v1/code-required.json';
import { communityPaths } from '../features/comunidade/api/communityPaths';
import {
  parseCommunityChanges,
  parseCommunityMessageBody,
  parseCommunityMessagePage,
  parseManagedTabBody,
  parseManagedTabs,
  parsePinnedTabs,
  parseTabBody,
  parseTabsBody,
} from '../features/comunidade/api/communityContract';
import { discussionPaths } from '../features/discussoes/api/discussionPaths';
import { addOverride } from './accessStore';
import {
  type CommunityScenario,
  type CommunityWriteScenario,
  communityHandlers,
  mockCommunityRemovals,
  mockCommunityReportQueue,
  mockCommunityReported,
  mockPostAs,
  mockResolveCommunityReport,
  readCommunityScenario,
  readCommunityWriteScenario,
  resetMockCommunity,
} from './communityHandlers';
import { discussionsHandlers } from './discussionsHandlers';
import { mediaHandlers } from './mediaHandlers';
import { anaId, brunoId, findMockAccount } from './mockDirectory';
import { resetMockProfiles } from './profileHandlers';
import { resetMockSecondFactor } from './secondFactorStore';
import { issueMockSession } from './sessionHandlers';

const feedTab = tabDefault.body.tab.id;
const [zionMessage, cobaloPhoto, removedMessage, anaMessage] = messagesDefault.body.messages;
const zionId = zionMessage?.id ?? '';
const anaMessageId = anaMessage?.id ?? '';
const removedId = removedMessage?.id ?? '';
const missing = '00000000-0000-4000-8000-00000000ffff';
const reported = reportsDefault.body.reports.find((entry) => entry.source === 'community');
const reportedId = reported?.messageId ?? '';

function adminToken(): string {
  const bruno = findMockAccount(brunoId);
  if (bruno !== undefined) {
    bruno.mustChangePassword = false;
  }
  return issueMockSession(brunoId);
}

/** Ana with `moderate` on Comunidade, as the Moderador function would give her. */
function moderatorToken(): string {
  addOverride(brunoId, anaId, { targetId: 'comunidade', action: 'moderate', effect: 'allow', reason: 'Teste.', expiresAt: null });
  return issueMockSession(anaId);
}

function request(method: string, path: string, token: string | null, body?: unknown, crossSite = false): Request {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token !== null) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (crossSite) {
    headers['Sec-Fetch-Site'] = 'cross-site';
  }
  return new Request(new URL(path, window.location.origin), { method, headers, body: body === undefined ? null : JSON.stringify(body) });
}

/** Sends an image with `use=message` as `token`, as the composer does, and gives back its id. */
async function uploadMessageImage(token: string): Promise<string> {
  const uploaded = await getResponse(
    mediaHandlers(),
    new Request(new URL('/media/images?use=message', window.location.origin), {
      method: 'POST',
      headers: { 'Content-Type': 'image/png', Authorization: `Bearer ${token}` },
      body: new Uint8Array([1, 2, 3]),
    }),
  );
  const body: unknown = await uploaded?.json();
  return typeof body === 'object' && body !== null && 'image' in body && typeof body.image === 'object' && body.image !== null && 'id' in body.image
    ? String(body.image.id)
    : '';
}

async function send(sent: Request, scenarios: { community?: CommunityScenario; writes?: CommunityWriteScenario; session?: 'expired' } = {}) {
  const response = await getResponse(communityHandlers({ community: 'default', ...scenarios }), sent);
  if (response === undefined) {
    throw new Error(`No handler answered ${sent.method} ${sent.url}`);
  }
  const body: unknown = response.status === 204 ? null : await response.json();
  return { status: response.status, body, headers: response.headers };
}

const tabs = async (token: string) => parseTabsBody((await send(request('GET', communityPaths.tabs, token))).body);
const feed = async (token: string, tabId = feedTab) =>
  parseCommunityMessagePage((await send(request('GET', communityPaths.messages(tabId), token))).body).messages;

/** «New» looks back a week from now: pin the clock to the fixtures' week, so the tests do not age. */
function fixtureWeek(): void {
  vi.useFakeTimers({ now: new Date('2026-12-15T12:00:00.000Z'), toFake: ['Date'] });
  onTestFinished(() => {
    vi.useRealTimers();
  });
}

describe('the community mock against contracts/community/v1', () => {
  it('reads the scenarios from the query, falling back to the default', () => {
    expect(readCommunityScenario('quiet')).toBe('quiet');
    expect(readCommunityScenario('x')).toBe('default');
    expect(readCommunityWriteScenario('rate-limited')).toBe('rate-limited');
    expect(readCommunityWriteScenario(null)).toBe('default');
  });

  it('lists the twelve tabs to Ana as the fixture does', async () => {
    fixtureWeek();
    const listed = await tabs(issueMockSession());

    expect(listed).toEqual(parseTabsBody(tabsDefault.body));
    expect(parseTabBody((await send(request('GET', communityPaths.tab(feedTab), issueMockSession()))).body)).toEqual(tabDefault.body.tab);
  });

  it('answers the feed and the pinned tabs of the fixtures', async () => {
    fixtureWeek();
    const token = issueMockSession();

    expect(await feed(token)).toEqual(parseCommunityMessagePage(messagesDefault.body).messages);
    expect(parsePinnedTabs((await send(request('GET', communityPaths.pinned, token))).body).map((tab) => tab.id)).toEqual(
      pinnedDefault.body.tabs.map((tab) => tab.id),
    );
    const head = await send(request('GET', communityPaths.tabs, token));
    expect(head.headers.get('Cache-Control')).toBe('no-store');
  });

  it('hides a tab whose page the reader may not view, and answers it as unknown', async () => {
    const token = issueMockSession();
    addOverride(brunoId, anaId, { targetId: 'comunidade.ti', action: 'view', effect: 'deny', reason: 'Teste.', expiresAt: null });

    expect((await tabs(token)).map((tab) => tab.id)).not.toContain('ti');
    expect((await send(request('GET', communityPaths.tab('ti'), token))).body).toEqual(notFound.body);
    expect((await send(request('GET', communityPaths.tab('nada'), token))).body).toEqual(notFound.body);
    expect((await send(request('GET', communityPaths.tab('Boteco!'), token))).body).toEqual(invalidInput.body);
  });

  it('serves its scenarios', async () => {
    const token = issueMockSession();

    resetMockCommunity('quiet');
    expect((await tabs(token)).every((tab) => tab.lastMessage === null)).toBe(true);
    expect(await feed(token)).toEqual([]);
    resetMockCommunity('empty');
    expect(await tabs(token)).toEqual([]);
    expect((await send(request('GET', communityPaths.tab(feedTab), token))).body).toEqual(notFound.body);
    expect((await send(request('GET', communityPaths.tabs, token), { community: 'error' })).body).toEqual(unavailable.body);
    expect((await send(request('GET', communityPaths.tabs, null))).body).toEqual(unauthorized.body);
    expect((await send(request('GET', communityPaths.tabs, token), { session: 'expired' })).status).toBe(401);
  });

  it('refuses writes by their scenario and from another site', async () => {
    const token = issueMockSession();
    const post = () => request('POST', communityPaths.messages(feedTab), token, { text: 'Oi' });

    expect((await send(post(), { writes: 'forbidden' })).body).toEqual(forbidden.body);
    const limited = await send(post(), { writes: 'rate-limited' });
    expect(limited.body).toEqual(rateLimited.body);
    expect(limited.headers.get('Retry-After')).toBe('60');
    expect((await send(post(), { writes: 'error' })).body).toEqual(unavailable.body);
    expect((await send(request('POST', communityPaths.messages(feedTab), token, { text: 'Oi' }, true))).body).toEqual(forbidden.body);
    // Reads pass whatever the write scenario.
    expect((await send(request('GET', communityPaths.tabs, token), { writes: 'forbidden' })).status).toBe(200);
  });

  it('posts a message, with or without a photo, and asks for a nickname first', async () => {
    const token = issueMockSession();
    const sent = await send(request('POST', communityPaths.messages('memes'), token, { text: '  Bom dia  ' }));

    expect(sent.status).toBe(201);
    expect(parseCommunityMessageBody(sent.body)).toMatchObject({ text: 'Bom dia', author: { nickname: 'aninha' }, canEdit: true, canReport: false });
    expect((await tabs(token)).find((tab) => tab.id === 'memes')?.lastMessage?.text).toBe('Bom dia');

    const imageId = await uploadMessageImage(token);
    const photo = await send(request('POST', communityPaths.messages('memes'), token, { text: ' ', imageId }));
    expect(parseCommunityMessageBody(photo.body)).toMatchObject({ text: '', image: { id: imageId } });
    expect((await tabs(token)).find((tab) => tab.id === 'memes')?.lastMessage).toMatchObject({ text: '', hasImage: true });
    // The same image twice, or one never sent, cannot be attached.
    expect((await send(request('POST', communityPaths.messages('memes'), token, { text: '', imageId }))).body).toEqual(imageUnusable.body);

    expect((await send(request('POST', communityPaths.messages('memes'), token, { text: '' }))).body).toEqual(invalidInput.body);
    expect((await send(request('POST', communityPaths.messages('memes'), token, { text: 'x', imageId: 'X' }))).body).toEqual(invalidInput.body);
    expect((await send(request('POST', communityPaths.messages('memes'), token, { text: 'x', extra: 1 }))).body).toEqual(invalidInput.body);
    expect((await send(request('POST', communityPaths.messages('memes'), token, { text: 'a\u200bb' }))).body).toEqual(invalidInput.body);

    addOverride(brunoId, anaId, { targetId: 'comunidade.memes', action: 'participate', effect: 'deny', reason: 'Teste.', expiresAt: null });
    expect((await send(request('POST', communityPaths.messages('memes'), token, { text: 'Oi' }))).body).toEqual(forbidden.body);

    resetMockProfiles('new');
    expect((await send(request('POST', communityPaths.messages(feedTab), issueMockSession(), { text: 'Oi' }))).body).toEqual(nicknameRequired.body);
  });

  it('edits and deletes only the author’s own message, and keeps a photo’s text optional', async () => {
    const token = issueMockSession();
    const path = communityPaths.message(feedTab, anaMessageId);

    const edited = parseCommunityMessageBody((await send(request('PUT', path, token, { text: 'Bora em março!' }))).body);
    expect(edited.text).toBe('Bora em março!');
    expect(edited.editedAt).not.toBeNull();
    // The same text changes nothing.
    expect(parseCommunityMessageBody((await send(request('PUT', path, token, { text: 'Bora em março!' }))).body).editedAt).toBe(edited.editedAt);
    expect((await send(request('PUT', path, token, { text: '' }))).body).toEqual(invalidInput.body);
    expect((await send(request('PUT', communityPaths.message(feedTab, zionId), token, { text: 'x' }))).body).toEqual(forbidden.body);
    expect((await send(request('PUT', communityPaths.message(feedTab, removedId), token, { text: 'x' }))).body).toEqual(forbidden.body);
    expect((await send(request('PUT', communityPaths.message(feedTab, 'x'), token, { text: 'x' }))).body).toEqual(invalidInput.body);
    expect((await send(request('PUT', communityPaths.message(feedTab, missing), token, { text: 'x' }))).body).toEqual(notFound.body);
    expect((await send(request('PUT', communityPaths.message('memes', anaMessageId), token, { text: 'x' }))).body).toEqual(notFound.body);

    const imageId = await uploadMessageImage(token);
    const photo = parseCommunityMessageBody((await send(request('POST', communityPaths.messages(feedTab), token, { text: 'Legenda', imageId }))).body);
    expect(parseCommunityMessageBody((await send(request('PUT', communityPaths.message(feedTab, photo.id), token, { text: '' }))).body).text).toBe('');

    expect((await send(request('DELETE', communityPaths.message(feedTab, zionId), token))).body).toEqual(forbidden.body);
    expect((await send(request('DELETE', communityPaths.message(feedTab, removedId), token))).body).toEqual(forbidden.body);
    expect((await send(request('DELETE', path, token))).status).toBe(204);
    expect((await feed(token)).map((item) => item.id)).not.toContain(anaMessageId);
    expect((await send(request('DELETE', path, token))).body).toEqual(notFound.body);
  });

  it('follows the feed’s changes: new, edited, removed and deleted messages', async () => {
    const token = issueMockSession();
    const since = parseCommunityChanges((await send(request('GET', communityPaths.changes(feedTab), token))).body);

    expect(since).toMatchObject({ reset: false, messages: [], deletedIds: [] });
    const zion = mockPostAs(feedTab, 'zion', 'Topo também.');
    await send(request('PUT', communityPaths.message(feedTab, anaMessageId), token, { text: 'Editada' }));
    await send(request('DELETE', communityPaths.message(feedTab, anaMessageId), token));
    await send(request('POST', communityPaths.message(feedTab, zionId) + '/removal', adminToken(), { reason: 'Spam.' }));

    const changes = parseCommunityChanges(
      (await send(request('GET', `${communityPaths.changes(feedTab)}?since=${since.feedVersion}`, token))).body,
    );
    expect(changes.messages.map((item) => [item.id, item.removed])).toEqual([
      [zionId, true],
      [zion, false],
    ]);
    expect(changes.deletedIds).toEqual([anaMessageId]);
    expect(parseCommunityChanges((await send(request('GET', `${communityPaths.changes(feedTab)}?since=99999`, token))).body).reset).toBe(true);
    expect((await send(request('GET', `${communityPaths.changes(feedTab)}?since=01`, token))).body).toEqual(invalidInput.body);
    expect((await send(request('GET', `${communityPaths.changes(feedTab)}?since=1&since=2`, token))).body).toEqual(invalidInput.body);
    expect((await send(request('GET', `${communityPaths.changes(feedTab)}?x=1`, token))).body).toEqual(invalidInput.body);
  });

  it('resets the changes when too many arrived, and pages the feed fifty at a time', async () => {
    const token = issueMockSession();
    const { feedVersion } = parseCommunityChanges((await send(request('GET', communityPaths.changes('games'), token))).body);

    for (let index = 0; index < 101; index += 1) {
      mockPostAs('games', 'zion', `Mensagem ${String(index)}`);
    }
    expect(parseCommunityChanges((await send(request('GET', `${communityPaths.changes('games')}?since=${feedVersion}`, token))).body).reset).toBe(
      true,
    );

    const first = parseCommunityMessagePage((await send(request('GET', communityPaths.messages('games'), token))).body);
    expect(first.messages).toHaveLength(50);
    expect(first.messages.at(-1)?.text).toBe('Mensagem 100');
    const second = parseCommunityMessagePage(
      (await send(request('GET', `${communityPaths.messages('games')}?before=${first.nextBefore ?? ''}`, token))).body,
    );
    expect(second.messages.at(-1)?.text).toBe('Mensagem 50');
    expect((await send(request('GET', `${communityPaths.messages('games')}?before=zz`, token))).body).toEqual(invalidInput.body);
    expect((await send(request('GET', `${communityPaths.messages('games')}?x=1`, token))).body).toEqual(invalidInput.body);
  });

  it('removes a message with a reason, for a holder of `moderate` only', async () => {
    const removal = (token: string, id: string, reason: unknown) => request('POST', `${communityPaths.message(feedTab, id)}/removal`, token, { reason });

    expect((await send(removal(issueMockSession(), zionId, 'Spam.'))).body).toEqual(forbidden.body);
    const moderator = moderatorToken();
    expect((await feed(moderator)).find((item) => item.id === zionId)?.canRemove).toBe(true);
    expect((await send(removal(moderator, zionId, ''))).body).toEqual(invalidInput.body);
    expect((await send(removal(moderator, zionId, 'a\nb'))).body).toEqual(invalidInput.body);
    expect((await send(removal(moderator, zionId, ' Spam. '))).status).toBe(204);
    expect((await send(removal(moderator, zionId, 'De novo.'))).body).toEqual(forbidden.body);
    expect((await feed(moderator)).find((item) => item.id === zionId)).toMatchObject({ removed: true, text: null, image: null, canRemove: false });
    expect(mockCommunityRemovals()).toEqual([{ messageId: zionId, by: 'aninha', reason: 'Spam.' }]);

    // An admin without a nickname is recorded by account.
    resetMockProfiles('new');
    expect((await send(removal(adminToken(), cobaloPhoto?.id ?? '', 'Foto fora do tema.'))).status).toBe(204);
    expect(mockCommunityRemovals().at(-1)).toEqual({ messageId: cobaloPhoto?.id, by: brunoId, reason: 'Foto fora do tema.' });
  });

  it('reports a message once, never one’s own or a removed one', async () => {
    const token = issueMockSession();
    const reports = (id: string) => request('POST', `${communityPaths.message(feedTab, id)}/reports`, token);

    expect((await send(reports(zionId))).status).toBe(204);
    expect((await send(reports(zionId))).status).toBe(204);
    expect(mockCommunityReported(anaId, zionId)).toBe(true);
    expect(mockCommunityReportQueue().find((entry) => entry.messageId === zionId)?.reports).toHaveLength(1);
    expect((await send(reports(anaMessageId))).body).toEqual(forbidden.body);
    expect((await send(reports(removedId))).body).toEqual(forbidden.body);
  });

  it('pins up to ten feeds, discussions included, and reads them back', async () => {
    const token = issueMockSession();
    const pin = (tabId: string, pinned: unknown) => send(request('PUT', communityPaths.pin(tabId), token, { pinned }));
    // Ana has one discussion and «Boteco» pinned: eight more tabs make ten.
    const others = tabsDefault.body.tabs.map((tab) => tab.id).filter((id) => id !== 'boteco');

    expect(
      (await getResponse(discussionsHandlers({ discussions: 'default' }), request('GET', discussionPaths.pinned, token)))?.status,
    ).toBe(200);
    for (const id of others.slice(0, 8)) {
      expect(parseTabBody((await pin(id, true)).body).pinned).toBe(true);
    }
    expect((await pin(others[8] ?? '', true)).body).toEqual(pinsFull.body);
    // Pinning a pinned tab again changes nothing, even when full.
    expect(parseTabBody((await pin('boteco', true)).body).pinned).toBe(true);
    expect((await pin('boteco', 'yes')).body).toEqual(invalidInput.body);
    expect(parseTabBody((await pin('boteco', false)).body).pinned).toBe(false);
    expect(parseTabBody((await pin('boteco', false)).body).pinned).toBe(false);
    expect(parsePinnedTabs((await send(request('GET', communityPaths.pinned, token))).body)[0]?.id).toBe(others[7]);
    expect((await pin('nada', true)).body).toEqual(notFound.body);
  });

  it('reads a tab, so it is no longer new', async () => {
    fixtureWeek();
    const token = issueMockSession();

    expect(parseTabBody((await send(request('GET', communityPaths.tab(feedTab), token))).body).hasNew).toBe(true);
    expect((await send(request('POST', communityPaths.read(feedTab), token))).status).toBe(204);
    expect(parseTabBody((await send(request('GET', communityPaths.tab(feedTab), token))).body).hasNew).toBe(false);
    expect((await send(request('POST', communityPaths.read('nada'), token))).body).toEqual(notFound.body);
    // Bruno never read it: a week back from now, the fixture's messages are new to him.
    expect(parseTabBody((await send(request('GET', communityPaths.tab(feedTab), adminToken()))).body).hasNew).toBe(true);
  });

  it('feeds the admins’ queue, and resolves its entries', () => {
    expect(mockCommunityReportQueue().map((entry) => entry.messageId)).toEqual([reportedId]);
    expect(mockCommunityReportQueue(false)).toEqual([]);
    expect(mockResolveCommunityReport(missing, 'ignore', brunoId, '')).toBe(false);
    expect(mockResolveCommunityReport(reportedId, 'remove', brunoId, 'Removida em «Denúncias».')).toBe(true);
    expect(mockCommunityRemovals()).toEqual([{ messageId: reportedId, by: brunoId, reason: 'Removida em «Denúncias».' }]);
    expect(mockCommunityReportQueue()).toEqual([]);
    expect(mockResolveCommunityReport(reportedId, 'ignore', brunoId, '')).toBe(false);
  });
});

describe('the admins\' tab routes of the community mock (readings chosen 12 and 13)', () => {
  const managed = async (token: string) => parseManagedTabs((await send(request('GET', communityPaths.managed, token))).body);

  it('lists the groups and tabs as managed.default.json does, archived «Memes» included', async () => {
    const token = adminToken();

    expect((await send(request('PUT', communityPaths.archived('memes'), token, { archived: true }))).status).toBe(200);
    const listed = await managed(token);
    const fixture = parseManagedTabs(managedDefault.body);

    expect(listed.groups).toEqual(fixture.groups);
    expect(listed.tabs.map(({ id, name, group, archived }) => ({ id, name, group, archived }))).toEqual(
      fixture.tabs.map(({ id, name, group, archived }) => ({ id, name, group, archived })),
    );
  });

  it('answers only an admin whose session passes the second factor, and refuses writes by scenario', async () => {
    expect((await send(request('GET', communityPaths.managed, issueMockSession()))).body).toEqual(forbidden.body);
    expect((await send(request('GET', communityPaths.managed, null))).body).toEqual(unauthorized.body);
    expect((await send(request('GET', communityPaths.managed, adminToken()), { community: 'error' })).body).toEqual(unavailable.body);
    expect((await send(request('DELETE', communityPaths.managedTab('memes'), adminToken(), undefined, true))).body).toEqual(forbidden.body);
    expect((await send(request('DELETE', communityPaths.managedTab('memes'), adminToken()), { writes: 'forbidden' })).body).toEqual(forbidden.body);
    expect((await send(request('DELETE', communityPaths.managedTab('memes'), adminToken()), { writes: 'rate-limited' })).body).toEqual(rateLimited.body);
    expect((await send(request('DELETE', communityPaths.managedTab('memes'), adminToken()), { writes: 'error' })).body).toEqual(unavailable.body);

    resetMockSecondFactor('on');
    expect((await send(request('GET', communityPaths.managed, adminToken()))).body).toEqual(codeRequired.body);
  });

  it('creates tabs, last in their group or in a new group, and refuses a taken name or group', async () => {
    const token = adminToken();
    const create = (body: unknown) => send(request('POST', communityPaths.managed, token, body));

    const created = await create({ name: ' Plantas raras ', description: '', groupName: 'Cultivo' });
    expect(created.status).toBe(201);
    expect(parseManagedTabBody(created.body)).toEqual({
      id: 'plantas-raras',
      name: 'Plantas raras',
      description: '',
      group: { id: 'cultivo', name: 'Cultivo' },
      archived: false,
      messageCount: 0,
      imageCount: 0,
    });
    expect(parseManagedTabBody((await create({ name: 'Receitas', description: 'Pratos.', groupId: 'boteco' })).body).group.id).toBe('boteco');

    const listed = await managed(token);
    expect(listed.groups.at(-1)).toEqual({ id: 'cultivo', name: 'Cultivo' });
    expect(listed.tabs.filter((tab) => tab.group.id === 'boteco').at(-1)?.id).toBe('receitas');
    expect((await tabs(token)).map((tab) => tab.id)).toContain('plantas-raras');

    expect((await create({ name: 'Mêmes', description: '', groupId: 'boteco' })).body).toEqual(nameTaken.body);
    expect((await create({ name: 'Fotos', description: '', groupName: 'Boteco' })).body).toEqual(groupTaken.body);
    expect((await create({ name: 'Fotos', description: '', groupId: 'nada' })).body).toEqual(notFound.body);
    for (const body of [
      { name: '2026', description: '', groupId: 'boteco' },
      { name: 'Fotos', description: 'a\nb', groupId: 'boteco' },
      { name: 'Fotos', description: '', groupId: 'Boteco' },
      { name: 'Fotos', description: '', groupName: '!!' },
      { name: 'Fotos', description: '' },
      null,
    ]) {
      expect((await create(body)).body).toEqual(invalidInput.body);
    }
  });

  it('archives a tab: hidden from members and their pins, read-only for admins, and back again', async () => {
    const admin = adminToken();
    const ana = issueMockSession();
    const memeId = mockPostAs('memes', 'zion', 'Kkkk');

    expect(parseManagedTabBody((await send(request('PUT', communityPaths.archived('memes'), admin, { archived: true }))).body).archived).toBe(true);
    expect((await tabs(ana)).map((tab) => tab.id)).not.toContain('memes');
    expect((await send(request('GET', communityPaths.tab('memes'), ana))).body).toEqual(notFound.body);

    const seen = parseTabBody((await send(request('GET', communityPaths.tab('memes'), admin))).body);
    expect(seen.canPost).toBe(false);
    expect((await send(request('POST', communityPaths.messages('memes'), admin, { text: 'Oi' }))).body).toEqual(forbidden.body);
    expect((await send(request('POST', communityPaths.removal('memes', memeId), admin, { reason: 'Não.' }))).body).toEqual(forbidden.body);

    expect((await send(request('PUT', communityPaths.archived('memes'), admin, { archived: 'sim' }))).body).toEqual(invalidInput.body);
    expect((await send(request('PUT', communityPaths.archived('Memes'), admin, { archived: true }))).body).toEqual(invalidInput.body);
    expect((await send(request('PUT', communityPaths.archived('nada'), admin, { archived: true }))).body).toEqual(notFound.body);
    expect(parseManagedTabBody((await send(request('PUT', communityPaths.archived('memes'), admin, { archived: false }))).body).archived).toBe(false);
    expect((await tabs(ana)).map((tab) => tab.id)).toContain('memes');
  });

  it('refuses the author\'s edit and delete on an archived tab', async () => {
    const admin = adminToken();
    const ana = issueMockSession();

    await send(request('PUT', communityPaths.archived(feedTab), admin, { archived: true }));
    expect((await send(request('PUT', communityPaths.message(feedTab, anaMessageId), admin, { text: 'Outra' }))).body).toEqual(forbidden.body);
    expect((await send(request('DELETE', communityPaths.message(feedTab, anaMessageId), admin))).body).toEqual(forbidden.body);
    expect((await send(request('GET', communityPaths.tab(feedTab), ana))).body).toEqual(notFound.body);
  });

  it('deletes a tab with every trace, and its group once empty', async () => {
    const admin = adminToken();
    const ana = issueMockSession();

    await send(request('PUT', communityPaths.pin('ti'), ana, { pinned: true }));
    expect((await send(request('DELETE', communityPaths.managedTab('ti'), admin))).status).toBe(204);
    expect((await managed(admin)).groups.map((group) => group.id)).not.toContain('ti');
    expect(parsePinnedTabs((await send(request('GET', communityPaths.pinned, ana))).body).map((tab) => tab.id)).not.toContain('ti');
    expect((await send(request('GET', communityPaths.tab('ti'), admin))).body).toEqual(notFound.body);
    expect((await send(request('DELETE', communityPaths.managedTab('ti'), admin))).body).toEqual(notFound.body);
    expect((await send(request('DELETE', communityPaths.managedTab('TI'), admin))).body).toEqual(invalidInput.body);

    expect((await send(request('DELETE', communityPaths.managedTab(feedTab), admin))).status).toBe(204);
    expect(await feed(admin, 'apresente-se')).not.toHaveLength(0);
    expect((await managed(admin)).tabs.map((tab) => tab.id)).not.toContain(feedTab);
    expect(mockCommunityReportQueue().map((entry) => entry.messageId)).toEqual([reportedId]);
    expect((await send(request('DELETE', communityPaths.managedTab('boteco'), admin))).status).toBe(204);
    expect(mockCommunityReportQueue()).toEqual([]);
  });
});
