import { describe, expect, it } from 'vitest';

import changesDefault from '../../../../contracts/community/v1/changes.default.json';
import changesNone from '../../../../contracts/community/v1/changes.none.json';
import changesReset from '../../../../contracts/community/v1/changes.reset.json';
import forbidden from '../../../../contracts/community/v1/forbidden.json';
import groupTaken from '../../../../contracts/community/v1/group-taken.json';
import imageUnusable from '../../../../contracts/community/v1/image-unusable.json';
import invalidInput from '../../../../contracts/community/v1/invalid-input.json';
import managedTabCreated from '../../../../contracts/community/v1/managed-tab.created.json';
import managedTabDefault from '../../../../contracts/community/v1/managed-tab.default.json';
import managedTabDeleted from '../../../../contracts/community/v1/managed-tab.deleted.json';
import managedDefault from '../../../../contracts/community/v1/managed.default.json';
import messageCreatedImage from '../../../../contracts/community/v1/message.created-image.json';
import messageCreated from '../../../../contracts/community/v1/message.created.json';
import messageDefault from '../../../../contracts/community/v1/message.default.json';
import messagesDefault from '../../../../contracts/community/v1/messages.default.json';
import messagesEmpty from '../../../../contracts/community/v1/messages.empty.json';
import nameTaken from '../../../../contracts/community/v1/name-taken.json';
import nicknameRequired from '../../../../contracts/community/v1/nickname-required.json';
import noContent from '../../../../contracts/community/v1/no-content.json';
import notFound from '../../../../contracts/community/v1/not-found.json';
import pinnedDefault from '../../../../contracts/community/v1/pinned.default.json';
import pinnedNone from '../../../../contracts/community/v1/pinned.none.json';
import pinsFull from '../../../../contracts/community/v1/pins-full.json';
import rateLimited from '../../../../contracts/community/v1/rate-limited.json';
import tabDefault from '../../../../contracts/community/v1/tab.default.json';
import tabsDefault from '../../../../contracts/community/v1/tabs.default.json';
import tabsEmpty from '../../../../contracts/community/v1/tabs.empty.json';
import unavailable from '../../../../contracts/community/v1/unavailable.json';
import { HttpError } from '../../../lib/httpErrors';
import { groupTabs, lastMessageLine, matchingTabs, searchable, unbrokenName } from '../communityText';
import { tabPath } from '../comunidadePaths';
import { communityPaths } from './communityPaths';
import {
  CommunityContractError,
  communityFailureMessage,
  communityFailureTexts,
  communityRefusals,
  isCommunityRefusal,
  parseCommunityChanges,
  parseCommunityMessage,
  parseCommunityMessageBody,
  parseCommunityMessagePage,
  parseManagedTab,
  parseManagedTabBody,
  parseManagedTabs,
  parseNoContent,
  parsePinnedTabs,
  parseTab,
  parseTabBody,
  parseTabsBody,
  slugOf,
} from './communityContract';

const httpError = (fixture: { status: number; body: { error: string } }) => new HttpError(fixture.status, fixture.body.error);

const tab = tabDefault.body.tab;
const message = messageDefault.body.message;
const removed = messagesDefault.body.messages.find((item) => item.removed);

