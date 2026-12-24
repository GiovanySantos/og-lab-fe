import { HttpError, isContractError } from '../../../lib/httpErrors';
import { hasExactKeys } from '../../../lib/json';
import { isCursor, isInstant } from '../../diarios/api/diaryFields';
import { cleanText, textLength } from '../../diarios/api/diariesContract';
import { invalidInputMessage } from '../../perfil/api/profileContract';

/*
 * The runtime validator of `contracts/partners/v1/`: every body the app reads is checked here
 * before a screen sees it, and anything off-contract throws `PartnersContractError`.
 */

export class PartnersContractError extends Error {
  override readonly name = 'PartnersContractError';
}

/** The three fixed sections, in catalogue order: each is the page `parceiros.<id>`. */
export const partnerSectionIds = ['oficiais', 'empreendedores', 'criadores'] as const;

export type PartnerSectionId = (typeof partnerSectionIds)[number];

export interface PartnerSection {
  readonly id: PartnerSectionId;
  readonly name: string;
}

export interface PartnerLink {
  readonly label: string;
  readonly url: string;
}

export interface PartnerCoupon {
  readonly id: string;
  readonly percent: number;
  readonly code: string;
  readonly scope: string;
  /** The last day it works (`YYYY-MM-DD`, São Paulo time), or `null` when it does not expire. */
  readonly validUntil: string | null;
}

/** A showcase item: no price, nothing is sold through the app. */
export interface PartnerProduct {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  /** Where the item can be seen (a video, an episode), or `null` (2026-12-18). */
  readonly url: string | null;
  /** Always `null` in v1: there is no image storage yet, so the app shows a placeholder. */
  readonly photoUrl: null;
}

/** What a space shows (contract, «The model»). */
export interface PartnerContent {
  readonly name: string;
  readonly headline: string;
  readonly description: string;
  readonly location: string;
  readonly delivery: string;
  readonly tags: readonly string[];
  /** Always `null` in v1, as `photoUrl`. */
  readonly imageUrl: null;
  readonly links: readonly PartnerLink[];
  readonly coupons: readonly PartnerCoupon[];
  readonly products: readonly PartnerProduct[];
}

export interface PartnerAbilities {
  readonly report: boolean;
  readonly edit: boolean;
  readonly moderate: boolean;
}

/** A published space as members see it, without its expired coupons. */
export interface Partner extends PartnerContent {
  readonly id: string;
  readonly section: PartnerSection;
  readonly publishedAt: string;
  readonly can: PartnerAbilities;
}

export interface BestCoupon {
  readonly percent: number;
  readonly code: string;
}

/** A partner in a list. */
export interface PartnerSummary {
  readonly id: string;
  readonly section: PartnerSection;
  readonly name: string;
  readonly headline: string;
  readonly imageUrl: null;
  readonly bestCoupon: BestCoupon | null;
  /** A creator's room's newest message, or `null` outside «Criadores de conteúdo» or in an empty room (readings chosen 12). */
  readonly lastMessage: LastMessage | null;
}

export interface LastMessage {
  readonly text: string;
  readonly createdAt: string;
}

/** A coupon in the coupons list, with the partner that gives it. */
export interface CouponListing extends PartnerCoupon {
  readonly partner: { readonly id: string; readonly name: string; readonly section: PartnerSection };
}

export interface OverviewSection extends PartnerSection {
  readonly partnerCount: number;
  readonly partners: readonly PartnerSummary[];
}

export interface PartnersOverview {
  readonly sections: readonly OverviewSection[];
  readonly couponCount: number;
  readonly coupons: readonly CouponListing[];
}

export interface PartnerPage {
  readonly partners: readonly PartnerSummary[];
  readonly nextCursor: string | null;
}

export interface CouponPage {
  readonly coupons: readonly CouponListing[];
  readonly nextCursor: string | null;
}

export const reviewStates = ['editing', 'pending', 'refused', 'approved'] as const;

