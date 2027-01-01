import { count, fail, instant, list, oneOf, record, text } from './dataContract';

/** The periods of «Insights», as the query string spells them. */
export const insightRanges = ['7d', '30d', '90d'] as const;

export type InsightRange = (typeof insightRanges)[number];

export const insightDays: Readonly<Record<InsightRange, number>> = { '7d': 7, '30d': 30, '90d': 90 };

/** A count of people, or `null` when fewer than five (`contracts/data/v1/`, «Insights»). */
export type GroupCount = number | null;

export interface NamedGroup {
  readonly id: string;
  readonly name: string;
  readonly members: GroupCount;
}

export interface CommunityInsights {
  readonly range: InsightRange;
  readonly generatedAt: string;
  readonly members: { readonly total: number; readonly active: number; readonly inactive: number; readonly new: number };
  readonly signIns: {
    readonly sessions: number;
    readonly remembered: number;
    readonly members: number;
    readonly lastSevenDays: number;
    readonly endReasons: readonly { readonly reason: string; readonly count: number }[];
  };
  readonly profiles: {
    readonly withNickname: number;
    readonly pronouns: { readonly ela: GroupCount; readonly ele: GroupCount; readonly elu: GroupCount; readonly none: GroupCount };
  };
  readonly levels: readonly NamedGroup[];
  readonly plans: readonly NamedGroup[];
  readonly rules: { readonly version: number; readonly publishedAt: string; readonly accepted: number } | null;
}

export const journeySteps = [
  'signed-in',
  'accepted-rules',
  'nickname',
  'read-diary',
  'pinned-diary',
  'wrote-message',
  'created-diary',
  'joined-live-class',
  'returned-week-two',
] as const;

export type JourneyStep = (typeof journeySteps)[number];

export interface JourneyInsights {
  readonly range: InsightRange;
  readonly generatedAt: string;
  readonly accounts: number;
  readonly steps: readonly { readonly id: JourneyStep; readonly accounts: number }[];
  readonly medianHoursToFirstSignIn: number | null;
}

export interface DiaryInsights {
  readonly range: InsightRange;
  readonly generatedAt: string;
  readonly diaries: {
    readonly total: number;
    readonly public: number;
    readonly new: number;
    readonly alive: number;
    readonly stalled: number;
    readonly pinnedBy: number;
  };
  readonly messages: {
    readonly total: number;
    readonly inPeriod: number;
    readonly edited: number;
    readonly inOthersDiaries: number;
    readonly writers: number;
    readonly averageLength: number | null;
  };
  readonly perDay: readonly { readonly day: string; readonly messages: number }[];
  readonly heatmap: readonly { readonly weekday: number; readonly hour: number; readonly messages: number }[];
  readonly strains: { readonly distinct: number; readonly top: readonly { readonly name: string; readonly diaries: number }[] };
  readonly topWriters: readonly { readonly nickname: string | null; readonly messages: number }[];
  readonly mostRead: readonly { readonly title: string; readonly ownerNickname: string | null; readonly readers: number }[];
}

/** When an account first came into a class, against its start. */
export const joinWindows = ['before', 'first-5', 'to-15', 'to-30', 'later'] as const;

export type JoinWindow = (typeof joinWindows)[number];

export interface AcademyInsights {
  readonly range: InsightRange;
  readonly generatedAt: string;
  readonly upcoming: number;
  readonly classes: readonly { readonly title: string; readonly startsAt: string; readonly eligible: number; readonly joined: number }[];
  readonly joinTiming: readonly { readonly window: JoinWindow; readonly joins: number }[];
}

/** The kinds of content a view may be of. */
export const contentKinds = ['diary', 'live_class', 'lesson', 'pdf', 'post'] as const;

export type ContentKind = (typeof contentKinds)[number];

export interface ActivityInsights {
  readonly range: InsightRange;
  readonly generatedAt: string;
  readonly today: number;
  readonly lastSevenDays: number;
  readonly lastThirtyDays: number;
  readonly perDay: readonly { readonly day: string; readonly members: number }[];
  readonly atRisk: GroupCount;
  readonly views: readonly { readonly kind: ContentKind; readonly views: number; readonly members: GroupCount }[];
}

