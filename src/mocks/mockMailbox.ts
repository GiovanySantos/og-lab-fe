import { setPasswordPath } from '../features/auth/authPaths';
import type { MockAccount } from './mockDirectory';

/** The two links Supabase Auth e-mails (`contracts/session/v1/README.md`, «E-mail links»). */
export type MockLinkType = 'invite' | 'recovery';

/** An e-mail the mocks "sent": who to, which link, and the app path it leads to. */
export interface MockMail {
  readonly to: string;
  readonly type: MockLinkType;
  readonly tokenHash: string;
  /** `/definir-senha?token_hash=…&type=…`, as the e-mail templates write it. */
  readonly path: string;
}

interface MockToken {
  readonly accountId: string;
  readonly type: MockLinkType;
  used: boolean;
}

let sent: MockMail[] = [];
const tokens = new Map<string, MockToken>();
const listeners = new Set<(mail: MockMail) => void>();

function newTokenHash(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(28)), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** "Sends" an invite or recovery e-mail to the account: a one-time link of that type. */
export function sendMockLink(account: MockAccount, type: MockLinkType): MockMail {
  const tokenHash = newTokenHash();
  const query = new URLSearchParams({ token_hash: tokenHash, type });
  const mail: MockMail = { to: account.email, type, tokenHash, path: `${setPasswordPath}?${query.toString()}` };

  tokens.set(tokenHash, { accountId: account.id, type, used: false });
  sent.push(mail);
  for (const listener of listeners) {
    listener(mail);
  }
  return mail;
}

/** Development: hears each e-mail as it is "sent", so the dev console can show its link. */
export function onMockMail(listener: (mail: MockMail) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Development: takes back a link "sent" before a reload, which emptied this page's memory,
 * so the link the console showed still works once. Tests never need it.
 */
export function restoreMockLink(accountId: string, type: MockLinkType, tokenHash: string): void {
  tokens.set(tokenHash, { accountId, type, used: false });
}

/** Every e-mail sent since the last reset, oldest first (tests, and the dev console). */
export function mockMails(): readonly MockMail[] {
  return sent;
}

/**
 * Uses a link once: the id of its account when the token exists, has this `type` and was not
 * used yet; `null` otherwise, with no hint of which (session v1, readings chosen 10).
 */
export function consumeMockLink(tokenHash: string, type: MockLinkType): string | null {
  const token = tokens.get(tokenHash);

  if (token?.type !== type || token.used) {
    return null;
  }
  token.used = true;
  return token.accountId;
}

/** Forgets every e-mail and token (with the directory, after each test and at dev start). */
export function resetMockMailbox(): void {
  sent = [];
  tokens.clear();
}
