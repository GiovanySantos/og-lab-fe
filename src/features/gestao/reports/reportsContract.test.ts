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
import {
  formatReportInstant,
  ignoredMessage,
  newestPartnerReport,
  partnerSource,
  reportCount,
  reportPlace,
  reportRemoval,
  reportSummary,
  suspendedMessage,
} from './reportFormat';
import {
  type MessageReportEntry,
  type PartnerReportEntry,
  isReportRefusal,
  parseNoContent,
  parseReports,
  reasonError,
  reasonMessages,
  reportFailureMessage,
  reportFailureMessages,
  reportId,
  reportRefusals,
  reportTotal,
} from './reportsContract';

/** The fixture's entries, typed by the validator: a room message, a community message, a discussion reply, a diary message and a partner space. */
function fixtureEntries(): {
  readonly room: MessageReportEntry;
  readonly community: MessageReportEntry;
  readonly reply: MessageReportEntry;
  readonly diary: MessageReportEntry;
  readonly partner: PartnerReportEntry;
} {
  const [room, community, reply, diary, partner] = parseReports(reportsDefault.body);
  if (
    room?.source !== 'room' ||
    community?.source !== 'community' ||
    reply?.source !== 'discussion' ||
    diary?.source !== 'diary' ||
    partner?.source !== 'partner'
  ) {
    throw new Error('The fixture lost its entries');
  }
  return { room, community, reply, diary, partner };
}

const refusal = (fixture: { readonly status: number; readonly body: { readonly error: string } }) =>
  new HttpError(fixture.status, fixture.body.error);

