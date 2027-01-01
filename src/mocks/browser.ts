import { setupWorker } from 'msw/browser';

import { createFakeMeetingClient } from '../features/live/fakeMeetingClient';
import type { MeetingClientFactory } from '../features/live/meetingClient';
import { resetMockAccess } from './accessStore';
import { readAcademyLiveScenario, resetMockAcademyLive } from './academyLiveHandlers';
import { type DevApiMode, devHandlers } from './devHandlers';
import {
  readDiariesScenario,
  readMessagesScenario,
  readPinnedScenario,
  readReportsScenario,
  resetMockDiaries,
} from './diariesHandlers';
import { readCommunityScenario, resetMockCommunity } from './communityHandlers';
import { readDiscussionsScenario, resetMockDiscussions } from './discussionsHandlers';
import { readNoticesScenario, readRulesScenario, resetMockHome } from './homeHandlers';
import { readMeetingScenario } from './liveHandlers';
import { readMediaScenario, resetMockMedia } from './mediaHandlers';
import { type MockAccount, findMockAccountByEmail, mockAccounts, resetMockDirectory } from './mockDirectory';
import { readPartnersScenario, resetMockPartners } from './partnersHandlers';
import { type MockLinkType, onMockMail, restoreMockLink } from './mockMailbox';
import { readProfileScenario, resetMockProfiles } from './profileHandlers';
import { readSecondFactorScenario, resetMockSecondFactor } from './secondFactorStore';
import { readSessionScenario, resetMockSessions } from './sessionHandlers';
import { resetMockVoice, voiceSocketHandlers } from './voiceHandlers';
import { academyLiveRoomSocketHandlers, resetMockLiveRoom } from './academyLiveRoomHandlers';
import { readLibraryScenario, resetMockLibrary } from './libraryHandlers';

/**
 * Development only. The scenario of each endpoint comes from the address at startup, for
 * example `/academia?courses=empty&session=remember`. A reload of `/entrar` finds them again
 * inside `voltar`. The mocks' state (the cookie jar, the directory) lives in this page's memory,
 * so a reload starts from the scenario again.
 */
export async function startMockWorker(search: string, mode: DevApiMode): Promise<void> {
  const params = readScenarioParams(search);

  resetMockDirectory();
  resetMockSecondFactor(readSecondFactorScenario(params.get('secondFactor')));
  resetMockAccess();
  resetMockAcademyLive(readAcademyLiveScenario(params.get('academyLive')));
  resetMockSessions(readSessionScenario(params.get('session')));
  resetMockProfiles(readProfileScenario(params.get('profile')));
  resetMockMedia(readMediaScenario(params.get('media')));
  resetMockHome(readNoticesScenario(params.get('notices')), readRulesScenario(params.get('rules')));
  resetMockDiaries(
    readDiariesScenario(params.get('diaries')),
    readMessagesScenario(params.get('messages')),
    readPinnedScenario(params.get('pinned')),
    readReportsScenario(params.get('reports')),
  );
  resetMockDiscussions(readDiscussionsScenario(params.get('discussions')));
  resetMockCommunity(readCommunityScenario(params.get('community')));
  resetMockPartners(readPartnersScenario(params.get('partners')));
  resetMockVoice();
  resetMockLiveRoom();
  resetMockLibrary(readLibraryScenario(params.get('library')));

  const worker = setupWorker(...devHandlers(params, mode), ...(mode === 'mock' ? [...voiceSocketHandlers(), ...academyLiveRoomSocketHandlers()] : []));

  if (mode === 'mock') {
    restoreMockMail();
    // No e-mail leaves the mock: its link shows here, to open in this tab.
    onMockMail(({ to, type, path, tokenHash }) => {
      console.info(`[mock] e-mail «${type}» para ${to}: ${new URL(path, window.location.origin).href}`);
      saveMockMail(to, type, tokenHash);
    });
  }

  // Unhandled requests go to the network, which the dev proxy sends to og-lab-be. Against it the
  // worker stays quiet, because its request log would print the real Bearer.
  await worker.start({ onUnhandledFrame: 'bypass', quiet: mode === 'be' });
}

/** Development only: the links the console showed, with their accounts, across a reload. */
const mockMailKey = 'oglab-dev-mock-mail';

interface SavedMail {
  readonly account: MockAccount;
  readonly type: MockLinkType;
  readonly tokenHash: string;
}

function readSavedMail(): SavedMail[] {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(mockMailKey) ?? '[]');
    return Array.isArray(saved) ? saved.filter(isSavedMail) : [];
  } catch {
    return [];
  }
}

function isSavedMail(value: unknown): value is SavedMail {
  return (
    typeof value === 'object' &&
    value !== null &&
    'account' in value &&
    'tokenHash' in value &&
    typeof value.tokenHash === 'string' &&
    'type' in value &&
    (value.type === 'invite' || value.type === 'recovery')
  );
}

function saveMockMail(to: string, type: MockLinkType, tokenHash: string): void {
  const account = findMockAccountByEmail(to);

  if (account === undefined) {
    return;
  }
  try {
    sessionStorage.setItem(mockMailKey, JSON.stringify([...readSavedMail(), { account: { ...account }, type, tokenHash }]));
  } catch {
    // Without storage, a link works only until the next reload.
  }
}

/** Opening the console's link reloads the page: its account (an invited one too) and token come back. */
function restoreMockMail(): void {
  for (const { account, type, tokenHash } of readSavedMail()) {
    if (findMockAccountByEmail(account.email) === undefined) {
      mockAccounts().push({ ...account, roleIds: [...account.roleIds] });
    }
    restoreMockLink(findMockAccountByEmail(account.email)?.id ?? account.id, type, tokenHash);
  }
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
