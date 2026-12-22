/** The texts of «Excluir minha conta» (docs/specs/profile.md, «Deleting the account»). */
export const erasurePasswordMissingMessage = 'Digite sua senha.';
export const erasurePasswordWrongMessage = 'Senha incorreta.';
export const erasureAdminMessage = 'Uma conta de admin não pode ser excluída. Peça a outra pessoa admin para tirar o seu cargo antes.';

/** «28 de dezembro de 2026», in São Paulo, the community's time zone. */
export function erasureDate(eraseAfter: string): string {
  return new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Sao_Paulo' }).format(
    new Date(eraseAfter),
  );
}
