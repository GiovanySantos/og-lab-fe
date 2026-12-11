import { describe, expect, it } from 'vitest';

import accessSelf from '../../../../contracts/access/v1/self.json';
import accessTargetIsAdmin from '../../../../contracts/access/v1/target-is-admin.json';
import forbidden from '../../../../contracts/diaries/v1/forbidden.json';
import invalidInput from '../../../../contracts/diaries/v1/invalid-input.json';
import notFound from '../../../../contracts/diaries/v1/not-found.json';
import rateLimited from '../../../../contracts/diaries/v1/rate-limited.json';
import reportsDefault from '../../../../contracts/diaries/v1/reports.default.json';
import reportsEmpty from '../../../../contracts/diaries/v1/reports.empty.json';
import unavailable from '../../../../contracts/diaries/v1/unavailable.json';
import { HttpError } from '../../../lib/httpErrors';
import { DiariesContractError } from '../../diarios/api/diaryFields';
import { formatReportInstant, reportCount, suspendedMessage } from './reportFormat';
import {
  isReportRefusal,
  parseNoContent,
  parseReports,
  reasonError,
  reasonMessages,
  reportFailureMessage,
  reportFailureMessages,
  reportRefusals,
} from './reportsContract';

const refusal = (fixture: { readonly status: number; readonly body: { readonly error: string } }) =>
  new HttpError(fixture.status, fixture.body.error);

describe('the admins’ report queue of contracts/diaries/v1', () => {
  it('reads the fixtures', () => {
    const [entry] = parseReports(reportsDefault.body);
    expect(entry?.author).toEqual({ accountId: '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d', nickname: 'cobalo', isAdmin: false });
    expect(entry?.reporters).toEqual(['aninha', 'zion']);
    expect(parseReports(reportsEmpty.body)).toEqual([]);
    expect(parseNoContent(null)).toBeNull();
  });

  it('refuses an entry that says more or less than the contract', () => {
    const entry = reportsDefault.body.reports[0];
    const off = (change: object) => () => parseReports({ reports: [{ ...entry, ...change }] });

    expect(off({ extra: 1 })).toThrow(DiariesContractError);
    expect(off({ text: 1 })).toThrow(DiariesContractError);
    expect(off({ diary: { id: 'x' } })).toThrow(DiariesContractError);
    expect(off({ author: { accountId: 'x', nickname: 'y' } })).toThrow(DiariesContractError);
    expect(off({ author: { accountId: 'x', nickname: 'y', isAdmin: 'no' } })).toThrow(DiariesContractError);
    expect(off({ sentAt: 'ontem' })).toThrow(DiariesContractError);
    expect(off({ reporters: [] })).toThrow(DiariesContractError);
    expect(() => parseReports({})).toThrow(DiariesContractError);
    expect(() => parseNoContent({})).toThrow(DiariesContractError);
  });

  it('pins the refusals it tells apart to the fixtures', () => {
    expect(reportRefusals.forbidden.error).toBe(forbidden.body.error);
    expect(reportRefusals.notFound.error).toBe(notFound.body.error);
    expect(reportRefusals.self.error).toBe(accessSelf.body.error);
    expect(reportRefusals.targetIsAdmin.error).toBe(accessTargetIsAdmin.body.error);
    expect(isReportRefusal(refusal(notFound), 'notFound')).toBe(true);
    expect(isReportRefusal(refusal(forbidden), 'notFound')).toBe(false);
  });

  it('words every failure in pt-BR, each with room kept for it', () => {
    const shown = [notFound, forbidden, accessSelf, accessTargetIsAdmin, invalidInput, rateLimited, unavailable].map((fixture) =>
      reportFailureMessage(refusal(fixture)),
    );
    expect(shown).toEqual([...reportFailureMessages]);
    expect(reportFailureMessage(new Error('offline'))).toBe(reportFailureMessages[6]);
  });

  it('checks the reason as og-lab-be does', () => {
    expect(reasonError('  ')).toBe(reasonMessages[0]);
    expect(reasonError('a'.repeat(501))).toBe(reasonMessages[1]);
    expect(reasonError('a​b')).toBe(reasonMessages[2]);
    expect(reasonError(' Venda de sementes. ')).toBeUndefined();
  });

  it('formats the dates, the count and the toast of a suspension', () => {
    expect(formatReportInstant('2026-12-07T10:40:00.000Z')).toBe('07/12/2026 07:40');
    expect(reportCount(1)).toBe('1 denúncia');
    expect(reportCount(3)).toBe('3 denúncias');
    expect(suspendedMessage('zion', '7d', false)).toBe('Conta de @zion suspensa por 7 dias.');
    expect(suspendedMessage('zion', '30d', true)).toBe('Conta de @zion suspensa por 30 dias. Mensagem excluída.');
    expect(suspendedMessage('zion', 'none', false)).toBe('Conta de @zion suspensa sem prazo.');
  });
});