export type ReviewState = (typeof reviewStates)[number];

/** The owner's view of their space. */
export interface OwnSpace {
  readonly id: string;
  readonly section: PartnerSection;
  readonly published: PartnerContent | null;
  readonly draft: PartnerContent;
  readonly reviewState: ReviewState;
  readonly submittedAt: string | null;
  readonly refusalReason: string | null;
  readonly paused: boolean;
  readonly pauseReason: string | null;
  /** The last change of the space by anyone: the `expectedUpdatedAt` of the next write. */
  readonly updatedAt: string;
}

export interface MySpaces {
  readonly spaces: readonly OwnSpace[];
  /** The sections where the reader holds `create-space` and has no space yet. */
  readonly canCreateIn: readonly PartnerSection[];
}

export interface ItemChanges {
  readonly added: number;
  readonly changed: number;
  readonly removed: number;
}

/** What a sending changes against the published content. */
export interface PartnerChanges {
  readonly isNew: boolean;
  readonly profile: boolean;
  readonly links: boolean;
  readonly coupons: ItemChanges;
  readonly products: ItemChanges;
}

/** A space in the moderation's queue. */
export interface ReviewItem {
  readonly id: string;
  readonly section: PartnerSection;
  readonly name: string;
  readonly owner: { readonly nickname: string };
  readonly reviewState: ReviewState;
  readonly submittedAt: string | null;
  readonly paused: boolean;
  readonly updatedAt: string;
  readonly changes: PartnerChanges | null;
}

export interface ReviewQueue {
  readonly reviews: readonly ReviewItem[];
  readonly counts: { readonly pending: number; readonly paused: number; readonly all: number };
  readonly nextCursor: string | null;
}

/** The moderation's view of one space: `proposed` and `changes` only while `pending`. */
export interface PartnerReview {
  readonly id: string;
  readonly section: PartnerSection;
  readonly owner: { readonly nickname: string };
  readonly reviewState: ReviewState;
  readonly submittedAt: string | null;
  readonly paused: boolean;
  readonly pauseReason: string | null;
  readonly updatedAt: string;
  readonly published: PartnerContent | null;
  readonly proposed: PartnerContent | null;
  readonly changes: PartnerChanges | null;
}

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
const isSectionId = (value: unknown): value is PartnerSectionId => partnerSectionIds.some((id) => id === value);
const isReviewState = (value: unknown): value is ReviewState => reviewStates.some((state) => state === value);
const isPercent = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 100;
const couponCodePattern = /^[A-Z0-9]{3,20}$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const isDay = (value: unknown): value is string =>
  typeof value === 'string' && datePattern.test(value) && new Date(`${value}T00:00:00.000Z`).toISOString().startsWith(value);
const isOptionalReason = (value: unknown, present: boolean) => (present ? isText(value) : value === null);

function isHttpsUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 300 || !value.startsWith('https://')) {
    return false;
  }
  return URL.canParse(value);
}

function parseList<T>(value: unknown, parse: (item: unknown) => T, what: string): readonly T[] {
  if (!Array.isArray(value)) {
    throw new PartnersContractError(`${what} that is not a list`);
  }
  return value.map(parse);
}

function parseSection(value: unknown): PartnerSection {
  if (!hasExactKeys(value, ['id', 'name']) || !isSectionId(value['id']) || !isText(value['name'])) {
    throw new PartnersContractError('A section without exactly a known «id» and a string «name»');
  }
  return { id: value['id'], name: value['name'] };
}

function parseNickname(value: unknown): { readonly nickname: string } {
  if (!hasExactKeys(value, ['nickname']) || !isText(value['nickname'])) {
    throw new PartnersContractError('An owner without exactly a string «nickname»');
  }
  return { nickname: value['nickname'] };
}

function parseLink(value: unknown): PartnerLink {
  if (!hasExactKeys(value, ['label', 'url']) || !isText(value['label']) || !isHttpsUrl(value['url'])) {
    throw new PartnersContractError('A link without exactly a «label» and an https «url»');
  }
  return { label: value['label'], url: value['url'] };
}

