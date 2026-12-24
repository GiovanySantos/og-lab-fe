import { HttpError } from '../../lib/http';
import { type SecondFactorRefusal, isSecondFactorRefusal, secondFactorRefusals } from './api/secondFactorContract';

/** The tile's and the dialog's opening words, shared with the gate. */
export const secondFactorIntro =
  'Além da senha, o OG Lab pede um código de 6 dígitos de um app autenticador. Quem tem acesso à Gestão vê dados de todos os membros, por isso essa proteção é pedida da equipe.';

const refusalMessages: Readonly<Partial<Record<SecondFactorRefusal, string>>> = {
  factorNameTaken: 'Você já tem um aparelho com esse nome. Escolha outro.',
  tooManyFactors: 'Você já tem 5 aparelhos, o máximo. Remova um antes de adicionar outro.',
  lastFactor: 'Esse é o seu único aparelho. Cadastre outro antes de remover este.',
};

/** The pt-BR text of a failed second factor request; the server's text is never shown. */
export function secondFactorFailureMessage(error: unknown): string {
  for (const name of Object.keys(secondFactorRefusals)) {
    if (isRefusalName(name)) {
      const message = refusalMessages[name];

      if (message !== undefined && isSecondFactorRefusal(error, name)) {
        return message;
      }
    }
  }
  if (error instanceof HttpError && error.status === 429) {
    return 'Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.';
  }
  if (error instanceof HttpError && error.status === 400) {
    return 'Confira o nome do aparelho: de 1 a 32 caracteres.';
  }
  return 'Não foi possível concluir agora. Tente de novo em instantes.';
}

function isRefusalName(name: string): name is SecondFactorRefusal {
  return Object.hasOwn(secondFactorRefusals, name);
}

/** «22/12/2026», in the person's time zone. */
export function formatDeviceDate(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(iso));
}

/** The key in groups of four, easier to type: «JBSW Y3DP EHPK 3PXP». */
export function groupSecret(secret: string): string {
  return (secret.replace(/=+$/u, '').match(/.{1,4}/gu) ?? []).join(' ');
}

/** The six digits, without the spaces an app or a person may put between them; `null` otherwise. */
export function readCode(typed: string): string | null {
  const code = typed.replace(/\s+/gu, '');
  return /^[0-9]{6}$/u.test(code) ? code : null;
}
