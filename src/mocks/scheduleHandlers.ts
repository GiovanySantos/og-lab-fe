import { HttpResponse, delay, http } from 'msw';

import forbidden from '../../contracts/academy/v1/forbidden.json';
import invalidInput from '../../contracts/academy/v1/invalid-input.json';
import busy from '../../contracts/academy/v1/live-class-schedule.busy.json';
import scheduleError from '../../contracts/academy/v1/live-class-schedule.error.json';
import hostBusy from '../../contracts/academy/v1/live-class-schedule.host-busy.json';
import hostUnfit from '../../contracts/academy/v1/live-class-schedule.host-unfit.json';
import hostUnknown from '../../contracts/academy/v1/live-class-schedule.host-unknown.json';
import meetingMissing from '../../contracts/academy/v1/live-class-schedule.meeting-missing.json';
import notStartable from '../../contracts/academy/v1/live-class-schedule.not-startable.json';
import notStarted from '../../contracts/academy/v1/live-class-schedule.not-started.json';
import stale from '../../contracts/academy/v1/live-class-schedule.stale.json';
import start from '../../contracts/academy/v1/live-class-schedule.start.json';
import started from '../../contracts/academy/v1/live-class-schedule.started.json';
import zoomEmailInUse from '../../contracts/academy/v1/live-class-schedule.zoom-email-in-use.json';
import zoomEmailTaken from '../../contracts/academy/v1/live-class-schedule.zoom-email-taken.json';
import zoomUnavailable from '../../contracts/academy/v1/live-class-schedule.zoom-unavailable.json';
import noContent from '../../contracts/academy/v1/no-content.json';
import notFound from '../../contracts/academy/v1/not-found.json';
import { schedulePageId } from '../features/academia/schedule/scheduleAccess';
import { schedulePaths } from '../features/academia/schedule/scheduleApi';
import { hasExactKeys } from '../lib/json';
import { mockAccessCheck, refuseRequest } from './accessCheck';
import { decide } from './accessStore';
import { isMockAdmin } from './mockDirectory';
import { routePattern } from './routePattern';
import * as store from './scheduleStore';
import {
  type ContractFixture,
  type SessionScenario,
  bearerToken,
  fixtureResponse,
  mockAccountOf,
  noContentResponse,
} from './sessionHandlers';

/**
 * `empty`: no class; `error`: every route answers 503; `zoom-error`: Zoom never answers a write;
 * `not-set-up`: this environment has no Zoom variables. In the others, a word in what is typed
 * asks for a refusal of Zoom's: an e-mail with `fora` is unknown there and one with `travado`
 * is unfit; a title with `ocupada` finds the class busy, on an edit one with `sumida` finds no
 * meeting.
 */
export type ScheduleScenario = 'default' | 'empty' | 'error' | 'zoom-error' | 'not-set-up';

const scenarios: readonly ScheduleScenario[] = ['default', 'empty', 'error', 'zoom-error', 'not-set-up'];

export function readScheduleScenario(value: string | null): ScheduleScenario {
  return scenarios.find((scenario) => scenario === value) ?? 'default';
}

interface ScheduleScenarios {
  readonly schedule: ScheduleScenario;
  readonly session?: SessionScenario | undefined;
}

interface Call {
  readonly request: Request;
  readonly id: string;
  readonly actor: store.Actor;
}

const refusals: Readonly<Record<store.ScheduleRefusal, ContractFixture>> = {
  notFound,
  invalidInput,
  stale,
  started,
  notStartable,
  notStarted,
  hostBusy,
  zoomEmailTaken,
  zoomEmailInUse,
};

const draftKeys = ['title', 'startsAt', 'durationMinutes'];
const startPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00[+-]\d{2}:\d{2}$/;

