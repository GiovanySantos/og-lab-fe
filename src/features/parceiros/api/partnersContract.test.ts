import { describe, expect, it } from 'vitest';

import couponsDefault from '../../../../contracts/partners/v1/coupons.default.json';
import forbidden from '../../../../contracts/partners/v1/forbidden.json';
import invalidInput from '../../../../contracts/partners/v1/invalid-input.json';
import mineDefault from '../../../../contracts/partners/v1/mine.default.json';
import mineNone from '../../../../contracts/partners/v1/mine.none.json';
import nicknameRequired from '../../../../contracts/partners/v1/nickname-required.json';
import notFound from '../../../../contracts/partners/v1/not-found.json';
import notPending from '../../../../contracts/partners/v1/not-pending.json';
import nothingToSubmit from '../../../../contracts/partners/v1/nothing-to-submit.json';
import overviewDefault from '../../../../contracts/partners/v1/overview.default.json';
import overviewEmpty from '../../../../contracts/partners/v1/overview.empty.json';
import ownSpaceCreated from '../../../../contracts/partners/v1/own-space.created.json';
import ownSpaceDefault from '../../../../contracts/partners/v1/own-space.default.json';
import partnerDefault from '../../../../contracts/partners/v1/partner.default.json';
import partnersDefault from '../../../../contracts/partners/v1/partners.default.json';
import partnersEmpty from '../../../../contracts/partners/v1/partners.empty.json';
import rateLimited from '../../../../contracts/partners/v1/rate-limited.json';
import reviewDefault from '../../../../contracts/partners/v1/review.default.json';
import reviewsDefault from '../../../../contracts/partners/v1/reviews.default.json';
import reviewsEmpty from '../../../../contracts/partners/v1/reviews.empty.json';
import spaceExists from '../../../../contracts/partners/v1/space-exists.json';
import stale from '../../../../contracts/partners/v1/stale.json';
import unavailable from '../../../../contracts/partners/v1/unavailable.json';
import { HttpError } from '../../../lib/httpErrors';
import { partnerPaths } from './partnerPaths';
import {
  PartnersContractError,
  bestCouponOf,
  contentInput,
  couponCodeError,
  couponMessages,
  couponPercentError,
  isPartnerRefusal,
  linkUrlError,
  linkUrlMessage,
  parseCoupon,
  parseCouponListing,
  parseCouponPage,
  parseMySpaces,
  parseNoContent,
  parseOverviewBody,
  parseOwnSpace,
  parseOwnSpaceBody,
  parsePartner,
  parsePartnerBody,
  parsePartnerContent,
  parsePartnerPage,
  parsePartnerSummary,
  parseReview,
  parseReviewBody,
  parseReviewItem,
  parseReviewQueue,
  partnerFailureMessage,
  partnerFailureTexts,
  partnerRefusals,
  partnerTextError,
  partnerTextMessages,
} from './partnersContract';

const plainContent = ownSpaceDefault.body.space.draft;
const content = partnerDefault.body.partner;

const httpError = (fixture: { status: number; body: { error: string } }) => new HttpError(fixture.status, fixture.body.error);

