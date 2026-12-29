import { getResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';

import unauthorized from '../../contracts/auth/v1/unauthorized.json';
import chapterDefault from '../../contracts/library/v1/chapter.default.json';
import forbidden from '../../contracts/library/v1/forbidden.json';
import imageUnusable from '../../contracts/library/v1/image-unusable.json';
import invalidInput from '../../contracts/library/v1/invalid-input.json';
import limitReached from '../../contracts/library/v1/limit-reached.json';
import nicknameRequired from '../../contracts/library/v1/nickname-required.json';
import notFound from '../../contracts/library/v1/not-found.json';
import stale from '../../contracts/library/v1/stale.json';
import textsDefault from '../../contracts/library/v1/texts.default.json';
import unavailable from '../../contracts/library/v1/unavailable.json';
import {
  chapterSaveBody,
  markChangeBody,
  newMarkBody,
  newTextBody,
  parseAudiencesBody,
  parseChapterBody,
  parseMarkBody,
  parseMarksBody,
  parseMineBody,
  parseNotebookBody,
  parseReviewAnsweredBody,
  parseReviewsBody,
  parseSearchBody,
  parseShelfBody,
  parseTextBody,
} from '../features/biblioteca/api/libraryContract';
import { libraryPaths } from '../features/biblioteca/api/libraryPaths';
import { addDays, todayInSaoPaulo } from '../features/biblioteca/revisao/reviewSchedule';
import { type LibraryScenario, libraryHandlers, readLibraryScenario, resetMockLibrary } from './libraryHandlers';
import { listRules, resetMockAccess, setRule } from './accessStore';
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

/** Takes away the members' `view` and `participate` rules on `biblioteca`, as before the area opened. */
function closeToMembers() {
  for (const action of ['view', 'participate']) {
    const current = listRules().rules.find((entry) => entry.targetId === 'biblioteca' && entry.action === action)?.rule ?? null;
    setRule('biblioteca', action, null, current);
  }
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
    resetMockAccess();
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
    expect(parseShelfBody(await (await respond(request(libraryPaths.texts))).json())).toHaveLength(shelf.length);
    closeToMembers();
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
    closeToMembers();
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

  describe('marks and search (readings 14 to 16)', () => {
    const paragraph = fixtureChapter.blocks[1];
    const quote = 'estrutura, nutrição e aeração';
    const newMark = (extra: Partial<Parameters<typeof newMarkBody>[0]> = {}) =>
      newMarkBody({ chapterId: fixtureChapter.id, blockId: paragraph?.id ?? '', start: 64, end: 93, quote, color: 'importante', note: '', topic: null, hidden: null, ...extra });

    it('gives each reader the fixture\'s marks once, and refuses one who may not mark', async () => {
      const marks = parseMarksBody(await (await respond(admin(libraryPaths.textMarks(solo)))).json());

      expect(marks.map((mark) => mark.color)).toEqual(['definicao', 'importante', 'revisar']);
      expect(parseMarksBody(await (await respond(admin(libraryPaths.textMarks(solo)))).json())).toHaveLength(3);
      expect((await respond(admin(libraryPaths.textMarks('x')))).status).toBe(invalidInput.status);

      closeToMembers();
      expect((await respond(request(libraryPaths.marks))).status).toBe(forbidden.status);
    });

    it('marks, changes and deletes a passage, and lists it in the notebook', async () => {
      const created = parseMarkBody(await (await respond(admin(libraryPaths.textMarks(solo), 'POST', newMark({ note: 'Ver de novo' })))).json());

      expect(created).toMatchObject({ quote, note: 'Ver de novo', changed: false });

      const changed = parseMarkBody(
        await (await respond(admin(libraryPaths.mark(created.id), 'PUT', markChangeBody({ color: 'duvida', note: '', topic: 'Três partes', hidden: null })))).json(),
      );

      expect(changed).toMatchObject({ color: 'duvida', topic: 'Três partes' });

      const notebook = parseNotebookBody(await (await respond(admin(libraryPaths.marks))).json());

      expect(notebook.some((mark) => mark.id === created.id && mark.textTitle === 'Solo vivo na prática')).toBe(true);
      expect((await respond(admin(libraryPaths.mark(created.id), 'DELETE'))).status).toBe(204);
      expect((await respond(admin(libraryPaths.mark(created.id), 'DELETE'))).status).toBe(notFound.status);
      expect((await respond(admin(libraryPaths.mark(created.id), 'PUT', markChangeBody({ color: 'duvida', note: '', topic: null, hidden: null })))).status).toBe(notFound.status);
    });

    it('refuses a mark off-contract, on a block that lacks the passage, or in a chapter it cannot open', async () => {
      const post = (body: unknown) => respond(admin(libraryPaths.textMarks(solo), 'POST', body));

      expect((await post({ ...newMark(), extra: 1 })).status).toBe(invalidInput.status);
      expect((await post(newMark({ end: 64 }))).status).toBe(invalidInput.status);
      expect((await post(newMark({ quote: ' ' }))).status).toBe(invalidInput.status);
      expect((await post(newMark({ topic: '' }))).status).toBe(invalidInput.status);
      expect((await post({ ...newMark(), color: 'roxo' })).status).toBe(invalidInput.status);
      expect((await post(newMark({ quote: 'não está aqui' }))).status).toBe(invalidInput.status);
      expect((await post(newMark({ blockId: fixtureChapter.blocks[5]?.id ?? '', quote: 'A mistura' }))).status).toBe(invalidInput.status);
      expect((await post(newMark({ chapterId: solo }))).status).toBe(notFound.status);
      closeToMembers();
      expect((await respond(request(libraryPaths.textMarks(solo), 'POST', issueMockSession(), newMark()))).status).toBe(notFound.status);
      expect((await respond(admin(libraryPaths.mark('x'), 'PUT', markChangeBody({ color: 'duvida', note: '', topic: null, hidden: null })))).status).toBe(invalidInput.status);
      expect((await respond(admin(libraryPaths.mark(solo), 'PUT', { color: 'duvida' }))).status).toBe(invalidInput.status);
      expect((await respond(admin(libraryPaths.mark('x'), 'DELETE'))).status).toBe(invalidInput.status);
      expect((await respond(request(libraryPaths.mark(solo), 'DELETE'))).status).toBe(forbidden.status);
      expect((await respond(request(libraryPaths.mark(solo), 'PUT', issueMockSession(), markChangeBody({ color: 'duvida', note: '', topic: null, hidden: null })))).status).toBe(forbidden.status);
    });

    it('stops at 5,000 marks, and forgets the marks of a deleted chapter or text', async () => {
      for (let index = 0; index < 4997; index += 1) {
        await respond(admin(libraryPaths.textMarks(solo), 'POST', newMark()));
      }
      expect((await respond(admin(libraryPaths.textMarks(solo), 'POST', newMark()))).status).toBe(limitReached.status);
      expect((await respond(admin(libraryPaths.chapter(solo, fixtureChapter.id), 'DELETE'))).status).toBe(204);
      expect(parseMarksBody(await (await respond(admin(libraryPaths.textMarks(solo)))).json())).toEqual([]);
    }, 60_000);

    it('keeps a mark whose block was deleted, as changed', async () => {
      const id = await created();
      const chapter = parseChapterBody(await (await respond(admin(libraryPaths.chapters(id), 'POST', { title: 'Um' }))).json());
      const block = { id: null, type: 'paragraph' as const, level: null, ordered: null, text: 'Raízes fortes.', imageId: null, emphasis: [] };
      const saved = parseChapterBody(
        await (await respond(admin(libraryPaths.chapter(id, chapter.id), 'PUT', chapterSaveBody({ title: 'Um', expectedVersion: 1, blocks: [block] })))).json(),
      );
      const blockId = saved.blocks[0]?.id ?? '';

      await respond(admin(libraryPaths.textMarks(id), 'POST', newMarkBody({ chapterId: chapter.id, blockId, start: 0, end: 6, quote: 'Raízes', color: 'revisar', note: '', topic: null, hidden: null })));
      await respond(admin(libraryPaths.chapter(id, chapter.id), 'PUT', chapterSaveBody({ title: 'Um', expectedVersion: 2, blocks: [] })));
      expect(parseMarksBody(await (await respond(admin(libraryPaths.textMarks(id)))).json())).toMatchObject([{ blockId: null, changed: true }]);
      expect((await respond(admin(libraryPaths.text(id), 'DELETE'))).status).toBe(204);
      expect(parseNotebookBody(await (await respond(admin(libraryPaths.marks))).json()).some((mark) => mark.textId === id)).toBe(false);
    });

    it('searches the chapters the reader can open, and refuses a query off-contract', async () => {
      const results = parseSearchBody(await (await respond(admin(libraryPaths.search(solo, 'três')))).json());

      expect(results.map((result) => result.blockId)).toEqual([fixtureChapter.blocks[1]?.id, fixtureChapter.blocks[4]?.id]);
      expect(parseSearchBody(await (await respond(admin(libraryPaths.search(solo, 'girassol')))).json())).toEqual([]);
      expect((await respond(admin(libraryPaths.search(solo, 'a')))).status).toBe(invalidInput.status);
      expect((await respond(admin(`${libraryPaths.search(solo, 'três')}&x=1`))).status).toBe(invalidInput.status);
      closeToMembers();
      expect((await respond(request(libraryPaths.search(solo, 'três')))).status).toBe(notFound.status);
    });

    it('starts with no marks outside the default scenario', async () => {
      resetMockLibrary('empty');
      expect(parseNotebookBody(await (await respond(admin(libraryPaths.marks))).json())).toEqual([]);
    });
  });

  describe('reviews (readings 17 and 18)', () => {
    it('gives the day\'s cards, counts each answer once and moves the card forward', async () => {
      const today = todayInSaoPaulo();
      const first = parseReviewsBody(await (await respond(admin(libraryPaths.reviews))).json());

      expect(first.due.map((card) => card.mark.hidden)).toEqual(['organismo', 'três']);
      expect(first.goal).toBe(10);
      expect(first.week.find((day) => day.date === today)?.cards).toBe(0);

      const markId = first.due[0]?.mark.id ?? '';
      const answered = parseReviewAnsweredBody(await (await respond(admin(libraryPaths.review(markId), 'POST', { answer: 'easy' }))).json());

      expect(answered).toEqual({ markId, intervalDays: 7, dueOn: addDays(today, 7) });
      expect((await respond(admin(libraryPaths.review(markId), 'POST', { answer: 'easy' }))).status).toBe(stale.status);

      const after = parseReviewsBody(await (await respond(admin(libraryPaths.reviews))).json());

      expect(after.due.map((card) => card.mark.hidden)).toEqual(['três']);
      expect(after.week.find((day) => day.date === today)?.cards).toBe(1);
      expect(after.upcoming).toEqual([{ date: addDays(today, 7), cards: 1 }]);
    });

    it('starts a card the day after a word is hidden, keeps it while a word stays, and forgets it without one', async () => {
      const notebook = parseNotebookBody(await (await respond(admin(libraryPaths.marks))).json());
      const plain = notebook.find((mark) => mark.hidden === null);
      const id = plain?.id ?? '';
      const change = { color: 'definicao' as const, note: '', topic: null };
      const tomorrow = addDays(todayInSaoPaulo(), 1);

      expect(parseMarkBody(await (await respond(admin(libraryPaths.mark(id), 'PUT', markChangeBody({ ...change, hidden: 'nutrição' })))).json()).hidden).toBe('nutrição');
      expect(parseReviewsBody(await (await respond(admin(libraryPaths.reviews))).json()).upcoming).toEqual([{ date: tomorrow, cards: 1 }]);
      await respond(admin(libraryPaths.mark(id), 'PUT', markChangeBody({ ...change, hidden: 'aeração' })));
      expect(parseReviewsBody(await (await respond(admin(libraryPaths.reviews))).json()).upcoming).toEqual([{ date: tomorrow, cards: 1 }]);
      await respond(admin(libraryPaths.mark(id), 'PUT', markChangeBody({ ...change, hidden: null })));
      expect(parseReviewsBody(await (await respond(admin(libraryPaths.reviews))).json()).upcoming).toEqual([]);
      expect((await respond(admin(libraryPaths.mark(id), 'PUT', markChangeBody({ ...change, hidden: 'girassol' })))).status).toBe(invalidInput.status);
      expect((await respond(admin(libraryPaths.mark(id), 'PUT', markChangeBody({ ...change, hidden: 'dois termos' })))).status).toBe(invalidInput.status);
    });

    it('sets the goal, and refuses what is off-contract or not the reader\'s', async () => {
      expect((await respond(admin(libraryPaths.reviewGoal, 'PUT', { cardsPerDay: 20 }))).status).toBe(204);
      expect(parseReviewsBody(await (await respond(admin(libraryPaths.reviews))).json()).goal).toBe(20);
      for (const body of [{ cardsPerDay: 0 }, { cardsPerDay: 101 }, { cardsPerDay: 1.5 }, { goal: 5 }]) {
        expect((await respond(admin(libraryPaths.reviewGoal, 'PUT', body))).status).toBe(invalidInput.status);
      }
      closeToMembers();
      expect((await respond(request(libraryPaths.reviewGoal, 'PUT', issueMockSession(), { cardsPerDay: 5 }))).status).toBe(forbidden.status);
      expect((await respond(request(libraryPaths.reviews))).status).toBe(forbidden.status);
      expect((await respond(request(libraryPaths.reviews, 'GET', null))).status).toBe(401);
      expect((await respond(request(libraryPaths.review(solo), 'POST', null, { answer: 'easy' }))).status).toBe(401);
      expect((await respond(request(libraryPaths.reviewGoal, 'PUT', null, { cardsPerDay: 5 }))).status).toBe(401);
      expect((await respond(admin(libraryPaths.review(solo), 'POST', { answer: 'later' }))).status).toBe(invalidInput.status);
      expect((await respond(admin(libraryPaths.review('x'), 'POST', { answer: 'easy' }))).status).toBe(invalidInput.status);
      expect((await respond(request(libraryPaths.review(solo), 'POST', issueMockSession(), { answer: 'easy' }))).status).toBe(forbidden.status);
      expect((await respond(admin(libraryPaths.review(solo), 'POST', { answer: 'easy' }))).status).toBe(notFound.status);
    });

    it('refuses a new mark whose hidden word is not in its passage', async () => {
      const paragraph = fixtureChapter.blocks[1];
      const body = newMarkBody({ chapterId: fixtureChapter.id, blockId: paragraph?.id ?? '', start: 64, end: 93, quote: 'estrutura, nutrição e aeração', color: 'importante', note: '', topic: null, hidden: 'girassol' });

      expect((await respond(admin(libraryPaths.textMarks(solo), 'POST', body))).status).toBe(invalidInput.status);
      expect((await respond(admin(libraryPaths.textMarks(solo), 'POST', { ...body, hidden: 'nutrição' }))).status).toBe(201);
    });
  });
});
