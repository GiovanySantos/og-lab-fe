import { getResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import unauthorized from '../../contracts/auth/v1/unauthorized.json';
import invalidInput from '../../contracts/voice/v1/invalid-input.json';
import nicknameRequired from '../../contracts/voice/v1/nickname-required.json';
import notFound from '../../contracts/voice/v1/not-found.json';
import roomFull from '../../contracts/voice/v1/room-full.json';
import unavailable from '../../contracts/voice/v1/unavailable.json';
import { parseChannelsBody, parseTicketBody } from '../features/canais/api/voiceContract';
import { voicePaths } from '../features/canais/api/voicePaths';
import { resetMockProfiles } from './profileHandlers';
import { issueMockSession } from './sessionHandlers';
import { type VoiceScenario, readVoiceScenario, voiceHandlers, voiceSocketHandlers } from './voiceHandlers';

function request(path: string, method = 'GET', token: string | null = issueMockSession()): Request {
  const headers: Record<string, string> = token === null ? {} : { Authorization: `Bearer ${token}` };
  return new Request(new URL(path, window.location.origin), { method, headers });
}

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

  it('has a stand-in room for the dev worker', () => {
    expect(voiceSocketHandlers()).toHaveLength(1);
  });
});
