import { hasExactKeys } from '../../lib/json';

/** The signed-in person, as every session body of `contracts/session/v1/` gives it. */
export interface SignedInUser {
  readonly id: string;
  readonly email: string;
  /** Read from the database on each request; a rename shows after the next refresh. */
  readonly displayName: string | null;
  /** Hides or shows the «Gestão» link only: the API decides on every request. */
  readonly isAdmin: boolean;
  readonly mustChangePassword: boolean;
}

/** The body of every 200 of the session routes. */
export interface SessionBody {
  /** Opaque: sent as the Bearer, never decoded. */
  readonly accessToken: string;
  /** Seconds, as GoTrue counts them, so the app never needs the server's clock. */
  readonly expiresIn: number;
  readonly user: SignedInUser;
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * The session v1 body, or `null` when it is off-contract (readings chosen 6): exactly the keys
 * `session`, then `accessToken`, `expiresIn` and `user`, then the user's five, each of its type.
 */
export function parseSessionBody(data: unknown): SessionBody | null {
  if (!hasExactKeys(data, ['session'])) {
    return null;
  }

  const session = data['session'];

  if (!hasExactKeys(session, ['accessToken', 'expiresIn', 'user'])) {
    return null;
  }

  const { accessToken, expiresIn } = session;
  const user = parseUser(session['user']);

  if (
    typeof accessToken !== 'string' ||
    !/^\S+$/.test(accessToken) ||
    typeof expiresIn !== 'number' ||
    !Number.isInteger(expiresIn) ||
    expiresIn <= 0 ||
    user === null
  ) {
    return null;
  }
  return { accessToken, expiresIn, user };
}

function parseUser(value: unknown): SignedInUser | null {
  if (!hasExactKeys(value, ['id', 'email', 'displayName', 'isAdmin', 'mustChangePassword'])) {
    return null;
  }

  const { id, email, displayName, isAdmin, mustChangePassword } = value;

  if (
    typeof id !== 'string' ||
    !uuid.test(id) ||
    typeof email !== 'string' ||
    email === '' ||
    !(displayName === null || (typeof displayName === 'string' && displayName !== '')) ||
    typeof isAdmin !== 'boolean' ||
    typeof mustChangePassword !== 'boolean'
  ) {
    return null;
  }
  return { id, email, displayName, isAdmin, mustChangePassword };
}