const couponKeys = ['id', 'percent', 'code', 'scope', 'validUntil'] as const;

function readCoupon(value: Readonly<Record<string, unknown>>): PartnerCoupon {
  const { id, percent, code, scope, validUntil } = value;

  if (!isText(id) || !isPercent(percent) || typeof code !== 'string' || !couponCodePattern.test(code) || !isText(scope)) {
    throw new PartnersContractError('A coupon whose id, percent, code or scope is off-contract');
  }
  if (validUntil !== null && !isDay(validUntil)) {
    throw new PartnersContractError('A coupon whose «validUntil» is not a date or null');
  }
  return { id, percent, code, scope, validUntil };
}

export function parseCoupon(value: unknown): PartnerCoupon {
  if (!hasExactKeys(value, couponKeys)) {
    throw new PartnersContractError('A coupon without exactly its five keys');
  }
  return readCoupon(value);
}

function parseProduct(value: unknown): PartnerProduct {
  if (!hasExactKeys(value, ['id', 'name', 'description', 'url', 'photoUrl'])) {
    throw new PartnersContractError('A product without exactly its five keys');
  }

  const { id, name, description, url, photoUrl } = value;

  if (!isText(id) || !isText(name) || typeof description !== 'string' || (url !== null && !isHttpsUrl(url)) || photoUrl !== null) {
    throw new PartnersContractError('A product whose fields are off-contract, or with a photo before v2');
  }
  return { id, name, description, url, photoUrl };
}

const contentKeys = ['name', 'headline', 'description', 'location', 'delivery', 'tags', 'imageUrl', 'links', 'coupons', 'products'] as const;

function readContent(value: Readonly<Record<string, unknown>>): PartnerContent {
  const { name, headline, description, location, delivery, imageUrl } = value;

  if (!isText(name) || !isText(headline) || !isText(description) || typeof location !== 'string' || typeof delivery !== 'string') {
    throw new PartnersContractError('A space whose texts are off-contract');
  }
  if (imageUrl !== null) {
    throw new PartnersContractError('A space with an image before v2');
  }
  return {
    name,
    headline,
    description,
    location,
    delivery,
    tags: parseList(
      value['tags'],
      (tag) => {
        if (!isText(tag)) {
          throw new PartnersContractError('A tag that is not a string');
        }
        return tag;
      },
      'Tags',
    ),
    imageUrl,
    links: parseList(value['links'], parseLink, 'Links'),
    coupons: parseList(value['coupons'], parseCoupon, 'Coupons'),
    products: parseList(value['products'], parseProduct, 'Products'),
  };
}

export function parsePartnerContent(value: unknown): PartnerContent {
  if (!hasExactKeys(value, contentKeys)) {
    throw new PartnersContractError('A space content without exactly its ten keys');
  }
  return readContent(value);
}

const abilityKeys = ['report', 'edit', 'moderate'] as const;

function parseAbilities(value: unknown): PartnerAbilities {
  if (!hasExactKeys(value, abilityKeys) || !abilityKeys.every((key) => typeof value[key] === 'boolean')) {
    throw new PartnersContractError('A partner whose «can» is not exactly its three booleans');
  }
  return { report: value['report'] === true, edit: value['edit'] === true, moderate: value['moderate'] === true };
}

export function parsePartner(value: unknown): Partner {
  if (!hasExactKeys(value, ['id', 'section', 'publishedAt', 'can', ...contentKeys])) {
    throw new PartnersContractError('A partner without exactly its fourteen keys');
  }
  if (!isText(value['id']) || !isInstant(value['publishedAt'])) {
    throw new PartnersContractError('A partner whose id or date is off-contract');
  }
  return {
    id: value['id'],
    section: parseSection(value['section']),
    publishedAt: value['publishedAt'],
    can: parseAbilities(value['can']),
    ...readContent(value),
  };
}

