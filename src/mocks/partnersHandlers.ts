import { HttpResponse, http } from 'msw';

import reportsDefault from '../../contracts/diaries/v1/reports.default.json';
import couponsDefault from '../../contracts/partners/v1/coupons.default.json';
import forbidden from '../../contracts/partners/v1/forbidden.json';
import invalidInput from '../../contracts/partners/v1/invalid-input.json';
import nicknameRequired from '../../contracts/partners/v1/nickname-required.json';
import noContent from '../../contracts/partners/v1/no-content.json';
import notFound from '../../contracts/partners/v1/not-found.json';
import notPending from '../../contracts/partners/v1/not-pending.json';
import nothingToSubmit from '../../contracts/partners/v1/nothing-to-submit.json';
import overviewDefault from '../../contracts/partners/v1/overview.default.json';
import partnerDefault from '../../contracts/partners/v1/partner.default.json';
import rateLimited from '../../contracts/partners/v1/rate-limited.json';
import reviewDefault from '../../contracts/partners/v1/review.default.json';
import spaceExists from '../../contracts/partners/v1/space-exists.json';
import stale from '../../contracts/partners/v1/stale.json';
import unavailable from '../../contracts/partners/v1/unavailable.json';
import type { AccessAction } from '../features/access/accessContract';
import { type ReportedPartner, parseReports } from '../features/gestao/reports/reportsContract';
import { partnerPaths } from '../features/parceiros/api/partnerPaths';
import {
  type CouponListing,
  type OwnSpace,
  type Partner,
  type PartnerChanges,
  type PartnerContent,
  type PartnerCoupon,
  type PartnerLink,
  type PartnerProduct,
  type PartnerReview,
  type PartnerSection,
  type PartnerSectionId,
  type PartnerSummary,
  type ReviewItem,
  type ReviewState,
  bestCouponOf,
  partnerLimits,
  partnerSectionIds,
} from '../features/parceiros/api/partnersContract';
import { isRecord } from '../lib/json';
import { mockAccessCheck, refuseRequest } from './accessCheck';
import { decide } from './accessStore';
import { type MockAccount, anaId, findMockAccount } from './mockDirectory';
import { mockNicknameOf } from './profileHandlers';
import { lauraNickname, mockLastRoomMessage, resetMockRooms } from './roomStore';
import { type SessionScenario, bearerToken, fixtureResponse, mockAccountOf, noContentResponse } from './sessionHandlers';

/**
 * `default`: the fixtures' partners in the three sections, more to fill each list, four spaces
 * waiting for review and one paused; `owner`: as `default`, and Ana holds «Parceiro OG Lab» and
 * owns Growbox Sul, with its change waiting for review; `empty`: no space; `error`: every
 * partners route answers 503.
 */
export type PartnersScenario = 'default' | 'owner' | 'empty' | 'error';

/** Every write answers this: `default` lets them through; `stale` refuses only the writes that name `expectedUpdatedAt`. */
export type PartnerWriteScenario = 'default' | 'stale' | 'forbidden' | 'rate-limited' | 'error';

const partnersScenarios: readonly PartnersScenario[] = ['default', 'owner', 'empty', 'error'];
const writeScenarios: readonly PartnerWriteScenario[] = ['default', 'stale', 'forbidden', 'rate-limited', 'error'];

export function readPartnersScenario(value: string | null): PartnersScenario {
  return partnersScenarios.find((scenario) => scenario === value) ?? 'default';
}

export function readPartnerWriteScenario(value: string | null): PartnerWriteScenario {
  return writeScenarios.find((scenario) => scenario === value) ?? 'default';
}

/** «Parceiro OG Lab», the function that may own a space in `oficiais` (`contracts/access/v1/`). */
export const partnerRoleId = '00000000-0000-4000-8000-000000000304';

const sectionNames: Readonly<Record<PartnerSectionId, string>> = {
  oficiais: 'Parceiros OG Lab',
  empreendedores: 'Empreendedores',
  criadores: 'Criadores de conteúdo',
};

const sectionOf = (id: PartnerSectionId): PartnerSection => ({ id, name: sectionNames[id] });

interface StoredSpace {
  readonly id: string;
  readonly sectionId: PartnerSectionId;
  /** The account that edits the space; `null` for the fixtures' fictitious owners. */
  ownerId: string | null;
  owner: string;
  published: PartnerContent | null;
  publishedAt: string | null;
  draft: PartnerContent;
  reviewState: ReviewState;
  submittedAt: string | null;
  refusalReason: string | null;
  paused: boolean;
  pauseReason: string | null;
  pausedAt: string | null;
  updatedAt: string;
}

interface StoredReport {
  readonly partnerId: string;
  readonly reporter: string;
  readonly text: string;
  readonly at: string;
}

export interface MockPartnerAuditRow {
  readonly action: 'partner_approved' | 'partner_refused' | 'partner_paused' | 'partner_unpaused';
  readonly partnerId: string;
  readonly by: string;
  readonly reason: string | null;
}

interface State {
  spaces: StoredSpace[];
  /** Open reports, by `${accountId}:${partnerId}`, or `seed:${nickname}:${partnerId}` for the seeded ones. */
  reports: Map<string, StoredReport>;
  audit: MockPartnerAuditRow[];
  nextId: number;
}

