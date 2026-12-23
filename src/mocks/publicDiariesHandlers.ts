import { HttpResponse, type JsonBodyType, http } from 'msw';

import publicDiariesDefault from '../../contracts/diaries/v1/public-diaries.default.json';
import publicNotFound from '../../contracts/diaries/v1/public-not-found.json';
import publicRateLimited from '../../contracts/diaries/v1/public-rate-limited.json';
import unavailable from '../../contracts/diaries/v1/unavailable.json';
import { publicDiaryPaths } from '../features/diarios/public/publicDiariesApi';
import { mockFeedChanges, mockPublicDiaries, mockPublicMessages } from './diariesHandlers';
import { fixtureResponse } from './sessionHandlers';

/**
 * The public routes of `contracts/diaries/v1/`. `default`: the public diaries of the diaries
 * mock (`diaries` scenario), with their messages; `empty`: none; `many`: 45 more public diaries,
 * so the list loads in three pages as it scrolls; `not-found`: the list as `default`, every diary
 * and feed answers `public-not-found.json`; `rate-limited`: every route answers the per-IP 429;
 * `error`: every route answers 503. A members-only or unknown diary always answers
 * `public-not-found.json`, as og-lab-be does.
 */
export type PublicDiariesScenario = 'default' | 'empty' | 'many' | 'not-found' | 'rate-limited' | 'error';

const scenarios: readonly PublicDiariesScenario[] = ['default', 'empty', 'many', 'not-found', 'rate-limited', 'error'];

export function readPublicDiariesScenario(value: string | null): PublicDiariesScenario {
  return scenarios.find((scenario) => scenario === value) ?? 'default';
}

/** The headers every public answer pins (contract, «Format»): no cache, no indexing. */
const publicHeaders = publicDiariesDefault.headers;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const listPageSize = 20;
const feedPageSize = 30;

const uuid = (n: number) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;
const strainPool = ['Northern Lights', 'Blue Dream', 'Gorilla Glue', 'Jack Herer', 'Amnesia Haze', 'Durban Poison'];
const ownerPool = ['cobalo', 'zion', 'clorofilhas', 'ganjalf', 'stoned', 'aninha'];

/** `many`: 45 public diaries with no messages, besides the store's. */
const manyPublic = Array.from({ length: 45 }, (_, index) => {
  const created = new Date(Date.UTC(2026, 10, 25, 12) - index * 8 * 60 * 60 * 1000).toISOString();
  return {
    id: uuid(0x3000 + index),
    title: `Diário público ${String(index + 1)}`,
    strains: [strainPool[index % strainPool.length] ?? 'Skunk #1'],
    owner: { nickname: ownerPool[index % ownerPool.length] ?? 'zion' },
    createdAt: created,
    lastActivityAt: created,
  };
});

function plain(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');
}

const cursorOf = (offset: number) => `p${String(offset)}`;

function offsetOf(cursor: string | null): number | null {
  if (cursor === null) {
    return 0;
  }
  const match = /^p(\d{1,6})$/.exec(cursor);
  return match === null ? null : Number(match[1]);
}

/** Each query key at most once, and no other key (contract, «Requests»). */
function onlyKeys(url: URL, allowed: readonly string[]): boolean {
  const keys = [...url.searchParams.keys()];
  return keys.every((key) => allowed.includes(key)) && new Set(keys).size === keys.length;
}

const answer = (body: JsonBodyType) => HttpResponse.json(body, { headers: publicHeaders });

/**
 * The public, read-only routes, for development and tests. They read no token and no cookie:
 * they answer the same whoever asks. Registered before the member routes, whose `/diaries/:id`
 * would otherwise take `/diaries/public`.
 */
export function publicDiariesHandlers(scenario: PublicDiariesScenario = 'default') {
  const diaries = () => {
    if (scenario === 'empty') {
      return [];
    }
    const all = scenario === 'many' ? [...mockPublicDiaries(), ...manyPublic] : mockPublicDiaries();
    return all.sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt) || a.id.localeCompare(b.id));
  };

  const refused = (): Response | null => {
    if (scenario === 'error') {
      return fixtureResponse(unavailable);
    }
    return scenario === 'rate-limited' ? fixtureResponse(publicRateLimited) : null;
  };

  const findDiary = (id: string) =>
    scenario === 'not-found' || !uuidPattern.test(id) ? undefined : diaries().find((diary) => diary.id === id);

  return [
    http.get(publicDiaryPaths.list, ({ request }) => {
      const early = refused();

      if (early !== null) {
        return early;
      }

      const url = new URL(request.url);
      const q = (url.searchParams.get('q') ?? '').normalize('NFC').trim();
      const offset = offsetOf(url.searchParams.get('cursor'));

      if (!onlyKeys(url, ['q', 'cursor']) || Array.from(q).length > 80 || offset === null) {
        return fixtureResponse(publicNotFound);
      }

      const needle = plain(q.replace(/^@/, ''));
      const matching = diaries().filter(
        (diary) =>
          needle === '' ||
          [diary.owner.nickname, diary.title, ...diary.strains].some((field) => plain(field).includes(needle)),
      );
      const next = offset + listPageSize < matching.length ? cursorOf(offset + listPageSize) : null;

      return answer({ diaries: matching.slice(offset, offset + listPageSize), nextCursor: next });
    }),
    http.get(`${publicDiaryPaths.list}/:id`, ({ request, params }) => {
      const early = refused();

      if (early !== null) {
        return early;
      }

      const diary = findDiary(typeof params['id'] === 'string' ? params['id'] : '');

      return diary === undefined || new URL(request.url).search !== ''
        ? fixtureResponse(publicNotFound)
        : answer({ diary });
    }),
    http.get(`${publicDiaryPaths.list}/:id/messages`, ({ request, params }) => {
      const early = refused();

      if (early !== null) {
        return early;
      }

      const url = new URL(request.url);
      const diary = findDiary(typeof params['id'] === 'string' ? params['id'] : '');
      const before = offsetOf(url.searchParams.get('before'));

      if (diary === undefined || !onlyKeys(url, ['before']) || before === null) {
        return fixtureResponse(publicNotFound);
      }

      // Newest first by offset; each page is sent oldest first (readings chosen 2).
      const newestFirst = mockPublicMessages(diary.id).reverse();
      const page = newestFirst.slice(before, before + feedPageSize).reverse();
      const next = before + feedPageSize < newestFirst.length ? cursorOf(before + feedPageSize) : null;

      return answer({ messages: page, nextBefore: next });
    }),
    http.get(`${publicDiaryPaths.list}/:id/changes`, ({ request, params }) => {
      const early = refused();

      if (early !== null) {
        return early;
      }

      const url = new URL(request.url);
      const diary = findDiary(typeof params['id'] === 'string' ? params['id'] : '');
      const changes =
        diary === undefined || !onlyKeys(url, ['since']) ? null : mockFeedChanges(diary.id, url.searchParams.get('since'));

      if (changes === null) {
        return fixtureResponse(publicNotFound);
      }
      // A message left with no text has no public shape: it leaves the public feed (readings chosen 19).
      return answer({
        ...changes,
        deletedIds: [...changes.deletedIds, ...changes.messages.filter((message) => message.text === '').map((message) => message.id)],
        messages: changes.messages.filter((message) => message.text !== '').map((message) => ({
          id: message.id,
          author: { nickname: message.author },
          text: message.text,
          createdAt: message.createdAt,
          editedAt: message.editedAt,
        })),
      });
    }),
  ];
}