describe('the partners contract validator', () => {
  it('reads every success fixture', () => {
    const overview = parseOverviewBody(overviewDefault.body);
    expect(overview.sections.map((section) => section.id)).toEqual(['oficiais', 'empreendedores', 'criadores']);
    expect(overview.sections[0]?.partners[0]).toMatchObject({ name: 'Growbox Sul', bestCoupon: { percent: 15, code: 'TENDA15' } });
    expect(overview.coupons[0]?.partner.name).toBe('Growbox Sul');
    expect(parseOverviewBody(overviewEmpty.body)).toMatchObject({ couponCount: 0, coupons: [] });

    const list = parsePartnerPage(partnersDefault.body);
    expect(list.partners.find((item) => item.name === 'Vidro Fino')?.bestCoupon).toBeNull();
    expect(list.nextCursor).not.toBeNull();
    expect(parsePartnerPage(partnersEmpty.body)).toEqual({ partners: [], nextCursor: null });
    expect(parseCouponPage(couponsDefault.body).coupons).toHaveLength(4);

    const partner = parsePartnerBody(partnerDefault.body);
    expect(partner).toMatchObject({ imageUrl: null, can: { report: true, edit: false, moderate: false } });
    expect(partner.products.map((product) => product.photoUrl)).toEqual(Array.from({ length: 6 }, () => null));
    expect(partner.links.map((link) => link.label)).toEqual(['Site', 'Instagram', 'WhatsApp']);

    const mine = parseMySpaces(mineDefault.body);
    expect(mine.spaces[0]).toMatchObject({ reviewState: 'pending', refusalReason: null });
    expect(mine.canCreateIn).toEqual([]);
    expect(parseMySpaces(mineNone.body)).toEqual({ spaces: [], canCreateIn: [{ id: 'empreendedores', name: 'Empreendedores' }] });
    expect(parseOwnSpaceBody(ownSpaceCreated.body)).toMatchObject({ published: null, reviewState: 'editing', submittedAt: null });
    expect(parseOwnSpaceBody(ownSpaceDefault.body).draft.coupons).toHaveLength(2);

    const queue = parseReviewQueue(reviewsDefault.body);
    expect(queue.counts).toEqual({ pending: 4, paused: 1, all: 28 });
    expect(queue.reviews.every((item) => item.changes !== null)).toBe(true);
    expect(parseReviewQueue(reviewsEmpty.body).reviews).toEqual([]);

    const review = parseReviewBody(reviewDefault.body);
    expect(review.changes).toEqual({ isNew: false, profile: false, links: false, coupons: { added: 1, changed: 0, removed: 0 }, products: { added: 2, changed: 0, removed: 0 } });
    expect(review.proposed?.products).toHaveLength(6);
    expect(parseNoContent(null)).toBeNull();
  });

  const coupon = content.coupons[1];
  const summary = partnersDefault.body.partners[0];
  const creator = parseOverviewBody(overviewDefault.body).sections.flatMap((section) => section.partners).find((partner) => partner.lastMessage !== null);
  const listing = couponsDefault.body.coupons[0];
  const space = ownSpaceDefault.body.space;
  const item = reviewsDefault.body.reviews[0];
  const review = reviewDefault.body.review;

  it.each([
    ['an extra key', { ...coupon, active: true }],
    ['a zero percent', { ...coupon, percent: 0 }],
    ['a fractional percent', { ...coupon, percent: 12.5 }],
    ['a percent over 100', { ...coupon, percent: 101 }],
    ['a lower-case code', { ...coupon, code: 'tenda15' }],
    ['a short code', { ...coupon, code: 'AB' }],
    ['an empty scope', { ...coupon, scope: '' }],
    ['a date with a time', { ...coupon, validUntil: '2026-12-31T00:00:00Z' }],
    ['a date that does not exist', { ...coupon, validUntil: '2026-02-30' }],
  ])('refuses a coupon with %s', (_case, value) => {
    expect(() => parseCoupon(value)).toThrow(PartnersContractError);
  });

  it.each([
    ['an extra key', { ...plainContent, price: 10 }],
    ['an empty name', { ...plainContent, name: '' }],
    ['a numeric location', { ...plainContent, location: 0 }],
    ['an image', { ...plainContent, imageUrl: 'https://cdn.example/logo.png' }],
    ['tags that are not a list', { ...plainContent, tags: 'Iluminação' }],
    ['an empty tag', { ...plainContent, tags: [''] }],
    ['a link over http', { ...plainContent, links: [{ label: 'Site', url: 'http://growboxsul.example' }] }],
    ['a link that is not a URL', { ...plainContent, links: [{ label: 'Site', url: 'https://' }] }],
    ['a long link', { ...plainContent, links: [{ label: 'Site', url: `https://a.example/${'a'.repeat(300)}` }] }],
    ['a link without a label', { ...plainContent, links: [{ url: 'https://growboxsul.example' }] }],
    ['a product with a photo', { ...plainContent, products: [{ ...content.products[0], photoUrl: 'https://cdn.example/p.png' }] }],
    ['a product with a price', { ...plainContent, products: [{ ...content.products[0], price: 10 }] }],
    ['a product without a name', { ...plainContent, products: [{ ...content.products[0], name: '' }] }],
  ])('refuses a space content with %s', (_case, value) => {
    expect(() => parsePartnerContent(value)).toThrow(PartnersContractError);
  });

  it.each([
    ['an extra key', { ...content, views: 3 }],
    ['a date that is not an instant', { ...content, publishedAt: 'ontem' }],
    ['an unknown section', { ...content, section: { id: 'lojas', name: 'Lojas' } }],
    ['abilities without one', { ...content, can: { report: true, edit: false } }],
    ['a string ability', { ...content, can: { ...content.can, edit: 'no' } }],
  ])('refuses a partner with %s', (_case, value) => {
    expect(() => parsePartner(value)).toThrow(PartnersContractError);
  });

  it.each([
    ['an extra key', () => parsePartnerSummary({ ...summary, tags: [] })],
    ['an image', () => parsePartnerSummary({ ...summary, imageUrl: 'https://cdn.example/a.png' })],
    ['a best coupon without its code', () => parsePartnerSummary({ ...summary, bestCoupon: { percent: 8 } })],
    ['a best coupon with a bad code', () => parsePartnerSummary({ ...summary, bestCoupon: { percent: 8, code: 'luz og' } })],
    ['a last message outside the creators', () => parsePartnerSummary({ ...summary, lastMessage: { text: 'Oi', createdAt: '2026-12-15T19:55:00.000Z' } })],
    ['a last message without its date', () => parsePartnerSummary({ ...creator, lastMessage: { text: 'Oi' } })],
    ['a last message whose text is not a string', () => parsePartnerSummary({ ...creator, lastMessage: { text: 3, createdAt: '2026-12-15T19:55:00.000Z' } })],
    ['a last message whose date is not an instant', () => parsePartnerSummary({ ...creator, lastMessage: { text: 'Oi', createdAt: 'ontem' } })],
    ['a listing without its partner', () => parseCouponListing({ ...coupon })],
    ['a listing whose partner has more keys', () => parseCouponListing({ ...listing, partner: { ...listing?.partner, headline: '' } })],
  ])('refuses a summary or listing with %s', (_case, read) => {
    expect(read).toThrow(PartnersContractError);
  });

  it.each([
    ['an extra key', { ...space, owner: { nickname: 'growboxsul' } }],
    ['an unknown state', { ...space, reviewState: 'draft' }],
    ['a pending space never sent', { ...space, submittedAt: null }],
    ['an update that is not an instant', { ...space, updatedAt: 'agora' }],
    ['a refusal reason when not refused', { ...space, refusalReason: 'Sem fotos.' }],
    ['a refused space without a reason', { ...space, reviewState: 'refused', refusalReason: null }],
    ['a pause without a reason', { ...space, paused: true }],
    ['a pause reason when not paused', { ...space, pauseReason: 'Links fora do ar.' }],
    ['a draft that is not content', { ...space, draft: null }],
  ])('refuses an own space with %s', (_case, value) => {
    expect(() => parseOwnSpace(value)).toThrow(PartnersContractError);
  });

  it('takes a refused and paused space, and a new one', () => {
    const refused = parseOwnSpace({ ...space, reviewState: 'refused', refusalReason: 'Faltou o escopo do cupom.', paused: true, pauseReason: 'Revisão.' });
    expect(refused).toMatchObject({ refusalReason: 'Faltou o escopo do cupom.', pauseReason: 'Revisão.' });
    expect(parseOwnSpace({ ...space, published: null, reviewState: 'editing', submittedAt: null }).published).toBeNull();
  });

  it.each([
    ['an extra key', { ...item, proposed: null }],
    ['an empty name', { ...item, name: '' }],
    ['an owner with a name', { ...item, owner: { nickname: 'growboxsul', name: 'Growbox' } }],
    ['no changes while pending', { ...item, changes: null }],
    ['changes when approved', { ...item, reviewState: 'approved' }],
    ['changes with a string flag', { ...item, changes: { ...item?.changes, isNew: 'no' } }],
    ['changes with a negative count', { ...item, changes: { ...item?.changes, coupons: { added: -1, changed: 0, removed: 0 } } }],
    ['changes without one key', { ...item, changes: { isNew: false, profile: false, links: false, coupons: item?.changes.coupons } }],
  ])('refuses a review item with %s', (_case, value) => {
    expect(() => parseReviewItem(value)).toThrow(PartnersContractError);
  });

  it('takes a paused, approved review item without changes', () => {
    expect(parseReviewItem({ ...item, reviewState: 'approved', paused: true, changes: null }).changes).toBeNull();
  });

  it.each([
    ['no proposal while pending', { ...review, proposed: null }],
    ['a proposal when refused', { ...review, reviewState: 'refused', changes: null }],
    ['a pause without a reason', { ...review, paused: true }],
  ])('refuses a review with %s', (_case, value) => {
    expect(() => parseReview(value)).toThrow(PartnersContractError);
  });

  it('takes a refused review without a proposal', () => {
    expect(parseReview({ ...review, reviewState: 'refused', proposed: null, changes: null, published: null }).proposed).toBeNull();
  });

  const queue = reviewsDefault.body;

  it.each([
    ['an overview with a fractional count', () => parseOverviewBody({ ...overviewDefault.body, couponCount: 1.5 })],
    ['an overview section without its count', () => parseOverviewBody({ ...overviewEmpty.body, sections: [{ id: 'oficiais', name: 'Parceiros OG Lab', partners: [] }] })],
    ['a list without its cursor', () => parsePartnerPage({ partners: [] })],
    ['a list that is not a list', () => parsePartnerPage({ partners: {}, nextCursor: null })],
    ['coupons with an empty cursor', () => parseCouponPage({ coupons: [], nextCursor: '' })],
    ['a partner body with more keys', () => parsePartnerBody({ partner: content, extra: 1 })],
    ['a mine body without the sections', () => parseMySpaces({ spaces: [] })],
    ['a space body without its key', () => parseOwnSpaceBody({})],
    ['a queue without counts', () => parseReviewQueue({ reviews: [], nextCursor: null })],
    ['a queue with a string count', () => parseReviewQueue({ ...queue, counts: { ...queue.counts, all: '28' } })],
    ['a review body without its key', () => parseReviewBody({ space: review })],
    ['a 204 with a body', () => parseNoContent({})],
  ])('refuses %s', (_case, read) => {
    expect(read).toThrow(PartnersContractError);
  });

  it('tells the refusals apart by the fixtures’ exact strings', () => {
    const pairs = [
      [partnerRefusals.notFound, notFound],
      [partnerRefusals.forbidden, forbidden],
      [partnerRefusals.stale, stale],
      [partnerRefusals.nicknameRequired, nicknameRequired],
      [partnerRefusals.spaceExists, spaceExists],
      [partnerRefusals.nothingToSubmit, nothingToSubmit],
      [partnerRefusals.notPending, notPending],
    ] as const;

    for (const [refusal, fixture] of pairs) {
      expect(refusal).toEqual({ status: fixture.status, error: fixture.body.error });
    }
    expect(isPartnerRefusal(httpError(stale), 'stale')).toBe(true);
    expect(isPartnerRefusal(httpError(stale), 'notPending')).toBe(false);
  });

  it('turns every failure into its pt-BR text, never the server’s', () => {
    expect(partnerFailureMessage(httpError(notFound))).toBe(partnerFailureTexts.notFound);
    expect(partnerFailureMessage(httpError(forbidden))).toBe(partnerFailureTexts.forbidden);
    expect(partnerFailureMessage(httpError(stale))).toBe(partnerFailureTexts.stale);
    expect(partnerFailureMessage(httpError(nicknameRequired))).toBe(partnerFailureTexts.nicknameRequired);
    expect(partnerFailureMessage(httpError(spaceExists))).toBe(partnerFailureTexts.spaceExists);
    expect(partnerFailureMessage(httpError(nothingToSubmit))).toBe(partnerFailureTexts.nothingToSubmit);
    expect(partnerFailureMessage(httpError(notPending))).toBe(partnerFailureTexts.notPending);
    expect(partnerFailureMessage(httpError(invalidInput))).toBe(partnerFailureTexts.invalidInput);
    expect(partnerFailureMessage(httpError(rateLimited))).toBe(partnerFailureTexts.rateLimited);
    expect(partnerFailureMessage(httpError(unavailable))).toBe(partnerFailureTexts.unavailable);
    expect(partnerFailureMessage(new Error('offline'))).toBe(partnerFailureTexts.unavailable);
  });
});

