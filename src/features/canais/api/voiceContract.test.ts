import { describe, expect, it } from 'vitest';

import channelsDefault from '../../../../contracts/voice/v1/channels.default.json';
import channelsEmpty from '../../../../contracts/voice/v1/channels.empty.json';
import forbidden from '../../../../contracts/voice/v1/forbidden.json';
import invalidInput from '../../../../contracts/voice/v1/invalid-input.json';
import nicknameRequired from '../../../../contracts/voice/v1/nickname-required.json';
import notFound from '../../../../contracts/voice/v1/not-found.json';
import rateLimited from '../../../../contracts/voice/v1/rate-limited.json';
import roomFull from '../../../../contracts/voice/v1/room-full.json';
import socketAnswer from '../../../../contracts/voice/v1/socket.answer.json';
import socketDrop from '../../../../contracts/voice/v1/socket.drop.json';
import socketDropped from '../../../../contracts/voice/v1/socket.dropped.json';
import socketMic from '../../../../contracts/voice/v1/socket.mic.json';
import socketMute from '../../../../contracts/voice/v1/socket.mute.json';
import socketMuted from '../../../../contracts/voice/v1/socket.muted.json';
import socketPublish from '../../../../contracts/voice/v1/socket.publish.json';
import socketPublished from '../../../../contracts/voice/v1/socket.published.json';
import socketPull from '../../../../contracts/voice/v1/socket.pull.json';
import socketPulled from '../../../../contracts/voice/v1/socket.pulled.json';
import socketRefused from '../../../../contracts/voice/v1/socket.refused.json';
import socketRemove from '../../../../contracts/voice/v1/socket.remove.json';
import socketRenegotiated from '../../../../contracts/voice/v1/socket.renegotiated.json';
import socketSpeaking from '../../../../contracts/voice/v1/socket.speaking.json';
import socketState from '../../../../contracts/voice/v1/socket.state.json';
import socketWelcome from '../../../../contracts/voice/v1/socket.welcome.json';
import ticketDefault from '../../../../contracts/voice/v1/ticket.default.json';
import unavailable from '../../../../contracts/voice/v1/unavailable.json';
import { HttpError, NetworkError } from '../../../lib/httpErrors';
import {
  type ClientMessage,
  VoiceContractError,
  clientFrame,
  isChannelId,
  isParticipantId,
  isVoiceRefusal,
  parseChannel,
  parseChannelsBody,
  parseServerMessage,
  parseTicketBody,
  voiceFailureMessage,
  voiceFailureTexts,
  voiceRefusals,
} from './voiceContract';

const refusal = (fixture: { readonly status: number; readonly body: { readonly error: string } }) => new HttpError(fixture.status, fixture.body.error);
const [firstChannel] = channelsDefault.body.channels;

if (firstChannel === undefined) {
  throw new Error('channels.default.json lists no channel');
}

