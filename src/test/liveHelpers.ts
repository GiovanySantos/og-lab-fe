import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type JsonBodyType, HttpResponse, http } from 'msw';

import liveClassesDefault from '../../contracts/academy/v1/live-classes.default.json';
import { academyPaths } from '../features/academia/api/academyQueries';
import { type FakeMeetingClient, createFakeMeetingClient } from '../features/live/fakeMeetingClient';
import type { MeetingClientFactory, MeetingJoinRequest } from '../features/live/meetingClient';
import { liveClassPagePath, liveJoinPattern } from '../features/live/livePaths';
import { renderAcademiaRoute } from './renderRoute';
import { server } from './server';

/** The `live` class of `contracts/academy/v1/live-classes.default.json`. */
export const liveClassId = 'lvc_4h7q1r';
/** The first `scheduled` class of the same fixture. */
export const scheduledClassId = 'lvc_8n2w5t';

export const liveClassPage = liveClassPagePath(liveClassId);

export const joinText = 'Entrar na aula';

/** The «Sala da aula» panel, a section named by its h2. */
export function roomPanel(): HTMLElement {
  return screen.getByRole('region', { name: 'Sala da aula' });
}

/** The panel's status region, which exists from the first render. */
export function roomStatus(): HTMLElement {
  return within(roomPanel()).getByRole('status');
}

export function roomHeading(): HTMLElement {
  return screen.getByRole('heading', { level: 2, name: 'Sala da aula' });
}

/** Opens the live class page with a fake meeting client and waits for «Entrar na aula». */
export async function openLiveClass(meeting = fakeMeetingFactory()) {
  const user = userEvent.setup();
  const rendered = renderAcademiaRoute(liveClassPage, { meetingClient: meeting.factory });

  await screen.findByRole('button', { name: joinText });
  return { ...rendered, user, meeting };
}

/** Joins through the fake client and waits for state 8. */
export async function joinLiveClass(meeting = fakeMeetingFactory()) {
  const opened = await openLiveClass(meeting);

  await opened.user.click(screen.getByRole('button', { name: joinText }));
  await within(roomPanel()).findByText('Conectando à sala da aula…');
  return opened;
}

/** The default class list without the class `id`, as after it ended. */
export function listWithout(id: string) {
  return http.get(academyPaths.liveClasses, () =>
    HttpResponse.json({
      liveClasses: liveClassesDefault.body.liveClasses.filter((liveClass) => liveClass.id !== id),
    }),
  );
}

/** The default class list with the class `id` in another status. */
export function listWith(id: string, changes: { readonly status: 'live' | 'scheduled' }) {
  return http.get(academyPaths.liveClasses, () =>
    HttpResponse.json({
      liveClasses: liveClassesDefault.body.liveClasses.map((liveClass) =>
        liveClass.id === id ? { ...liveClass, ...changes } : liveClass,
      ),
    }),
  );
}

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
