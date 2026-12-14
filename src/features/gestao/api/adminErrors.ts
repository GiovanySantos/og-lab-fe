import { HttpError, isContractError } from '../../../lib/http';

/**
 * The answers of `contracts/admin/v1/` that the screens tell apart, by status and exact
 * `error` string. The strings are never shown: each maps to a pt-BR text below.
 * `adminErrors.test.ts` pins them to the fixtures.
 */
export const adminRefusals = {
  forbidden: { status: 403, error: 'This request cannot use the staff area.' },
  notFound: { status: 404, error: 'Not found.' },
  emailTaken: { status: 409, error: 'An account with this e-mail already exists.' },
  self: { status: 409, error: 'This action cannot target the signed-in account.' },
  targetIsAdmin: { status: 409, error: 'This action cannot target another admin account.' },
  lastAdmin: { status: 409, error: 'This is the last active admin account.' },
  stale: { status: 409, error: 'The role set changed since it was read.' },
  nameTaken: { status: 409, error: 'A role with this name already exists.' },
  systemRole: { status: 409, error: 'The system role cannot be renamed or deleted.' },
  roleGuardsLive: { status: 409, error: 'This role is the only role of a live class that has not ended.' },
  inactive: { status: 409, error: 'This action cannot target an inactive account.' },
} as const;

export type AdminRefusal = keyof typeof adminRefusals;

function isAdminRefusal(name: string): name is AdminRefusal {
  return Object.hasOwn(adminRefusals, name);
}

/** The refusal `error` is, or `null` for anything else. */
export function adminRefusal(error: unknown): AdminRefusal | null {
  for (const [name, { status, error: text }] of Object.entries(adminRefusals)) {
    if (isAdminRefusal(name) && isContractError(error, status, text)) {
      return name;
    }
  }
  return null;
}

/** A 403 `forbidden.json` from `/admin` (spec «Screens»). */
export const noStaffAccessMessage = 'Sua conta não tem acesso à gestão.';

/** A 409 `stale.json` on a role-set write: the screen refetches and says this. */
export const staleMessage = 'Os cargos mudaram enquanto você editava. Confira e salve de novo.';

const invalidMessage = 'Confira os dados e tente de novo.';
const rateLimitedMessage = 'Muitas ações seguidas. Aguarde um minuto e tente de novo.';
const unavailableMessage = 'Não foi possível concluir agora. Tente de novo em instantes.';

/** What any staff request can fail with, whatever it does. */
export const commonFailureMessages: readonly string[] = [
  noStaffAccessMessage,
  invalidMessage,
  rateLimitedMessage,
  unavailableMessage,
];

const refusalMessages: Readonly<Record<AdminRefusal, string>> = {
  forbidden: noStaffAccessMessage,
  notFound: 'Não encontramos este item. A lista foi atualizada.',
  emailTaken: 'Já existe uma conta com este e-mail.',
  self: 'Você não pode fazer isso na sua própria conta.',
  targetIsAdmin: 'Não é possível fazer isso com outra conta de admin.',
  lastAdmin: 'Esta é a última conta ativa com o cargo admin: dê o cargo admin a outra conta antes.',
  stale: staleMessage,
  nameTaken: 'Já existe um cargo com este nome.',
  systemRole: 'O cargo admin não pode ser renomeado nem excluído.',
  roleGuardsLive: 'Este cargo é o único de uma aula ao vivo que ainda não terminou.',
  inactive: 'Esta conta está desativada: reative a conta antes.',
};

/**
 * The pt-BR text for a failed staff request. `overrides` gives a refusal the words of its
 * action, such as «Você não pode desativar a sua própria conta.». The server's text is never
 * shown.
 */
export function adminFailureMessage(
  error: unknown,
  overrides: Readonly<Partial<Record<AdminRefusal, string>>> = {},
): string {
  const refusal = adminRefusal(error);

  if (refusal !== null) {
    return overrides[refusal] ?? refusalMessages[refusal];
  }
  if (error instanceof HttpError && error.status === 400) {
    return invalidMessage;
  }
  if (error instanceof HttpError && error.status === 429) {
    return rateLimitedMessage;
  }
  return unavailableMessage;
}
