import { useQuery } from '@tanstack/react-query';

import { requestJson } from '../../../lib/http';
import {
  type HealthEnvironment,
  type HealthRange,
  parseAcademyUsage,
  parseAvailability,
  parseClientErrors,
  parseErrors,
  parseRoutes,
  parseSummary,
  parseStorage,
  parseVoice,
  parseUsage,
} from './dataContract';
import {
  type InsightRange,
  parseAcademy,
  parseAcademyCourses,
  parseAcademyLive,
  parseActivity,
  parseCommunity,
  parseDiaries,
  parseJourney,
  parseModeration,
  parseRetention,
} from './insightsContract';

const health = '/admin/data/health';

/** The «Saúde» routes of `contracts/data/v1/`, on the app's own origin. */
export const dataPaths = {
  summary: (env: HealthEnvironment, range: HealthRange) => `${health}/summary?env=${env}&range=${range}`,
  routes: (env: HealthEnvironment, range: HealthRange) => `${health}/routes?env=${env}&range=${range}`,
  errors: (env: HealthEnvironment, range: HealthRange) => `${health}/errors?env=${env}&range=${range}`,
  clientErrors: (env: HealthEnvironment, range: HealthRange) => `${health}/client-errors?env=${env}&range=${range}`,
  availability: (range: HealthRange) => `${health}/availability?range=${range}`,
  usage: `${health}/usage`,
  storage: (env: HealthEnvironment, range: HealthRange) => `${health}/storage?env=${env}&range=${range}`,
  voice: (env: HealthEnvironment) => `${health}/voice?env=${env}`,
  academy: (env: HealthEnvironment) => `${health}/academy?env=${env}`,
} as const;

/** Under `['admin', 'data']`, so «Atualizar» reads every answer of the screen again at once. */
export const dataKeys = {
  all: ['admin', 'data'] as const,
  summary: (env: HealthEnvironment, range: HealthRange) => ['admin', 'data', 'summary', env, range] as const,
  routes: (env: HealthEnvironment, range: HealthRange) => ['admin', 'data', 'routes', env, range] as const,
  errors: (env: HealthEnvironment, range: HealthRange) => ['admin', 'data', 'errors', env, range] as const,
  clientErrors: (env: HealthEnvironment, range: HealthRange) => ['admin', 'data', 'client-errors', env, range] as const,
  availability: (range: HealthRange) => ['admin', 'data', 'availability', range] as const,
  usage: ['admin', 'data', 'usage'] as const,
  storage: (env: HealthEnvironment, range: HealthRange) => ['admin', 'data', 'storage', env, range] as const,
  voice: (env: HealthEnvironment) => ['admin', 'data', 'voice', env] as const,
  academy: (env: HealthEnvironment) => ['admin', 'data', 'academy', env] as const,
};

/**
 * How long the app keeps an answer before it asks again (owner, 2026-12-12: data with cache
 * rather than live refresh; `contracts/data/v1/`, «Freshness»). Each read costs two Worker
 * requests of the free plan, so nothing refreshes on a timer, on focus or on reconnecting: only
 * opening the screen, changing the period and «Atualizar» read again.
 */
export const dataStaleMs = 60_000;

const freshness = {
  staleTime: dataStaleMs,
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
} as const;

export function useHealthSummary(env: HealthEnvironment, range: HealthRange) {
  return useQuery({
    queryKey: dataKeys.summary(env, range),
    queryFn: ({ signal }) => requestJson('GET', dataPaths.summary(env, range), { parse: parseSummary, signal }),
    ...freshness,
  });
}

export function useHealthRoutes(env: HealthEnvironment, range: HealthRange) {
  return useQuery({
    queryKey: dataKeys.routes(env, range),
    queryFn: ({ signal }) => requestJson('GET', dataPaths.routes(env, range), { parse: parseRoutes, signal }),
    ...freshness,
  });
}

export function useHealthErrors(env: HealthEnvironment, range: HealthRange) {
  return useQuery({
    queryKey: dataKeys.errors(env, range),
    queryFn: ({ signal }) => requestJson('GET', dataPaths.errors(env, range), { parse: parseErrors, signal }),
    ...freshness,
  });
}

export function useClientErrors(env: HealthEnvironment, range: HealthRange) {
  return useQuery({
    queryKey: dataKeys.clientErrors(env, range),
    queryFn: ({ signal }) => requestJson('GET', dataPaths.clientErrors(env, range), { parse: parseClientErrors, signal }),
    ...freshness,
  });
}

export function useAvailability(range: HealthRange) {
  return useQuery({
    queryKey: dataKeys.availability(range),
    queryFn: ({ signal }) => requestJson('GET', dataPaths.availability(range), { parse: parseAvailability, signal }),
    ...freshness,
  });
}

export function useUsage() {
  return useQuery({
    queryKey: dataKeys.usage,
    queryFn: ({ signal }) => requestJson('GET', dataPaths.usage, { parse: parseUsage, signal }),
    ...freshness,
  });
}

