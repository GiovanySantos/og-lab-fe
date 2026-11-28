import { describe, expect, it } from 'vitest';

import loginError from '../../../contracts/auth/v1/login.error.json';
import loginInvalidCredentials from '../../../contracts/auth/v1/login.invalid-credentials.json';
import loginInvalidInput from '../../../contracts/auth/v1/login.invalid-input.json';
import loginNotFound from '../../../contracts/auth/v1/login.not-found.json';
import loginRateLimited from '../../../contracts/auth/v1/login.rate-limited.json';
import loginUnauthorized from '../../../contracts/auth/v1/login.unauthorized.json';
import { loginFailureMessage } from './loginFailureMessage';

const serverTexts = [
  loginInvalidCredentials.body.msg,
  loginInvalidInput.body.msg,
  loginRateLimited.body.msg,
  loginError.body.msg,
  loginUnauthorized.body.message,
  loginNotFound.body.message,
];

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
