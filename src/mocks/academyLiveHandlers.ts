import { HttpResponse, http } from 'msw';

import capUpdated from '../../contracts/academy-live/v1/cap.updated.json';
import classCancelled from '../../contracts/academy-live/v1/class.cancelled.json';
import courseNotFound from '../../contracts/academy-live/v1/course-not-found.json';
import forbidden from '../../contracts/academy-live/v1/forbidden.json';
import hostNotFound from '../../contracts/academy-live/v1/host-not-found.json';
import invalidInput from '../../contracts/academy-live/v1/invalid-input.json';
import manageDefault from '../../contracts/academy-live/v1/manage.default.json';
import notFound from '../../contracts/academy-live/v1/not-found.json';
import notPending from '../../contracts/academy-live/v1/not-pending.json';
import notifyNextSet from '../../contracts/academy-live/v1/notify-next.set.json';
import reminderSet from '../../contracts/academy-live/v1/reminder.set.json';
import startsInPast from '../../contracts/academy-live/v1/starts-in-past.json';
import unavailable from '../../contracts/academy-live/v1/unavailable.json';
import { academyLivePaths } from '../features/academia/aoVivo/api/liveApi';
import {
  isLiveClassId,
  isMonth,
  isNewLiveClassBody,
  type LiveCourse,
  type LiveMonth,
  type LiveNow,
  type LiveSummary,
  type LiveUpcoming,
  type ManagedLiveClass,
  type NewLiveClass,
  upcomingMax,
} from '../features/academia/aoVivo/api/liveContract';
import { classPersonHours, saoPauloMonth } from '../features/academia/aoVivo/liveFormat';
import { hasExactKeys } from '../lib/json';
import { mockAccessCheck, refuseRequest } from './accessCheck';
import { decide } from './accessStore';
import { type MockAccount, isMockAdmin, isMockSuperadmin } from './mockDirectory';
import { mockNicknameOf } from './profileHandlers';
import { type SessionScenario, bearerToken, fixtureResponse, mockAccountOf } from './sessionHandlers';

/**
 * `default`: the classes of `manage.default.json` (January 2027: one ended, two to come, one
 * waiting for a release); `now`: the same, with the first class to come open now; `empty`: no
 * class at all; `error`: every live-class route answers 503.
 */
export type AcademyLiveScenario = 'default' | 'now' | 'empty' | 'error';

const academyLiveScenarios: readonly AcademyLiveScenario[] = ['default', 'now', 'empty', 'error'];

export function readAcademyLiveScenario(value: string | null): AcademyLiveScenario {
  return academyLiveScenarios.find((scenario) => scenario === value) ?? 'default';
}

const noStore = { 'Cache-Control': 'no-store' };

interface StoredClass extends Omit<ManagedLiveClass, 'canCancel'> {
  readonly createdBy: string | null;
}

const fixtureHosts: readonly string[] = manageDefault.body.hosts.map((host) => host.nickname);
const courses: readonly LiveCourse[] = manageDefault.body.courses;

/** The presence measured in each month's classes, in person-hours: the fixture's January. */
const usedByMonth: Readonly<Record<string, number>> = { [manageDefault.body.month.month]: manageDefault.body.month.used };

let classes: StoredClass[] = [];
let reminders = new Set<string>();
let notifyNext = new Set<string>();
let cap = manageDefault.body.month.cap;

function seed(scenario: AcademyLiveScenario): StoredClass[] {
  if (scenario === 'empty') {
    return [];
  }

  const seeded: StoredClass[] = manageDefault.body.classes.map((item) => ({
    id: item.id,
    title: item.title,
    startsAt: item.startsAt,
    durationMinutes: item.durationMinutes,
    capacity: item.capacity,
    host: item.host,
    course: item.course,
    status: item.status === 'ended' ? 'ended' : 'scheduled',
    release: item.release === 'pending' ? 'pending' : item.release === 'released' ? 'released' : 'free',
    personHours: item.personHours,
    createdBy: null,
  }));
  const firstToCome = seeded.findIndex((item) => item.status === 'scheduled' && item.release !== 'pending');
  const opened = seeded[firstToCome];

  if (scenario === 'now' && opened !== undefined) {
    seeded[firstToCome] = { ...opened, status: 'open' };
  }
  return seeded;
}

