import { HttpError, isContractError } from '../../../../lib/httpErrors';
import { hasExactKeys } from '../../../../lib/json';
import { isInstant } from '../../../diarios/api/diaryFields';
import { invalidInputMessage } from '../../../perfil/api/profileContract';

/*
 * The runtime validator of the HTTP routes of `contracts/academy-live/v1/` (the ticket and the
 * socket are the room's, `liveSocketContract.ts`): every body the app reads is checked here
 * before a screen sees it, and anything off-contract throws `LiveContractError`. The bodies the
 * app sends are built here too, so they keep the contract's shapes.
 */

export class LiveContractError extends Error {
  override readonly name = 'LiveContractError';
}

/** Who teaches, or anyone shown: only ever a nickname (contract, «The model»). */
export interface LivePerson {
  readonly nickname: string;
}

export interface LiveCourse {
  readonly id: string;
  readonly title: string;
}

/** The room open now that the reader may join (Academia contract, section 4.2). */
export interface LiveNow {
  readonly id: string;
  readonly title: string;
  readonly teacher: LivePerson;
  readonly courseId: string | null;
  readonly startedAt: string;
  readonly endsAt: string;
  readonly people: number;
  readonly capacity: number;
  /** At most 4 people, the host first. */
  readonly sample: readonly LivePerson[];
}

/** A class still to come, as the entrance lists it (Academia contract, section 4.2). */
export interface LiveUpcoming {
  readonly id: string;
  readonly title: string;
  readonly teacher: LivePerson;
  readonly courseId: string | null;
  readonly startsAt: string;
  readonly durationMinutes: number;
  readonly capacity: number;
  /** The reader asked «Lembrar» for it. */
  readonly reminded: boolean;
}

/** `GET /academy/live`, the entrance's live side. */
export interface LiveSummary {
  readonly now: LiveNow | null;
  /** At most 10, by `startsAt`. */
  readonly upcoming: readonly LiveUpcoming[];
  /** «Me avise da próxima» is on. */
  readonly notifyNext: boolean;
  /** The reader holds `create-content` on `academia`: «Agendar aula» shows. */
  readonly canSchedule: boolean;
}

export const liveStatuses = ['scheduled', 'open', 'paused', 'ended'] as const;
export type LiveStatus = (typeof liveStatuses)[number];

export const liveReleases = ['free', 'pending', 'released'] as const;
export type LiveRelease = (typeof liveReleases)[number];

/** A class in «Gestão» and the scheduling dialog (contract, «Managed class»). */
export interface ManagedLiveClass {
  readonly id: string;
  readonly title: string;
  readonly startsAt: string;
  readonly durationMinutes: number;
  readonly capacity: number;
  readonly host: LivePerson;
  readonly course: LiveCourse | null;
  readonly status: LiveStatus;
  readonly release: LiveRelease;
  readonly personHours: number;
  readonly canCancel: boolean;
}

/** A month's person-hours (contract, «Month»). */
export interface LiveMonth {
  /** `YYYY-MM`, in America/Sao_Paulo. */
  readonly month: string;
  readonly cap: number;
  readonly used: number;
  readonly scheduled: number;
  readonly free: number;
}

/** `GET /academy/manage/live?month=`. */
export interface LiveManage {
  readonly month: LiveMonth;
  readonly classes: readonly ManagedLiveClass[];
  readonly hosts: readonly LivePerson[];
  readonly courses: readonly LiveCourse[];
  /** Superadmin: «Liberar» and the cap. */
  readonly canRelease: boolean;
  /** Admin: «Quem ensina» lists every host. */
  readonly canChooseHost: boolean;
}

/** `POST /academy/live/preview`: the class's person-hours and its month as it would be with it. */
export interface LivePreview {
  readonly personHours: number;
  readonly month: LiveMonth;
  /** `false`: the class would be saved waiting for a superadmin's release. */
  readonly fits: boolean;
}

/** `POST /academy/live` and `POST /academy/live/{classId}/release`. */
export interface LiveClassWithMonth {
  readonly class: ManagedLiveClass;
  readonly month: LiveMonth;
}

/** The scheduling body, as the dialog fills it. */
export interface NewLiveClass {
  readonly title: string;
  readonly courseId: string | null;
  readonly hostNickname: string;
  /** An ISO 8601 instant with an offset, whole minutes. */
  readonly startsAt: string;
  readonly durationMinutes: number;
  readonly capacity: number;
}

