import { describe, expect, it } from 'vitest';

import erasureAdmin from '../../../../contracts/profile/v1/erasure.admin.json';
import erasureDefault from '../../../../contracts/profile/v1/erasure.default.json';
import erasurePasswordWrong from '../../../../contracts/profile/v1/erasure.password-wrong.json';
import exportDefault from '../../../../contracts/profile/v1/export.default.json';
import legalDefault from '../../../../contracts/profile/v1/legal.default.json';
import legalOutdated from '../../../../contracts/profile/v1/legal.outdated.json';
import legalPending from '../../../../contracts/profile/v1/legal.pending.json';
import privacyDefault from '../../../../contracts/profile/v1/privacy.default.json';
import privacyOptedOut from '../../../../contracts/profile/v1/privacy.opted-out.json';
import nicknameTaken from '../../../../contracts/profile/v1/nickname-taken.json';
import currentWrong from '../../../../contracts/profile/v1/password.current-wrong.json';
import weak from '../../../../contracts/profile/v1/password.weak.json';
import photoDefault from '../../../../contracts/profile/v1/photo.default.json';
import photoNone from '../../../../contracts/profile/v1/photo.none.json';
import photoUnusable from '../../../../contracts/profile/v1/photo.unusable.json';
import photosDefault from '../../../../contracts/profile/v1/photos.default.json';
import profileDefault from '../../../../contracts/profile/v1/profile.default.json';
import profileNew from '../../../../contracts/profile/v1/profile.new.json';
import profileUnnamed from '../../../../contracts/profile/v1/profile.unnamed.json';
import { HttpError } from '../../../lib/http';
import { firstName, greeting, initialsOf, welcomeWord } from './profileApi';
import {
  ProfileContractError,
  displayNameError,
  displayNameErrorMessages,
  isProfileRefusal,
  nicknameError,
  nicknameErrorMessages,
  nicknameTakenMessage,
  normalizeNickname,
  parseErasureBody,
  parseExportBody,
  parsePrivacyBody,
  parseLegalBody,
  parseNoContent,
  parsePhotoBody,
  parsePhotosBody,
  parseProfileBody,
  profileFailureMessage,
  profileFailureMessages,
  profileRefusals,
} from './profileContract';
import { newPasswordError, newPasswordErrorMessages } from '../../auth/passwordRule';

