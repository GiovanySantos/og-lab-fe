import { HttpError, isContractError } from '../../../lib/httpErrors';
import { hasExactKeys } from '../../../lib/json';

/** A body outside `contracts/data/v1/`: the screen shows its failure, never half of it. */
export class DataContractError extends Error {
  override readonly name = 'DataContractError';
}

/** The periods of «Saúde», as the query string spells them. */
export const healthRanges = ['1h', '24h', '7d', '30d'] as const;
export type HealthRange = (typeof healthRanges)[number];

/** The environments whose requests «Saúde» reads, each served by the same Worker. */
export const healthEnvironments = ['prod', 'beta'] as const;
export type HealthEnvironment = (typeof healthEnvironments)[number];

/** Each period in minutes: what the app needs to draw the buckets a series leaves out. */
export const rangeMinutes: Readonly<Record<HealthRange, number>> = { '1h': 60, '24h': 1440, '7d': 10080, '30d': 43200 };

/** `p50`, `p95` and `p99` in whole milliseconds; all `null` when the range had no request. */
export interface Latency {
  readonly p50: number | null;
  readonly p95: number | null;
  readonly p99: number | null;
}

export interface TrafficBucket {
  readonly start: string;
  readonly requests: number;
  readonly serverErrors: number;
}

/** `summary.default.json`: the golden signals of one environment over one period. */
export interface HealthSummary {
  readonly env: HealthEnvironment;
  readonly range: HealthRange;
  readonly generatedAt: string;
  readonly bucketMinutes: number;
  readonly requests: number;
  readonly perMinute: number;
  readonly serverErrors: number;
  readonly clientErrors: number;
  readonly latencyMs: Latency;
  readonly series: readonly TrafficBucket[];
}

export interface RouteHealth {
  readonly method: string;
  readonly route: string;
  readonly requests: number;
  readonly perMinute: number;
  readonly serverErrors: number;
  readonly clientErrors: number;
  readonly latencyMs: Latency;
}

/** `routes.default.json`: one item per method and route template, most requests first. */
export interface HealthRoutes {
  readonly env: HealthEnvironment;
  readonly range: HealthRange;
  readonly generatedAt: string;
  readonly items: readonly RouteHealth[];
}

/** The 5xx answers of one failure at one place over the period. */
export interface ErrorGroup {
  /** Empty for a 5xx answered without a failure. */
  readonly errorClass: string;
  /** `function@file:line` frames of the backend's own code, innermost first, joined by ` < `; or empty. */
  readonly frames: string;
  readonly method: string;
  readonly route: string;
  readonly count: number;
  readonly lastSeenAt: string;
}

/** One 5xx answer; its request id finds its line in Workers Logs. */
export interface ErrorOccurrence {
  readonly at: string;
  readonly status: number;
  readonly errorClass: string;
  readonly method: string;
  readonly route: string;
  readonly requestId: string;
  readonly version: string;
}

/** `errors.default.json`: grouped 5xx answers and the newest ones. */
export interface HealthErrors {
  readonly env: HealthEnvironment;
  readonly range: HealthRange;
  readonly generatedAt: string;
  readonly groups: readonly ErrorGroup[];
  readonly recent: readonly ErrorOccurrence[];
}

/** The errors members' browsers reported, of one kind, class, place and page (telemetry v1). */
export interface ClientErrorGroup {
  readonly kind: 'error' | 'rejection';
  readonly errorClass: string;
  readonly frames: string;
  readonly page: string;
  readonly count: number;
  readonly lastSeenAt: string;
}

/** `client-errors.default.json`. */
export interface ClientErrors {
  readonly env: HealthEnvironment;
  readonly range: HealthRange;
  readonly generatedAt: string;
  readonly groups: readonly ClientErrorGroup[];
}

export interface AvailabilityBucket {
  readonly start: string;
  readonly probes: number;
  readonly up: number;
}

export interface TargetAvailability {
  readonly target: string;
  readonly probes: number;
  readonly up: number;
  readonly lastDownAt: string | null;
  readonly series: readonly AvailabilityBucket[];
}

