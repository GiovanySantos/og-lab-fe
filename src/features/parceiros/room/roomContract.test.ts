import { describe, expect, it } from 'vitest';

import changesDefault from '../../../../contracts/creator-rooms/v1/changes.default.json';
import changesNone from '../../../../contracts/creator-rooms/v1/changes.none.json';
import changesReset from '../../../../contracts/creator-rooms/v1/changes.reset.json';
import forbidden from '../../../../contracts/creator-rooms/v1/forbidden.json';
import imageUnusable from '../../../../contracts/creator-rooms/v1/image-unusable.json';
import invalidInput from '../../../../contracts/creator-rooms/v1/invalid-input.json';
import messageCreated from '../../../../contracts/creator-rooms/v1/message.created.json';
import messageCreatedImage from '../../../../contracts/creator-rooms/v1/message.created-image.json';
import messageDefault from '../../../../contracts/creator-rooms/v1/message.default.json';
import messagesDefault from '../../../../contracts/creator-rooms/v1/messages.default.json';
import messagesEmpty from '../../../../contracts/creator-rooms/v1/messages.empty.json';
import nicknameRequired from '../../../../contracts/creator-rooms/v1/nickname-required.json';
import noContent from '../../../../contracts/creator-rooms/v1/no-content.json';
import notFound from '../../../../contracts/creator-rooms/v1/not-found.json';
import rateLimited from '../../../../contracts/creator-rooms/v1/rate-limited.json';
import unavailable from '../../../../contracts/creator-rooms/v1/unavailable.json';
import { HttpError } from '../../../lib/http';
import { roomKeys, roomPaths } from './roomApi';
import {
  RoomContractError,
  isRoomRefusal,
  parseRoomChanges,
  parseRoomMessage,
  parseRoomMessageBody,
  parseRoomMessagePage,
  parseRoomNoContent,
  roomFailureMessage,
  roomFailureMessages,
  roomFailureTexts,
  roomRefusals,
  roomSendFailure,
  roomSendFailures,
} from './roomContract';

const refusal = (fixture: { readonly status: number; readonly body: { readonly error: string } }) => new HttpError(fixture.status, fixture.body.error);
const message = messagesDefault.body.messages[0];

