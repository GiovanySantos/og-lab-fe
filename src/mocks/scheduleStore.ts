import scheduleDefault from '../../contracts/academy/v1/live-class-schedule.default.json';
import { parseSchedule, type Schedule, type ScheduledClass, type Teacher } from '../features/academia/schedule/scheduleContract';
import { classLengths } from '../features/academia/schedule/scheduleRules';

/**
 * The live class schedule in this page's memory: the fixture's classes and teachers, the classes
 * moved to now, so one is running and the others are still to come. It is apart from the
 * members' list and «Gestão»'s access list, which keep their own fixtures.
 */
interface StoredClass {
  readonly id: string;
  readonly title: string;
  readonly startsAt: string;
  readonly durationMinutes: number;
  readonly version: number;
  readonly hostId: string | null;
  readonly meetingNumber: string;
  /** Whether its teacher already opened it: from then on it is never moved. */
  readonly opened: boolean;
}

interface ScheduleState {
  classes: readonly StoredClass[];
  teachers: readonly Teacher[];
  /** Numbers the ids and meetings made here. */
  nextId: number;
}

export type ScheduleRefusal =
  | 'notFound'
  | 'invalidInput'
  | 'stale'
  | 'started'
  | 'notStartable'
  | 'notStarted'
  | 'hostBusy'
  | 'zoomEmailTaken'
  | 'zoomEmailInUse';

export type ScheduleOutcome<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly refusal: ScheduleRefusal };

/** Who asks: an admin has every class, anyone else only their own. */
export interface Actor {
  readonly id: string;
  readonly isAdmin: boolean;
}

export interface Draft {
  readonly title: string;
  readonly startsAt: string;
  readonly durationMinutes: number;
}

const minuteMs = 60_000;
const dayMs = 24 * 60 * minuteMs;

/** An instant to the minute, with Brasília's offset, as the server sends it. */
export function brasiliaInstant(instant: number): string {
  return `${new Date(instant - 180 * minuteMs).toISOString().slice(0, 16)}:00-03:00`;
}

function seed(): ScheduleState {
  const { liveClasses, teachers } = parseSchedule(scheduleDefault.body);
  const starts = [-20 * minuteMs, 2 * dayMs, 4 * dayMs];

  return {
    classes: liveClasses.map(({ id, title, durationMinutes, version, host, meetingNumber }, index) => ({
      id,
      title,
      durationMinutes,
      version,
      meetingNumber,
      opened: false,
      hostId: host?.id ?? null,
      startsAt: brasiliaInstant(Date.now() + (starts[index] ?? 0)),
    })),
    teachers,
    nextId: 3,
  };
}

let state = seed();

export function resetMockSchedule(): void {
  state = seed();
}

const ok = <T>(value: T): ScheduleOutcome<T> => ({ ok: true, value });
const refuse = <T>(refusal: ScheduleRefusal): ScheduleOutcome<T> => ({ ok: false, refusal });

const startOf = ({ startsAt }: { readonly startsAt: string }) => Date.parse(startsAt);
const endOf = (item: Draft) => startOf(item) + item.durationMinutes * minuteMs;

function upcoming(): readonly StoredClass[] {
  return state.classes.filter((item) => endOf(item) > Date.now()).sort((a, b) => startOf(a) - startOf(b));
}

function view(item: StoredClass, actor: Actor): ScheduledClass {
  const { id, title, startsAt, durationMinutes, version, hostId, meetingNumber } = item;

  return {
    id,
    title,
    startsAt,
    durationMinutes,
    version,
    meetingNumber,
    status: startOf(item) <= Date.now() ? 'live' : 'scheduled',
    host: hostId === null ? null : { id: hostId, name: state.teachers.find((teacher) => teacher.id === hostId)?.name ?? null },
    isMine: hostId === actor.id,
  };
}

/** Another teacher's class is as unknown as one that does not exist. */
function find(id: string, actor: Actor): StoredClass | undefined {
  return upcoming().find((item) => item.id === id && (actor.isAdmin || item.hostId === actor.id));
}

function startRefused(startsAt: string): boolean {
  const ahead = Date.parse(startsAt) - Date.now();
  return !(ahead >= 10 * minuteMs && ahead <= 180 * dayMs);
}

function overlaps(draft: Draft, hostId: string | null, exceptId?: string): boolean {
  return upcoming().some(
    (item) =>
      hostId !== null &&
      item.hostId === hostId &&
      item.id !== exceptId &&
      startOf(draft) < endOf(item) &&
      startOf(item) < endOf(draft),
  );
}