/** `availability.default.json`: what `oglab-monitor`'s probes saw, per target. */
export interface Availability {
  readonly range: HealthRange;
  readonly generatedAt: string;
  readonly bucketMinutes: number;
  readonly targets: readonly TargetAvailability[];
}

export interface Allowance {
  readonly used: number;
  readonly limit: number;
}

export interface ScriptUsage {
  readonly script: string;
  readonly requests: number;
  readonly errors: number;
}

/** Invocations that ended before the app could answer. */
export interface InvocationFailures {
  readonly exceededResources: number;
  readonly scriptThrewException: number;
  readonly internalError: number;
}

/** `usage.default.json`: today's share of the free plan's daily allowances. */
export interface Usage {
  readonly generatedAt: string;
  readonly dayStart: string;
  readonly resetsAt: string;
  readonly workerRequests: Allowance;
  readonly analyticsEngineWrites: Allowance;
  /** Today's Durable Object invocations of the account, against the free 100,000 a day. */
  readonly durableObjectRequests: Allowance;
  readonly scripts: readonly ScriptUsage[];
  readonly failures: InvocationFailures;
}

/** The account's R2 this month, against the free tier's monthly allowances. */
export interface StorageAccount {
  readonly storedBytes: Allowance;
  readonly writes: Allowance;
  readonly reads: Allowance;
}

/** `env`'s own bucket: its newest size and object count, and the operations that failed in the period. */
export interface StorageBucket {
  readonly storedBytes: number;
  readonly objects: number;
  readonly operationErrors: number;
}

/** `POST /media/images` in the period, by answer. */
export interface StorageUploads {
  readonly accepted: number;
  readonly tooLarge: number;
  readonly invalidImage: number;
  readonly rateLimited: number;
}

/** Files the hourly removal should already have taken; above zero, it has stopped. */
export interface StorageCleanup {
  readonly awaitingRemoval: number;
  readonly expiredPending: number;
}

/** `storage.default.json`: the image storage of one environment (media v1). */
export interface Storage {
  readonly env: HealthEnvironment;
  readonly range: HealthRange;
  readonly generatedAt: string;
  readonly monthStart: string;
  readonly resetsAt: string;
  readonly account: StorageAccount;
  readonly bucket: StorageBucket;
  readonly uploads: StorageUploads;
  readonly cleanup: StorageCleanup;
}

/** One Realtime app's month: what its SFU sent and that carried to the month's end. */
export interface VoiceAppUsage {
  readonly egressBytes: number;
  readonly forecastBytes: number;
}

/** `voice.default.json`: the voice channels' month (voice v1, Cloudflare Realtime SFU). */
export interface VoiceUsage {
  readonly env: HealthEnvironment;
  readonly generatedAt: string;
  readonly monthStart: string;
  readonly resetsAt: string;
  /** What «Canais»' SFU app sent this month, for both environments, against the free 1,000 GB. */
  readonly egressBytes: Allowance;
  readonly forecastBytes: number;
  /** The Academia's live classes, on a Realtime app of their own; `null` while it is not configured. */
  readonly academy: VoiceAppUsage | null;
  /** Both apps together, against the same free tier: what the warnings and the cost read. */
  readonly total: { readonly egressBytes: Allowance; readonly forecastBytes: number };
  /** US$ past the free tier, on `total`, to the cent: the month so far and the forecast. */
  readonly costUsd: { readonly month: number; readonly forecast: number };
  /** `env`'s rooms now. */
  readonly rooms: { readonly open: number; readonly people: number; readonly micsOn: number };
}

export type Fields = Readonly<Record<string, unknown>>;

/** The parsing helpers below are shared with `insightsContract.ts`. */
export function fail(what: string): never {
  throw new DataContractError(`${what} outside contracts/data/v1`);
}

export function record(value: unknown, keys: readonly string[], what: string): Fields {
  return hasExactKeys(value, keys) ? value : fail(what);
}

export function count(value: unknown, what: string): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fail(what);
}

export function text(value: unknown, what: string): string {
  return typeof value === 'string' && value !== '' ? value : fail(what);
}

export function instant(value: unknown, what: string): string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? value : fail(what);
}

export function list(value: unknown, what: string): readonly unknown[] {
  return Array.isArray(value) ? value : fail(what);
}

