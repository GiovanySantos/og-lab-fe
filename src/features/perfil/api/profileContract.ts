import { HttpError, isContractError } from '../../../lib/http';
import { hasExactKeys, isRecord } from '../../../lib/json';

/** `ela`, `ele`, `elu`, or `null` when none was chosen (`contracts/profile/v1/`). */
export type Pronoun = 'ela' | 'ele' | 'elu';

export const pronouns: readonly Pronoun[] = ['ela', 'ele', 'elu'];

/** The signed-in person's own profile (`contracts/profile/v1/`, «The model»). */
export interface Profile {
  readonly displayName: string;
  readonly email: string;
  /** The public `@apelido`, without the `@`; `null` until it is set. */
  readonly nickname: string | null;
  readonly pronoun: Pronoun | null;
}

export class ProfileContractError extends Error {
  override readonly name = 'ProfileContractError';
}

function isPronoun(value: unknown): value is Pronoun {
  return value === 'ela' || value === 'ele' || value === 'elu';
}

function parseProfile(value: unknown): Profile {
  if (!hasExactKeys(value, ['displayName', 'email', 'nickname', 'pronoun'])) {
    throw new ProfileContractError('A profile without exactly its four keys');
  }

  const { displayName, email, nickname, pronoun } = value;

  if (typeof displayName !== 'string' || typeof email !== 'string') {
    throw new ProfileContractError('A profile whose name or e-mail is not a string');
  }
  if (nickname !== null && typeof nickname !== 'string') {
    throw new ProfileContractError('A profile whose nickname is neither a string nor null');
  }
  if (pronoun !== null && !isPronoun(pronoun)) {
    throw new ProfileContractError('A profile with an unknown pronoun');
  }
  return { displayName, email, nickname, pronoun };
}

/** The body of `profile.default.json` and `profile.new.json`: `{ "profile": … }`. */
export function parseProfileBody(data: unknown): Profile {
  if (!hasExactKeys(data, ['profile'])) {
    throw new ProfileContractError('A profile body without exactly the key «profile»');
  }
  return parseProfile(data['profile']);
}

/** The body of `erasure.default.json`: when the account will be erased, an ISO 8601 instant. */
export function parseErasureBody(data: unknown): { readonly eraseAfter: string } {
  if (!hasExactKeys(data, ['erasure'])) {
    throw new ProfileContractError('An erasure body without exactly the key «erasure»');
  }

  const erasure = data['erasure'];

  if (!hasExactKeys(erasure, ['eraseAfter']) || typeof erasure['eraseAfter'] !== 'string' || Number.isNaN(Date.parse(erasure['eraseAfter']))) {
    throw new ProfileContractError('An erasure without a valid «eraseAfter»');
  }
  return { eraseAfter: erasure['eraseAfter'] };
}

/**
 * The export of one's own data (`export.default.json`, reading 11): a JSON object whose `format`
 * is `oglab-export/1`. Only the format is checked; the app saves the object as it came.
 */
export type AccountExport = Readonly<Record<string, unknown>> & { readonly format: 'oglab-export/1' };

/** The body of `export.default.json`: `{ "export": … }`. */
export function parseExportBody(data: unknown): AccountExport {
  if (!hasExactKeys(data, ['export'])) {
    throw new ProfileContractError('An export body without exactly the key «export»');
  }

  const exported = data['export'];

  if (!isRecord(exported) || exported['format'] !== 'oglab-export/1') {
    throw new ProfileContractError('An export whose format is not oglab-export/1');
  }
  return { ...exported, format: 'oglab-export/1' };
}

/** The account's privacy choices (reading 12): whether «Dados» may count its activity. */
export interface PrivacyChoices {
  readonly activityMetrics: boolean;
}