const hour = 60 * 60 * 1000;
const fixtureOwners: Readonly<Record<string, string>> = {
  'Growbox Sul': 'growboxsul',
  'Lâmpada Certa': 'lampadacerta',
  '@canal.do.cultivo': 'canal.do.cultivo',
  'Laura Verde': lauraNickname,
  'Marcenaria Raiz': 'marcenaria.raiz',
  'Tabacaria Ponto': 'tabacaria.ponto',
};
/** How many published spaces each section has in `overview.default.json`. */
const sectionSizes: Readonly<Record<PartnerSectionId, number>> = { oficiais: 6, empreendedores: 14, criadores: 8 };

const uuid = (n: number) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;

const growbox = partnerDefault.body.partner;
const review = reviewDefault.body.review;

function copyContent(content: PartnerContent): PartnerContent {
  return {
    ...content,
    tags: [...content.tags],
    links: content.links.map((link) => ({ ...link })),
    coupons: content.coupons.map((coupon) => ({ ...coupon })),
    products: content.products.map((product) => ({ ...product })),
  };
}

const fixtureCoupons = (partnerId: string): PartnerCoupon[] =>
  couponsDefault.body.coupons
    .filter((item) => item.partner.id === partnerId)
    .map(({ id, percent, code, scope, validUntil }) => ({ id, percent, code, scope, validUntil }));

function fixtureContent(summary: { readonly id: string; readonly name: string; readonly headline: string; readonly bestCoupon: { readonly percent: number; readonly code: string } | null }, index: number): PartnerContent {
  const coupons = fixtureCoupons(summary.id);
  const best = summary.bestCoupon;

  if (best !== null && !coupons.some((coupon) => coupon.code === best.code)) {
    coupons.push({ id: uuid(0x7000 + index), percent: best.percent, code: best.code, scope: 'Em todo o site', validUntil: null });
  }
  return {
    name: summary.name,
    headline: summary.headline,
    description: `${summary.headline} Fale com a gente pelos links.`,
    location: '',
    delivery: '',
    tags: [],
    imageUrl: null,
    links: [{ label: 'Site', url: `https://parceiro-${String(index + 1)}.example` }],
    coupons,
    products: [],
  };
}

function publishedSpace(id: string, sectionId: PartnerSectionId, owner: string, content: PartnerContent, publishedAt: string): StoredSpace {
  return {
    id,
    sectionId,
    ownerId: null,
    owner,
    published: content,
    publishedAt,
    draft: copyContent(content),
    reviewState: 'approved',
    submittedAt: publishedAt,
    refusalReason: null,
    paused: false,
    pauseReason: null,
    pausedAt: null,
    updatedAt: publishedAt,
  };
}

/** A pending change on top of a published space, as `reviews.default.json` lists them. */
function makePending(space: StoredSpace, draft: PartnerContent, submittedAt: string): void {
  space.draft = draft;
  space.reviewState = 'pending';
  space.submittedAt = submittedAt;
  space.updatedAt = submittedAt;
}

function seed(scenario: PartnersScenario): State {
  const state: State = { spaces: [], reports: new Map(), audit: [], nextId: 1 };

  if (scenario === 'empty') {
    return state;
  }

  let index = 0;

  for (const section of overviewDefault.body.sections) {
    const sectionId = partnerSectionIds.find((id) => id === section.id) ?? 'oficiais';

    for (const summary of section.partners) {
      const publishedAt = new Date(Date.UTC(2026, 11, 10, 12) - index * 7 * hour).toISOString();
      const content = summary.id === growbox.id ? copyContent(review.published) : fixtureContent(summary, index);

      state.spaces.push(publishedSpace(summary.id, sectionId, fixtureOwners[summary.name] ?? `parceiro${String(index + 1)}`, content, publishedAt));
      index += 1;
    }
    // More spaces, so the section has as many as the fixture counts and the lists page.
    for (let extra = section.partners.length; extra < sectionSizes[sectionId]; extra += 1) {
      const id = uuid(0x7100 + index);
      const name = `${sectionNames[sectionId]} ${String(extra + 1)}`;
      const content = fixtureContent({ id, name, headline: 'Parceiro de exemplo da OG Lab.', bestCoupon: null }, index);
      const publishedAt = new Date(Date.UTC(2026, 10, 20, 12) - index * 5 * hour).toISOString();

      state.spaces.push(publishedSpace(id, sectionId, `parceiro${String(index + 1)}`, content, publishedAt));
      index += 1;
    }
  }

  const find = (name: string) => state.spaces.find((space) => space.published?.name === name);
  const growboxSpace = state.spaces.find((space) => space.id === growbox.id);

  if (growboxSpace !== undefined) {
    makePending(growboxSpace, copyContent(review.proposed), review.submittedAt);
    if (scenario === 'owner') {
      growboxSpace.ownerId = anaId;
      findMockAccount(anaId)?.roleIds.push(partnerRoleId);
    }
  }

  const lampada = find('Lâmpada Certa');
  if (lampada?.published) {
    makePending(lampada, { ...copyContent(lampada.published), headline: 'LEDs full spectrum revisados, com 3 anos de garantia.' }, '2026-12-14T13:40:00.000Z');
  }

  const canal = find('@canal.do.cultivo');
  if (canal?.published) {
    const draft = copyContent(canal.published);
    makePending(canal, { ...draft, links: [...draft.links, { label: 'YouTube', url: 'https://youtube.com/@canal.do.cultivo.example' }] }, '2026-12-14T11:40:00.000Z');
  }

  const marcenaria = find('Marcenaria Raiz');
  if (marcenaria?.published) {
    const draft = copyContent(marcenaria.published);
    makePending(marcenaria, { ...draft, coupons: draft.coupons.map((coupon) => ({ ...coupon, percent: coupon.percent + 3 })) }, '2026-12-13T18:20:00.000Z');
  }

  const vidro = find('Vidro Fino');
  if (vidro !== undefined) {
    vidro.paused = true;
    vidro.pauseReason = 'Links fora do ar desde o dia 12.';
    vidro.pausedAt = '2026-12-13T10:00:00.000Z';
    vidro.updatedAt = vidro.pausedAt;
  }
  // The partner report of `contracts/diaries/v1/reports.default.json`, on Tabacaria Ponto.
  for (const entry of parseReports(reportsDefault.body)) {
    if (entry.source === 'partner' && state.spaces.some((space) => space.id === entry.partner.id)) {
      for (const report of entry.reports) {
        state.reports.set(`seed:${report.reporter}:${entry.partner.id}`, {
          partnerId: entry.partner.id,
          reporter: report.reporter,
          text: report.text,
          at: report.reportedAt,
        });
      }
    }
  }
  return state;
}

