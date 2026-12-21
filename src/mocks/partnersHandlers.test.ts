import { getResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import unauthorized from '../../contracts/auth/v1/unauthorized.json';
import forbidden from '../../contracts/partners/v1/forbidden.json';
import invalidInput from '../../contracts/partners/v1/invalid-input.json';
import nicknameRequired from '../../contracts/partners/v1/nickname-required.json';
import notFound from '../../contracts/partners/v1/not-found.json';
import notPending from '../../contracts/partners/v1/not-pending.json';
import nothingToSubmit from '../../contracts/partners/v1/nothing-to-submit.json';
import ownSpaceCreated from '../../contracts/partners/v1/own-space.created.json';
import partnerDefault from '../../contracts/partners/v1/partner.default.json';
import rateLimited from '../../contracts/partners/v1/rate-limited.json';
import spaceExists from '../../contracts/partners/v1/space-exists.json';
import stale from '../../contracts/partners/v1/stale.json';
import unavailable from '../../contracts/partners/v1/unavailable.json';
import { partnerPaths } from '../features/parceiros/api/partnerPaths';
import {
  type OwnSpace,
  contentInput,
  parseCouponPage,
  parseMySpaces,
  parseOverviewBody,
  parseOwnSpaceBody,
  parsePartnerBody,
  parsePartnerPage,
  parseReviewBody,
  parseReviewQueue,
} from '../features/parceiros/api/partnersContract';
import { addOverride } from './accessStore';
import { anaId, brunoId, findMockAccount } from './mockDirectory';
import {
  type PartnerWriteScenario,
  type PartnersScenario,
  mockPartnerAudit,
  mockPartnerReport,
  partnersHandlers,
  readPartnerWriteScenario,
  readPartnersScenario,
  resetMockPartners,
} from './partnersHandlers';
import { resetMockProfiles } from './profileHandlers';
import { issueMockSession } from './sessionHandlers';

const growboxId = partnerDefault.body.partner.id;
const missing = '00000000-0000-4000-8000-00000000ffff';

function adminToken(): string {
  const bruno = findMockAccount(brunoId);
  if (bruno !== undefined) {
    bruno.mustChangePassword = false;
  }
  return issueMockSession(brunoId);
}

/** Ana with `moderate` on Parceiros, as the Moderador function would give her. */
function moderatorToken(): string {
  addOverride(brunoId, anaId, { targetId: 'parceiros', action: 'moderate', effect: 'allow', reason: 'Teste.', expiresAt: null });
  return issueMockSession(anaId);
}

/** Ana as the owner of Growbox Sul, with «Parceiro OG Lab». */
function ownerToken(): string {
  resetMockPartners('owner');
  return issueMockSession(anaId);
}

function request(method: string, path: string, token: string | null, body?: unknown, crossSite = false): Request {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token !== null) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (crossSite) {
    headers['Sec-Fetch-Site'] = 'cross-site';
  }
  return new Request(new URL(path, window.location.origin), {
    method,
    headers,
    body: body === undefined ? null : typeof body === 'string' ? body : JSON.stringify(body),
  });
}

async function send(sent: Request, scenarios: { partners?: PartnersScenario; writes?: PartnerWriteScenario; session?: 'expired' } = {}) {
  const response = await getResponse(partnersHandlers({ partners: 'default', ...scenarios }), sent);
  if (response === undefined) {
    throw new Error(`No handler answered ${sent.method} ${sent.url}`);
  }
  const body: unknown = response.status === 204 ? null : await response.json();
  return { status: response.status, body, headers: response.headers };
}

const refusedWith = (fixture: { status: number; body: unknown }) => ({ status: fixture.status, body: fixture.body });
const answer = async (sent: Request, scenarios: Parameters<typeof send>[1] = {}) => {
  const { status, body } = await send(sent, scenarios);
  return { status, body };
};

