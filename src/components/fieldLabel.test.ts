import { describe, expect, it } from 'vitest';

import { fieldLabel } from './useFieldAlert';

describe('fieldLabel', () => {
  it('reads the visible label, in one line, without its note', () => {
    document.body.innerHTML = '<label for="nome">Nome\n  <span>· só membros veem</span></label><input id="nome">';

    expect(fieldLabel(document.querySelector('input'))).toBe('Nome');
  });

  it('falls back to the aria-label, and to nothing', () => {
    document.body.innerHTML = '<input aria-label="Mensagem"><textarea></textarea>';

    expect(fieldLabel(document.querySelector('input'))).toBe('Mensagem');
    expect(fieldLabel(document.querySelector('textarea'))).toBeUndefined();
    expect(fieldLabel(null)).toBeUndefined();
  });
});