describe('the community contract validator', () => {
  it('reads the twelve tabs in their three groups, in order (readings chosen 2)', () => {
    const tabs = parseTabsBody(tabsDefault.body);

    expect(tabs.map((item) => item.id)).toEqual([
      'apresente-se',
      'mural',
      'ideias',
      'pra-live',
      'encontros',
      'profissionais',
      'boteco',
      'memes',
      'jukebox',
      'filmes-e-series',
      'games',
      'ti',
    ]);
    expect(groupTabs(tabs).map((group) => [group.name, group.tabs.length])).toEqual([
      ['Comunidade OG', 6],
      ['Boteco do OG', 5],
      ['Grupo da T.I.', 1],
    ]);
    expect(tabs.find((item) => item.id === 'mural')?.lastMessage).toEqual({
      author: { nickname: 'stoned' },
      text: null,
      hasImage: false,
      removed: true,
      createdAt: '2026-12-12T18:30:00.000Z',
    });
    expect(tabs.find((item) => item.id === 'ideias')).toMatchObject({ lastMessage: null, lastActivityAt: null });
    expect(parseTabsBody(tabsEmpty.body)).toEqual([]);
  });

  it('reads a tab, the pinned tabs and the 204', () => {
    expect(parseTabBody(tabDefault.body)).toEqual(tab);
    expect(parsePinnedTabs(pinnedDefault.body).map((item) => [item.id, item.pinned])).toEqual([['boteco', true]]);
    expect(parsePinnedTabs(pinnedNone.body)).toEqual([]);
    expect(parseNoContent(null)).toBeNull();
    expect(noContent.status).toBe(204);
  });

  it('reads the feed, its photos and its removed message', () => {
    const page = parseCommunityMessagePage(messagesDefault.body);

    expect(page.nextBefore).toBeNull();
    expect(page.messages.filter((item) => item.image !== null).map((item) => item.text)).toEqual([
      'Foto do encontro de sábado, valeu a todo mundo que colou!',
      '',
    ]);
    expect(page.messages.find((item) => item.removed)).toEqual({ ...removed, removed: true });
    expect(parseCommunityMessagePage(messagesEmpty.body)).toEqual({ messages: [], nextBefore: null });
    expect(parseCommunityMessageBody(messageCreated.body).canEdit).toBe(true);
    expect(parseCommunityMessageBody(messageCreatedImage.body)).toMatchObject({
      text: '',
      image: { id: 'f6b8d0f2-7a9c-4ebe-8b3c-4d6e8a0c2b37', width: 2048, height: 1536 },
    });
    expect(parseCommunityMessageBody(messageDefault.body)).toEqual(message);
  });

  it('reads the feed changes', () => {
    expect(parseCommunityChanges(changesDefault.body)).toMatchObject({
      feedVersion: '23',
      reset: false,
      deletedIds: ['9d0e1f2a-3b4c-4d5e-8f6a-8b9c0d1e2f09'],
    });
    expect(parseCommunityChanges(changesNone.body)).toMatchObject({ messages: [], deletedIds: [] });
    expect(parseCommunityChanges(changesReset.body).reset).toBe(true);
  });

  const none = changesNone.body;

  it.each([
    ['a tab with more keys', () => parseTab({ ...tab, topics: [] })],
    ['a tab whose id is not a slug', () => parseTab({ ...tab, id: 'Boteco' })],
    ['a tab with an empty name', () => parseTab({ ...tab, name: '' })],
    ['a tab with a numeric description', () => parseTab({ ...tab, description: 1 })],
    ['a tab with a bad date', () => parseTab({ ...tab, lastActivityAt: 'ontem' })],
    ['a tab with a string flag', () => parseTab({ ...tab, hasNew: 'yes' })],
    ['a tab without its post flag', () => parseTab({ ...tab, canPost: undefined })],
    ['a tab whose group has more keys', () => parseTab({ ...tab, group: { ...tab.group, order: 1 } })],
    ['a tab whose group has no name', () => parseTab({ ...tab, group: { id: 'boteco', name: '' } })],
    ['a last message with more keys', () => parseTab({ ...tab, lastMessage: { ...tab.lastMessage, id: 'x' } })],
    ['a last message with a string flag', () => parseTab({ ...tab, lastMessage: { ...tab.lastMessage, removed: 'no' } })],
    ['a last message with a bad date', () => parseTab({ ...tab, lastMessage: { ...tab.lastMessage, createdAt: 'x' } })],
    ['a removed last message with text', () => parseTab({ ...tab, lastMessage: { ...tab.lastMessage, removed: true, hasImage: false, text: 'x' } })],
    ['a removed last message with an image', () => parseTab({ ...tab, lastMessage: { ...tab.lastMessage, removed: true, text: null } })],
    ['a last message with neither text nor image', () => parseTab({ ...tab, lastMessage: { ...tab.lastMessage, hasImage: false } })],
    ['a last message with null text', () => parseTab({ ...tab, lastMessage: { ...tab.lastMessage, text: null } })],
    ['a last message whose author has more keys', () => parseTab({ ...tab, lastMessage: { ...tab.lastMessage, author: { nickname: 'x', id: 1 } } })],
    ['a message with more keys', () => parseCommunityMessage({ ...message, isOpening: false })],
    ['a message with an empty id', () => parseCommunityMessage({ ...message, id: '' })],
    ['a message with a bad date', () => parseCommunityMessage({ ...message, createdAt: 'x' })],
    ['a message with a bad edit date', () => parseCommunityMessage({ ...message, editedAt: 'x' })],
    ['a message with a string flag', () => parseCommunityMessage({ ...message, canReport: 'yes' })],
    ['a message with null text', () => parseCommunityMessage({ ...message, text: null })],
    ['a message with neither text nor image', () => parseCommunityMessage({ ...message, text: '' })],
    ['a message with an off-contract image', () => parseCommunityMessage({ ...message, image: { id: 'x' } })],
    ['a removed message with text', () => parseCommunityMessage({ ...removed, text: 'x' })],
    ['a removed message with an ability', () => parseCommunityMessage({ ...removed, canRemove: true })],
    [
      'a removed message with an image',
      () => parseCommunityMessage({ ...removed, image: messageCreatedImage.body.message.image }),
    ],
    ['an author without a nickname', () => parseCommunityMessage({ ...message, author: {} })],
    ['a tabs body with more keys', () => parseTabsBody({ tabs: [], total: 0 })],
    ['a tabs body that is not a list', () => parseTabsBody({ tabs: {} })],
    ['a tab body without its key', () => parseTabBody({})],
    ['a feed without its cursor', () => parseCommunityMessagePage({ messages: [] })],
    ['a feed with a long cursor', () => parseCommunityMessagePage({ messages: [], nextBefore: 'x'.repeat(201) })],
    ['a message body without its key', () => parseCommunityMessageBody({})],
    ['changes with an extra key', () => parseCommunityChanges({ ...none, nextBefore: null })],
    ['changes with a leading zero', () => parseCommunityChanges({ ...none, feedVersion: '017' })],
    ['changes with a string reset', () => parseCommunityChanges({ ...none, reset: 'no' })],
    ['changes with a numeric deleted id', () => parseCommunityChanges({ ...none, deletedIds: [1] })],
    ['a 204 with a body', () => parseNoContent({})],
  ])('refuses %s', (_case, read) => {
    expect(read).toThrow(CommunityContractError);
  });

  it('reads the admins\' tabs and a managed tab (readings chosen 12 and 13)', () => {
    const managed = parseManagedTabs(managedDefault.body);

    expect(managed.groups.map((group) => group.id)).toEqual(['comunidade-og', 'boteco', 'ti']);
    expect(managed.tabs).toHaveLength(12);
    expect(managed.tabs.filter((item) => item.archived).map((item) => item.id)).toEqual(['memes']);
    expect(parseManagedTabBody(managedTabCreated.body)).toEqual(managedTabCreated.body.tab);
    expect(parseManagedTabBody(managedTabDefault.body).archived).toBe(true);
    expect(parseNoContent(null)).toBeNull();
    expect(managedTabDeleted.status).toBe(204);

    const valid = managedTabCreated.body.tab;
    for (const off of [
      { ...valid, extra: 1 },
      { ...valid, id: 'Plantas' },
      { ...valid, name: '' },
      { ...valid, description: null },
      { ...valid, archived: 'no' },
      { ...valid, messageCount: -1 },
      { ...valid, imageCount: 1.5 },
      { ...valid, group: { id: 'x' } },
    ]) {
      expect(() => parseManagedTab(off)).toThrow(CommunityContractError);
    }
    expect(() => parseManagedTabs({ tabs: [] })).toThrow(CommunityContractError);
    expect(() => parseManagedTabs({ groups: {}, tabs: [] })).toThrow(CommunityContractError);
    expect(() => parseManagedTabBody({ tab: valid, more: true })).toThrow(CommunityContractError);
  });

  it('makes a tab\'s id from its name as og-lab-be does', () => {
    expect(slugOf('Plantas raras')).toBe('plantas-raras');
    expect(slugOf('  Filmes & Séries!  ')).toBe('filmes-series');
    expect(slugOf('Grupo da T.I.')).toBe('grupo-da-t-i');
    expect(slugOf('2026 !!')).toBe('');
    expect(slugOf(`${'a'.repeat(39)} b`)).toBe('a'.repeat(39));
    expect(slugOf('Ação')).toBe('acao');
  });

  it('tells the refusals apart by the fixtures’ exact strings', () => {
    const pairs = [
      [communityRefusals.notFound, notFound],
      [communityRefusals.forbidden, forbidden],
      [communityRefusals.nicknameRequired, nicknameRequired],
      [communityRefusals.pinsFull, pinsFull],
      [communityRefusals.imageUnusable, imageUnusable],
      [communityRefusals.nameTaken, nameTaken],
      [communityRefusals.groupTaken, groupTaken],
    ] as const;

    for (const [refusal, fixture] of pairs) {
      expect(refusal).toEqual({ status: fixture.status, error: fixture.body.error });
    }
    expect(isCommunityRefusal(httpError(pinsFull), 'pinsFull')).toBe(true);
    expect(isCommunityRefusal(httpError(nicknameRequired), 'pinsFull')).toBe(false);
  });

  it('turns every failure into its pt-BR text, never the server’s', () => {
    expect(communityFailureMessage(httpError(notFound))).toBe(communityFailureTexts.notFound);
    expect(communityFailureMessage(httpError(forbidden))).toBe(communityFailureTexts.forbidden);
    expect(communityFailureMessage(httpError(nicknameRequired))).toBe(communityFailureTexts.nicknameRequired);
    expect(communityFailureMessage(httpError(pinsFull))).toBe(communityFailureTexts.pinsFull);
    expect(communityFailureMessage(httpError(nameTaken))).toBe('Já existe uma aba com esse nome. Escolha outro.');
    expect(communityFailureMessage(httpError(groupTaken))).toBe('Já existe um grupo com esse nome. Escolha outro.');
    expect(communityFailureMessage(httpError(imageUnusable))).toBe('Não foi possível anexar esta foto. Escolha de novo.');
    expect(communityFailureMessage(httpError(invalidInput))).toBe(communityFailureTexts.invalidInput);
    expect(communityFailureMessage(httpError(rateLimited))).toBe(communityFailureTexts.rateLimited);
    expect(communityFailureMessage(httpError(unavailable))).toBe(communityFailureTexts.unavailable);
    expect(communityFailureMessage(new Error('offline'))).toBe(communityFailureTexts.unavailable);
  });
});

