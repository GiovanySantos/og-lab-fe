# Scheduling live classes (v1)

- Date: 2026-12-13. Status: draft; the screens wait for the owner's approval on the clickable prototype, and no screen code starts before it.
- Sources: the owner's answers of 2026-12-13, [live-class-zoom.md](live-class-zoom.md) (the member's side, already built) and Zoom's API reference, read on 2026-12-13 (`developers.zoom.us/docs/api/meetings/` and `…/api/rate-limits/`). **(confirm)** marks what only a real Zoom account can show.
- Part of the Academia OG's release, with the recorded courses ([courses.md](courses.md)).
- Reviewed before the code on 2026-12-13 (security, races and contract): no Blocker, 7 High, 9 Medium and 5 Low, all answered in this text.

## The problem

A live class exists only when someone writes a row in the database, with the number of a Zoom meeting whose ten settings were set by hand. One wrong setting keeps every member out. Teachers cannot schedule, and nobody can without access to the database.

## Settled with the owner (2026-12-13)

1. **One paid Zoom account of OG Lab**, with each teacher a licensed user of it. The owner weighed each teacher's own free account again and kept the decision of 2026-11-28: classes last more than 40 minutes, where a free account ends the meeting.
2. **Admins and the function Mestre schedule.** An admin manages every class, a Mestre only their own. Only an admin gives or takes the function.
3. **OG Lab creates the meeting in Zoom**, in the teacher's name, with the right settings.
4. **The teacher gives the class inside OG Lab**, with Zoom behind it: no Zoom app and no Zoom login. Chosen knowing that the teacher's browser receives a temporary key that starts meetings in their name, and that the room in the site has no whiteboard or polls. It replaces «Iniciar no Zoom», never built. See «Starting the class».

Recorded courses stay with admins only (2026-12-12, unchanged).

## Screens

### Entrances

- **Academia OG**, tile «Aulas ao vivo»: «Agenda ›», only for who may schedule.
- **«Gestão»**, tile «Aulas ao vivo»: «Agenda ›» beside «Editar acesso ›», only where the Academia OG is released.

### Agenda de aulas (`/academia/agenda`)

