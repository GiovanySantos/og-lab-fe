import { describe, expect, it } from 'vitest';

import { legalControllerFrom, parseLegalConfig } from './legalConfig';

const full = {
  name: 'OG Lab Ltda.',
  document: '00.000.000/0001-00',
  address: 'Rua Exemplo, 1, São Paulo, SP',
  dpoName: 'Pessoa Encarregada',
  privacyEmail: 'privacidade@example.com',
};

describe('the operator of the installation', () => {
  it('reads the Worker variables, trimmed, and leaves the unset ones null', () => {
    expect(
      legalControllerFrom({
        LEGAL_CONTROLLER_NAME: '  OG Lab Ltda. ',
        LEGAL_CONTROLLER_DOCUMENT: '',
        LEGAL_PRIVACY_EMAIL: 'privacidade@example.com',
      }),
    ).toEqual({ name: 'OG Lab Ltda.', document: null, address: null, dpoName: null, privacyEmail: 'privacidade@example.com' });
  });

  it.each([
    ['a control character', { LEGAL_CONTROLLER_NAME: 'OG\nLab' }],
    ['a delete character', { LEGAL_CONTROLLER_NAME: 'OG\u007fLab' }],
    ['more than 200 characters', { LEGAL_CONTROLLER_NAME: 'a'.repeat(201) }],
    ['an e-mail that is not one', { LEGAL_PRIVACY_EMAIL: 'privacidade' }],
    ['an e-mail with markup', { LEGAL_PRIVACY_EMAIL: '<a@b.c>' }],
  ])('treats %s as unset', (_case, variables) => {
    expect(Object.values(legalControllerFrom(variables)).every((value) => value === null)).toBe(true);
  });

  it('reads the answer of GET /app-config/legal', () => {
    expect(parseLegalConfig({ controller: full })).toEqual(full);
    expect(parseLegalConfig({ controller: { ...full, name: null } })).toEqual({ ...full, name: null });
  });

  it.each([
    null,
    {},
    { controller: null },
    { controller: { ...full, extra: 1 } },
    { controller: { ...full, name: 1 } },
    { controller: { ...full, name: ' padded ' } },
    { controller: { ...full, privacyEmail: 'no-at-sign' } },
    { controller: full, extra: 1 },
  ])('refuses an answer off its shape (%j)', (data) => {
    expect(parseLegalConfig(data)).toBeNull();
  });
});
