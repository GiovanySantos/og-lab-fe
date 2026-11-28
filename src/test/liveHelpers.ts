import { type JsonBodyType, HttpResponse, http } from 'msw';

import { academyPaths } from '../features/academia/api/academyQueries';
import { type FakeMeetingClient, createFakeMeetingClient } from '../features/live/fakeMeetingClient';
import type { MeetingClientFactory, MeetingJoinRequest } from '../features/live/meetingClient';
import { liveClassPagePath, liveJoinPattern } from '../features/live/livePaths';
import { server } from './server';

/** The `live` class of `contracts/academy/v1/live-classes.default.json`. */
export const liveClassId = 'lvc_4h7q1r';
/** The first `scheduled` class of the same fixture. */
export const scheduledClassId = 'lvc_8n2w5t';

export const liveClassPage = liveClassPagePath(liveClassId);

/** A factory of fake meeting clients that remembers each client and each request it got. */
export function fakeMeetingFactory() {
  const clients: FakeMeetingClient[] = [];
  const requests: MeetingJoinRequest[] = [];
  const factory: MeetingClientFactory = (host) => {
    const client = createFakeMeetingClient(host, {
      onJoin: (request) => {
        requests.push(request);
      },
    });
    clients.push(client);
    return client;
  };

  const current = (): FakeMeetingClient => {
    const client = clients.at(-1);
    if (client === undefined) {
      throw new Error('No meeting client was built');
    }
    return client;
  };

  return { factory, clients, requests, current };
}

/** Counts the requests to an endpoint, then lets the next handler answer them. */
export function countRequests(method: 'get' | 'post', path: string): () => number {
  let count = 0;
  server.use(
    http[method](path, () => {
      count += 1;
    }),
  );
  return () => count;
}

export const countJoins = () => countRequests('post', liveJoinPattern);
export const countListReads = () => countRequests('get', academyPaths.liveClasses);

interface Fixture {
  readonly status: number;
  readonly body: JsonBodyType;
  readonly headers?: Readonly<Record<string, string>>;
}

/** Answers the join with `fixture` only once `release` is called, to observe the sent state. */
export function holdJoin(fixture: Fixture) {
  let release = (): void => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });

  server.use(
    http.post(liveJoinPattern, async () => {
      await gate;
      return HttpResponse.json(fixture.body, { status: fixture.status, headers: fixture.headers ?? {} });
    }),
  );
  return { release: () => { release(); } };
}

/** Answers the join with `fixture` at once. */
export function answerJoin(fixture: Fixture): void {
  server.use(
    http.post(liveJoinPattern, () =>
      HttpResponse.json(fixture.body, { status: fixture.status, headers: fixture.headers ?? {} }),
    ),
  );
}
