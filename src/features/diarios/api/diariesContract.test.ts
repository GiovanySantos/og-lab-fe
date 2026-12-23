import { describe, expect, it } from 'vitest';

import changesDefault from '../../../../contracts/diaries/v1/changes.default.json';
import changesNone from '../../../../contracts/diaries/v1/changes.none.json';
import changesReset from '../../../../contracts/diaries/v1/changes.reset.json';
import diariesDefault from '../../../../contracts/diaries/v1/diaries.default.json';
import diariesEmpty from '../../../../contracts/diaries/v1/diaries.empty.json';
import diaryCreated from '../../../../contracts/diaries/v1/diary.created.json';
import diaryDefault from '../../../../contracts/diaries/v1/diary.default.json';
import forbidden from '../../../../contracts/diaries/v1/forbidden.json';
import invalidInput from '../../../../contracts/diaries/v1/invalid-input.json';
import imageUnusable from '../../../../contracts/diaries/v1/image-unusable.json';
import messageCreatedImage from '../../../../contracts/diaries/v1/message.created-image.json';
import messageCreated from '../../../../contracts/diaries/v1/message.created.json';
import messageDefault from '../../../../contracts/diaries/v1/message.default.json';
import messagesDefault from '../../../../contracts/diaries/v1/messages.default.json';
import nicknameRequired from '../../../../contracts/diaries/v1/nickname-required.json';
import notFound from '../../../../contracts/diaries/v1/not-found.json';
import pinnedDefault from '../../../../contracts/diaries/v1/pinned.default.json';
import pinnedNone from '../../../../contracts/diaries/v1/pinned.none.json';
import rateLimited from '../../../../contracts/diaries/v1/rate-limited.json';
import stale from '../../../../contracts/diaries/v1/stale.json';
import unavailable from '../../../../contracts/diaries/v1/unavailable.json';
import { HttpError } from '../../../lib/http';
import {
  DiariesContractError,
  cleanText,
  diaryFailureMessage,
  diaryFailureMessages,
  diaryGoneMessage,
  diaryRefusals,
  diaryTitleError,
  diaryTitleMessages,
  isDiaryRefusal,
  messageGoneMessage,
  messageTextError,
  messageTextMessages,
  newStrainError,
  nicknameRequiredMessage,
  parseDiary,
  parseDiaryBody,
  parseDiaryPage,
  parseMessage,
  parseMessageBody,
  parseMessageChanges,
  parseMessagePage,
  parseNoContent,
  parsePinnedBody,
  sendFailureMessage,
  sendFailureMessages,
  staleDiaryMessage,
  strainMessages,
  strainsError,
  textLength,
} from './diariesContract';

const httpError = (fixture: { status: number; body: { error: string } }) => new HttpError(fixture.status, fixture.body.error);

