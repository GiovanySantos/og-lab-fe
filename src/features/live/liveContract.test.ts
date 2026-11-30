import { describe, expect, it } from 'vitest';

import joinDefault from '../../../contracts/live/v1/join.default.json';
import joinForbidden from '../../../contracts/live/v1/join.forbidden.json';
import joinNotFound from '../../../contracts/live/v1/join.not-found.json';
import joinNotLive from '../../../contracts/live/v1/join.not-live.json';
import joinRateLimited from '../../../contracts/live/v1/join.rate-limited.json';
import joinUnavailable from '../../../contracts/live/v1/join.unavailable.json';
import { JoinContractError, type LiveJoin, parseJoinResponse } from './liveContract';

const validJoin: LiveJoin = joinDefault.body.join;
const joinKeys = Object.keys(validJoin);

function bodyWith(join: Readonly<Record<string, unknown>>): unknown {
  return { join };
}

function messageOf(action: () => unknown): string {
  try {
    action();
  } catch (error) {
    return error instanceof Error ? error.message : '';
  }
  return '';
}

describe('the live v1 fixtures', () => {
  it.each([
    ['join.default.json', joinDefault, 200],
    ['join.forbidden.json', joinForbidden, 403],
    ['join.not-found.json', joinNotFound, 404],
    ['join.not-live.json', joinNotLive, 409],
    ['join.rate-limited.json', joinRateLimited, 429],
    ['join.unavailable.json', joinUnavailable, 503],
  ])('%s answers the join with its status and Cache-Control: no-store', (_name, fixture, status) => {
    expect(fixture.endpoint).toBe('POST /academy/live-classes/{id}/join');
    expect(fixture.status).toBe(status);
    expect(fixture.headers['Cache-Control']).toBe('no-store');
  });

  it('gives the 429 a Retry-After in whole seconds', () => {
    expect(joinRateLimited.headers['Retry-After']).toMatch(/^[1-9]\d*$/);
  });

  it.each([joinForbidden, joinNotFound, joinNotLive, joinRateLimited, joinUnavailable])(
    'gives every error body only its { error } text',
    (fixture) => {
      expect(Object.keys(fixture.body)).toEqual(['error']);
      expect(typeof fixture.body.error).toBe('string');
    },
  );
});

describe('parseJoinResponse', () => {
  it('accepts join.default.json and keeps every value as sent', () => {
    expect(parseJoinResponse(joinDefault.body)).toEqual(validJoin);
  });

  it('keeps a 12-digit meeting number as a string', () => {
    expect(parseJoinResponse(bodyWith({ ...validJoin, meetingNumber: '845123790612' })).meetingNumber).toBe(
      '845123790612',
    );
  });

  it('never trims a value', () => {
    expect(parseJoinResponse(bodyWith({ ...validJoin, userName: ' Ana Souza ' })).userName).toBe(' Ana Souza ');
  });

  it.each(joinKeys)('rejects a join without %s', (key) => {
    const join = Object.fromEntries(Object.entries(validJoin).filter(([name]) => name !== key));

    expect(() => parseJoinResponse(bodyWith(join))).toThrow(JoinContractError);
  });

  it.each(joinKeys.flatMap((key) => [
    [key, 845123790],
    [key, null],
    [key, true],
    [key, ['x']],
    [key, ''],
    [key, '   '],
  ]))('rejects %s = %j', (key, value) => {
    expect(() => parseJoinResponse(bodyWith({ ...validJoin, [key]: value }))).toThrow(JoinContractError);
  });

  it.each(['8451237906a', '84512-3790', '12345678', ' 845123790', '845123790 ', '+845123790', '8.45e10'])(
    'rejects the meeting number %j',
    (meetingNumber) => {
      expect(() => parseJoinResponse(bodyWith({ ...validJoin, meetingNumber }))).toThrow(
        'body.join.meetingNumber: expected digits only, 9 or more',
      );
    },
  );

  it.each([
    ['an extra key in join', bodyWith({ ...validJoin, joinUrl: 'https://zoom.example/j/1' })],
    ['an extra key beside join', { join: validJoin, expiresAt: 1 }],
    ['no join', {}],
    ['a join that is a list', { join: [validJoin] }],
    ['a body that is a list', [validJoin]],
    ['a body that is null', null],
    ['a body that is text', 'join'],
  ])('rejects %s', (_case, body) => {
    expect(() => parseJoinResponse(body)).toThrow(JoinContractError);
  });

  it('names the field in its message, never a value', () => {
    const message = messageOf(() => parseJoinResponse(bodyWith({ ...validJoin, meetingNumber: 'k3P9wz-secret' })));

    expect(message).toContain('body.join.meetingNumber');
    for (const value of [...Object.values(joinDefault.body.join), 'k3P9wz-secret']) {
      expect(message).not.toContain(value);
    }
  });
});