describe('the admins’ report queue of contracts/diaries/v1', () => {
  it('reads the fixtures', () => {
    const { room, community, reply: discussion, diary, partner } = fixtureEntries();
    expect(community).toEqual({
      messageId: '3a4b5c6d-7e8f-4a9b-8c0d-1e2f3a4b5c0e',
      source: 'community',
      tab: { id: 'boteco', name: 'Boteco' },
      author: { accountId: '5c6d7e8f-9a0b-4c1d-8e2f-3a4b5c6d7e8f', nickname: 'stoned', isAdmin: false },
      text: 'Vendo clone, chama no privado.',
      image: null,
      sentAt: '2026-12-13T12:02:00.000Z',
      firstReportedAt: '2026-12-13T12:10:00.000Z',
      lastReportedAt: '2026-12-13T12:40:00.000Z',
      reporters: ['aninha', 'zion'],
    });
    expect(room).toEqual({
      messageId: 'c1a2b3c4-d5e6-4f7a-8b9c-0d1e2f3a4b03',
      source: 'room',
      room: { id: '7a1c0e2f-3b4d-4e5f-8a6b-0c1d2e3f4a09', name: '@canal.do.cultivo' },
      author: { accountId: '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d', nickname: 'cobalo', isAdmin: false },
      text: 'Qual a proporção de composto por litro de água?',
      image: null,
      sentAt: '2026-12-15T19:41:00.000Z',
      firstReportedAt: '2026-12-15T20:30:00.000Z',
      lastReportedAt: '2026-12-15T20:30:00.000Z',
      reporters: ['zion'],
    });
    expect(discussion).toMatchObject({
      source: 'discussion',
      diary: null,
      discussion: { title: 'Folhas amarelando na 3ª semana de flora', forum: { id: 'duvidas', name: 'Dúvidas' } },
      isOpening: false,
      reporters: ['zion'],
    });
    expect(diary).toMatchObject({ source: 'diary', discussion: null, isOpening: false });
    expect(diary.image).toEqual({ id: '2f6b8d4a-1c3e-4a5b-9d7f-0e8c6a4b2d19', width: 1536, height: 2048 });
    expect(discussion.image).toBeNull();
    expect(diary.author).toEqual({ accountId: '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d', nickname: 'cobalo', isAdmin: false });
    expect(diary.reporters).toEqual(['aninha', 'zion']);
    expect(partner).toEqual({
      source: 'partner',
      partner: {
        id: '7a1c0e2f-3b4d-4e5f-8a6b-0c1d2e3f4a07',
        name: 'Tabacaria Ponto',
        section: { id: 'empreendedores', name: 'Empreendedores' },
        paused: false,
      },
      owner: { nickname: 'tabacaria.ponto' },
      firstReportedAt: '2026-12-04T15:20:00.000Z',
      lastReportedAt: '2026-12-04T18:05:00.000Z',
      reports: [
        { reporter: 'zion', text: 'O cupom PONTO10 não funciona no site: aparece como expirado.', reportedAt: '2026-12-04T15:20:00.000Z' },
        { reporter: 'aninha', text: 'O link do WhatsApp leva para uma página que não existe.', reportedAt: '2026-12-04T18:05:00.000Z' },
      ],
    });
    expect([room, discussion, diary, partner].map(reportId)).toEqual([room.messageId, discussion.messageId, diary.messageId, partner.partner.id]);
    expect([room, discussion, diary, partner].map(reportTotal)).toEqual([1, 1, 2, 2]);
    expect(parseReports(reportsEmpty.body)).toEqual([]);
    expect(parseNoContent(null)).toBeNull();
  });

  it('refuses an entry that says more or less than the contract', () => {
    const entry = reportsDefault.body.reports.find((item) => item.source === 'diary');
    const opening = reportsDefault.body.reports.find((item) => item.source === 'discussion');
    const off = (change: object) => () => parseReports({ reports: [{ ...entry, ...change }] });
    const offOpening = (change: object) => () => parseReports({ reports: [{ ...opening, ...change }] });

    expect(offOpening({ isOpening: true })).not.toThrow();
    expect(offOpening({ isOpening: 'no' })).toThrow(DiariesContractError);
    expect(offOpening({ diary: { id: 'x', title: 'y' } })).toThrow(DiariesContractError);
    expect(offOpening({ discussion: { id: 'x', title: 'y' } })).toThrow(DiariesContractError);
    expect(offOpening({ discussion: { id: 'x', title: 'y', forum: { id: 'z' } } })).toThrow(DiariesContractError);
    expect(offOpening({ discussion: { id: 1, title: 'y', forum: { id: 'z', name: 'w' } } })).toThrow(DiariesContractError);
    expect(offOpening({ discussion: { id: 'x', title: 2, forum: { id: 'z', name: 'w' } } })).toThrow(DiariesContractError);
    expect(offOpening({ discussion: { id: 'x', title: 'y', forum: { id: 3, name: 'w' } } })).toThrow(DiariesContractError);
    expect(offOpening({ discussion: { id: 'x', title: 'y', forum: { id: 'z', name: 4 } } })).toThrow(DiariesContractError);
    expect(off({ isOpening: true })).toThrow(DiariesContractError);
    expect(off({ discussion: opening?.discussion })).toThrow(DiariesContractError);
    expect(off({ source: 'forum' })).toThrow(DiariesContractError);
    expect(off({ diary: { id: 1, title: 'y' } })).toThrow(DiariesContractError);
    expect(off({ diary: { id: 'x', title: 2 } })).toThrow(DiariesContractError);
    expect(off({ extra: 1 })).toThrow(DiariesContractError);
    expect(off({ text: 1 })).toThrow(DiariesContractError);
    expect(off({ diary: { id: 'x' } })).toThrow(DiariesContractError);
    expect(off({ author: { accountId: 'x', nickname: 'y' } })).toThrow(DiariesContractError);
    expect(off({ author: { accountId: 'x', nickname: 'y', isAdmin: 'no' } })).toThrow(DiariesContractError);
    expect(off({ sentAt: 'ontem' })).toThrow(DiariesContractError);
    expect(off({ reporters: [] })).toThrow(DiariesContractError);
    expect(off({ image: null })).not.toThrow();
    expect(off({ image: { id: '2f6b8d4a-1c3e-4a5b-9d7f-0e8c6a4b2d19', width: 1536 } })).toThrow(DiariesContractError);
    expect(off({ image: { id: '2F6B8D4A-1C3E-4A5B-9D7F-0E8C6A4B2D19', width: 1536, height: 2048 } })).toThrow(DiariesContractError);
    expect(off({ image: { id: '2f6b8d4a-1c3e-4a5b-9d7f-0e8c6a4b2d19', width: 0, height: 2048 } })).toThrow(DiariesContractError);
    expect(off({ image: { id: '2f6b8d4a-1c3e-4a5b-9d7f-0e8c6a4b2d19', width: 1536, height: 4097 } })).toThrow(DiariesContractError);
    expect(off({ image: { id: '2f6b8d4a-1c3e-4a5b-9d7f-0e8c6a4b2d19', width: 1.5, height: 2048 } })).toThrow(DiariesContractError);
    expect(off({ image: 'x' })).toThrow(DiariesContractError);
    expect(() => parseReports({})).toThrow(DiariesContractError);
    expect(() => parseNoContent({})).toThrow(DiariesContractError);
  });

  it('refuses a room entry that says more or less than the contract', () => {
    const entry = reportsDefault.body.reports.find((item) => item.source === 'room');
    const off = (change: object) => () => parseReports({ reports: [{ ...entry, ...change }] });

    expect(off({ room: { id: 'x', name: 'y' } })).not.toThrow();
    expect(off({ diary: null })).toThrow(DiariesContractError);
    expect(off({ room: { id: 'x' } })).toThrow(DiariesContractError);
    expect(off({ room: { id: 1, name: 'y' } })).toThrow(DiariesContractError);
    expect(off({ room: { id: 'x', name: 2 } })).toThrow(DiariesContractError);
    expect(off({ reporters: [] })).toThrow(DiariesContractError);
    expect(off({ image: undefined })).toThrow(DiariesContractError);
  });

  it('refuses a community entry that says more or less than the contract', () => {
    const entry = reportsDefault.body.reports.find((item) => item.source === 'community');
    const off = (change: object) => () => parseReports({ reports: [{ ...entry, ...change }] });

    expect(off({ tab: { id: 'memes', name: 'Memes' } })).not.toThrow();
    expect(off({ image: { id: '2f6b8d4a-1c3e-4a5b-9d7f-0e8c6a4b2d19', width: 1536, height: 2048 } })).not.toThrow();
    expect(off({ diary: null })).toThrow(DiariesContractError);
    expect(off({ isOpening: false })).toThrow(DiariesContractError);
    expect(off({ tab: { id: 'x' } })).toThrow(DiariesContractError);
    expect(off({ tab: { id: 1, name: 'y' } })).toThrow(DiariesContractError);
    expect(off({ tab: { id: 'x', name: 2 } })).toThrow(DiariesContractError);
    expect(off({ tab: null })).toThrow(DiariesContractError);
    expect(off({ reporters: [] })).toThrow(DiariesContractError);
    expect(off({ image: undefined })).toThrow(DiariesContractError);
  });

  it('refuses a partner entry that says more or less than the contract', () => {
    const entry = reportsDefault.body.reports.find((item) => item.source === 'partner');
    const off = (change: object) => () => parseReports({ reports: [{ ...entry, ...change }] });
    const section = { id: 'empreendedores', name: 'Empreendedores' };
    const partner = { id: 'x', name: 'y', section, paused: false };
    const report = { reporter: 'zion', text: 'Cupom vencido.', reportedAt: '2026-12-04T15:20:00.000Z' };

    expect(off({ partner: { ...partner, paused: true } })).not.toThrow();
    expect(off({ messageId: 'x' })).toThrow(DiariesContractError);
    expect(off({ partner: { id: 'x', name: 'y', section } })).toThrow(DiariesContractError);
    expect(off({ partner: { ...partner, id: 1 } })).toThrow(DiariesContractError);
    expect(off({ partner: { ...partner, name: 2 } })).toThrow(DiariesContractError);
    expect(off({ partner: { ...partner, paused: 'no' } })).toThrow(DiariesContractError);
    expect(off({ partner: { ...partner, section: { id: 'x' } } })).toThrow(DiariesContractError);
    expect(off({ partner: { ...partner, section: { id: 3, name: 'w' } } })).toThrow(DiariesContractError);
    expect(off({ partner: { ...partner, section: { id: 'z', name: 4 } } })).toThrow(DiariesContractError);
    expect(off({ owner: { nickname: 'x', accountId: 'y' } })).toThrow(DiariesContractError);
    expect(off({ owner: { nickname: 5 } })).toThrow(DiariesContractError);
    expect(off({ firstReportedAt: 'ontem' })).toThrow(DiariesContractError);
    expect(off({ lastReportedAt: null })).toThrow(DiariesContractError);
    expect(off({ reports: [] })).toThrow(DiariesContractError);
    expect(off({ reports: 'zion' })).toThrow(DiariesContractError);
    expect(off({ reports: [{ reporter: 'zion', text: 'x' }] })).toThrow(DiariesContractError);
    expect(off({ reports: [{ ...report, reporter: 6 }] })).toThrow(DiariesContractError);
    expect(off({ reports: [{ ...report, text: null }] })).toThrow(DiariesContractError);
    expect(off({ reports: [{ ...report, reportedAt: 'ontem' }] })).toThrow(DiariesContractError);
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
    expect(suspendedMessage('zion', '7d', null)).toBe('Conta de @zion suspensa por 7 dias.');
    expect(suspendedMessage('zion', '30d', 'Mensagem excluída.')).toBe('Conta de @zion suspensa por 30 dias. Mensagem excluída.');
    expect(suspendedMessage('zion', 'none', null)).toBe('Conta de @zion suspensa sem prazo.');
  });

  it('names where a message was sent and what removing it does', () => {
    const { room, community, reply, diary } = fixtureEntries();
    if (reply.source !== 'discussion') {
      throw new Error('The fixture lost its reply');
    }
    const opening = { ...reply, isOpening: true };

    expect(reportPlace(diary)).toEqual({ term: 'Diário', name: 'Northern Lights no armário' });
    expect(reportPlace(room)).toEqual({ term: 'Sala', name: 'Sala de @canal.do.cultivo' });
    expect(reportPlace(community)).toEqual({ term: 'Comunidade', name: 'Comunidade › Boteco' });
    expect(reportRemoval(community)).toMatchObject({ action: 'Remover mensagem', done: 'Mensagem removida.', alsoLabel: 'Remover a mensagem também' });
    expect(reportRemoval(community).consequence).toBe(
      'A mensagem de @stoned na aba «Boteco» passa a aparecer como «Mensagem removida pela moderação.», e as denúncias dela são fechadas. A remoção fica registrada.',
    );
    expect(reportRemoval(room)).toMatchObject({ action: 'Excluir mensagem', done: 'Mensagem excluída.' });
    expect(reportRemoval(room).consequence).toBe('A mensagem de @cobalo sai da sala de @canal.do.cultivo para sempre, e as denúncias dela são fechadas.');
    expect(reportPlace(reply)).toEqual({ term: 'Discussão', name: 'Dúvidas › Folhas amarelando na 3ª semana de flora' });
    expect(reportRemoval(diary)).toMatchObject({ action: 'Excluir mensagem', done: 'Mensagem excluída.' });
    expect(reportRemoval(diary).consequence).toContain('«Northern Lights no armário»');
    expect(reportRemoval(reply)).toMatchObject({ action: 'Remover mensagem', done: 'Mensagem removida.' });
    expect(reportRemoval(reply).consequence).toContain('«Mensagem removida pela moderação.»');
    expect(reportRemoval(opening)).toMatchObject({ action: 'Remover discussão', alsoDone: 'Discussão removida.' });
    expect(reportRemoval(opening).consequence).toContain('sai de «Dúvidas»');
  });

  it('words a partner report: its source, its row and what «Ignorar» keeps', () => {
    const { room, community, reply, diary, partner } = fixtureEntries();

    expect(ignoredMessage(room)).toBe('Denúncias ignoradas. A mensagem continua na sala.');
    expect(ignoredMessage(community)).toBe('Denúncias ignoradas. A mensagem continua na aba.');
    expect(reportSummary(community)).toEqual({ text: community.text, line: '@stoned · Comunidade › Boteco', at: community.sentAt });
    expect(partnerSource(partner)).toBe('Parceiro · Empreendedores');
    expect(newestPartnerReport(partner)).toBe('O link do WhatsApp leva para uma página que não existe.');
    expect(newestPartnerReport({ ...partner, reports: [] })).toBe('');
    expect(reportSummary(partner)).toEqual({
      text: 'O link do WhatsApp leva para uma página que não existe.',
      line: 'Tabacaria Ponto · Parceiro · Empreendedores',
      at: '2026-12-04T18:05:00.000Z',
    });
    expect(reportSummary(diary)).toEqual({ text: diary.text, line: '@cobalo · Northern Lights no armário', at: diary.sentAt });
    expect(ignoredMessage(partner)).toBe('Denúncias ignoradas. O espaço continua no ar.');
    expect(ignoredMessage({ ...partner, partner: { ...partner.partner, paused: true } })).toBe('Denúncias ignoradas. O espaço continua pausado.');
    expect(ignoredMessage(diary)).toBe('Denúncias ignoradas. A mensagem continua no diário.');
    expect(ignoredMessage(reply)).toBe('Denúncias ignoradas. A mensagem continua na discussão.');
  });
});