describe('the diaries contract validator', () => {
  it('reads every member fixture', () => {
    const page = parseDiaryPage(diariesDefault.body);
    expect(page.diaries.length).toBeGreaterThan(1);
    expect(page.diaries[0]).toMatchObject({ title: 'Northern Lights no armário', visibility: 'public', pinned: true });
    expect(parseDiaryPage(diariesEmpty.body)).toEqual({ diaries: [], nextCursor: null });
    expect(parseDiaryBody(diaryDefault.body).owner).toEqual({ nickname: 'aninha' });
    expect(parseDiaryBody(diaryCreated.body).isOwner).toBe(true);
    expect(parsePinnedBody(pinnedDefault.body)?.pinned).toBe(true);
    expect(parsePinnedBody(pinnedNone.body)).toBeNull();
    expect(parseMessagePage(messagesDefault.body).messages[0]?.author).toEqual({ nickname: 'aninha' });
    expect(parseMessageBody(messageCreated.body).text).toBe('Hoje fiz a primeira poda apical.');
    expect(parseMessageBody(messageDefault.body).editedAt).not.toBeNull();
    expect(parseNoContent(null)).toBeNull();
  });

  it('reads the images of the messages (readings chosen 19)', () => {
    const images = parseMessagePage(messagesDefault.body).messages.map((item) => item.image);

    expect(images).toEqual([
      null,
      { id: '2f6b8d4a-1c3e-4a5b-9d7f-0e8c6a4b2d19', width: 1536, height: 2048 },
      null,
      { id: '0b1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e', width: 1536, height: 2048 },
      { id: '3c4d5e6f-7a8b-4c9d-8e0f-1a2b3c4d5e6f', width: 2048, height: 1536 },
    ]);
    expect(parseMessageBody(messageCreatedImage.body)).toMatchObject({
      text: '',
      image: { id: '7c9e6679-7425-40de-944b-e07fc1f90ae7', width: 2048, height: 1536 },
    });
    expect(parseMessageBody(messageCreated.body).image).toBeNull();
    expect(imageUnusable.status).toBe(422);
  });

  it('reads the feed changes fixtures', () => {
    const changes = parseMessageChanges(changesDefault.body);

    expect(changes.feedVersion).toBe('42');
    expect(changes.reset).toBe(false);
    expect(changes.messages.map((item) => item.author.nickname)).toEqual(['aninha', 'zion']);
    expect(changes.deletedIds).toEqual(['b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e']);
    expect(parseMessageChanges(changesNone.body)).toEqual({ feedVersion: '42', reset: false, messages: [], deletedIds: [] });
    expect(parseMessageChanges(changesReset.body).reset).toBe(true);
  });

  const none = changesNone.body;

  it.each([
    ['an extra key', { ...none, nextBefore: null }],
    ['a numeric version', { ...none, feedVersion: 42 }],
    ['a version with a leading zero', { ...none, feedVersion: '042' }],
    ['an empty version', { ...none, feedVersion: '' }],
    ['a 19-digit version', { ...none, feedVersion: '1'.repeat(19) }],
    ['a string reset', { ...none, reset: 'no' }],
    ['messages that are not a list', { ...none, messages: {} }],
    ['deleted ids that are not a list', { ...none, deletedIds: 'x' }],
    ['a numeric deleted id', { ...none, deletedIds: [1] }],
    ['a public message', { ...none, messages: [{ id: 'x', author: { nickname: 'a' }, text: 't', createdAt: '2026-12-09T08:20:00.000Z', editedAt: null }] }],
  ])('refuses changes with %s', (_case, value) => {
    expect(() => parseMessageChanges(value)).toThrow(DiariesContractError);
  });

  it('takes the version 0', () => {
    expect(parseMessageChanges({ ...none, feedVersion: '0' }).feedVersion).toBe('0');
  });

  const diary = diaryDefault.body.diary;
  const message = messageCreated.body.message;

  it.each([
    ['an extra key', { ...diary, cover: null }],
    ['a numeric id', { ...diary, id: 1 }],
    ['an unknown visibility', { ...diary, visibility: 'link' }],
    ['a date that is not an instant', { ...diary, createdAt: 'ontem' }],
    ['a string flag', { ...diary, pinned: 'yes' }],
    ['no strains', { ...diary, strains: [] }],
    ['a numeric strain', { ...diary, strains: [7] }],
    ['an owner with a name', { ...diary, owner: { nickname: 'aninha', displayName: 'Ana' } }],
  ])('refuses a diary with %s', (_case, value) => {
    expect(() => parseDiary(value)).toThrow(DiariesContractError);
  });

  it.each([
    ['an extra key', { ...message, media: [] }],
    ['a numeric text', { ...message, text: 3 }],
    ['an edit date that is not an instant', { ...message, editedAt: 'agora' }],
    ['a string flag', { ...message, canReport: 'no' }],
    ['a numeric author', { ...message, author: { nickname: 1 } }],
    ['no image key', { ...Object.fromEntries(Object.entries(message).filter(([key]) => key !== 'image')) }],
    ['an image without its size', { ...message, image: { id: '7c9e6679-7425-40de-944b-e07fc1f90ae7' } }],
    ['an image with an extra key', { ...message, image: { id: '7c9e6679-7425-40de-944b-e07fc1f90ae7', width: 1, height: 1, url: 'x' } }],
    ['an image id in upper case', { ...message, image: { id: '7C9E6679-7425-40DE-944B-E07FC1F90AE7', width: 1, height: 1 } }],
    ['an image id that is not a UUID', { ...message, image: { id: 'foto', width: 1, height: 1 } }],
    ['an image of no width', { ...message, image: { id: '7c9e6679-7425-40de-944b-e07fc1f90ae7', width: 0, height: 1 } }],
    ['an image over 4096 pixels', { ...message, image: { id: '7c9e6679-7425-40de-944b-e07fc1f90ae7', width: 1, height: 4097 } }],
    ['an image of a fractional size', { ...message, image: { id: '7c9e6679-7425-40de-944b-e07fc1f90ae7', width: 1.5, height: 1 } }],
    ['an image that is a string', { ...message, image: 'foto.jpg' }],
  ])('refuses a message with %s', (_case, value) => {
    expect(() => parseMessage(value)).toThrow(DiariesContractError);
  });

  it.each([
    ['a list without its cursor', () => parseDiaryPage({ diaries: [] })],
    ['a list with an empty cursor', () => parseDiaryPage({ diaries: [], nextCursor: '' })],
    ['a feed without its cursor', () => parseMessagePage({ messages: [] })],
    ['a feed with a long cursor', () => parseMessagePage({ messages: [], nextBefore: 'x'.repeat(201) })],
    ['a diary body with more keys', () => parseDiaryBody({ diary, extra: 1 })],
    ['a pinned body without its key', () => parsePinnedBody({})],
    ['a message body without its key', () => parseMessageBody({})],
    ['a 204 with a body', () => parseNoContent({})],
  ])('refuses %s', (_case, read) => {
    expect(read).toThrow(DiariesContractError);
  });

  it('tells the refusals apart by the fixtures’ exact strings', () => {
    expect(diaryRefusals.notFound).toEqual({ status: notFound.status, error: notFound.body.error });
    expect(diaryRefusals.stale).toEqual({ status: stale.status, error: stale.body.error });
    expect(diaryRefusals.nicknameRequired).toEqual({ status: nicknameRequired.status, error: nicknameRequired.body.error });
    expect(diaryRefusals.forbidden).toEqual({ status: forbidden.status, error: forbidden.body.error });
    expect(isDiaryRefusal(httpError(stale), 'stale')).toBe(true);
    expect(isDiaryRefusal(httpError(nicknameRequired), 'stale')).toBe(false);
  });

  it('turns every failure into its pt-BR text, never the server’s', () => {
    expect(diaryFailureMessage(httpError(notFound))).toBe(diaryGoneMessage);
    expect(diaryFailureMessage(httpError(notFound), 'message')).toBe(messageGoneMessage);
    expect(diaryFailureMessage(httpError(stale))).toBe(staleDiaryMessage);
    expect(diaryFailureMessage(httpError(nicknameRequired))).toBe(nicknameRequiredMessage);
    const others = [forbidden, invalidInput, rateLimited, unavailable].map((fixture) => diaryFailureMessage(httpError(fixture)));
    others.push(diaryFailureMessage(new Error('offline')));
    for (const text of others) {
      expect(diaryFailureMessages).toContain(text);
    }
    expect(new Set(others).size).toBe(4);

    const sends = [notFound, nicknameRequired, forbidden, invalidInput, rateLimited, unavailable, imageUnusable].map((fixture) =>
      sendFailureMessage(httpError(fixture)),
    );
    expect(sends).toEqual([...sendFailureMessages]);
    expect(diaryRefusals.imageUnusable.error).toBe(imageUnusable.body.error);
  });

  it('lets the text be empty beside an image, and only there', () => {
    expect(messageTextError('  ', true)).toBeUndefined();
    expect(messageTextError('  ')).toBe(messageTextMessages[0]);
    expect(messageTextError('a'.repeat(4001), true)).toBe(messageTextMessages[1]);
    expect(messageTextError('Legenda', true)).toBeUndefined();
  });
});

