import { getResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import unauthorized from '../../contracts/auth/v1/unauthorized.json';
import channelCreated from '../../contracts/voice/v1/channel.created.json';
import channelTaken from '../../contracts/voice/v1/channel-taken.json';
import forbidden from '../../contracts/voice/v1/forbidden.json';
import groupTaken from '../../contracts/voice/v1/group-taken.json';
import invalidInput from '../../contracts/voice/v1/invalid-input.json';
import manageDefault from '../../contracts/voice/v1/manage.default.json';
import nicknameRequired from '../../contracts/voice/v1/nickname-required.json';
import notFound from '../../contracts/voice/v1/not-found.json';
import roomFull from '../../contracts/voice/v1/room-full.json';
import unavailable from '../../contracts/voice/v1/unavailable.json';
import { parseChannelsBody, parseCreatedBody, parseManageBody, parsePeopleBody, parseTicketBody } from '../features/canais/api/voiceContract';
import { voicePaths } from '../features/canais/api/voicePaths';
import { resetMockProfiles } from './profileHandlers';
import { brunoId, findMockAccount } from './mockDirectory';
import { issueMockSession } from './sessionHandlers';
import { type VoiceScenario, readVoiceScenario, voiceHandlers, voiceSocketHandlers } from './voiceHandlers';

function request(path: string, method = 'GET', token: string | null = issueMockSession(), body?: unknown): Request {
  const headers: Record<string, string> = token === null ? {} : { Authorization: `Bearer ${token}` };
  return new Request(new URL(path, window.location.origin), body === undefined ? { method, headers } : { method, headers, body: JSON.stringify(body) });
}

/** A request by an admin, who may manage the channels. */
function managing(path: string, method = 'GET', body?: unknown): Request {
  const bruno = findMockAccount(brunoId);

  if (bruno !== undefined) {
    bruno.mustChangePassword = false;
  }
  return request(path, method, issueMockSession(brunoId), body);
}

const newChannel = { name: 'Cultivo indoor', description: '', capacity: 12, groupId: 'comunidade-og' };

function respond(voice: VoiceScenario, made: Request, session?: 'expired') {
  return getResponse(voiceHandlers(session === undefined ? { voice } : { voice, session }), made);
}

async function firstChannelId(): Promise<string> {
  const response = await respond('default', request(voicePaths.channels));
  const [channel] = parseChannelsBody(await response?.json());
  return channel?.id ?? '';
}

describe('voiceHandlers', () => {
  it('reads the scenario, `default` when unknown', () => {
    expect(readVoiceScenario('full')).toBe('full');
    expect(readVoiceScenario('nope')).toBe('default');
    expect(readVoiceScenario(null)).toBe('default');
  });

  it('lists the channels the account may see, by the scenario', async () => {
    const listed = await respond('default', request(voicePaths.channels));

    expect(listed?.status).toBe(200);
    expect(parseChannelsBody(await listed?.json()).length).toBeGreaterThan(0);

    const empty = await respond('empty', request(voicePaths.channels));
    expect(parseChannelsBody(await empty?.json())).toEqual([]);

    const full = await respond('full', request(voicePaths.channels));
    for (const channel of parseChannelsBody(await full?.json())) {
      expect(channel.people).toBe(channel.capacity);
    }

    const failed = await respond('error', request(voicePaths.channels));
    expect(failed?.status).toBe(unavailable.status);
  });

  it('refuses a request without a session, or with an expired one', async () => {
    const anonymous = await respond('default', request(voicePaths.channels, 'GET', null));
    expect(anonymous?.status).toBe(unauthorized.status);

    const expired = await respond('default', request(voicePaths.channels), 'expired');
    expect(expired?.status).toBe(unauthorized.status);
  });

  it('issues a ticket into a channel the account may join', async () => {
    const channelId = await firstChannelId();
    const issued = await respond('default', request(voicePaths.ticket(channelId), 'POST'));

    expect(issued?.status).toBe(201);
    expect(parseTicketBody(await issued?.json()).channelId).toBe(channelId);
  });

  it('refuses a ticket by the contract', async () => {
    const channelId = await firstChannelId();

    const bad = await respond('default', request(voicePaths.ticket('Not A Slug'), 'POST'));
    expect(await bad?.json()).toEqual(invalidInput.body);

    const missing = await respond('default', request(voicePaths.ticket('nao-existe'), 'POST'));
    expect(await missing?.json()).toEqual(notFound.body);

    const full = await respond('full', request(voicePaths.ticket(channelId), 'POST'));
    expect(await full?.json()).toEqual(roomFull.body);

    const failed = await respond('error', request(voicePaths.ticket(channelId), 'POST'));
    expect(failed?.status).toBe(unavailable.status);

    const anonymous = await respond('default', request(voicePaths.ticket(channelId), 'POST', null));
    expect(anonymous?.status).toBe(unauthorized.status);

    resetMockProfiles('new');
    const unnamed = await respond('default', request(voicePaths.ticket(channelId), 'POST'));
    expect(await unnamed?.json()).toEqual(nicknameRequired.body);
  });

  it('lists the people of a room to whoever sees it, from outside', async () => {
    const channelId = await firstChannelId();
    const listed = await respond('default', request(voicePaths.people(channelId)));
    const [channel] = parseChannelsBody(await (await respond('default', request(voicePaths.channels)))?.json());

    expect(listed?.status).toBe(200);
    expect(parsePeopleBody(await listed?.json())).toHaveLength(channel?.people ?? -1);
    expect((await respond('default', request(voicePaths.people('Nope'))))?.status).toBe(invalidInput.status);
    expect((await respond('default', request(voicePaths.people('nao-existe'))))?.status).toBe(notFound.status);
    expect((await respond('error', request(voicePaths.people(channelId))))?.status).toBe(unavailable.status);
    expect((await respond('default', request(voicePaths.people(channelId), 'GET', null)))?.status).toBe(unauthorized.status);
  });

  it('answers the groups to whoever moderates the channels, and refuses a member', async () => {
    const groups = await respond('default', managing(voicePaths.manage));

    expect(parseManageBody(await groups?.json())).toEqual(manageDefault.body.groups);
    expect(await (await respond('default', request(voicePaths.manage)))?.json()).toEqual(forbidden.body);
    expect((await respond('error', managing(voicePaths.manage)))?.status).toBe(unavailable.status);
    expect((await respond('default', request(voicePaths.manage, 'GET', null)))?.status).toBe(unauthorized.status);
  });

  it('creates a channel last in its group, or in a new group, and refuses a name taken', async () => {
    const created = await respond('default', managing(voicePaths.channels, 'POST', newChannel));

    expect(created?.status).toBe(channelCreated.status);
    expect(parseCreatedBody(await created?.json())).toEqual(channelCreated.body.channel);

    const listed = parseChannelsBody(await (await respond('default', managing(voicePaths.channels)))?.json());
    const inGroup = listed.filter((channel) => channel.group.id === 'comunidade-og');
    expect(inGroup.at(-1)?.id).toBe('cultivo-indoor');

    expect(await (await respond('default', managing(voicePaths.channels, 'POST', newChannel)))?.json()).toEqual(channelTaken.body);

    const grouped = await respond('default', managing(voicePaths.channels, 'POST', { name: 'Radio', description: 'Som', capacity: 2, groupName: 'Rádio OG' }));
    expect(grouped?.status).toBe(201);
    expect(parseManageBody(await (await respond('default', managing(voicePaths.manage)))?.json()).at(-1)).toEqual({ id: 'radio-og', name: 'Rádio OG' });

    const again = await respond('default', managing(voicePaths.channels, 'POST', { name: 'Outro', description: '', capacity: 2, groupName: 'Rádio OG' }));
    expect(await again?.json()).toEqual(groupTaken.body);
  });

  it.each([
    ['no body', undefined],
    ['another key', { ...newChannel, more: 1 }],
    ['an empty name', { ...newChannel, name: '' }],
    ['a name with spaces around it', { ...newChannel, name: ' Cultivo ' }],
    ['a name with no letter', { ...newChannel, name: '123' }],
    ['a description that is not text', { ...newChannel, description: 3 }],
    ['a capacity under 2', { ...newChannel, capacity: 1 }],
    ['a capacity over 50', { ...newChannel, capacity: 51 }],
    ['a fractional capacity', { ...newChannel, capacity: 2.5 }],
    ['a group id off the slug', { ...newChannel, groupId: 'Boteco' }],
    ['an empty new group', { name: 'Cultivo', description: '', capacity: 2, groupName: '' }],
    ['a new group with no letter', { name: 'Cultivo', description: '', capacity: 2, groupName: '42' }],
  ])('refuses a new channel with %s', async (_case, body) => {
    expect(await (await respond('default', managing(voicePaths.channels, 'POST', body)))?.json()).toEqual(invalidInput.body);
  });

  it('refuses a new channel in a group that is gone, or from a member', async () => {
    expect(await (await respond('default', managing(voicePaths.channels, 'POST', { ...newChannel, groupId: 'nenhum' })))?.json()).toEqual(notFound.body);
    expect(await (await respond('default', request(voicePaths.channels, 'POST', issueMockSession(), newChannel)))?.json()).toEqual(forbidden.body);
  });

  it('deletes a channel, and its group once empty', async () => {
    const listed = parseChannelsBody(await (await respond('default', managing(voicePaths.channels)))?.json());
    const lone = listed.find((channel) => listed.filter((each) => each.group.id === channel.group.id).length === 1);

    if (lone === undefined) {
      throw new Error('the mock lists no channel alone in its group');
    }

    const deleted = await respond('default', managing(voicePaths.channel(lone.id), 'DELETE'));

    expect(deleted?.status).toBe(204);
    expect(parseManageBody(await (await respond('default', managing(voicePaths.manage)))?.json()).map((group) => group.id)).not.toContain(lone.group.id);
    expect(await (await respond('default', managing(voicePaths.channel(lone.id), 'DELETE')))?.json()).toEqual(notFound.body);
    expect(await (await respond('default', managing(voicePaths.channel('Nope'), 'DELETE')))?.json()).toEqual(invalidInput.body);
    expect(await (await respond('default', request(voicePaths.channel(lone.id), 'DELETE')))?.json()).toEqual(forbidden.body);
  });

  it('has a stand-in room for the dev worker', () => {
    expect(voiceSocketHandlers()).toHaveLength(1);
  });
});
