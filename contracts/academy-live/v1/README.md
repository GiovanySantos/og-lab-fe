# Academy live contract v1

> Placeholder. The live classes' pull request owns this README and replaces it whole. Only the three fixtures below were written ahead of it, by the Academia's entrance (docs/decisions/2026-12-31-academy-entrance.md), as the Academia's shared contract of 2026-12-31 asks.

| Route | Fixtures |
|---|---|
| `GET /academy/live` | `live.now.json` (a room open now), `live.next.json` (none open, the next scheduled), `live.empty.json` (nothing scheduled), all 200 |

Body: `{ "now", "upcoming", "notifyNext", "canSchedule" }`. `now` is `null` or `{ "id", "title", "teacher", "courseId", "startedAt", "endsAt", "people", "capacity", "sample" }`; `upcoming` lists at most 10 `{ "id", "title", "teacher", "courseId", "startsAt", "durationMinutes", "capacity", "reminded" }` by `startsAt`. Ids are `lc-` and 12 lower-case hexadecimal characters; times are ISO 8601 in UTC (`Z`); `teacher` is `{ "nickname" }`; `sample` holds at most 4 `{ "nickname" }`, the host first.