export interface RetentionInsights {
  readonly range: InsightRange;
  readonly generatedAt: string;
  readonly cohorts: readonly { readonly week: string; readonly accounts: GroupCount; readonly weeks: readonly number[] }[];
}

/** The four quarters of a lesson's video, by the furthest point reached. */
export type StopQuarters = readonly [number, number, number, number];

/** `insights-academy-courses.default.json`: the Academia's recorded courses in the period. */
export interface AcademyCoursesInsights {
  readonly range: InsightRange;
  readonly generatedAt: string;
  /** Every published course in its track's order, then by title. */
  readonly courses: readonly {
    readonly title: string;
    readonly track: string | null;
    /** The accounts whose first lesson of the course was opened in the period. */
    readonly started: number;
    /** How many of them completed it, whenever. */
    readonly completed: number;
    /** Whole percent, `null` when none started. */
    readonly completionRate: number | null;
  }[];
  /** The published lessons opened in the period, most viewers first, at most 50. */
  readonly lessons: readonly {
    readonly title: string;
    readonly course: string;
    readonly viewers: number;
    readonly completedPercent: number;
    /** Of those who did not complete it, how many stopped in each quarter of the video. */
    readonly stops: StopQuarters;
  }[];
  /** Every published track in order. */
  readonly tracks: readonly { readonly title: string; readonly level: string | null; readonly started: number; readonly finished: number }[];
  /** Each teacher's lessons published in the period, most first, by @apelido (`null` for one without). */
  readonly teachers: readonly { readonly nickname: string | null; readonly lessons: number }[];
}

/** `insights-academy-live.default.json`: the Academia's live classes whose room opened in the period. */
export interface AcademyLiveInsights {
  readonly range: InsightRange;
  readonly generatedAt: string;
  readonly classes: number;
  /** The distinct accounts that entered. */
  readonly people: number;
  /** Their measured presence, one decimal. */
  readonly personHours: number;
  /** The mean stay of an account in a class, whole minutes; `null` without presence. */
  readonly averageMinutes: number | null;
  /** The most people at once in one room. */
  readonly peak: number;
  readonly openedCamera: GroupCount;
  readonly sharedScreen: GroupCount;
  /** Each host's classes, most first, by @apelido (`null` for one without). */
  readonly teachers: readonly { readonly nickname: string | null; readonly classes: number }[];
}

export interface ModerationInsights {
  readonly range: InsightRange;
  readonly generatedAt: string;
  readonly reports: number;
  readonly reportedMessages: number;
  readonly messages: number;
  readonly open: number;
  readonly medianHoursToResolve: number | null;
  readonly outcomes: { readonly ignored: number; readonly messageDeleted: number; readonly authorSuspended: number };
  readonly repeatAuthors: number;
  readonly staffActions: readonly { readonly action: string; readonly count: number }[];
  readonly notices: number;
}

const day = /^\d{4}-\d{2}-\d{2}$/;

function nullable<T>(value: unknown, read: (present: unknown) => T): T | null {
  return value === null ? null : read(value);
}

function between(value: unknown, low: number, high: number, what: string): number {
  const read = count(value, what);
  return Number.isInteger(read) && read >= low && read <= high ? read : fail(what);
}

function dayOf(value: unknown, what: string): string {
  const name = text(value, what);
  return day.test(name) ? name : fail(what);
}

function nickname(value: unknown, what: string): string | null {
  return nullable(value, (present) => text(present, what));
}

/** The body's one key, then the section's fields: `range` and `generatedAt` first. */
function section(data: unknown, key: string, keys: readonly string[], what: string) {
  const fields = record(record(data, [key], `${what} body`)[key], ['range', 'generatedAt', ...keys], what);
  return {
    fields,
    range: oneOf(insightRanges, fields['range'], what),
    generatedAt: instant(fields['generatedAt'], what),
  };
}

function namedGroup(value: unknown): NamedGroup {
  const fields = record(value, ['id', 'name', 'members'], 'A group');
  return {
    id: text(fields['id'], 'A group'),
    name: text(fields['name'], 'A group'),
    members: nullable(fields['members'], (present) => count(present, 'A group')),
  };
}

