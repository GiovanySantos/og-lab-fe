import { describe, expect, it } from 'vitest';

import tracksDefault from '../../../../contracts/academy/v1/tracks.default.json';
import tracksEmpty from '../../../../contracts/academy/v1/tracks.empty.json';
import { ContractError } from './academyContract';
import { academyPaths } from './academyQueries';
import { type TracksSummary, currentTrack, parseTracksSummary, trackLessons } from './tracksSummaryContract';

const body = tracksDefault.body;
const [guia, avulsos] = body.tracks;

function withBody(patch: Record<string, unknown>): unknown {
  return { ...body, ...patch };
}

function withTrack(patch: Record<string, unknown>): unknown {
  return withBody({ tracks: [{ ...guia, ...patch }] });
}

function withCourse(patch: Record<string, unknown>): unknown {
  return withTrack({ courses: [{ ...guia?.courses[0], ...patch }] });
}

describe('the tracks summary fixtures (academy v1)', () => {
  it('name the endpoint the app calls, with 200', () => {
    for (const fixture of [tracksDefault, tracksEmpty]) {
      expect(fixture.endpoint).toBe(`GET ${academyPaths.tracks}`);
      expect(fixture.status).toBe(200);
    }
  });

  it('default: the level, the lesson to continue and four tracks, two locked', () => {
    const summary = parseTracksSummary(tracksDefault.body);

    expect(summary.level).toEqual({ id: 'novato', name: 'Novato', xp: 64 });
    expect(summary.continueLesson).toMatchObject({ lessonNumber: '3.3', teacher: { nickname: 'prof_ana' } });
    expect(summary.tracks.map((track) => [track.title, track.levelName, track.locked, track.xpMissing])).toEqual([
      ['Guia do Cultivador', 'Novato', false, null],
      ['Cursos avulsos', null, false, null],
      ['Solo vivo e nutrição', 'Aluno', true, 36],
      ['Genética e seleção', 'Grower', true, 236],
    ]);
  });

  it('empty: nothing to continue and no track', () => {
    expect(parseTracksSummary(tracksEmpty.body)).toEqual({
      level: { id: 'novato', name: 'Novato', xp: 0 },
      continueLesson: null,
      tracks: [],
    });
  });
});

describe('parseTracksSummary', () => {
  it('accepts a lesson with no teacher', () => {
    const summary = parseTracksSummary(withBody({ continue: { ...body.continue, teacher: null } }));

    expect(summary.continueLesson?.teacher).toBeNull();
  });

  it.each([
    ['a body that is not an object', null, 'body: expected an object'],
    ['a missing level', withBody({ level: undefined }), 'level: expected an object'],
    ['a negative XP', withBody({ level: { id: 'novato', name: 'Novato', xp: -1 } }), 'level.xp'],
    ['a missing continue', withBody({ continue: undefined }), 'continue: expected an object'],
    ['a position past the end', withBody({ continue: { ...body.continue, positionSeconds: 2000 } }), 'continue.positionSeconds'],
    ['a blank lesson title', withBody({ continue: { ...body.continue, lessonTitle: ' ' } }), 'continue.lessonTitle'],
    ['tracks that are not a list', withBody({ tracks: {} }), 'tracks: expected an array'],
    ['a level name without its id', withTrack({ levelId: null }), 'tracks[0].levelName'],
    ['a locked track without the XP it needs', withTrack({ locked: true }), 'tracks[0].xpMissing'],
    ['an open track with XP missing', withTrack({ xpMissing: 10 }), 'tracks[0].xpMissing'],
    ['a locked flag that is not a boolean', withTrack({ locked: 'no' }), 'tracks[0].locked: expected a boolean'],
    ['more lessons done than there are', withCourse({ completedLessons: 9 }), 'tracks[0].courses[0].completedLessons'],
    ['an unknown status', withCourse({ status: 'paused' }), 'tracks[0].courses[0].status'],
    ['an empty cover URL', withCourse({ coverUrl: '' }), 'tracks[0].courses[0].coverUrl'],
    ['a track listed twice', withBody({ tracks: [guia, guia] }), 'tracks[1].id: expected an id not used earlier'],
  ])('refuses %s', (_case, data, message) => {
    expect(() => parseTracksSummary(data)).toThrow(ContractError);
    expect(() => parseTracksSummary(data)).toThrow(message);
  });
});

describe('the track the «Cursos» head counts', () => {
  const summary: TracksSummary = parseTracksSummary(tracksDefault.body);

  it('sums a track lessons over its courses', () => {
    const [first] = summary.tracks;

    expect(first && trackLessons(first)).toEqual({ done: 8, total: 21 });
  });

  it('is the track that holds the lesson to continue', () => {
    expect(currentTrack(summary)?.title).toBe('Guia do Cultivador');
  });

  it('else the first unlocked track with lessons', () => {
    const noResume = parseTracksSummary(withBody({ continue: null, tracks: [{ ...guia, courses: [] }, avulsos] }));

    expect(currentTrack(noResume)?.title).toBe('Cursos avulsos');
  });

  it('else none', () => {
    expect(currentTrack(parseTracksSummary(tracksEmpty.body))).toBeNull();
  });
});
