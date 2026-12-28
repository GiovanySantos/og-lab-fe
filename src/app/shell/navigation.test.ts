import { describe, expect, it } from 'vitest';

import { navigationAreas, phoneTitleFor } from './navigation';

describe('phoneTitleFor', () => {
  it('names the area or page a path belongs to, and leaves the logo elsewhere', () => {
    expect(phoneTitleFor('/', navigationAreas)).toBeNull();
    expect(phoneTitleFor('/diarios/abc', navigationAreas)).toBe('Diários');
    expect(phoneTitleFor('/parceiros', navigationAreas)).toBe('Parceiros');
    expect(phoneTitleFor('/perfil', navigationAreas)).toBe('Perfil');
    expect(phoneTitleFor('/gestao/pessoas', navigationAreas)).toBe('Gestão');
    expect(phoneTitleFor('/dados/saude', navigationAreas)).toBe('Dados');
    expect(phoneTitleFor('/nao-existe', navigationAreas)).toBeNull();
  });
});