function parseBestCoupon(value: unknown): BestCoupon | null {
  if (value === null) {
    return null;
  }
  if (!hasExactKeys(value, ['percent', 'code']) || !isPercent(value['percent']) || typeof value['code'] !== 'string' || !couponCodePattern.test(value['code'])) {
    throw new PartnersContractError('A best coupon without exactly a «percent» and a «code»');
  }
  return { percent: value['percent'], code: value['code'] };
}

function parseLastMessage(value: unknown): LastMessage | null {
  if (value === null) {
    return null;
  }
  // `""` when the room's newest message is only a photo (creator rooms v1, readings chosen 9).
  if (!hasExactKeys(value, ['text', 'createdAt']) || typeof value['text'] !== 'string' || !isInstant(value['createdAt'])) {
    throw new PartnersContractError('A last message without exactly a «text» and a «createdAt»');
  }
  return { text: value['text'], createdAt: value['createdAt'] };
}

export function parsePartnerSummary(value: unknown): PartnerSummary {
  if (!hasExactKeys(value, ['id', 'section', 'name', 'headline', 'imageUrl', 'bestCoupon', 'lastMessage'])) {
    throw new PartnersContractError('A partner summary without exactly its seven keys');
  }

  const { id, name, headline, imageUrl } = value;

  if (!isText(id) || !isText(name) || !isText(headline) || imageUrl !== null) {
    throw new PartnersContractError('A partner summary whose fields are off-contract');
  }
  const section = parseSection(value['section']);
  const lastMessage = parseLastMessage(value['lastMessage']);

  if (lastMessage !== null && section.id !== 'criadores') {
    throw new PartnersContractError('A last message outside «Criadores de conteúdo»');
  }
  return { id, section, name, headline, imageUrl, bestCoupon: parseBestCoupon(value['bestCoupon']), lastMessage };
}

export function parseCouponListing(value: unknown): CouponListing {
  if (!hasExactKeys(value, [...couponKeys, 'partner'])) {
    throw new PartnersContractError('A coupon listing without exactly its six keys');
  }

  const partner = value['partner'];

  if (!hasExactKeys(partner, ['id', 'name', 'section']) || !isText(partner['id']) || !isText(partner['name'])) {
    throw new PartnersContractError('A coupon listing whose partner is off-contract');
  }
  return {
    ...readCoupon(value),
    partner: { id: partner['id'], name: partner['name'], section: parseSection(partner['section']) },
  };
}

function parseItemChanges(value: unknown): ItemChanges {
  if (!hasExactKeys(value, ['added', 'changed', 'removed']) || !isCount(value['added']) || !isCount(value['changed']) || !isCount(value['removed'])) {
    throw new PartnersContractError('Item changes without exactly three counts');
  }
  return { added: value['added'], changed: value['changed'], removed: value['removed'] };
}

function parseChanges(value: unknown): PartnerChanges {
  if (!hasExactKeys(value, ['isNew', 'profile', 'links', 'coupons', 'products'])) {
    throw new PartnersContractError('Changes without exactly their five keys');
  }

  const { isNew, profile, links } = value;

  if (typeof isNew !== 'boolean' || typeof profile !== 'boolean' || typeof links !== 'boolean') {
    throw new PartnersContractError('Changes whose flags are not booleans');
  }
  return { isNew, profile, links, coupons: parseItemChanges(value['coupons']), products: parseItemChanges(value['products']) };
}

interface ReviewFields {
  readonly id: string;
  readonly reviewState: ReviewState;
  readonly submittedAt: string | null;
  readonly paused: boolean;
  readonly updatedAt: string;
}

