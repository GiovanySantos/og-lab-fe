# Academy contract v1

The contract between the app's Academia OG and og-lab-be's `/academy` routes. The backend keeps a copy of this folder, and both copies must stay byte-identical (check with `cmp`): a change here is a contract change, made in both repositories together.

## Format

One fixture per response and scenario, named `<endpoint>.<scenario>.json`, with camelCase fields and fictitious data (decision log, 2026-11-26). Each fixture holds `endpoint`, `status` and `body`. Error bodies are `{ "error": string }` and are never shown to the person. The app's runtime validator is `src/features/academia/api/academyContract.ts`.

## Routes

| Route | Fixtures | Served by og-lab-be |
|---|---|---|
| `GET /academy/courses` | `courses.default.json`, `courses.empty.json` (200), `courses.error.json` (503) | Not yet: only the app's mocks serve it |
| `GET /academy/live-classes` | `live-classes.default.json`, `live-classes.empty.json` (200), `live-classes.error.json` (503) | Yes |
| `GET /academy/tracks` | `tracks.default.json`, `tracks.empty.json` (200) | Not yet: the recorded courses' pull request serves it (the Academia's shared contract, 2026-12-31) |
| `POST /academy/live-classes/{id}/join` | `contracts/live/v1/` | Yes |

Every route needs `Authorization: Bearer <access token>`.

## Shared by every route

| Fixture | Status | When |
|---|---|---|
| `contracts/auth/v1/unauthorized.json` | 401 | No token, or one that fails verification, an inactive or unregistered account, a session that is not open, or an expired pending password change. Reused, with no copy here. |
| `contracts/auth/v1/password-change-required.json` | 403 | The account has a pending password change that has not expired. Reused, with no copy here, and with its `Cache-Control: no-store`. |

## Readings chosen

1. **A pending password change closes every academy route.** While the account must change its password, every `/academy` route, current or future, answers `password-change-required.json`, never its data. The 401 checks run first, so the 403 reaches only an account whose session is otherwise valid. The app tells this 403 apart by its exact `error` string and sends the person to `/trocar-senha`. `/admin` does the same, before its own admin-role 403 (`contracts/admin/v1/`).

## The tracks summary

`GET /academy/tracks` is what the Academia's entrance reads for its recorded side (docs/decisions/2026-12-31-academy-entrance.md). Its two fixtures were written with the entrance, ahead of the backend; the recorded courses' pull request adds the rest of this route's rules here and serves exactly these bodies.

- `level`: the reader's level, `{ "id", "name", "xp" }`.
- `continue`: the lesson the reader last watched and has not finished, `{ "courseId", "courseTitle", "lessonId", "lessonNumber", "lessonTitle", "moduleTitle", "teacher", "positionSeconds", "durationSeconds" }`, with `teacher` `{ "nickname" }` or `null`; `null` when nothing was started.
- `tracks`: `{ "id", "title", "levelId", "levelName", "locked", "xpMissing", "courses" }`. `levelId` and `levelName` are both `null` for a track open to every level («Livre»). `xpMissing` is the XP the reader still needs when `locked`, else `null`. Each course is `{ "id", "title", "coverUrl", "lessons", "completedLessons", "durationSeconds", "status" }`, `status` one of `notStarted`, `inProgress`, `completed`.