export function schedule(actor: Actor): Schedule {
  return {
    liveClasses: upcoming()
      .filter(({ hostId }) => actor.isAdmin || hostId === actor.id)
      .map((item) => view(item, actor)),
    teachers: state.teachers.filter(({ id }) => actor.isAdmin || id === actor.id),
    zoomReady: true,
  };
}

/** `named` is what an admin's body says; anyone else schedules for themselves. */
export function createClass(
  actor: Actor,
  draft: Draft,
  named: { readonly hostId: string; readonly zoomEmail: string } | undefined,
): ScheduleOutcome<ScheduledClass> {
  const teacher = state.teachers.find(({ id }) => id === (named?.hostId ?? actor.id));

  if (teacher === undefined || startRefused(draft.startsAt) || !classLengths.includes(draft.durationMinutes)) {
    return refuse('invalidInput');
  }
  const zoomEmail = named?.zoomEmail ?? teacher.zoomEmail;

  if (state.teachers.some((other) => other.id !== teacher.id && other.zoomEmail === zoomEmail)) {
    return refuse('zoomEmailTaken');
  }
  if (zoomEmail !== teacher.zoomEmail && upcoming().some(({ hostId }) => hostId === teacher.id)) {
    return refuse('zoomEmailInUse');
  }
  if (overlaps(draft, teacher.id)) {
    return refuse('hostBusy');
  }

  state.nextId += 1;
  const created: StoredClass = {
    ...draft,
    id: `7c000001-3333-4333-8333-${String(state.nextId).padStart(12, '0')}`,
    version: 1,
    hostId: teacher.id,
    meetingNumber: String(80_000_000_000 + state.nextId),
    opened: false,
  };

  state.classes = [...state.classes, created];
  state.teachers = state.teachers.map((item) => (item.id === teacher.id ? { ...item, zoomEmail } : item));
  return ok(view(created, actor));
}

export function updateClass(
  actor: Actor,
  id: string,
  draft: Draft,
  expectedVersion: number,
): ScheduleOutcome<ScheduledClass> {
  const current = find(id, actor);

  if (current === undefined) {
    return refuse('notFound');
  }
  if (current.version !== expectedVersion) {
    return refuse('stale');
  }
  if (current.opened || startOf(current) <= Date.now() + 2 * minuteMs) {
    return refuse('started');
  }
  if (
    (startOf(draft) !== startOf(current) && startRefused(draft.startsAt)) ||
    (draft.durationMinutes !== current.durationMinutes && !classLengths.includes(draft.durationMinutes))
  ) {
    return refuse('invalidInput');
  }
  if (overlaps(draft, current.hostId, id)) {
    return refuse('hostBusy');
  }

  const saved: StoredClass = { ...current, ...draft, version: current.version + 1 };

  state.classes = state.classes.map((item) => (item.id === id ? saved : item));
  return ok(view(saved, actor));
}

/** Only its own teacher, admins included, opens a class; answers its meeting's number and their name. */
export function startClass(
  actor: Actor,
  id: string,
): ScheduleOutcome<{ readonly meetingNumber: string; readonly userName: string }> {
  const current = find(id, actor);

  if (current === undefined || current.hostId !== actor.id) {
    return refuse('notFound');
  }
  if (startOf(current) > Date.now() + 15 * minuteMs) {
    return refuse('notStartable');
  }
  state.classes = state.classes.map((item) => (item.id === id ? { ...item, opened: true } : item));
  return ok({
    meetingNumber: current.meetingNumber,
    userName: state.teachers.find((teacher) => teacher.id === actor.id)?.name ?? '',
  });
}

export function cancelClass(actor: Actor, id: string): ScheduleOutcome<null> {
  const current = find(id, actor);

  if (current === undefined) {
    return refuse('notFound');
  }
  if (startOf(current) <= Date.now()) {
    return refuse('started');
  }
  state.classes = state.classes.filter((item) => item.id !== id);
  return ok(null);
}

export function endClass(actor: Actor, id: string): ScheduleOutcome<null> {
  const current = find(id, actor);

  if (current === undefined) {
    return refuse('notFound');
  }
  if (startOf(current) > Date.now()) {
    return refuse('notStarted');
  }
  state.classes = state.classes.filter((item) => item.id !== id);
  return ok(null);
}