let state: State = seed('default');

/** Back to the scenario's state (after each test, and when the dev worker starts), after the directory's reset. */
export function resetMockPartners(scenario: PartnersScenario = 'default'): void {
  state = seed(scenario);
  resetMockRooms(scenario === 'empty');
}

function mockId(): string {
  state.nextId += 1;
  return `7a1c0e2f-3b4d-4e5f-8a6b-${(0x9000_0000 + state.nextId).toString(16).padStart(12, '0')}`;
}

/** The day in São Paulo (UTC−3, no daylight saving), as coupons' `validUntil` count it. */
const today = () => new Date(Date.now() - 3 * hour).toISOString().slice(0, 10);

const unexpired = (coupons: readonly PartnerCoupon[]) => {
  const day = today();
  return coupons.filter((coupon) => coupon.validUntil === null || coupon.validUntil >= day);
};

interface Reader {
  readonly account: MockAccount;
  readonly nickname: string | null;
}

const can = (reader: Reader, targetId: string, action: AccessAction) => decide(reader.account.id, targetId, action).allowed;
const canView = (reader: Reader, sectionId: PartnerSectionId) => can(reader, `parceiros.${sectionId}`, 'view');
const canCreate = (reader: Reader, sectionId: PartnerSectionId) => can(reader, `parceiros.${sectionId}`, 'create-space');
const canModerate = (reader: Reader) => can(reader, 'parceiros', 'moderate');
const isOwner = (space: StoredSpace, reader: Reader) => space.ownerId === reader.account.id;

/** Published, not paused, in a section the reader views. */
function isListed(space: StoredSpace, reader: Reader): space is StoredSpace & { published: PartnerContent; publishedAt: string } {
  return space.published !== null && space.publishedAt !== null && !space.paused && canView(reader, space.sectionId);
}

function plain(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');
}

const byName = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' });

function summaryOf(space: StoredSpace & { published: PartnerContent }): PartnerSummary {
  return {
    id: space.id,
    section: sectionOf(space.sectionId),
    name: space.published.name,
    headline: space.published.headline,
    imageUrl: null,
    bestCoupon: bestCouponOf(space.published.coupons, today()),
    // A creator's room carries its newest message (readings chosen 12).
    lastMessage: space.sectionId === 'criadores' ? mockLastRoomMessage(space.id) : null,
  };
}

function partnerBody(space: StoredSpace & { published: PartnerContent; publishedAt: string }, reader: Reader): Partner {
  return {
    id: space.id,
    section: sectionOf(space.sectionId),
    publishedAt: space.publishedAt,
    can: { report: !isOwner(space, reader), edit: isOwner(space, reader), moderate: canModerate(reader) },
    ...space.published,
    coupons: unexpired(space.published.coupons),
  };
}

/** Every unexpired coupon of the listed spaces: highest percent, then the partner's name, then the code. */
function couponListings(reader: Reader, sectionId: PartnerSectionId | null): CouponListing[] {
  return state.spaces
    .filter((space) => isListed(space, reader) && (sectionId === null || space.sectionId === sectionId))
    .flatMap((space) =>
      unexpired(space.published?.coupons ?? []).map((coupon) => ({
        ...coupon,
        partner: { id: space.id, name: space.published?.name ?? '', section: sectionOf(space.sectionId) },
      })),
    )
    .sort((a, b) => b.percent - a.percent || byName(a.partner.name, b.partner.name) || a.code.localeCompare(b.code));
}