export function useStorage(env: HealthEnvironment, range: HealthRange) {
  return useQuery({
    queryKey: dataKeys.storage(env, range),
    queryFn: ({ signal }) => requestJson('GET', dataPaths.storage(env, range), { parse: parseStorage, signal }),
    ...freshness,
  });
}

/** «Canais e aulas ao vivo»: the Realtime apps' month, «Canais» and the Academia, and `env`'s rooms now. */
export function useVoiceUsage(env: HealthEnvironment) {
  return useQuery({
    queryKey: dataKeys.voice(env),
    queryFn: ({ signal }) => requestJson('GET', dataPaths.voice(env), { parse: parseVoice, signal }),
    ...freshness,
  });
}

/**
 * «Academia»: the month's person-hours of `env`'s live classes against the cap, the measured GB
 * per person-hour and the recorded lessons' videos against their ceiling. «Saúde» reads it for the
 * environment chosen, «Gestão › Academia» for the app's own.
 */
export function useAcademyUsage(env: HealthEnvironment) {
  return useQuery({
    queryKey: dataKeys.academy(env),
    queryFn: ({ signal }) => requestJson('GET', dataPaths.academy(env), { parse: parseAcademyUsage, signal }),
    ...freshness,
  });
}

const insights = '/admin/data/insights';

/** The «Insights» routes of `contracts/data/v1/`: the environment the app runs in, over a period. */
export const insightPaths = {
  community: (range: InsightRange) => `${insights}/community?range=${range}`,
  journey: (range: InsightRange) => `${insights}/journey?range=${range}`,
  diaries: (range: InsightRange) => `${insights}/diaries?range=${range}`,
  academy: (range: InsightRange) => `${insights}/academy?range=${range}`,
  academyLive: (range: InsightRange) => `${insights}/academy-live?range=${range}`,
  academyCourses: (range: InsightRange) => `${insights}/academy-courses?range=${range}`,
  moderation: (range: InsightRange) => `${insights}/moderation?range=${range}`,
  activity: (range: InsightRange) => `${insights}/activity?range=${range}`,
  retention: (range: InsightRange) => `${insights}/retention?range=${range}`,
} as const;

export const insightKeys = {
  section: (name: keyof typeof insightPaths, range: InsightRange) => ['admin', 'data', 'insights', name, range] as const,
};

export function useCommunityInsights(range: InsightRange) {
  return useQuery({
    queryKey: insightKeys.section('community', range),
    queryFn: ({ signal }) => requestJson('GET', insightPaths.community(range), { parse: parseCommunity, signal }),
    ...freshness,
  });
}

export function useJourneyInsights(range: InsightRange) {
  return useQuery({
    queryKey: insightKeys.section('journey', range),
    queryFn: ({ signal }) => requestJson('GET', insightPaths.journey(range), { parse: parseJourney, signal }),
    ...freshness,
  });
}

export function useDiaryInsights(range: InsightRange) {
  return useQuery({
    queryKey: insightKeys.section('diaries', range),
    queryFn: ({ signal }) => requestJson('GET', insightPaths.diaries(range), { parse: parseDiaries, signal }),
    ...freshness,
  });
}

export function useAcademyInsights(range: InsightRange) {
  return useQuery({
    queryKey: insightKeys.section('academy', range),
    queryFn: ({ signal }) => requestJson('GET', insightPaths.academy(range), { parse: parseAcademy, signal }),
    ...freshness,
  });
}

/** The Academia's live classes of the period: counts, the people in them and the teachers. */
export function useAcademyLiveInsights(range: InsightRange) {
  return useQuery({
    queryKey: insightKeys.section('academyLive', range),
    queryFn: ({ signal }) => requestJson('GET', insightPaths.academyLive(range), { parse: parseAcademyLive, signal }),
    ...freshness,
  });
}

/** The Academia's recorded courses of the period: courses, lessons, tracks and teachers. */
export function useAcademyCoursesInsights(range: InsightRange) {
  return useQuery({
    queryKey: insightKeys.section('academyCourses', range),
    queryFn: ({ signal }) => requestJson('GET', insightPaths.academyCourses(range), { parse: parseAcademyCourses, signal }),
    ...freshness,
  });
}

export function useModerationInsights(range: InsightRange) {
  return useQuery({
    queryKey: insightKeys.section('moderation', range),
    queryFn: ({ signal }) => requestJson('GET', insightPaths.moderation(range), { parse: parseModeration, signal }),
    ...freshness,
  });
}

export function useActivityInsights(range: InsightRange) {
  return useQuery({
    queryKey: insightKeys.section('activity', range),
    queryFn: ({ signal }) => requestJson('GET', insightPaths.activity(range), { parse: parseActivity, signal }),
    ...freshness,
  });
}

export function useRetentionInsights(range: InsightRange) {
  return useQuery({
    queryKey: insightKeys.section('retention', range),
    queryFn: ({ signal }) => requestJson('GET', insightPaths.retention(range), { parse: parseRetention, signal }),
    ...freshness,
  });
}
