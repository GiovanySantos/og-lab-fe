import type { AuthFailureKind } from './authClient';

const messages: Readonly<Record<AuthFailureKind, string>> = {
  invalidCredentials: 'E-mail ou senha incorretos.',
  invalidInput: 'Confira o e-mail e a senha digitados.',
  rateLimited: 'Muitas tentativas de entrar. Aguarde alguns minutos e tente de novo.',
  unavailable: 'Não foi possível entrar agora. Tente de novo em instantes.',
};

/** The screen's text for a failed sign-in; the server's own text is never shown. */
export function loginFailureMessage(kind: AuthFailureKind): string {
  return messages[kind];
}
