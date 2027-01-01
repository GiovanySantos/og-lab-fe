import { describe, expect, it } from 'vitest';

import academyCoursesDefault from '../../../../contracts/data/v1/insights-academy-courses.default.json';
import academyCoursesEmpty from '../../../../contracts/data/v1/insights-academy-courses.empty.json';
import academyLiveDefault from '../../../../contracts/data/v1/insights-academy-live.default.json';
import academyLiveEmpty from '../../../../contracts/data/v1/insights-academy-live.empty.json';
import academyDefault from '../../../../contracts/data/v1/insights-academy.default.json';
import academyEmpty from '../../../../contracts/data/v1/insights-academy.empty.json';
import activityDefault from '../../../../contracts/data/v1/insights-activity.default.json';
import activityEmpty from '../../../../contracts/data/v1/insights-activity.empty.json';
import communityDefault from '../../../../contracts/data/v1/insights-community.default.json';
import communityEmpty from '../../../../contracts/data/v1/insights-community.empty.json';
import diariesDefault from '../../../../contracts/data/v1/insights-diaries.default.json';
import diariesEmpty from '../../../../contracts/data/v1/insights-diaries.empty.json';
import journeyDefault from '../../../../contracts/data/v1/insights-journey.default.json';
import journeyHidden from '../../../../contracts/data/v1/insights-journey.hidden.json';
import moderationDefault from '../../../../contracts/data/v1/insights-moderation.default.json';
import moderationEmpty from '../../../../contracts/data/v1/insights-moderation.empty.json';
import retentionDefault from '../../../../contracts/data/v1/insights-retention.default.json';
import retentionEmpty from '../../../../contracts/data/v1/insights-retention.empty.json';
import { DataContractError } from './dataContract';
import {
  parseAcademy,
  parseAcademyCourses,
  parseAcademyLive,
  parseActivity,
  parseCommunity,
  parseDiaries,
  parseJourney,
  parseModeration,
  parseRetention,
} from './insightsContract';