describe('the profile contract validator', () => {
  it('reads both profile fixtures', () => {
    expect(parseProfileBody(profileDefault.body)).toEqual({
      displayName: 'Ana Souza',
      email: 'ana.souza@example.com',
      nickname: 'aninha',
      pronoun: 'ela',
    });
    expect(parseProfileBody(profileNew.body)).toMatchObject({ nickname: null, pronoun: null });
    expect(parseProfileBody(profileUnnamed.body)).toMatchObject({ displayName: '', nickname: null });
    expect(parseNoContent(null)).toBeNull();
  });

  it.each([
    ['an extra key', { profile: { ...profileDefault.body.profile, avatar: null } }],
    ['an unknown pronoun', { profile: { ...profileDefault.body.profile, pronoun: 'they' } }],
    ['a null name', { profile: { ...profileDefault.body.profile, displayName: null } }],
    ['a numeric nickname', { profile: { ...profileDefault.body.profile, nickname: 7 } }],
    ['no profile key', {}],
  ])('refuses a profile with %s', (_case, body) => {
    expect(() => parseProfileBody(body)).toThrow(ProfileContractError);
  });

  it('reads the privacy fixtures and refuses choices off their shape', () => {
    expect(parsePrivacyBody(privacyDefault.body)).toEqual({ activityMetrics: true });
    expect(parsePrivacyBody(privacyOptedOut.body)).toEqual({ activityMetrics: false });
    for (const body of [{}, { privacy: {} }, { privacy: { activityMetrics: null } }, { privacy: { activityMetrics: 'no' } }, { privacy: { activityMetrics: true, x: 1 } }]) {
      expect(() => parsePrivacyBody(body)).toThrow(ProfileContractError);
    }
  });

  it('reads the legal fixtures and refuses a standing off its shape', () => {
    expect(parseLegalBody(legalDefault.body)).toEqual({ termsVersion: '2026-12-29', privacyVersion: '2026-12-31', accepted: true });
    expect(parseLegalBody(legalPending.body)).toEqual({ termsVersion: '2026-12-29', privacyVersion: '2026-12-31', accepted: false });
    for (const body of [
      {},
      { legal: {} },
      { legal: { termsVersion: 1, privacyVersion: '2026-12-22', accepted: true } },
      { legal: { termsVersion: '2026-12-22', privacyVersion: null, accepted: true } },
      { legal: { termsVersion: '2026-12-22', privacyVersion: '2026-12-22', accepted: 'yes' } },
      { legal: { termsVersion: '2026-12-22', privacyVersion: '2026-12-22', accepted: true, x: 1 } },
    ]) {
      expect(() => parseLegalBody(body)).toThrow(ProfileContractError);
    }
    expect(profileRefusals.legalOutdated).toEqual({ status: legalOutdated.status, error: legalOutdated.body.error });
  });

  it('reads the export fixture as it came, and refuses one without its format', () => {
    expect(parseExportBody(exportDefault.body)).toEqual(exportDefault.body.export);
    for (const body of [{}, { export: [] }, { export: {} }, { export: { format: 'oglab-export/2' } }, { export: { format: 'oglab-export/1' }, x: 1 }]) {
      expect(() => parseExportBody(body)).toThrow(ProfileContractError);
    }
  });

  it('reads the erasure fixture and refuses one off its shape', () => {
    expect(parseErasureBody(erasureDefault.body)).toEqual({ eraseAfter: '2026-12-28T15:00:00.000Z' });
    for (const body of [{}, { erasure: {} }, { erasure: { eraseAfter: 'amanhã' } }, { erasure: { eraseAfter: 1 } }, { erasure: { eraseAfter: '2026-12-28T15:00:00.000Z', x: 1 } }]) {
      expect(() => parseErasureBody(body)).toThrow(ProfileContractError);
    }
    expect(profileRefusals.erasurePasswordWrong).toEqual({ status: erasurePasswordWrong.status, error: erasurePasswordWrong.body.error });
    expect(profileRefusals.erasureAdmin).toEqual({ status: erasureAdmin.status, error: erasureAdmin.body.error });
  });

  it('reads the photo fixtures and refuses a photo off their shape', () => {
    expect(parsePhotoBody(photoDefault.body)).toEqual({ imageId: '9b2f1c4e-3d5a-4e8b-a1c7-0f6d2e8b4a90' });
    expect(parsePhotoBody(photoNone.body)).toEqual({ imageId: null });
    for (const body of [
      {},
      { photo: {} },
      { photo: { imageId: 7 } },
      { photo: { imageId: '9B2F1C4E-3D5A-4E8B-A1C7-0F6D2E8B4A90' } },
      { photo: { imageId: null, x: 1 } },
      { photo: { imageId: null }, x: 1 },
    ]) {
      expect(() => parsePhotoBody(body)).toThrow(ProfileContractError);
    }
    expect(profileRefusals.photoUnusable).toEqual({ status: photoUnusable.status, error: photoUnusable.body.error });
  });

  it('reads the photos fixture and refuses photos off its shape', () => {
    expect(parsePhotosBody(photosDefault.body)).toEqual([
      { nickname: 'aninha', imageId: '9b2f1c4e-3d5a-4e8b-a1c7-0f6d2e8b4a90' },
      { nickname: 'cobalo', imageId: null },
    ]);
    for (const body of [
      {},
      { photos: {} },
      { photos: [], x: 1 },
      { photos: [null] },
      { photos: [{ imageId: null }] },
      { photos: [{ nickname: 7, imageId: null }] },
      { photos: [{ nickname: 'aninha', imageId: 7 }] },
      { photos: [{ nickname: 'aninha', imageId: '9B2F1C4E-3D5A-4E8B-A1C7-0F6D2E8B4A90' }] },
      { photos: [{ nickname: 'aninha', imageId: null, x: 1 }] },
    ]) {
      expect(() => parsePhotosBody(body)).toThrow(ProfileContractError);
    }
  });

  it('refuses a 204 with a body', () => {
    expect(() => parseNoContent({})).toThrow(ProfileContractError);
  });

  it('tells the refusals apart by the fixtures’ exact strings', () => {
    expect(profileRefusals.nicknameTaken).toEqual({ status: nicknameTaken.status, error: nicknameTaken.body.error });
    expect(profileRefusals.currentWrong).toEqual({ status: currentWrong.status, error: currentWrong.body.error });
    expect(profileRefusals.weak).toEqual({ status: weak.status, error: weak.body.error });
    expect(isProfileRefusal(new HttpError(409, nicknameTaken.body.error), 'nicknameTaken')).toBe(true);
    expect(isProfileRefusal(new HttpError(422, weak.body.error), 'currentWrong')).toBe(false);
    expect(profileFailureMessage(new HttpError(400, 'x'))).toBe('Não foi possível salvar. Confira os campos.');
    expect(profileFailureMessage(new Error('x'))).toBe('Não foi possível salvar agora. Tente de novo em instantes.');
  });

  it('checks the nickname and the name before any request', () => {
    expect(normalizeNickname(' @Ana.Grow ')).toBe('ana.grow');
    expect(nicknameError('')).toBe('Escolha um @apelido.');
    expect(nicknameError('_ana')).toMatch(/^Use de 3 a 20/);
    expect(nicknameError('a'.repeat(21))).toMatch(/^Use de 3 a 20/);
    expect(nicknameError('ana_1.x')).toBeUndefined();
    expect(displayNameError(' ')).toBe('Escreva seu nome.');
    expect(displayNameError('a'.repeat(64))).toBeUndefined();
    expect(displayNameError('a'.repeat(65))).toBe('O nome pode ter até 64 caracteres.');
    // UTF-16 code units, as Zoom counts them: 32 emoji are 64 units.
    expect(displayNameError('😀'.repeat(33))).toBe('O nome pode ter até 64 caracteres.');
    expect(displayNameError('Ana​')).toBe('O nome tem um caractere que não pode ser usado.');
  });
});

