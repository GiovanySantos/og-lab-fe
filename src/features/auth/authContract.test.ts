import { describe, expect, it } from 'vitest';

import createDefault from '../../../contracts/session/v1/create.default.json';
import createMustChange from '../../../contracts/session/v1/create.must-change-password.json';
import createRemember from '../../../contracts/session/v1/create.remember.json';
import emailLinkInvite from '../../../contracts/session/v1/email-link.invite.json';
import emailLinkRecovery from '../../../contracts/session/v1/email-link.recovery.json';
import refreshDefault from '../../../contracts/session/v1/refresh.default.json';
import refreshRemember from '../../../contracts/session/v1/refresh.remember.json';
import { parseSessionBody } from './authContract';

const body = createDefault.body;
const user = body.session.user;

function withSession(changes: Readonly<Record<string, unknown>>): unknown {
  return { session: { ...body.session, ...changes } };
}

function withUser(changes: Readonly<Record<string, unknown>>): unknown {
  return withSession({ user: { ...user, ...changes } });
}

describe('parseSessionBody', () => {
  it.each([
    ['create.default', createDefault],
    ['create.remember', createRemember],
    ['create.must-change-password', createMustChange],
    ['refresh.default', refreshDefault],
    ['refresh.remember', refreshRemember],
    ['email-link.invite', emailLinkInvite],
    ['email-link.recovery', emailLinkRecovery],
  ])('reads the %s fixture as it is', (_name, fixture) => {
    expect(parseSessionBody(fixture.body)).toEqual(fixture.body.session);
  });

  it('accepts a person without a display name', () => {
    expect(parseSessionBody(withUser({ displayName: null }))?.user.displayName).toBeNull();
  });

  it.each([
    ['no body', null],
    ['an extra top-level key', { ...body, refreshToken: 'x' }],
    ['no session', {}],
    ['an extra session key', withSession({ refreshToken: 'secret' })],
    ['a missing session key', { session: { accessToken: 'x', user } }],
    ['an empty access token', withSession({ accessToken: '' })],
    ['an access token with a space', withSession({ accessToken: 'two words' })],
    ['a string expiresIn', withSession({ expiresIn: '3600' })],
    ['a zero expiresIn', withSession({ expiresIn: 0 })],
    ['a fractional expiresIn', withSession({ expiresIn: 3600.5 })],
    ['an extra user key', withUser({ roles: [] })],
    ['a missing user key', withSession({ user: { id: user.id, email: user.email, displayName: null, isAdmin: false } })],
    ['an id that is not a UUID', withUser({ id: 'ana' })],
    ['an upper-case UUID', withUser({ id: user.id.toUpperCase() })],
    ['an empty e-mail', withUser({ email: '' })],
    ['an empty display name', withUser({ displayName: '' })],
    ['a string isAdmin', withUser({ isAdmin: 'false' })],
    ['a missing mustChangePassword', withSession({ user: { ...user, mustChangePassword: undefined } })],
  ])('refuses %s (readings chosen 6)', (_case, data) => {
    expect(parseSessionBody(data)).toBeNull();
  });
});
