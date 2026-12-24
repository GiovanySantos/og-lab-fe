import { isContractError } from '../../../lib/http';
import { hasExactKeys } from '../../../lib/json';

/** One confirmed device of an account (`contracts/second-factor/v1/`, «A factor»). */
export interface SecondFactorDevice {
  readonly id: string;
  readonly name: string;
  readonly createdAt: string;
}

/** `GET /admin/second-factor`: this session's level and the account's own devices. */
export interface SecondFactorStatus {
  readonly level: 'aal1' | 'aal2';
  /** The account has a device and this session has not confirmed a code. */
  readonly codeRequired: boolean;
  /** The account has no device and the requirement has started. */
  readonly enrollmentRequired: boolean;
  readonly requiredFrom: string | null;
  readonly devices: readonly SecondFactorDevice[];
}

/** A registration under way: never stored by the app, never sent anywhere else. */
export interface SecondFactorEnrollment {
  readonly factorId: string;
  /** A `data:image/svg+xml;base64,` URL, shown in an `<img>`. */
  readonly qrCode: string;
  readonly secret: string;
  readonly uri: string;
}

export class SecondFactorContractError extends Error {
  override readonly name = 'SecondFactorContractError';
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isoInstant = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const qrPrefix = 'data:image/svg+xml;base64,';
const base32 = /^[A-Z2-7]+=*$/;

function isInstant(value: unknown): value is string {
  return typeof value === 'string' && isoInstant.test(value) && !Number.isNaN(Date.parse(value));
}

function parseDevice(value: unknown): SecondFactorDevice {
  if (!hasExactKeys(value, ['id', 'name', 'createdAt'])) {
    throw new SecondFactorContractError('A device without exactly its three keys');
  }

  const { id, name, createdAt } = value;

  if (typeof id !== 'string' || !uuid.test(id) || typeof name !== 'string' || name === '' || !isInstant(createdAt)) {
    throw new SecondFactorContractError('A device off its shape');
  }
  return { id, name, createdAt };
}

function parseDevices(value: unknown): readonly SecondFactorDevice[] {
  if (!Array.isArray(value)) {
    throw new SecondFactorContractError('Devices that are not a list');
  }
  return value.map(parseDevice);
}

/** `status.*.json`. */
export function parseStatusBody(data: unknown): SecondFactorStatus {
  if (!hasExactKeys(data, ['secondFactor'])) {
    throw new SecondFactorContractError('A status body without exactly `secondFactor`');
  }

  const body = data['secondFactor'];

  if (!hasExactKeys(body, ['level', 'codeRequired', 'enrollmentRequired', 'requiredFrom', 'factors'])) {
    throw new SecondFactorContractError('A status without exactly its five keys');
  }

  const { level, codeRequired, enrollmentRequired, requiredFrom, factors } = body;

  if (
    (level !== 'aal1' && level !== 'aal2') ||
    typeof codeRequired !== 'boolean' ||
    typeof enrollmentRequired !== 'boolean' ||
    (requiredFrom !== null && !isInstant(requiredFrom))
  ) {
    throw new SecondFactorContractError('A status off its shape');
  }
  return { level, codeRequired, enrollmentRequired, requiredFrom, devices: parseDevices(factors) };
}

/** `account.*.json`: another account's devices, for «Gestão». */
export function parseAccountBody(data: unknown): readonly SecondFactorDevice[] {
  if (!hasExactKeys(data, ['secondFactor']) || !hasExactKeys(data['secondFactor'], ['factors'])) {
    throw new SecondFactorContractError('An account body off its shape');
  }
  return parseDevices(data['secondFactor']['factors']);
}

/** `enroll.default.json`. */
export function parseEnrollBody(data: unknown): SecondFactorEnrollment {
  if (!hasExactKeys(data, ['enrollment']) || !hasExactKeys(data['enrollment'], ['factorId', 'qrCode', 'secret', 'uri'])) {
    throw new SecondFactorContractError('An enrollment body off its shape');
  }

  const { factorId, qrCode, secret, uri } = data['enrollment'];

  if (
    typeof factorId !== 'string' ||
    !uuid.test(factorId) ||
    typeof qrCode !== 'string' ||
    !qrCode.startsWith(qrPrefix) ||
    typeof secret !== 'string' ||
    !base32.test(secret) ||
    typeof uri !== 'string' ||
    !uri.startsWith('otpauth://totp/')
  ) {
    throw new SecondFactorContractError('An enrollment off its shape');
  }
  return { factorId, qrCode, secret, uri };
}

/** A 204: no content. */
export function parseNoContent(data: unknown): null {
  if (data !== null) {
    throw new SecondFactorContractError('A body where none was expected');
  }
  return null;
}

/**
 * The refusals of `contracts/second-factor/v1/` the screens tell apart, by status and exact
 * `error` string, never shown. `secondFactorContract.test.ts` pins them to the fixtures.
 */
export const secondFactorRefusals = {
  codeRequired: { status: 403, error: 'This session must confirm a code from a registered device.' },
  enrollmentRequired: { status: 403, error: 'This account must register a device first.' },
  codeInvalid: { status: 422, error: 'The code is not valid.' },
  factorNameTaken: { status: 409, error: 'This account already has a device with this name.' },
  tooManyFactors: { status: 409, error: 'This account has the most devices allowed.' },
  lastFactor: { status: 409, error: "This is the account's only device." },
  recentCodeRequired: { status: 403, error: 'Confirm a code from a registered device first.' },
} as const;

export type SecondFactorRefusal = keyof typeof secondFactorRefusals;

export function isSecondFactorRefusal(error: unknown, refusal: SecondFactorRefusal): boolean {
  const { status, error: text } = secondFactorRefusals[refusal];
  return isContractError(error, status, text);
}

/** The most devices an account holds (contract, «How it works»). */
export const maxDevices = 5;