describe('the partner helpers', () => {
  it('builds the paths of every route', () => {
    const id = '7a1c0e2f-3b4d-4e5f-8a6b-0c1d2e3f4a01';
    expect(partnerPaths.partner(id)).toBe(`/partners/${id}`);
    expect(partnerPaths.reports(id)).toBe(`/partners/${id}/reports`);
    expect(partnerPaths.ownSpace(id)).toBe(`/partners/mine/${id}`);
    expect(partnerPaths.submission(id)).toBe(`/partners/mine/${id}/submission`);
    expect(partnerPaths.draft(id)).toBe(`/partners/mine/${id}/draft`);
    expect(partnerPaths.review(id)).toBe(`/partners/reviews/${id}`);
    expect(partnerPaths.decision(id)).toBe(`/partners/reviews/${id}/decision`);
    expect(partnerPaths.pause(id)).toBe(`/partners/reviews/${id}/pause`);
  });

  it('sends the draft without the image and the photos', () => {
    const input = contentInput(parsePartnerContent(plainContent));
    expect(input).not.toHaveProperty('imageUrl');
    expect(input.products[0]).toEqual({ id: plainContent.products[0]?.id, name: 'Tenda 80×80', description: 'Com janela lateral e piso impermeável.', url: null });
    expect(input.coupons).toEqual(plainContent.coupons);
  });

  it('picks the best unexpired coupon, the first on a tie', () => {
    const coupons = [
      { id: 'a', percent: 10, code: 'PRIMEIRO10', scope: 'Tudo', validUntil: null },
      { id: 'b', percent: 20, code: 'VENCIDO20', scope: 'Tudo', validUntil: '2026-12-01' },
      { id: 'c', percent: 10, code: 'SEGUNDO10', scope: 'Tudo', validUntil: '2026-12-17' },
    ];
    expect(bestCouponOf(coupons, '2026-12-17')).toEqual({ percent: 10, code: 'PRIMEIRO10' });
    expect(bestCouponOf(coupons, '2026-11-30')).toEqual({ percent: 20, code: 'VENCIDO20' });
    expect(bestCouponOf([], '2026-12-17')).toBeNull();
  });

  it('checks the texts of a space', () => {
    expect(partnerTextError('name', ' ')).toBe(partnerTextMessages.empty);
    expect(partnerTextError('name', 'G')).toBe(partnerTextMessages.short(2));
    expect(partnerTextError('name', 'Growbox Sul')).toBeUndefined();
    expect(partnerTextError('headline', 'a'.repeat(81))).toBe(partnerTextMessages.long(80));
    expect(partnerTextError('location', '')).toBeUndefined();
    expect(partnerTextError('description', 'Primeira linha.\nSegunda linha.')).toBeUndefined();
    expect(partnerTextError('name', 'Growbox\nSul')).toBe(partnerTextMessages.character);
    expect(partnerTextError('reason', 'spam\u200b')).toBe(partnerTextMessages.character);
  });

  it('checks a coupon and a link', () => {
    expect(couponCodeError(' TENDA15 ')).toBeUndefined();
    expect(couponCodeError('tenda15')).toBe(couponMessages.code);
    expect(couponCodeError('TENDA15', ['OGLAB10', 'TENDA15'])).toBe(couponMessages.repeated);
    expect(couponPercentError(15)).toBeUndefined();
    expect(couponPercentError(0)).toBe(couponMessages.percent);
    expect(linkUrlError('https://growboxsul.example')).toBeUndefined();
    expect(linkUrlError('growboxsul.example')).toBe(linkUrlMessage);
  });
});