/** The fields an own space, a review item and a review share. */
function readReviewFields(value: Readonly<Record<string, unknown>>, what: string): ReviewFields {
  const { id, reviewState, submittedAt, paused, updatedAt } = value;

  if (!isText(id) || !isReviewState(reviewState) || typeof paused !== 'boolean') {
    throw new PartnersContractError(`${what} whose id, state or pause is off-contract`);
  }
  if ((submittedAt !== null && !isInstant(submittedAt)) || !isInstant(updatedAt)) {
    throw new PartnersContractError(`${what} whose dates are not instants`);
  }
  if (reviewState === 'pending' && submittedAt === null) {
    throw new PartnersContractError(`${what} pending without a sending date`);
  }
  return { id, reviewState, submittedAt, paused, updatedAt };
}

const nullableContent = (value: unknown): PartnerContent | null => (value === null ? null : parsePartnerContent(value));

const ownSpaceKeys = ['id', 'section', 'published', 'draft', 'reviewState', 'submittedAt', 'refusalReason', 'paused', 'pauseReason', 'updatedAt'] as const;

export function parseOwnSpace(value: unknown): OwnSpace {
  if (!hasExactKeys(value, ownSpaceKeys)) {
    throw new PartnersContractError('An own space without exactly its ten keys');
  }
  const fields = readReviewFields(value, 'An own space');
  const { refusalReason, pauseReason } = value;

  if (!isOptionalReason(refusalReason, fields.reviewState === 'refused') || !isOptionalReason(pauseReason, fields.paused)) {
    throw new PartnersContractError('An own space whose reasons do not match its state');
  }
  return {
    id: fields.id,
    section: parseSection(value['section']),
    published: nullableContent(value['published']),
    draft: parsePartnerContent(value['draft']),
    reviewState: fields.reviewState,
    submittedAt: fields.submittedAt,
    refusalReason: typeof refusalReason === 'string' ? refusalReason : null,
    paused: fields.paused,
    pauseReason: typeof pauseReason === 'string' ? pauseReason : null,
    updatedAt: fields.updatedAt,
  };
}

const reviewItemKeys = ['id', 'section', 'name', 'owner', 'reviewState', 'submittedAt', 'paused', 'updatedAt', 'changes'] as const;

export function parseReviewItem(value: unknown): ReviewItem {
  if (!hasExactKeys(value, reviewItemKeys)) {
    throw new PartnersContractError('A review item without exactly its nine keys');
  }
  const fields = readReviewFields(value, 'A review item');
  const { name, changes } = value;

  if (!isText(name)) {
    throw new PartnersContractError('A review item without a name');
  }
  if ((fields.reviewState === 'pending') !== (changes !== null)) {
    throw new PartnersContractError('A review item with changes when not pending, or none when pending');
  }
  return {
    ...fields,
    section: parseSection(value['section']),
    name,
    owner: parseNickname(value['owner']),
    changes: changes === null ? null : parseChanges(changes),
  };
}

const reviewKeys = ['id', 'section', 'owner', 'reviewState', 'submittedAt', 'paused', 'pauseReason', 'updatedAt', 'published', 'proposed', 'changes'] as const;

export function parseReview(value: unknown): PartnerReview {
  if (!hasExactKeys(value, reviewKeys)) {
    throw new PartnersContractError('A review without exactly its eleven keys');
  }
  const fields = readReviewFields(value, 'A review');
  const { pauseReason, proposed, changes } = value;

  if (!isOptionalReason(pauseReason, fields.paused)) {
    throw new PartnersContractError('A review whose pause reason does not match its pause');
  }

  const pending = fields.reviewState === 'pending';

  if (pending !== (proposed !== null) || pending !== (changes !== null)) {
    throw new PartnersContractError('A review with a proposal when not pending, or none when pending');
  }
  return {
    ...fields,
    section: parseSection(value['section']),
    owner: parseNickname(value['owner']),
    pauseReason: typeof pauseReason === 'string' ? pauseReason : null,
    published: nullableContent(value['published']),
    proposed: nullableContent(proposed),
    changes: changes === null ? null : parseChanges(changes),
  };
}

