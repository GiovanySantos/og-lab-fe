import { describe, expect, it } from 'vitest';

import audiencesDefault from '../../../../contracts/library/v1/audiences.default.json';
import chapterCreated from '../../../../contracts/library/v1/chapter.created.json';
import chapterDefault from '../../../../contracts/library/v1/chapter.default.json';
import forbidden from '../../../../contracts/library/v1/forbidden.json';
import imageUnusable from '../../../../contracts/library/v1/image-unusable.json';
import invalidInput from '../../../../contracts/library/v1/invalid-input.json';
import limitReached from '../../../../contracts/library/v1/limit-reached.json';
import markCreated from '../../../../contracts/library/v1/mark.created.json';
import markDefault from '../../../../contracts/library/v1/mark.default.json';
import marksDefault from '../../../../contracts/library/v1/marks.default.json';
import marksEmpty from '../../../../contracts/library/v1/marks.empty.json';
import mineDefault from '../../../../contracts/library/v1/mine.default.json';
import mineEmpty from '../../../../contracts/library/v1/mine.empty.json';
import nicknameRequired from '../../../../contracts/library/v1/nickname-required.json';
import noContent from '../../../../contracts/library/v1/no-content.json';
import notFound from '../../../../contracts/library/v1/not-found.json';
import notebookDefault from '../../../../contracts/library/v1/notebook.default.json';
import reviewAnswered from '../../../../contracts/library/v1/review.answered.json';
import reviewsDefault from '../../../../contracts/library/v1/reviews.default.json';
import reviewsEmpty from '../../../../contracts/library/v1/reviews.empty.json';
import searchDefault from '../../../../contracts/library/v1/search.default.json';
import searchEmpty from '../../../../contracts/library/v1/search.empty.json';
import stale from '../../../../contracts/library/v1/stale.json';
import textAuthor from '../../../../contracts/library/v1/text.author.json';
import textCreated from '../../../../contracts/library/v1/text.created.json';
import textDefault from '../../../../contracts/library/v1/text.default.json';
import textsDefault from '../../../../contracts/library/v1/texts.default.json';
import textsEmpty from '../../../../contracts/library/v1/texts.empty.json';
import {
  chapterSaveBody,
  LibraryContractError,
  libraryErrors,
  markChangeBody,
  newMarkBody,
  newTextBody,
  parseAudience,
  parseAudiencesBody,
  parseChapterBody,
  parseMarkBody,
  parseReviewAnsweredBody,
  parseReviewsBody,
  parseMarksBody,
  parseMineBody,
  parseNoContent,
  parseNotebookBody,
  parseProgress,
  parseSearchBody,
  parseShelfBody,
  parseTextBody,
  textDetailsBody,
} from './libraryContract';

const text = textAuthor.body.text;
const chapter = chapterDefault.body.chapter;
const blocks = chapter.blocks;