export function oneOf<T extends string>(options: readonly T[], value: unknown, what: string): T {
  return options.find((option) => option === value) ?? fail(what);
}

function milliseconds(value: unknown): number | null {
  return value === null ? null : count(value, 'A latency');
}

function latency(value: unknown): Latency {
  const fields = record(value, ['p50', 'p95', 'p99'], 'A latency');
  return { p50: milliseconds(fields['p50']), p95: milliseconds(fields['p95']), p99: milliseconds(fields['p99']) };
}

const summaryKeys = [
  'env',
  'range',
  'generatedAt',
  'bucketMinutes',
  'requests',
  'perMinute',
  'serverErrors',
  'clientErrors',
  'latencyMs',
  'series',
] as const;

function trafficBucket(value: unknown): TrafficBucket {
  const fields = record(value, ['start', 'requests', 'serverErrors'], 'A traffic bucket');
  return {
    start: instant(fields['start'], 'A traffic bucket'),
    requests: count(fields['requests'], 'A traffic bucket'),
    serverErrors: count(fields['serverErrors'], 'A traffic bucket'),
  };
}

/** `summary.default.json`, `summary.empty.json`. */
export function parseSummary(data: unknown): HealthSummary {
  const fields = record(record(data, ['summary'], 'A summary body')['summary'], summaryKeys, 'A summary');
  return {
    env: oneOf(healthEnvironments, fields['env'], 'A summary'),
    range: oneOf(healthRanges, fields['range'], 'A summary'),
    generatedAt: instant(fields['generatedAt'], 'A summary'),
    bucketMinutes: count(fields['bucketMinutes'], 'A summary'),
    requests: count(fields['requests'], 'A summary'),
    perMinute: count(fields['perMinute'], 'A summary'),
    serverErrors: count(fields['serverErrors'], 'A summary'),
    clientErrors: count(fields['clientErrors'], 'A summary'),
    latencyMs: latency(fields['latencyMs']),
    series: list(fields['series'], 'A summary').map(trafficBucket),
  };
}

const routeKeys = ['method', 'route', 'requests', 'perMinute', 'serverErrors', 'clientErrors', 'latencyMs'] as const;

function routeHealth(value: unknown): RouteHealth {
  const fields = record(value, routeKeys, 'A route');
  return {
    method: text(fields['method'], 'A route'),
    route: text(fields['route'], 'A route'),
    requests: count(fields['requests'], 'A route'),
    perMinute: count(fields['perMinute'], 'A route'),
    serverErrors: count(fields['serverErrors'], 'A route'),
    clientErrors: count(fields['clientErrors'], 'A route'),
    latencyMs: latency(fields['latencyMs']),
  };
}

/** `routes.default.json`, `routes.empty.json`. */
export function parseRoutes(data: unknown): HealthRoutes {
  const fields = record(record(data, ['routes'], 'A routes body')['routes'], ['env', 'range', 'generatedAt', 'items'], 'Routes');
  return {
    env: oneOf(healthEnvironments, fields['env'], 'Routes'),
    range: oneOf(healthRanges, fields['range'], 'Routes'),
    generatedAt: instant(fields['generatedAt'], 'Routes'),
    items: list(fields['items'], 'Routes').map(routeHealth),
  };
}

/** A string that may be empty, such as an error class a 5xx answered without. */
function anyText(value: unknown, what: string): string {
  return typeof value === 'string' ? value : fail(what);
}

function errorGroup(value: unknown): ErrorGroup {
  const fields = record(value, ['errorClass', 'frames', 'method', 'route', 'count', 'lastSeenAt'], 'An error group');
  return {
    errorClass: anyText(fields['errorClass'], 'An error group'),
    frames: anyText(fields['frames'], 'An error group'),
    method: text(fields['method'], 'An error group'),
    route: text(fields['route'], 'An error group'),
    count: count(fields['count'], 'An error group'),
    lastSeenAt: instant(fields['lastSeenAt'], 'An error group'),
  };
}

