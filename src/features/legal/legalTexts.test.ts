import { describe, expect, it } from 'vitest';

import legalDefault from '../../../contracts/profile/v1/legal.default.json';
import { exampleLegalController } from '../../mocks/legalConfigHandlers';
import { healthReminder, legalVersions, privacyNotice, termsOfUse, unsetLegalText } from './legalTexts';

const unset = { name: null, document: null, address: null, dpoName: null, privacyEmail: null };

function allText(document: ReturnType<typeof privacyNotice>): string {
  return [
    document.intro,
    ...document.sections.flatMap((section) => [
      section.heading,
      ...section.blocks.flatMap((block) => (block.kind === 'paragraph' ? [block.text] : block.items)),
    ]),
  ].join('\n');
}

describe('the legal texts', () => {
  it('carry the versions og-lab-be pins (contracts/profile/v1, reading 14)', () => {
    expect(legalVersions.termsVersion).toBe(legalDefault.body.legal.termsVersion);
    expect(legalVersions.privacyVersion).toBe(legalDefault.body.legal.privacyVersion);
    expect(privacyNotice(unset).versionLabel).toBe('01/01/2027');
    expect(termsOfUse(unset).versionLabel).toBe('29/12/2026');
  });

  it('read «a informar» for every field the operator has not set', () => {
    const text = allText(privacyNotice(unset));

    expect(text).toContain(`Controlador: ${unsetLegalText}`);
    expect(text).toContain(`E-mail para assuntos de privacidade: ${unsetLegalText}`);
    expect(allText(termsOfUse(unset))).toContain(`entre você e ${unsetLegalText}`);
  });

  it('name the operator once it is set, and hold no company data of their own', () => {
    const text = allText(privacyNotice(exampleLegalController));

    expect(text).toContain('Controlador: Exemplo Comunidade Ltda.');
    expect(text).toContain('CNPJ ou CPF: 00.000.000/0001-00');
    expect(text).toContain('pelo e-mail privacidade@example.com');
    expect(allText(termsOfUse(exampleLegalController))).toContain('Dúvidas: privacidade@example.com.');
    expect(allText(privacyNotice(unset))).not.toMatch(/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/);
  });

  it('tell what the privacy notice must: the JS Detections script, the photos abroad and the 18+ rule', () => {
    const text = allText(privacyNotice(unset));

    expect(text).toContain('JS Detections');
    expect(text).toContain('leste da América do Norte');
    expect(text).toContain('maiores de 18 anos');
  });

  it('tell that the administration may erase an account at once, and that a member may ask for it', () => {
    const privacy = allText(privacyNotice(exampleLegalController));
    const terms = allText(termsOfUse(exampleLegalController));

    expect(privacy).toContain('A administração do OG Lab também pode apagar uma conta na hora, sem esperar os 7 dias.');
    expect(privacy).toContain('sem nenhum dado da conta apagada');
    expect(privacy).toContain('peça pelo e-mail privacidade@example.com que apagamos na hora');
    expect(terms).toContain('Em casos graves, a administração pode apagar uma conta na hora e de vez, sem o prazo de 7 dias.');
    expect(terms).toContain('peça pelo e-mail de contato que a administração apaga a conta na hora');
  });

  it('tell what the Biblioteca keeps, that only the reader sees it, and that no reading time is kept', () => {
    const text = allText(privacyNotice(unset));

    expect(text).toContain('Biblioteca: o ponto onde você parou em cada texto');
    expect(text).toContain('Não guardamos quanto tempo você lê.');
    expect(text).toContain('nem quem escreveu o texto nem a equipe, na Gestão, conseguem vê-las');
    expect(text).toContain('Marcações, notas e revisões da Biblioteca: enquanto a conta existir');
  });

  it('never validate or encourage any use, and remind everyone the same way', () => {
    expect(allText(termsOfUse(unset))).toContain('não indica, valida nem incentiva o uso de cannabis para fins medicinais');
    expect(healthReminder).not.toMatch(/você usa|seu uso|medicinal/i);
  });
});