/** `insights-community.default.json`, `insights-community.empty.json`. */
export function parseCommunity(data: unknown): CommunityInsights {
  const what = 'Community insights';
  const { fields, range, generatedAt } = section(data, 'community', ['members', 'signIns', 'profiles', 'levels', 'plans', 'rules'], what);
  const members = record(fields['members'], ['total', 'active', 'inactive', 'new'], what);
  const signIns = record(fields['signIns'], ['sessions', 'remembered', 'members', 'lastSevenDays', 'endReasons'], what);
  const profiles = record(fields['profiles'], ['withNickname', 'pronouns'], what);
  const pronouns = record(profiles['pronouns'], ['ela', 'ele', 'elu', 'none'], what);
  const group = (value: unknown) => nullable(value, (present) => count(present, what));

  return {
    range,
    generatedAt,
    members: {
      total: count(members['total'], what),
      active: count(members['active'], what),
      inactive: count(members['inactive'], what),
      new: count(members['new'], what),
    },
    signIns: {
      sessions: count(signIns['sessions'], what),
      remembered: count(signIns['remembered'], what),
      members: count(signIns['members'], what),
      lastSevenDays: count(signIns['lastSevenDays'], what),
      endReasons: list(signIns['endReasons'], what).map((value) => {
        const reason = record(value, ['reason', 'count'], what);
        return { reason: text(reason['reason'], what), count: count(reason['count'], what) };
      }),
    },
    profiles: {
      withNickname: count(profiles['withNickname'], what),
      pronouns: {
        ela: group(pronouns['ela']),
        ele: group(pronouns['ele']),
        elu: group(pronouns['elu']),
        none: group(pronouns['none']),
      },
    },
    levels: list(fields['levels'], what).map(namedGroup),
    plans: list(fields['plans'], what).map(namedGroup),
    rules: nullable(fields['rules'], (present) => {
      const rules = record(present, ['version', 'publishedAt', 'accepted'], what);
      return {
        version: count(rules['version'], what),
        publishedAt: instant(rules['publishedAt'], what),
        accepted: count(rules['accepted'], what),
      };
    }),
  };
}

/** `insights-journey.default.json`, `insights-journey.hidden.json`. */
export function parseJourney(data: unknown): JourneyInsights {
  const what = 'Journey insights';
  const { fields, range, generatedAt } = section(data, 'journey', ['accounts', 'steps', 'medianHoursToFirstSignIn'], what);

  return {
    range,
    generatedAt,
    accounts: count(fields['accounts'], what),
    steps: list(fields['steps'], what).map((value) => {
      const step = record(value, ['id', 'accounts'], what);
      return { id: oneOf(journeySteps, step['id'], what), accounts: count(step['accounts'], what) };
    }),
    medianHoursToFirstSignIn: nullable(fields['medianHoursToFirstSignIn'], (present) => count(present, what)),
  };
}

/** `insights-diaries.default.json`, `insights-diaries.empty.json`. */
export function parseDiaries(data: unknown): DiaryInsights {
  const what = 'Diary insights';
  const { fields, range, generatedAt } = section(
    data,
    'diaries',
    ['diaries', 'messages', 'perDay', 'heatmap', 'strains', 'topWriters', 'mostRead'],
    what,
  );
  const diaries = record(fields['diaries'], ['total', 'public', 'new', 'alive', 'stalled', 'pinnedBy'], what);
  const messages = record(fields['messages'], ['total', 'inPeriod', 'edited', 'inOthersDiaries', 'writers', 'averageLength'], what);
  const strains = record(fields['strains'], ['distinct', 'top'], what);

  return {
    range,
    generatedAt,
    diaries: {
      total: count(diaries['total'], what),
      public: count(diaries['public'], what),
      new: count(diaries['new'], what),
      alive: count(diaries['alive'], what),
      stalled: count(diaries['stalled'], what),
      pinnedBy: count(diaries['pinnedBy'], what),
    },
    messages: {
      total: count(messages['total'], what),
      inPeriod: count(messages['inPeriod'], what),
      edited: count(messages['edited'], what),
      inOthersDiaries: count(messages['inOthersDiaries'], what),
      writers: count(messages['writers'], what),
      averageLength: nullable(messages['averageLength'], (present) => count(present, what)),
    },
    perDay: list(fields['perDay'], what).map((value) => {
      const entry = record(value, ['day', 'messages'], what);
      return { day: dayOf(entry['day'], what), messages: count(entry['messages'], what) };
    }),
    heatmap: list(fields['heatmap'], what).map((value) => {
      const cell = record(value, ['weekday', 'hour', 'messages'], what);
      return {
        weekday: between(cell['weekday'], 1, 7, what),
        hour: between(cell['hour'], 0, 23, what),
        messages: count(cell['messages'], what),
      };
    }),
    strains: {
      distinct: count(strains['distinct'], what),
      top: list(strains['top'], what).map((value) => {
        const strain = record(value, ['name', 'diaries'], what);
        return { name: text(strain['name'], what), diaries: count(strain['diaries'], what) };
      }),
    },
    topWriters: list(fields['topWriters'], what).map((value) => {
      const writer = record(value, ['nickname', 'messages'], what);
      return { nickname: nickname(writer['nickname'], what), messages: count(writer['messages'], what) };
    }),
    mostRead: list(fields['mostRead'], what).map((value) => {
      const diary = record(value, ['title', 'ownerNickname', 'readers'], what);
      return {
        title: text(diary['title'], what),
        ownerNickname: nickname(diary['ownerNickname'], what),
        readers: count(diary['readers'], what),
      };
    }),
  };
}

