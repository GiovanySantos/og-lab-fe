import { setupWorker } from 'msw/browser';

import type { DevAuthSource } from '../features/auth/authConfig';
import { createFakeMeetingClient } from '../features/live/fakeMeetingClient';
import type { MeetingClientFactory } from '../features/live/meetingClient';
import { devHandlers } from './devHandlers';
import { readMeetingScenario } from './liveHandlers';

/**
 * Development only, until a server exists. The scenario of each endpoint comes from the
 * address at startup, for example `/academia?courses=empty&login=invalid-credentials`.
 * A reload of `/entrar` finds them again inside `voltar`.
 */
export async function startMockWorker(search: string, source: DevAuthSource): Promise<void> {
  const worker = setupWorker(...devHandlers(readScenarioParams(search), source));

  // Unhandled requests go to the network: that is how auth-js reaches the local GoTrue. Against
  // it the worker stays quiet, because its request log would print the real Bearer.
  await worker.start({ onUnhandledFrame: 'bypass', quiet: source.kind === 'local' });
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
