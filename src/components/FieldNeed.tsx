import type { FieldNeed } from './fieldNeedProps';

/**
 * The mark drawn after a field's label. It is hidden from screen readers, which hear
 * `aria-required` instead, and lives outside the `<label>`, so the field's name stays its label.
 */
export function FieldNeedMark({ need }: { readonly need: FieldNeed }) {
  if (need === 'required') {
    return (
      <span aria-hidden="true" title="Obrigatório" className="font-bold" data-field-need="required">
        *
      </span>
    );
  }
  if (need === 'optional') {
    return (
      <span aria-hidden="true" className="text-sm font-normal opacity-80" data-field-need="optional">
        (opcional)
      </span>
    );
  }
  return null;
}
