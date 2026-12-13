# Scheduling live classes (v1)

- Date: 2026-12-13. Status: draft; the screens wait for the owner's approval on the clickable prototype, and no screen code starts before it.
- Sources: the owner's answers of 2026-12-13, [live-class-zoom.md](live-class-zoom.md) (the member's side, already built) and Zoom's API reference, read on 2026-12-13 (`developers.zoom.us/docs/api/meetings/` and `…/api/rate-limits/`). **(confirm)** marks what only a real Zoom account can show.
- Part of the Academia OG's release, with the recorded courses ([courses.md](courses.md)).

## The problem

A live class exists only when someone writes a row in the database, with the number of a Zoom meeting whose ten settings were set by hand. One wrong setting keeps every member out. Teachers cannot schedule, and nobody can without access to the database.

## Settled with the owner (2026-12-13)

1. **One paid Zoom account of OG Lab**, with each teacher a licensed user of it. The owner weighed each teacher's own free account again and kept the decision of 2026-11-28: classes last more than 40 minutes, where a free account ends the meeting.
2. **Admins and the function Mestre schedule.** An admin manages every class, a Mestre only their own. Only an admin gives or takes the function.
3. **OG Lab creates the meeting in Zoom**, in the teacher's name, with the right settings.

Recorded courses stay with admins only (2026-12-12, unchanged).

## Screens

### Entrances

- **Academia OG**, tile «Aulas ao vivo»: «Agenda ›», only for who may schedule.
- **«Gestão»**, tile «Aulas ao vivo»: «Agenda ›» beside «Editar acesso ›», only where the Academia OG is released.

### Agenda de aulas (`/academia/agenda`)

