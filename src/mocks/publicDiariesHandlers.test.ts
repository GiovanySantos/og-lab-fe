import { getResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import diariesDefault from '../../contracts/diaries/v1/diaries.default.json';
import publicNotFound from '../../contracts/diaries/v1/public-not-found.json';
import publicRateLimited from '../../contracts/diaries/v1/public-rate-limited.json';
import {
  parsePublicDiaryBody,
  parsePublicDiaryPage,
  parsePublicMessageChanges,
  parsePublicMessagePage,
} from '../features/diarios/public/publicDiariesContract';
import { mockPostAs, resetMockDiaries } from './diariesHandlers';
import { type PublicDiariesScenario, publicDiariesHandlers, readPublicDiariesScenario } from './publicDiariesHandlers';

const northern = diariesDefault.body.diaries[0]?.id ?? '';
const membersOnly = diariesDefault.body.diaries[1]?.id ?? '';

async function get(path: string, scenario: PublicDiariesScenario = 'default') {
  const response = await getResponse(publicDiariesHandlers(scenario), new Request(new URL(path, window.location.origin)));
  if (response === undefined) {
    throw new Error(`No handler answered ${path}`);
  }
  const body: unknown = await response.json();
  return { status: response.status, headers: response.headers, body };
}

describe('the public diaries mock against contracts/diaries/v1', () => {
  it('lists a public feed’s changes, in the public shape, and refuses anything else alike', async () => {
    resetMockDiaries();
    const posted = mockPostAs(northern, 'zion', 'Nova');
    const changes = parsePublicMessageChanges((await get(`/diaries/public/${northern}/changes?since=0`)).body);

    expect(changes.messages.map((item) => item.id)).toEqual([posted]);
    expect(parsePublicMessageChanges((await get(`/diaries/public/${northern}/changes`)).body).feedVersion).toBe('1');
    for (const path of [`/diaries/public/${membersOnly}/changes`, `/diaries/public/${northern}/changes?since=x`, `/diaries/public/${northern}/changes?q=a`]) {
      expect((await get(path)).body, path).toEqual(publicNotFound.body);
    }
    expect((await get(`/diaries/public/${northern}/changes`, 'rate-limited')).status).toBe(429);
  });

  it('reads its scenario from the query, falling back to the default', () => {
    expect(readPublicDiariesScenario('many')).toBe('many');
    expect(readPublicDiariesScenario('not-found')).toBe('not-found');
    expect(readPublicDiariesScenario('x')).toBe('default');
  });

  it('lists only public diaries, with the public headers, and searches them', async () => {
    const list = await get('/diaries/public');
    expect(list.headers.get('X-Robots-Tag')).toBe('noindex, nofollow, noarchive, nosnippet, noimageindex');
    expect(list.headers.get('Cache-Control')).toBe('no-store');
    const page = parsePublicDiaryPage(list.body);
    expect(page.diaries.map((diary) => diary.id)).toContain(northern);
    expect(page.diaries.map((diary) => diary.id)).not.toContain(membersOnly);

    const found = parsePublicDiaryPage((await get('/diaries/public?q=%40ZION')).body);
    expect(found.diaries.map((diary) => diary.title)).toEqual(['Zion: solo vivo']);
  });

  it('pages the many scenario and refuses unknown keys', async () => {
    const first = parsePublicDiaryPage((await get('/diaries/public', 'many')).body);
    expect(first.diaries).toHaveLength(20);
    expect(first.nextCursor).toBe('p20');
    const third = parsePublicDiaryPage((await get('/diaries/public?cursor=p40', 'many')).body);
    expect(third.nextCursor).toBeNull();
    expect((await get('/diaries/public?scope=mine')).status).toBe(404);
    expect((await get('/diaries/public?q=a&q=b')).status).toBe(404);
    expect((await get('/diaries/public?cursor=zz')).status).toBe(404);
  });

  it('reads a public diary and its feed, and answers 404 alike for private, unknown and malformed ids', async () => {
    expect(parsePublicDiaryBody((await get(`/diaries/public/${northern}`)).body).id).toBe(northern);
    const feed = parsePublicMessagePage((await get(`/diaries/public/${northern}/messages`)).body);
    expect(feed.messages.length).toBeGreaterThan(0);

    for (const id of [membersOnly, '00000000-0000-4000-8000-00000000ffff', 'x']) {
      expect(await get(`/diaries/public/${id}`)).toMatchObject({ status: 404, body: publicNotFound.body });
      expect((await get(`/diaries/public/${id}/messages`)).status).toBe(404);
    }
    expect((await get(`/diaries/public/${northern}?x=1`)).status).toBe(404);
    expect((await get(`/diaries/public/${northern}/messages?before=p1&x=1`)).status).toBe(404);
    expect((await get(`/diaries/public/${northern}`, 'not-found')).status).toBe(404);
  });

  it('pages a long feed', async () => {
    resetMockDiaries('default', 'many');
    const newest = parsePublicMessagePage((await get(`/diaries/public/${northern}/messages`)).body);
    expect(newest.messages).toHaveLength(30);
    expect(newest.nextBefore).toBe('p30');
  });

  it('answers the empty, rate-limited and error scenarios', async () => {
    expect(parsePublicDiaryPage((await get('/diaries/public', 'empty')).body).diaries).toEqual([]);
    expect(await get('/diaries/public', 'rate-limited')).toMatchObject({ status: 429, body: publicRateLimited.body });
    expect((await get(`/diaries/public/${northern}`, 'rate-limited')).headers.get('Retry-After')).toBe('60');
    expect((await get(`/diaries/public/${northern}/messages`, 'error')).status).toBe(503);
  });
});
