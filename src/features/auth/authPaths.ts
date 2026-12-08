/** The forced password change (spec «Screens»). */
export const changePasswordPath = '/trocar-senha';

/** The only public route. */
export const loginPath = '/entrar';

/**
 * Where the invite and recovery e-mails lead: `/definir-senha?token_hash=…&type=invite|recovery`
 * (`contracts/session/v1/README.md`, «E-mail links»). og-lab-be writes this exact path in the
 * Supabase e-mail templates, so it never changes without a contract change.
 */
export const setPasswordPath = '/definir-senha';