function errorOccurrence(value: unknown): ErrorOccurrence {
  const fields = record(value, ['at', 'status', 'errorClass', 'method', 'route', 'requestId', 'version'], 'An error');
  return {
    at: instant(fields['at'], 'An error'),
    status: count(fields['status'], 'An error'),
    errorClass: anyText(fields['errorClass'], 'An error'),
    method: text(fields['method'], 'An error'),
    route: text(fields['route'], 'An error'),
    requestId: text(fields['requestId'], 'An error'),
    version: anyText(fields['version'], 'An error'),
  };
}

/** `errors.default.json`, `errors.empty.json`. */
export function parseErrors(data: unknown): HealthErrors {
  const fields = record(record(data, ['errors'], 'An errors body')['errors'], ['env', 'range', 'generatedAt', 'groups', 'recent'], 'Errors');
  return {
    env: oneOf(healthEnvironments, fields['env'], 'Errors'),
    range: oneOf(healthRanges, fields['range'], 'Errors'),
    generatedAt: instant(fields['generatedAt'], 'Errors'),
    groups: list(fields['groups'], 'Errors').map(errorGroup),
    recent: list(fields['recent'], 'Errors').map(errorOccurrence),
  };
}

function clientErrorGroup(value: unknown): ClientErrorGroup {
  const fields = record(value, ['kind', 'errorClass', 'frames', 'page', 'count', 'lastSeenAt'], 'A browser error group');
  return {
    kind: oneOf(['error', 'rejection'] as const, fields['kind'], 'A browser error group'),
    errorClass: text(fields['errorClass'], 'A browser error group'),
    frames: anyText(fields['frames'], 'A browser error group'),
    page: text(fields['page'], 'A browser error group'),
    count: count(fields['count'], 'A browser error group'),
    lastSeenAt: instant(fields['lastSeenAt'], 'A browser error group'),
  };
}

/** `client-errors.default.json`, `client-errors.empty.json`. */
export function parseClientErrors(data: unknown): ClientErrors {
  const fields = record(record(data, ['clientErrors'], 'A browser errors body')['clientErrors'], ['env', 'range', 'generatedAt', 'groups'], 'Browser errors');
  return {
    env: oneOf(healthEnvironments, fields['env'], 'Browser errors'),
    range: oneOf(healthRanges, fields['range'], 'Browser errors'),
    generatedAt: instant(fields['generatedAt'], 'Browser errors'),
    groups: list(fields['groups'], 'Browser errors').map(clientErrorGroup),
  };
}

function availabilityBucket(value: unknown): AvailabilityBucket {
  const fields = record(value, ['start', 'probes', 'up'], 'An availability bucket');
  return {
    start: instant(fields['start'], 'An availability bucket'),
    probes: count(fields['probes'], 'An availability bucket'),
    up: count(fields['up'], 'An availability bucket'),
  };
}

function targetAvailability(value: unknown): TargetAvailability {
  const fields = record(value, ['target', 'probes', 'up', 'lastDownAt', 'series'], 'A target');
  const lastDownAt = fields['lastDownAt'];
  return {
    target: text(fields['target'], 'A target'),
    probes: count(fields['probes'], 'A target'),
    up: count(fields['up'], 'A target'),
    lastDownAt: lastDownAt === null ? null : instant(lastDownAt, 'A target'),
    series: list(fields['series'], 'A target').map(availabilityBucket),
  };
}

/** `availability.default.json`, `availability.empty.json`. */
export function parseAvailability(data: unknown): Availability {
  const fields = record(
    record(data, ['availability'], 'An availability body')['availability'],
    ['range', 'generatedAt', 'bucketMinutes', 'targets'],
    'Availability',
  );
  return {
    range: oneOf(healthRanges, fields['range'], 'Availability'),
    generatedAt: instant(fields['generatedAt'], 'Availability'),
    bucketMinutes: count(fields['bucketMinutes'], 'Availability'),
    targets: list(fields['targets'], 'Availability').map(targetAvailability),
  };
}

function allowance(value: unknown): Allowance {
  const fields = record(value, ['used', 'limit'], 'An allowance');
  return { used: count(fields['used'], 'An allowance'), limit: count(fields['limit'], 'An allowance') };
}

