import { HttpResponse, http } from 'msw';

import { type LegalController, legalConfigPath } from '../lib/legalConfig';

/**
 * Who operates the installation, as the hosting Worker would answer (`GET /app-config/legal`).
 * `unset`: no `LEGAL_*` variable yet, every field `null`, so the pages read «a informar», as
 * production does until the owner sets them. `example`: fictitious values, to see the pages filled.
 */
export type LegalConfigScenario = 'unset' | 'example';

const legalConfigScenarios: readonly LegalConfigScenario[] = ['unset', 'example'];

export function readLegalConfigScenario(value: string | null): LegalConfigScenario {
  return legalConfigScenarios.find((scenario) => scenario === value) ?? 'unset';
}

export const exampleLegalController: LegalController = {
  name: 'Exemplo Comunidade Ltda.',
  document: '00.000.000/0001-00',
  address: 'Rua Exemplo, 100, São Paulo, SP',
  dpoName: 'Pessoa Encarregada',
  privacyEmail: 'privacidade@example.com',
};

const unsetController: LegalController = { name: null, document: null, address: null, dpoName: null, privacyEmail: null };

export function legalConfigHandlers(scenario: LegalConfigScenario = 'unset') {
  return [
    http.get(legalConfigPath, () =>
      HttpResponse.json(
        { controller: scenario === 'example' ? exampleLegalController : unsetController },
        { headers: { 'Cache-Control': 'no-store' } },
      ),
    ),
  ];
}
