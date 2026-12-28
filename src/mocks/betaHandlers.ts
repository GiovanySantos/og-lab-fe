import { HttpResponse, http } from 'msw';

import { betaConfigPath } from '../lib/betaConfig';
import { betaReportsPath } from '../features/beta/betaContract';

/**
 * The closed beta (`contracts/beta/v1/`, `GET /app-config/beta`). `on`: the strip and the tab show,
 * as in production during the beta; `off`: `CLOSED_BETA=off`, both hidden. Reports: `default`
 * stores each one (`R-0042`, then up; the same client id answers its reference with a 200);
 * `down` answers 503, so a report goes to this device's outbox.
 */
export type BetaConfigScenario = 'on' | 'off';
export type BetaReportsScenario = 'default' | 'down';

export function readBetaConfigScenario(value: string | null): BetaConfigScenario {
  return value === 'off' ? 'off' : 'on';
}

export function readBetaReportsScenario(value: string | null): BetaReportsScenario {
  return value === 'down' ? 'down' : 'default';
}

const noStore = { 'Cache-Control': 'no-store' };

export function betaConfigHandlers(scenario: BetaConfigScenario = 'on') {
  return [http.get(betaConfigPath, () => HttpResponse.json({ closedBeta: scenario === 'on' }, { headers: noStore }))];
}

export function betaReportHandlers(scenario: BetaReportsScenario = 'default') {
  const stored = new Map<string, string>();
  return [
    http.post(betaReportsPath, async ({ request }) => {
      if (scenario === 'down') {
        return HttpResponse.json({ error: 'Reports are temporarily unavailable.' }, { status: 503, headers: noStore });
      }
      const body: unknown = await request.json().catch(() => null);
      const clientId = typeof body === 'object' && body !== null && 'clientId' in body ? body.clientId : null;
      if (typeof clientId !== 'string') {
        return HttpResponse.json({ error: 'The report is invalid.' }, { status: 400, headers: noStore });
      }
      const known = stored.get(clientId);
      if (known !== undefined) {
        return HttpResponse.json({ reference: known }, { status: 200, headers: noStore });
      }
      const reference = `R-${String(42 + stored.size).padStart(4, '0')}`;
      stored.set(clientId, reference);
      return HttpResponse.json({ reference }, { status: 201, headers: noStore });
    }),
  ];
}