Two tiles from `md`, stacked on a phone. On the left, the classes that have not ended, by start: title, date and time, length, teacher (admins see all; a Mestre sees only their own, without the teacher's name) and «Agendada» or «Ao vivo». On the right, the chosen class with its actions:

- **«Iniciar aula»**: opens the class's room in the site (`/academia/agenda/:id/sala`). Only on the teacher's own class, from 15 minutes before the start until the planned end; before that it is off, with «Você pode iniciar a partir das <hora> do dia da aula.»
- **«Ver página da aula»**: the member's page.
- **«Editar»**: until 2 minutes before the start. **«Cancelar aula»**: until the start.

Empty: «Nenhuma aula agendada.» Anyone else gets the not-found page, with no request.

When the Zoom variables are missing, the screen says «O Zoom ainda não foi configurado. Fale com a equipe.» and keeps «Agendar aula» off.

### «Agendar aula» and «Editar aula» (dialog)

| Field | Rule |
|---|---|
| «Título da aula» | 1 to 80 characters |
| «Data» and «Horário (de Brasília)» | From 10 minutes to 180 days ahead, checked on an edit only when the time changes |
| «Duração» | 30, 45, 60, 90, 120, 150 or 180 minutes. A class from before may show any other length |
| «Professor» | Admins only: the active accounts that may schedule. Fixed after the class is created |
| «E-mail no Zoom» | The teacher's user in OG Lab's Zoom account. An admin may change it when scheduling; a Mestre reads it. It starts as the sign-in e-mail and is remembered |

- The dialog says: «A aula fica aberta a quem vê a Academia OG. Um admin pode restringir em «Gestão» › «Aulas ao vivo».»
- Refusals: the teacher already has a class at that time; the e-mail is not a user of OG Lab's Zoom account, or belongs to another teacher; the teacher's Zoom user cannot hold this class (no license, or a setting locked in the account); the e-mail cannot change while the teacher has a class that has not ended; someone else is changing the class; Zoom did not answer.
- When Zoom's answer never came: «O Zoom não respondeu a tempo. Tente de novo. Se aparecerem duas reuniões iguais no seu Zoom, use só o botão «Iniciar aula» daqui.»
- «Cancelar aula» asks first: the class leaves the list and nobody can enter. Members are not told by e-mail, and the dialog says so.

## Who may do what

- The page `academia.aula-ao-vivo` gains the action `create-content`, with a rule that allows Mestre. Admins pass everything. In v1 an admin opens or closes the agenda to someone by giving or taking Mestre. `GET /access/me` tells the app whether to show the entrances.
- **Only the page's own rule counts.** Without it (Mestre deleted in «Cargos», say) nobody but admins schedules: the area's rule is never inherited here.
- Every route reads the decision from the database on each request, plus an active account and no pending password change.
- **The server decides the teacher.** For who is not an admin, the database function sets the teacher to the actor and reads the e-mail in Zoom itself; a body that brings `hostId` or `zoomEmail` is 400. The list of teachers of a Mestre holds only that Mestre, so no other e-mail leaves.
- **One Zoom user belongs to one teacher**: the e-mail is unique, whatever its case, and a sign-in e-mail already used by another teacher in Zoom is refused too.
- **Ownership is checked on every route with an id**, inside the same database function that writes: for who is not an admin, another teacher's class is the same `not-found.json` as an unknown one.
- **Members.** The list and the join of live classes also ask for `view` on `academia.aula-ao-vivo`, as the courses do, with the class's own roles on top (decided on 2026-12-08, not applied until now). Today any active account passes.
- A teacher who loses the function keeps no access to the agenda. Their classes stay, and an admin edits or cancels them. A host key already given works until it expires, and they may still start the meeting in Zoom itself, if they have a login there: to stop that, cancel the class and take the license.
- **Zoom's host key (ZAK) goes to one person only**: the class's own teacher, on «Iniciar aula». It identifies a Zoom user, not a meeting, so its holder can start any meeting of that user until it expires. An admin never gets another teacher's. `start_url` is never given to anyone.

## Starting the class

The room (`room/`, on its own origin) already joins members. The teacher's entry is the same room with another payload.

1. `POST /academy/live-class-schedule/{id}/start`, no body. The database function `live_schedule_start(actor, class)` decides everything: the right to schedule, that the actor **is** the class's teacher (an admin included; anyone else's class is `not-found`), the window (15 minutes before the start until the planned end) and that no edit is under way. It writes the audit entry `live_class_started` and answers the meeting's number and the teacher's Zoom e-mail, read there and never from the request.
2. The API reads the meeting through `ZoomMeetingGate`, as the join does, which gives the passcode and refuses a meeting whose settings changed.
3. It asks Zoom for the key, `GET /users/{e-mail}/token?type=zak&ttl=300`: five minutes, asked only now, used once to enter. Whether Zoom accepts that `ttl`, and whether a reconnection after it needs another key: **(confirm)**.
4. It signs the Meeting SDK entry with `role: 1`, for this meeting only, with the same lifetime as the member's. `role: 1` exists only in this route; the members' join keeps `role: 0` fixed in code.
5. 200 `{ start: { meetingNumber, passcode, signature, userName, hostKey } }`, `no-store`. The app hands it to the room's frame by the existing handshake, to the exact origin, and keeps it nowhere: not in storage, in the query cache, in a URL or in a log. The room's clean-up of the SDK's storage covers the key.

- **The handshake tells the two entries apart by type** (`join` with a registrant token, `start` with a host key), never by optional fields, so a member's payload can never carry a key.
- A teacher's entry is not counted as a view of the class.
- **Limits**: 30 starts an hour per account, its own count, so reloading the room never uses up the writes. It uses the schedule's Zoom client and breaker.
- **New scope** for the Server-to-Server app: `user:read:token:admin` **(confirm)**. It reads the key of any user of the account, so the app's secret is worth more than before: it stays on the server, one per environment.
- **What the room has**: camera, microphone, screen sharing, the waiting list, muting, removing, the chat and ending for everyone, in Zoom's own controls. Admitting from the waiting room in Component View: **(confirm)**. No whiteboard, polls or local recording. On a phone or tablet the teacher enters in Client View, without screen sharing; the screen advises a computer.
- **Browser permissions**: the app's `Permissions-Policy` must delegate camera, microphone and screen to the room's origin when the room is published (`config/baseHeaders.ts`, already foreseen).
- **What stays in Zoom**: the owner sets the account up once, and each teacher is a licensed user of it. Whether a new user has to accept Zoom's invitation once before holding a class: **(confirm)**.
- Leaving the page leaves the meeting. The teacher comes back by the same button, and «Encerrar» for everyone is Zoom's own control.