function parseOverviewSection(value: unknown): OverviewSection {
  if (!hasExactKeys(value, ['id', 'name', 'partnerCount', 'partners']) || !isCount(value['partnerCount'])) {
    throw new PartnersContractError('An overview section without exactly its four keys and a count');
  }

  const section = parseSection({ id: value['id'], name: value['name'] });

  return { ...section, partnerCount: value['partnerCount'], partners: parseList(value['partners'], parsePartnerSummary, 'Section partners') };
}

/** `overview.default.json`, `overview.empty.json`. */
export function parseOverviewBody(data: unknown): PartnersOverview {
  if (!hasExactKeys(data, ['sections', 'couponCount', 'coupons']) || !isCount(data['couponCount'])) {
    throw new PartnersContractError('An overview body without exactly «sections», «couponCount» and «coupons»');
  }
  return {
    sections: parseList(data['sections'], parseOverviewSection, 'Sections'),
    couponCount: data['couponCount'],
    coupons: parseList(data['coupons'], parseCouponListing, 'Overview coupons'),
  };
}

/** `partners.default.json`, `partners.empty.json`. */
export function parsePartnerPage(data: unknown): PartnerPage {
  if (!hasExactKeys(data, ['partners', 'nextCursor']) || !isCursor(data['nextCursor'])) {
    throw new PartnersContractError('A list body without exactly «partners» and a cursor');
  }
  return { partners: parseList(data['partners'], parsePartnerSummary, 'Partners'), nextCursor: data['nextCursor'] };
}

/** `coupons.default.json`. */
export function parseCouponPage(data: unknown): CouponPage {
  if (!hasExactKeys(data, ['coupons', 'nextCursor']) || !isCursor(data['nextCursor'])) {
    throw new PartnersContractError('A coupons body without exactly «coupons» and a cursor');
  }
  return { coupons: parseList(data['coupons'], parseCouponListing, 'Coupons'), nextCursor: data['nextCursor'] };
}

/** `partner.default.json`: `{ "partner": … }`. */
export function parsePartnerBody(data: unknown): Partner {
  if (!hasExactKeys(data, ['partner'])) {
    throw new PartnersContractError('A partner body without exactly the key «partner»');
  }
  return parsePartner(data['partner']);
}

/** `mine.default.json`, `mine.none.json`. */
export function parseMySpaces(data: unknown): MySpaces {
  if (!hasExactKeys(data, ['spaces', 'canCreateIn'])) {
    throw new PartnersContractError('A body without exactly «spaces» and «canCreateIn»');
  }
  return {
    spaces: parseList(data['spaces'], parseOwnSpace, 'Own spaces'),
    canCreateIn: parseList(data['canCreateIn'], parseSection, 'Sections to create in'),
  };
}

/** `own-space.default.json`, `own-space.created.json`: `{ "space": … }`. */
export function parseOwnSpaceBody(data: unknown): OwnSpace {
  if (!hasExactKeys(data, ['space'])) {
    throw new PartnersContractError('A space body without exactly the key «space»');
  }
  return parseOwnSpace(data['space']);
}

/** `reviews.default.json`, `reviews.empty.json`. */
export function parseReviewQueue(data: unknown): ReviewQueue {
  if (!hasExactKeys(data, ['reviews', 'counts', 'nextCursor']) || !isCursor(data['nextCursor'])) {
    throw new PartnersContractError('A queue body without exactly «reviews», «counts» and a cursor');
  }

  const counts = data['counts'];

  if (!hasExactKeys(counts, ['pending', 'paused', 'all']) || !isCount(counts['pending']) || !isCount(counts['paused']) || !isCount(counts['all'])) {
    throw new PartnersContractError('A queue whose counts are not exactly three counts');
  }
  return {
    reviews: parseList(data['reviews'], parseReviewItem, 'Reviews'),
    counts: { pending: counts['pending'], paused: counts['paused'], all: counts['all'] },
    nextCursor: data['nextCursor'],
  };
}