export function resetMockAcademyLive(scenario: AcademyLiveScenario = 'default'): void {
  classes = seed(scenario);
  reminders = new Set();
  notifyNext = new Set();
  cap = manageDefault.body.month.cap;
}

resetMockAcademyLive();

const monthOfClass = (item: { readonly startsAt: string }) => saoPauloMonth(new Date(item.startsAt));
const round = (value: number) => Math.round(value * 10) / 10;

/** A month's person-hours (contract, «Month»), with `extra` person-hours scheduled on top. */
function liveMonth(month: string, extra = 0): LiveMonth {
  const used = usedByMonth[month] ?? 0;
  const scheduled = round(
    classes
      .filter((item) => monthOfClass(item) === month && item.release !== 'pending' && item.status === 'scheduled')
      .reduce((sum, item) => sum + item.personHours, 0) + extra,
  );

  return { month, cap, used, scheduled, free: Math.max(0, round(cap - used - scheduled)) };
}

/** Classes members see: not waiting for a release and not ended. */
const isListed = (item: StoredClass) => item.release !== 'pending' && item.status !== 'ended';

function summaryFor(account: MockAccount): LiveSummary {
  const listed = classes.filter(isListed).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  const open = listed.find((item) => item.status === 'open');
  const now: LiveNow | null =
    open === undefined
      ? null
      : {
          id: open.id,
          title: open.title,
          teacher: open.host,
          courseId: open.course?.id ?? null,
          startedAt: open.startsAt,
          endsAt: new Date(Date.parse(open.startsAt) + open.durationMinutes * 60_000).toISOString(),
          people: 18,
          capacity: open.capacity,
          sample: [open.host, { nickname: 'joao' }, { nickname: 'mari' }, { nickname: 'zeca' }],
        };
  const upcoming: LiveUpcoming[] = listed
    .filter((item) => item.status === 'scheduled')
    .slice(0, upcomingMax)
    .map((item) => ({
      id: item.id,
      title: item.title,
      teacher: item.host,
      courseId: item.course?.id ?? null,
      startsAt: item.startsAt,
      durationMinutes: item.durationMinutes,
      capacity: item.capacity,
      reminded: reminders.has(`${account.id}:${item.id}`),
    }));

  return {
    now,
    upcoming,
    notifyNext: notifyNext.has(account.id),
    canSchedule: decide(account.id, 'academia', 'create-content').allowed,
  };
}

function isOwn(account: MockAccount, item: StoredClass): boolean {
  return item.createdBy === account.id || item.host.nickname === mockNicknameOf(account);
}

function managedOf(account: MockAccount, item: StoredClass): ManagedLiveClass {
  return {
    id: item.id,
    title: item.title,
    startsAt: item.startsAt,
    durationMinutes: item.durationMinutes,
    capacity: item.capacity,
    host: item.host,
    course: item.course,
    status: item.status,
    release: item.release,
    personHours: item.personHours,
    canCancel: (isMockAdmin(account) || isOwn(account, item)) && (item.status === 'scheduled' || item.status === 'paused') };
}

function hostsFor(account: MockAccount): { readonly nickname: string }[] {
  const own = mockNicknameOf(account);

  if (!isMockAdmin(account)) {
    return own === null ? [] : [{ nickname: own }];
  }
  return [...new Set([...fixtureHosts, ...(own === null ? [] : [own])])].sort().map((nickname) => ({ nickname }));
}

/** The scheduling body's checks, in the contract's order; the class's month and person-hours when it passes. */
function checkNewClass(account: MockAccount, body: unknown): Response | NewLiveClass {
  if (!isNewLiveClassBody(body)) {
    return fixtureResponse(invalidInput);
  }
  if (!isMockAdmin(account) && body.hostNickname !== mockNicknameOf(account)) {
    return fixtureResponse(forbidden);
  }
  if (!hostsFor(account).some((host) => host.nickname === body.hostNickname)) {
    return fixtureResponse(hostNotFound);
  }
  if (body.courseId !== null && !courses.some((course) => course.id === body.courseId)) {
    return fixtureResponse(courseNotFound);
  }
  if (Date.parse(body.startsAt) <= Date.now()) {
    return fixtureResponse(startsInPast);
  }
  return body;
}

