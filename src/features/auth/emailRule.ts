/** Text on both sides of exactly one `@`; the server decides the rest. */
export function emailError(email: string): string | undefined {
  if (email === '') {
    return 'Informe seu e-mail.';
  }
  const [local = '', domain = '', ...rest] = email.split('@');
  return rest.length === 0 && local !== '' && domain !== ''
    ? undefined
    : 'Informe o e-mail no formato nome@exemplo.com.';
}