## Zoom

The Server-to-Server app gains three scopes: `meeting:write:meeting:admin`, `meeting:update:meeting:admin` and `meeting:delete:meeting:admin`.

### A reservation around each call

Zoom and the database cannot commit together. So each creation and each edit first takes a **reservation** in the database, valid for 2 minutes, in a table of its own (never a `live_classes` row without a number, which would fail the whole list):

1. `begin` decides everything under a lock (one for every schedule write, not one per teacher as first drawn: a reservation also keeps another teacher from taking the same Zoom e-mail): the right, the version, the start and the overlap, with other reservations counted. A class with a reservation in force refuses another write.
2. Zoom is called.
3. `finish` turns the reservation into the class, or the edit, in one transaction. It decides nothing again.
4. `abandon` drops the reservation and answers `abandoned` or `finished`. **Only `abandoned` allows deleting the meeting at Zoom**: a write that committed without answering never loses its meeting.

Steps 3 and 4 and the clean-up at Zoom have a deadline of their own and go on when the browser leaves (`waitUntil` on Workers).

### The calls

- **Create**, `POST /users/{e-mail, URL-encoded}/meetings`: type 2, title, start in UTC with the time zone apart, length, the class's id in `agenda`, a random passcode of 10 characters with upper case, lower case and digits (never stored; the join reads it from Zoom), and the settings `ZoomMeetingGate` demands, from one list in code that both use. It is never repeated.
- **The answer passes the gate at once.** The created meeting goes through the same check as the join, passcode included. A setting locked in the account, or a teacher without a license, is refused when scheduling, not at class time: the meeting is deleted, nothing is written and only the setting's name is logged.
- **Edit**, `PATCH /meetings/{number}`. A 4xx abandons the reservation and changes nothing. An unknown outcome repeats the same `PATCH` once, then answers 503.
- **Cancel: the database first.** Under the lock it checks the right, the owner and the start, and deletes the row, its access roles and registrants with it. Then `DELETE /meetings/{number}`, with both notice parameters sent as `false`, best effort: the answer is 204 even when Zoom fails, and the class's id is logged. A meeting left in Zoom is the lesser harm.
- **A creation whose answer never came** may leave a meeting in the teacher's Zoom list. The message says which button to use; the class's id in `agenda` identifies the leftover.
- **One class at a time per teacher**: a license hosts one meeting at a time. The lock refuses overlaps and an exclusion constraint on teacher and period has the last word.
- **A client and a circuit breaker of its own.** Failures while scheduling never pause the members' join. A creation waits up to 8 s, the other calls 4 s.
- **Limits**: 20 writes an hour per account, and 40 creations and edits per teacher in the last 24 hours, under Zoom's 100 a day (UTC) per host.

| Zoom | Answer |
|---|---|
| User unknown or not in the account (404, code 1001) | 409 `host-unknown` |
| User may not schedule (400, codes 3000 and 3161), or the gate refuses the created meeting | 409 `host-unfit` |
| Meeting unknown on an edit (404, code 3001) | 409 `meeting-missing`: cancel and schedule again |
| Meeting already running on an edit | 409 `started` |
| 429 of this user | 429, and the breaker stays closed |
| Anything else, a missing scope included | 503, with only the numeric code logged |

Never logged: the passcode, the e-mail in Zoom and Zoom's answers.

### One set of variables per environment

Today the Zoom variables are shared by beta and production, so setting them for beta would turn scheduling on in production's API too, and the new scopes reach the whole Zoom account. The variables become `_BETA` and `_PROD`, like Supabase's. Production's stay unset, and its routes answer 503, until the owner releases it. Each environment has its own two Zoom apps and registrant key, and no teacher's Zoom user is used in both.

## Data (og-lab-be, additive migration)

