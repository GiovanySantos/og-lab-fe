# Scheduling live classes (v1)

- Date: 2026-12-13. Status: the owner approved the clickable prototype on 2026-12-13, with the teacher's room inside OG Lab.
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
- **«Gestão»**, tile «Aulas ao vivo»: «Agenda ›» beside «Acesso ›» (the former «Editar acesso ›», shortened so both fit on the title's line), only where the Academia OG is released.

### Agenda de aulas (`/academia/agenda`)

Two tiles from `md`, stacked on a phone. On the left, the classes that have not ended, by start: title, date and time, length, teacher (admins see all; a Mestre sees only their own, without the teacher's name) and «Agendada» or «Ao vivo». On the right, the chosen class with its actions:

- **«Iniciar aula»**: opens the class's room in the site (`/academia/agenda/:id/sala`). Only on the teacher's own class, from 15 minutes before the start until the planned end; before that it is off, with the date and the time from which it opens.
- **«Ver página da aula»**: the member's page.
- **«Editar»**: until 2 minutes before the start. **«Cancelar aula»**: until the start. **«Encerrar aula»**: from the start until the planned end («Ending a running class»).

Empty: «Nenhuma aula agendada.» Anyone else gets the not-found page, with no request.

When the Zoom variables are missing, the screen says «O Zoom ainda não foi configurado. Fale com a equipe.» and keeps «Agendar aula», «Editar», «Iniciar aula» and «Encerrar aula» off. «Cancelar aula» stays on: the database goes first. On a phone the class's own screen says it too, and offers «Tentar novamente» when the schedule did not load.

The agenda is read again by itself when a class starts and when one reaches its planned end, so the actions on screen are the ones that serve.

### «Agendar aula» and «Editar aula» (dialog)

| Field | Rule |
|---|---|
| «Título da aula» | 1 to 80 characters |
| «Data» and «Horário (de Brasília)» | From 10 minutes to 180 days ahead, checked on an edit only when the time changes |
| «Duração» | 30, 45, 60, 90, 120, 150 or 180 minutes. A class from before may show any other length |
| «Professor» | Admins only: the active accounts that may schedule. Fixed after the class is created |
| «E-mail no Zoom» | The teacher's user in OG Lab's Zoom account. An admin may change it when scheduling; a Mestre reads it. It starts as the sign-in e-mail and is remembered |

- The dialog says: «Aberta a quem vê a Academia OG. Um admin restringe em «Gestão» › «Aulas ao vivo».»
- Refusals: the teacher already has a class at that time; the e-mail is not a user of OG Lab's Zoom account, or belongs to another teacher; the teacher's Zoom user cannot hold this class (no license, or a setting locked in the account); the e-mail cannot change while the teacher has a class that has not ended; someone else is changing the class; Zoom did not answer.
- When the answer never came: «A resposta não chegou. Confira na agenda se a mudança foi feita.»
- «Cancelar aula» asks first: the class leaves the list and nobody can enter. Members are not told by e-mail, and the dialog says so.

## Who may do what

- The page `academia.aula-ao-vivo` gains the action `create-content`, with a rule that allows Mestre. Admins pass everything. In v1 an admin opens or closes the agenda to someone by giving or taking Mestre. `GET /access/me` tells the app whether to show the entrances.
- **Only the page's own rule counts.** Without it (Mestre deleted in «Cargos», say) nobody but admins schedules: the area's rule is never inherited here.
- Every route reads the decision from the database on each request, plus an active account and no pending password change.
- **The server decides the teacher.** For who is not an admin, the database function sets the teacher to the actor and reads the e-mail in Zoom itself; a body that brings `hostId` or `zoomEmail` is 400. The list of teachers of a Mestre holds only that Mestre, so no other e-mail leaves.
- **One Zoom user belongs to one teacher**: the e-mail is unique, whatever its case, and a sign-in e-mail already used by another teacher in Zoom is refused too. A teacher who may no longer schedule and has no class left to end holds it no more: it passes to whoever an admin names next.
- **Ownership is checked on every route with an id**, inside the same database function that writes: for who is not an admin, another teacher's class is the same `not-found.json` as an unknown one.
- **Members.** The list and the join of live classes also ask for `view` on `academia.aula-ao-vivo`, as the courses do, with the class's own roles on top (decided on 2026-12-08, not applied until now). Today any active account passes.
- A teacher who loses the function keeps no access to the agenda. Their classes stay, and an admin edits or cancels them until the start. A key already given opens new entries until it expires, and they may still start the meeting in Zoom itself, if they have a login there: to stop that, cancel or end the class, then deactivate their user at Zoom **(confirm)**. A class that is running goes on with them as host: the end of the key only stops new entries, and a class that began can no longer be cancelled: an admin ends it («Ending a running class»).
- **Zoom's host key (ZAK) goes to one person only**: the class's own teacher, on «Iniciar aula». It identifies a Zoom user, not a meeting, so its holder can start any meeting of that user until it expires. An admin never gets another teacher's. `start_url` is never given to anyone.

## Starting the class

The room (`room/`, on its own origin) already joins members. The teacher's entry is the same room with another payload.

This section was reviewed on its own before the code (2026-12-13): no Blocker, 3 High, 12 Medium and 6 Low, answered here. It amends three lines written when only members entered: reading 9 of `contracts/academy/v1/README.md`, and in [live-class-zoom.md](live-class-zoom.md) the signer's «`role: 0` (never 1)», the handshake's messages and the room's exposure.

1. `POST /academy/live-class-schedule/{id}/start`, no body. The database function `live_schedule_start(actor, class)` takes the schedule's lock and decides everything: the right to schedule, that the actor **is** the class's teacher (an admin included; anyone else's class is `not-found`), that they have a display name, the window (15 minutes before the start until the planned end) and that no edit is under way. It sets `live_classes.started_at`, once, writes the audit entry `live_class_start_requested` before any key is asked, so no key leaves without a trace, and answers the meeting's number and the teacher's Zoom e-mail, read there and never from the request.
2. The API reads the meeting through a port of its own, which shares only the settings list with the members' gate. It gives the passcode and refuses a meeting whose settings changed, or whose `host_email` is not the stored e-mail, whatever the case.
3. It asks Zoom for the key by that meeting's `host_id`, so no e-mail is in the URL: `GET /users/{host_id}/token?type=zak&ttl=300`, five minutes, asked only now.
4. It signs the Meeting SDK entry with `role: 1`, for this meeting only, with the same lifetime as the member's. `role: 1` exists only in this route; the members' join keeps `role: 0` fixed in code.
5. 200 `{ start: { meetingNumber, passcode, signature, userName, zak } }`, `no-store`. The app hands it to the room's frame by the existing handshake, to the exact origin, and keeps it nowhere: not in storage, in the query cache, in a URL or in a log. (`zak`, and not «host key», which in Zoom is the PIN that claims the host's role.)

- **Once started, never moved.** With `started_at` set an edit is 409 `started`, decided in the database and never left to Zoom. A start that then fails at Zoom keeps the mark: the teacher tries again or cancels.
- **Cancelling a class already opened**, possible until its planned start, ends its meeting first, `PUT /meetings/{number}/status` with `{ "action": "end" }`, then deletes it, both best effort and logged.
- **Two classes in a row.** Zoom refuses a second meeting while the first runs (3000 and 3711). The room reports them as `other-meeting-running`, and the screen says that the previous class must be ended first.
- **Leaving, reloading or losing the connection must never make a member the host.** **(confirm)**, and a condition to release: what Zoom does when the host's tab closes with members inside (in 2020 it promoted another participant); the account option that sends everyone to the waiting room when the host drops, added to the account's setup; and that the teacher's new entry is host again, with `reclaimHost` when it is not. Leaving by the app's controls asks first, and says that «Encerrar» ends the class for everyone.
- **The signature alone must not start a meeting.** **(confirm)**, and a condition to release: that `role: 1` without a key is refused, before and after the meeting starts, in both views. If it is not, the signature is the credential, and its 32 minutes, not five, are the exposure.
- **The SDK keeps the key while the class runs**, in the room origin's `sessionStorage`, and sends it again on each reconnection. The room clears it before `init`, on any final status and on `pagehide`, never right after entering. If Zoom refuses a reconnection with an expired key **(confirm)**, the `ttl` becomes the time to the planned end plus 15 minutes, and the owner is told.
- **The handshake tells the two entries apart by type.** The teacher's message is exactly `{ type: 'start', view, start }`, `start` with exactly its five keys, all strings that are not blank. The room takes one entry per document, of either type. The member's page posts only `join`, the teacher's only `start`, and a member's payload never carries a key.
- **The room's page never starts by itself**: the request goes out only on a click of «Abrir a sala», and a reload shows the button again. A class that leaves the list meanwhile never closes an open room, and neither does a teacher's right to schedule withdrawn meanwhile: the page goes once they leave the room. Who may not schedule gets the not-found page, with no request. The page has a text for 404, each 409, 429, 503 and the class that ended.
- **Deadline**: the calls to Zoom share one session and the request's 15 s. The app waits 20 s and never repeats the request by itself.
- A teacher's entry is not counted as a view of the class. A class with no teacher, or whose teacher lost the function, is started by nobody: an admin edits, cancels or ends it.
- **Limits**: 30 starts an hour per account, its own count, so reloading the room never uses up the writes. **The start has a Zoom client and breaker of its own**: scheduling that fails in series never stops a class.
- **New scopes** for the Server-to-Server app: `user:read:token:admin` and `meeting:update:status:admin`. The first reads the key of any user of the account, so the app's secret is worth more than before. It stays on the server. Two apps do not isolate the environments while both are of the same Zoom account: beta's app has this scope only during a validation.
- **The e-mail decides whose key is given.** The Zoom account owner's user is never a teacher's, and the dialog tells the admin that the teacher starts meetings as that user.
- **What the room has**: camera, microphone, screen sharing, the waiting list, muting, removing, the chat and ending for everyone, in Zoom's own controls. Admitting from the waiting room in Component View: the package has the button **(confirm)**; if it fails, the computer uses Client View too. No whiteboard, polls or local recording; cloud recording is off in the account's setup, since `auto_recording: none` does not take its button away. On a phone or tablet the teacher enters in Client View, without screen sharing; the screen advises a computer.
- **Browser permissions**: with a room's origin, the app's `Permissions-Policy` delegates camera, microphone and screen to exactly that origin, in dev, in preview and in `_headers`; without one, to nobody. The Worker's own answers are data, not pages, and delegate nothing.
- **What stays in Zoom**: the owner sets the account up once, and each teacher is a licensed user of it. **(confirm)**: whether a new user has to accept Zoom's invitation once before holding a class; which name members see, ours or the Zoom profile's; that the SDK's app accepts a ZAK (error 4020 says that it is off); and whether `role: 1` asks for more in a meeting with registration.

| Start at Zoom | Answer |
|---|---|
| Meeting unknown (404, code 3001) | 409 `meeting-missing` |
| A setting or the host differs | 409 `host-unfit` |
| User unknown on the key (404, code 1001) | 409 `host-unknown` |
| 429 of this user | 429, and the breaker stays closed |
| Anything else, or the deadline spent | 503, with only the numeric code logged |

## Ending a running class

Settled with the owner on 2026-12-13: a class that is running ends in the site, also when its teacher dropped or lost the function. Until then only the teacher, in the room, or someone in Zoom's portal could end it. This section was reviewed on its own before the code (2026-12-13): no Blocker, 1 High, 6 Medium and 4 Low, answered here.

1. **Who**: whoever may cancel it. An admin ends any class, a Mestre only their own. The teacher has the room's «Encerrar» too; this one works when the room is gone.
2. **When**: from the class's start until its planned end. Before the start it is 409 `not-started`, and «Cancelar aula» serves. A class past its planned end has left the schedule and answers 404.
3. `POST /academy/live-class-schedule/{id}/end`, no body, 204. 30 ends an hour per account, a count of its own, and a Zoom client and breaker of its own: neither scheduling nor a start that fails ever stops an end.
4. `live_schedule_begin_end(actor, class)` decides everything under the schedule's lock: the right, whose class it is, no write under way and the start. It writes the audit entry `live_class_end_requested`, with the planned end, before Zoom is called, changes nothing else, and answers the meeting's number.
5. The API ends the meeting, `PUT /meetings/{number}/status` with `{ "action": "end" }`, always, since the class may have been opened in Zoom itself. From here on the work goes to its end even when the browser leaves.
6. `live_schedule_finish_end(actor, class)`, under the same lock and with a deadline of its own, sets `ends_at` to now and adds 1 to `version`, with the audit entry `live_class_ended`. It decides nothing again, as `finish`, and acts only on a class between its start and its end: one that already ended, or is gone, stays as it is, with no entry. From then on the join answers 409 `not-live` and the start 404, the class leaves every list, and the teacher's time is free.
7. After the answer the meeting is ended once more and deleted, best effort and logged, as in a cancellation: a key given meanwhile opens nothing. The class's record is its row, not the meeting. **(confirm)**: whether Zoom's own report of who attended survives the deletion.

- **Zoom first, the database after**, the opposite of a cancellation: a class taken off the schedule with its meeting still running could not be ended from the site any more. So when Zoom fails nothing changes, the class's id is logged and the person tries again, until the planned end. When step 6 fails it is tried once more, since the first write may have committed without answering. When that fails too the answer is 503 `live-class-schedule.error.json`: a second try finds the meeting not running and finishes, or answers 404 when the first had been written.
- **What counts as ended at Zoom**: 204; 404 with code 3001 (the meeting no longer exists); and 400 only when the meeting, read right after, answers 200 with `status` exactly `waiting`, or 404 with code 3001, since Zoom does not document the code for a meeting that is not running. Any other answer, a failed read included, never counts. A 429 of this user is 429; everything else, a deadline spent included, is 503 `zoom-unavailable`, and the class stays in the schedule.
- **Limits.** If the clean-up of step 7 fails, whoever holds a key, or a login at Zoom, may open the meeting again, and only the room or Zoom's portal ends it. And a class that runs past its planned end with its teacher gone cannot be ended, nor started again, from the site: only in Zoom's portal.
- **In the agenda**: «Encerrar aula», in the danger style, where «Cancelar aula» is before the start; off while Zoom is not set up. It asks first: «Encerrar a aula «{título}»?», «A aula termina agora para todos e sai da agenda. Não dá para abrir de novo.», with «Encerrar aula» and «Voltar». Afterwards: «Aula encerrada.» A refusal `not-started` reads «A aula ainda não começou. Para tirá-la da agenda, cancele.»
- **In the room's page** nothing changes: Zoom closes the room, and the page says that the class ended.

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
- **A creation whose answer never came** may leave a meeting in the teacher's Zoom list. Nobody reaches it from OG Lab; the class's id in `agenda` identifies the leftover.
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
- For the start, in a migration of its own: `live_classes.started_at`, nullable; `live_schedule_start`, granted to the service role only, with a SQLSTATE of its own for `not-startable`; `live_schedule_begin_edit` refuses a class already started; and the audit list gains `live_class_start_requested`.
- For the end, in a migration of its own: `live_schedule_begin_end` and `live_schedule_finish_end`, granted to the service role only, with a SQLSTATE of its own for `not-started`; the audit list gains `live_class_end_requested` and `live_class_ended`. No column is added.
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
| `POST /academy/live-class-schedule/{id}/start` | | 200 `{ start }`; 400 for a body, a query or a malformed id; 403 `forbidden` also with no display name; 404, also after the planned end; 409 `not-startable` (before the window), `busy`, `host-unknown`, `host-unfit`, `meeting-missing` |
| `POST /academy/live-class-schedule/{id}/end` | | 204; 400 for a body, a query or a malformed id; 404, also after the planned end; 409 `not-started`, `busy` |

- Class: `{ id, title, startsAt, durationMinutes, status, version, host, isMine, meetingNumber }`, `host` being `{ id, name }` or `null`. `name` may be `null`. `durationMinutes` in an answer is any whole number from 1; a body takes only the seven options.
- Teacher: `{ id, name, zoomEmail }`, at most 200, by name.
- `startsAt`: an instant with an offset, to the minute. The class's zone is `America/Sao_Paulo`, and the schedule answers every class in it, one stored in another zone before this feature too.
- Title: trimmed, NFC, 1 to 80 characters, no control or format character.

## Out of v1

Recurring classes, changing a class's teacher, extending a class already started, warning members by e-mail, recordings, attendance, and the reason or history of a cancellation.

## Before it can be used for real

1. The paid Zoom account, its two apps and one license per teacher ([live-class-zoom.md](live-class-zoom.md), «Zoom account setup»), with the three new scopes and the two of «Starting the class», cloud recording off, and everyone sent to the waiting room when the host drops.
2. Beta's own Zoom variables, uploaded by the deploy workflow when they are set.
3. The room (`room/`) published on its own origin, with the app's `Permissions-Policy` naming it.
4. One real class, from scheduling to the end (criterion 19 of the live class spec), with every **(confirm)** of «Starting the class». Two of them hold the release: no member becomes host when the teacher drops, and no signature starts a meeting without its key.

Until then everything here runs against a stand-in for Zoom.

## Acceptance

1. A Mestre schedules, edits and cancels their own class; another teacher's id answers 404 on every route, with a test per route.
2. A member gets 403 on every route, sees no entrance, and `/academia/agenda` is the not-found page.
3. A created meeting whose settings differ from the gate's is refused and deleted. That the paid account gives them is proved only there.
4. Two overlapping classes of one teacher are refused, also when sent at once on two connections.
5. A refusal by Zoom writes no row. A meeting is deleted only when its row is known not to exist: tested with a write that commits without answering, and with a clean-up that fails.
6. Two edits of the same version: one wins and Zoom keeps the winner's time.
7. Scheduling failing in series leaves the members' join, the teacher's start and the end of a class working.
8. No answer, log or audit entry holds the passcode, `start_url` or a token, but for the members' join and the teacher's start, which answer only what their room needs. No answer to a Mestre holds another teacher's e-mail.
9. A Mestre's body with `hostId` or `zoomEmail` is refused.
10. Only the class's teacher starts it: a member gets 403, another teacher and an admin who is not its teacher 404, before the window 409 and after the planned end 404, each with no call to Zoom. A teacher without the function gets 403, one deactivated 401, also with no call.
11. The members' join never answers a key nor a `role: 1` signature. The app keeps the key nowhere, and the room nowhere after leaving: tested with a member who enters in the same tab after the teacher.
12. An edit and a start sent at once on two connections: one wins, and a class started is never moved.
13. A class opened before its time and then cancelled has its meeting ended, then deleted.
14. The 31st start in an hour is 429 and uses up no write. Each call to Zoom that outlives the deadline is 503.
15. No log, audit entry or browser error report holds the key, the signature, the passcode or the e-mail.
16. The key reaches the SDK in both views; a member's join never passes one. The room ignores a `start` from another origin, malformed, or after a `join`.
17. With a room's origin, the app's header delegates camera, microphone and screen to exactly that origin, in dev, preview and `_headers`; without one, to nobody. The Worker's own answers delegate nothing.
18. An admin ends any running class and a Mestre only their own (another teacher's is 404), each with an audit entry written before the call to Zoom. Before the start it is 409 and after the planned end 404, with no call to Zoom. A member and a teacher without the function get 403, a deactivated account 401, also with no call. A class with no teacher is ended by an admin only. When Zoom fails the class stays in the schedule and a second try ends it; two ends at once leave one `live_class_ended`. Afterwards the join answers 409 `not-live` and the start 404.
19. At Zoom, 400 with the meeting `waiting` is an end; 400 with it `started`, 400 with a failed read and 404 with another code are 503, with the class untouched.
20. The browser leaves during the call to Zoom and the class ends all the same. A last write that fails after Zoom is finished by a second try.
21. The schedule's writes used up, and its breaker open, do not stop an end. A meeting opened again between the two steps is ended by the clean-up.