describe('the diary fields', () => {
  it('counts and cleans text as og-lab-be does', () => {
    expect(textLength('  é  ')).toBe(1);
    expect(textLength('🌱🌱')).toBe(2);
    expect(cleanText(' linha 1\r\nlinha 2 ')).toBe('linha 1\nlinha 2');
  });

  it('checks the diary name', () => {
    expect(diaryTitleError(' ')).toBe(diaryTitleMessages[0]);
    expect(diaryTitleError('a'.repeat(80))).toBeUndefined();
    expect(diaryTitleError('a'.repeat(81))).toBe(diaryTitleMessages[1]);
    expect(diaryTitleError('Diário​')).toBe(diaryTitleMessages[2]);
    expect(diaryTitleError('linha\nquebrada')).toBe(diaryTitleMessages[2]);
  });

  it('checks a strain before it joins the list, and the list before a save', () => {
    expect(newStrainError(' ', [])).toBe(strainMessages[5]);
    expect(newStrainError('a'.repeat(61), [])).toBe(strainMessages[1]);
    expect(newStrainError('Blue\u0007', [])).toBe(strainMessages[4]);
    expect(newStrainError(' blue dream ', ['Blue Dream'])).toBe(strainMessages[2]);
    expect(newStrainError('Haze', Array.from({ length: 10 }, (_, index) => `G${String(index)}`))).toBe(strainMessages[3]);
    expect(newStrainError('Haze', ['Blue Dream'])).toBeUndefined();
    expect(strainsError([])).toBe(strainMessages[0]);
    expect(strainsError(['Haze'])).toBeUndefined();
  });

  it('checks a message, line breaks allowed', () => {
    expect(messageTextError('\n ')).toBe(messageTextMessages[0]);
    expect(messageTextError('a'.repeat(4000))).toBeUndefined();
    expect(messageTextError('a'.repeat(4001))).toBe('A mensagem pode ter até 4.000 caracteres.');
    expect(messageTextError('linha 1\nlinha 2')).toBeUndefined();
    expect(messageTextError('tab\there')).toBe(messageTextMessages[2]);
  });
});
