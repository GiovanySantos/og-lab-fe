import { describe, expect, it } from 'vitest';

import nicknameTaken from '../../../../contracts/profile/v1/nickname-taken.json';
import currentWrong from '../../../../contracts/profile/v1/password.current-wrong.json';
import weak from '../../../../contracts/profile/v1/password.weak.json';
import profileDefault from '../../../../contracts/profile/v1/profile.default.json';
import profileNew from '../../../../contracts/profile/v1/profile.new.json';
import profileUnnamed from '../../../../contracts/profile/v1/profile.unnamed.json';
import { HttpError } from '../../../lib/http';
import { firstName, greeting, initialsOf, welcomeWord } from './profileApi';
import {
  ProfileContractError,
  displayNameError,
  isProfileRefusal,
  nicknameError,
  normalizeNickname,
  parseNoContent,
  parseProfileBody,
  profileFailureMessage,
  profileRefusals,
} from './profileContract';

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
