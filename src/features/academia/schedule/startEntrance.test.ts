import { afterEach, describe, expect, it, vi } from 'vitest';

import forbidden from '../../../../contracts/academy/v1/forbidden.json';
import busy from '../../../../contracts/academy/v1/live-class-schedule.busy.json';
import hostUnfit from '../../../../contracts/academy/v1/live-class-schedule.host-unfit.json';
import hostUnknown from '../../../../contracts/academy/v1/live-class-schedule.host-unknown.json';
import meetingMissing from '../../../../contracts/academy/v1/live-class-schedule.meeting-missing.json';
import notStartable from '../../../../contracts/academy/v1/live-class-schedule.not-startable.json';
import start from '../../../../contracts/academy/v1/live-class-schedule.start.json';
import zoomUnavailable from '../../../../contracts/academy/v1/live-class-schedule.zoom-unavailable.json';
import rateLimited from '../../../../contracts/academy/v1/rate-limited.json';
import { HttpError } from '../../../lib/http';
import { connectSession } from '../../../lib/session';
import { createFakeAuthClient } from '../../../test/testAuthClient';
import { startEntrance, startFailureMessages } from './startEntrance';

const classId = '7c000001-3333-4333-8333-000000000001';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the way in of a class’s teacher', () => {
  it('asks to start the class, without a body, and hands over the entry as it came', async () => {
    const fetched = vi.fn<typeof fetch>(() => Promise.resolve(Response.json(start.body)));
    vi.stubGlobal('fetch', fetched);
    connectSession(createFakeAuthClient('student'));

    await expect(startEntrance(classId).request(new AbortController().signal)).resolves.toEqual(start.body);
    expect(fetched).toHaveBeenCalledOnce();
    const [url, init] = fetched.mock.calls[0] ?? [];
    expect(url instanceof URL ? url.pathname : url).toBe(`/academy/live-class-schedule/${classId}/start`);
    expect(init).toMatchObject({ method: 'POST', body: null });
  });

  it.each([
    ['too early', notStartable, 'Ainda não dá para iniciar: a sala abre 15 minutos antes do horário.'],
    ['an edit under way', busy, 'Alguém está mudando esta aula agora. Tente de novo em instantes.'],
    ['no meeting', meetingMissing, 'A reunião desta aula não existe mais no Zoom. Cancele a aula e agende outra.'],
    [
      'a user or a meeting that does not fit',
      hostUnfit,
      'Sua conta no Zoom está sem licença ou a reunião foi mudada lá. Fale com a equipe.',
    ],
    ['a user Zoom does not know', hostUnknown, 'Sua conta não está mais no Zoom da OG Lab. Fale com a equipe.'],
    [
      'Zoom out of reach',
      zoomUnavailable,
      'O Zoom não respondeu e a sala não abriu. Tente de novo em instantes.',
    ],
    ['the right taken away', forbidden, 'Sua conta não pode iniciar esta aula. Fale com a equipe.'],
    ['too many starts', rateLimited, 'Muitas tentativas seguidas. Tente de novo mais tarde.'],
  ])('says in its own words: %s', (_case, fixture, text) => {
    const { refusalOf, outdates } = startEntrance(classId);
    const refusal = refusalOf(new HttpError(fixture.status, fixture.body.error));

    expect(refusal).toBe(text);
    expect(startFailureMessages).toContain(text);
    expect(outdates(refusal)).toBe(true);
  });

  it.each([
    ['another 409', new HttpError(409, 'Something new.')],
    ['a 500', new HttpError(500, 'boom')],
    ['an answer that never came', new TypeError('Failed to fetch')],
  ])('never shows the server’s text for %s', (_case, error) => {
    const refusal = startEntrance(classId).refusalOf(error);

    expect(refusal).toBe('Não foi possível abrir a sala agora. Tente de novo em instantes.');
    expect(startFailureMessages).toContain(refusal);
  });
});
