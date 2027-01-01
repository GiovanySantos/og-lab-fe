import { describe, expect, it } from 'vitest';

import teachingDefault from '../../../../../contracts/academy/v1/teaching.default.json';
import { parseTeachingResponse } from '../../api/recordedCoursesContract';
import { canCancel, requestNote } from './requestText';

const [pending, approved, refused, uploaded] = parseTeachingResponse(teachingDefault.body).requests;

describe('the request texts', () => {
  it('says what comes next for each status', () => {
    if (pending === undefined || approved === undefined || refused === undefined || uploaded === undefined) {
      throw new Error('The fixture changed');
    }
    expect(requestNote(pending)).toBe('A equipe vai aprovar ou recusar o pedido.');
    expect(requestNote(approved)).toMatch(/^Envie o vídeo até 5 de jan/);
    expect(requestNote({ ...approved, expiresAt: null })).toBe('Envie o vídeo.');
    expect(requestNote(refused)).toBe('Motivo: O áudio ficou baixo: grave de novo mais perto do microfone, por favor.');
    expect(requestNote({ ...refused, reason: null })).toBe('Recusado sem motivo informado.');
    expect(requestNote({ ...pending, status: 'expired' })).toMatch(/prazo/);
    expect(requestNote(uploaded)).toBe('A aula já aparece no curso.');
    expect(requestNote({ ...uploaded, videoState: 'checking' })).toBeNull();
    expect(requestNote({ ...pending, status: 'cancelled' })).toBeNull();
  });

  it('lets only pending and approved requests be cancelled', () => {
    expect([pending, approved, refused, uploaded].map((request) => request !== undefined && canCancel(request))).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });
});
