import { describe, expect, it } from 'vitest';

import changesDefault from '../../../../contracts/discussions/v1/changes.default.json';
import changesNone from '../../../../contracts/discussions/v1/changes.none.json';
import changesReset from '../../../../contracts/discussions/v1/changes.reset.json';
import discussionCreated from '../../../../contracts/discussions/v1/discussion.created.json';
import discussionDefault from '../../../../contracts/discussions/v1/discussion.default.json';
import discussionsDefault from '../../../../contracts/discussions/v1/discussions.default.json';
import discussionsEmpty from '../../../../contracts/discussions/v1/discussions.empty.json';
import forbidden from '../../../../contracts/discussions/v1/forbidden.json';
import forumsDefault from '../../../../contracts/discussions/v1/forums.default.json';
import forumsEmpty from '../../../../contracts/discussions/v1/forums.empty.json';
import hasReplies from '../../../../contracts/discussions/v1/has-replies.json';
import imageUnusable from '../../../../contracts/discussions/v1/image-unusable.json';
import invalidInput from '../../../../contracts/discussions/v1/invalid-input.json';
import locked from '../../../../contracts/discussions/v1/locked.json';
import messageCreatedImage from '../../../../contracts/discussions/v1/message.created-image.json';
import messageCreated from '../../../../contracts/discussions/v1/message.created.json';
import messageDefault from '../../../../contracts/discussions/v1/message.default.json';
import messagesDefault from '../../../../contracts/discussions/v1/messages.default.json';
import nicknameRequired from '../../../../contracts/discussions/v1/nickname-required.json';
import notFound from '../../../../contracts/discussions/v1/not-found.json';
import pinnedDefault from '../../../../contracts/discussions/v1/pinned.default.json';
import pinnedNone from '../../../../contracts/discussions/v1/pinned.none.json';
import pinsFull from '../../../../contracts/discussions/v1/pins-full.json';
import rateLimited from '../../../../contracts/discussions/v1/rate-limited.json';
import stale from '../../../../contracts/discussions/v1/stale.json';
import unavailable from '../../../../contracts/discussions/v1/unavailable.json';
import { HttpError } from '../../../lib/httpErrors';
import {
  DiscussionsContractError,
  discussionFailureMessage,
  discussionFailureTexts,
  discussionRefusals,
  discussionTitleError,
  discussionTitleMessages,
  isDiscussionRefusal,
  parseDiscussion,
  parseDiscussionBody,
  parseDiscussionChanges,
  parseDiscussionMessage,
  parseDiscussionMessageBody,
  parseDiscussionMessagePage,
  parseDiscussionPage,
  parseForum,
  parseForumsBody,
  parseNoContent,
  parsePinnedDiscussions,
  removalReasonError,
  removalReasonMessages,
  topicIdsError,
  topicMessages,
} from './discussionsContract';

const httpError = (fixture: { status: number; body: { error: string } }) => new HttpError(fixture.status, fixture.body.error);

