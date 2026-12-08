import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import { SessionContext, type SessionContextValue } from '../auth/sessionContext';
import type { SessionState } from '../auth/sessionState';
import { testUser } from '../../test/testAuthClient';
import { SignedInHomePage } from './SignedInHomePage';

function renderWith(state: SessionState) {
  const value: SessionContextValue = {
    state,
    signIn: () => Promise.resolve({ ok: false, failure: { kind: 'unavailable' } }),
    signOut: () => Promise.resolve(true),
    retryRestore: () => Promise.resolve(),
    abandonRestore: () => undefined,
    changePassword: () => Promise.resolve({ ok: true }),
    requestPasswordRecovery: () => Promise.resolve({ ok: true }),
    verifyEmailLink: () => Promise.resolve({ ok: false, failure: 'unavailable' }),
  };

  render(
    <SessionContext value={value}>
      <MemoryRouter>
        <SignedInHomePage />
      </MemoryRouter>
    </SessionContext>,
  );
  return screen.getByRole('heading', { level: 1 });
}

describe('SignedInHomePage', () => {
  it('greets the person by display name', () => {
    expect(renderWith({ status: 'signedIn', user: { ...testUser, displayName: 'Ana Souza' } })).toHaveTextContent(
      /^Olá, Ana Souza!$/,
    );
  });

  it('greets by e-mail when the person has no display name', () => {
    expect(renderWith({ status: 'signedIn', user: { ...testUser, displayName: null } })).toHaveTextContent(
      `Olá, ${testUser.email}!`,
    );
  });

  it('greets with «Olá!» alone when there is no session', () => {
    expect(renderWith({ status: 'signedOut', reason: 'initial' })).toHaveTextContent(/^Olá!$/);
  });
});