function ownSpaceBody(space: StoredSpace): OwnSpace {
  return {
    id: space.id,
    section: sectionOf(space.sectionId),
    published: space.published,
    draft: space.draft,
    reviewState: space.reviewState,
    submittedAt: space.submittedAt,
    refusalReason: space.refusalReason,
    paused: space.paused,
    pauseReason: space.pauseReason,
    updatedAt: space.updatedAt,
  };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function itemChanges<T extends { readonly id: string }>(draft: readonly T[], published: readonly T[]) {
  const before = new Map(published.map((item) => [item.id, item]));
  const after = new Set(draft.map((item) => item.id));

  return {
    added: draft.filter((item) => !before.has(item.id)).length,
    changed: draft.filter((item) => before.has(item.id) && !same(item, before.get(item.id))).length,
    removed: published.filter((item) => !after.has(item.id)).length,
  };
}

/** What the draft changes against the published content (contract, «Changes»). */
function changesOf(space: StoredSpace): PartnerChanges {
  const published = space.published;

  if (published === null) {
    return {
      isNew: true,
      profile: true,
      links: space.draft.links.length > 0,
      coupons: itemChanges(space.draft.coupons, []),
      products: itemChanges(space.draft.products, []),
    };
  }

  const profileOf = ({ name, headline, description, location, delivery, tags, imageUrl }: PartnerContent) => ({ name, headline, description, location, delivery, tags, imageUrl });

  return {
    isNew: false,
    profile: !same(profileOf(space.draft), profileOf(published)),
    links: !same(space.draft.links, published.links),
    coupons: itemChanges(space.draft.coupons, published.coupons),
    products: itemChanges(space.draft.products, published.products),
  };
}

const pending = (space: StoredSpace) => space.reviewState === 'pending';

function reviewItemOf(space: StoredSpace): ReviewItem {
  return {
    id: space.id,
    section: sectionOf(space.sectionId),
    name: pending(space) ? space.draft.name : (space.published?.name ?? space.draft.name),
    owner: { nickname: space.owner },
    reviewState: space.reviewState,
    submittedAt: space.submittedAt,
    paused: space.paused,
    updatedAt: space.updatedAt,
    changes: pending(space) ? changesOf(space) : null,
  };
}

function reviewOf(space: StoredSpace): PartnerReview {
  return {
    id: space.id,
    section: sectionOf(space.sectionId),
    owner: { nickname: space.owner },
    reviewState: space.reviewState,
    submittedAt: space.submittedAt,
    paused: space.paused,
    pauseReason: space.pauseReason,
    updatedAt: space.updatedAt,
    published: space.published,
    proposed: pending(space) ? space.draft : null,
    changes: pending(space) ? changesOf(space) : null,
  };
}

const noStore = { 'Cache-Control': 'no-store' };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const instantPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const codePattern = /^[A-Z0-9]{3,20}$/;
const maxBody = 64 * 1024;

function cleanOne(value: unknown, limits: { readonly min: number; readonly max: number }, lineBreaks = false): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const text = value.normalize('NFC').trim();
  const forbiddenCharacter = lineBreaks ? /[\p{Cf}]|(?!\n)\p{Cc}/u : /[\p{Cc}\p{Cf}]/u;
  const length = Array.from(text).length;

  return length < limits.min || length > limits.max || forbiddenCharacter.test(text) ? null : text;
}

async function readJson(request: Request, keys: readonly string[]): Promise<Readonly<Record<string, unknown>> | null> {
  const text = await request.text().catch(() => '');

  if (new TextEncoder().encode(text).length > maxBody) {
    return null;
  }

  let data: unknown = null;

  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  return isRecord(data) && Object.keys(data).length === keys.length && keys.every((key) => key in data) ? data : null;
}

const hasKeys = (value: unknown, keys: readonly string[]): value is Readonly<Record<string, unknown>> =>
  isRecord(value) && Object.keys(value).length === keys.length && keys.every((key) => key in value);

/** A list of at most `max` items each read by `read`; `null` when any is off-contract. */
function readList<T>(value: unknown, max: number, read: (item: unknown) => T | null): T[] | null {
  if (!Array.isArray(value) || value.length > max) {
    return null;
  }

  const items = value.map(read);

  return items.every((item): item is T => item !== null) ? items : null;
}

const isDay = (value: unknown): value is string =>
  typeof value === 'string' && datePattern.test(value) && new Date(`${value}T00:00:00.000Z`).toISOString().startsWith(value);

function readLink(value: unknown): PartnerLink | null {
  if (!hasKeys(value, ['label', 'url'])) {
    return null;
  }

  const label = cleanOne(value['label'], partnerLimits.linkLabel);
  const url = cleanOne(value['url'], partnerLimits.linkUrl);

  return label === null || url === null || !url.startsWith('https://') || !URL.canParse(url) ? null : { label, url };
}

/** A creator's space has no coupons and no products: it is a room, not a showcase (readings chosen 12). */
const fitsSection = (content: PartnerContent, sectionId: PartnerSectionId) =>
  sectionId !== 'criadores' || (content.coupons.length === 0 && content.products.length === 0);

/**
 * The `content` of a request (contract, «Requests»), with ids for the new coupons and products;
 * `null` when it is off-contract. `known` holds the ids the space already has.
 */
function readContent(value: unknown, known: ReadonlySet<string>): PartnerContent | null {
  if (!hasKeys(value, ['name', 'headline', 'description', 'location', 'delivery', 'tags', 'links', 'coupons', 'products'])) {
    return null;
  }

  const name = cleanOne(value['name'], partnerLimits.name);
  const headline = cleanOne(value['headline'], partnerLimits.headline);
  const description = cleanOne(typeof value['description'] === 'string' ? value['description'].replaceAll('\r\n', '\n') : null, partnerLimits.description, true);
  const location = cleanOne(value['location'], partnerLimits.location);
  const delivery = cleanOne(value['delivery'], partnerLimits.delivery);
  const tags = readList(value['tags'], partnerLimits.tags, (tag) => cleanOne(tag, partnerLimits.tag));
  const links = readList(value['links'], partnerLimits.links, readLink);
  const idOf = (id: unknown) => (id === null ? mockId() : typeof id === 'string' && known.has(id) ? id : null);
  const coupons = readList(value['coupons'], partnerLimits.coupons, (coupon): PartnerCoupon | null => {
    if (!hasKeys(coupon, ['id', 'percent', 'code', 'scope', 'validUntil'])) {
      return null;
    }

    const { percent, code, validUntil } = coupon;
    const scope = cleanOne(coupon['scope'], partnerLimits.couponScope);
    const id = idOf(coupon['id']);
    const valid = typeof percent === 'number' && Number.isInteger(percent) && percent >= 1 && percent <= 100 && typeof code === 'string' && codePattern.test(code);

    return !valid || scope === null || id === null || (validUntil !== null && !isDay(validUntil)) ? null : { id, percent, code, scope, validUntil };
  });
  const products = readList(value['products'], partnerLimits.products, (product): PartnerProduct | null => {
    if (!hasKeys(product, ['id', 'name', 'description', 'url'])) {
      return null;
    }

    const productName = cleanOne(product['name'], partnerLimits.productName);
    const productDescription = cleanOne(product['description'], partnerLimits.productDescription);
    const url = product['url'] === null ? null : readLink({ label: 'url', url: product['url'] })?.url;
    const id = idOf(product['id']);

    return productName === null || productDescription === null || url === undefined || id === null
      ? null
      : { id, name: productName, description: productDescription, url, photoUrl: null };
  });

  if (name === null || headline === null || description === null || location === null || delivery === null) {
    return null;
  }
  if (tags === null || new Set(tags.map(plain)).size !== tags.length || links === null || coupons === null || products === null) {
    return null;
  }
  if (new Set(coupons.map((coupon) => coupon.code)).size !== coupons.length || new Set([...coupons, ...products].map((item) => item.id)).size !== coupons.length + products.length) {
    return null;
  }
  return { name, headline, description, location, delivery, tags, imageUrl: null, links, coupons, products };
}