/** The input rules (contract, «Requests»). */
export const liveRules = {
  titleMax: 80,
  capacity: { min: 2, max: 50 },
  duration: { min: 30, max: 240, step: 15 },
  cap: { min: 0, max: 100_000 },
} as const;

/** The most people the entrance's sample shows. */
export const sampleMax = 4;

/** The most classes `upcoming` lists. */
export const upcomingMax = 10;

const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0;
const isFlag = (value: unknown): value is boolean => typeof value === 'boolean';

/** A class id, made by og-lab-be: `lc-` and 12 lower-case hexadecimal characters. */
export const isLiveClassId = (value: unknown): value is string => typeof value === 'string' && /^lc-[0-9a-f]{12}$/.test(value);

/** A lower-case uuid, a course's id. */
export const isCourseId = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);

/** `YYYY-MM`. */
export const isMonth = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);

/** Person-hours: a number of at least zero with at most one decimal. */
export const isPersonHours = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && Math.abs(Math.round(value * 10) - value * 10) < 1e-6;

const isDuration = (value: unknown): value is number =>
  isCount(value) && value >= liveRules.duration.min && value <= liveRules.duration.max && value % liveRules.duration.step === 0;

const isCapacity = (value: unknown): value is number => isCount(value) && value >= liveRules.capacity.min && value <= liveRules.capacity.max;

const isTitle = (value: unknown): value is string => isText(value) && Array.from(value).length <= liveRules.titleMax;

function parsePerson(value: unknown, what: string): LivePerson {
  if (!hasExactKeys(value, ['nickname']) || !isText(value['nickname'])) {
    throw new LiveContractError(`${what} without exactly a string «nickname»`);
  }
  return { nickname: value['nickname'] };
}

function parseCourse(value: unknown): LiveCourse {
  if (!hasExactKeys(value, ['id', 'title']) || !isCourseId(value['id']) || !isText(value['title'])) {
    throw new LiveContractError('A course without exactly a uuid «id» and a «title»');
  }
  return { id: value['id'], title: value['title'] };
}

/** The entrance's course id: B's to shape, so any text, or `null` for a class of its own. */
const isSummaryCourseId = (value: unknown): value is string | null => value === null || isText(value);

const nowKeys = ['id', 'title', 'teacher', 'courseId', 'startedAt', 'endsAt', 'people', 'capacity', 'sample'] as const;

function parseNow(value: unknown): LiveNow | null {
  if (value === null) {
    return null;
  }
  if (!hasExactKeys(value, nowKeys)) {
    throw new LiveContractError('A «now» without exactly its nine keys');
  }

  const { id, title, courseId, startedAt, endsAt, people, capacity, sample } = value;

  if (!isLiveClassId(id) || !isTitle(title) || !isSummaryCourseId(courseId) || !isInstant(startedAt) || !isInstant(endsAt)) {
    throw new LiveContractError('A «now» whose fields are off-contract');
  }
  if (!isCount(people) || !isCapacity(capacity) || !Array.isArray(sample) || sample.length > sampleMax) {
    throw new LiveContractError('A «now» whose counts are off-contract');
  }
  return {
    id,
    title,
    teacher: parsePerson(value['teacher'], 'A teacher'),
    courseId,
    startedAt,
    endsAt,
    people,
    capacity,
    sample: sample.map((person: unknown) => parsePerson(person, 'A person of the sample')),
  };
}

const upcomingKeys = ['id', 'title', 'teacher', 'courseId', 'startsAt', 'durationMinutes', 'capacity', 'reminded'] as const;

function parseUpcoming(value: unknown): LiveUpcoming {
  if (!hasExactKeys(value, upcomingKeys)) {
    throw new LiveContractError('An upcoming class without exactly its eight keys');
  }

  const { id, title, courseId, startsAt, durationMinutes, capacity, reminded } = value;

  if (
    !isLiveClassId(id) ||
    !isTitle(title) ||
    !isSummaryCourseId(courseId) ||
    !isInstant(startsAt) ||
    !isDuration(durationMinutes) ||
    !isCapacity(capacity) ||
    !isFlag(reminded)
  ) {
    throw new LiveContractError('An upcoming class whose fields are off-contract');
  }
  return { id, title, teacher: parsePerson(value['teacher'], 'A teacher'), courseId, startsAt, durationMinutes, capacity, reminded };
}

