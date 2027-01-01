import { describe, expect, it } from 'vitest';

import academyDefault from '../../../../contracts/data/v1/academy.default.json';
import academyEmpty from '../../../../contracts/data/v1/academy.empty.json';
import availabilityDefault from '../../../../contracts/data/v1/availability.default.json';
import availabilityEmpty from '../../../../contracts/data/v1/availability.empty.json';
import clientErrorsDefault from '../../../../contracts/data/v1/client-errors.default.json';
import clientErrorsEmpty from '../../../../contracts/data/v1/client-errors.empty.json';
import errorsDefault from '../../../../contracts/data/v1/errors.default.json';
import errorsEmpty from '../../../../contracts/data/v1/errors.empty.json';
import forbidden from '../../../../contracts/data/v1/forbidden.json';
import invalidInput from '../../../../contracts/data/v1/invalid-input.json';
import rateLimited from '../../../../contracts/data/v1/rate-limited.json';
import routesDefault from '../../../../contracts/data/v1/routes.default.json';
import routesEmpty from '../../../../contracts/data/v1/routes.empty.json';
import storageDefault from '../../../../contracts/data/v1/storage.default.json';
import storageEmpty from '../../../../contracts/data/v1/storage.empty.json';
import summaryDefault from '../../../../contracts/data/v1/summary.default.json';
import summaryEmpty from '../../../../contracts/data/v1/summary.empty.json';
import unavailable from '../../../../contracts/data/v1/unavailable.json';
import usageDefault from '../../../../contracts/data/v1/usage.default.json';
import voiceDefault from '../../../../contracts/data/v1/voice.default.json';
import voiceEmpty from '../../../../contracts/data/v1/voice.empty.json';
import { HttpError, NetworkError } from '../../../lib/httpErrors';
import {
  DataContractError,
  academyNeedsAttention,
  academyVideoNeedsAttention,
  committedPersonHours,
  parseAcademyUsage,
  canRetry,
  dataFailureMessage,
  dataFailureMessages,
  dataRefusals,
  isDataRefusal,
  parseAvailability,
  parseClientErrors,
  parseErrors,
  parseRoutes,
  parseStorage,
  parseVoice,
  parseSummary,
  parseUsage,
  storageNeedsAttention,
  voiceNeedsAttention,
} from './dataContract';

const refusal = (fixture: { readonly status: number; readonly body: { readonly error: string } }) =>
  new HttpError(fixture.status, fixture.body.error);