const idsOf = (space: StoredSpace) =>
  new Set([...(space.published?.coupons ?? []), ...(space.published?.products ?? []), ...space.draft.coupons, ...space.draft.products].map((item) => item.id));

type Params = Readonly<Record<string, string | readonly string[] | undefined>>;
type Route = (request: Request, reader: Reader, params: Params) => Response | Promise<Response>;

function param(params: Params, name: string): string {
  const value = params[name];
  return typeof value === 'string' ? value : '';
}

const cursorOf = (offset: number) => `p${String(offset)}`;

function offsetOf(cursor: string | null): number | null {
  if (cursor === null) {
    return 0;
  }
  const match = /^p(\d{1,6})$/.exec(cursor);
  return match === null ? null : Number(match[1]);
}

/** The query of a list, or `null` when a key is repeated, unknown or off-contract. */
function readQuery(request: Request, allowed: readonly string[]) {
  const url = new URL(request.url);
  const keys = [...url.searchParams.keys()];
  const section = url.searchParams.get('section');
  const offset = offsetOf(url.searchParams.get('cursor'));

  if (keys.some((key) => !allowed.includes(key)) || new Set(keys).size !== keys.length || offset === null) {
    return null;
  }
  if (section !== null && !partnerSectionIds.some((id) => id === section)) {
    return null;
  }
  return { url, section: partnerSectionIds.find((id) => id === section) ?? null, offset };
}

const pageSize = 20;

function page<T>(items: readonly T[], offset: number) {
  return { items: items.slice(offset, offset + pageSize), next: offset + pageSize < items.length ? cursorOf(offset + pageSize) : null };
}

/**
 * The routes of `contracts/partners/v1/` over an in-memory store, for development and tests.
 * Access is decided by the access mock (`accessStore.ts`) on the pages `parceiros` and
 * `parceiros.<section>`, as og-lab-be does. No `delay()`, so tests can run them under fake timers.
 */
