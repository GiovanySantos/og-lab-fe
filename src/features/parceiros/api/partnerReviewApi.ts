import { type InfiniteData, type QueryClient, useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { requestJson } from '../../../lib/http';
import { withQuery } from '../../diarios/api/diaryDates';
import { partnerPaths } from './partnerPaths';
import { type PartnerReview, type ReviewItem, type ReviewQueue, parseReviewBody, parseReviewQueue } from './partnersContract';

/** The queue's filters (contract, readings chosen 6): «Para revisar», «Pausados», «Todos». */
export type ReviewFilter = 'pending' | 'paused' | 'all';

export const partnerReviewKeys = {
  all: ['partners', 'reviews'] as const,
  queues: ['partners', 'reviews', 'queue'] as const,
  queue: (filter: ReviewFilter) => ['partners', 'reviews', 'queue', filter] as const,
  review: (id: string) => ['partners', 'reviews', 'review', id] as const,
};

/** The first page of the queue: no cursor. */
const firstPage: string | null = null;

/** Writes are never cancelled from the screen: once sent, their answer always lands. */
function writeSignal(): AbortSignal {
  return new AbortController().signal;
}

function queuePath(filter: ReviewFilter, cursor: string | null): string {
  // `pending` is the server's default, so it is never written.
  return withQuery(partnerPaths.reviews, { filter: filter === 'pending' ? null : filter, cursor });
}

/** The moderation's queue under `filter`, a page at a time, with the three counts. */
export function useReviewQueue(filter: ReviewFilter) {
  return useInfiniteQuery({
    queryKey: partnerReviewKeys.queue(filter),
    initialPageParam: firstPage,
    queryFn: ({ pageParam, signal }) => requestJson('GET', queuePath(filter, pageParam), { parse: parseReviewQueue, signal }),
    getNextPageParam: (page: ReviewQueue) => page.nextCursor,
  });
}

export function useReview(id: string) {
  return useQuery({
    queryKey: partnerReviewKeys.review(id),
    queryFn: ({ signal }) => partnerReviewApi.read(id, signal),
  });
}

/** Every item loaded, in the queue's order. */
export function queuedReviews(data: InfiniteData<ReviewQueue> | undefined): readonly ReviewItem[] {
  return data === undefined ? [] : data.pages.flatMap((page) => page.reviews);
}

/** Each decision and pause sends the `updatedAt` of the review as the moderator last read it. */
export const partnerReviewApi = {
  read: (id: string, signal: AbortSignal): Promise<PartnerReview> =>
    requestJson('GET', partnerPaths.review(id), { parse: parseReviewBody, signal }),
  approve: (review: PartnerReview): Promise<PartnerReview> =>
    requestJson('POST', partnerPaths.decision(review.id), {
      body: { decision: 'approve', reason: null, expectedUpdatedAt: review.updatedAt },
      parse: parseReviewBody,
      signal: writeSignal(),
    }),
  refuse: (review: PartnerReview, reason: string): Promise<PartnerReview> =>
    requestJson('POST', partnerPaths.decision(review.id), {
      body: { decision: 'refuse', reason, expectedUpdatedAt: review.updatedAt },
      parse: parseReviewBody,
      signal: writeSignal(),
    }),
  pause: (review: PartnerReview, reason: string | null): Promise<PartnerReview> =>
    requestJson('PUT', partnerPaths.pause(review.id), {
      body: { paused: reason !== null, reason, expectedUpdatedAt: review.updatedAt },
      parse: parseReviewBody,
      signal: writeSignal(),
    }),
};

/** A review the server answered with: its own reading, and the queues read again for their counts. */
export function storeReview(queryClient: QueryClient, updated: PartnerReview): void {
  queryClient.setQueryData(partnerReviewKeys.review(updated.id), updated);
  void queryClient.invalidateQueries({ queryKey: partnerReviewKeys.queues });
}
