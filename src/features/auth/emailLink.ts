import type { EmailLinkType } from './authClient';

/** What the e-mail's link carried, kept only in this page's memory. */
export interface EmailLink {
  readonly tokenHash: string;
  readonly type: EmailLinkType;
}

/** The same shape og-lab-be accepts (session v1, «Requests»); anything else is a dead link. */
const tokenHashPattern = /^[A-Za-z0-9_-]{1,256}$/;

/** The link in `search`, or `null` when it is missing, repeated or malformed. */
export function readEmailLink(search: string): EmailLink | null {
  const params = new URLSearchParams(search);
  const tokenHashes = params.getAll('token_hash');
  const types = params.getAll('type');
  const [tokenHash] = tokenHashes;
  const [type] = types;

  if (tokenHashes.length !== 1 || types.length !== 1 || tokenHash === undefined || !tokenHashPattern.test(tokenHash)) {
    return null;
  }
  return type === 'invite' || type === 'recovery' ? { tokenHash, type } : null;
}