function json(body: unknown, status = 200) {
  return new HttpResponse(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

async function readBody(request: Request, keys: readonly string[]) {
  const data: unknown = await request.json().catch(() => null);
  return hasExactKeys(data, keys) ? data : null;
}

function readDraft(data: Readonly<Record<string, unknown>> | null): store.Draft | null {
  const title = data?.['title'];
  const startsAt = data?.['startsAt'];
  const durationMinutes = data?.['durationMinutes'];

  return typeof title === 'string' &&
    title.trim() !== '' &&
    title.length <= 80 &&
    typeof startsAt === 'string' &&
    startPattern.test(startsAt) &&
    typeof durationMinutes === 'number'
    ? { title, startsAt, durationMinutes }
    : null;
}

function answer(outcome: store.ScheduleOutcome<unknown>, status: number) {
  return outcome.ok ? json({ liveClass: outcome.value }, status) : fixtureResponse(refusals[outcome.refusal]);
}

/** The live class schedule of `contracts/academy/v1/`, over a schedule of its own. */
export function scheduleHandlers({ schedule, session = 'default' }: ScheduleScenarios) {
  const guarded =
    (route: (call: Call) => Response | Promise<Response>) =>
    async ({ request, params }: { readonly request: Request; readonly params: Readonly<Record<string, unknown>> }) => {
      await delay();
      const refused = await refuseRequest(request, session === 'expired', mockAccessCheck);

      if (refused !== null) {
        return refused;
      }
      if (schedule === 'error') {
        return fixtureResponse(scheduleError);
      }
      const account = mockAccountOf(bearerToken(request));
      const isAdmin = account !== null && isMockAdmin(account);

      if (account === null || (!isAdmin && !decide(account.id, schedulePageId, 'create-content').allowed)) {
        return fixtureResponse(forbidden);
      }
      const { id } = params;

      return route({ request, id: typeof id === 'string' ? id : '', actor: { id: account.id, isAdmin } });
    };
  const writes = (route: (call: Call) => Response | Promise<Response>) =>
    guarded((call) =>
      schedule === 'zoom-error' || schedule === 'not-set-up' ? fixtureResponse(zoomUnavailable) : route(call),
    );
  const oneClass = routePattern(schedulePaths.liveClass);

  return [
    http.get(
      schedulePaths.schedule,
      guarded(({ actor }) => {
        const body = store.schedule(actor);
        return json({
          ...body,
          liveClasses: schedule === 'empty' ? [] : body.liveClasses,
          zoomReady: schedule !== 'not-set-up',
        });
      }),
    ),
    http.post(
      schedulePaths.schedule,
      writes(async ({ request, actor }) => {
        const data = await readBody(request, actor.isAdmin ? [...draftKeys, 'hostId', 'zoomEmail'] : draftKeys);
        const draft = readDraft(data);
        const hostId = data?.['hostId'];
        const zoomEmail = data?.['zoomEmail'];
        const named = typeof hostId === 'string' && typeof zoomEmail === 'string' ? { hostId, zoomEmail } : undefined;

        if (draft === null || (actor.isAdmin && named === undefined)) {
          return fixtureResponse(invalidInput);
        }
        if (named?.zoomEmail.includes('fora') === true) {
          return fixtureResponse(hostUnknown);
        }
        if (named?.zoomEmail.includes('travado') === true) {
          return fixtureResponse(hostUnfit);
        }
        return answer(store.createClass(actor, draft, named), 201);
      }),
    ),
    http.patch(
      oneClass,
      writes(async ({ request, id, actor }) => {
        const data = await readBody(request, [...draftKeys, 'expectedVersion']);
        const draft = readDraft(data);
        const version = data?.['expectedVersion'];

        if (draft === null || typeof version !== 'number') {
          return fixtureResponse(invalidInput);
        }
        if (draft.title.includes('ocupada')) {
          return fixtureResponse(busy);
        }
        if (draft.title.includes('sumida')) {
          return fixtureResponse(meetingMissing);
        }
        return answer(store.updateClass(actor, id, draft, version), 200);
      }),
    ),
    http.delete(
      oneClass,
      // The one write that works with no Zoom variables: the class goes first, its meeting after the answer.
      guarded(({ id, actor }) => {
        const outcome = store.cancelClass(actor, id);
        return outcome.ok ? noContentResponse(noContent) : fixtureResponse(refusals[outcome.refusal]);
      }),
    ),
    http.post(
      `${oneClass}/start`,
      writes(async ({ request, id, actor }) => {
        if ((await request.text()) !== '') {
          return fixtureResponse(invalidInput);
        }
        const outcome = store.startClass(actor, id);

        return outcome.ok
          ? json({ start: { ...start.body.start, ...outcome.value } })
          : fixtureResponse(refusals[outcome.refusal]);
      }),
    ),
    http.post(
      `${oneClass}/end`,
      writes(async ({ request, id, actor }) => {
        if ((await request.text()) !== '') {
          return fixtureResponse(invalidInput);
        }
        const outcome = store.endClass(actor, id);

        return outcome.ok ? noContentResponse(noContent) : fixtureResponse(refusals[outcome.refusal]);
      }),
    ),
  ];
}