export function partnersHandlers(scenarios: {
  readonly partners: PartnersScenario;
  readonly writes?: PartnerWriteScenario;
  readonly session?: SessionScenario;
}) {
  const writes = scenarios.writes ?? 'default';

  const guard =
    (route: Route, options: { readonly expectsUpdatedAt?: boolean } = {}) =>
    async ({ request, params }: { readonly request: Request; readonly params: Params }) => {
      if (scenarios.partners === 'error') {
        return fixtureResponse(unavailable);
      }

      const refused = await refuseRequest(request, scenarios.session === 'expired', mockAccessCheck);

      if (refused !== null) {
        return refused;
      }

      const account = mockAccountOf(bearerToken(request));

      if (account === null) {
        return fixtureResponse(unavailable);
      }
      if (request.method !== 'GET') {
        if (request.headers.get('Sec-Fetch-Site') === 'cross-site' || writes === 'forbidden') {
          return fixtureResponse(forbidden);
        }
        if (writes === 'rate-limited') {
          return fixtureResponse(rateLimited);
        }
        if (writes === 'error') {
          return fixtureResponse(unavailable);
        }
        if (writes === 'stale' && options.expectsUpdatedAt === true) {
          return fixtureResponse(stale);
        }
      }
      return route(request, { account, nickname: mockNicknameOf(account) }, params);
    };

  /** The space named by the path, or the answer that refuses it. */
  const findSpace = (params: Params, visible: (space: StoredSpace) => boolean): StoredSpace | Response => {
    const id = param(params, 'id');

    if (!uuidPattern.test(id)) {
      return fixtureResponse(invalidInput);
    }

    const space = state.spaces.find((item) => item.id === id);

    return space === undefined || !visible(space) ? fixtureResponse(notFound) : space;
  };

  const ownAnswer = (space: StoredSpace, status = 200) => HttpResponse.json({ space: ownSpaceBody(space) }, { status, headers: noStore });
  const reviewAnswer = (space: StoredSpace) => HttpResponse.json({ review: reviewOf(space) }, { headers: noStore });
  const isExpected = (value: unknown, space: StoredSpace) => typeof value === 'string' && instantPattern.test(value) && value === space.updatedAt;

  /** An owner's write: the space, if the reader owns it and still holds `create-space` on its section. */
  const ownedForWrite = (params: Params, reader: Reader): StoredSpace | Response => {
    const space = findSpace(params, (item) => isOwner(item, reader));

    if (space instanceof Response) {
      return space;
    }
    return canCreate(reader, space.sectionId) ? space : fixtureResponse(forbidden);
  };

  const moderated = (params: Params, reader: Reader): StoredSpace | Response =>
    canModerate(reader) ? findSpace(params, (item) => item.submittedAt !== null) : fixtureResponse(forbidden);

  return [
    http.get(
      partnerPaths.overview,
      guard((_request, reader) => {
        const sections = partnerSectionIds
          .filter((id) => canView(reader, id))
          .map((id) => {
            const listed = state.spaces
              .filter((space) => space.sectionId === id && isListed(space, reader))
              .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '') || a.id.localeCompare(b.id));

            return {
              ...sectionOf(id),
              partnerCount: listed.length,
              partners: listed.slice(0, 4).map((space) => summaryOf({ ...space, published: space.published ?? space.draft })),
            };
          });
        const coupons = couponListings(reader, null);

        return HttpResponse.json({ sections, couponCount: coupons.length, coupons: coupons.slice(0, 4) }, { headers: noStore });
      }),
    ),
    http.get(
      partnerPaths.coupons,
      guard((request, reader) => {
        const query = readQuery(request, ['section', 'cursor']);

        if (query === null) {
          return fixtureResponse(invalidInput);
        }
        if (query.section !== null && !canView(reader, query.section)) {
          return fixtureResponse(notFound);
        }

        const { items, next } = page(couponListings(reader, query.section), query.offset);

        return HttpResponse.json({ coupons: items, nextCursor: next }, { headers: noStore });
      }),
    ),
    http.get(
      partnerPaths.mine,
      guard((_request, reader) => {
        const mine = state.spaces.filter((space) => isOwner(space, reader));

        return HttpResponse.json(
          {
            spaces: partnerSectionIds.flatMap((id) => mine.filter((space) => space.sectionId === id).map(ownSpaceBody)),
            canCreateIn: partnerSectionIds.filter((id) => canCreate(reader, id) && !mine.some((space) => space.sectionId === id)).map(sectionOf),
          },
          { headers: noStore },
        );
      }),
    ),
    http.post(
      partnerPaths.mine,
      guard(async (request, reader) => {
        const data = await readJson(request, ['section', 'content']);
        const sectionId = partnerSectionIds.find((id) => id === data?.['section']);
        const content = readContent(data?.['content'], new Set());

        if (sectionId === undefined || content === null || !fitsSection(content, sectionId)) {
          return fixtureResponse(invalidInput);
        }
        if (!canCreate(reader, sectionId)) {
          return fixtureResponse(forbidden);
        }
        if (reader.nickname === null) {
          return fixtureResponse(nicknameRequired);
        }
        if (state.spaces.some((space) => space.sectionId === sectionId && isOwner(space, reader))) {
          return fixtureResponse(spaceExists);
        }

        const now = new Date().toISOString();
        const space: StoredSpace = {
          id: mockId(),
          sectionId,
          ownerId: reader.account.id,
          owner: reader.nickname,
          published: null,
          publishedAt: null,
          draft: content,
          reviewState: 'editing',
          submittedAt: null,
          refusalReason: null,
          paused: false,
          pauseReason: null,
          pausedAt: null,
          updatedAt: now,
        };

        state.spaces.push(space);
        return ownAnswer(space, 201);
      }),
    ),
    http.put(
      `${partnerPaths.mine}/:id`,
      guard(
        async (request, reader, params) => {
          const space = ownedForWrite(params, reader);

          if (space instanceof Response) {
            return space;
          }

          const data = await readJson(request, ['content', 'expectedUpdatedAt']);
          const content = readContent(data?.['content'], idsOf(space));

          if (
            data === null ||
            content === null ||
            !fitsSection(content, space.sectionId) ||
            typeof data['expectedUpdatedAt'] !== 'string' ||
            !instantPattern.test(data['expectedUpdatedAt'])
          ) {
            return fixtureResponse(invalidInput);
          }
          if (!isExpected(data['expectedUpdatedAt'], space)) {
            return fixtureResponse(stale);
          }
          // Readings chosen 3: a save takes a sending back out of the queue.
          space.draft = content;
          space.reviewState = 'editing';
          space.refusalReason = null;
          space.updatedAt = new Date().toISOString();
          return ownAnswer(space);
        },
        { expectsUpdatedAt: true },
      ),
    ),
    http.post(
      `${partnerPaths.mine}/:id/submission`,
      guard(
        async (request, reader, params) => {
          const space = ownedForWrite(params, reader);

          if (space instanceof Response) {
            return space;
          }

          const data = await readJson(request, ['expectedUpdatedAt']);

          if (data === null || typeof data['expectedUpdatedAt'] !== 'string' || !instantPattern.test(data['expectedUpdatedAt'])) {
            return fixtureResponse(invalidInput);
          }
          if (!isExpected(data['expectedUpdatedAt'], space)) {
            return fixtureResponse(stale);
          }
          if (pending(space)) {
            return ownAnswer(space);
          }
          if (space.published !== null && same(space.draft, space.published)) {
            return fixtureResponse(nothingToSubmit);
          }

          const now = new Date().toISOString();

          space.reviewState = 'pending';
          space.refusalReason = null;
          space.submittedAt = now;
          space.updatedAt = now;
          return ownAnswer(space);
        },
        { expectsUpdatedAt: true },
      ),
    ),
    http.delete(
      `${partnerPaths.mine}/:id/draft`,
      guard((_request, reader, params) => {
        const space = findSpace(params, (item) => isOwner(item, reader));

        if (space instanceof Response) {
          return space;
        }
        if (space.published === null) {
          state.spaces = state.spaces.filter((item) => item.id !== space.id);
          return noContentResponse(noContent);
        }
        space.draft = copyContent(space.published);
        space.reviewState = 'approved';
        space.refusalReason = null;
        space.updatedAt = new Date().toISOString();
        return noContentResponse(noContent);
      }),
    ),
    http.get(
      partnerPaths.reviews,
      guard((request, reader) => {
        if (!canModerate(reader)) {
          return fixtureResponse(forbidden);
        }

        const query = readQuery(request, ['filter', 'cursor']);
        const filter = query?.url.searchParams.get('filter') ?? 'pending';

        if (query === null || !['pending', 'paused', 'all'].includes(filter)) {
          return fixtureResponse(invalidInput);
        }

        const sent = state.spaces.filter((space) => space.submittedAt !== null);
        const waiting = sent.filter(pending).sort((a, b) => (a.submittedAt ?? '').localeCompare(b.submittedAt ?? ''));
        const paused = sent.filter((space) => space.paused).sort((a, b) => (b.pausedAt ?? '').localeCompare(a.pausedAt ?? ''));
        const all = [...sent].sort((a, b) => byName(reviewItemOf(a).name, reviewItemOf(b).name) || a.id.localeCompare(b.id));
        const listed = filter === 'paused' ? paused : filter === 'all' ? all : waiting;
        const { items, next } = page(listed, query.offset);

        return HttpResponse.json(
          { reviews: items.map(reviewItemOf), counts: { pending: waiting.length, paused: paused.length, all: all.length }, nextCursor: next },
          { headers: noStore },
        );
      }),
    ),
    http.get(
      `${partnerPaths.reviews}/:id`,
      guard((_request, reader, params) => {
        const space = moderated(params, reader);

        return space instanceof Response ? space : reviewAnswer(space);
      }),
    ),
    http.post(
      `${partnerPaths.reviews}/:id/decision`,
      guard(
        async (request, reader, params) => {
          const space = moderated(params, reader);

          if (space instanceof Response) {
            return space;
          }

          const data = await readJson(request, ['decision', 'reason', 'expectedUpdatedAt']);
          const decision = data?.['decision'];
          const reason = data?.['reason'] === null ? null : cleanOne(data?.['reason'], partnerLimits.reason);
          const expected = data?.['expectedUpdatedAt'];

          if (typeof expected !== 'string' || !instantPattern.test(expected) || (decision === 'approve' ? data?.['reason'] !== null : decision !== 'refuse' || reason === null)) {
            return fixtureResponse(invalidInput);
          }
          if (!isExpected(expected, space)) {
            return fixtureResponse(stale);
          }
          if (!pending(space)) {
            return fixtureResponse(notPending);
          }

          const now = new Date().toISOString();

          if (decision === 'approve') {
            space.published = copyContent(space.draft);
            space.publishedAt = now;
            space.reviewState = 'approved';
          } else {
            space.reviewState = 'refused';
            space.refusalReason = reason;
          }
          space.updatedAt = now;
          state.audit.push({ action: decision === 'approve' ? 'partner_approved' : 'partner_refused', partnerId: space.id, by: reader.nickname ?? reader.account.id, reason });
          return reviewAnswer(space);
        },
        { expectsUpdatedAt: true },
      ),
    ),
    http.put(
      `${partnerPaths.reviews}/:id/pause`,
      guard(
        async (request, reader, params) => {
          const space = moderated(params, reader);

          if (space instanceof Response) {
            return space;
          }

          const data = await readJson(request, ['paused', 'reason', 'expectedUpdatedAt']);
          const paused = data?.['paused'];
          const reason = data?.['reason'] === null ? null : cleanOne(data?.['reason'], partnerLimits.reason);
          const expected = data?.['expectedUpdatedAt'];

          if (typeof expected !== 'string' || !instantPattern.test(expected) || typeof paused !== 'boolean' || (paused ? reason === null : data?.['reason'] !== null)) {
            return fixtureResponse(invalidInput);
          }
          if (!isExpected(expected, space)) {
            return fixtureResponse(stale);
          }

          const now = new Date().toISOString();

          space.paused = paused;
          space.pauseReason = reason;
          space.pausedAt = paused ? now : null;
          space.updatedAt = now;
          state.audit.push({ action: paused ? 'partner_paused' : 'partner_unpaused', partnerId: space.id, by: reader.nickname ?? reader.account.id, reason });
          return reviewAnswer(space);
        },
        { expectsUpdatedAt: true },
      ),
    ),
    // After every fixed path under `/partners/`, which `:id` would otherwise take.
    http.get(
      partnerPaths.list,
      guard((request, reader) => {
        const query = readQuery(request, ['section', 'q', 'cursor']);
        const q = (query?.url.searchParams.get('q') ?? '').normalize('NFC').trim();

        if (query === null || Array.from(q).length > 80) {
          return fixtureResponse(invalidInput);
        }
        if (query.section !== null && !canView(reader, query.section)) {
          return fixtureResponse(notFound);
        }

        const needle = plain(q);
        const matching = state.spaces
          .filter((space) => isListed(space, reader) && (query.section === null || space.sectionId === query.section))
          .filter((space) => {
            const content = space.published;
            return needle === '' || (content !== null && [content.name, content.headline, ...content.tags].some((field) => plain(field).includes(needle)));
          })
          .sort((a, b) => byName(a.published?.name ?? '', b.published?.name ?? '') || a.id.localeCompare(b.id));
        const { items, next } = page(matching, query.offset);

        return HttpResponse.json(
          { partners: items.map((space) => summaryOf({ ...space, published: space.published ?? space.draft })), nextCursor: next },
          { headers: noStore },
        );
      }),
    ),
    http.get(
      `${partnerPaths.list}/:id`,
      guard((_request, reader, params) => {
        const space = findSpace(params, (item) => isListed(item, reader));

        if (space instanceof Response) {
          return space;
        }
        return isListed(space, reader) ? HttpResponse.json({ partner: partnerBody(space, reader) }, { headers: noStore }) : fixtureResponse(notFound);
      }),
    ),
    http.post(
      `${partnerPaths.list}/:id/reports`,
      guard(async (request, reader, params) => {
        const space = findSpace(params, (item) => isListed(item, reader));

        if (space instanceof Response) {
          return space;
        }

        const text = cleanOne((await readJson(request, ['text']))?.['text'], partnerLimits.reason);

        if (text === null) {
          return fixtureResponse(invalidInput);
        }
        if (isOwner(space, reader)) {
          return fixtureResponse(forbidden);
        }

        const key = `${reader.account.id}:${space.id}`;

        state.reports.set(key, state.reports.get(key) ?? { partnerId: space.id, reporter: reader.nickname ?? reader.account.id, text, at: new Date().toISOString() });
        return noContentResponse(noContent);
      }),
    ),
  ];
}

