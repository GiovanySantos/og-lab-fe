import { HttpResponse, http } from 'msw';

import academyDefault from '../../contracts/data/v1/academy.default.json';
import academyEmpty from '../../contracts/data/v1/academy.empty.json';
import availabilityDefault from '../../contracts/data/v1/availability.default.json';
import availabilityEmpty from '../../contracts/data/v1/availability.empty.json';
import clientErrorsDefault from '../../contracts/data/v1/client-errors.default.json';
import clientErrorsEmpty from '../../contracts/data/v1/client-errors.empty.json';
import errorsDefault from '../../contracts/data/v1/errors.default.json';
import errorsEmpty from '../../contracts/data/v1/errors.empty.json';
import forbidden from '../../contracts/data/v1/forbidden.json';
import insightsCommunityDefault from '../../contracts/data/v1/insights-community.default.json';
import insightsCommunityEmpty from '../../contracts/data/v1/insights-community.empty.json';
import insightsJourneyDefault from '../../contracts/data/v1/insights-journey.default.json';
import insightsJourneyHidden from '../../contracts/data/v1/insights-journey.hidden.json';
import insightsDiariesDefault from '../../contracts/data/v1/insights-diaries.default.json';
import insightsDiariesEmpty from '../../contracts/data/v1/insights-diaries.empty.json';
import insightsAcademyCoursesDefault from '../../contracts/data/v1/insights-academy-courses.default.json';
import insightsAcademyCoursesEmpty from '../../contracts/data/v1/insights-academy-courses.empty.json';
import insightsAcademyLiveDefault from '../../contracts/data/v1/insights-academy-live.default.json';
import insightsAcademyLiveEmpty from '../../contracts/data/v1/insights-academy-live.empty.json';
import insightsAcademyDefault from '../../contracts/data/v1/insights-academy.default.json';
import insightsAcademyEmpty from '../../contracts/data/v1/insights-academy.empty.json';
import insightsModerationDefault from '../../contracts/data/v1/insights-moderation.default.json';
import insightsModerationEmpty from '../../contracts/data/v1/insights-moderation.empty.json';
import insightsActivityDefault from '../../contracts/data/v1/insights-activity.default.json';
import insightsActivityEmpty from '../../contracts/data/v1/insights-activity.empty.json';
import insightsRetentionDefault from '../../contracts/data/v1/insights-retention.default.json';
import insightsRetentionEmpty from '../../contracts/data/v1/insights-retention.empty.json';
import rateLimited from '../../contracts/data/v1/rate-limited.json';
import routesDefault from '../../contracts/data/v1/routes.default.json';
import routesEmpty from '../../contracts/data/v1/routes.empty.json';
import storageDefault from '../../contracts/data/v1/storage.default.json';
import storageEmpty from '../../contracts/data/v1/storage.empty.json';
import summaryDefault from '../../contracts/data/v1/summary.default.json';
import summaryEmpty from '../../contracts/data/v1/summary.empty.json';
import unavailable from '../../contracts/data/v1/unavailable.json';
import usageDefault from '../../contracts/data/v1/usage.default.json';
import voiceDefault from '../../contracts/data/v1/voice.default.json';
import voiceEmpty from '../../contracts/data/v1/voice.empty.json';
import { mockAccessCheck, refuseRequest } from './accessCheck';
import { isMockAdmin } from './mockDirectory';
import { refuseBySecondFactor } from './secondFactorGate';
import { type SessionScenario, bearerToken, fixtureResponse, mockAccountOf } from './sessionHandlers';

/**
 * `default`: the fixtures, with the period and environment asked for («Insights» too); `busy`: a full day of
 * made-up traffic, for looking at the charts in `npm run dev`; `empty`: nothing in the period;
 * `error`, `forbidden`, `rate-limited`: every route answers that refusal.
 */
export type DataScenario = 'default' | 'busy' | 'empty' | 'error' | 'forbidden' | 'rate-limited';

const dataScenarios: readonly DataScenario[] = ['default', 'busy', 'empty', 'error', 'forbidden', 'rate-limited'];

export function readDataScenario(value: string | null): DataScenario {
  return dataScenarios.find((scenario) => scenario === value) ?? 'default';
}

