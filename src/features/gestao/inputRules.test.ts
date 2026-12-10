import { describe, expect, it } from 'vitest';

import { newPasswordError, passwordChecks, passwordTooLongMessage } from '../auth/passwordRule';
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

describe('the password rule (docs/specs/profile.md, «The password rule»)', () => {
  it('needs 8 code points with an uppercase, a lowercase, a number and a special character', () => {
    expect(newPasswordError('Abcdef1!')).toBeUndefined();
    expect(newPasswordError('Abcde1!')).toBe('A senha precisa ter pelo menos 8 caracteres.');
    expect(newPasswordError('abcdef1!')).toBe('A senha precisa ter uma letra maiúscula.');
    expect(newPasswordError('ABCDEF1!')).toBe('A senha precisa ter uma letra minúscula.');
    expect(newPasswordError('Abcdefg!')).toBe('A senha precisa ter um número.');
    expect(newPasswordError('Abcdefg1')).toBe('A senha precisa ter um caractere especial, como ! ou #.');
    // A space is not a special character; accented letters are letters; any Unicode number counts.
    expect(newPasswordError('Ação ok 1')).toBe('A senha precisa ter um caractere especial, como ! ou #.');
    expect(newPasswordError('Ação ok 1!')).toBeUndefined();
    expect(newPasswordError('Ação ok ²!')).toBeUndefined();
    expect(newPasswordError('Ação\tok 1')).toBe('A senha precisa ter um caractere especial, como ! ou #.');
    // Code points: 7 emoji are 7 code points, though 14 UTF-16 units.
    expect(newPasswordError('😀'.repeat(7))).toBe('A senha precisa ter pelo menos 8 caracteres.');
  });

  it('allows at most 72 bytes after NFKC', () => {
    expect(newPasswordError(`Aa1!${'a'.repeat(68)}`)).toBeUndefined();
    expect(newPasswordError(`Aa1!${'a'.repeat(69)}`)).toBe(passwordTooLongMessage);
    expect(newPasswordError(`Aa1!${'é'.repeat(34)}`)).toBeUndefined();
    expect(newPasswordError(`Aa1!${'é'.repeat(35)}`)).toBe(passwordTooLongMessage);
    expect(passwordTooLongMessage).toBe(
      'Essa senha é longa demais. O limite é de 72 caracteres; letras com acento e emojis contam como mais de um.',
    );
  });

  it('reports each part of the rule for the checklist', () => {
    expect(passwordChecks('abc').map(({ id, met }) => [id, met])).toEqual([
      ['length', false],
      ['uppercase', false],
      ['lowercase', true],
      ['number', false],
      ['special', false],
    ]);
  });
});
