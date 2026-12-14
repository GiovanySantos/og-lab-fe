import { getResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import accessSelf from '../../contracts/access/v1/self.json';
import accessTargetIsAdmin from '../../contracts/access/v1/target-is-admin.json';
import forbidden from '../../contracts/diaries/v1/forbidden.json';
import invalidInput from '../../contracts/diaries/v1/invalid-input.json';
import notFound from '../../contracts/diaries/v1/not-found.json';
import reportsDefault from '../../contracts/diaries/v1/reports.default.json';
import unavailable from '../../contracts/diaries/v1/unavailable.json';
import { reportPaths } from '../features/gestao/reports/reportsApi';
import { parseReports } from '../features/gestao/reports/reportsContract';
import {
  type ReportsScenario,
  diariesHandlers,
  mockMessageExists,
  mockSuspensionOf,
  readReportsScenario,
  resetMockDiaries,
} from './diariesHandlers';
import { mockDiscussionRemovals, mockDiscussionReportQueue, resetMockDiscussions } from './discussionsHandlers';
import { brunoId, findMockAccount } from './mockDirectory';
import { issueMockSession } from './sessionHandlers';

const diaryEntry = reportsDefault.body.reports.find((entry) => entry.source === 'diary');
const discussionEntry = reportsDefault.body.reports.find((entry) => entry.source === 'discussion');
const cobaloMessage = diaryEntry?.messageId ?? '';
const replyMessage = discussionEntry?.messageId ?? '';
const brunoMessage = '00000000-0000-4000-8000-0000000000e7';

function adminToken(): string {
  const bruno = findMockAccount(brunoId);
  if (bruno !== undefined) {
    bruno.mustChangePassword = false;
  }
  return issueMockSession(brunoId);
}

async function send(method: string, path: string, token: string, body?: unknown, reports: ReportsScenario = 'default') {
  const response = await getResponse(
    diariesHandlers({ diaries: 'default', reports }),
    new Request(new URL(path, window.location.origin), {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body === undefined ? null : JSON.stringify(body),
    }),
  );
  if (response === undefined) {
    throw new Error(`No handler answered ${method} ${path}`);
  }
  const data: unknown = response.status === 204 ? null : await response.json();
  return { status: response.status, body: data };
}

describe('the report queue mock against contracts/diaries/v1', () => {
  it('reads its scenario from the query', () => {
    expect(readReportsScenario('empty')).toBe('empty');
    expect(readReportsScenario('x')).toBe('default');
  });

  it('answers the queue to admins only, newest report first', async () => {
    const queue = await send('GET', reportPaths.list, adminToken());
    expect(parseReports(queue.body).map((entry) => entry.author.nickname)).toEqual(['cobalo', 'stoned', 'cobalo', 'bruno']);
    expect(parseReports(queue.body).find((entry) => entry.author.nickname === 'bruno')?.author.isAdmin).toBe(true);
    expect(await send('GET', reportPaths.list, issueMockSession())).toMatchObject({ status: 403, body: forbidden.body });
    expect(await send('GET', reportPaths.list, adminToken(), undefined, 'error')).toMatchObject({ status: 503, body: unavailable.body });
    resetMockDiaries('default', 'default', 'default', 'empty');
    expect(parseReports((await send('GET', reportPaths.list, adminToken())).body)).toEqual([]);
  });

  it('includes a member’s new report, once', async () => {
    resetMockDiaries('default', 'default', 'default', 'empty');
    const ana = issueMockSession();
    const reportUrl = `/diaries/${diaryEntry?.diary?.id ?? ''}/messages/${cobaloMessage}/reports`;
    expect((await send('POST', reportUrl, ana)).status).toBe(204);
    expect((await send('POST', reportUrl, ana)).status).toBe(204);
    const [entry] = parseReports((await send('GET', reportPaths.list, adminToken())).body);
    expect(entry?.reporters).toEqual(['aninha']);
  });

  it('ignores, deletes and suspends, each closing the reports', async () => {
    const token = adminToken();
    expect((await send('POST', reportPaths.ignore(cobaloMessage), token)).status).toBe(204);
    expect(mockMessageExists(cobaloMessage)).toBe(true);
    expect(await send('POST', reportPaths.ignore(cobaloMessage), token)).toMatchObject({ status: 404, body: notFound.body });

    resetMockDiaries();
    expect((await send('POST', reportPaths.deleteMessage(cobaloMessage), token)).status).toBe(204);
    expect(mockMessageExists(cobaloMessage)).toBe(false);

    resetMockDiaries();
    const suspension = { duration: '30d', reason: 'Spam.', deleteMessage: false };
    expect((await send('POST', reportPaths.suspend(cobaloMessage), token, suspension)).status).toBe(204);
    expect(mockSuspensionOf(diaryEntry?.author.accountId ?? '')).toEqual(suspension);
    expect(mockMessageExists(cobaloMessage)).toBe(true);
  });

  it('resolves a discussion message’s reports in the discussions’ store', async () => {
    const token = adminToken();
    expect((await send('POST', reportPaths.ignore(replyMessage), token)).status).toBe(204);
    expect(mockDiscussionReportQueue()).toEqual([]);

    resetMockDiscussions();
    expect((await send('POST', reportPaths.deleteMessage(replyMessage), token)).status).toBe(204);
    expect(mockDiscussionRemovals()).toEqual([{ targetId: replyMessage, by: brunoId, reason: 'Removida em «Denúncias».' }]);

    resetMockDiscussions();
    resetMockDiaries();
    const suspension = { duration: '7d', reason: 'Desinformação.', deleteMessage: true };
    expect((await send('POST', reportPaths.suspend(replyMessage), token, suspension)).status).toBe(204);
    expect(mockDiscussionRemovals()).toEqual([{ targetId: replyMessage, by: brunoId, reason: 'Desinformação.' }]);
    expect(mockSuspensionOf(discussionEntry?.author.accountId ?? '')).toEqual(suspension);
  });

  it('leaves out the seeded discussion reports in the empty queue', async () => {
    resetMockDiaries('default', 'default', 'default', 'empty');
    expect(parseReports((await send('GET', reportPaths.list, adminToken())).body)).toEqual([]);
    expect(mockDiscussionReportQueue(false)).toEqual([]);
  });

  it('refuses a malformed suspension, an admin author and the admin themself', async () => {
    const token = adminToken();
    for (const body of [{ duration: '1d', reason: 'x', deleteMessage: false }, { duration: '7d', reason: ' ', deleteMessage: false }, { duration: '7d', reason: 'x' }]) {
      expect(await send('POST', reportPaths.suspend(cobaloMessage), token, body)).toMatchObject({ status: 400, body: invalidInput.body });
    }
    expect(await send('POST', reportPaths.ignore(cobaloMessage), token, { x: 1 })).toMatchObject({ status: 400 });
    expect(await send('POST', reportPaths.suspend('x'), token, { duration: '7d', reason: 'x', deleteMessage: false })).toMatchObject({ status: 400 });
    // Bruno is the signed-in admin and the author: self wins over target-is-admin.
    expect(await send('POST', reportPaths.suspend(brunoMessage), token, { duration: '7d', reason: 'x', deleteMessage: false })).toMatchObject({
      status: 409,
      body: accessSelf.body,
    });
    expect(accessTargetIsAdmin.status).toBe(409);
  });
});