/** `review.default.json`: `{ "review": … }`. */
export function parseReviewBody(data: unknown): PartnerReview {
  if (!hasExactKeys(data, ['review'])) {
    throw new PartnersContractError('A review body without exactly the key «review»');
  }
  return parseReview(data['review']);
}

/** A 204 sends no body; anything else is off-contract. */
export function parseNoContent(data: unknown): null {
  if (data !== null) {
    throw new PartnersContractError('A 204 with a body');
  }
  return null;
}

/** A coupon or product as a request sends it: `id` `null` when it is new. */
export interface CouponInput extends Omit<PartnerCoupon, 'id'> {
  readonly id: string | null;
}

export interface ProductInput {
  readonly id: string | null;
  readonly name: string;
  readonly description: string;
  readonly url: string | null;
}

/** The `content` of `POST /partners/mine` and `PUT /partners/mine/{id}`. */
export interface PartnerContentInput {
  readonly name: string;
  readonly headline: string;
  readonly description: string;
  readonly location: string;
  readonly delivery: string;
  readonly tags: readonly string[];
  readonly links: readonly PartnerLink[];
  readonly coupons: readonly CouponInput[];
  readonly products: readonly ProductInput[];
}

/** The draft as the next save sends it: without the image and the photos, which v1 never takes. */
export function contentInput(content: PartnerContent): PartnerContentInput {
  return {
    name: content.name,
    headline: content.headline,
    description: content.description,
    location: content.location,
    delivery: content.delivery,
    tags: content.tags,
    links: content.links,
    coupons: content.coupons,
    products: content.products.map(({ id, name, description, url }) => ({ id, name, description, url })),
  };
}

/** The best unexpired coupon of a list: the highest `percent`, then the first (contract, «Summary»). */
export function bestCouponOf(coupons: readonly PartnerCoupon[], today: string): BestCoupon | null {
  const best = coupons
    .filter((coupon) => coupon.validUntil === null || coupon.validUntil >= today)
    .reduce<PartnerCoupon | null>((top, coupon) => (top === null || coupon.percent > top.percent ? coupon : top), null);

  return best === null ? null : { percent: best.percent, code: best.code };
}

/**
 * The refusals of `contracts/partners/v1/` the screens tell apart, by status and exact `error`
 * string, never shown. `partnersContract.test.ts` pins them to the fixtures.
 */
export const partnerRefusals = {
  notFound: { status: 404, error: 'Not found.' },
  forbidden: { status: 403, error: 'This request cannot use partners.' },
  stale: { status: 409, error: 'The partner space changed since it was read.' },
  nicknameRequired: { status: 409, error: 'This account needs a nickname first.' },
  spaceExists: { status: 409, error: 'This account already has a space in this section.' },
  nothingToSubmit: { status: 409, error: 'There are no changes to submit.' },
  notPending: { status: 409, error: 'The partner space has nothing waiting for review.' },
} as const;

export type PartnerRefusal = keyof typeof partnerRefusals;

export function isPartnerRefusal(error: unknown, refusal: PartnerRefusal): boolean {
  const { status, error: text } = partnerRefusals[refusal];
  return isContractError(error, status, text);
}

/** The pt-BR text of each refusal and failure; the server's text is never shown. */
export const partnerFailureTexts = {
  notFound: 'Este parceiro não existe mais ou você não tem acesso a ele.',
  forbidden: 'Sua conta não pode fazer isso em Parceiros.',
  stale: 'Este espaço mudou em outra aba. Os dados foram atualizados: confira e salve de novo.',
  nicknameRequired: 'Escolha seu @apelido no Início antes de criar um espaço.',
  spaceExists: 'Você já tem um espaço nesta seção.',
  nothingToSubmit: 'Não há alterações para enviar à moderação.',
  notPending: 'Este espaço não está mais aguardando revisão.',
  invalidInput: invalidInputMessage,
  rateLimited: 'Muitas ações seguidas. Aguarde um minuto e tente de novo.',
  unavailable: 'Não foi possível concluir agora. Tente de novo em instantes.',
} as const;