describe('the library v1 validator', () => {
  it('reads every success fixture', () => {
    expect(parseShelfBody(textsDefault.body)).toHaveLength(3);
    expect(parseShelfBody(textsEmpty.body)).toEqual([]);
    expect(parseMineBody(mineDefault.body).map((each) => each.status)).toEqual(['draft', 'published', 'published']);
    expect(parseMineBody(mineEmpty.body)).toEqual([]);
    expect(parseTextBody(textDefault.body).canEdit).toBe(false);
    expect(parseTextBody(textCreated.body).chapters).toEqual([]);
    expect(parseChapterBody(chapterCreated.body).blocks).toEqual([]);
    expect(noContent).not.toHaveProperty('body');
    expect(parseNoContent(null)).toBeNull();
  });

  it('reads what an audience may name, and refuses anything else', () => {
    const options = parseAudiencesBody(audiencesDefault.body);

    expect(options.levels.map((level) => level.id)).toEqual(['novato', 'aluno', 'grower', 'crosser', 'polen-chucker', 'breeder']);
    expect(options.plans.map((plan) => plan.name)).toEqual(['Básico', 'Médio', 'Avançado']);
    expect(options.roles.map((role) => role.name)).toContain('Professor');
    expect(options.roles.map((role) => role.name)).not.toContain('admin');
    expect(() => parseAudiencesBody({ levels: [], plans: [] })).toThrow(LibraryContractError);
    expect(() => parseAudiencesBody({ levels: [{ id: 'novato' }], plans: [], roles: [] })).toThrow(LibraryContractError);
    expect(() => parseAudiencesBody({ levels: [], plans: [{ id: '', name: 'Básico' }], roles: [] })).toThrow(LibraryContractError);
    expect(() => parseAudiencesBody({ levels: [], plans: [], roles: [{ id: 'mestre', name: 'Mestre' }] })).toThrow(LibraryContractError);
  });

  it('keeps the fields a screen reads', () => {
    const read = parseTextBody(textAuthor.body);

    expect(read).toMatchObject({
      id: text.id,
      cover: 'verde',
      source: 'pdf',
      creatorNickname: 'zion',
      status: 'published',
      audience: { levelAndPlan: { minLevelId: 'novato', minPlanId: 'basic' }, roleIds: [] },
      canEdit: true,
    });
    expect(read.chapters[3]).toEqual({ id: text.chapters[3]?.id, title: 'Reaproveitando o solo', status: 'draft', wordCount: 820 });

    const parsed = parseChapterBody(chapterDefault.body);

    expect(parsed.blocks.map((block) => block.type)).toEqual(['heading', 'paragraph', 'list', 'quote', 'paragraph', 'image', 'note']);
    expect(parsed.blocks[0]?.level).toBe(2);
    expect(parsed.blocks[2]?.ordered).toBe(false);
    expect(parsed.blocks[5]?.image).toEqual({ id: '5e2d1c0b-9a8f-4e7d-8c6b-5a4f3e2d1c0b', width: 1280, height: 853 });
    expect(parsed.blocks[1]?.emphasis[0]).toEqual({ start: 64, end: 73, style: 'bold' });
    // A page holds an image and the words read from it, none when it was scanned.
    const page = parseChapterBody({ chapter: { ...chapterDefault.body.chapter, blocks: [{ ...chapterDefault.body.chapter.blocks[5], type: 'page', text: '' }] } });
    expect(page.blocks[0]?.type).toBe('page');
  });

  it('names the refusals as their fixtures do', () => {
    expect(libraryErrors).toEqual({
      forbidden: forbidden.body.error,
      notFound: notFound.body.error,
      stale: stale.body.error,
      limitReached: limitReached.body.error,
      nicknameRequired: nicknameRequired.body.error,
      imageUnusable: imageUnusable.body.error,
      invalidInput: invalidInput.body.error,
    });
  });

  it.each([
    ['an extra key', { ...text, extra: 1 }],
    ['an upper-case id', { ...text, id: text.id.toUpperCase() }],
    ['an empty title', { ...text, title: '' }],
    ['an unknown colour', { ...text, cover: { color: 'rosa' } }],
    ['a cover with another key', { ...text, cover: { color: 'verde', x: 1 } }],
    ['a creator with an id', { ...text, createdBy: { nickname: 'zion', id: 'x' } }],
    ['an unknown source', { ...text, source: 'odt' }],
    ['a negative count', { ...text, chapterCount: -1 }],
    ['a bad instant', { ...text, updatedAt: 'ontem' }],
    ['a flag that is not a boolean', { ...text, canEdit: 'sim' }],
    ['chapters that are not a list', { ...text, chapters: {} }],
    ['a chapter with an unknown status', { ...text, chapters: [{ ...text.chapters[0], status: 'archived' }] }],
    ['an unknown status', { ...text, status: 'hidden' }],
  ])('refuses a text with %s', (_name, value) => {
    expect(() => parseTextBody({ text: value })).toThrow(LibraryContractError);
  });

  it.each([
    ['a percent over 100', { chapterId: chapter.id, blockId: chapter.id, percent: 101 }],
    ['a fractional percent', { chapterId: chapter.id, blockId: chapter.id, percent: 1.5 }],
    ['a missing key', { chapterId: chapter.id, percent: 1 }],
  ])('refuses a place with %s', (_name, value) => {
    expect(() => parseProgress(value)).toThrow(LibraryContractError);
  });

  it('reads an audience by roles, and refuses one off-contract', () => {
    expect(parseAudience({ levelAndPlan: null, roleIds: [chapter.id] })).toEqual({ levelAndPlan: null, roleIds: [chapter.id] });
    expect(() => parseAudience({ levelAndPlan: null })).toThrow(LibraryContractError);
    expect(() => parseAudience({ levelAndPlan: { minLevelId: 'novato' }, roleIds: [] })).toThrow(LibraryContractError);
    expect(() => parseAudience({ levelAndPlan: { minLevelId: '', minPlanId: 'basic' }, roleIds: [] })).toThrow(LibraryContractError);
  });

  it.each([
    ['version 0', { ...chapter, version: 0 }],
    ['a bad neighbour', { ...chapter, nextId: 'x' }],
    ['a heading of level 4', { ...chapter, blocks: [{ ...blocks[0], level: 4 }] }],
    ['a paragraph with a level', { ...chapter, blocks: [{ ...blocks[1], level: 2 }] }],
    ['a list without ordered', { ...chapter, blocks: [{ ...blocks[2], ordered: null }] }],
    ['an image without its image', { ...chapter, blocks: [{ ...blocks[5], image: null }] }],
    ['a page without its image', { ...chapter, blocks: [{ ...blocks[5], type: 'page', image: null }] }],
    ['a paragraph with an image', { ...chapter, blocks: [{ ...blocks[5], type: 'paragraph' }] }],
    ['an image of no size', { ...chapter, blocks: [{ ...blocks[5], image: { id: blocks[5]?.image?.id, width: 0, height: 1 } }] }],
    ['an image with another key', { ...chapter, blocks: [{ ...blocks[5], image: { width: 1, height: 1 } }] }],
    ['an empty paragraph', { ...chapter, blocks: [{ ...blocks[1], text: '', emphasis: [] }] }],
    ['a span past its text', { ...chapter, blocks: [{ ...blocks[3], emphasis: [{ start: 0, end: 999, style: 'bold' }] }] }],
    ['an empty span', { ...chapter, blocks: [{ ...blocks[3], emphasis: [{ start: 2, end: 2, style: 'bold' }] }] }],
    ['a span of another style', { ...chapter, blocks: [{ ...blocks[3], emphasis: [{ start: 0, end: 1, style: 'under' }] }] }],
    ['a span with another key', { ...chapter, blocks: [{ ...blocks[3], emphasis: [{ start: 0, end: 1 }] }] }],
    ['a block with another key', { ...chapter, blocks: [{ ...blocks[3], extra: true }] }],
    ['blocks that are not a list', { ...chapter, blocks: null }],
  ])('refuses a chapter with %s', (_name, value) => {
    expect(() => parseChapterBody({ chapter: value })).toThrow(LibraryContractError);
  });

  it('refuses a body without its one key, and a 204 with a body', () => {
    expect(() => parseShelfBody({ texts: [], more: 1 })).toThrow(LibraryContractError);
    expect(() => parseShelfBody({ texts: {} })).toThrow(LibraryContractError);
    expect(() => parseMineBody({ texts: [{ ...mineDefault.body.texts[0], status: 'gone' }] })).toThrow(LibraryContractError);
    expect(() => parseShelfBody({ texts: [{ ...textsDefault.body.texts[0], status: 'published' }] })).toThrow(LibraryContractError);
    expect(() => parseMineBody({ texts: [textsDefault.body.texts[0]] })).toThrow(LibraryContractError);
    expect(() => parseNoContent({})).toThrow(LibraryContractError);
  });

  it('builds the bodies the app sends with exactly the contract\'s keys', () => {
    const details = { title: 'T', author: '', topic: 'Cultivo', description: '', cover: 'azul' as const, audience: null };

    expect(textDetailsBody(details)).toEqual({ title: 'T', author: '', topic: 'Cultivo', description: '', cover: { color: 'azul' }, audience: null });
    expect(newTextBody({ ...details, source: 'app' })).toEqual({ ...textDetailsBody(details), source: 'app' });
    expect(
      chapterSaveBody({
        title: 'Um',
        expectedVersion: 3,
        blocks: [{ id: null, type: 'paragraph', level: null, ordered: null, text: 'Oi', imageId: null, emphasis: [{ start: 0, end: 2, style: 'bold' }] }],
      }),
    ).toEqual({
      title: 'Um',
      expectedVersion: 3,
      blocks: [{ id: null, type: 'paragraph', level: null, ordered: null, text: 'Oi', imageId: null, emphasis: [{ start: 0, end: 2, style: 'bold' }] }],
    });
  });

  it('reads every mark, notebook and search fixture', () => {
    const marks = parseMarksBody(marksDefault.body);

    expect(marks).toHaveLength(4);
    expect(marks[0]).toMatchObject({ blockId: null, changed: true, color: 'duvida' });
    expect(marks[2]?.topic).toBe('Solo é organismo');
    expect(parseMarksBody(marksEmpty.body)).toEqual([]);
    expect(parseNotebookBody(notebookDefault.body)[1]).toMatchObject({ textTitle: 'Solo vivo na prática', chapterTitle: 'Montando o substrato' });
    expect(parseMarkBody(markCreated.body).color).toBe('revisar');
    expect(parseMarkBody(markDefault.body).note).toBe('Ler de novo antes da aula.');
    expect(parseSearchBody(searchDefault.body)).toHaveLength(2);
    expect(parseSearchBody(searchEmpty.body)).toEqual([]);
  });

  const mark = markCreated.body.mark;

  it.each([
    ['an extra key', { ...mark, extra: 1 }],
    ['an end before its start', { ...mark, end: mark.start }],
    ['an unknown colour', { ...mark, color: 'roxo' }],
    ['an empty quote', { ...mark, quote: '' }],
    ['an empty topic', { ...mark, topic: '' }],
    ['a changed that is not a boolean', { ...mark, changed: 'não' }],
    ['a bad block id', { ...mark, blockId: 'x' }],
  ])('refuses a mark with %s', (_name, value) => {
    expect(() => parseMarkBody({ mark: value })).toThrow(LibraryContractError);
  });

  it('refuses a notebook mark without its titles, and a search result off-contract', () => {
    expect(() => parseNotebookBody({ marks: [mark] })).toThrow(LibraryContractError);
    expect(() => parseNotebookBody({ marks: [{ ...mark, textTitle: '', chapterTitle: 'x' }] })).toThrow(LibraryContractError);
    expect(() => parseSearchBody({ results: [{ chapterId: mark.chapterId, blockId: mark.blockId }] })).toThrow(LibraryContractError);
  });

  it('builds the mark bodies with exactly the contract\'s keys', () => {
    const change = { color: 'duvida' as const, note: 'n', topic: null, hidden: 'ab' };

    expect(markChangeBody(change)).toEqual({ color: 'duvida', note: 'n', topic: null, hidden: 'ab' });
    expect(newMarkBody({ chapterId: 'c', blockId: 'b', start: 1, end: 3, quote: 'ab', ...change })).toEqual({
      chapterId: 'c',
      blockId: 'b',
      start: 1,
      end: 3,
      quote: 'ab',
      color: 'duvida',
      note: 'n',
      topic: null,
      hidden: 'ab',
    });
  });

  it('reads the reviews and an answer (readings 17 and 18)', () => {
    const reviews = parseReviewsBody(reviewsDefault.body);

    expect(reviews.due.map((card) => [card.mark.hidden, card.intervalDays, card.dueOn, card.next])).toEqual([
      ['adubo', 3, '2026-12-27', { forgot: 1, hard: 3, easy: 7 }],
      ['organismo', 1, '2026-12-29', { forgot: 1, hard: 3, easy: 7 }],
    ]);
    expect(reviews.goal).toBe(10);
    expect(reviews.week).toHaveLength(7);
    expect(reviews.upcoming).toEqual([{ date: '2026-12-30', cards: 1 }, { date: '2027-01-01', cards: 3 }]);
    expect(parseReviewsBody(reviewsEmpty.body).due).toEqual([]);
    expect(parseReviewAnsweredBody(reviewAnswered.body)).toEqual({ markId: 'e3c1a7f0-4b2d-4e9a-8c71-5d0f2a6b9c02', intervalDays: 7, dueOn: '2027-01-05' });
    expect(parseMarksBody(marksDefault.body).map((mark) => mark.hidden)).toEqual(['adubo', null, 'organismo', 'três']);
  });

  it('refuses reviews off-contract', () => {
    const [card] = reviewsDefault.body.due;
    const body = reviewsDefault.body;

    for (const bad of [
      { ...body, extra: 1 },
      { ...body, goal: 0 },
      { ...body, goal: 101 },
      { ...body, week: body.week.slice(1) },
      { ...body, week: [{ date: '29/12/2026', cards: 1 }, ...body.week.slice(1)] },
      { ...body, week: [{ date: '2026-13-45', cards: 1 }, ...body.week.slice(1)] },
      { ...body, week: [{ date: '2026-12-28' }, ...body.week.slice(1)] },
      { ...body, due: [{ ...card, intervalDays: 2 }] },
      { ...body, due: [{ ...card, extra: 1 }] },
      { ...body, due: [{ ...card, next: { forgot: 1, hard: 3 } }] },
      { ...body, due: [{ ...card, mark: { ...card?.mark, hidden: null } }] },
    ]) {
      expect(() => parseReviewsBody(bad)).toThrow(LibraryContractError);
    }
    expect(() => parseReviewAnsweredBody({ review: { markId: 'x', intervalDays: 7, dueOn: '2027-01-05' } })).toThrow(LibraryContractError);
    expect(() => parseReviewAnsweredBody({ review: { markId: card?.mark.id } })).toThrow(LibraryContractError);
  });
});