const bucketsOf: Readonly<Record<string, number>> = { '1h': 1, '24h': 60, '7d': 360, '30d': 1440 };
const periodOf: Readonly<Record<string, number>> = { '1h': 60, '24h': 1440, '7d': 10080, '30d': 43200 };
const noStore = { 'Cache-Control': 'no-store' };

function query(request: Request) {
  const url = new URL(request.url);
  return { env: url.searchParams.get('env') ?? 'prod', range: url.searchParams.get('range') ?? '24h' };
}

/** A smooth, repeatable day: more traffic in the afternoon, a rare 5xx. */
function busySeries(range: string, generatedAt: string) {
  const bucket = bucketsOf[range] ?? 60;
  const bucketMs = bucket * 60_000;
  const last = Math.floor(Date.parse(generatedAt) / bucketMs);
  const count = Math.ceil((periodOf[range] ?? 1440) / bucket);

  return Array.from({ length: count }, (_, index) => {
    const step = last - count + 1 + index;
    const requests = Math.round(bucket * (2 + 1.5 * Math.sin(step / 3)) + (step % 5));
    return { start: new Date(step * bucketMs).toISOString(), requests, serverErrors: step % 7 === 0 ? 1 + (step % 3) : 0 };
  });
}

/** The data routes of `contracts/data/v1/`, behind the same checks as `/admin`. No `delay()`. */
export function dataHandlers(scenarios: { readonly data: DataScenario; readonly session?: SessionScenario }) {
  const refusal = { error: unavailable, forbidden, 'rate-limited': rateLimited } as const;
  const empty = scenarios.data === 'empty';

  const on = (answer: (request: Request) => Response) => async ({ request }: { readonly request: Request }) => {
    const refused = await refuseRequest(request, scenarios.session === 'expired', mockAccessCheck);
    if (refused !== null) {
      return refused;
    }
    const account = mockAccountOf(bearerToken(request));
    if (account === null || !isMockAdmin(account)) {
      return fixtureResponse(forbidden);
    }
    const gated = refuseBySecondFactor(bearerToken(request), account.id);
    if (gated !== null) {
      return gated;
    }
    const scenario = scenarios.data;
    return scenario === 'error' || scenario === 'forbidden' || scenario === 'rate-limited'
      ? fixtureResponse(refusal[scenario])
      : answer(request);
  };

  return [
    http.get('/admin/data/health/summary', on((request) => {
      const { env, range } = query(request);
      const base = (empty ? summaryEmpty : summaryDefault).body.summary;
      const series = scenarios.data === 'busy' ? busySeries(range, base.generatedAt) : base.series;
      const requests = series.reduce((sum, bucket) => sum + bucket.requests, 0);
      const summary =
        scenarios.data === 'busy'
          ? {
              ...base,
              requests,
              perMinute: Math.round((requests / (periodOf[range] ?? 1440)) * 100) / 100,
              serverErrors: series.reduce((sum, bucket) => sum + bucket.serverErrors, 0),
              series,
            }
          : base;
      return HttpResponse.json({ summary: { ...summary, env, range, bucketMinutes: bucketsOf[range] ?? 60 } }, { headers: noStore });
    })),
    http.get('/admin/data/health/routes', on((request) => {
      const { env, range } = query(request);
      const base = (empty ? routesEmpty : routesDefault).body.routes;
      return HttpResponse.json({ routes: { ...base, env, range } }, { headers: noStore });
    })),
    http.get('/admin/data/health/errors', on((request) => {
      const { env, range } = query(request);
      const base = (empty ? errorsEmpty : errorsDefault).body.errors;
      return HttpResponse.json({ errors: { ...base, env, range } }, { headers: noStore });
    })),
    http.get('/admin/data/health/client-errors', on((request) => {
      const { env, range } = query(request);
      const base = (empty ? clientErrorsEmpty : clientErrorsDefault).body.clientErrors;
      return HttpResponse.json({ clientErrors: { ...base, env, range } }, { headers: noStore });
    })),
    // A member's browser error report (`contracts/telemetry/v1/`): accepted, and kept nowhere.
    http.post('/telemetry/client-errors', () => new HttpResponse(null, { status: 204, headers: noStore })),
    http.get('/admin/data/health/availability', on((request) => {
      const { range } = query(request);
      const base = (empty ? availabilityEmpty : availabilityDefault).body.availability;
      return HttpResponse.json(
        { availability: { ...base, range, bucketMinutes: Math.max(5, bucketsOf[range] ?? 60) } },
        { headers: noStore },
      );
    })),
    http.get('/admin/data/health/usage', on(() => fixtureResponse(usageDefault))),
    http.get('/admin/data/health/storage', on((request) => {
      const { env, range } = query(request);
      const base = (empty ? storageEmpty : storageDefault).body.storage;
      return HttpResponse.json({ storage: { ...base, env, range } }, { headers: noStore });
    })),
    http.get('/admin/data/health/voice', on((request) => {
      const base = (empty ? voiceEmpty : voiceDefault).body.voice;
      return HttpResponse.json({ voice: { ...base, env: query(request).env } }, { headers: noStore });
    })),
    // The Academia's live month: the fixture of `empty` has nothing used yet and no Realtime app.
    http.get('/admin/data/health/academy', on((request) => {
      const base = (empty ? academyEmpty : academyDefault).body.academy;
      return HttpResponse.json({ academy: { ...base, env: query(request).env } }, { headers: noStore });
    })),
    // «Insights»: the default fixtures, or the quiet ones for `empty` (the journey hidden), with the period asked for.
    http.get('/admin/data/insights/community', on((request) => {
      const base = (empty ? insightsCommunityEmpty : insightsCommunityDefault).body.community;
      return HttpResponse.json({ community: { ...base, range: query(request).range } }, { headers: noStore });
    })),
    http.get('/admin/data/insights/journey', on((request) => {
      const base = (empty ? insightsJourneyHidden : insightsJourneyDefault).body.journey;
      return HttpResponse.json({ journey: { ...base, range: query(request).range } }, { headers: noStore });
    })),
    http.get('/admin/data/insights/diaries', on((request) => {
      const base = (empty ? insightsDiariesEmpty : insightsDiariesDefault).body.diaries;
      return HttpResponse.json({ diaries: { ...base, range: query(request).range } }, { headers: noStore });
    })),
    http.get('/admin/data/insights/academy', on((request) => {
      const base = (empty ? insightsAcademyEmpty : insightsAcademyDefault).body.academy;
      return HttpResponse.json({ academy: { ...base, range: query(request).range } }, { headers: noStore });
    })),
    http.get('/admin/data/insights/academy-live', on((request) => {
      const base = (empty ? insightsAcademyLiveEmpty : insightsAcademyLiveDefault).body.academyLive;
      return HttpResponse.json({ academyLive: { ...base, range: query(request).range } }, { headers: noStore });
    })),
    http.get('/admin/data/insights/academy-courses', on((request) => {
      const base = (empty ? insightsAcademyCoursesEmpty : insightsAcademyCoursesDefault).body.academyCourses;
      return HttpResponse.json({ academyCourses: { ...base, range: query(request).range } }, { headers: noStore });
    })),
    http.get('/admin/data/insights/moderation', on((request) => {
      const base = (empty ? insightsModerationEmpty : insightsModerationDefault).body.moderation;
      return HttpResponse.json({ moderation: { ...base, range: query(request).range } }, { headers: noStore });
    })),
    // The active members per day: the fixture's last days, as many as the period has.
    http.get('/admin/data/insights/activity', on((request) => {
      const base = (empty ? insightsActivityEmpty : insightsActivityDefault).body.activity;
      const range = query(request).range;
      const days = range === '7d' ? 7 : 30;
      return HttpResponse.json({ activity: { ...base, range, perDay: base.perDay.slice(-days) } }, { headers: noStore });
    })),
    http.get('/admin/data/insights/retention', on((request) => {
      const base = (empty ? insightsRetentionEmpty : insightsRetentionDefault).body.retention;
      return HttpResponse.json({ retention: { ...base, range: query(request).range } }, { headers: noStore });
    })),
  ];
}
