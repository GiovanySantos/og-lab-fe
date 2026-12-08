import { setupWorker } from 'msw/browser';

import { createFakeMeetingClient } from '../features/live/fakeMeetingClient';
import type { MeetingClientFactory } from '../features/live/meetingClient';
import { resetMockAccess } from './accessStore';
import { type DevApiMode, devHandlers } from './devHandlers';
import { readMeetingScenario } from './liveHandlers';
import { resetMockDirectory } from './mockDirectory';
import { readSessionScenario, resetMockSessions } from './sessionHandlers';

/**
 * Development only. The scenario of each endpoint comes from the address at startup, for
 * example `/academia?courses=empty&session=remember`. A reload of `/entrar` finds them again
 * inside `voltar`. The mocks' state (the cookie jar, the directory) lives in this page's memory,
 * so a reload starts from the scenario again.
 */
export async function startMockWorker(search: string, mode: DevApiMode): Promise<void> {
  const params = readScenarioParams(search);

  resetMockDirectory();
  resetMockAccess();
  resetMockSessions(readSessionScenario(params.get('session')));

  const worker = setupWorker(...devHandlers(params, mode));

  // Unhandled requests go to the network, which the dev proxy sends to og-lab-be. Against it the
  // worker stays quiet, because its request log would print the real Bearer.
  await worker.start({ onUnhandledFrame: 'bypass', quiet: mode === 'be' });
}

/**
 * Development only: `?meeting=` swaps the room for the fake meeting client, which plays that
 * scenario after the join. Without it the live page frames the room's dev server.
 */
export function devMeetingClient(search: string): MeetingClientFactory | undefined {
  const script = readMeetingScenario(readScenarioParams(search).get('meeting'));

  return script === null ? undefined : (host) => createFakeMeetingClient(host, { script });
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