- `live_classes.host_id`, nullable, references the account and is set to null when it is deleted. Rows from before have none: only admins manage them. `live_classes.version integer not null default 1`. An index on teacher and end, and an exclusion constraint on teacher and period (`btree_gist`), which rows without a teacher never meet.
- `live_class_hosts`: account and its e-mail in Zoom, unique in lower case, deleted with the account.
- `live_class_reservations`: the class's id, its teacher, what will be written and the expiry. An expired one counts for nothing, and the next `begin` of that teacher removes it.
- Row level security on and no grant beyond the service role's `select`; only functions write.
- Functions `live_schedule_*`, security definer, for the service role only. Each write adds an access audit entry: `live_class_scheduled`, `live_class_edited`, `live_class_cancelled`, without the e-mail. The audit check is created again with the complete list in force plus these three.
- The rule for Mestre is inserted only when the role still exists: an admin may have deleted it in «Cargos», and the migration must not stop there.

## Contract

`contracts/academy/v1/`, additive. `contracts/access/v1/` follows the new action: the catalogue, the rules and the README, whose shapes do not change. The validators already published accept it.

Every route may also answer 401, 403, 429 and 503. Writes pass the same origin and fetch-metadata guard as the other writes.

| Route | Body | Answers |
|---|---|---|
| `GET /academy/live-class-schedule` | | 200 `{ liveClasses, teachers, zoomReady }` |
| `POST /academy/live-class-schedule` | `{ title, startsAt, durationMinutes }`; an admin's adds `hostId` and `zoomEmail` | 201 `{ liveClass }`; 400; 409 `host-busy`, `host-unknown`, `host-unfit`, `zoom-email-taken`, `zoom-email-in-use` |
| `PATCH /academy/live-class-schedule/{id}` | `{ title, startsAt, durationMinutes, expectedVersion }` | 200 `{ liveClass }`; 400; 404; 409 `stale`, `started`, `host-busy`, `busy`, `meeting-missing` |
| `DELETE /academy/live-class-schedule/{id}` | | 204; 404; 409 `started`, `busy` |
| `POST /academy/live-class-schedule/{id}/start` | | 200 `{ start }`; 404; 409 `not-startable` (outside the window), `busy`, `host-unknown`, `host-unfit`, `meeting-missing` |

- Class: `{ id, title, startsAt, durationMinutes, status, version, host, isMine, meetingNumber }`, `host` being `{ id, name }` or `null`. `name` may be `null`. `durationMinutes` in an answer is any whole number from 1; a body takes only the seven options.
- Teacher: `{ id, name, zoomEmail }`, at most 200, by name.
- `startsAt`: an instant with an offset, to the minute. The class's zone is `America/Sao_Paulo`.
- Title: trimmed, NFC, 1 to 80 characters, no control or format character.

## Out of v1

Recurring classes, changing a class's teacher, extending a class already started, warning members by e-mail, recordings, attendance, and the reason or history of a cancellation.

## Before it can be used for real

1. The paid Zoom account, its two apps and one license per teacher ([live-class-zoom.md](live-class-zoom.md), «Zoom account setup»), with the three new scopes and the one of «Starting the class».
2. Beta's own Zoom variables, uploaded by the deploy workflow when they are set.
3. The room (`room/`) published on its own origin.
4. One real class, from scheduling to the end (criterion 19 of the live class spec).

Until then everything here runs against a stand-in for Zoom.

## Acceptance

1. A Mestre schedules, edits and cancels their own class; another teacher's id answers 404 on every route, with a test per route.
2. A member gets 403 on every route, sees no entrance, and `/academia/agenda` is the not-found page.
3. A created meeting whose settings differ from the gate's is refused and deleted. That the paid account gives them is proved only there.
4. Two overlapping classes of one teacher are refused, also when sent at once on two connections.
5. A refusal by Zoom writes no row. A meeting is deleted only when its row is known not to exist: tested with a write that commits without answering, and with a clean-up that fails.
6. Two edits of the same version: one wins and Zoom keeps the winner's time.
7. Scheduling failing in series leaves the members' join working.
8. No answer, log or audit entry holds the passcode, `start_url` or a token, but for the members' join and the teacher's start, which answer only what their room needs. No answer to a Mestre holds another teacher's e-mail.
9. A Mestre's body with `hostId` or `zoomEmail` is refused.
10. Only the class's teacher starts it: a member gets 403, another teacher and an admin who is not its teacher 404, and outside the window 409, each with no call to Zoom.
11. The members' join never answers a host key nor a `role: 1` signature, and the app and the room keep the key nowhere after the entry.