function scriptUsage(value: unknown): ScriptUsage {
  const fields = record(value, ['script', 'requests', 'errors'], 'A script');
  return {
    script: text(fields['script'], 'A script'),
    requests: count(fields['requests'], 'A script'),
    errors: count(fields['errors'], 'A script'),
  };
}

const usageKeys = [
  'generatedAt',
  'dayStart',
  'resetsAt',
  'workerRequests',
  'analyticsEngineWrites',
  'durableObjectRequests',
  'scripts',
  'failures',
] as const;

/** `usage.default.json`. */
export function parseUsage(data: unknown): Usage {
  const fields = record(record(data, ['usage'], 'A usage body')['usage'], usageKeys, 'Usage');
  const failures = record(fields['failures'], ['exceededResources', 'scriptThrewException', 'internalError'], 'Failures');
  return {
    generatedAt: instant(fields['generatedAt'], 'Usage'),
    dayStart: instant(fields['dayStart'], 'Usage'),
    resetsAt: instant(fields['resetsAt'], 'Usage'),
    workerRequests: allowance(fields['workerRequests']),
    analyticsEngineWrites: allowance(fields['analyticsEngineWrites']),
    durableObjectRequests: allowance(fields['durableObjectRequests']),
    scripts: list(fields['scripts'], 'Usage').map(scriptUsage),
    failures: {
      exceededResources: count(failures['exceededResources'], 'Failures'),
      scriptThrewException: count(failures['scriptThrewException'], 'Failures'),
      internalError: count(failures['internalError'], 'Failures'),
    },
  };
}

const storageKeys = ['env', 'range', 'generatedAt', 'monthStart', 'resetsAt', 'account', 'bucket', 'uploads', 'cleanup'] as const;

/** `storage.default.json`, `storage.empty.json`. */
export function parseStorage(data: unknown): Storage {
  const fields = record(record(data, ['storage'], 'A storage body')['storage'], storageKeys, 'Storage');
  const account = record(fields['account'], ['storedBytes', 'writes', 'reads'], 'A storage account');
  const bucket = record(fields['bucket'], ['storedBytes', 'objects', 'operationErrors'], 'A bucket');
  const uploads = record(fields['uploads'], ['accepted', 'tooLarge', 'invalidImage', 'rateLimited'], 'Uploads');
  const cleanup = record(fields['cleanup'], ['awaitingRemoval', 'expiredPending'], 'A cleanup');
  return {
    env: oneOf(healthEnvironments, fields['env'], 'Storage'),
    range: oneOf(healthRanges, fields['range'], 'Storage'),
    generatedAt: instant(fields['generatedAt'], 'Storage'),
    monthStart: instant(fields['monthStart'], 'Storage'),
    resetsAt: instant(fields['resetsAt'], 'Storage'),
    account: {
      storedBytes: allowance(account['storedBytes']),
      writes: allowance(account['writes']),
      reads: allowance(account['reads']),
    },
    bucket: {
      storedBytes: count(bucket['storedBytes'], 'A bucket'),
      objects: count(bucket['objects'], 'A bucket'),
      operationErrors: count(bucket['operationErrors'], 'A bucket'),
    },
    uploads: {
      accepted: count(uploads['accepted'], 'Uploads'),
      tooLarge: count(uploads['tooLarge'], 'Uploads'),
      invalidImage: count(uploads['invalidImage'], 'Uploads'),
      rateLimited: count(uploads['rateLimited'], 'Uploads'),
    },
    cleanup: {
      awaitingRemoval: count(cleanup['awaitingRemoval'], 'A cleanup'),
      expiredPending: count(cleanup['expiredPending'], 'A cleanup'),
    },
  };
}

/** The share of an allowance at which «Saúde» warns (data v1, `storage`). */
export const allowanceWarningShare = 0.8;

/** Whether the storage needs a look: an allowance at 80%, a failed operation, or the removal stopped. */
export function storageNeedsAttention(storage: Storage): boolean {
  const { storedBytes, writes, reads } = storage.account;
  const nearLimit = [storedBytes, writes, reads].some(({ used, limit }) => used >= limit * allowanceWarningShare);
  return (
    nearLimit ||
    storage.bucket.operationErrors > 0 ||
    storage.cleanup.awaitingRemoval > 0 ||
    storage.cleanup.expiredPending > 0
  );
}

