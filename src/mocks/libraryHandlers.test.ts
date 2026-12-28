import { getResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';

import unauthorized from '../../contracts/auth/v1/unauthorized.json';
import chapterDefault from '../../contracts/library/v1/chapter.default.json';
import forbidden from '../../contracts/library/v1/forbidden.json';
import imageUnusable from '../../contracts/library/v1/image-unusable.json';
import invalidInput from '../../contracts/library/v1/invalid-input.json';
import nicknameRequired from '../../contracts/library/v1/nickname-required.json';
import notFound from '../../contracts/library/v1/not-found.json';
import stale from '../../contracts/library/v1/stale.json';
import textsDefault from '../../contracts/library/v1/texts.default.json';
import unavailable from '../../contracts/library/v1/unavailable.json';
import {
  chapterSaveBody,
  newTextBody,
  parseAudiencesBody,
  parseChapterBody,
  parseMineBody,
  parseShelfBody,
  parseTextBody,
} from '../features/biblioteca/api/libraryContract';
import { libraryPaths } from '../features/biblioteca/api/libraryPaths';
import { type LibraryScenario, libraryHandlers, readLibraryScenario, resetMockLibrary } from './libraryHandlers';
import { brunoId, findMockAccount } from './mockDirectory';
import { resetMockProfiles } from './profileHandlers';
import { issueMockSession } from './sessionHandlers';

function request(path: string, method = 'GET', token: string | null = issueMockSession(), body?: unknown): Request {
  const headers: Record<string, string> = token === null ? {} : { Authorization: `Bearer ${token}` };
  return new Request(new URL(path, window.location.origin), body === undefined ? { method, headers } : { method, headers, body: JSON.stringify(body) });
}

/** A request by Bruno, an admin: he reads everything and writes his own texts. */
function admin(path: string, method = 'GET', body?: unknown): Request {
  const bruno = findMockAccount(brunoId);

  if (bruno !== undefined) {
    bruno.mustChangePassword = false;
  }
  return request(path, method, issueMockSession(brunoId), body);
}

async function respond(made: Request, library: LibraryScenario = 'default', session?: 'expired') {
  const response = await getResponse(libraryHandlers(session === undefined ? { library } : { library, session }), made);

  if (response === undefined) {
    throw new Error(`No handler for ${made.method} ${made.url}`);
  }
  return response;
}

const solo = textsDefault.body.texts[0]?.id ?? '';
const fixtureChapter = chapterDefault.body.chapter;
const details = { title: 'Secagem e cura', author: '', topic: 'Pós-colheita', description: '', cover: 'grafite' as const, audience: null };

async function created(): Promise<string> {
  const response = await respond(admin(libraryPaths.texts, 'POST', newTextBody({ ...details, source: 'app' })));
  return parseTextBody(await response.json()).id;
}

describe('libraryHandlers', () => {
  beforeEach(() => {
    resetMockLibrary();
    resetMockProfiles();
  });

  it('reads the scenario, `default` when unknown', () => {
    expect(readLibraryScenario('empty')).toBe('empty');
    expect(readLibraryScenario('nope')).toBe('default');
  });

  it('shows the shelf to whoever may view it, and an empty one to anyone else', async () => {
    const shelf = parseShelfBody(await (await respond(admin(libraryPaths.texts))).json());

    expect(shelf.map((text) => text.title)).toEqual(textsDefault.body.texts.map((text) => text.title));
    expect(parseShelfBody(await (await respond(request(libraryPaths.texts))).json())).toEqual([]);

    resetMockLibrary('empty');
    expect(parseShelfBody(await (await respond(admin(libraryPaths.texts))).json())).toEqual([]);
  });

  it('lists what an audience may name to a creator only', async () => {
    const answer = await respond(admin(libraryPaths.audiences));

    expect(answer.status).toBe(200);
    expect(parseAudiencesBody(await answer.json()).roles.length).toBeGreaterThan(0);
    expect((await respond(request(libraryPaths.audiences))).status).toBe(forbidden.status);
  });

  it('refuses without a session, and answers 503 in the error scenario', async () => {
    expect((await respond(request(libraryPaths.texts, 'GET', null))).status).toBe(unauthorized.status);
    expect((await respond(request(libraryPaths.texts), 'default', 'expired')).status).toBe(unauthorized.status);
    expect((await respond(admin(libraryPaths.texts), 'error')).status).toBe(unavailable.status);
  });

  it('serves a text and its chapter, the fixture\'s among them', async () => {
    const text = parseTextBody(await (await respond(admin(libraryPaths.text(solo)))).json());

    expect(text.chapters).toHaveLength(4);
    expect(text.canEdit).toBe(false);

    const chapter = parseChapterBody(await (await respond(admin(libraryPaths.chapter(solo, fixtureChapter.id)))).json());

    expect(chapter.blocks).toHaveLength(fixtureChapter.blocks.length);
    expect(chapter.previousId).toBe(fixtureChapter.previousId);
    expect((await respond(request(libraryPaths.text(solo)))).status).toBe(notFound.status);
    expect((await respond(admin(libraryPaths.text('x')))).status).toBe(invalidInput.status);
    expect((await respond(admin(libraryPaths.chapter(solo, solo)))).status).toBe(notFound.status);
  });

  it('keeps the reader\'s place, on a block of a chapter they can open', async () => {
    const block = fixtureChapter.blocks[1]?.id ?? '';
    const saved = await respond(admin(libraryPaths.progress(solo), 'PUT', { chapterId: fixtureChapter.id, blockId: block, percent: 30 }));

    expect(saved.status).toBe(204);
    expect(parseTextBody(await (await respond(admin(libraryPaths.text(solo)))).json()).progress).toEqual({
      chapterId: fixtureChapter.id,
      blockId: block,
      percent: 30,
    });
    expect((await respond(admin(libraryPaths.progress(solo), 'PUT', { chapterId: fixtureChapter.id, blockId: block, percent: 101 }))).status).toBe(400);
    expect((await respond(admin(libraryPaths.progress(solo), 'PUT', { chapterId: fixtureChapter.id, blockId: solo, percent: 1 }))).status).toBe(404);
  });

  it('lets a creator write a text, publish it chapter by chapter and delete it', async () => {
    const id = await created();

    expect(parseMineBody(await (await respond(admin(libraryPaths.mine))).json())[0]).toMatchObject({ id, status: 'draft' });

    const chapter = parseChapterBody(await (await respond(admin(libraryPaths.chapters(id), 'POST', { title: 'Quando colher' }))).json());
    const block = { id: null, type: 'paragraph' as const, level: null, ordered: null, text: 'Tricomas leitosos.', imageId: null, emphasis: [] };
    const save = (version: number) => chapterSaveBody({ title: 'Quando colher', expectedVersion: version, blocks: [block] });
    const saved = parseChapterBody(await (await respond(admin(libraryPaths.chapter(id, chapter.id), 'PUT', save(1)))).json());

    expect(saved.version).toBe(2);
    expect(saved.blocks[0]?.text).toBe('Tricomas leitosos.');
    expect((await respond(admin(libraryPaths.chapter(id, chapter.id), 'PUT', save(1)))).status).toBe(stale.status);

    const image = chapterSaveBody({ title: 'Q', expectedVersion: 2, blocks: [{ ...block, type: 'image', text: '', imageId: solo }] });
    expect((await respond(admin(libraryPaths.chapter(id, chapter.id), 'PUT', image))).status).toBe(imageUnusable.status);

    await respond(admin(libraryPaths.chapterStatus(id, chapter.id), 'PUT', { status: 'published' }));
    const published = parseTextBody(await (await respond(admin(libraryPaths.textStatus(id), 'PUT', { status: 'published' }))).json());

    expect(published.status).toBe('published');
    expect(published.publishedAt).not.toBeNull();

    const renamed = parseTextBody(await (await respond(admin(libraryPaths.text(id), 'PUT', { ...newTextBody({ ...details, source: 'app' }), source: undefined }))).json());
    expect(renamed.title).toBe(details.title);

    const second = parseChapterBody(await (await respond(admin(libraryPaths.chapters(id), 'POST', { title: 'Cura' }))).json());
    const ordered = parseTextBody(await (await respond(admin(libraryPaths.chapters(id), 'PUT', { chapterIds: [second.id, chapter.id] }))).json());

    expect(ordered.chapters.map((each) => each.id)).toEqual([second.id, chapter.id]);
    expect((await respond(admin(libraryPaths.chapters(id), 'PUT', { chapterIds: [chapter.id] }))).status).toBe(400);
    expect((await respond(admin(libraryPaths.chapter(id, second.id), 'DELETE'))).status).toBe(204);
    expect((await respond(admin(libraryPaths.text(id), 'DELETE'))).status).toBe(204);
    expect((await respond(admin(libraryPaths.text(id)))).status).toBe(notFound.status);
  });

  it('refuses a creator\'s write from anyone else, or off-contract', async () => {
    expect((await respond(request(libraryPaths.mine))).status).toBe(forbidden.status);
    expect((await respond(request(libraryPaths.texts, 'POST', issueMockSession(), newTextBody({ ...details, source: 'app' })))).status).toBe(forbidden.status);
    expect((await respond(admin(libraryPaths.texts, 'POST', { ...details }))).status).toBe(invalidInput.status);
    expect((await respond(admin(libraryPaths.texts, 'POST', newTextBody({ ...details, title: ' ', source: 'app' })))).status).toBe(invalidInput.status);

    resetMockProfiles('new');
    expect((await respond(admin(libraryPaths.texts, 'POST', newTextBody({ ...details, source: 'app' })))).status).toBe(nicknameRequired.status);
  });
});
