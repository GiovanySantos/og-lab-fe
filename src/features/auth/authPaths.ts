/** The forced password change (spec «Screens»). */
export const changePasswordPath = '/trocar-senha';

/** The sign-in; with «Esqueci minha senha» and «Definir senha», a public route. */
export const loginPath = '/entrar';

/** «Esqueci minha senha»: takes an e-mail and sends the recovery link. Public. */
export const forgotPasswordPath = '/esqueci-senha';

/**
 * Where the invite and recovery e-mails lead: `/definir-senha?token_hash=…&type=invite|recovery`
 * (`contracts/session/v1/README.md`, «E-mail links»). og-lab-be writes this exact path in the
 * Supabase e-mail templates, so it never changes without a contract change.
 */
export const setPasswordPath = '/definir-senha';