/** `insights-academy.default.json`, `insights-academy.empty.json`. */
export function parseAcademy(data: unknown): AcademyInsights {
  const what = 'Academy insights';
  const { fields, range, generatedAt } = section(data, 'academy', ['upcoming', 'classes', 'joinTiming'], what);

  return {
    range,
    generatedAt,
    upcoming: count(fields['upcoming'], what),
    classes: list(fields['classes'], what).map((value) => {
      const item = record(value, ['title', 'startsAt', 'eligible', 'joined'], what);
      return {
        title: text(item['title'], what),
        startsAt: instant(item['startsAt'], what),
        eligible: count(item['eligible'], what),
        joined: count(item['joined'], what),
      };
    }),
    joinTiming: list(fields['joinTiming'], what).map((value) => {
      const item = record(value, ['window', 'joins'], what);
      return { window: oneOf(joinWindows, item['window'], what), joins: count(item['joins'], what) };
    }),
  };
}

/** `insights-activity.default.json`, `insights-activity.empty.json`. */
export function parseActivity(data: unknown): ActivityInsights {
  const what = 'Activity insights';
  const { fields, range, generatedAt } = section(
    data,
    'activity',
    ['today', 'lastSevenDays', 'lastThirtyDays', 'perDay', 'atRisk', 'views'],
    what,
  );
  const group = (value: unknown) => nullable(value, (present) => count(present, what));

  return {
    range,
    generatedAt,
    today: count(fields['today'], what),
    lastSevenDays: count(fields['lastSevenDays'], what),
    lastThirtyDays: count(fields['lastThirtyDays'], what),
    perDay: list(fields['perDay'], what).map((value) => {
      const entry = record(value, ['day', 'members'], what);
      return { day: dayOf(entry['day'], what), members: count(entry['members'], what) };
    }),
    atRisk: group(fields['atRisk']),
    views: list(fields['views'], what).map((value) => {
      const item = record(value, ['kind', 'views', 'members'], what);
      return { kind: oneOf(contentKinds, item['kind'], what), views: count(item['views'], what), members: group(item['members']) };
    }),
  };
}

/** `insights-retention.default.json`, `insights-retention.empty.json`. */
export function parseRetention(data: unknown): RetentionInsights {
  const what = 'Retention insights';
  const { fields, range, generatedAt } = section(data, 'retention', ['cohorts'], what);

  return {
    range,
    generatedAt,
    cohorts: list(fields['cohorts'], what).map((value) => {
      const cohort = record(value, ['week', 'accounts', 'weeks'], what);
      return {
        week: dayOf(cohort['week'], what),
        accounts: nullable(cohort['accounts'], (present) => count(present, what)),
        weeks: list(cohort['weeks'], what).map((share) => between(share, 0, 100, what)),
      };
    }),
  };
}

