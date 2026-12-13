import { describe, expect, it } from 'vitest';

import type { LiveAttempt } from '../../live/useLiveRoom';
import { type ClassRoomState, classRoomMessages, describeClassRoom } from './classRoomView';

const state: ClassRoomState = {
  startsAt: '2026-11-12T19:00:00-03:00',
  loaded: true,
  failed: false,
  zoomReady: true,
  withinWindow: true,
};
const idle: LiveAttempt<string> = { kind: 'idle' };
const gone = 'Esta aula já terminou, foi cancelada ou não é sua.';

function room(presence: 'connecting' | 'waiting' | 'connected' | 'reconnecting'): LiveAttempt<string> {
  return { kind: 'room', view: 'component', presence };
}

describe('what the teacher’s page says and offers', () => {
  it('waits for a click once the class may be opened', () => {
    expect(describeClassRoom(state, idle)).toEqual({
      status:
        'A aula abre aqui no site. Os alunos esperam na sala até você aceitar cada um. Para compartilhar a tela, use um computador.',
      alert: '',
      action: { kind: 'start', label: 'Abrir a sala', available: true },
      roomOpen: false,
      bandStatus: '',
    });
  });

  it('says from when, before that', () => {
    expect(describeClassRoom({ ...state, withinWindow: false }, idle)).toMatchObject({
      status: 'Você pode iniciar a partir de 12 nov · 18h45.',
      action: { label: 'Abrir a sala', available: false },
    });
  });

  it('is off while Zoom is not set up', () => {
    expect(describeClassRoom({ ...state, zoomReady: false }, idle)).toMatchObject({
      status: 'O Zoom ainda não foi configurado. Fale com a equipe.',
      action: { label: 'Abrir a sala', available: false },
    });
  });

  it('keeps the button while the answer is awaited, whatever the list says meanwhile', () => {
    expect(describeClassRoom({ ...state, startsAt: undefined }, { kind: 'sending' })).toMatchObject({
      status: 'Abrindo a sala…',
      action: { label: 'Abrindo a sala…', available: true },
    });
  });

  it.each([
    ['connecting', 'Conectando à sala…', 'Conectando…'],
    ['waiting', 'Esperando o Zoom abrir a aula…', 'Esperando o Zoom…'],
    [
      'connected',
      'A aula está aberta. Para terminar, saia pelos controles da sala e escolha encerrar para todos.',
      'A aula está aberta.',
    ],
    ['reconnecting', 'Reconectando…', 'Reconectando…'],
  ] as const)('follows the open room: %s', (presence, status, bandStatus) => {
    const expected = { status, bandStatus, alert: '', action: null, roomOpen: true };

    expect(describeClassRoom(state, room(presence))).toEqual(expected);
    // A list that no longer has the class, or that could not be read, never closes a room.
    expect(describeClassRoom({ ...state, startsAt: undefined }, room(presence))).toEqual(expected);
    expect(describeClassRoom({ ...state, loaded: false, failed: true }, room(presence))).toEqual(expected);
  });

  it('offers the way back after leaving, only while the class is in the list', () => {
    expect(describeClassRoom(state, { kind: 'closed' })).toMatchObject({
      status: 'Você saiu da sala. Se a aula não acabou, entre de novo.',
      action: { label: 'Entrar de novo', available: true },
    });
    expect(describeClassRoom({ ...state, startsAt: undefined }, { kind: 'closed' })).toMatchObject({
      status: gone,
      action: null,
    });
  });

  it.each([
    ['not in the list', { ...state, startsAt: undefined }, idle],
    ['unknown to the server', state, { kind: 'not-found' }],
  ] as const)('says the class is gone when it is %s', (_case, list, attempt) => {
    expect(describeClassRoom(list, attempt)).toMatchObject({ status: gone, alert: '', action: null });
  });

  it('shows a refusal, with the button ready to try again', () => {
    expect(describeClassRoom(state, { kind: 'refused', reason: 'Muitas tentativas.' })).toMatchObject({
      status: '',
      alert: 'Muitas tentativas.',
      action: { label: 'Abrir a sala', available: true },
    });
  });

  it.each([
    ['room', 'Não foi possível abrir a sala neste navegador.', 'Abrir a sala'],
    ['join-failed', 'O Zoom recusou a abertura da sala. Tente de novo.', 'Abrir a sala'],
    ['expired', 'O acesso à sala expirou. Entre de novo.', 'Entrar de novo'],
    [
      'other-meeting-running',
      'Outra aula sua ainda está aberta no Zoom. Encerre-a antes de iniciar esta.',
      'Abrir a sala',
    ],
  ] as const)('says why the room closed: %s', (reason, alert, label) => {
    expect(describeClassRoom(state, { kind: 'failed', reason })).toMatchObject({
      status: '',
      alert,
      action: { label, available: true },
    });
    expect(classRoomMessages(state.startsAt).alerts).toContain(alert);
  });

  it('reads the list first, and again after a failure', () => {
    const unread = { ...state, startsAt: undefined, loaded: false };

    expect(describeClassRoom(unread, idle)).toMatchObject({ status: 'Carregando aula…', alert: '', action: null });
    expect(describeClassRoom({ ...unread, failed: true }, idle)).toMatchObject({
      status: '',
      alert: 'Não foi possível carregar a aula.',
      action: { kind: 'retry-list', label: 'Tentar novamente', available: true },
    });
  });

  it('keeps room for every status the page shows before the room opens', () => {
    const { statuses } = classRoomMessages(state.startsAt);

    for (const [list, attempt] of [
      [state, idle],
      [{ ...state, withinWindow: false }, idle],
      [{ ...state, zoomReady: false }, idle],
      [state, { kind: 'sending' }],
      [state, { kind: 'closed' }],
      [state, { kind: 'not-found' }],
    ] as const) {
      expect(statuses).toContain(describeClassRoom(list, attempt).status);
    }
  });
});