/** A creator's room as the room mocks see it (`contracts/creator-rooms/v1/`). */
export interface MockRoomSpace {
  readonly id: string;
  /** The published name, kept while the space is paused. */
  readonly name: string;
  /** The owner's nickname: their messages are the creator's. */
  readonly owner: string;
  readonly ownerId: string | null;
  /** Published and not paused (readings chosen 6). */
  readonly open: boolean;
}

/** The published space of «Criadores de conteúdo» with this id, open or paused; `undefined` for any other. */
export function mockRoomSpace(id: string): MockRoomSpace | undefined {
  const space = state.spaces.find((item) => item.id === id && item.sectionId === 'criadores');

  return space?.published == null
    ? undefined
    : { id: space.id, name: space.published.name, owner: space.owner, ownerId: space.ownerId, open: !space.paused };
}

/** Tests: the account comes to own the space, as if it had created it (a creator testing their own room). */
export function mockGiveSpace(id: string, accountId: string, nickname: string): void {
  const space = state.spaces.find((item) => item.id === id);

  if (space !== undefined) {
    space.ownerId = accountId;
    space.owner = nickname;
  }
}

/** Tests: the moderation pauses the space behind the page's back. */
export function mockPauseSpace(id: string): void {
  const space = state.spaces.find((item) => item.id === id);

  if (space !== undefined) {
    space.paused = true;
    space.pauseReason = 'Pausado nos testes.';
  }
}

