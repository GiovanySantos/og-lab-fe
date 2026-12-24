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
import { parseReports, reportId } from '../features/gestao/reports/reportsContract';
import {
  type ReportsScenario,
  diariesHandlers,
  mockMessageExists,
  mockSuspensionOf,
  readReportsScenario,
  resetMockDiaries,
} from './diariesHandlers';
import { mockCommunityRemovals, mockCommunityReportQueue, resetMockCommunity } from './communityHandlers';
import { mockDiscussionRemovals, mockDiscussionReportQueue, resetMockDiscussions } from './discussionsHandlers';
import { mockPartnerAudit, mockPartnerReportQueue, partnersHandlers, resetMockPartners } from './partnersHandlers';
import { brunoId, findMockAccount } from './mockDirectory';
import { mockRoomReportQueue } from './roomHandlers';
import { mockRoomMessages, resetMockRooms } from './roomStore';
import { issueMockSession } from './sessionHandlers';

const fixture = parseReports(reportsDefault.body);
const diaryEntry = fixture.flatMap((entry) => (entry.source === 'diary' ? [entry] : []))[0];
const discussionEntry = fixture.flatMap((entry) => (entry.source === 'discussion' ? [entry] : []))[0];
const partnerEntry = fixture.flatMap((entry) => (entry.source === 'partner' ? [entry] : []))[0];
const roomEntry = fixture.flatMap((entry) => (entry.source === 'room' ? [entry] : []))[0];
const communityEntry = fixture.flatMap((entry) => (entry.source === 'community' ? [entry] : []))[0];
const communityMessage = communityEntry?.messageId ?? '';
const roomMessage = roomEntry?.messageId ?? '';
const tabacaria = partnerEntry?.partner.id ?? '';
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
    const entries = parseReports(queue.body);
    expect(entries.map((entry) => (entry.source === 'partner' ? entry.partner.name : entry.author.nickname))).toEqual([
      'cobalo',
      'stoned',
      'cobalo',
      'stoned',
      'cobalo',
      'bruno',
      'Tabacaria Ponto',
    ]);
    expect(entries.flatMap((entry) => (entry.source !== 'partner' && entry.author.nickname === 'bruno' ? [entry.author.isAdmin] : []))).toEqual([true]);
    expect(entries.at(-1)).toEqual(partnerEntry);
    expect(entries[0]).toEqual(roomEntry);
    expect(entries[1]).toEqual(communityEntry);
    expect(await send('GET', reportPaths.list, issueMockSession())).toMatchObject({ status: 403, body: forbidden.body });
    expect(await send('GET', reportPaths.list, adminToken(), undefined, 'error')).toMatchObject({ status: 503, body: unavailable.body });
    resetMockDiaries('default', 'default', 'default', 'empty');
    expect(parseReports((await send('GET', reportPaths.list, adminToken())).body)).toEqual([]);
  });

  it('includes a member’s new report, once', async () => {
    resetMockDiaries('default', 'default', 'default', 'empty');
    const ana = issueMockSession();
    const reportUrl = `/diaries/${diaryEntry?.diary.id ?? ''}/messages/${cobaloMessage}/reports`;
    expect((await send('POST', reportUrl, ana)).status).toBe(204);
    expect((await send('POST', reportUrl, ana)).status).toBe(204);
    const [entry] = parseReports((await send('GET', reportPaths.list, adminToken())).body);
    expect(entry?.source === 'diary' && entry.reporters).toEqual(['aninha']);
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

  it('resolves a community message’s reports in the community’s store, removing it as the moderation does', async () => {
    const token = adminToken();
    expect((await send('POST', reportPaths.ignore(communityMessage), token)).status).toBe(204);
    expect(mockCommunityReportQueue()).toEqual([]);
    expect(mockCommunityRemovals()).toEqual([]);

    resetMockCommunity();
    expect((await send('POST', reportPaths.deleteMessage(communityMessage), token)).status).toBe(204);
    expect(mockCommunityRemovals()).toEqual([{ messageId: communityMessage, by: brunoId, reason: 'Removida em «Denúncias».' }]);
    expect(mockCommunityReportQueue()).toEqual([]);

    resetMockCommunity();
    resetMockDiaries();
    const suspension = { duration: '7d', reason: 'Venda de clones.', deleteMessage: true };
    expect((await send('POST', reportPaths.suspend(communityMessage), token, suspension)).status).toBe(204);
    expect(mockCommunityRemovals()).toEqual([{ messageId: communityMessage, by: brunoId, reason: 'Venda de clones.' }]);
    expect(mockSuspensionOf(communityEntry?.author.accountId ?? '')).toEqual(suspension);

    resetMockCommunity();
    resetMockDiaries();
    expect((await send('POST', reportPaths.suspend(communityMessage), token, { ...suspension, deleteMessage: false })).status).toBe(204);
    expect(mockCommunityRemovals()).toEqual([]);
    expect(await send('POST', reportPaths.pause(communityMessage), token, { reason: 'Spam.' })).toMatchObject({ status: 404, body: notFound.body });
  });

  it('leaves out the seeded discussion and partner reports in the empty queue', async () => {
    resetMockDiaries('default', 'default', 'default', 'empty');
    expect(parseReports((await send('GET', reportPaths.list, adminToken())).body)).toEqual([]);
    expect(mockDiscussionReportQueue(false)).toEqual([]);
    expect(mockPartnerReportQueue(false)).toEqual([]);
    expect(mockRoomReportQueue(false)).toEqual([]);
    expect(mockCommunityReportQueue(false)).toEqual([]);
  });

  it('ignores, deletes and suspends a room message in the rooms’ store', async () => {
    const token = adminToken();
    const roomId = roomEntry?.room.id ?? '';
    const inRoom = () => mockRoomMessages(roomId).some((message) => message.id === roomMessage);

    expect((await send('POST', reportPaths.ignore(roomMessage), token)).status).toBe(204);
    expect(mockRoomReportQueue()).toEqual([]);
    expect(inRoom()).toBe(true);
    expect(await send('POST', reportPaths.pause(roomMessage), token, { reason: 'x' })).toMatchObject({ status: 404, body: notFound.body });

    resetMockRooms();
    expect(await send('POST', reportPaths.pause(roomMessage), token, { reason: 'x' })).toMatchObject({ status: 404, body: notFound.body });
    expect((await send('POST', reportPaths.deleteMessage(roomMessage), token)).status).toBe(204);
    expect(inRoom()).toBe(false);

    resetMockRooms();
    resetMockDiaries();
    const suspension = { duration: '7d', reason: 'Spam na sala.', deleteMessage: true };
    expect((await send('POST', reportPaths.suspend(roomMessage), token, suspension)).status).toBe(204);
    expect(mockSuspensionOf(roomEntry?.author.accountId ?? '')).toEqual(suspension);
    expect(inRoom()).toBe(false);
  });

  it('ignores and pauses a reported partner space in the partners’ store', async () => {
    const token = adminToken();
    expect((await send('POST', reportPaths.ignore(tabacaria), token)).status).toBe(204);
    expect(mockPartnerReportQueue()).toEqual([]);
    expect(mockPartnerAudit()).toEqual([]);
    expect(await send('POST', reportPaths.ignore(tabacaria), token)).toMatchObject({ status: 404, body: notFound.body });

    resetMockPartners();
    expect((await send('POST', reportPaths.pause(tabacaria), token, { reason: 'Cupom e links quebrados.' })).status).toBe(204);
    expect(mockPartnerReportQueue()).toEqual([]);
    expect(mockPartnerAudit()).toEqual([{ action: 'partner_paused', partnerId: tabacaria, by: 'bruno', reason: 'Cupom e links quebrados.' }]);
    expect(await send('POST', reportPaths.pause(tabacaria), token, { reason: 'De novo.' })).toMatchObject({ status: 404, body: notFound.body });
  });

  it('refuses the message actions on a partner space, and «pause» on a message', async () => {
    const token = adminToken();
    expect(await send('POST', reportPaths.deleteMessage(tabacaria), token)).toMatchObject({ status: 404, body: notFound.body });
    expect(
      await send('POST', reportPaths.suspend(tabacaria), token, { duration: '7d', reason: 'x', deleteMessage: false }),
    ).toMatchObject({ status: 404, body: notFound.body });
    expect(await send('POST', reportPaths.pause(cobaloMessage), token, { reason: 'x' })).toMatchObject({ status: 404, body: notFound.body });
    for (const body of [{ reason: ' ' }, { reason: 'a\nb' }, { reason: 'x', paused: true }, undefined]) {
      expect(await send('POST', reportPaths.pause(tabacaria), token, body)).toMatchObject({ status: 400, body: invalidInput.body });
    }
    expect(mockPartnerReportQueue().map((item) => item.partner.id)).toEqual([tabacaria]);
  });

  it('lists a member’s new partner report beside the seeded ones, and a paused space leaves the members’ reach', async () => {
    const token = adminToken();
    const ana = issueMockSession();
    const partners = partnersHandlers({ partners: 'default' });
    const reportOn = async (id: string) => {
      const response = await getResponse(
        partners,
        new Request(new URL(`/partners/${id}/reports`, window.location.origin), {
          method: 'POST',
          headers: { Authorization: `Bearer ${ana}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: 'Cupom não funciona.' }),
        }),
      );
      return response?.status;
    };

    expect(await reportOn(tabacaria)).toBe(204);
    const [entry] = parseReports((await send('GET', reportPaths.list, token)).body).filter((item) => reportId(item) === tabacaria);
    expect(entry?.source === 'partner' && entry.reports.map((item) => item.reporter)).toEqual(['zion', 'aninha', 'aninha']);
    expect((await send('POST', reportPaths.pause(tabacaria), token, { reason: 'Primeira pausa.' })).status).toBe(204);
    expect(await reportOn(tabacaria)).toBe(404);
    expect(mockPartnerAudit()).toHaveLength(1);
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