describe('the discussions contract validator', () => {
  it('reads every success fixture', () => {
    const forums = parseForumsBody(forumsDefault.body);
    expect(forums.map((forum) => forum.id)).toEqual(['duvidas', 'breeders']);
    expect(forums[0]?.topics.map((topic) => topic.name)).toEqual([
      'Orgânico',
      'Genética',
      'Mineral',
      'Espaço de cultivo',
      'Iluminação',
      'Deficiências',
      'Pragas',
      'Dúvidas jurídicas',
      'DIY ideias e projetos',
      'Extração',
      'Secagem e cura',
      'Vaporizadores',
    ]);
    expect(forums[1]?.topics).toEqual([]);
    expect(parseForumsBody(forumsEmpty.body)).toEqual([]);

    const page = parseDiscussionPage(discussionsDefault.body);
    expect(page.discussions[0]).toMatchObject({ featured: true, locked: true, can: { reply: false } });
    expect(page.discussions.find((item) => item.status === 'resolved')?.answerMessageId).not.toBeNull();
    expect(page.nextCursor).not.toBeNull();
    expect(parseDiscussionPage(discussionsEmpty.body)).toEqual({ discussions: [], nextCursor: null });

    expect(parseDiscussionBody(discussionDefault.body)).toMatchObject({ pinned: true, author: { nickname: 'aninha' } });
    expect(parseDiscussionBody(discussionCreated.body).can.delete).toBe(true);
    expect(parsePinnedDiscussions(pinnedDefault.body)).toHaveLength(1);
    expect(parsePinnedDiscussions(pinnedNone.body)).toEqual([]);

    const feed = parseDiscussionMessagePage(messagesDefault.body);
    expect(feed.messages[0]?.isOpening).toBe(true);
    expect(feed.messages.find((item) => item.removed)?.text).toBeNull();
    expect(parseDiscussionMessageBody(messageCreated.body).canDelete).toBe(true);
    expect(parseDiscussionMessageBody(messageDefault.body).editedAt).not.toBeNull();

    const changes = parseDiscussionChanges(changesDefault.body);
    expect(changes.messages.map((item) => item.removed)).toEqual([true, false]);
    expect(changes.deletedIds).toHaveLength(1);
    expect(parseDiscussionChanges(changesNone.body).messages).toEqual([]);
    expect(parseDiscussionChanges(changesReset.body).reset).toBe(true);
    expect(parseNoContent(null)).toBeNull();
  });

  it('reads the images of the messages, the opening one included (readings chosen 15)', () => {
    const feed = parseDiscussionMessagePage(messagesDefault.body).messages;

    expect(feed.map((item) => item.image)).toEqual([
      { id: 'a1c3e5f7-2b4d-4f6a-8c0e-1d3f5a7b9c2e', width: 1536, height: 2048 },
      null,
      null,
      null,
      { id: 'b2d4f6a8-3c5e-4a7b-9d1f-2e4a6c8e0d3f', width: 2048, height: 1536 },
    ]);
    expect(feed[0]?.isOpening).toBe(true);
    expect(feed.at(-1)?.text).toBe('');
    // A removed message carries neither its text nor its image.
    expect(feed.find((item) => item.removed)).toMatchObject({ text: null, image: null });
    expect(parseDiscussionMessageBody(messageCreatedImage.body)).toMatchObject({
      text: '',
      image: { id: 'c3e5a7b9-4d6f-4b8c-8e2a-3f5b7d9f1e4a', width: 2048, height: 1536 },
    });
    expect(parseDiscussionMessageBody(messageCreated.body).image).toBeNull();
    expect(parseDiscussionMessageBody(messageDefault.body).image).not.toBeNull();
    expect(parseDiscussionChanges(changesDefault.body).messages.map((item) => item.image)).toEqual([null, null]);
    expect(imageUnusable.status).toBe(422);
  });

  const forum = forumsDefault.body.forums[0];
  const discussion = discussionDefault.body.discussion;
  const message = messageCreated.body.message;
  const removed = messagesDefault.body.messages[2];

  it.each([
    ['an extra key', { ...forum, icon: null }],
    ['an empty id', { ...forum, id: '' }],
    ['a negative count', { ...forum, discussionCount: -1 }],
    ['a fractional count', { ...forum, discussionCount: 1.5 }],
    ['a date that is not an instant', { ...forum, lastActivityAt: 'ontem' }],
    ['a string flag', { ...forum, canCreate: 'yes' }],
    ['topics that are not a list', { ...forum, topics: {} }],
    ['a topic without its count', { ...forum, topics: [{ id: 'organico', name: 'Orgânico', hasNew: false }] }],
    ['a topic with a string count', { ...forum, topics: [{ id: 'organico', name: 'Orgânico', discussionCount: '3', hasNew: false }] }],
  ])('refuses a forum with %s', (_case, value) => {
    expect(() => parseForum(value)).toThrow(DiscussionsContractError);
  });

  it('takes an empty forum', () => {
    expect(parseForum({ ...forum, lastActivityAt: null, discussionCount: 0 }).lastActivityAt).toBeNull();
  });

  it.each([
    ['an extra key', { ...discussion, views: 3 }],
    ['an empty title', { ...discussion, title: '' }],
    ['an unknown status', { ...discussion, status: 'closed' }],
    ['an answer on an open discussion', { ...discussion, answerMessageId: messagesDefault.body.messages[3]?.id }],
    ['a numeric answer', { ...discussion, status: 'resolved', answerMessageId: 7 }],
    ['a date that is not an instant', { ...discussion, updatedAt: 'agora' }],
    ['a string flag', { ...discussion, locked: 'no' }],
    ['a forum with an extra key', { ...discussion, forum: { id: 'duvidas', name: 'Dúvidas', topics: [] } }],
    ['topics that are not a list', { ...discussion, topics: 'organico' }],
    ['an author with a name', { ...discussion, author: { nickname: 'aninha', name: 'Ana' } }],
    ['abilities without one', { ...discussion, can: { edit: true, delete: false, resolve: true, reply: true } }],
    ['a string ability', { ...discussion, can: { ...discussion.can, reply: 'yes' } }],
  ])('refuses a discussion with %s', (_case, value) => {
    expect(() => parseDiscussion(value)).toThrow(DiscussionsContractError);
  });

  it('takes a resolved discussion with its answer', () => {
    const answer = messagesDefault.body.messages[3]?.id ?? '';
    expect(parseDiscussion({ ...discussion, status: 'resolved', answerMessageId: answer }).answerMessageId).toBe(answer);
  });

  it.each([
    ['an extra key', { ...message, media: [] }],
    ['an empty id', { ...message, id: '' }],
    ['a null text', { ...message, text: null }],
    ['an edit date that is not an instant', { ...message, editedAt: 'agora' }],
    ['a string flag', { ...message, canRemove: 'no' }],
    ['a removed message with text', { ...removed, text: 'ainda aqui' }],
    ['a removed message that can be reported', { ...removed, canReport: true }],
    ['a removed message that can be removed again', { ...removed, canRemove: true }],
    ['a removed message that can be edited', { ...removed, canEdit: true }],
    ['a removed message that can be deleted', { ...removed, canDelete: true }],
    ['a removed message with an image', { ...removed, image: { id: 'a1c3e5f7-2b4d-4f6a-8c0e-1d3f5a7b9c2e', width: 1, height: 1 } }],
    ['no image key', Object.fromEntries(Object.entries(message).filter(([key]) => key !== 'image'))],
    ['an image without its size', { ...message, image: { id: 'a1c3e5f7-2b4d-4f6a-8c0e-1d3f5a7b9c2e' } }],
    ['an image with an extra key', { ...message, image: { id: 'a1c3e5f7-2b4d-4f6a-8c0e-1d3f5a7b9c2e', width: 1, height: 1, url: 'x' } }],
    ['an image id in upper case', { ...message, image: { id: 'A1C3E5F7-2B4D-4F6A-8C0E-1D3F5A7B9C2E', width: 1, height: 1 } }],
    ['an image id that is not a UUID', { ...message, image: { id: 'foto', width: 1, height: 1 } }],
    ['an image of no width', { ...message, image: { id: 'a1c3e5f7-2b4d-4f6a-8c0e-1d3f5a7b9c2e', width: 0, height: 1 } }],
    ['an image over 4096 pixels', { ...message, image: { id: 'a1c3e5f7-2b4d-4f6a-8c0e-1d3f5a7b9c2e', width: 1, height: 4097 } }],
    ['an image of a fractional size', { ...message, image: { id: 'a1c3e5f7-2b4d-4f6a-8c0e-1d3f5a7b9c2e', width: 1.5, height: 1 } }],
    ['an image that is a string', { ...message, image: 'foto.jpg' }],
  ])('refuses a message with %s', (_case, value) => {
    expect(() => parseDiscussionMessage(value)).toThrow(DiscussionsContractError);
  });

  const none = changesNone.body;

  it.each([
    ['a forums body with more keys', () => parseForumsBody({ forums: [], total: 0 })],
    ['a list without its cursor', () => parseDiscussionPage({ discussions: [] })],
    ['a list with an empty cursor', () => parseDiscussionPage({ discussions: [], nextCursor: '' })],
    ['a list that is not a list', () => parseDiscussionPage({ discussions: {}, nextCursor: null })],
    ['a feed with a long cursor', () => parseDiscussionMessagePage({ messages: [], nextBefore: 'x'.repeat(201) })],
    ['a discussion body with more keys', () => parseDiscussionBody({ discussion, extra: 1 })],
    ['a pinned body with a single discussion', () => parsePinnedDiscussions({ discussion })],
    ['a message body without its key', () => parseDiscussionMessageBody({})],
    ['changes with an extra key', () => parseDiscussionChanges({ ...none, nextBefore: null })],
    ['changes with a leading zero', () => parseDiscussionChanges({ ...none, feedVersion: '017' })],
    ['changes with a string reset', () => parseDiscussionChanges({ ...none, reset: 'no' })],
    ['changes with a numeric deleted id', () => parseDiscussionChanges({ ...none, deletedIds: [1] })],
    ['a 204 with a body', () => parseNoContent({})],
  ])('refuses %s', (_case, read) => {
    expect(read).toThrow(DiscussionsContractError);
  });

  it('tells the refusals apart by the fixtures’ exact strings', () => {
    const pairs = [
      [discussionRefusals.notFound, notFound],
      [discussionRefusals.forbidden, forbidden],
      [discussionRefusals.stale, stale],
      [discussionRefusals.nicknameRequired, nicknameRequired],
      [discussionRefusals.locked, locked],
      [discussionRefusals.hasReplies, hasReplies],
      [discussionRefusals.pinsFull, pinsFull],
      [discussionRefusals.imageUnusable, imageUnusable],
    ] as const;

    for (const [refusal, fixture] of pairs) {
      expect(refusal).toEqual({ status: fixture.status, error: fixture.body.error });
    }
    expect(isDiscussionRefusal(httpError(locked), 'locked')).toBe(true);
    expect(isDiscussionRefusal(httpError(stale), 'locked')).toBe(false);
  });

  it('turns every failure into its pt-BR text, never the server’s', () => {
    expect(discussionFailureMessage(httpError(notFound))).toBe(discussionFailureTexts.notFound);
    expect(discussionFailureMessage(httpError(forbidden))).toBe(discussionFailureTexts.forbidden);
    expect(discussionFailureMessage(httpError(stale))).toBe(discussionFailureTexts.stale);
    expect(discussionFailureMessage(httpError(nicknameRequired))).toBe(discussionFailureTexts.nicknameRequired);
    expect(discussionFailureMessage(httpError(locked))).toBe(discussionFailureTexts.locked);
    expect(discussionFailureMessage(httpError(hasReplies))).toBe(discussionFailureTexts.hasReplies);
    expect(discussionFailureMessage(httpError(pinsFull))).toBe(discussionFailureTexts.pinsFull);
    expect(discussionFailureMessage(httpError(imageUnusable))).toBe('Não foi possível anexar esta foto. Escolha de novo.');
    expect(discussionFailureMessage(httpError(invalidInput))).toBe(discussionFailureTexts.invalidInput);
    expect(discussionFailureMessage(httpError(rateLimited))).toBe(discussionFailureTexts.rateLimited);
    expect(discussionFailureMessage(httpError(unavailable))).toBe(discussionFailureTexts.unavailable);
    expect(discussionFailureMessage(new Error('offline'))).toBe(discussionFailureTexts.unavailable);
  });
});