/** Tests: the open report of this account on this partner, if any. */
export function mockPartnerReport(accountId: string, partnerId: string): StoredReport | undefined {
  return state.reports.get(`${accountId}:${partnerId}`);
}

/** Tests: the moderation's decisions and pauses, as the audit log would hold them. */
export function mockPartnerAudit(): readonly MockPartnerAuditRow[] {
  return state.audit;
}

/** A reported partner space, as the admins' queue shows it (`contracts/diaries/v1/`, readings chosen 17). */
export interface MockPartnerReport {
  readonly partner: ReportedPartner;
  readonly owner: string;
  /** Its open reports, oldest first. */
  readonly reports: readonly { readonly reporter: string; readonly text: string; readonly at: string }[];
}

/**
 * The published spaces with open reports; without the fixture's seeded reports when `seeded` is
 * false (the queue's «empty» scenario).
 */
export function mockPartnerReportQueue(seeded = true): readonly MockPartnerReport[] {
  const bySpace = new Map<string, StoredReport[]>();

  for (const [key, report] of state.reports) {
    if (!seeded && key.startsWith('seed:')) {
      continue;
    }
    bySpace.set(report.partnerId, [...(bySpace.get(report.partnerId) ?? []), report]);
  }
  return [...bySpace.entries()].flatMap(([partnerId, reports]) => {
    const space = state.spaces.find((item) => item.id === partnerId);

    return space?.published == null
      ? []
      : [
          {
            partner: { id: space.id, name: space.published.name, section: sectionOf(space.sectionId), paused: space.paused },
            owner: space.owner,
            reports: reports
              .map(({ reporter, text, at }) => ({ reporter, text, at }))
              .sort((a, b) => a.at.localeCompare(b.at) || a.reporter.localeCompare(b.reporter)),
          },
        ];
  });
}

/**
 * Resolves a reported partner space from the queue (`contracts/diaries/v1/`, readings chosen 17):
 * `ignore` closes its reports; `pause` also pauses it with `reason`, as the moderation's pause
 * does, unless it is paused already. `false` when the space has no open report.
 */
export function mockResolvePartnerReport(partnerId: string, action: 'ignore' | 'pause', by: string, reason: string): boolean {
  const space = state.spaces.find((item) => item.id === partnerId);

  if (space === undefined || !mockPartnerReportQueue().some((item) => item.partner.id === partnerId)) {
    return false;
  }
  if (action === 'pause' && !space.paused) {
    const now = new Date().toISOString();

    space.paused = true;
    space.pauseReason = reason;
    space.pausedAt = now;
    space.updatedAt = now;
    state.audit.push({ action: 'partner_paused', partnerId, by, reason });
  }
  for (const [key, report] of state.reports) {
    if (report.partnerId === partnerId) {
      state.reports.delete(key);
    }
  }
  return true;
}
