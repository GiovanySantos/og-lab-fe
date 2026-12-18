import { type InfiniteData, useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { requestJson } from '../../../lib/http';
import { withQuery } from '../../diarios/api/diaryDates';
import { partnerPaths } from './partnerPaths';
import {
  type CouponListing,
  type CouponPage,
  type Partner,
  type PartnerPage,
  type PartnerSectionId,
  type PartnerSummary,
  type PartnersOverview,
  parseCouponPage,
  parseNoContent,
  parseOverviewBody,
  parsePartnerBody,
  parsePartnerPage,
} from './partnersContract';

/** What a partners list asks for: a section (or every section the reader views) and a search. */
export interface PartnerListQuery {
  readonly section: PartnerSectionId | null;
  readonly q: string;
}

/**
 * The members' readings. Every partners key starts with `partners`, so a write anywhere in
 * Parceiros (an approval, a pause) can read them all again with `partnerKeys.all`.
 */
export const partnerKeys = {
  all: ['partners'] as const,
  overview: ['partners', 'overview'] as const,
  lists: ['partners', 'list'] as const,
  list: (query: PartnerListQuery) => ['partners', 'list', query.section, query.q] as const,
  coupons: (section: PartnerSectionId | null) => ['partners', 'coupons', section] as const,
  partner: (id: string) => ['partners', 'partner', id] as const,
};

/** The first page of a list: no cursor. */
const firstPage: string | null = null;

/** The contract's limit for `q`, in characters after NFC and trimming. */
export const partnerSearchMax = 80;

/** Writes are never cancelled from the screen: once sent, their answer always lands. */
function writeSignal(): AbortSignal {
  return new AbortController().signal;
}

/** The words of a search as the contract takes them: NFC, trimmed, at most 80 characters. */
export function searchWords(value: string): string {
  return Array.from(value.normalize('NFC').trim()).slice(0, partnerSearchMax).join('').trim();
}

export const partnersApi = {
  overview: (signal: AbortSignal): Promise<PartnersOverview> =>
    requestJson('GET', partnerPaths.overview, { parse: parseOverviewBody, signal }),
  list: (query: PartnerListQuery, cursor: string | null, signal: AbortSignal): Promise<PartnerPage> =>
    requestJson('GET', withQuery(partnerPaths.list, { section: query.section, q: searchWords(query.q), cursor }), {
      parse: parsePartnerPage,
      signal,
    }),
  coupons: (section: PartnerSectionId | null, cursor: string | null, signal: AbortSignal): Promise<CouponPage> =>
    requestJson('GET', withQuery(partnerPaths.coupons, { section, cursor }), { parse: parseCouponPage, signal }),
  read: (id: string, signal: AbortSignal): Promise<Partner> =>
    requestJson('GET', partnerPaths.partner(id), { parse: parsePartnerBody, signal }),
  /** «Reportar um problema com o parceiro»: one open report per member and space; a repeat changes nothing. */
  report: (id: string, text: string): Promise<null> =>
    requestJson('POST', partnerPaths.reports(id), { body: { text }, parse: parseNoContent, signal: writeSignal() }),
};

/** The entrance: each section the reader views with its first partners, and the best coupons. */
export function usePartnersOverview() {
  return useQuery({
    queryKey: partnerKeys.overview,
    queryFn: ({ signal }) => partnersApi.overview(signal),
  });
}

/** A section's partners, or a search, by name, a page at a time as it scrolls. */
export function usePartnerList(query: PartnerListQuery) {
  return useInfiniteQuery({
    queryKey: partnerKeys.list(query),
    initialPageParam: firstPage,
    queryFn: ({ pageParam, signal }) => partnersApi.list(query, pageParam, signal),
    getNextPageParam: (page: PartnerPage) => page.nextCursor,
  });
}

/** Every unexpired coupon, the highest first, a page at a time as it scrolls. */
export function usePartnerCoupons(section: PartnerSectionId | null) {
  return useInfiniteQuery({
    queryKey: partnerKeys.coupons(section),
    initialPageParam: firstPage,
    queryFn: ({ pageParam, signal }) => partnersApi.coupons(section, pageParam, signal),
    getNextPageParam: (page: CouponPage) => page.nextCursor,
  });
}

/** A partner's page as members see it. */
export function usePartner(id: string) {
  return useQuery({
    queryKey: partnerKeys.partner(id),
    queryFn: ({ signal }) => partnersApi.read(id, signal),
  });
}

/** Every partner loaded, in the list's order. */
export function listedPartners(data: InfiniteData<PartnerPage> | undefined): readonly PartnerSummary[] {
  return data === undefined ? [] : data.pages.flatMap((page) => page.partners);
}

/** Every coupon loaded, in the list's order. */
export function listedCoupons(data: InfiniteData<CouponPage> | undefined): readonly CouponListing[] {
  return data === undefined ? [] : data.pages.flatMap((page) => page.coupons);
}