/** The body of `privacy.default.json` and `privacy.opted-out.json`: `{ "privacy": … }`. */
export function parsePrivacyBody(data: unknown): PrivacyChoices {
  if (!hasExactKeys(data, ['privacy'])) {
    throw new ProfileContractError('A privacy body without exactly the key «privacy»');
  }

  const privacy = data['privacy'];

  if (!hasExactKeys(privacy, ['activityMetrics']) || typeof privacy['activityMetrics'] !== 'boolean') {
    throw new ProfileContractError('Privacy choices without a boolean «activityMetrics»');
  }
  return { activityMetrics: privacy['activityMetrics'] };
}

/** The terms and the privacy notice in force, and whether this account accepted them (reading 14). */
export interface LegalStanding {
  readonly termsVersion: string;
  readonly privacyVersion: string;
  readonly accepted: boolean;
}

/** The body of `legal.default.json` and `legal.pending.json`: `{ "legal": … }`. */
export function parseLegalBody(data: unknown): LegalStanding {
  if (!hasExactKeys(data, ['legal'])) {
    throw new ProfileContractError('A legal body without exactly the key «legal»');
  }

  const legal = data['legal'];

  if (
    !hasExactKeys(legal, ['termsVersion', 'privacyVersion', 'accepted']) ||
    typeof legal['termsVersion'] !== 'string' ||
    typeof legal['privacyVersion'] !== 'string' ||
    typeof legal['accepted'] !== 'boolean'
  ) {
    throw new ProfileContractError('A legal standing off its shape');
  }
  return { termsVersion: legal['termsVersion'], privacyVersion: legal['privacyVersion'], accepted: legal['accepted'] };
}

/** A 204 sends no body; anything else is off-contract. */
export function parseNoContent(data: unknown): null {
  if (data !== null) {
    throw new ProfileContractError('A 204 with a body');
  }
  return null;
}

/**
 * The refusals of `contracts/profile/v1/` that the screens tell apart, by status and exact
 * `error` string, never shown. `profileContract.test.ts` pins them to the fixtures.
 */
export const profileRefusals = {
  nicknameTaken: { status: 409, error: 'This nickname is taken.' },
  currentWrong: { status: 422, error: 'The current password is wrong.' },
  weak: { status: 422, error: 'This password cannot be used.' },
  erasurePasswordWrong: { status: 422, error: 'The password is wrong.' },
  erasureAdmin: { status: 409, error: 'An admin account cannot be erased.' },
  photoUnusable: { status: 422, error: 'The image cannot be the profile photo.' },
  legalOutdated: { status: 409, error: 'These are not the current versions of the terms and the privacy notice.' },
} as const;

export type ProfileRefusal = keyof typeof profileRefusals;

export function isProfileRefusal(error: unknown, refusal: ProfileRefusal): boolean {
  const { status, error: text } = profileRefusals[refusal];
  return isContractError(error, status, text);
}

/** The nickname rule (docs/specs/diaries.md): 3 to 20 of a-z, 0-9, `_` and `.`, starting with a letter or digit. */
const nicknamePattern = /^[a-z0-9][a-z0-9_.]{2,19}$/;

/** The nickname as it is sent: trimmed, without a leading `@`, lower-cased. */
export function normalizeNickname(value: string): string {
  return value.trim().replace(/^@/, '').toLowerCase();
}

export const nicknameTakenMessage = 'Esse @apelido já está em uso.';

const nicknameMissingMessage = 'Escolha um @apelido.';
const nicknameShapeMessage = 'Use de 3 a 20 letras sem acento, números, _ ou ponto, começando por letra ou número.';

/** Every error the nickname field can show, the server's «já está em uso» included: the room it keeps. */
export const nicknameErrorMessages: readonly string[] = [nicknameMissingMessage, nicknameShapeMessage, nicknameTakenMessage];

/** The client's check of a nickname before any request; the server's is the rule. */
export function nicknameError(value: string): string | undefined {
  const nickname = normalizeNickname(value);

  if (nickname === '') {
    return nicknameMissingMessage;
  }
  if (!nicknamePattern.test(nickname)) {
    return nicknameShapeMessage;
  }
  return undefined;
}