async function mine(token: string): Promise<OwnSpace> {
  const space = parseMySpaces((await send(request('GET', partnerPaths.mine, token))).body).spaces[0];
  if (space === undefined) {
    throw new Error('No space');
  }
  return space;
}

describe('the partners mock against contracts/partners/v1', () => {
  it('reads the scenarios from the query, falling back to the default', () => {
    expect(readPartnersScenario('owner')).toBe('owner');
    expect(readPartnersScenario('x')).toBe('default');
    expect(readPartnerWriteScenario('stale')).toBe('stale');
    expect(readPartnerWriteScenario(null)).toBe('default');
  });

  it('gives the overview of the three sections and the best coupons', async () => {
    const { body, headers } = await send(request('GET', partnerPaths.overview, issueMockSession()));
    const overview = parseOverviewBody(body);

    expect(headers.get('Cache-Control')).toBe('no-store');
    expect(overview.sections.map((section) => [section.id, section.partnerCount])).toEqual([
      ['oficiais', 6],
      ['empreendedores', 13],
      ['criadores', 8],
    ]);
    expect(overview.sections.every((section) => section.partners.length === 4)).toBe(true);
    expect(overview.coupons.map((coupon) => coupon.percent)).toEqual([...overview.coupons.map((coupon) => coupon.percent)].sort((a, b) => b - a));
    expect(overview.couponCount).toBeGreaterThan(4);

    resetMockPartners('empty');
    const empty = parseOverviewBody((await send(request('GET', partnerPaths.overview, issueMockSession()))).body);
    expect(empty).toMatchObject({ couponCount: 0, coupons: [] });
    expect(empty.sections.map((section) => section.partnerCount)).toEqual([0, 0, 0]);
  });

  it('lists, searches and pages the partners by name', async () => {
    const token = issueMockSession();
    const first = parsePartnerPage((await send(request('GET', partnerPaths.list, token))).body);

    expect(first.partners).toHaveLength(20);
    expect(first.nextCursor).toBe('p20');
    const next = parsePartnerPage((await send(request('GET', `${partnerPaths.list}?cursor=p20`, token))).body);
    expect(next.partners).toHaveLength(7);
    expect(next.nextCursor).toBeNull();

    const names = [...first.partners, ...next.partners].map((partner) => partner.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' })));
    expect(names).not.toContain('Vidro Fino');

    const section = parsePartnerPage((await send(request('GET', `${partnerPaths.list}?section=criadores`, token))).body);
    expect(section.partners.every((partner) => partner.section.id === 'criadores')).toBe(true);
    const found = parsePartnerPage((await send(request('GET', `${partnerPaths.list}?q=lampada`, token))).body);
    expect(found.partners.map((partner) => partner.name)).toEqual(['Lâmpada Certa']);

    expect(await answer(request('GET', `${partnerPaths.list}?section=lojas`, token))).toEqual(refusedWith(invalidInput));
    expect(await answer(request('GET', `${partnerPaths.list}?q=${'a'.repeat(81)}`, token))).toEqual(refusedWith(invalidInput));
    expect(await answer(request('GET', `${partnerPaths.list}?q=a&q=b`, token))).toEqual(refusedWith(invalidInput));
    expect(await answer(request('GET', `${partnerPaths.list}?cursor=zz`, token))).toEqual(refusedWith(invalidInput));
    expect(await answer(request('GET', `${partnerPaths.list}?order=name`, token))).toEqual(refusedWith(invalidInput));
  });

  it('lists the coupons, highest first, by section', async () => {
    const token = issueMockSession();
    const coupons = parseCouponPage((await send(request('GET', partnerPaths.coupons, token))).body);

    expect(coupons.coupons[0]?.percent).toBe(15);
    const oficiais = parseCouponPage((await send(request('GET', `${partnerPaths.coupons}?section=oficiais`, token))).body);
    expect(oficiais.coupons.every((coupon) => coupon.partner.section.id === 'oficiais')).toBe(true);
    expect(await answer(request('GET', `${partnerPaths.coupons}?q=a`, token))).toEqual(refusedWith(invalidInput));
  });

  it('hides the sections and partners the reader may not view', async () => {
    addOverride(brunoId, anaId, { targetId: 'parceiros.criadores', action: 'view', effect: 'deny', reason: 'Teste.', expiresAt: null });
    const token = issueMockSession();
    const overview = parseOverviewBody((await send(request('GET', partnerPaths.overview, token))).body);
    const creator = overview.sections.find((section) => section.id === 'empreendedores')?.partners[0]?.id ?? '';

    expect(overview.sections.map((section) => section.id)).toEqual(['oficiais', 'empreendedores']);
    expect(await answer(request('GET', `${partnerPaths.list}?section=criadores`, token))).toEqual(refusedWith(notFound));
    expect(await answer(request('GET', `${partnerPaths.coupons}?section=criadores`, token))).toEqual(refusedWith(notFound));
    expect((await send(request('GET', partnerPaths.partner(creator), token))).status).toBe(200);

    const page = parsePartnerPage((await send(request('GET', `${partnerPaths.list}?q=canal`, adminToken()))).body);
    expect(await answer(request('GET', partnerPaths.partner(page.partners[0]?.id ?? ''), token))).toEqual(refusedWith(notFound));
  });

  it('reads a partner without its expired coupons, and never a paused one', async () => {
    const token = issueMockSession();
    const growbox = parsePartnerBody((await send(request('GET', partnerPaths.partner(growboxId), token))).body);

    expect(growbox).toMatchObject({ name: 'Growbox Sul', can: { report: true, edit: false, moderate: false } });
    expect(growbox.products.length).toBeGreaterThan(0);

    const all = parsePartnerPage((await send(request('GET', `${partnerPaths.list}?q=vidro`, adminToken()))).body);
    expect(all.partners).toEqual([]);
    expect(await answer(request('GET', partnerPaths.partner(missing), token))).toEqual(refusedWith(notFound));
    expect(await answer(request('GET', partnerPaths.partner('growbox'), token))).toEqual(refusedWith(invalidInput));
  });

  it('takes one report per reader and partner, never from the owner', async () => {
    const token = issueMockSession();
    const path = partnerPaths.reports(growboxId);

    expect((await send(request('POST', path, token, { text: 'O cupom OGLAB10 não funciona.' }))).status).toBe(204);
    expect((await send(request('POST', path, token, { text: 'De novo.' }))).status).toBe(204);
    expect(mockPartnerReport(anaId, growboxId)?.text).toBe('O cupom OGLAB10 não funciona.');
    expect(await answer(request('POST', path, token, { text: '' }))).toEqual(refusedWith(invalidInput));
    expect(await answer(request('POST', path, token, { text: 'a\nb' }))).toEqual(refusedWith(invalidInput));

    const owner = ownerToken();
    expect(await answer(request('POST', path, owner, { text: 'Meu próprio espaço.' }))).toEqual(refusedWith(forbidden));
  });

  it('lists the reader’s spaces and where they may create one', async () => {
    expect(parseMySpaces((await send(request('GET', partnerPaths.mine, issueMockSession()))).body)).toEqual({ spaces: [], canCreateIn: [] });

    const owner = ownerToken();
    const mineBody = parseMySpaces((await send(request('GET', partnerPaths.mine, owner))).body);
    expect(mineBody.spaces.map((space) => [space.id, space.reviewState])).toEqual([[growboxId, 'pending']]);
    expect(mineBody.canCreateIn).toEqual([]);

    const growbox = parsePartnerBody((await send(request('GET', partnerPaths.partner(growboxId), owner))).body);
    expect(growbox.can).toEqual({ report: false, edit: true, moderate: false });
  });

  it('creates a space, once per section, for a function holder', async () => {
    const draft = { section: 'criadores', content: contentInput(ownSpaceCreated.body.space.draft) };
    const token = issueMockSession();

    expect(await answer(request('POST', partnerPaths.mine, token, draft))).toEqual(refusedWith(forbidden));
    findMockAccount(anaId)?.roleIds.push('00000000-0000-4000-8000-000000000306');
    expect(parseMySpaces((await send(request('GET', partnerPaths.mine, token))).body).canCreateIn).toEqual([{ id: 'criadores', name: 'Criadores de conteúdo' }]);

    const created = await send(request('POST', partnerPaths.mine, token, draft));
    expect(created.status).toBe(201);
    expect(parseOwnSpaceBody(created.body)).toMatchObject({ published: null, reviewState: 'editing', draft: { name: 'Lupa Botânica' } });
    expect(await answer(request('POST', partnerPaths.mine, token, draft))).toEqual(refusedWith(spaceExists));
    expect(await answer(request('POST', partnerPaths.mine, token, { ...draft, section: 'lojas' }))).toEqual(refusedWith(invalidInput));
    expect(await answer(request('POST', partnerPaths.mine, token, { ...draft, content: { ...draft.content, imageUrl: null } }))).toEqual(refusedWith(invalidInput));
    expect(await answer(request('POST', partnerPaths.mine, token, '{'))).toEqual(refusedWith(invalidInput));
    expect(await answer(request('POST', partnerPaths.mine, token, { ...draft, content: { ...draft.content, description: 'a'.repeat(70_000) } }))).toEqual(refusedWith(invalidInput));
    resetMockProfiles('new');
    findMockAccount(anaId)?.roleIds.push('00000000-0000-4000-8000-000000000304');
    expect(await answer(request('POST', partnerPaths.mine, token, { ...draft, section: 'oficiais' }))).toEqual(refusedWith(nicknameRequired));
  });

  it.each([
    ['a short name', { name: 'G' }],
    ['a name with a line break', { name: 'Growbox\nSul' }],
    ['six tags', { tags: ['aa', 'bb', 'cc', 'dd', 'ee', 'ff'] }],
    ['a repeated tag', { tags: ['Iluminação', 'iluminacao'] }],
    ['a link over http', { links: [{ label: 'Site', url: 'http://growboxsul.example' }] }],
    ['seven links', { links: Array.from({ length: 7 }, (_item, index) => ({ label: `Link ${String(index + 1)}`, url: `https://growboxsul.example/${String(index)}` })) }],
    ['a repeated coupon code', { coupons: [{ id: null, percent: 5, code: 'DOBRO5', scope: 'Tudo', validUntil: null }, { id: null, percent: 6, code: 'DOBRO5', scope: 'Tudo', validUntil: null }] }],
    ['a coupon of 0%', { coupons: [{ id: null, percent: 0, code: 'ZERO0', scope: 'Tudo', validUntil: null }] }],
    ['a coupon with a bad date', { coupons: [{ id: null, percent: 5, code: 'DATA5', scope: 'Tudo', validUntil: '31/12/2026' }] }],
    ['a coupon id of another space', { coupons: [{ id: missing, percent: 5, code: 'OUTRO5', scope: 'Tudo', validUntil: null }] }],
    ['a product with a price', { products: [{ id: null, name: 'Tenda', description: '', url: null, price: 10 }] }],
    ['a product without a name', { products: [{ id: null, name: ' ', description: '', url: null }] }],
    ['a product without its link', { products: [{ id: null, name: 'Tenda', description: '' }] }],
    ['a product linked over http', { products: [{ id: null, name: 'Tenda', description: '', url: 'http://growboxsul.example/tenda' }] }],
  ])('refuses a save with %s', async (_case, change) => {
    const owner = ownerToken();
    const space = await mine(owner);

    expect(
      await answer(request('PUT', partnerPaths.ownSpace(growboxId), owner, { content: { ...contentInput(space.draft), ...change }, expectedUpdatedAt: space.updatedAt })),
    ).toEqual(refusedWith(invalidInput));
  });

  it('saves the draft, sends it, and drops it', async () => {
    const owner = ownerToken();
    const space = await mine(owner);
    const content = contentInput(space.draft);
    const edited = { ...content, headline: 'Tendas e kits completos, montados com você.', products: [...content.products, { id: null, name: 'Termohigrômetro', description: '', url: 'https://growboxsul.example/termo' }] };

    expect(await answer(request('PUT', partnerPaths.ownSpace(growboxId), owner, { content: edited, expectedUpdatedAt: '2026-01-01T00:00:00.000Z' }))).toEqual(refusedWith(stale));

    const saved = parseOwnSpaceBody((await send(request('PUT', partnerPaths.ownSpace(growboxId), owner, { content: edited, expectedUpdatedAt: space.updatedAt }))).body);
    expect(saved).toMatchObject({ reviewState: 'editing', draft: { headline: edited.headline } });
    expect(saved.draft.products.at(-1)?.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(saved.draft.products.at(-1)?.url).toBe('https://growboxsul.example/termo');
    expect(parseReviewQueue((await send(request('GET', partnerPaths.reviews, moderatorToken()))).body).reviews.some((item) => item.id === growboxId)).toBe(false);

    const sent = parseOwnSpaceBody((await send(request('POST', partnerPaths.submission(growboxId), owner, { expectedUpdatedAt: saved.updatedAt }))).body);
    expect(sent.reviewState).toBe('pending');
    expect(parseOwnSpaceBody((await send(request('POST', partnerPaths.submission(growboxId), owner, { expectedUpdatedAt: sent.updatedAt }))).body).updatedAt).toBe(sent.updatedAt);

    expect((await send(request('DELETE', partnerPaths.draft(growboxId), owner))).status).toBe(204);
    const dropped = await mine(owner);
    expect(dropped.reviewState).toBe('approved');
    expect(dropped.draft).toEqual(dropped.published);
    expect(await answer(request('POST', partnerPaths.submission(growboxId), owner, { expectedUpdatedAt: dropped.updatedAt }))).toEqual(refusedWith(nothingToSubmit));
    expect(await answer(request('POST', partnerPaths.submission(growboxId), owner, { expectedUpdatedAt: 'ontem' }))).toEqual(refusedWith(invalidInput));
  });

  it('keeps a creator’s space a room: no coupons and no products, and its newest message in the summary', async () => {
    findMockAccount(anaId)?.roleIds.push('00000000-0000-4000-8000-000000000306');
    const token = issueMockSession();
    const withCoupons = contentInput(partnerDefault.body.partner);

    expect(await answer(request('POST', partnerPaths.mine, token, { section: 'criadores', content: withCoupons }))).toEqual(refusedWith(invalidInput));
    const created = parseOwnSpaceBody((await send(request('POST', partnerPaths.mine, token, { section: 'criadores', content: contentInput(ownSpaceCreated.body.space.draft) }))).body);
    expect(
      await answer(request('PUT', partnerPaths.ownSpace(created.id), token, { content: { ...withCoupons, coupons: [] }, expectedUpdatedAt: created.updatedAt })),
    ).toEqual(refusedWith(invalidInput));

    const overview = parseOverviewBody((await send(request('GET', partnerPaths.overview, token))).body);
    const lastMessages = overview.sections.flatMap((section) => section.partners.map((partner) => [section.id, partner.lastMessage?.text ?? null]));
    expect(lastMessages.filter(([, text]) => text !== null)).toEqual([
      ['criadores', 'Uso um punhado para 5 litros, 24 horas com bomba de ar. Mostro no minuto 6 do episódio.'],
      ['criadores', 'Episódio novo amanhã às 20h.'],
    ]);
  });

  it('deletes a space never published when its draft is dropped', async () => {
    findMockAccount(anaId)?.roleIds.push('00000000-0000-4000-8000-000000000306');
    const token = issueMockSession();
    const created = parseOwnSpaceBody((await send(request('POST', partnerPaths.mine, token, { section: 'criadores', content: contentInput(ownSpaceCreated.body.space.draft) }))).body);

    expect((await send(request('DELETE', partnerPaths.draft(created.id), token))).status).toBe(204);
    expect(parseMySpaces((await send(request('GET', partnerPaths.mine, token))).body).spaces).toEqual([]);
  });

  it('refuses the owner’s writes on a space that is not theirs, or after losing the function', async () => {
    const token = issueMockSession();
    const space = (await mine(ownerToken()));

    expect(await answer(request('PUT', partnerPaths.ownSpace(missing), token, { content: contentInput(space.draft), expectedUpdatedAt: space.updatedAt }))).toEqual(refusedWith(notFound));
    expect(await answer(request('DELETE', partnerPaths.draft(missing), token))).toEqual(refusedWith(notFound));

    const account = findMockAccount(anaId);
    if (account !== undefined) {
      account.roleIds = account.roleIds.filter((id) => id !== '00000000-0000-4000-8000-000000000304');
    }
    expect(await answer(request('POST', partnerPaths.submission(growboxId), token, { expectedUpdatedAt: space.updatedAt }))).toEqual(refusedWith(forbidden));
  });

  it('gives the moderation its queue and each review, only to Moderador', async () => {
    expect(await answer(request('GET', partnerPaths.reviews, issueMockSession()))).toEqual(refusedWith(forbidden));

    const token = adminToken();
    const queue = parseReviewQueue((await send(request('GET', partnerPaths.reviews, token))).body);
    expect(queue.reviews.map((item) => item.name)).toEqual(['Marcenaria Raiz', '@canal.do.cultivo', 'Lâmpada Certa', 'Growbox Sul']);
    expect(queue.counts).toEqual({ pending: 4, paused: 1, all: 28 });
    expect(queue.reviews.find((item) => item.name === '@canal.do.cultivo')?.changes).toMatchObject({ links: true, profile: false });
    expect(queue.reviews.find((item) => item.name === 'Marcenaria Raiz')?.changes?.coupons).toEqual({ added: 0, changed: 1, removed: 0 });

    const paused = parseReviewQueue((await send(request('GET', `${partnerPaths.reviews}?filter=paused`, token))).body);
    expect(paused.reviews.map((item) => [item.name, item.changes])).toEqual([['Vidro Fino', null]]);
    const all = parseReviewQueue((await send(request('GET', `${partnerPaths.reviews}?filter=all`, token))).body);
    expect(all.reviews).toHaveLength(20);
    expect(all.nextCursor).toBe('p20');
    expect(await answer(request('GET', `${partnerPaths.reviews}?filter=new`, token))).toEqual(refusedWith(invalidInput));

    const review = parseReviewBody((await send(request('GET', partnerPaths.review(growboxId), moderatorToken()))).body);
    expect(review).toMatchObject({ owner: { nickname: 'growboxsul' }, reviewState: 'pending' });
    expect(review.changes?.products.added).toBe(2);
    expect(await answer(request('GET', partnerPaths.review(missing), token))).toEqual(refusedWith(notFound));
  });

  it('approves, refuses and pauses, with an audit row each', async () => {
    const token = moderatorToken();
    const read = async () => parseReviewBody((await send(request('GET', partnerPaths.review(growboxId), token))).body);
    const before = await read();
    const decide = (body: unknown) => answer(request('POST', partnerPaths.decision(growboxId), token, body));

    expect(await decide({ decision: 'approve', reason: 'Ok.', expectedUpdatedAt: before.updatedAt })).toEqual(refusedWith(invalidInput));
    expect(await decide({ decision: 'refuse', reason: null, expectedUpdatedAt: before.updatedAt })).toEqual(refusedWith(invalidInput));
    expect(await decide({ decision: 'approve', reason: null, expectedUpdatedAt: '2026-01-01T00:00:00.000Z' })).toEqual(refusedWith(stale));

    const approved = parseReviewBody((await decide({ decision: 'approve', reason: null, expectedUpdatedAt: before.updatedAt })).body);
    expect(approved).toMatchObject({ reviewState: 'approved', proposed: null, changes: null });
    expect(approved.published?.products).toHaveLength(6);
    expect(await decide({ decision: 'refuse', reason: 'Sem fotos.', expectedUpdatedAt: approved.updatedAt })).toEqual(refusedWith(notPending));
    expect(parsePartnerBody((await send(request('GET', partnerPaths.partner(growboxId), issueMockSession()))).body).products).toHaveLength(6);

    const lampada = parseReviewQueue((await send(request('GET', partnerPaths.reviews, token))).body).reviews.find((item) => item.name === 'Lâmpada Certa');
    const refused = parseReviewBody(
      (await send(request('POST', partnerPaths.decision(lampada?.id ?? ''), token, { decision: 'refuse', reason: 'Garantia sem prazo.', expectedUpdatedAt: lampada?.updatedAt }))).body,
    );
    expect(refused.reviewState).toBe('refused');

    const pause = (body: unknown) => send(request('PUT', partnerPaths.pause(growboxId), token, body));
    expect(await answer(request('PUT', partnerPaths.pause(growboxId), token, { paused: true, reason: null, expectedUpdatedAt: approved.updatedAt }))).toEqual(refusedWith(invalidInput));
    const paused = parseReviewBody((await pause({ paused: true, reason: 'Cupom vencido no site.', expectedUpdatedAt: approved.updatedAt })).body);
    expect(paused).toMatchObject({ paused: true, pauseReason: 'Cupom vencido no site.' });
    expect(await answer(request('GET', partnerPaths.partner(growboxId), issueMockSession()))).toEqual(refusedWith(notFound));
    const unpaused = parseReviewBody((await pause({ paused: false, reason: null, expectedUpdatedAt: paused.updatedAt })).body);
    expect(unpaused.paused).toBe(false);

    expect(mockPartnerAudit().map((row) => row.action)).toEqual(['partner_approved', 'partner_refused', 'partner_paused', 'partner_unpaused']);
  });

  it('answers every write scenario, the expired session and the error scenario', async () => {
    const token = issueMockSession();
    const report = () => request('POST', partnerPaths.reports(growboxId), token, { text: 'Link quebrado.' });

    expect(await answer(report(), { writes: 'forbidden' })).toEqual(refusedWith(forbidden));
    expect(await answer(request('POST', partnerPaths.reports(growboxId), token, { text: 'Link quebrado.' }, true))).toEqual(refusedWith(forbidden));
    expect(await answer(report(), { writes: 'error' })).toEqual(refusedWith(unavailable));
    expect((await send(report(), { writes: 'stale' })).status).toBe(204);

    const limited = await send(report(), { writes: 'rate-limited' });
    expect(limited.status).toBe(rateLimited.status);
    expect(limited.headers.get('Retry-After')).toBe('60');

    const owner = ownerToken();
    const space = await mine(owner);
    expect(await answer(request('PUT', partnerPaths.ownSpace(growboxId), owner, { content: contentInput(space.draft), expectedUpdatedAt: space.updatedAt }), { writes: 'stale' })).toEqual(refusedWith(stale));

    expect(await answer(request('GET', partnerPaths.overview, token), { session: 'expired' })).toEqual(refusedWith(unauthorized));
    expect(await answer(request('GET', partnerPaths.overview, null))).toEqual(refusedWith(unauthorized));
    expect(await answer(request('GET', partnerPaths.overview, token), { partners: 'error' })).toEqual(refusedWith(unavailable));
  });
});