/** `GET /academy/live` (Academia contract, section 4.2). */
export function parseLiveSummary(data: unknown): LiveSummary {
  if (!hasExactKeys(data, ['now', 'upcoming', 'notifyNext', 'canSchedule'])) {
    throw new LiveContractError('A summary without exactly «now», «upcoming», «notifyNext» and «canSchedule»');
  }

  const { upcoming, notifyNext, canSchedule } = data;

  if (!Array.isArray(upcoming) || upcoming.length > upcomingMax || !isFlag(notifyNext) || !isFlag(canSchedule)) {
    throw new LiveContractError('A summary whose fields are off-contract');
  }
  return { now: parseNow(data['now']), upcoming: upcoming.map(parseUpcoming), notifyNext, canSchedule };
}

const isStatus = (value: unknown): value is LiveStatus => liveStatuses.some((status) => status === value);
const isRelease = (value: unknown): value is LiveRelease => liveReleases.some((release) => release === value);

const classKeys = ['id', 'title', 'startsAt', 'durationMinutes', 'capacity', 'host', 'course', 'status', 'release', 'personHours', 'canCancel'] as const;

export function parseManagedClass(value: unknown): ManagedLiveClass {
  if (!hasExactKeys(value, classKeys)) {
    throw new LiveContractError('A managed class without exactly its eleven keys');
  }

  const { id, title, startsAt, durationMinutes, capacity, course, status, release, personHours, canCancel } = value;

  if (
    !isLiveClassId(id) ||
    !isTitle(title) ||
    !isInstant(startsAt) ||
    !isDuration(durationMinutes) ||
    !isCapacity(capacity) ||
    !isStatus(status) ||
    !isRelease(release) ||
    !isPersonHours(personHours) ||
    !isFlag(canCancel)
  ) {
    throw new LiveContractError('A managed class whose fields are off-contract');
  }
  return {
    id,
    title,
    startsAt,
    durationMinutes,
    capacity,
    host: parsePerson(value['host'], 'A host'),
    course: course === null ? null : parseCourse(course),
    status,
    release,
    personHours,
    canCancel,
  };
}

export function parseMonth(value: unknown): LiveMonth {
  if (!hasExactKeys(value, ['month', 'cap', 'used', 'scheduled', 'free'])) {
    throw new LiveContractError('A month without exactly its five keys');
  }

  const { month, cap, used, scheduled, free } = value;

  if (!isMonth(month) || !isPersonHours(cap) || !isPersonHours(used) || !isPersonHours(scheduled) || !isPersonHours(free)) {
    throw new LiveContractError('A month whose fields are off-contract');
  }
  return { month, cap, used, scheduled, free };
}

function listOf<T>(value: unknown, what: string, parse: (item: unknown) => T): readonly T[] {
  if (!Array.isArray(value)) {
    throw new LiveContractError(`${what} that are not a list`);
  }
  return value.map((item: unknown) => parse(item));
}

/** `GET /academy/manage/live`. */
export function parseManageBody(data: unknown): LiveManage {
  if (!hasExactKeys(data, ['month', 'classes', 'hosts', 'courses', 'canRelease', 'canChooseHost'])) {
    throw new LiveContractError('A management body without exactly its six keys');
  }

  const { canRelease, canChooseHost } = data;

  if (!isFlag(canRelease) || !isFlag(canChooseHost)) {
    throw new LiveContractError('A management body whose flags are not booleans');
  }
  return {
    month: parseMonth(data['month']),
    classes: listOf(data['classes'], 'Classes', parseManagedClass),
    hosts: listOf(data['hosts'], 'Hosts', (item) => parsePerson(item, 'A host')),
    courses: listOf(data['courses'], 'Courses', parseCourse),
    canRelease,
    canChooseHost,
  };
}

/** `POST /academy/live/preview`. */
export function parsePreviewBody(data: unknown): LivePreview {
  if (!hasExactKeys(data, ['personHours', 'month', 'fits']) || !isPersonHours(data['personHours']) || !isFlag(data['fits'])) {
    throw new LiveContractError('A preview without exactly «personHours», «month» and a boolean «fits»');
  }
  return { personHours: data['personHours'], month: parseMonth(data['month']), fits: data['fits'] };
}

/** `POST /academy/live` (201) and `POST /academy/live/{classId}/release` (200). */
export function parseClassWithMonthBody(data: unknown): LiveClassWithMonth {
  if (!hasExactKeys(data, ['class', 'month'])) {
    throw new LiveContractError('A body without exactly «class» and «month»');
  }
  return { class: parseManagedClass(data['class']), month: parseMonth(data['month']) };
}