describe('the community texts and paths', () => {
  const tabs = parseTabsBody(tabsDefault.body);
  const named = (id: string) => tabs.find((item) => item.id === id) ?? tab;

  it('writes the card’s last message line', () => {
    expect(lastMessageLine(named('apresente-se'))).toBe('@zion: Salve! Zion, de Curitiba. Cultivo em solo vivo há 2 anos.');
    expect(lastMessageLine(named('encontros'))).toBe('@cobalo: 📷 Foto');
    expect(lastMessageLine(named('mural'))).toBe('Mensagem removida pela moderação');
    expect(lastMessageLine(named('ideias'))).toBe('Ainda sem mensagens');
  });

  it('keeps a name whole at its hyphens', () => {
    expect(unbrokenName('Apresente-se')).toBe('Apresente\u2011se');
    expect(unbrokenName('Boteco')).toBe('Boteco');
  });

  it('finds tabs by name, with or without accents', () => {
    expect(searchable('Séries')).toBe('series');
    expect(matchingTabs(tabs, '  ').length).toBe(12);
    expect(matchingTabs(tabs, 'SERIES').map((item) => item.id)).toEqual(['filmes-e-series']);
    expect(matchingTabs(tabs, 'sugestões').map((item) => item.id)).toEqual(['ideias']);
    expect(matchingTabs(tabs, 'xyz')).toEqual([]);
  });

  it('builds the backend’s and the app’s paths', () => {
    expect(communityPaths.tab('boteco')).toBe('/community/tabs/boteco');
    expect(communityPaths.removal('boteco', 'm1')).toBe('/community/tabs/boteco/messages/m1/removal');
    expect(communityPaths.reports('boteco', 'm1')).toBe('/community/tabs/boteco/messages/m1/reports');
    expect(communityPaths.read('boteco')).toBe('/community/tabs/boteco/read');
    expect(communityPaths.managed).toBe('/admin/community/tabs');
    expect(communityPaths.managedTab('memes')).toBe('/admin/community/tabs/memes');
    expect(communityPaths.archived('memes')).toBe('/admin/community/tabs/memes/archived');
    expect(tabPath('filmes-e-series')).toBe('/comunidade/filmes-e-series');
  });
});
