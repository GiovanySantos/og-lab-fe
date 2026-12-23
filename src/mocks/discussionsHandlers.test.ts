import { getResponse } from 'msw';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import discussionsDefault from '../../contracts/discussions/v1/discussions.default.json';
import forbidden from '../../contracts/discussions/v1/forbidden.json';
import hasReplies from '../../contracts/discussions/v1/has-replies.json';
import imageUnusable from '../../contracts/discussions/v1/image-unusable.json';
import invalidInput from '../../contracts/discussions/v1/invalid-input.json';
import locked from '../../contracts/discussions/v1/locked.json';
import messagesDefault from '../../contracts/discussions/v1/messages.default.json';
import notFound from '../../contracts/discussions/v1/not-found.json';
import pinsFull from '../../contracts/discussions/v1/pins-full.json';
import rateLimited from '../../contracts/discussions/v1/rate-limited.json';
import stale from '../../contracts/discussions/v1/stale.json';
import unavailable from '../../contracts/discussions/v1/unavailable.json';
import unauthorized from '../../contracts/auth/v1/unauthorized.json';
import { discussionPaths } from '../features/discussoes/api/discussionPaths';
import {
  parseDiscussionBody,
  parseDiscussionChanges,
  parseDiscussionMessageBody,
  parseDiscussionMessagePage,
  parseDiscussionPage,
  parseForumsBody,
  parsePinnedDiscussions,
} from '../features/discussoes/api/discussionsContract';
import { addOverride } from './accessStore';
import {
  type DiscussionWriteScenario,
  type DiscussionsScenario,
  discussionsHandlers,
  mockDiscussionRemovals,
  mockDiscussionReportQueue,
  mockDiscussionReported,
  mockReplyAs,
  mockResolveDiscussionReport,
  readDiscussionWriteScenario,
  readDiscussionsScenario,
  resetMockDiscussions,
} from './discussionsHandlers';
import { mediaHandlers } from './mediaHandlers';
import { anaId, brunoId, findMockAccount } from './mockDirectory';
import { issueMockSession } from './sessionHandlers';

const [featured, yellowing, thrips] = discussionsDefault.body.discussions;
const yellowingId = yellowing?.id ?? '';
const featuredId = featured?.id ?? '';
const thripsId = thrips?.id ?? '';
const [opening, cobaloReply, removedReply, answerReply] = messagesDefault.body.messages;
const missing = '00000000-0000-4000-8000-00000000ffff';

function adminToken(): string {
  const bruno = findMockAccount(brunoId);
  if (bruno !== undefined) {
    bruno.mustChangePassword = false;
  }
  return issueMockSession(brunoId);
}

