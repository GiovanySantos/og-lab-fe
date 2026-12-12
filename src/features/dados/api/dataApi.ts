import { useQuery } from '@tanstack/react-query';

import { requestJson } from '../../../lib/http';
import {
  type HealthEnvironment,
  type HealthRange,
  parseAvailability,
  parseClientErrors,
  parseErrors,
  parseRoutes,
  parseSummary,
  parseUsage,
} from './dataContract';

const health = '/admin/data/health';

/** The «Saúde» routes of `contracts/data/v1/`, on the app's own origin. */
export const dataPaths = {
  summary: (env: HealthEnvironment, range: HealthRange) => `${health}/summary?env=${env}&range=${range}`,
  routes: (env: HealthEnvironment, range: HealthRange) => `${health}/routes?env=${env}&range=${range}`,
  errors: (env: HealthEnvironment, range: HealthRange) => `${health}/errors?env=${env}&range=${range}`,
  clientErrors: (env: HealthEnvironment, range: HealthRange) => `${health}/client-errors?env=${env}&range=${range}`,
  availability: (range: HealthRange) => `${health}/availability?range=${range}`,
  usage: `${health}/usage`,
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