describe('the voice contract', () => {
  it('reads the channel lists of the fixtures as they are', () => {
    expect(parseChannelsBody(channelsDefault.body)).toEqual(channelsDefault.body.channels);
    expect(parseChannelsBody(channelsEmpty.body)).toEqual([]);
  });

  it.each([
    ['a body with another key', { channels: [], more: 1 }],
    ['channels that are not a list', { channels: {} }],
    ['a channel with a missing key', { channels: [{ ...firstChannel, canModerate: undefined }] }],
    ['a channel id off the slug', { channels: [{ ...firstChannel, id: 'Papo' }] }],
    ['an empty name', { channels: [{ ...firstChannel, name: '' }] }],
    ['a description that is not text', { channels: [{ ...firstChannel, description: 3 }] }],
    ['a capacity under 2', { channels: [{ ...firstChannel, capacity: 1 }] }],
    ['a capacity over 50', { channels: [{ ...firstChannel, capacity: 51 }] }],
    ['a fractional count of people', { channels: [{ ...firstChannel, people: 1.5 }] }],
    ['a negative count of mics', { channels: [{ ...firstChannel, micsOn: -1 }] }],
    ['more mics on than people', { channels: [{ ...firstChannel, people: 1, micsOn: 2 }] }],
    ['a flag that is not boolean', { channels: [{ ...firstChannel, canJoin: 'yes' }] }],
    ['a moderation flag that is not boolean', { channels: [{ ...firstChannel, canModerate: 1 }] }],
    ['a group with another key', { channels: [{ ...firstChannel, group: { ...firstChannel.group, extra: 1 } }] }],
    ['a group with an empty name', { channels: [{ ...firstChannel, group: { ...firstChannel.group, name: '' } }] }],
  ])('refuses %s', (_case, body) => {
    expect(() => parseChannelsBody(body)).toThrow(VoiceContractError);
  });

  it('reads a channel on its own, the same as in a list', () => {
    expect(parseChannel(firstChannel)).toEqual(firstChannel);
  });

  it('tells channel and participant ids by their shapes', () => {
    expect(isChannelId('papo-de-cultivo')).toBe(true);
    expect(isChannelId('a'.repeat(41))).toBe(false);
    expect(isChannelId(7)).toBe(false);
    expect(isParticipantId('p-1b2c3d4e')).toBe(true);
    expect(isParticipantId('p-1B2C3D4E')).toBe(false);
    expect(isParticipantId(null)).toBe(false);
  });

  it('reads the ticket of the fixture, and refuses one off the contract', () => {
    expect(parseTicketBody(ticketDefault.body)).toEqual(ticketDefault.body.ticket);
    expect(() => parseTicketBody({ ticket: ticketDefault.body.ticket, more: 1 })).toThrow(VoiceContractError);
    expect(() => parseTicketBody({ ticket: { ...ticketDefault.body.ticket, more: 1 } })).toThrow(VoiceContractError);
    expect(() => parseTicketBody({ ticket: { ...ticketDefault.body.ticket, id: 'short' } })).toThrow(VoiceContractError);
    expect(() => parseTicketBody({ ticket: { ...ticketDefault.body.ticket, channelId: 'Papo' } })).toThrow(VoiceContractError);
    expect(() => parseTicketBody({ ticket: { ...ticketDefault.body.ticket, expiresAt: 'soon' } })).toThrow(VoiceContractError);
  });

  it.each([socketWelcome, socketState, socketPublished, socketPulled, socketRenegotiated, socketDropped, socketMuted, socketRefused])(
    'reads the server message of $message.type as the fixture has it',
    (fixture) => {
      expect(fixture.direction).toBe('server');
      expect(parseServerMessage(JSON.stringify(fixture.message))).toEqual(fixture.message);
    },
  );

  it('reads a pull with no offer, which needs no answer', () => {
    const message = { ...socketPulled.message, sdp: null };

    expect(parseServerMessage(JSON.stringify(message))).toEqual(message);
  });

  it.each([
    ['text that is not JSON', '{'],
    ['a message with no type', '{"sdp":"x"}'],
    ['a list', '[]'],
    ['an unknown type', '{"type":"hello"}'],
    ['a welcome with another key', JSON.stringify({ ...socketWelcome.message, more: 1 })],
    ['a welcome with a bad participant', JSON.stringify({ ...socketWelcome.message, participantId: 'me' })],
    ['a state with a bad person', JSON.stringify({ ...socketState.message, people: [{ participantId: 'p-1b2c3d4e' }] })],
    ['a state with a person off the contract', JSON.stringify({ ...socketState.message, people: [{ participantId: 'p-1b2c3d4e', nickname: '', micOn: true, moderator: false }] })],
    ['a state with seven audible', JSON.stringify({ ...socketState.message, audible: Array.from({ length: 7 }, () => 'p-1b2c3d4e') })],
    ['a state whose people are not a list', JSON.stringify({ ...socketState.message, people: {} })],
    ['a state with a bad audible id', JSON.stringify({ ...socketState.message, audible: ['x'] })],
    ['an empty answer', JSON.stringify({ type: 'published', sdp: '' })],
    ['a pull with a long media id', JSON.stringify({ ...socketPulled.message, mid: 'm'.repeat(33) })],
    ['a renegotiated with another key', JSON.stringify({ type: 'renegotiated', sdp: 'x' })],
    ['a muted with another key', JSON.stringify({ type: 'muted', by: 'x' })],
    ['a drop of no media', JSON.stringify({ type: 'dropped', mids: [] })],
    ['a drop of seven media', JSON.stringify({ type: 'dropped', mids: ['1', '2', '3', '4', '5', '6', '7'] })],
    ['a dropped with another key', JSON.stringify({ type: 'dropped', mid: '1' })],
    ['a refusal of an unknown request', JSON.stringify({ ...socketRefused.message, request: 'shout' })],
    ['a refusal for an unknown reason', JSON.stringify({ ...socketRefused.message, reason: 'tired' })],
  ])('refuses %s', (_case, text) => {
    expect(() => parseServerMessage(text)).toThrow(VoiceContractError);
  });

  it('sends each client message as its fixture has it', () => {
    const sent: readonly (readonly [ClientMessage, unknown])[] = [
      [{ type: 'publish', sdp: socketPublish.message.sdp, mid: socketPublish.message.mid }, socketPublish],
      [{ type: 'mic', on: socketMic.message.on }, socketMic],
      [{ type: 'speaking', on: socketSpeaking.message.on }, socketSpeaking],
      [{ type: 'pull', participantId: socketPull.message.participantId }, socketPull],
      [{ type: 'answer', sdp: socketAnswer.message.sdp }, socketAnswer],
      [{ type: 'drop', mids: socketDrop.message.mids }, socketDrop],
      [{ type: 'mute', participantId: socketMute.message.participantId }, socketMute],
      [{ type: 'remove', participantId: socketRemove.message.participantId }, socketRemove],
    ];

    for (const [message, fixture] of sent) {
      expect(fixture).toMatchObject({ direction: 'client' });
      expect(fixture).toHaveProperty('message', JSON.parse(clientFrame(message)));
    }
  });

  it('pins each refusal to its fixture', () => {
    expect(voiceRefusals.notFound).toEqual({ status: notFound.status, error: notFound.body.error });
    expect(voiceRefusals.forbidden).toEqual({ status: forbidden.status, error: forbidden.body.error });
    expect(voiceRefusals.nicknameRequired).toEqual({ status: nicknameRequired.status, error: nicknameRequired.body.error });
    expect(voiceRefusals.roomFull).toEqual({ status: roomFull.status, error: roomFull.body.error });
    expect(isVoiceRefusal(refusal(roomFull), 'roomFull')).toBe(true);
    expect(isVoiceRefusal(refusal(nicknameRequired), 'roomFull')).toBe(false);
  });

  it.each([
    [refusal(notFound), voiceFailureTexts.notFound],
    [refusal(forbidden), voiceFailureTexts.forbidden],
    [refusal(nicknameRequired), voiceFailureTexts.nicknameRequired],
    [refusal(roomFull), voiceFailureTexts.roomFull],
    [refusal(invalidInput), voiceFailureTexts.invalidInput],
    [refusal(rateLimited), voiceFailureTexts.rateLimited],
    [refusal(unavailable), voiceFailureTexts.unavailable],
    [new NetworkError('offline'), voiceFailureTexts.unavailable],
  ])('says %s in Portuguese', (error, text) => {
    expect(voiceFailureMessage(error)).toBe(text);
  });
});