/** Ana with `moderate` on Discussões, as the Moderador function would give her. */
function moderatorToken(): string {
  addOverride(brunoId, anaId, { targetId: 'discussoes', action: 'moderate', effect: 'allow', reason: 'Teste.', expiresAt: null });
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

async function send(sent: Request, scenarios: { discussions?: DiscussionsScenario; writes?: DiscussionWriteScenario; session?: 'expired' } = {}) {
  const response = await getResponse(discussionsHandlers({ discussions: 'default', ...scenarios }), sent);
  if (response === undefined) {
    throw new Error(`No handler answered ${sent.method} ${sent.url}`);
  }
  const body: unknown = response.status === 204 ? null : await response.json();
  return { status: response.status, body };
}

const list = async (token: string, query = '') => parseDiscussionPage((await send(request('GET', `${discussionPaths.list}${query}`, token))).body);

describe('the discussions mock against contracts/discussions/v1', () => {
  it('reads the scenarios from the query, falling back to the default', () => {
    expect(readDiscussionsScenario('empty')).toBe('empty');
    expect(readDiscussionsScenario('x')).toBe('default');
    expect(readDiscussionWriteScenario('stale')).toBe('stale');
    expect(readDiscussionWriteScenario(null)).toBe('default');
  });

  it('hides the forums the reader may not view', async () => {
    const ana = parseForumsBody((await send(request('GET', discussionPaths.forums, issueMockSession()))).body);
    expect(ana.map((forum) => forum.id)).toEqual(['duvidas']);
    expect(ana[0]?.topics).toHaveLength(12);
    expect(ana[0]?.canCreate).toBe(true);
    expect(ana[0]?.topics.find((topic) => topic.id === 'deficiencias')?.discussionCount).toBeGreaterThan(0);

    const bruno = parseForumsBody((await send(request('GET', discussionPaths.forums, adminToken()))).body);
    expect(bruno.map((forum) => forum.id)).toEqual(['duvidas', 'breeders']);

    resetMockDiscussions('empty');
    const empty = parseForumsBody((await send(request('GET', discussionPaths.forums, issueMockSession()))).body);
    expect(empty[0]).toMatchObject({ discussionCount: 0, lastActivityAt: null, hasNew: false });
  });

  it('lists, filters and searches, featured first within a forum', async () => {
    const token = issueMockSession();
    const forum = await list(token, '?forum=duvidas');

    expect(forum.discussions[0]?.id).toBe(featuredId);
    expect(forum.nextCursor).not.toBeNull();
    const next = await list(token, `?forum=duvidas&cursor=${forum.nextCursor ?? ''}`);
    expect(next.nextCursor).toBeNull();

    const everywhere = await list(token);
    expect(everywhere.discussions.every((item) => item.forum.id === 'duvidas')).toBe(true);
    expect((await list(adminToken())).discussions.some((item) => item.forum.id === 'breeders')).toBe(true);

    const topic = await list(token, '?forum=duvidas&topic=pragas');
    expect(topic.discussions.every((item) => item.topics.some((t) => t.id === 'pragas'))).toBe(true);
    expect((await list(token, '?filter=unanswered')).discussions.every((item) => item.replyCount === 0)).toBe(true);
    expect((await list(token, '?filter=resolved')).discussions.every((item) => item.status === 'resolved')).toBe(true);
    expect((await list(token, '?filter=mine')).discussions.map((item) => item.id)).toEqual([yellowingId]);
    // Title, nickname with or without @, and the opening message, without accents or case.
    expect((await list(token, '?q=AMARELANDO')).discussions.map((item) => item.id)).toEqual([yellowingId]);
    expect((await list(token, '?q=%40cobalo')).discussions.map((item) => item.id)).toContain(thripsId);
    expect((await list(token, '?q=humus')).discussions.map((item) => item.id)).toEqual([yellowingId]);

    for (const query of ['?topic=pragas', '?filter=new', '?forum=Duvidas', `?q=${'a'.repeat(81)}`, '?cursor=x', '?page=1', '?q=a&q=b']) {
      expect((await send(request('GET', `${discussionPaths.list}${query}`, token))).body).toEqual(invalidInput.body);
    }
    for (const query of ['?forum=breeders', '?forum=nenhum', '?forum=duvidas&topic=nenhum']) {
      expect((await send(request('GET', `${discussionPaths.list}${query}`, token))).body).toEqual(notFound.body);
    }
  });

  it('creates a discussion with its opening message', async () => {
    const token = issueMockSession();
    const draft = { forumId: 'duvidas', topicIds: ['genetica'], title: ' Clone murchou ', text: 'Enraizou e murchou.\nSalva?' };
    const created = await send(request('POST', discussionPaths.list, token, draft));

    expect(created.status).toBe(201);
    const discussion = parseDiscussionBody(created.body);
    expect(discussion).toMatchObject({ title: 'Clone murchou', replyCount: 0, can: { delete: true, edit: true } });
    const feed = parseDiscussionMessagePage((await send(request('GET', discussionPaths.messages(discussion.id), token))).body);
    expect(feed.messages).toHaveLength(1);
    expect(feed.messages[0]).toMatchObject({ isOpening: true, canDelete: false, canEdit: true });

    for (const body of [
      { ...draft, title: 'ab' },
      { ...draft, topicIds: [] },
      { ...draft, topicIds: ['a', 'b', 'c', 'd'] },
      { ...draft, topicIds: ['genetica', 'genetica'] },
      { ...draft, topicIds: ['outro'] },
      { ...draft, text: ' ' },
      { ...draft, extra: 1 },
    ]) {
      expect((await send(request('POST', discussionPaths.list, token, body))).body).toEqual(invalidInput.body);
    }
    expect((await send(request('POST', discussionPaths.list, token, { ...draft, forumId: 'breeders', topicIds: [] }))).body).toEqual(notFound.body);
    const breeders = await send(request('POST', discussionPaths.list, adminToken(), { ...draft, forumId: 'breeders', topicIds: [] }));
    expect(parseDiscussionBody(breeders.body).forum.id).toBe('breeders');
  });

  it('answers the refusals every route shares', async () => {
    const token = issueMockSession();

    expect((await send(request('GET', discussionPaths.forums, null))).body).toEqual(unauthorized.body);
    expect((await send(request('GET', discussionPaths.forums, token), { session: 'expired' })).status).toBe(401);
    expect((await send(request('GET', discussionPaths.forums, token), { discussions: 'error' })).body).toEqual(unavailable.body);
    expect((await send(request('POST', discussionPaths.read(yellowingId), token, undefined, true))).body).toEqual(forbidden.body);
    expect((await send(request('POST', discussionPaths.read(yellowingId), token), { writes: 'forbidden' })).body).toEqual(forbidden.body);
    expect((await send(request('POST', discussionPaths.read(yellowingId), token), { writes: 'rate-limited' })).body).toEqual(rateLimited.body);
    expect((await send(request('POST', discussionPaths.read(yellowingId), token), { writes: 'error' })).body).toEqual(unavailable.body);
    expect((await send(request('GET', discussionPaths.discussion('x'), token))).body).toEqual(invalidInput.body);
    expect((await send(request('GET', discussionPaths.discussion(missing), token))).body).toEqual(notFound.body);
    expect((await send(request('DELETE', discussionPaths.message(yellowingId, 'x'), token))).body).toEqual(invalidInput.body);
    expect((await send(request('DELETE', discussionPaths.message(yellowingId, missing), token))).body).toEqual(notFound.body);
  });

  it('edits, resolves and refuses a stale save', async () => {
    const token = issueMockSession();
    const before = parseDiscussionBody((await send(request('GET', discussionPaths.discussion(yellowingId), token))).body);
    const save = { title: 'Folhas amarelas na flora', topicIds: ['deficiencias'], expectedUpdatedAt: before.updatedAt };
    const saved = parseDiscussionBody((await send(request('PUT', discussionPaths.discussion(yellowingId), token, save))).body);

    expect(saved.title).toBe('Folhas amarelas na flora');
    expect((await send(request('PUT', discussionPaths.discussion(yellowingId), token, save))).body).toEqual(stale.body);
    expect((await send(request('PUT', discussionPaths.discussion(yellowingId), token, { ...save, expectedUpdatedAt: saved.updatedAt }), { writes: 'stale' })).body).toEqual(stale.body);
    expect((await send(request('PUT', discussionPaths.discussion(thripsId), token, save))).body).toEqual(forbidden.body);

    const status = discussionPaths.status(yellowingId);
    const resolved = parseDiscussionBody((await send(request('PUT', status, token, { status: 'resolved', answerMessageId: answerReply?.id }))).body);
    expect(resolved).toMatchObject({ status: 'resolved', answerMessageId: answerReply?.id });
    for (const body of [
      { status: 'open', answerMessageId: answerReply?.id },
      { status: 'resolved', answerMessageId: opening?.id },
      { status: 'resolved', answerMessageId: removedReply?.id },
      { status: 'closed', answerMessageId: null },
    ]) {
      expect((await send(request('PUT', status, token, body))).body).toEqual(invalidInput.body);
    }
    expect((await send(request('PUT', discussionPaths.status(thripsId), token, { status: 'resolved', answerMessageId: null }))).body).toEqual(forbidden.body);
    expect(parseDiscussionBody((await send(request('PUT', status, token, { status: 'open', answerMessageId: null }))).body).answerMessageId).toBeNull();
  });

  it('feeds messages, their changes and the lock', async () => {
    const token = issueMockSession();
    const feed = parseDiscussionMessagePage((await send(request('GET', discussionPaths.messages(yellowingId), token))).body);

    expect(feed.messages.map((item) => item.id)).toEqual(messagesDefault.body.messages.map((item) => item.id));
    expect(feed.messages[2]).toMatchObject({ removed: true, text: null });
    expect(feed.messages[1]?.canReport).toBe(true);

    const start = parseDiscussionChanges((await send(request('GET', discussionPaths.changes(yellowingId), token))).body);
    const posted = parseDiscussionMessageBody((await send(request('POST', discussionPaths.messages(yellowingId), token, { text: 'Valeu!' }))).body);
    const remote = mockReplyAs(yellowingId, 'zion', 'Aqui também.');
    const edited = parseDiscussionMessageBody((await send(request('PUT', discussionPaths.message(yellowingId, posted.id), token, { text: 'Valeu demais!' }))).body);
    expect(edited.editedAt).not.toBeNull();
    expect((await send(request('DELETE', discussionPaths.message(yellowingId, posted.id), token))).status).toBe(204);
    const changes = parseDiscussionChanges((await send(request('GET', `${discussionPaths.changes(yellowingId)}?since=${start.feedVersion}`, token))).body);
    expect(changes.messages.map((item) => item.id)).toEqual([remote]);
    expect(changes.deletedIds).toEqual([posted.id]);
    expect(parseDiscussionChanges((await send(request('GET', `${discussionPaths.changes(yellowingId)}?since=99`, token))).body).reset).toBe(true);
    for (const query of ['?since=01', '?before=p0', '?since=1&since=2']) {
      expect((await send(request('GET', `${discussionPaths.changes(yellowingId)}${query}`, token))).body).toEqual(invalidInput.body);
    }
    expect((await send(request('GET', `${discussionPaths.messages(yellowingId)}?cursor=p0`, token))).body).toEqual(invalidInput.body);

    expect((await send(request('DELETE', discussionPaths.message(yellowingId, opening?.id ?? ''), token))).body).toEqual(forbidden.body);
    expect((await send(request('PUT', discussionPaths.message(yellowingId, cobaloReply?.id ?? ''), token, { text: 'Não é meu' }))).body).toEqual(forbidden.body);
    expect((await send(request('POST', discussionPaths.messages(featuredId), token, { text: 'Oi' }))).body).toEqual(locked.body);
    expect((await send(request('POST', discussionPaths.messages(featuredId), adminToken(), { text: 'Moderação' }))).status).toBe(201);
    expect((await send(request('POST', discussionPaths.messages(yellowingId), token, { text: ' ' }))).body).toEqual(invalidInput.body);
  });

  it('reports a message once, never one’s own or a removed one', async () => {
    const token = issueMockSession();

    expect((await send(request('POST', discussionPaths.reports(yellowingId, cobaloReply?.id ?? ''), token))).status).toBe(204);
    expect(mockDiscussionReported(anaId, cobaloReply?.id ?? '')).toBe(true);
    expect((await send(request('POST', discussionPaths.reports(yellowingId, opening?.id ?? ''), token))).body).toEqual(forbidden.body);
    expect((await send(request('POST', discussionPaths.reports(yellowingId, removedReply?.id ?? ''), token))).body).toEqual(forbidden.body);
  });

  it('pins up to ten feeds and reads them back', async () => {
    const token = issueMockSession();

    expect(parsePinnedDiscussions((await send(request('GET', discussionPaths.pinned, token))).body).map((item) => item.id)).toEqual([yellowingId]);
    const ids = (await list(token, '?forum=duvidas')).discussions.map((item) => item.id).filter((id) => id !== yellowingId);
    for (const id of ids.slice(0, 9)) {
      expect(parseDiscussionBody((await send(request('PUT', discussionPaths.pin(id), token, { pinned: true }))).body).pinned).toBe(true);
    }
    expect((await send(request('PUT', discussionPaths.pin(ids[9] ?? ''), token, { pinned: true }))).body).toEqual(pinsFull.body);
    expect(parseDiscussionBody((await send(request('PUT', discussionPaths.pin(yellowingId), token, { pinned: false }))).body).pinned).toBe(false);
    expect((await send(request('PUT', discussionPaths.pin(yellowingId), token, { pinned: 'no' }))).body).toEqual(invalidInput.body);
    expect(parsePinnedDiscussions((await send(request('GET', discussionPaths.pinned, token))).body)[0]?.id).toBe(ids[8]);
  });

  it('reads a discussion, so it is no longer new', async () => {
    // «New» looks back a week from now: pin the clock to the fixture's week, so the test does not age.
    vi.useFakeTimers({ now: new Date('2026-12-15T12:00:00.000Z'), toFake: ['Date'] });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const token = issueMockSession();

    expect(parseDiscussionBody((await send(request('GET', discussionPaths.discussion(thripsId), token))).body).hasNew).toBe(true);
    expect((await send(request('POST', discussionPaths.read(thripsId), token))).status).toBe(204);
    expect(parseDiscussionBody((await send(request('GET', discussionPaths.discussion(thripsId), token))).body).hasNew).toBe(false);
  });

  it('deletes the author’s own discussion only while nobody else wrote in it', async () => {
    const token = issueMockSession();
    const created = parseDiscussionBody(
      (await send(request('POST', discussionPaths.list, token, { forumId: 'duvidas', topicIds: ['pragas'], title: 'Ácaro?', text: 'Pontinhos.' }))).body,
    );

    expect((await send(request('DELETE', discussionPaths.discussion(yellowingId), token))).body).toEqual(hasReplies.body);
    expect((await send(request('DELETE', discussionPaths.discussion(thripsId), token))).body).toEqual(forbidden.body);
    expect((await send(request('DELETE', discussionPaths.discussion(created.id), token))).status).toBe(204);
    expect((await send(request('GET', discussionPaths.discussion(created.id), token))).status).toBe(404);
  });

  it('moderates in place: lock, feature, move and remove with a reason', async () => {
    expect((await send(request('POST', discussionPaths.removal(thripsId), issueMockSession(), { reason: 'Spam.' }))).body).toEqual(forbidden.body);
    const token = moderatorToken();
    const before = parseDiscussionBody((await send(request('GET', discussionPaths.discussion(thripsId), token))).body);
    const moderation = { locked: true, featured: true, forumId: 'duvidas', expectedUpdatedAt: before.updatedAt };
    const after = parseDiscussionBody((await send(request('PUT', discussionPaths.moderation(thripsId), token, moderation))).body);

    expect(after).toMatchObject({ locked: true, featured: true, can: { moderate: true, reply: true } });
    expect((await send(request('PUT', discussionPaths.moderation(thripsId), token, moderation))).body).toEqual(stale.body);
    expect((await send(request('PUT', discussionPaths.moderation(thripsId), token, { ...moderation, forumId: 'breeders', expectedUpdatedAt: after.updatedAt }))).body).toEqual(notFound.body);
    expect((await send(request('PUT', discussionPaths.moderation(thripsId), token, { ...moderation, locked: 'yes' }))).body).toEqual(invalidInput.body);

    const admin = adminToken();
    const moved = parseDiscussionBody(
      (await send(request('PUT', discussionPaths.moderation(thripsId), admin, { ...moderation, forumId: 'breeders', expectedUpdatedAt: after.updatedAt }))).body,
    );
    expect(moved).toMatchObject({ forum: { id: 'breeders' }, topics: [] });
    expect((await send(request('GET', discussionPaths.discussion(thripsId), issueMockSession()))).status).toBe(404);

    const feed = parseDiscussionMessagePage((await send(request('GET', discussionPaths.messages(yellowingId), token))).body);
    expect(feed.messages[1]?.canRemove).toBe(true);
    expect(feed.messages[0]?.canRemove).toBe(false);
    expect((await send(request('POST', discussionPaths.messageRemoval(yellowingId, cobaloReply?.id ?? ''), token, { reason: ' ' }))).body).toEqual(invalidInput.body);
    expect((await send(request('POST', discussionPaths.messageRemoval(yellowingId, cobaloReply?.id ?? ''), token, { reason: 'Ofensa.' }))).status).toBe(204);
    expect((await send(request('POST', discussionPaths.messageRemoval(yellowingId, opening?.id ?? ''), token, { reason: 'Ofensa.' }))).body).toEqual(forbidden.body);
    const removed = parseDiscussionMessagePage((await send(request('GET', discussionPaths.messages(yellowingId), token))).body).messages[1];
    expect(removed).toMatchObject({ removed: true, text: null });

    expect((await send(request('POST', discussionPaths.removal(yellowingId), token, { reason: 'Duplicada.' }))).status).toBe(204);
    expect((await send(request('GET', discussionPaths.discussion(yellowingId), token))).status).toBe(404);
    expect(parsePinnedDiscussions((await send(request('GET', discussionPaths.pinned, token))).body)).toEqual([]);
    expect(mockDiscussionRemovals().map((item) => item.reason)).toEqual(['Ofensa.', 'Duplicada.']);
  });

  it('posts a reply with a pending message image once, its text maybe empty, and attaches nothing on a refusal (readings chosen 15)', async () => {
    const ana = issueMockSession();
    const imageId = await uploadMessageImage(ana);
    const post = (id: string, body: unknown) => send(request('POST', discussionPaths.messages(id), ana, body));

    // Locked: refused, and the image stays pending.
    expect((await post(featuredId, { text: '', imageId })).body).toEqual(locked.body);
    expect((await post(yellowingId, { text: 'x', imageId: imageId.toUpperCase() })).body).toEqual(invalidInput.body);
    expect((await post(yellowingId, { text: 'x', imageId: 7 })).body).toEqual(invalidInput.body);
    expect((await post(yellowingId, { text: 'x', other: 1 })).body).toEqual(invalidInput.body);
    expect((await post(yellowingId, { text: '' })).body).toEqual(invalidInput.body);
    expect((await post(yellowingId, { text: 'x', imageId: missing })).body).toEqual(imageUnusable.body);

    const sent = await post(yellowingId, { text: '  ', imageId });
    expect(sent.status).toBe(201);
    const message = parseDiscussionMessageBody(sent.body);
    expect(message).toMatchObject({ text: '', image: { id: imageId, width: 2048, height: 1536 }, isOpening: false });
    // Attached already: the same answer as for any other id.
    expect((await post(yellowingId, { text: 'x', imageId })).body).toEqual(imageUnusable.body);

    // An edit may empty the text of a message with an image only, and keeps the image.
    const edit = (id: string, text: string) => send(request('PUT', discussionPaths.message(yellowingId, id), ana, { text }));
    expect(parseDiscussionMessageBody((await edit(message.id, 'Legenda')).body)).toMatchObject({ text: 'Legenda', image: { id: imageId } });
    expect(parseDiscussionMessageBody((await edit(message.id, '')).body).text).toBe('');
    const plainReply = parseDiscussionMessageBody((await post(yellowingId, { text: 'Só texto.' })).body);
    expect((await edit(plainReply.id, '')).body).toEqual(invalidInput.body);

    const feed = parseDiscussionMessagePage((await send(request('GET', discussionPaths.messages(yellowingId), ana))).body);
    expect(feed.messages.find((item) => item.id === message.id)?.image?.id).toBe(imageId);
    expect(feed.messages[0]?.image?.id).toBe(opening?.image?.id);
  });

  it('opens a discussion whose opening message carries an image, the title still required (readings chosen 15)', async () => {
    const ana = issueMockSession();
    const imageId = await uploadMessageImage(ana);
    const draft = { forumId: 'duvidas', topicIds: ['pragas'], title: 'Ácaro rajado?', text: '', imageId };
    const create = (body: unknown) => send(request('POST', discussionPaths.list, ana, body));
    const before = parseDiscussionPage((await send(request('GET', discussionPaths.list, ana))).body).discussions.length;

    expect((await create({ ...draft, title: '' })).body).toEqual(invalidInput.body);
    expect((await create({ ...draft, imageId: 'foto' })).body).toEqual(invalidInput.body);
    expect((await create({ ...draft, imageId: missing })).body).toEqual(imageUnusable.body);
    // Nothing was created by the refusals.
    expect(parseDiscussionPage((await send(request('GET', discussionPaths.list, ana))).body).discussions).toHaveLength(before);

    const created = parseDiscussionBody((await create(draft)).body);
    const feed = parseDiscussionMessagePage((await send(request('GET', discussionPaths.messages(created.id), ana))).body);
    expect(feed.messages).toEqual([expect.objectContaining({ isOpening: true, text: '', image: { id: imageId, width: 2048, height: 1536 } })]);
    expect((await create({ ...draft, title: 'Outra' })).body).toEqual(imageUnusable.body);
  });

  it('drops the image of a message the moderation removes, and carries it to the report queue (readings chosen 15)', async () => {
    const image = { id: 'b2d4f6a8-3c5e-4a7b-9d1f-2e4a6c8e0d3f', width: 2048, height: 1536 };
    const photo = mockReplyAs(yellowingId, 'cobalo', 'Olha a minha.', image);
    const other = mockReplyAs(yellowingId, 'zion', '', image);
    const ana = issueMockSession();

    expect((await send(request('POST', discussionPaths.reports(yellowingId, photo), ana))).status).toBe(204);
    expect(mockDiscussionReportQueue().find((entry) => entry.messageId === photo)).toMatchObject({ text: 'Olha a minha.', image });
    expect(mockResolveDiscussionReport(photo, 'remove', 'bruno', 'Removida em «Denúncias».')).toBe(true);

    const token = moderatorToken();
    expect((await send(request('POST', discussionPaths.messageRemoval(yellowingId, other), token, { reason: 'Ofensa.' }))).status).toBe(204);
    const feed = parseDiscussionMessagePage((await send(request('GET', discussionPaths.messages(yellowingId), token))).body).messages;
    for (const id of [photo, other]) {
      expect(feed.find((item) => item.id === id)).toMatchObject({ removed: true, text: null, image: null });
    }
  });
});