/** `insights-moderation.default.json`, `insights-moderation.empty.json`. */
export function parseModeration(data: unknown): ModerationInsights {
  const what = 'Moderation insights';
  const { fields, range, generatedAt } = section(
    data,
    'moderation',
    ['reports', 'reportedMessages', 'messages', 'open', 'medianHoursToResolve', 'outcomes', 'repeatAuthors', 'staffActions', 'notices'],
    what,
  );
  const outcomes = record(fields['outcomes'], ['ignored', 'messageDeleted', 'authorSuspended'], what);

  return {
    range,
    generatedAt,
    reports: count(fields['reports'], what),
    reportedMessages: count(fields['reportedMessages'], what),
    messages: count(fields['messages'], what),
    open: count(fields['open'], what),
    medianHoursToResolve: nullable(fields['medianHoursToResolve'], (present) => count(present, what)),
    outcomes: {
      ignored: count(outcomes['ignored'], what),
      messageDeleted: count(outcomes['messageDeleted'], what),
      authorSuspended: count(outcomes['authorSuspended'], what),
    },
    repeatAuthors: count(fields['repeatAuthors'], what),
    staffActions: list(fields['staffActions'], what).map((value) => {
      const action = record(value, ['action', 'count'], what);
      return { action: text(action['action'], what), count: count(action['count'], what) };
    }),
    notices: count(fields['notices'], what),
  };
}

/** `insights-academy-live.default.json`, `insights-academy-live.empty.json`. */
export function parseAcademyLive(data: unknown): AcademyLiveInsights {
  const what = 'Academy live insights';
  const { fields, range, generatedAt } = section(
    data,
    'academyLive',
    ['classes', 'people', 'personHours', 'averageMinutes', 'peak', 'openedCamera', 'sharedScreen', 'teachers'],
    what,
  );
  const group = (value: unknown) => nullable(value, (present) => count(present, what));

  return {
    range,
    generatedAt,
    classes: count(fields['classes'], what),
    people: count(fields['people'], what),
    personHours: count(fields['personHours'], what),
    averageMinutes: group(fields['averageMinutes']),
    peak: count(fields['peak'], what),
    openedCamera: group(fields['openedCamera']),
    sharedScreen: group(fields['sharedScreen']),
    teachers: list(fields['teachers'], what).map((value) => {
      const teacher = record(value, ['nickname', 'classes'], what);
      return { nickname: nickname(teacher['nickname'], what), classes: count(teacher['classes'], what) };
    }),
  };
}

function stopQuarters(value: unknown, what: string): StopQuarters {
  const stops = list(value, what).map((stop) => count(stop, what));
  const [first, second, third, fourth] = stops;
  return stops.length === 4 && first !== undefined && second !== undefined && third !== undefined && fourth !== undefined
    ? [first, second, third, fourth]
    : fail(what);
}

/** `insights-academy-courses.default.json`, `insights-academy-courses.empty.json`. */
export function parseAcademyCourses(data: unknown): AcademyCoursesInsights {
  const what = 'Academy courses insights';
  const { fields, range, generatedAt } = section(data, 'academyCourses', ['courses', 'lessons', 'tracks', 'teachers'], what);

  return {
    range,
    generatedAt,
    courses: list(fields['courses'], what).map((value) => {
      const course = record(value, ['title', 'track', 'started', 'completed', 'completionRate'], what);
      return {
        title: text(course['title'], what),
        track: nullable(course['track'], (present) => text(present, what)),
        started: count(course['started'], what),
        completed: count(course['completed'], what),
        completionRate: nullable(course['completionRate'], (present) => between(present, 0, 100, what)),
      };
    }),
    lessons: list(fields['lessons'], what).map((value) => {
      const lesson = record(value, ['title', 'course', 'viewers', 'completedPercent', 'stops'], what);
      return {
        title: text(lesson['title'], what),
        course: text(lesson['course'], what),
        viewers: count(lesson['viewers'], what),
        completedPercent: between(lesson['completedPercent'], 0, 100, what),
        stops: stopQuarters(lesson['stops'], what),
      };
    }),
    tracks: list(fields['tracks'], what).map((value) => {
      const track = record(value, ['title', 'level', 'started', 'finished'], what);
      return {
        title: text(track['title'], what),
        level: nullable(track['level'], (present) => text(present, what)),
        started: count(track['started'], what),
        finished: count(track['finished'], what),
      };
    }),
    teachers: list(fields['teachers'], what).map((value) => {
      const teacher = record(value, ['nickname', 'lessons'], what);
      return { nickname: nickname(teacher['nickname'], what), lessons: count(teacher['lessons'], what) };
    }),
  };
}
