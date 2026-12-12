import { describe, expect, it } from 'vitest';

import { arrivedText, type FeedPage, freshnessDelayMs, mergeFeedChanges } from './feedChanges';

interface Item {
  readonly id: string;
  readonly createdAt: string;
  readonly text: string;
}

const at = (minute: number) => `2026-12-12T10:${String(minute).padStart(2, '0')}:00.000Z`;
const item = (id: string, minute: number, text = id): Item => ({ id, createdAt: at(minute), text });

function feed(...pages: FeedPage<Item>[]) {
  return { pages, pageParams: pages.map((_, index) => (index === 0 ? null : `p${String(index)}`)) };
}

const texts = (pages: readonly FeedPage<Item>[]) => pages.map((page) => page.messages.map((message) => message.text));

describe('merging a feed’s changes', () => {
  it('appends a new message to the newest page and replaces an edited one in place', () => {
    const data = feed({ messages: [item('a', 1), item('b', 2)], nextBefore: null });
    const merged = mergeFeedChanges(data, { messages: [item('a', 1, 'a editada'), item('c', 3)], deletedIds: [] });

    expect(texts(merged.data.pages)).toEqual([['a editada', 'b', 'c']]);
    expect(merged.added.map((message) => message.id)).toEqual(['c']);
    expect(merged.data.pageParams).toEqual([null]);
  });

  it('removes a deleted message from whichever page holds it, and ignores an id it never held', () => {
    const data = feed({ messages: [item('c', 3), item('d', 4)], nextBefore: 'p1' }, { messages: [item('a', 1), item('b', 2)], nextBefore: null });
    const merged = mergeFeedChanges(data, { messages: [], deletedIds: ['b', 'zz'] });

    expect(texts(merged.data.pages)).toEqual([['c', 'd'], ['a']]);
    expect(merged.added).toEqual([]);
  });

  it('keeps out a message that belongs to an older page not loaded yet', () => {
    const data = feed({ messages: [item('c', 3), item('d', 4)], nextBefore: 'p1' });
    const merged = mergeFeedChanges(data, { messages: [item('a', 1, 'antiga editada'), item('e', 5)], deletedIds: [] });

    expect(texts(merged.data.pages)).toEqual([['c', 'd', 'e']]);
    expect(merged.added.map((message) => message.id)).toEqual(['e']);
  });

  it('takes any message into a feed with no older page, in order', () => {
    const data = feed({ messages: [item('c', 3)], nextBefore: null });
    const merged = mergeFeedChanges(data, { messages: [item('a', 1)], deletedIds: [] });

    expect(texts(merged.data.pages)).toEqual([['a', 'c']]);
  });

  it('fills an empty feed, and leaves out a message posted and deleted since', () => {
    const merged = mergeFeedChanges(feed({ messages: [], nextBefore: null }), {
      messages: [item('a', 1), item('b', 2)],
      deletedIds: ['b'],
    });

    expect(texts(merged.data.pages)).toEqual([['a']]);
  });

  it('orders messages of the same instant by id', () => {
    const merged = mergeFeedChanges(feed({ messages: [item('b', 1)], nextBefore: null }), { messages: [item('a', 1)], deletedIds: [] });

    expect(texts(merged.data.pages)).toEqual([['a', 'b']]);
  });

  it('changes nothing in a feed with no pages', () => {
    const merged = mergeFeedChanges(feed(), { messages: [item('a', 1)], deletedIds: [] });

    expect(merged.data.pages).toEqual([]);
    expect(merged.added).toHaveLength(1);
  });
});

describe('how often an open feed asks', () => {
  it('asks every 5 s after a change, then less and less often, never past a minute', () => {
    expect(freshnessDelayMs(0)).toBe(5_000);
    expect(freshnessDelayMs(119_999)).toBe(5_000);
    expect(freshnessDelayMs(120_000)).toBe(15_000);
    expect(freshnessDelayMs(300_000)).toBe(30_000);
    expect(freshnessDelayMs(600_000)).toBe(60_000);
    expect(freshnessDelayMs(86_400_000)).toBe(60_000);
  });

  it('announces what arrived in pt-BR', () => {
    expect(arrivedText(1)).toBe('1 nova mensagem.');
    expect(arrivedText(3)).toBe('3 novas mensagens.');
  });
});
