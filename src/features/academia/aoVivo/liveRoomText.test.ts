import { describe, expect, it } from 'vitest';

import socketState from '../../../../contracts/academy-live/v1/socket.state.json';
import type { LivePerson } from './api/liveSocketContract';
import { formatElapsed, maxThumbnails, peopleCount, pickStage, pickThumbnails, raisedHands, stageLayers } from './liveRoomText';
import type { LiveSnapshot } from './room/liveConnection';

const fixturePeople: LivePerson[] = socketState.message.people.map((person) => ({
  ...person,
  role: person.role === 'host' ? 'host' : person.role === 'moderator' ? 'moderator' : 'member',
}));
const [ana, joao, mari, lu] = fixturePeople;

if (ana === undefined || joao === undefined || mari === undefined || lu === undefined) {
  throw new Error('socket.state.json lists fewer than four people');
}

const meId = mari.participantId;

function snapshot(change: Partial<LiveSnapshot> = {}): LiveSnapshot {
  return {
    status: 'open',
    me: meId,
    role: 'member',
    title: 'Aula',
    capacity: 30,
    openedAt: null,
    endsAt: null,
    people: fixturePeople,
    forwarded: { mic: [], camera: [], screen: null },
    local: { mic: false, camera: false, screen: false },
    denied: { mic: false, camera: false },
    videos: new Map(),
    speaking: new Set(),
    lastSpeaker: null,
    closeReason: null,
    ticketFailure: null,
    stopped: null,
    ...change,
  };
}

const ids = (people: readonly LivePerson[]) => people.map((person) => person.nickname);

describe('the live room’s texts and choices', () => {
  it.each([
    [0, '0:00'],
    [-5000, '0:00'],
    [65_000, '1:05'],
    [12 * 60_000 + 40_000, '12:40'],
    [3600_000 + 12 * 60_000 + 40_000, '1:12:40'],
    [2 * 3600_000 + 5000, '2:00:05'],
  ])('shows %i ms open as %s', (ms, text) => {
    expect(formatElapsed(ms)).toBe(text);
  });

  it('counts people in pt-BR', () => {
    expect(peopleCount(1)).toBe('1 pessoa');
    expect(peopleCount(18)).toBe('18 pessoas');
  });

  it('lists the raised hands, the first raised first', () => {
    expect(ids(raisedHands(fixturePeople))).toEqual(['joao', 'lu']);
    expect(ids(raisedHands([{ ...lu, handRaisedAt: '2027-01-08T22:00:00.000Z' }, joao]))).toEqual(['lu', 'joao']);
  });

  it('puts the shared screen on the stage, with its sharer’s camera when on', () => {
    expect(pickStage(snapshot({ forwarded: { mic: [], camera: [], screen: ana.participantId } }))).toEqual({ kind: 'screen', person: ana, camera: true });
    expect(pickStage(snapshot({ forwarded: { mic: [], camera: [], screen: joao.participantId } }))).toEqual({ kind: 'screen', person: joao, camera: false });
    // The reader's own share, before the room forwards it.
    expect(pickStage(snapshot({ local: { mic: false, camera: false, screen: true } }))).toMatchObject({ kind: 'screen', person: mari });
  });

  it('else puts who spoke last on the stage, then the forwarded, then the host, then the first in the room', () => {
    expect(pickStage(snapshot({ lastSpeaker: lu.participantId, forwarded: { mic: [joao.participantId], camera: [mari.participantId], screen: null } }))).toEqual({ kind: 'person', person: lu });
    expect(pickStage(snapshot({ lastSpeaker: 'p-ffffffff', forwarded: { mic: [joao.participantId], camera: [mari.participantId], screen: null } }))).toEqual({ kind: 'person', person: mari });
    expect(pickStage(snapshot({ forwarded: { mic: [joao.participantId], camera: [], screen: null } }))).toEqual({ kind: 'person', person: joao });
    expect(pickStage(snapshot())).toEqual({ kind: 'person', person: ana });
    expect(pickStage(snapshot({ people: [joao, lu] }))).toEqual({ kind: 'person', person: joao });
    expect(pickStage(snapshot({ people: [] }))).toBeNull();
  });

  it('fills the row with the reader’s camera, the forwarded and the others, up to six, without the stage', () => {
    const many: LivePerson[] = Array.from({ length: 9 }, (_, index) => ({ ...joao, participantId: `p-0000000${String(index)}`, nickname: `m${String(index)}` }));
    const room = snapshot({ people: [...fixturePeople, ...many], local: { mic: false, camera: true, screen: false }, forwarded: { mic: [lu.participantId], camera: [ana.participantId, lu.participantId], screen: null } });
    const row = pickThumbnails(room, pickStage(room));

    expect(row).toHaveLength(maxThumbnails);
    expect(ids(row)).toEqual(['mari', 'lu', 'joao', 'm0', 'm1', 'm2']);
    expect(ids(pickThumbnails(snapshot({ me: null, local: { mic: false, camera: true, screen: false } }), null))).toEqual(['prof_ana', 'joao', 'mari', 'lu']);
  });

  it('asks the stage’s camera at h, or m on a phone, and nothing else', () => {
    expect([...stageLayers(ana.participantId, true)]).toEqual([[ana.participantId, 'h']]);
    expect([...stageLayers(ana.participantId, false)]).toEqual([[ana.participantId, 'm']]);
    expect(stageLayers(null, true).size).toBe(0);
  });
});
