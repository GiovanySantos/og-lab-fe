import { describe, expect, it } from 'vitest';

import { newPasswordError, passwordTooLongMessage } from '../auth/passwordRule';
import { displayNameError, emailError, normalizeName, readPage, readSearch, roleNameError, searchError } from './inputRules';

describe('the staff input rules (contracts/admin/v1, «Requests»)', () => {
  it('takes a display name of 1 to 64 UTF-16 units, trimmed, in NFC, with no Cc or Cf character', () => {
    expect(displayNameError('  Ana Souza ')).toBeUndefined();
    expect(displayNameError('a'.repeat(64))).toBeUndefined();
    expect(displayNameError('a'.repeat(65))).toBe('Use no máximo 64 caracteres.');
    expect(displayNameError('   ')).toBe('Informe o nome.');
    expect(displayNameError('Ana​Souza')).toBe('Tire do nome os caracteres invisíveis ou de controle.');
    expect(displayNameError('Ana‮Souza')).toBe('Tire do nome os caracteres invisíveis ou de controle.');
    expect(normalizeName(' José ')).toBe('José');
  });

  it('takes a role name of 1 to 40 characters with no U+200B, U+202E or U+FEFF', () => {
    expect(roleNameError('Turma 2026')).toBeUndefined();
    expect(roleNameError('😀'.repeat(40))).toBeUndefined();
    expect(roleNameError('a'.repeat(41))).toBe('Use no máximo 40 caracteres.');
    for (const invisible of ['​', '‮', '﻿']) {
      expect(roleNameError(`Tur${invisible}ma`)).toBe('Tire do nome os caracteres invisíveis ou de controle.');
    }
  });

  it('takes an e-mail with exactly one @ and at most 254 characters', () => {
    expect(emailError(' Elisa.Prado@Example.com ')).toBeUndefined();
    expect(emailError('elisa@')).toBe('Informe o e-mail no formato nome@exemplo.com.');
    expect(emailError('a@b@c')).toBe('Informe o e-mail no formato nome@exemplo.com.');
    expect(emailError(`${'a'.repeat(250)}@b.co`)).toBe('Use no máximo 254 caracteres.');
  });

  it('takes a search of 2 to 100 characters and a page from 1 to 1000, else none', () => {
    expect(searchError('a')).toBe('Digite pelo menos 2 caracteres para buscar.');
    expect(searchError('x'.repeat(101))).toBe('Use no máximo 100 caracteres.');
    expect(searchError('')).toBeUndefined();
    expect(readSearch(' an ')).toBe('an');
    expect(readSearch('a')).toBeNull();
    expect(readPage('2')).toBe(2);
    for (const page of [null, '0', '1.5', '1001', 'x', '-1']) {
      expect(readPage(page)).toBe(1);
    }
  });
});

describe('the password rule (spec «Password rule»)', () => {
  it('needs 15 code points and at most 72 bytes after NFKC, and no composition rule', () => {
    expect(newPasswordError('quinze letras a')).toBeUndefined();
    expect(newPasswordError('catorze letras')).toBe('A senha precisa ter pelo menos 15 caracteres.');
    expect(newPasswordError('a'.repeat(72))).toBeUndefined();
    expect(newPasswordError('a'.repeat(73))).toBe(passwordTooLongMessage);
    expect(newPasswordError('é'.repeat(36))).toBeUndefined();
    expect(newPasswordError('é'.repeat(37))).toBe(passwordTooLongMessage);
    expect(passwordTooLongMessage).toBe(
      'Essa senha é longa demais. O limite é de 72 caracteres; letras com acento e emojis contam como mais de um.',
    );
    // 15 emoji are 15 code points, though 30 UTF-16 units.
    expect(newPasswordError('😀'.repeat(15))).toBeUndefined();
    expect(newPasswordError('😀'.repeat(14))).toBe('A senha precisa ter pelo menos 15 caracteres.');
  });
});