/** The display name rule (admin v1): 1 to 64 UTF-16 code units after NFC and trimming (Zoom's `first_name`), no Cc or Cf. */
export function displayNameError(value: string): string | undefined {
  const name = value.normalize('NFC').trim();

  if (name === '') {
    return displayNameMessages.missing;
  }
  if (name.length > 64) {
    return displayNameMessages.tooLong;
  }
  if (/[\p{Cc}\p{Cf}]/u.test(name)) {
    return displayNameMessages.character;
  }
  return undefined;
}

const displayNameMessages = {
  missing: 'Escreva seu nome.',
  tooLong: 'O nome pode ter até 64 caracteres.',
  character: 'O nome tem um caractere que não pode ser usado.',
} as const;

/** Every error `displayNameError` can return: the room the «Nome» field keeps. */
export const displayNameErrorMessages: readonly string[] = Object.values(displayNameMessages);

/**
 * A 400 `invalid-input.json` names no field (contract, readings chosen 9): the app checked every
 * field already, so the server's refusal gets one general message (owner, 2026-12-10).
 */
export const invalidInputMessage = 'Não foi possível salvar. Confira os campos.';

/** The pt-BR text for a failed profile write that no field explains. The server's text is never shown. */
export function profileFailureMessage(error: unknown): string {
  if (error instanceof HttpError && error.status === 400) {
    return invalidInputMessage;
  }
  if (error instanceof HttpError && error.status === 429) {
    return profileRateLimitedMessage;
  }
  return profileUnavailableMessage;
}

const profileRateLimitedMessage = 'Muitas tentativas seguidas. Aguarde um minuto e tente de novo.';
export const profileUnavailableMessage = 'Não foi possível salvar agora. Tente de novo em instantes.';

/** Every text `profileFailureMessage` can return: the room a profile form's request alert keeps. */
export const profileFailureMessages: readonly string[] = [invalidInputMessage, profileRateLimitedMessage, profileUnavailableMessage];

/** The profile photo (reading 13): a media v1 image id, or `null`. */
export interface ProfilePhoto {
  readonly imageId: string | null;
}

const photoIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** `photo.default.json`, `photo.none.json`: `{ "photo": { "imageId" } }`. */
export function parsePhotoBody(data: unknown): ProfilePhoto {
  if (!hasExactKeys(data, ['photo'])) {
    throw new ProfileContractError('A photo body without exactly the key «photo»');
  }

  const photo = data['photo'];

  if (!hasExactKeys(photo, ['imageId'])) {
    throw new ProfileContractError('A photo without exactly the key «imageId»');
  }

  const imageId = photo['imageId'];

  if (imageId !== null && (typeof imageId !== 'string' || !photoIdPattern.test(imageId))) {
    throw new ProfileContractError('A photo whose «imageId» is neither null nor an image id');
  }
  return { imageId };
}


/** Another member's photo by nickname (reading 15): a media v1 image id, or `null`. */
export interface MemberPhoto {
  readonly nickname: string;
  readonly imageId: string | null;
}

/** `photos.default.json`: `{ "photos": [{ "nickname", "imageId" }] }`. */
export function parsePhotosBody(data: unknown): readonly MemberPhoto[] {
  if (!hasExactKeys(data, ['photos']) || !Array.isArray(data['photos'])) {
    throw new ProfileContractError('A photos body without exactly the list «photos»');
  }

  return data['photos'].map((entry: unknown): MemberPhoto => {
    if (!hasExactKeys(entry, ['nickname', 'imageId']) || typeof entry['nickname'] !== 'string') {
      throw new ProfileContractError('A member photo without exactly «nickname» and «imageId»');
    }

    const imageId = entry['imageId'];

    if (imageId !== null && (typeof imageId !== 'string' || !photoIdPattern.test(imageId))) {
      throw new ProfileContractError('A member photo whose «imageId» is neither null nor an image id');
    }
    return { nickname: entry['nickname'], imageId };
  });
}