/** The refusals the screen tells apart, by status and exact `error`; `dataContract.test.ts` pins them. */
export const dataRefusals = {
  forbidden: { status: 403, error: 'This request cannot use the data area.' },
  rateLimited: { status: 429, error: 'Too many data requests for this account.' },
  unavailable: { status: 503, error: 'Data is temporarily unavailable.' },
} as const;

export type DataRefusal = keyof typeof dataRefusals;

export function isDataRefusal(error: unknown, refusal: DataRefusal): boolean {
  const { status, error: message } = dataRefusals[refusal];
  return isContractError(error, status, message);
}

/** Every text `dataFailureMessage` can return. */
export const dataFailureMessages = [
  'Sua conta não tem acesso aos dados.',
  'Muitas leituras seguidas. Aguarde um minuto e tente de novo.',
  'Os dados não responderam agora. Tente de novo em instantes.',
  'Não foi possível carregar estes dados.',
] as const;

/** The pt-BR text for a failed read; the server's text is never shown. */
export function dataFailureMessage(error: unknown): string {
  if (isDataRefusal(error, 'forbidden')) {
    return dataFailureMessages[0];
  }
  if (error instanceof HttpError && error.status === 429) {
    return dataFailureMessages[1];
  }
  if (isDataRefusal(error, 'unavailable')) {
    return dataFailureMessages[2];
  }
  return dataFailureMessages[3];
}

/** Trying again cannot fix a refusal of the account itself. */
export function canRetry(error: unknown): boolean {
  return !isDataRefusal(error, 'forbidden');
}

const voiceKeys = [
  'env',
  'generatedAt',
  'monthStart',
  'resetsAt',
  'egressBytes',
  'forecastBytes',
  'academy',
  'total',
  'costUsd',
  'rooms',
] as const;

function voiceApp(value: unknown): VoiceAppUsage | null {
  if (value === null) {
    return null;
  }
  const app = record(value, ['egressBytes', 'forecastBytes'], 'The academy voice usage');
  return {
    egressBytes: count(app['egressBytes'], 'The academy voice usage'),
    forecastBytes: count(app['forecastBytes'], 'The academy voice usage'),
  };
}

function dollars(value: unknown, what: string): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fail(what);
}

/** `voice.default.json`, `voice.empty.json`. */
export function parseVoice(data: unknown): VoiceUsage {
  const fields = record(record(data, ['voice'], 'A voice body')['voice'], voiceKeys, 'Voice');
  const cost = record(fields['costUsd'], ['month', 'forecast'], 'A voice cost');
  const rooms = record(fields['rooms'], ['open', 'people', 'micsOn'], 'Voice rooms');
  const total = record(fields['total'], ['egressBytes', 'forecastBytes'], 'The total voice usage');
  return {
    env: oneOf(healthEnvironments, fields['env'], 'Voice'),
    generatedAt: instant(fields['generatedAt'], 'Voice'),
    monthStart: instant(fields['monthStart'], 'Voice'),
    resetsAt: instant(fields['resetsAt'], 'Voice'),
    egressBytes: allowance(fields['egressBytes']),
    forecastBytes: count(fields['forecastBytes'], 'Voice'),
    academy: voiceApp(fields['academy']),
    total: {
      egressBytes: allowance(total['egressBytes']),
      forecastBytes: count(total['forecastBytes'], 'The total voice usage'),
    },
    costUsd: { month: dollars(cost['month'], 'A voice cost'), forecast: dollars(cost['forecast'], 'A voice cost') },
    rooms: {
      open: count(rooms['open'], 'Voice rooms'),
      people: count(rooms['people'], 'Voice rooms'),
      micsOn: count(rooms['micsOn'], 'Voice rooms'),
    },
  };
}

/** Gold from 80% of the free tier, or when the forecast passes it, both on `total` (data v1, `voice`). */
export function voiceNeedsAttention(voice: VoiceUsage): boolean {
  const { used, limit } = voice.total.egressBytes;
  return used >= limit * allowanceWarningShare || voice.total.forecastBytes > limit;
}