describe('the discussion fields', () => {
  it('checks the title', () => {
    expect(discussionTitleError(' ')).toBe(discussionTitleMessages[0]);
    expect(discussionTitleError('ab')).toBe(discussionTitleMessages[1]);
    expect(discussionTitleError('abc')).toBeUndefined();
    expect(discussionTitleError('a'.repeat(120))).toBeUndefined();
    expect(discussionTitleError('a'.repeat(121))).toBe(discussionTitleMessages[2]);
    expect(discussionTitleError('linha\nquebrada')).toBe(discussionTitleMessages[3]);
  });

  it('checks the topics against the forum', () => {
    expect(topicIdsError([], 0)).toBeUndefined();
    expect(topicIdsError([], 12)).toBe(topicMessages[0]);
    expect(topicIdsError(['a', 'b', 'c'], 12)).toBeUndefined();
    expect(topicIdsError(['a', 'b', 'c', 'd'], 12)).toBe(topicMessages[1]);
  });

  it('checks a removal reason', () => {
    expect(removalReasonError(' ')).toBe(removalReasonMessages[0]);
    expect(removalReasonError('a'.repeat(500))).toBeUndefined();
    expect(removalReasonError('a'.repeat(501))).toBe(removalReasonMessages[1]);
    expect(removalReasonError('spam​')).toBe(removalReasonMessages[2]);
  });
});
