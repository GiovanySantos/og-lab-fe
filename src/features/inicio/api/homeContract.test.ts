import { describe, expect, it } from 'vitest';

import forbidden from '../../../../contracts/home/v1/forbidden.json';
import noticeCreated from '../../../../contracts/home/v1/notice.created.json';
import noticeDefault from '../../../../contracts/home/v1/notice.default.json';
import noticesDefault from '../../../../contracts/home/v1/notices.default.json';
import noticesEmpty from '../../../../contracts/home/v1/notices.empty.json';
import notFound from '../../../../contracts/home/v1/not-found.json';
import rulesAccepted from '../../../../contracts/home/v1/rules.accepted.json';
import rulesNone from '../../../../contracts/home/v1/rules.none.json';
import rulesPending from '../../../../contracts/home/v1/rules.pending.json';
import rulesUpdated from '../../../../contracts/home/v1/rules.updated.json';
import stale from '../../../../contracts/home/v1/stale.json';
import { HttpError } from '../../../lib/http';
import { formatNoticeDate, formatRulesDate, nextExpiry, validNotices } from './homeApi';
import {
  HomeContractError,
  homeFailureMessage,
  homeFailureMessages,
  homeRefusals,
  longTextMessages,
  noticeTextError,
  noticeTextMax,
  noticeTitleError,
  noticeTitleMessages,
  parseNoContent,
  parseNoticeBody,
  parseNotices,
  parseRulesReading,
  rulesTextError,
  rulesTextMax,
} from './homeContract';

describe('the home contract validator', () => {
  it('reads every success fixture of contracts/home/v1', () => {
    expect(parseNotices(noticesDefault.body)).toHaveLength(4);
    expect(parseNotices(noticesEmpty.body)).toEqual([]);
    expect(parseNoticeBody(noticeCreated.body).title).toBe('Bem-vindas, novas turmas');
    expect(parseNoticeBody(noticeDefault.body).id).toBe('7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f');
    expect(parseRulesReading(rulesPending.body)).toMatchObject({ accepted: false, rules: { version: 2 } });
    expect(parseRulesReading(rulesAccepted.body).accepted).toBe(true);
    expect(parseRulesReading(rulesNone.body)).toEqual({ rules: null, accepted: false });
    expect(parseRulesReading(rulesUpdated.body)).toMatchObject({ accepted: true, rules: { version: 3 } });
    expect(parseNoContent(null)).toBeNull();
  });

  it.each([
    ['an extra key', { notices: [], more: 1 }],
    ['a notice without its expiry', { notices: [{ id: 'a', title: 't', text: 'x', publishedAt: '2026-12-10T00:00:00Z' }] }],
    ['a date that is not one', { notices: [{ id: 'a', title: 't', text: 'x', publishedAt: 'ontem', expiresAt: 'hoje' }] }],
  ])('refuses notices with %s', (_case, body) => {
    expect(() => parseNotices(body)).toThrow(HomeContractError);
  });

  it.each([
    ['a version of zero', { rules: { version: 0, text: 'x', publishedAt: '2026-12-10T00:00:00Z' }, accepted: false }],
    ['accepted rules that do not exist', { rules: null, accepted: true }],
    ['a string for accepted', { rules: null, accepted: 'no' }],
  ])('refuses a rules reading with %s', (_case, body) => {
    expect(() => parseRulesReading(body)).toThrow(HomeContractError);
  });

  it('refuses a 204 with a body and a notice body without its key', () => {
    expect(() => parseNoContent({})).toThrow(HomeContractError);
    expect(() => parseNoticeBody({})).toThrow(HomeContractError);
  });

  it('tells the refusals apart by the fixtures’ exact strings', () => {
    expect(homeRefusals.notFound).toEqual({ status: notFound.status, error: notFound.body.error });
    expect(homeRefusals.stale).toEqual({ status: stale.status, error: stale.body.error });
    expect(homeRefusals.forbidden).toEqual({ status: forbidden.status, error: forbidden.body.error });
    expect(homeFailureMessage(new HttpError(404, notFound.body.error))).toBe('Este aviso já expirou ou foi excluído.');
    expect(homeFailureMessage(new HttpError(403, forbidden.body.error))).toBe('Sua conta não pode fazer esta alteração.');
    expect(homeFailureMessage(new HttpError(400, 'Invalid home request.'))).toBe('Não foi possível salvar. Confira os campos.');
    expect(homeFailureMessage(new HttpError(429, 'x'))).toBe('Muitas ações seguidas. Aguarde um minuto e tente de novo.');
    expect(homeFailureMessage(new Error('x'))).toBe('Não foi possível concluir agora. Tente de novo em instantes.');
  });

  it('checks titles and texts as og-lab-be counts them', () => {
    expect(noticeTitleError('  ')).toBe('Escreva um título.');
    expect(noticeTitleError('😀'.repeat(80))).toBeUndefined();
    expect(noticeTitleError('a'.repeat(81))).toBe('O título pode ter até 80 caracteres.');
    expect(noticeTitleError('linha\nquebrada')).toBe('O título tem um caractere que não pode ser usado.');
    expect(noticeTextError('uma\nduas')).toBeUndefined();
    expect(noticeTextError('a​b')).toBe('O texto tem um caractere que não pode ser usado.');
    expect(noticeTextError('a'.repeat(501))).toBe('O texto pode ter até 500 caracteres.');
    expect(rulesTextError('a'.repeat(10_001))).toBe('O texto pode ter até 10.000 caracteres.');
  });
});

describe('the board helpers', () => {
  const notices = parseNotices(noticesDefault.body);

  it('keeps the notices still valid, newest first', () => {
    const now = Date.parse('2026-12-10T19:00:00.000Z');
    expect(validNotices(notices, now).map((notice) => notice.title)).toEqual([
      'Aula ao vivo hoje às 20h',
      'Manutenção rápida à noite',
      'Novos diários públicos',
    ]);
    expect(nextExpiry(notices, now)).toBe(Date.parse('2026-12-10T22:15:00.000Z'));
    expect(nextExpiry(notices, Date.parse('2026-12-12T00:00:00.000Z'))).toBeNull();
  });

  it('formats dates in Brasília time', () => {
    expect(formatNoticeDate('2026-12-10T14:00:00.000Z')).toBe('10 dez · 11h00');
    expect(formatRulesDate('2026-12-10T12:00:00.000Z')).toBe('10/12/2026');
  });
});

// The lists size the reserved rooms (design-system.md, «Layout stability»).
describe('the home messages lists', () => {
  it('hold every error a notice’s title and text and the rules’ text can show', () => {
    for (const value of ['', 'a'.repeat(81), 'Aviso\u0007']) {
      expect(noticeTitleMessages).toContain(noticeTitleError(value));
    }
    for (const value of ['', 'a'.repeat(501), 'Texto\u0007']) {
      expect(longTextMessages(noticeTextMax)).toContain(noticeTextError(value));
    }
    for (const value of ['', 'a'.repeat(10_001), 'Texto\u0007']) {
      expect(longTextMessages(rulesTextMax)).toContain(rulesTextError(value));
    }
  });

  it('hold every failure a home write can show', () => {
    for (const error of [
      new HttpError(404, notFound.body.error),
      new HttpError(403, forbidden.body.error),
      new HttpError(400, 'x'),
      new HttpError(429, 'x'),
      new HttpError(503, 'x'),
      new Error('offline'),
    ]) {
      expect(homeFailureMessages).toContain(homeFailureMessage(error));
    }
  });
});

