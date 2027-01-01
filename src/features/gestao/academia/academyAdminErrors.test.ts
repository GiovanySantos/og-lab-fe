import { describe, expect, it } from 'vitest';

import courseEmpty from '../../../../contracts/academy/v1/course-empty.json';
import coverInvalid from '../../../../contracts/academy/v1/cover-invalid.json';
import invalidInput from '../../../../contracts/academy/v1/invalid-input.json';
import lastLesson from '../../../../contracts/academy/v1/last-lesson.json';
import moduleFull from '../../../../contracts/academy/v1/module-full.json';
import notFound from '../../../../contracts/academy/v1/not-found.json';
import rateLimited from '../../../../contracts/academy/v1/rate-limited.json';
import requestClosed from '../../../../contracts/academy/v1/request-closed.json';
import spaceFull from '../../../../contracts/academy/v1/space-full.json';
import stale from '../../../../contracts/academy/v1/stale.json';
import tooLarge from '../../../../contracts/academy/v1/too-large.json';
import unavailable from '../../../../contracts/academy/v1/unavailable.json';
import adminForbidden from '../../../../contracts/admin/v1/forbidden.json';
import { HttpError } from '../../../lib/http';
import { type AcademyRefusal, academyFailureMessage, academyFailureMessages, academyRefusal, academyRefusals } from './academyAdminErrors';

const asError = (fixture: { readonly status: number; readonly body: { readonly error: string } }) => new HttpError(fixture.status, fixture.body.error);

const pinned: Readonly<Record<AcademyRefusal, { readonly status: number; readonly body: { readonly error: string } }>> = {
  notFound,
  stale,
  courseEmpty,
  lastLesson,
  spaceFull,
  moduleFull,
  requestClosed,
  coverInvalid,
  tooLarge,
};

describe('academyAdminErrors', () => {
  it('pins every refusal to its fixture', () => {
    for (const [name, fixture] of Object.entries(pinned)) {
      expect(academyRefusals).toHaveProperty(name, { status: fixture.status, error: fixture.body.error });
      expect(academyRefusal(asError(fixture))).toBe(name);
      expect(academyFailureMessages).toContain(academyFailureMessage(asError(fixture)));
    }
  });

  it('says the other failures in pt-BR, never the server text', () => {
    expect(academyRefusal(new Error('x'))).toBeNull();
    expect(academyFailureMessage(asError(adminForbidden))).toBe('Sua conta não tem acesso à gestão.');
    expect(academyFailureMessage(asError(invalidInput))).toBe('Confira os dados e tente de novo.');
    expect(academyFailureMessage(asError(rateLimited))).toBe('Muitas ações seguidas. Aguarde um minuto e tente de novo.');
    expect(academyFailureMessage(asError(unavailable))).toBe('Não foi possível concluir agora. Tente de novo em instantes.');
  });
});