describe('the greeting and the avatar', () => {
  it('greets by pronoun, «bem-vinde» when none is chosen', () => {
    expect(welcomeWord('ela')).toBe('bem-vinda');
    expect(welcomeWord('ele')).toBe('bem-vindo');
    expect(welcomeWord('elu')).toBe('bem-vinde');
    expect(welcomeWord(null)).toBe('bem-vinde');
    expect(greeting('  Ana  Souza ', 'ela')).toBe('Seja bem-vinda, Ana!');
    expect(greeting(' ', null)).toBe('Seja bem-vinde!');
    expect(firstName('Bruno Lima')).toBe('Bruno');
  });

  it('draws the initials of the first and last words, or of the e-mail', () => {
    expect(initialsOf('Ana Maria Souza', 'a@example.com')).toBe('AS');
    expect(initialsOf('élio', 'e@example.com')).toBe('É');
    expect(initialsOf(null, 'daniel.rocha@example.com')).toBe('D');
  });
});

// The lists size the reserved rooms (design-system.md, «Layout stability»): a message missing
// from its list would overflow the room kept for it.
describe('the profile messages lists', () => {
  it('hold every error the name, the nickname and the new password can show', () => {
    for (const value of ['', ' ', 'a'.repeat(65), 'Ana\u200b']) {
      expect(displayNameErrorMessages).toContain(displayNameError(value));
    }
    for (const value of ['', '@', 'a', 'Ana Souza', '_ana']) {
      expect(nicknameErrorMessages).toContain(nicknameError(value));
    }
    expect(nicknameErrorMessages).toContain(nicknameTakenMessage);
    for (const value of ['', 'abcdefgh', 'Abcdefgh', 'Abcdefg1', 'ABCDEFG1!', `Aa1!${'é'.repeat(40)}`]) {
      expect(newPasswordErrorMessages).toContain(newPasswordError(value));
    }
  });

  it('hold every failure a profile write can show', () => {
    for (const status of [400, 429, 500, 503]) {
      expect(profileFailureMessages).toContain(profileFailureMessage(new HttpError(status, 'x')));
    }
    expect(profileFailureMessages).toContain(profileFailureMessage(new Error('offline')));
  });
});