/** The month's person-hours of the Academia's live classes, at most one decimal each. */
export interface AcademyPersonHours {
  /** Measured presence in the month's classes whose room opened. */
  readonly used: number;
  /** `capacity × duration` of the classes still to open. */
  readonly scheduled: number;
  readonly free: number;
  /** The superadmin's monthly cap. */
  readonly cap: number;
}

/** `academy.default.json`: the Academia's live classes against their monthly cap (data v1, `academy`). */
export interface AcademyUsage {
  readonly env: HealthEnvironment;
  readonly generatedAt: string;
  /** `YYYY-MM`, in America/Sao_Paulo. */
  readonly month: string;
  readonly personHours: AcademyPersonHours;
  /** The Academia's Realtime app this calendar month, both environments; `null` while it is not configured. */
  readonly egressBytes: number | null;
  /** That egress in GB over the month's used person-hours; `null` while either is missing or zero. */
  readonly gbPerPersonHour: number | null;
  /** The plan's estimate (1.1) to compare the measure with. */
  readonly estimatedGbPerPersonHour: number;
  readonly video: AcademyVideoSpace;
}

/** The recorded lesson videos' space in the environment's R2 (`contracts/academy/v1/`). */
export interface AcademyVideoSpace {
  /** What the videos uploading, checking and ready take; a video being sent counts its reserved size. */
  readonly usedBytes: number;
  /** The ceiling in force: 6 GiB in prod, 300 MiB in beta, or a smaller one stored in the database. */
  readonly ceilingBytes: number;
  /** The ready videos' length in hours, one decimal. */
  readonly storedHours: number;
  readonly readyVideos: number;
}

const academyUsageKeys = [
  'env',
  'generatedAt',
  'month',
  'personHours',
  'egressBytes',
  'gbPerPersonHour',
  'estimatedGbPerPersonHour',
  'video',
] as const;

const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;

/** `academy.default.json`, `academy.empty.json`. */
export function parseAcademyUsage(data: unknown): AcademyUsage {
  const what = 'Academy usage';
  const fields = record(record(data, ['academy'], 'An academy usage body')['academy'], academyUsageKeys, what);
  const hours = record(fields['personHours'], ['used', 'scheduled', 'free', 'cap'], 'Academy person-hours');
  const video = record(fields['video'], ['usedBytes', 'ceilingBytes', 'storedHours', 'readyVideos'], 'Academy video space');
  const month = text(fields['month'], what);
  const optional = (value: unknown) => (value === null ? null : count(value, what));
  return {
    env: oneOf(healthEnvironments, fields['env'], what),
    generatedAt: instant(fields['generatedAt'], what),
    month: monthPattern.test(month) ? month : fail(what),
    personHours: {
      used: count(hours['used'], 'Academy person-hours'),
      scheduled: count(hours['scheduled'], 'Academy person-hours'),
      free: count(hours['free'], 'Academy person-hours'),
      cap: count(hours['cap'], 'Academy person-hours'),
    },
    egressBytes: optional(fields['egressBytes']),
    gbPerPersonHour: optional(fields['gbPerPersonHour']),
    estimatedGbPerPersonHour: count(fields['estimatedGbPerPersonHour'], what),
    video: {
      usedBytes: count(video['usedBytes'], 'Academy video space'),
      ceilingBytes: count(video['ceilingBytes'], 'Academy video space'),
      storedHours: count(video['storedHours'], 'Academy video space'),
      readyVideos: count(video['readyVideos'], 'Academy video space'),
    },
  };
}

/** What the month already holds: the person-hours used plus the ones scheduled. */
export function committedPersonHours(usage: AcademyUsage): number {
  return usage.personHours.used + usage.personHours.scheduled;
}

/**
 * Gold from 80% of the cap, used and scheduled together, which also holds once they pass it
 * (data v1, `academy`).
 */
export function academyNeedsAttention(usage: AcademyUsage): boolean {
  return committedPersonHours(usage) >= usage.personHours.cap * allowanceWarningShare;
}

/** Gold from 80% of the lesson videos' ceiling, which also holds once they fill it (data v1, `academy.video`). */
export function academyVideoNeedsAttention(video: AcademyVideoSpace): boolean {
  return video.usedBytes >= video.ceilingBytes * allowanceWarningShare;
}
