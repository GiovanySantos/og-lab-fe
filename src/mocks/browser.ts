import { setupWorker } from 'msw/browser';

import { mockAuthConfig } from '../features/auth/authConfig';
import { academyHandlers, readMockScenario, readSessionScenario } from './academyHandlers';
import { authHandlers, readLoginScenario } from './authHandlers';

/**
 * Development only, until a server exists. The scenario of each endpoint comes from the
 * address at startup, for example `/academia?courses=empty&login=invalid-credentials`.
 * A reload of `/entrar` finds them again inside `voltar`.
 */
export async function startMockWorker(search: string): Promise<void> {
  const params = readScenarioParams(search);
  const worker = setupWorker(
    ...authHandlers(mockAuthConfig, { login: readLoginScenario(params.get('login')) }),
    ...academyHandlers({
      courses: readMockScenario(params.get('courses')),
      liveClasses: readMockScenario(params.get('liveClasses')),
      session: readSessionScenario(params.get('session')),
    }),
  );

  await worker.start({ onUnhandledFrame: 'bypass' });
}

function readScenarioParams(search: string): URLSearchParams {
  const params = new URLSearchParams(search);
  const voltar = params.get('voltar');

  if (voltar !== null && URL.canParse(voltar, window.location.origin)) {
    for (const [name, value] of new URL(voltar, window.location.origin).searchParams) {
      if (!params.has(name)) {
        params.set(name, value);
      }
    }
  }
  return params;
}