Two tiles from `md`, stacked on a phone. On the left, the classes that have not ended, by start: title, date and time, length, teacher (admins see all; a Mestre sees only their own, without the teacher's name) and «Agendada» or «Ao vivo». On the right, the chosen class with its actions:

- **«Iniciar no Zoom»**: opens the meeting in Zoom, in another tab, where the teacher signs in with their own Zoom login. Only on the teacher's own class. Under it: «Use o login do Zoom <e-mail>.»
- **«Ver página da aula»**: the member's page.
- **«Editar»** and **«Cancelar aula»**: only before the start.

Empty: «Nenhuma aula agendada.» Anyone else gets the not-found page, with no request.

When the Zoom variables are missing, the screen says «O Zoom ainda não foi configurado. Fale com a equipe.» and keeps «Agendar aula» off.

### «Agendar aula» and «Editar aula» (dialog)

| Field | Rule |
|---|---|
| «Título da aula» | 1 to 80 characters |
| «Data» and «Horário (de Brasília)» | From 10 minutes to 180 days ahead |
| «Duração» | 30, 45, 60, 90, 120, 150 or 180 minutes |
| «Professor» | Admins only: the active accounts that may schedule. Fixed after the class is created |
| «E-mail no Zoom» | The teacher's user in OG Lab's Zoom account. An admin may change it; a Mestre reads it. It starts as the sign-in e-mail and is remembered |

- The dialog says: «A aula fica aberta a quem vê a Academia OG. Um admin pode restringir em «Gestão» › «Aulas ao vivo».»
- Refusals: the teacher already has a class at that time; the e-mail is not a user of OG Lab's Zoom account; Zoom did not answer.
- «Cancelar aula» asks first: the class leaves the list and nobody can enter. Members are not told by e-mail, and the dialog says so.

## Who may do what

- The page `academia.aula-ao-vivo` gains the action `create-content`, with a rule that allows Mestre. Admins pass everything. The admin changes the rule in «Acesso», like any other. `GET /access/me` then tells the app whether to show the entrances.
- Every route reads the decision from the database on each request, plus an active account and no pending password change.
- **Ownership is checked on every route with an id**, inside the same database function that writes: for who is not an admin, another teacher's class is the same `not-found.json` as an unknown one.
- A teacher who loses the function keeps no access to the agenda. Their classes stay, and an admin edits or cancels them.
- OG Lab never gives anyone Zoom's host token (`start_url`, ZAK): it identifies a user, not a meeting. The agenda's link holds only the meeting's number, and Zoom asks for the teacher's login.

## Zoom

The Server-to-Server app gains three scopes: `meeting:write:meeting:admin`, `meeting:update:meeting:admin` and `meeting:delete:meeting:admin`.

- **Create**, `POST /users/{e-mail}/meetings`: type 2, title, start in the class's time zone, length, a random passcode of 10 characters (never stored; the join reads it from Zoom), and the ten settings `ZoomMeetingGate` demands, from one list in code that both use.
- **Order.** The database checks the right, the limits and the overlap; then Zoom creates; then the database writes the row, checking again. If the write fails, the meeting is deleted at Zoom, best effort. A creation whose answer never came is not repeated: the person gets «tente de novo», and a meeting without a class may be left in the teacher's Zoom list.
- **Edit**, `PATCH /meetings/{number}`, then the database. Both can be repeated safely. Whether registrants survive a new time: **(confirm)**. The join registers again when Zoom no longer knows one.
- **Cancel**, `DELETE /meetings/{number}` with no e-mail to anyone, then the database. A meeting Zoom no longer has counts as deleted.
- **One class at a time per teacher**: a license hosts one meeting at a time, so overlapping classes of one teacher are refused, under a lock on the teacher.
- **Limits**: 20 writes an hour per account, under Zoom's 100 creations and edits a day per host.
- Never logged: the passcode, the e-mail in Zoom and Zoom's answers.

## Data (og-lab-be, additive migration)

- `live_classes.host_id`, nullable, references the account and is set to null when it is deleted. Rows from before have none: only admins manage them.
- `live_class_hosts`: account and its e-mail in Zoom. Row level security on, no grant beyond the service role's `select`, written only by functions.
- Functions `live_schedule_*`, security definer, for the service role only. Each write adds an access audit entry: `live_class_scheduled`, `live_class_edited`, `live_class_cancelled`, without the e-mail.

## Contract

`contracts/academy/v1/`, additive. No existing answer changes.

| Route | For | Answers |
|---|---|---|
| `GET /academy/live-class-schedule` | The classes the person manages, the teachers they may choose and whether Zoom is set up | 200, 401, 403, 429, 503 |
| `POST /academy/live-class-schedule` | Schedule | 201; 400; 409 `host-busy`, `host-unknown`; 503 |
| `PATCH /academy/live-class-schedule/{id}` | Edit, with the version read | 200; 400; 404; 409 `stale`, `started`, `host-busy`; 503 |
| `DELETE /academy/live-class-schedule/{id}` | Cancel | 204; 404; 409 `started`; 503 |

Class: `{ id, title, startsAt, durationMinutes, status, version, host: { id, name } | null, isMine, meetingNumber }`. Teacher: `{ id, name, zoomEmail }`.

## Out of v1

Recurring classes, changing a class's teacher, extending a class already started, warning members by e-mail, recordings, attendance, and the reason or history of a cancellation.

## Before it can be used for real

1. The paid Zoom account, its two apps and one license per teacher ([live-class-zoom.md](live-class-zoom.md), «Zoom account setup»), with the three new scopes.
2. The Zoom variables of beta, apart from production's, uploaded by the deploy workflow.
3. The room (`room/`) published on its own origin.
4. One real class, from scheduling to the end (criterion 19 of the live class spec).

Until then everything here runs against a stand-in for Zoom.

## Acceptance

1. A Mestre schedules, edits and cancels their own class; another teacher's id answers 404 on every route, with a test per route.
2. A member gets 403 on every route, sees no entrance, and `/academia/agenda` is the not-found page.
3. A meeting created here passes `ZoomMeetingGate` with no hand-made setting.
4. Two overlapping classes of one teacher are refused, also when sent at once.
5. A failure at Zoom writes no row; a failure to write the row deletes the meeting.
6. No answer, log or audit entry holds the passcode, `start_url` or a token.
