import { describe, expect, it } from 'vitest';

import createInvalidCredentials from '../../../contracts/session/v1/create.invalid-credentials.json';
import forbidden from '../../../contracts/session/v1/forbidden.json';
import invalidInput from '../../../contracts/session/v1/invalid-input.json';
import rateLimited from '../../../contracts/session/v1/rate-limited.json';
import unavailable from '../../../contracts/session/v1/unavailable.json';
import { loginFailureMessage } from './loginFailureMessage';

const serverTexts = [createInvalidCredentials, invalidInput, rateLimited, unavailable, forbidden].map(
  (fixture) => fixture.body.error,
);

describe('loginFailureMessage', () => {
  it.each([
    ['invalidCredentials', 'E-mail ou senha incorretos.'],
    ['invalidInput', 'Confira o e-mail e a senha digitados.'],
    ['rateLimited', 'Muitas tentativas de entrar. Aguarde alguns minutos e tente de novo.'],
    ['unavailable', 'Não foi possível entrar agora. Tente de novo em instantes.'],
  ] as const)('says, for %s: %s', (kind, text) => {
    const message = loginFailureMessage(kind);

    expect(message).toBe(text);
    for (const serverText of serverTexts) {
      expect(message).not.toContain(serverText);
    }
  });
});