function newClassId(): string {
  return `lc-${Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

async function readJson(request: Request): Promise<unknown> {
  try {
    const body: unknown = await request.json();
    return body;
  } catch {
    return undefined;
  }
}

/**
 * The live-class routes of `contracts/academy-live/v1/` but the ticket and the socket (the room's
 * own mocks), behind the member checks, with an in-memory agenda: reminders, «Me avise da
 * próxima» (turned off for everyone when a class is scheduled or released), scheduling with the
 * monthly cap, cancelling, releasing and the cap. No `delay()`.
 */
export function academyLiveHandlers(scenarios: { readonly academyLive: AcademyLiveScenario; readonly session?: SessionScenario }) {
  /** The reader, if the scenario answers and they may `action` on `academia`; else the answer to send. */
  const reader = async (request: Request, action: 'view' | 'create-content' = 'view'): Promise<Response | MockAccount> => {
    const refused = await refuseRequest(request, scenarios.session === 'expired', mockAccessCheck);

    if (refused !== null) {
      return refused;
    }

    const account = mockAccountOf(bearerToken(request));

    if (account === null) {
      return fixtureResponse(forbidden);
    }
    if (scenarios.academyLive === 'error') {
      return fixtureResponse(unavailable);
    }
    return decide(account.id, 'academia', action).allowed ? account : fixtureResponse(forbidden);
  };

  const listedClass = (classId: unknown): Response | StoredClass => {
    if (!isLiveClassId(classId)) {
      return fixtureResponse(invalidInput);
    }

    const found = classes.find((item) => item.id === classId && isListed(item));

    return found ?? fixtureResponse(notFound);
  };

  const toggleReminder = (on: boolean) => async ({ request, params }: { readonly request: Request; readonly params: Record<string, string | readonly string[] | undefined> }) => {
    const account = await reader(request);

    if (account instanceof Response) {
      return account;
    }

    const found = listedClass(params['classId']);

    if (found instanceof Response) {
      return found;
    }
    if (on) {
      reminders.add(`${account.id}:${found.id}`);
    } else {
      reminders.delete(`${account.id}:${found.id}`);
    }
    return fixtureResponse(reminderSet);
  };

  const toggleNotifyNext = (on: boolean) => async ({ request }: { readonly request: Request }) => {
    const account = await reader(request);

    if (account instanceof Response) {
      return account;
    }
    if (on) {
      notifyNext.add(account.id);
    } else {
      notifyNext.delete(account.id);
    }
    return fixtureResponse(notifyNextSet);
  };

  return [
    http.get(academyLivePaths.summary, async ({ request }) => {
      const account = await reader(request);

      return account instanceof Response ? account : HttpResponse.json(summaryFor(account), { headers: noStore });
    }),
    http.put(academyLivePaths.notifyNext, toggleNotifyNext(true)),
    http.delete(academyLivePaths.notifyNext, toggleNotifyNext(false)),
    http.put('/academy/live/:classId/reminder', toggleReminder(true)),
    http.delete('/academy/live/:classId/reminder', toggleReminder(false)),
    http.get('/academy/manage/live', async ({ request }) => {
      const account = await reader(request, 'create-content');

      if (account instanceof Response) {
        return account;
      }

      const asked = new URL(request.url).searchParams.get('month');
      const month = asked ?? saoPauloMonth(new Date());

      if (!isMonth(month) || month < '2026-12' || month > '2099-12') {
        return fixtureResponse(invalidInput);
      }

      const visible = classes.filter((item) => monthOfClass(item) === month && (isMockAdmin(account) || isOwn(account, item)));

      return HttpResponse.json(
        {
          month: liveMonth(month),
          classes: visible.map((item) => managedOf(account, item)),
          hosts: hostsFor(account),
          courses,
          canRelease: isMockSuperadmin(account),
          canChooseHost: isMockAdmin(account),
        },
        { headers: noStore },
      );
    }),
    http.post(academyLivePaths.preview, async ({ request }) => {
      const account = await reader(request, 'create-content');

      if (account instanceof Response) {
        return account;
      }

      const entry = checkNewClass(account, await readJson(request));

      if (entry instanceof Response) {
        return entry;
      }

      const personHours = classPersonHours(entry.capacity, entry.durationMinutes);
      const before = liveMonth(monthOfClass(entry));

      return HttpResponse.json(
        { personHours, month: liveMonth(before.month, personHours), fits: before.used + before.scheduled + personHours <= before.cap },
        { headers: noStore },
      );
    }),
    http.post(academyLivePaths.create, async ({ request }) => {
      const account = await reader(request, 'create-content');

      if (account instanceof Response) {
        return account;
      }

      const entry = checkNewClass(account, await readJson(request));

      if (entry instanceof Response) {
        return entry;
      }

      const personHours = classPersonHours(entry.capacity, entry.durationMinutes);
      const before = liveMonth(monthOfClass(entry));
      const fits = before.used + before.scheduled + personHours <= before.cap;
      const stored: StoredClass = {
        id: newClassId(),
        title: entry.title,
        startsAt: new Date(entry.startsAt).toISOString().replace('.000Z', 'Z'),
        durationMinutes: entry.durationMinutes,
        capacity: entry.capacity,
        host: { nickname: entry.hostNickname },
        course: courses.find((course) => course.id === entry.courseId) ?? null,
        status: 'scheduled',
        release: fits ? 'free' : 'pending',
        personHours,
        createdBy: account.id,
      };

      classes.push(stored);
      if (fits) {
        notifyNext.clear();
      }
      return HttpResponse.json({ class: managedOf(account, stored), month: liveMonth(before.month) }, { status: 201, headers: noStore });
    }),
    http.delete('/academy/live/:classId', async ({ request, params }) => {
      const account = await reader(request, 'create-content');

      if (account instanceof Response) {
        return account;
      }
      if (!isLiveClassId(params['classId'])) {
        return fixtureResponse(invalidInput);
      }

      const found = classes.find((item) => item.id === params['classId']);

      if (found === undefined || !managedOf(account, found).canCancel) {
        return fixtureResponse(notFound);
      }
      classes = classes.filter((item) => item !== found);
      return fixtureResponse(classCancelled);
    }),
    http.post('/academy/live/:classId/release', async ({ request, params }) => {
      const account = await reader(request, 'create-content');

      if (account instanceof Response) {
        return account;
      }
      if (!isMockSuperadmin(account)) {
        return fixtureResponse(forbidden);
      }
      if (!isLiveClassId(params['classId'])) {
        return fixtureResponse(invalidInput);
      }

      const index = classes.findIndex((item) => item.id === params['classId']);
      const found = classes[index];

      if (found === undefined) {
        return fixtureResponse(notFound);
      }
      if (found.release !== 'pending') {
        return fixtureResponse(notPending);
      }

      const released: StoredClass = { ...found, release: 'released' };

      classes[index] = released;
      notifyNext.clear();
      return HttpResponse.json({ class: managedOf(account, released), month: liveMonth(monthOfClass(released)) }, { headers: noStore });
    }),
    http.put(academyLivePaths.cap, async ({ request }) => {
      const account = await reader(request, 'create-content');

      if (account instanceof Response) {
        return account;
      }
      if (!isMockSuperadmin(account)) {
        return fixtureResponse(forbidden);
      }

      const body = await readJson(request);

      if (
        !hasExactKeys(body, ['personHours']) ||
        typeof body['personHours'] !== 'number' ||
        !Number.isInteger(body['personHours']) ||
        body['personHours'] < 0 ||
        body['personHours'] > 100_000
      ) {
        return fixtureResponse(invalidInput);
      }
      cap = body['personHours'];
      return HttpResponse.json({ month: liveMonth(saoPauloMonth(new Date())) }, { status: capUpdated.status, headers: noStore });
    }),
  ];
}