/** `PUT /academy/manage/live/cap`. */
export function parseCapBody(data: unknown): LiveMonth {
  if (!hasExactKeys(data, ['month'])) {
    throw new LiveContractError('A body without exactly «month»');
  }
  return parseMonth(data['month']);
}

/** A 204 sends no body; anything else is off-contract. */
export function parseNoContent(data: unknown): null {
  if (data !== null) {
    throw new LiveContractError('A 204 with a body');
  }
  return null;
}

/** The body of `POST /academy/live` and `POST /academy/live/preview`. */
export function newLiveClassBody(entry: NewLiveClass): Record<string, string | number | null> {
  return {
    title: entry.title,
    courseId: entry.courseId,
    hostNickname: entry.hostNickname,
    startsAt: entry.startsAt,
    durationMinutes: entry.durationMinutes,
    capacity: entry.capacity,
  };
}

/** The body of `PUT /academy/manage/live/cap`. */
export function capBody(personHours: number): { readonly personHours: number } {
  return { personHours };
}

/** Whether `value` is the scheduling body, as og-lab-be checks it before any store call (the mocks' check). */
export function isNewLiveClassBody(value: unknown): value is NewLiveClass {
  if (!hasExactKeys(value, ['title', 'courseId', 'hostNickname', 'startsAt', 'durationMinutes', 'capacity'])) {
    return false;
  }

  const { title, courseId, hostNickname, startsAt, durationMinutes, capacity } = value;

  return (
    typeof title === 'string' &&
    title === title.normalize('NFC').trim() &&
    isTitle(title) &&
    !/[\p{Cc}\p{Cf}]/u.test(title) &&
    (courseId === null || isCourseId(courseId)) &&
    isText(hostNickname) &&
    typeof startsAt === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:00(\.0+)?)?(Z|[+-]\d{2}:\d{2})$/.test(startsAt) &&
    isInstant(startsAt) &&
    isDuration(durationMinutes) &&
    isCapacity(capacity)
  );
}

/**
 * The refusals the screens tell apart, by status and exact `error` string, never shown.
 * `liveContract.test.ts` pins them to the fixtures.
 */
export const liveRefusals = {
  notFound: { status: 404, error: 'Live class not found.' },
  forbidden: { status: 403, error: 'Forbidden.' },
  hostNotFound: { status: 404, error: 'No teacher has that nickname.' },
  courseNotFound: { status: 404, error: 'No course has that id.' },
  startsInPast: { status: 409, error: 'A live class must start in the future.' },
  notPending: { status: 409, error: 'This live class does not wait for a release.' },
} as const;

export type LiveRefusal = keyof typeof liveRefusals;

export function isLiveRefusal(error: unknown, refusal: LiveRefusal): boolean {
  const { status, error: text } = liveRefusals[refusal];
  return isContractError(error, status, text);
}

/** The pt-BR text of each refusal and failure; the server's text is never shown. */
export const liveFailureTexts = {
  notFound: 'Essa aula não está mais na agenda. A lista foi atualizada.',
  forbidden: 'Sua conta não pode fazer isso nas aulas ao vivo.',
  hostNotFound: 'Essa pessoa não pode dar aulas. Escolha outra em «Quem ensina».',
  courseNotFound: 'Esse curso não está disponível. Escolha outro ou deixe a aula avulsa.',
  startsInPast: 'Esse horário já passou. Escolha um dia e um início no futuro.',
  notPending: 'Essa aula já não precisa de liberação. A lista foi atualizada.',
  invalidInput: invalidInputMessage,
  rateLimited: 'Muitas tentativas seguidas. Aguarde um minuto e tente de novo.',
  unavailable: 'Não foi possível falar com o servidor agora. Tente de novo em instantes.',
} as const;

const refusalOrder: readonly LiveRefusal[] = ['notFound', 'forbidden', 'hostNotFound', 'courseNotFound', 'startsInPast', 'notPending'];

/** The pt-BR text for a failed live-class request. */
export function liveFailureMessage(error: unknown): string {
  const refusal = refusalOrder.find((candidate) => isLiveRefusal(error, candidate));

  if (refusal !== undefined) {
    return liveFailureTexts[refusal];
  }
  if (error instanceof HttpError && error.status === 400) {
    return liveFailureTexts.invalidInput;
  }
  if (error instanceof HttpError && error.status === 429) {
    return liveFailureTexts.rateLimited;
  }
  return liveFailureTexts.unavailable;
}