describe('the creator rooms contract v1', () => {
  it('names the routes and the cache keys under the space', () => {
    expect(roomPaths.messages('a b')).toBe('/partners/a%20b/messages');
    expect(roomPaths.changes('x')).toBe('/partners/x/messages/changes');
    expect(roomPaths.message('x', 'y/z')).toBe('/partners/x/messages/y%2Fz');
    expect(roomPaths.reports('x', 'y')).toBe('/partners/x/messages/y/reports');
    expect(roomKeys.messages('x')).toEqual(['partners', 'room', 'x', 'messages']);
    expect(roomKeys.feedVersion('x')).toEqual(['partners', 'room', 'x', 'feed-version']);
  });

  it('reads every success fixture', () => {
    const page = parseRoomMessagePage(messagesDefault.body);

    expect(page.messages.map((item) => [item.author.nickname, item.isCreator])).toEqual([
      ['canal.do.cultivo', true],
      ['aninha', false],
      ['cobalo', false],
      ['canal.do.cultivo', true],
    ]);
    expect(page.messages[1]).toMatchObject({ canEdit: true, canDelete: true, canReport: false, editedAt: '2026-12-15T19:22:00.000Z' });
    expect(page.nextBefore).toBe(messagesDefault.body.nextBefore);
    expect(parseRoomMessagePage(messagesEmpty.body)).toEqual({ messages: [], nextBefore: null });
    expect(parseRoomChanges(changesDefault.body)).toMatchObject({ feedVersion: '57', reset: false, deletedIds: ['c1a2b3c4-d5e6-4f7a-8b9c-0d1e2f3a4b02'] });
    expect(parseRoomChanges(changesNone.body).messages).toEqual([]);
    expect(parseRoomChanges(changesReset.body).reset).toBe(true);
    expect(parseRoomMessageBody(messageCreated.body)).toMatchObject({ author: { nickname: 'aninha' }, canEdit: true });
    expect(parseRoomMessageBody(messageDefault.body).editedAt).not.toBeNull();
    expect(page.messages.map((item) => item.image)).toEqual([null, null, null, { id: 'd4f6a8c0-5e7b-4c9d-8f1a-3b5d7f9e2c6b', width: 2048, height: 1536 }]);
    expect(parseRoomMessageBody(messageCreatedImage.body)).toMatchObject({ text: '', image: { width: 1536, height: 2048 } });
    expect(parseRoomNoContent(null)).toBeNull();
    expect(noContent.status).toBe(204);
  });

  it.each([
    ['an extra key', { ...message, likes: 0 }],
    ['an empty id', { ...message, id: '' }],
    ['an empty text and no image', { ...message, text: '' }],
    ['a text that is not a string', { ...message, text: null }],
    ['an image with an upper-case id', { ...message, image: { id: 'D4F6A8C0-5E7B-4C9D-8F1A-3B5D7F9E2C6B', width: 2, height: 2 } }],
    ['an image too large', { ...message, image: { id: 'd4f6a8c0-5e7b-4c9d-8f1a-3b5d7f9e2c6b', width: 4097, height: 2 } }],
    ['no image key', { ...message, image: undefined }],
    ['an author with more than a nickname', { ...message, author: { nickname: 'x', accountId: 'y' } }],
    ['an empty nickname', { ...message, author: { nickname: '' } }],
    ['a date that is not an instant', { ...message, createdAt: 'ontem' }],
    ['an edit date that is not an instant', { ...message, editedAt: 'ontem' }],
    ['a flag that is not a boolean', { ...message, canReport: 'yes' }],
  ])('refuses a message with %s', (_case, value) => {
    expect(() => parseRoomMessage(value)).toThrow(RoomContractError);
  });

  it('refuses the bodies around the messages when they are off-contract', () => {
    expect(() => parseRoomMessagePage({ messages: [] })).toThrow(RoomContractError);
    expect(() => parseRoomMessagePage({ messages: {}, nextBefore: null })).toThrow(RoomContractError);
    expect(() => parseRoomMessagePage({ messages: [], nextBefore: 3 })).toThrow(RoomContractError);
    expect(() => parseRoomMessageBody({ message, extra: 1 })).toThrow(RoomContractError);
    expect(() => parseRoomNoContent({})).toThrow(RoomContractError);
  });

  it('pins the refusals it tells apart to the fixtures', () => {
    expect(roomRefusals.notFound.error).toBe(notFound.body.error);
    expect(roomRefusals.forbidden.error).toBe(forbidden.body.error);
    expect(roomRefusals.nicknameRequired.error).toBe(nicknameRequired.body.error);
    expect(roomRefusals.imageUnusable.error).toBe(imageUnusable.body.error);
    expect(imageUnusable.status).toBe(roomRefusals.imageUnusable.status);
    expect(isRoomRefusal(refusal(notFound), 'notFound')).toBe(true);
    expect(isRoomRefusal(refusal(forbidden), 'notFound')).toBe(false);
  });

  it('words every failure in pt-BR, each with room kept for it', () => {
    const fixtures = [notFound, nicknameRequired, forbidden, invalidInput, imageUnusable, rateLimited, unavailable];

    expect(fixtures.map((fixture) => roomFailureMessage(refusal(fixture)))).toEqual([...roomFailureMessages]);
    expect(roomFailureMessage(new Error('offline'))).toBe(roomFailureTexts.unavailable);
    expect(fixtures.map((fixture) => roomSendFailure(refusal(fixture)))).toEqual(Object.values(roomSendFailures));
    expect(roomSendFailure(new Error('offline'))).toBe(roomSendFailures.unavailable);
  });
});