const refusalOrder: readonly PartnerRefusal[] = ['notFound', 'forbidden', 'stale', 'nicknameRequired', 'spaceExists', 'nothingToSubmit', 'notPending'];

/** The pt-BR text for a failed partners request. */
export function partnerFailureMessage(error: unknown): string {
  const refusal = refusalOrder.find((candidate) => isPartnerRefusal(error, candidate));

  if (refusal !== undefined) {
    return partnerFailureTexts[refusal];
  }
  if (error instanceof HttpError && error.status === 400) {
    return partnerFailureTexts.invalidInput;
  }
  if (error instanceof HttpError && error.status === 429) {
    return partnerFailureTexts.rateLimited;
  }
  return partnerFailureTexts.unavailable;
}

/** The limits of «The model» and «Requests», in characters after NFC and trimming. */
export const partnerLimits = {
  name: { min: 2, max: 60 },
  headline: { min: 2, max: 80 },
  description: { min: 1, max: 600 },
  location: { min: 0, max: 60 },
  delivery: { min: 0, max: 60 },
  tag: { min: 2, max: 30 },
  linkLabel: { min: 1, max: 30 },
  linkUrl: { min: 1, max: 300 },
  couponScope: { min: 1, max: 80 },
  productName: { min: 1, max: 60 },
  productDescription: { min: 0, max: 200 },
  reason: { min: 1, max: 500 },
  tags: 5,
  links: 6,
  coupons: 10,
  products: 30,
} as const;

/** A text field of a space or a reason; only `description` keeps line breaks. */
export type PartnerTextField =
  | 'name'
  | 'headline'
  | 'description'
  | 'location'
  | 'delivery'
  | 'tag'
  | 'linkLabel'
  | 'couponScope'
  | 'productName'
  | 'productDescription'
  | 'reason';

/** Every error `partnerTextError` can return, with the field's limits filled in. */
export const partnerTextMessages = {
  empty: 'Preencha este campo.',
  short: (min: number) => `Use pelo menos ${String(min)} caracteres.`,
  long: (max: number) => `Use até ${String(max)} caracteres.`,
  character: 'Tem um caractere que não pode ser usado.',
} as const;

const hasForbiddenCharacter = (value: string, lineBreaks: boolean) => /[\p{Cc}\p{Cf}]/u.test(lineBreaks ? value.replaceAll('\n', '') : value);

/** Why a text cannot be sent in `field`, or `undefined`. */
export function partnerTextError(field: PartnerTextField, value: string): string | undefined {
  const { min, max } = partnerLimits[field];
  const length = textLength(value);

  if (length === 0 && min > 0) {
    return partnerTextMessages.empty;
  }
  if (length < min) {
    return partnerTextMessages.short(min);
  }
  if (length > max) {
    return partnerTextMessages.long(max);
  }
  return hasForbiddenCharacter(cleanText(value), field === 'description') ? partnerTextMessages.character : undefined;
}

export const couponMessages = {
  code: 'Use de 3 a 20 letras maiúsculas ou números, sem espaço.',
  percent: 'Use um número inteiro de 1 a 100.',
  repeated: 'Este código já está em outro cupom.',
} as const;

/** Why a coupon code cannot be sent, or `undefined`; `others` are the codes of the space's other coupons. */
export function couponCodeError(value: string, others: readonly string[] = []): string | undefined {
  const code = value.trim();

  if (!couponCodePattern.test(code)) {
    return couponMessages.code;
  }
  return others.includes(code) ? couponMessages.repeated : undefined;
}

export function couponPercentError(value: number): string | undefined {
  return isPercent(value) ? undefined : couponMessages.percent;
}

export const linkUrlMessage = 'Use um endereço completo que comece com https://.';

export function linkUrlError(value: string): string | undefined {
  return isHttpsUrl(value.trim()) ? undefined : linkUrlMessage;
}
