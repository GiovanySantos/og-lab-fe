import { useQuery } from '@tanstack/react-query';

import { requestJson } from '../../../lib/http';
import { type Profile, type Pronoun, parseErasureBody, parseNoContent, parseProfileBody } from './profileContract';

/** The backend's `/profile` routes (`contracts/profile/v1/`), on the app's own origin. */
export const profilePaths = {
  profile: '/profile',
  identity: '/profile/identity',
  pronoun: '/profile/pronoun',
  password: '/profile/password',
  erasure: '/profile/erasure',
} as const;

export const profileKeys = {
  profile: ['profile'] as const,
};

/** The signed-in person's profile: the greeting, the nickname dialog, the avatar and «Perfil» share it. */
export function useProfile() {
  return useQuery({
    queryKey: profileKeys.profile,
    queryFn: ({ signal }) => requestJson('GET', profilePaths.profile, { parse: parseProfileBody, signal }),
  });
}

/** Writes are never cancelled from the screen: once sent, their answer always lands. */
function writeSignal(): AbortSignal {
  return new AbortController().signal;
}

export const profileApi = {
  saveIdentity: (displayName: string, nickname: string): Promise<Profile> =>
    requestJson('PUT', profilePaths.identity, {
      body: { displayName, nickname },
      parse: parseProfileBody,
      signal: writeSignal(),
    }),
  savePronoun: (pronoun: Pronoun | null): Promise<Profile> =>
    requestJson('PUT', profilePaths.pronoun, { body: { pronoun }, parse: parseProfileBody, signal: writeSignal() }),
  changePassword: (currentPassword: string, newPassword: string): Promise<null> =>
    requestJson('POST', profilePaths.password, {
      body: { currentPassword, newPassword },
      parse: parseNoContent,
      signal: writeSignal(),
    }),
  /** Schedules the account's erasure 7 days ahead and ends every session, this one included. */
  requestErasure: (password: string): Promise<{ readonly eraseAfter: string }> =>
    requestJson('POST', profilePaths.erasure, { body: { password }, parse: parseErasureBody, signal: writeSignal() }),
};

/** The greeting's word by pronoun (docs/specs/home.md): «bem-vinde» when none is chosen. */
export function welcomeWord(pronoun: Pronoun | null): string {
  if (pronoun === 'ela') {
    return 'bem-vinda';
  }
  return pronoun === 'ele' ? 'bem-vindo' : 'bem-vinde';
}

/** The first word of the display name, as the greeting uses it. */
export function firstName(displayName: string): string {
  return displayName.trim().split(/\s+/u)[0] ?? '';
}

/** «Seja bem-vinda, Ana!», or without a name when the display name is empty. */
export function greeting(displayName: string, pronoun: Pronoun | null): string {
  const name = firstName(displayName);
  return name === '' ? `Seja ${welcomeWord(pronoun)}!` : `Seja ${welcomeWord(pronoun)}, ${name}!`;
}

/** The avatar's initials: the first letters of the first and last words of the name, or of the e-mail. */
export function initialsOf(displayName: string | null, email: string): string {
  const words = (displayName ?? '').trim().split(/\s+/u).filter((word) => word !== '');
  const first = words[0];
  const last = words.length > 1 ? words[words.length - 1] : undefined;
  const letters = first === undefined ? Array.from(email).slice(0, 1) : [first, last].map((word) => Array.from(word ?? '')[0] ?? '');

  return letters.join('').toLocaleUpperCase('pt-BR');
}
