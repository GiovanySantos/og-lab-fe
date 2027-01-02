/**
 * Whether a person must fill a field (owner, 2027-01-01: «sempre que um campo for OPCIONAL ele
 * deve ser sinalizado como tal … Os campos obrigatórios devem ter uma sinalização também»).
 * Every field of the kit says it: `required` draws `*` after the label and marks the input
 * `aria-required`, `optional` draws «(opcional)», and `none` draws nothing, for a field that
 * sends no form, such as a search box or a chat's message box.
 */
export type FieldNeed = 'required' | 'optional' | 'none';

/** `aria-required` for a required field; nothing otherwise. */
export function needProps(need: FieldNeed): { readonly 'aria-required'?: true } {
  return need === 'required' ? { 'aria-required': true } : {};
}