describe('contracts/data/v1', () => {
  it('reads every success fixture', () => {
    expect(parseSummary(summaryDefault.body).latencyMs).toEqual({ p50: 42, p95: 210, p99: 640 });
    expect(parseSummary(summaryEmpty.body).latencyMs).toEqual({ p50: null, p95: null, p99: null });
    expect(parseRoutes(routesDefault.body).items.map((item) => item.route)).toEqual(['/access/me', '/diaries/:id/messages', '/admin/*']);
    expect(parseRoutes(routesEmpty.body).items).toEqual([]);
    const [api, site] = parseAvailability(availabilityDefault.body).targets;
    expect(api?.lastDownAt).toBe('2026-12-12T02:10:00.000Z');
    expect(site?.lastDownAt).toBeNull();
    expect(parseAvailability(availabilityEmpty.body).targets).toEqual([]);
    const usage = parseUsage(usageDefault.body);
    expect(usage.workerRequests).toEqual({ used: 3100, limit: 100000 });
    expect(usage.durableObjectRequests).toEqual({ used: 5200, limit: 100000 });
    expect(usage.failures).toEqual({ exceededResources: 1, scriptThrewException: 2, internalError: 0 });
  });

  it('refuses a summary that says more or less than the contract', () => {
    const summary = summaryDefault.body.summary;
    const off = (change: object) => () => parseSummary({ summary: { ...summary, ...change } });

    expect(off({ extra: 1 })).toThrow(DataContractError);
    expect(off({ env: 'dev' })).toThrow(DataContractError);
    expect(off({ range: '2h' })).toThrow(DataContractError);
    expect(off({ generatedAt: 'agora' })).toThrow(DataContractError);
    expect(off({ requests: -1 })).toThrow(DataContractError);
    expect(off({ perMinute: '2' })).toThrow(DataContractError);
    expect(off({ latencyMs: { p50: 1, p95: 2 } })).toThrow(DataContractError);
    expect(off({ latencyMs: { p50: 1, p95: 2, p99: 'x' } })).toThrow(DataContractError);
    expect(off({ series: {} })).toThrow(DataContractError);
    expect(off({ series: [{ start: 'x', requests: 1, serverErrors: 0 }] })).toThrow(DataContractError);
    expect(() => parseSummary({})).toThrow(DataContractError);
  });

  it('refuses routes, availability and usage off the contract', () => {
    const item = routesDefault.body.routes.items[0];
    expect(() => parseRoutes({ routes: { ...routesDefault.body.routes, items: [{ ...item, method: '' }] } })).toThrow(DataContractError);
    expect(() => parseRoutes({ routes: { ...routesDefault.body.routes, env: 'x' } })).toThrow(DataContractError);

    const availability = availabilityDefault.body.availability;
    const target = availability.targets[0];
    expect(() => parseAvailability({ availability: { ...availability, targets: [{ ...target, lastDownAt: 'ontem' }] } })).toThrow(
      DataContractError,
    );
    expect(() =>
      parseAvailability({ availability: { ...availability, targets: [{ ...target, series: [{ start: target?.series[0]?.start, up: 1 }] }] } }),
    ).toThrow(DataContractError);

    const usage = usageDefault.body.usage;
    expect(() => parseUsage({ usage: { ...usage, workerRequests: { used: 1 } } })).toThrow(DataContractError);
    expect(() => parseUsage({ usage: { ...usage, durableObjectRequests: { used: -1, limit: 100000 } } })).toThrow(DataContractError);
    const withoutDurableObjects = Object.fromEntries(Object.entries(usage).filter(([key]) => key !== 'durableObjectRequests'));
    expect(() => parseUsage({ usage: withoutDurableObjects })).toThrow(DataContractError);
    expect(() => parseUsage({ usage: { ...usage, failures: { exceededResources: 1 } } })).toThrow(DataContractError);
    expect(() => parseUsage({ usage: { ...usage, scripts: [{ script: 'x', requests: 1 }] } })).toThrow(DataContractError);
  });

  it('reads the errors, with an empty class and frames for a 5xx without a failure', () => {
    const errors = parseErrors(errorsDefault.body);
    expect(errors.groups.map((group) => group.errorClass)).toEqual(['DeadlineExceededError', '']);
    expect(errors.recent[0]?.requestId).toBe('8f1e2d3c4b5a6978-GRU');
    expect(parseErrors(errorsEmpty.body).groups).toEqual([]);

    const body = errorsDefault.body.errors;
    const group = body.groups[0];
    const occurrence = body.recent[0];
    expect(() => parseErrors({ errors: { ...body, groups: [{ ...group, frames: null }] } })).toThrow(DataContractError);
    expect(() => parseErrors({ errors: { ...body, recent: [{ ...occurrence, requestId: '' }] } })).toThrow(DataContractError);
    expect(() => parseErrors({ errors: { ...body, recent: [{ ...occurrence, at: 'agora' }] } })).toThrow(DataContractError);
    expect(() => parseErrors({ errors: { ...body, groups: 'x' } })).toThrow(DataContractError);
  });

  it('reads the browser errors, with empty frames for a rejection of a non-Error', () => {
    const clientErrors = parseClientErrors(clientErrorsDefault.body);
    expect(clientErrors.groups.map((group) => [group.kind, group.errorClass, group.frames])).toEqual([
      ['error', 'TypeError', 'renderFeed@index-B3k9x2.js:1 < DiaryFeed@index-B3k9x2.js:1'],
      ['rejection', 'NonError', ''],
    ]);
    expect(parseClientErrors(clientErrorsEmpty.body).groups).toEqual([]);

    const body = clientErrorsDefault.body.clientErrors;
    const group = body.groups[0];
    expect(() => parseClientErrors({ clientErrors: { ...body, groups: [{ ...group, kind: 'warning' }] } })).toThrow(DataContractError);
    expect(() => parseClientErrors({ clientErrors: { ...body, groups: [{ ...group, page: '' }] } })).toThrow(DataContractError);
    expect(() => parseClientErrors({ clientErrors: { ...body, range: '1y' } })).toThrow(DataContractError);
    expect(() => parseClientErrors({ errors: body })).toThrow(DataContractError);
  });

  it('reads the voice channels’ month, and warns at 80 % of the free audio or a forecast past it', () => {
    const voice = parseVoice(voiceDefault.body);
    expect(voice).toEqual(voiceDefault.body.voice);
    expect(voiceNeedsAttention(voice)).toBe(false);

    expect(voice.academy).toEqual({ egressBytes: 230000000000, forecastBytes: 345696969696 });

    const quiet = parseVoice(voiceEmpty.body);
    expect(quiet.rooms).toEqual({ open: 0, people: 0, micsOn: 0 });
    expect(quiet.academy).toBeNull();
    expect(voiceNeedsAttention(quiet)).toBe(false);

    const total = (egressUsed: number, forecastBytes: number) => ({
      egressBytes: { used: egressUsed, limit: 1_000_000_000_000 },
      forecastBytes,
    });
    expect(voiceNeedsAttention({ ...quiet, total: total(800_000_000_000, 800_000_000_000) })).toBe(true);
    expect(voiceNeedsAttention({ ...quiet, total: total(0, 1_000_000_000_001) })).toBe(true);
    // The warnings read the total, not «Canais» alone.
    expect(
      voiceNeedsAttention({ ...quiet, egressBytes: { used: 900_000_000_000, limit: 1_000_000_000_000 }, forecastBytes: 2e12 }),
    ).toBe(false);

    const base = voiceDefault.body.voice;
    expect(() => parseVoice({ voice: { ...base, academy: { egressBytes: 1 } } })).toThrow(DataContractError);
    expect(() => parseVoice({ voice: { ...base, academy: { egressBytes: -1, forecastBytes: 0 } } })).toThrow(DataContractError);
    expect(() => parseVoice({ voice: { ...base, total: { egressBytes: { used: 1, limit: 1 } } } })).toThrow(DataContractError);
    expect(() => parseVoice({ voice: { ...base, total: { ...base.total, forecastBytes: '1' } } })).toThrow(DataContractError);
    const withoutAcademy = Object.fromEntries(Object.entries(base).filter(([key]) => key !== 'academy'));
    expect(() => parseVoice({ voice: withoutAcademy })).toThrow(DataContractError);

    const cost = (costUsd: unknown) => ({ voice: { ...voiceDefault.body.voice, costUsd } });
    expect(() => parseVoice(cost({ month: -1, forecast: 0 }))).toThrow();
    expect(() => parseVoice(cost({ month: 0, forecast: Number.POSITIVE_INFINITY }))).toThrow();
    expect(() => parseVoice(cost({ month: '1', forecast: 0 }))).toThrow();
    expect(() => parseVoice({ voice: { ...voiceDefault.body.voice, rooms: { open: 1, people: 1 } } })).toThrow();
    expect(() => parseVoice({ voice: voiceDefault.body.voice, more: 1 })).toThrow();
  });

  it('reads the Academia’s live month, with no measure while nothing is used, and warns from 80 % of the cap', () => {
    const usage = parseAcademyUsage(academyDefault.body);
    expect(usage).toEqual(academyDefault.body.academy);
    expect(committedPersonHours(usage)).toBe(530.5);
    expect(academyNeedsAttention(usage)).toBe(false);
    const quiet = parseAcademyUsage(academyEmpty.body);
    expect(quiet).toEqual(academyEmpty.body.academy);
    expect(academyNeedsAttention(quiet)).toBe(false);
    const hours = (used: number, scheduled: number) => ({ ...usage, personHours: { used, scheduled, free: 0, cap: 720 } });
    expect(academyNeedsAttention(hours(500, 75.9))).toBe(false);
    expect(academyNeedsAttention(hours(500, 76))).toBe(true);
    expect(academyNeedsAttention(hours(700, 100))).toBe(true);
  });

  it('reads the lesson videos’ space and warns from 80 % of its ceiling', () => {
    expect(parseAcademyUsage(academyDefault.body).video).toEqual({
      usedBytes: 2684354560,
      ceilingBytes: 6442450944,
      storedHours: 4.6,
      readyVideos: 19,
    });
    const space = (usedBytes: number) => ({ usedBytes, ceilingBytes: 1000, storedHours: 0, readyVideos: 0 });
    expect(academyVideoNeedsAttention(space(799))).toBe(false);
    expect(academyVideoNeedsAttention(space(800))).toBe(true);
    expect(academyVideoNeedsAttention(space(1200))).toBe(true);
  });

  it('refuses an academy body off the contract', () => {
    const academy = academyDefault.body.academy;
    for (const read of [
      () => parseAcademyUsage({ academy: { ...academy, env: 'dev' } }),
      () => parseAcademyUsage({ academy: { ...academy, month: '2026-13' } }),
      () => parseAcademyUsage({ academy: { ...academy, month: '12/2026' } }),
      () => parseAcademyUsage({ academy: { ...academy, personHours: { ...academy.personHours, cap: -1 } } }),
      () => parseAcademyUsage({ academy: { ...academy, personHours: { used: 1, scheduled: 1, free: 1 } } }),
      () => parseAcademyUsage({ academy: { ...academy, egressBytes: '455' } }),
      () => parseAcademyUsage({ academy: { ...academy, gbPerPersonHour: -1 } }),
      () => parseAcademyUsage({ academy: { ...academy, estimatedGbPerPersonHour: null } }),
      () => parseAcademyUsage({ academy: { ...academy, extra: 1 } }),
      () => parseAcademyUsage({ academy: { ...academy, video: null } }),
      () => parseAcademyUsage({ academy: { ...academy, video: { ...academy.video, usedBytes: -1 } } }),
      () => parseAcademyUsage({ academy: { ...academy, video: { usedBytes: 0, ceilingBytes: 0, storedHours: 0 } } }),
      () => parseAcademyUsage({ usage: academy }),
    ]) {
      expect(read).toThrow(DataContractError);
    }
  });

  it('reads the image storage, and warns at 80 % of an allowance, a failed operation or a stopped removal', () => {
    const storage = parseStorage(storageDefault.body);
    expect(storage.account.storedBytes).toEqual({ used: 1288490188, limit: 10737418240 });
    expect(storage.bucket).toEqual({ storedBytes: 1073741824, objects: 2311, operationErrors: 2 });
    expect(storage.uploads.tooLarge).toBe(3);
    expect(storageNeedsAttention(storage)).toBe(true);

    const quiet = parseStorage(storageEmpty.body);
    expect(quiet.env).toBe('beta');
    expect(storageNeedsAttention(quiet)).toBe(false);

    const with_ = (change: object) => ({ ...quiet, ...change });
    expect(storageNeedsAttention(with_({ account: { ...quiet.account, reads: { used: 8_000_000, limit: 10_000_000 } } }))).toBe(true);
    expect(storageNeedsAttention(with_({ account: { ...quiet.account, writes: { used: 799_999, limit: 1_000_000 } } }))).toBe(false);
    expect(storageNeedsAttention(with_({ cleanup: { awaitingRemoval: 1, expiredPending: 0 } }))).toBe(true);
    expect(storageNeedsAttention(with_({ cleanup: { awaitingRemoval: 0, expiredPending: 4 } }))).toBe(true);
  });

  it('refuses a storage body off the contract', () => {
    const body = storageDefault.body.storage;
    const off = (change: object) => () => parseStorage({ storage: { ...body, ...change } });

    expect(off({ extra: 1 })).toThrow(DataContractError);
    expect(off({ env: 'dev' })).toThrow(DataContractError);
    expect(off({ monthStart: 'dezembro' })).toThrow(DataContractError);
    expect(off({ account: { ...body.account, reads: { used: 1 } } })).toThrow(DataContractError);
    expect(off({ account: { storedBytes: body.account.storedBytes, writes: body.account.writes } })).toThrow(DataContractError);
    expect(off({ bucket: { ...body.bucket, objects: -1 } })).toThrow(DataContractError);
    expect(off({ uploads: { ...body.uploads, rateLimited: '0' } })).toThrow(DataContractError);
    expect(off({ cleanup: { awaitingRemoval: 0 } })).toThrow(DataContractError);
    expect(() => parseStorage({ usage: body })).toThrow(DataContractError);
  });

  it('pins the refusals it tells apart to the fixtures, and says each in Portuguese', () => {
    expect(dataRefusals.forbidden.error).toBe(forbidden.body.error);
    expect(dataRefusals.rateLimited.error).toBe(rateLimited.body.error);
    expect(dataRefusals.unavailable.error).toBe(unavailable.body.error);
    expect(isDataRefusal(refusal(forbidden), 'forbidden')).toBe(true);
    expect(isDataRefusal(refusal(unavailable), 'forbidden')).toBe(false);

    expect(dataFailureMessage(refusal(forbidden))).toBe(dataFailureMessages[0]);
    expect(dataFailureMessage(refusal(rateLimited))).toBe(dataFailureMessages[1]);
    expect(dataFailureMessage(refusal(unavailable))).toBe(dataFailureMessages[2]);
    expect(dataFailureMessage(refusal(invalidInput))).toBe(dataFailureMessages[3]);
    expect(dataFailureMessage(new NetworkError('down'))).toBe(dataFailureMessages[3]);
    expect(canRetry(refusal(forbidden))).toBe(false);
    expect(canRetry(refusal(unavailable))).toBe(true);
  });
});
