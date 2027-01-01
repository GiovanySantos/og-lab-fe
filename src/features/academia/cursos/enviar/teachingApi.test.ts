import { describe, expect, it } from 'vitest';

import forbiddenFixture from '../../../../../contracts/academy/v1/forbidden.json';
import termRequiredFixture from '../../../../../contracts/academy/v1/term-required.json';
import spaceFullFixture from '../../../../../contracts/academy/v1/space-full.json';
import moduleFullFixture from '../../../../../contracts/academy/v1/module-full.json';
import overLimitsFixture from '../../../../../contracts/academy/v1/over-limits.json';
import requestClosedFixture from '../../../../../contracts/academy/v1/request-closed.json';
import requestExpiredFixture from '../../../../../contracts/academy/v1/request-expired.json';
import durationMismatchFixture from '../../../../../contracts/academy/v1/duration-mismatch.json';
import partsMissingFixture from '../../../../../contracts/academy/v1/parts-missing.json';
import notFoundFixture from '../../../../../contracts/academy/v1/not-found.json';
import videoInvalidFixture from '../../../../../contracts/academy/v1/video-invalid.json';
import { HttpError } from '../../../../lib/http';
import {
  type TeachingRefusal,
  isTeachingRefusal,
  requestFailureMessage,
  requestFailureMessages,
  teachingPaths,
  teachingRefusals,
  uploadFailureMessage,
  uploadFailureMessages,
  videoInvalidReason,
} from './teachingApi';

const fixtures: Readonly<Record<TeachingRefusal, { readonly status: number; readonly body: { readonly error: string } }>> = {
  forbidden: forbiddenFixture,
  termRequired: termRequiredFixture,
  spaceFull: spaceFullFixture,
  moduleFull: moduleFullFixture,
  overLimits: overLimitsFixture,
  requestClosed: requestClosedFixture,
  requestExpired: requestExpiredFixture,
  durationMismatch: durationMismatchFixture,
  partsMissing: partsMissingFixture,
  notFound: notFoundFixture,
};

const refusal = (name: TeachingRefusal) => new HttpError(teachingRefusals[name].status, teachingRefusals[name].error);

describe('the teachers’ routes', () => {
  it('names the contract’s paths', () => {
    expect(teachingPaths.part('v', 3)).toBe('/academy/uploads/v/parts/3');
    expect(teachingPaths.reserve('r')).toBe('/academy/video-requests/r/upload');
    expect(teachingPaths.complete('v')).toBe('/academy/uploads/v/complete');
    expect(teachingPaths.upload('v')).toBe('/academy/uploads/v');
    expect(teachingPaths.videoRequest('r')).toBe('/academy/video-requests/r');
  });

  it('tells each refusal by the exact status and text of its fixture', () => {
    for (const [name, refused] of Object.entries(teachingRefusals)) {
      const fixture = Object.entries(fixtures).find(([key]) => key === name)?.[1];
      expect(refused).toEqual({ status: fixture?.status, error: fixture?.body.error });
    }
    expect(isTeachingRefusal(refusal('spaceFull'), 'spaceFull')).toBe(true);
    expect(isTeachingRefusal(new HttpError(409, 'other'), 'spaceFull')).toBe(false);
  });

  it('reads the reason of video-invalid.json alone', () => {
    const fixture = videoInvalidFixture;
    expect(videoInvalidReason(new HttpError(422, 'The video did not pass the check.', fixture.body))).toBe('notFaststart');
    expect(videoInvalidReason(new HttpError(422, 'x', { error: 'x' }))).toBeNull();
    expect(videoInvalidReason(new HttpError(409, 'x', fixture.body))).toBeNull();
    expect(videoInvalidReason(new Error('x'))).toBeNull();
  });

  it('puts every refusal in pt-BR, never the server’s text', () => {
    expect(requestFailureMessage(refusal('moduleFull'))).toBe('Este módulo já tem o máximo de aulas. Escolha outro módulo.');
    expect(requestFailureMessage(new Error('x'))).toBe(requestFailureMessages.at(-1));
    expect(uploadFailureMessage(refusal('requestExpired'))).toBe('O prazo deste pedido acabou. Faça um novo pedido.');
    expect(uploadFailureMessage(new HttpError(503, 'x'))).toBe(uploadFailureMessages.at(-1));
  });
});