describe('contracts/data/v1, «Insights»', () => {
  it('reads every fixture as it is', () => {
    expect(parseCommunity(communityDefault.body)).toEqual(communityDefault.body.community);
    expect(parseCommunity(communityEmpty.body)).toEqual(communityEmpty.body.community);
    expect(parseJourney(journeyDefault.body)).toEqual(journeyDefault.body.journey);
    expect(parseJourney(journeyHidden.body)).toEqual(journeyHidden.body.journey);
    expect(parseDiaries(diariesDefault.body)).toEqual(diariesDefault.body.diaries);
    expect(parseDiaries(diariesEmpty.body)).toEqual(diariesEmpty.body.diaries);
    expect(parseAcademy(academyDefault.body)).toEqual(academyDefault.body.academy);
    expect(parseAcademy(academyEmpty.body)).toEqual(academyEmpty.body.academy);
    expect(parseAcademyLive(academyLiveDefault.body)).toEqual(academyLiveDefault.body.academyLive);
    expect(parseAcademyLive(academyLiveEmpty.body)).toEqual(academyLiveEmpty.body.academyLive);
    expect(parseAcademyCourses(academyCoursesDefault.body)).toEqual(academyCoursesDefault.body.academyCourses);
    expect(parseAcademyCourses(academyCoursesEmpty.body)).toEqual(academyCoursesEmpty.body.academyCourses);
    expect(parseModeration(moderationDefault.body)).toEqual(moderationDefault.body.moderation);
    expect(parseModeration(moderationEmpty.body)).toEqual(moderationEmpty.body.moderation);
    expect(parseActivity(activityDefault.body)).toEqual(activityDefault.body.activity);
    expect(parseActivity(activityEmpty.body)).toEqual(activityEmpty.body.activity);
    expect(parseRetention(retentionDefault.body)).toEqual(retentionDefault.body.retention);
    expect(parseRetention(retentionEmpty.body)).toEqual(retentionEmpty.body.retention);
  });

  it('refuses a body off the contract', () => {
    const courses = academyCoursesDefault.body.academyCourses;
    const community = communityDefault.body.community;
    const journey = journeyDefault.body.journey;
    const diaries = diariesDefault.body.diaries;
    const moderation = moderationDefault.body.moderation;
    const activity = activityDefault.body.activity;
    const retention = retentionDefault.body.retention;

    for (const read of [
      () => parseCommunity({ community: { ...community, range: '24h' } }),
      () => parseCommunity({ community: { ...community, extra: 1 } }),
      () => parseCommunity({ community: { ...community, levels: [{ id: 'novato', name: 'Novato', members: -1 }] } }),
      () => parseCommunity({ community: { ...community, rules: { ...community.rules, publishedAt: 'ontem' } } }),
      () => parseJourney({ journey: { ...journey, steps: [{ id: 'flew', accounts: 1 }] } }),
      () => parseDiaries({ diaries: { ...diaries, perDay: [{ day: '12/12/2026', messages: 1 }] } }),
      () => parseDiaries({ diaries: { ...diaries, heatmap: [{ weekday: 8, hour: 1, messages: 1 }] } }),
      () => parseDiaries({ diaries: { ...diaries, heatmap: [{ weekday: 1.5, hour: 1, messages: 1 }] } }),
      () => parseDiaries({ diaries: { ...diaries, topWriters: [{ nickname: '', messages: 1 }] } }),
      () => parseAcademy({ academy: { ...academyDefault.body.academy, classes: 'x' } }),
      () => parseModeration({ moderation: { ...moderation, outcomes: null } }),
      () => parseAcademyLive({ academyLive: { ...academyLiveDefault.body.academyLive, range: '24h' } }),
      () => parseAcademyLive({ academyLive: { ...academyLiveDefault.body.academyLive, peak: null } }),
      () => parseAcademyLive({ academyLive: { ...academyLiveDefault.body.academyLive, openedCamera: -1 } }),
      () => parseAcademyLive({ academyLive: { ...academyLiveDefault.body.academyLive, teachers: [{ nickname: '', classes: 1 }] } }),
      () => parseAcademyLive({ academyLive: { ...academyLiveDefault.body.academyLive, teachers: [{ nickname: 'ana' }] } }),
      () => parseAcademyLive({ academy: academyLiveDefault.body.academyLive }),
      () => parseModeration({ data: moderation }),
      ...[
        { courses: [{ ...courses.courses[0], completionRate: 101 }] },
        { courses: [{ ...courses.courses[0], completionRate: 35.5 }] },
        { courses: [{ ...courses.courses[0], track: '' }] },
        { courses: [{ title: 'Sem números', track: null }] },
        { lessons: [{ ...courses.lessons[0], stops: [1, 2, 3] }] },
        { lessons: [{ ...courses.lessons[0], stops: [1, 2, 3, -1] }] },
        { lessons: [{ ...courses.lessons[0], stops: [1, 2, 3, 4, 5] }] },
        { lessons: [{ ...courses.lessons[0], completedPercent: -1 }] },
        { lessons: [{ ...courses.lessons[0], course: null }] },
        { tracks: [{ ...courses.tracks[0], level: 3 }] },
        { tracks: [{ ...courses.tracks[0], finished: null }] },
        { teachers: [{ nickname: '', lessons: 1 }] },
        { teachers: 'x' },
        { range: '24h' },
        { extra: 1 },
      ].map((change) => () => parseAcademyCourses({ academyCourses: { ...courses, ...change } })),
      () => parseAcademyCourses({ academyLive: courses }),
      () => parseAcademy({ academy: { ...academyDefault.body.academy, joinTiming: [{ window: 'during', joins: 1 }] } }),
      () => parseActivity({ activity: { ...activity, views: [{ kind: 'video', views: 1, members: null }] } }),
      () => parseActivity({ activity: { ...activity, perDay: [{ day: 'hoje', members: 1 }] } }),
      () => parseActivity({ activity: { ...activity, atRisk: -1 } }),
      () => parseRetention({ retention: { ...retention, cohorts: [{ week: '2026-12-07', accounts: 8, weeks: [101] }] } }),
      () => parseRetention({ retention: { ...retention, cohorts: [{ week: '2026-12-07', accounts: 8, weeks: [50.5] }] } }),
    ]) {
      expect(read).toThrow(DataContractError);
    }
  });
});
