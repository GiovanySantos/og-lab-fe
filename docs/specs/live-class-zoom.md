# Live class with embedded Zoom (MVP)

- Date: 2026-11-28. Delivery branch `feat/academia-og`; work branch `fe/live-zoom`, from 0b6bb08 (login integrated). Backend: a local `og-lab-be` branch from `feat/local-supabase-seed`, which has `supabase/` (A9). Nothing is pushed without the repository owner's agreement.
- Sources: requirements v0.9 (`requisitos-academia-og-v0.9.md`), namely §3 item 4, AOV-04a to AOV-06, LIVE-01 to LIVE-08, ACESSO-01, ACESSO-05 and ACESSO-07, criterion 10, and open decisions 5, 12 to 14 and 16 to 19. Also the [decision log](../decisions.md), the [design system](../design-system.md) and the [login spec](auth-login.md) with its release gate.
- Review: the independent review of 2026-11-28 (0 Blocker, 4 High, 12 Medium, 9 Low) is applied here; its ids (A1 to A25) mark what it changed. Its revalidation the same day (0 Blocker, 2 High, 10 Medium, 8 Low) is applied too, marked H1, H2, M1 to M10 and L1 to L8, and so is its T7 addendum (T7-H, T7-M1 to T7-M3, T7-L1 and T7-L2). The code gets its own independent review, since it covers auth, a third-party integration and secrets.
- Code reviews: the frontend's three reviews of 2026-11-28 (code review, ids CR-…; UI and UX, UX-…; accessibility, A11Y-…) and the owner's four answers of the same day are applied by one fix round on `fe/live-zoom`; their ids mark what changed here.
- Zoom facts come from the official docs and the meetings OpenAPI, read 2026-11-28 and cited by path under `developers.zoom.us/docs/`, and from the 6.10.5 bundle, read statically and built in the offline spike but never run in a browser. **(confirm)** marks a fact still unverified; the spike checks it before the code that relies on it.

## Goal

A signed-in student clicks «Entrar na aula» and watches the live class inside OGLAB at `/academia/aula-ao-vivo/:id`: on a computer with Zoom's chat beside the video, on a phone or tablet in Zoom's full-screen Client View. The backend verifies the student, registers them on the class's Zoom meeting under a pseudonymous e-mail and returns a short-lived join. Zoom's code runs only in a room document on its own origin, which never sees the OGLAB session, and the Zoom secrets never leave the backend. The owner marked four pains: not leaving the platform, only signed-in students, chat beside the class, and attendance tracked. In this MVP, attendance is only confirmed at Zoom, not built (see Out of scope).

## Decisions

- **2026-11-28, owner.** The live class happens inside the platform (§3 item 4, AOV-04a, LIVE-01, LIVE-08). Linking out to Zoom instead of embedding it is ruled out.
- **2026-11-28, owner.** This MVP opens the next batch.
- **2026-11-28, owner.** The host is a paid OGLAB Zoom account (Pro or higher) with the instructors as users of it. The Meeting SDK app is created in that same account.
- **2026-11-28, owner.** Access is by per-student registration plus a waiting room.
- **2026-11-28, owner (Q1).** The student watches and writes in Zoom's chat, and the instructor grants voice to whoever raises a hand. Students enter muted with video off and cannot unmute themselves; the host asks them to unmute (confirm, setup step 7).
- **2026-11-28, owner (Q2).** On a phone or tablet, Zoom's Client View fills the screen inside OGLAB. It is in this MVP; there the chat lives inside Zoom's screen.
- **2026-11-28, owner (Q3, decision 16).** A class is `live` from its scheduled start until the planned end the team registers. The waiting room holds each student until the instructor admits them.
- **2026-11-28, owner (Q4).** The display name is the one the team registers in a field only the server writes, and an account without one does not join. Its premise is that Zoom shows the registrant's name on a `tk` join, whatever `userName` the browser sends (A13). If the online spike shows otherwise, the premise fails and Q4 goes back to the owner with that fact before any code relies on it.
- **2026-11-28, owner, after the code reviews.**
  - **The card's button.** A live class card's action reads «Ver aula ao vivo» and only opens the page; «Entrar na aula» on the page is the only "Entrar". The scheduled card keeps «Ver detalhes».
  - **Zoom's language.** Zoom's pt-PT is accepted for validation. Its translation to pt-BR (`updateLanguageTranslation` overrides) is a follow-up and a production gate (Security notes and limits, Production).
  - **Mobile band.** On a phone or tablet (Client View) the room stays full screen under a thin OGLAB band, which shows the room's status («Conectando…», waiting, in class) and a «Sair da sala» button. While the room is open the rest of the page is `inert`; the band stays outside the inert content, with its own `role="status"`.
  - **Captions.** Zoom's automatic captions in Portuguese: a setting in the account setup (setup step 7), and an online spike item for whether they show in Component View (`caption-message`) and in Client View (`isSupportCC`). Their precision is to confirm.
- **2026-11-28, owner (T7, M8, M9).** Each package has its own public allowlist. The app keeps exactly three names: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` and `VITE_LIVE_ROOM_ORIGIN`; this amends the login decision of the same day, which allowed only the first two. The room's build has its own guard: it allows only `VITE_APP_ORIGIN`, bars every other `VITE_` name and runs the same secret scan. Both origins are `https` in the published build and only the machine itself in development (Frontend, Public origins). Both guards' `loadEnv` also read the process environment, so each name goes only into its own package's env file or build step, never exported at job level.
- **2026-11-28, Tech Lead, after the review.**
  - **Gate 0: the room (A1, A5).** Route (a), overriding the SDK's peers to React 19, is dropped: the 6.10.5 bundle uses React 18 internals (`__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED`), `findDOMNode` (removed in React 19) and the old `react.element` symbol. Route (c), waiting for Zoom, is dropped. Route (b) is the design: a room document on its own origin, built as its own package (Frontend, The room). `--legacy-peer-deps` stays rejected.
  - **Catalogue (A9, T2 adopted).** The backend is the single status source for the list and the join, over a Supabase table read only with the service role.
  - **Pseudonymous registration (A14, T6 adopted).** Zoom gets the display name and an opaque e-mail, never the student's e-mail.
  - **Registrants (A6).** The backend registers with `auto_approve: true` on meetings whose `approval_type` is 1 (manual), so registrations made on Zoom's own page stay pending.
  - **In-memory state, an explicit decision under og-lab-be `AGENTS.md`'s caching rule (A3).** The join limiter, the global queue and the Zoom circuit breaker keep counters and timestamps in process memory: never Zoom data or tokens, lost on restart, and correct for one process. More instances multiply the caps; a shared store is a later decision.
  - **JWKS cache, the same kind of decision (A10).** The verifier keeps `jose`'s in-memory key set (`createRemoteJWKSet`) with explicit options: a 3 s fetch timeout, a 30 s cooldown and a 10 min maximum age.
  - **`jose` version (A10).** The implementation picks `jose` 6 with an ESM Jest configuration, or an exact 5.x pin on today's CommonJS Jest. Either way it is recorded as DD-003 in `docs/dependency-decisions.md` (DD-002 is taken on `feat/local-supabase-seed`).
- **Spec defaults (open to the reviewer).** The page reads the class from `GET /academy/live-classes`, which the backend now serves. Zoom's chat sits in the right column on a computer. The app's join request times out after 20 s, above the backend's 15 s deadline. The SDK pin is exact. The numbers of backend items 2 and 7 and the room's 60 s connect deadline are defaults too.

## Contract (`contracts/live/v1/`, committed before either side's code)

The academy v1 conventions apply (decision log, 2026-11-26): one fixture per response and scenario, camelCase fields, and fictitious data. Live v1 adds `headers` to the fixture format, which holds `endpoint`, `status`, `headers` and `body`, so both sides test the headers from the fixture (L3). Every fixture's `headers` holds `Cache-Control: no-store`. Error bodies are `{ "error": string }` and are never shown to the person. The request is `POST /academy/live-classes/{id}/join`, with `Authorization: Bearer <Supabase access token>` and no body.

| Fixture | Status | Body |
|---|---|---|
| `join.default.json` | 200 | `{ "join": { meetingNumber, passcode, signature, userName, userEmail, registrantToken } }`. All are non-empty strings. `meetingNumber` holds digits only, 9 or more: Zoom ids are int64 and can pass 10 digits, so it is never parsed to a number (A21). `signature` is an invalid JWT-shaped fake whose payload names a fictitious Client ID (A21). `userEmail` is 32 hex characters at a fictitious domain. |
| `join.forbidden.json` | 403 | The token is valid, but the account cannot join: it has no display name (Q4), or its Zoom registrant is `denied`. |
| `join.not-found.json` | 404 | Unknown class id. |
| `join.not-live.json` | 409 | The class is not `live`. |
| `join.rate-limited.json` | 429 | A join is in flight for this account, or its per-minute cap is spent. Its `headers` add `Retry-After` (A3). |
| `join.unavailable.json` | 503 | Zoom, the JWKS, the catalogue, the registrant store, the configuration, a meeting setting, an open breaker, a full global queue, a per-registrant Zoom limit or an unexpected error. |

- **401.** A 401 reuses `contracts/auth/v1/unauthorized.json`.
- **E-mail (M5).** `userEmail` is the pseudonymous e-mail of backend item 6: Zoom's docs require `userEmail` when the meeting requires registration (`…/meeting-sdk/web/component-view/meetings-webinars/`).
- **Mapping.** The app passes the body to the room unchanged (Frontend, The room). The room maps `registrantToken` to `tk` and `passcode` to `password` in Component View or `passWord` in Client View, and nothing else. Zoom's `join_url` never enters the contract.
- **Validation and drift.** An off-contract body becomes the app's error state. The backend keeps a byte-identical copy of the folder, which the Tech Lead checks with `cmp` at integration. The backend's route test compares keys, types, statuses and `headers` with the fixtures.
- **Fixture imports.** Only tests and mocks import the fixtures, because the login spec's build scan (criterion 18) fails on JWT-shaped strings. No room source imports them either.

## Backend (`og-lab-be`)

The backend follows its `AGENTS.md` and `.github/instructions/`: routes, domain, repositories and clients, each port declared by its consumer, explicit injection wired in `src/index.ts`, 100% coverage, the dependency ledger, and `npm run pipeline` green before handover. `AGENTS.md` says to push by default, but here the repository owner's rule wins (decision log, 2026-11-26).

1. **Who calls (A4, A10).** Supabase Auth is the backend's authentication (owner, 2026-11-28, after his talk with the backend owner). The `AccessTokenVerifier` port has a `SupabaseJwtVerifier` adapter on `jose`, implementing items 3 and 4 of the login spec's release gate. It verifies against `<SUPABASE_URL>/auth/v1/.well-known/jwks.json` with `algorithms: ['ES256']`, and checks `iss = <SUPABASE_URL>/auth/v1`, `aud = authenticated` and `exp`. A `role` other than `authenticated` or an `is_anonymous` other than `false` gets 401 before any other call. Authorization uses `sub` only. The display name comes from `app_metadata.display_name`, which only the service role writes (Q4; the name is a premise). `email` and `user_metadata` are never read.
   - Error mapping: a JWKS timeout or fetch failure gives 503; claim, `alg`, `kid` and signature errors give 401.
   - `SUPABASE_URL` is validated at boot: an origin with no path and no trailing slash, `https` except `http://127.0.0.1` with an optional port in development (L8). Otherwise the server still boots and the join gives 503.
2. **Limits and deadline (A3, M6, M7).** One 15 s deadline starts when the request arrives and covers the JWKS, Supabase and Zoom; each call also has its own timeout: 3 s for the JWKS, 4 s for each PostgREST and Zoom call.
   - Per account, after the token check and before any other call: one join in flight per `sub` and at most 5 per minute per `sub`. Over either, the answer is 429 with `Retry-After` in seconds.
   - Globally: at most 10 joins start per second and at most 20 are in flight. A join over either waits in a FIFO queue of at most 50, for at most 5 s; a full queue or a longer wait gives 503.
   - Every slot and queue place is released in `finally`.
3. **Use case `joinLiveClass(classId, student)`.** `LiveClassCatalog.findById` gives 404 when the class is absent and 409 when it is not `live`. A missing or blank display name gives 403. Then `MeetingGate.check` returns the passcode, `MeetingRegistrar.ensureRegistered` returns the registrant token, and `JoinSigner.sign` returns the signature.
4. **`SupabaseLiveClassCatalog` (A9, A23, M10).** It reads a table holding id, title, start, planned end, the class's IANA time zone (such as `America/Sao_Paulo`) and meeting number, with the service role only. Status comes from the clock: `scheduled` before the start, `live` until the planned end, ended after it and not listed. The same adapter, behind the same verifier, serves `GET /academy/live-classes` under the academy v1 contract, unchanged: `startsAt` carries that zone's offset at that instant, never `Z` (decision log, 2026-11-26). The meeting number comes only from this table, never from the client.
5. **`ZoomMeetingGate` (A8, L8).** On every join it reads `GET /meetings/{id}`. It takes the passcode from `password`, so OGLAB stores none. It checks `type` 2 (scheduled, not recurring) and, under `settings`: `approval_type` 1, `waiting_room` true, `meeting_authentication` false, `registrants_confirmation_email` false, `registrants_email_notification` false, `join_before_host` false, `mute_upon_entry` true, `participant_video` false, `allow_multiple_devices` false and `auto_recording` `none`. Any mismatch fails closed with 503 and logs only the setting's name.
6. **`ZoomRegistrar` (A6, A14, H1).**
   - **Store.** A Supabase table keyed by (class id, `sub`), used with the service role only, holds the `registrant_id` (empty while pending) and the number of POSTs in the current UTC day.
   - **Known id.** `GET /meetings/{id}/registrants/{registrantId}`: `approved` continues, `denied` gives 403, and any other status gives 503, logging the status only. A 404 means the registrant was deleted: the id is cleared and the join registers again, within the cap (L8).
   - **No id.** Before posting, the row is written as pending with the day's count raised; once that count has reached 3 (Zoom's cap per registrant and meeting per UTC day, `…/api/rate-limits/`), the answer is 503 and nothing is posted. `POST /meetings/{id}/registrants` sends the pseudonymous `email`, `first_name` = the display name and `auto_approve: true`, and the returned `registrant_id` completes the row.
   - **POST result (L8).** Premise (confirm): the 201 is approved and carries `join_url`, although the OpenAPI omits `join_url` on manual-approval meetings. Without it, the registrar reads the registrant by id before signing.
   - **Ambiguous POST (H1).** A timeout, network error or 5xx after the POST was sent may still have registered, so that join never posts again. Within the deadline it lists `GET /meetings/{id}/registrants?status=<s>&page_size=300` for `approved`, `pending` and `denied`, following `next_page_token`, and compares e-mails case-insensitively. A match completes the row; no match, or no time left, gives 503 and keeps the row pending. A later join that finds a pending row lists first, and posts only when a complete listing has no match.
   - `tk` is read from the `join_url` query (confirm). There is no `PUT …/registrants/status`, so neither its 10-per-day cap nor its scope applies.
   - The pseudonymous e-mail is 32 hex characters of HMAC-SHA256 of `sub` under `ZOOM_REGISTRANT_ID_KEY`, at `ZOOM_REGISTRANT_EMAIL_DOMAIN`, a domain OGLAB controls. Zoom's ISV guide uses this secondary-id format (`…/isv/workflows/join-meeting-reg/`). It is also the body's `userEmail`.
7. **`ZoomApiClient` (A3, A24, H1, M6).** It uses Server-to-Server OAuth and plain `fetch`, with the timeouts of item 2. Only GETs are retried, once, on a timeout or 5xx inside the deadline; a POST never is. A circuit breaker guards every Zoom call:
   - An account-level 429 opens it for `Retry-After`, read as seconds or an HTTP date and capped at 60 s, or 30 s when it is absent or unreadable. Account-level means the body carries the per-second or daily rate-limit error of `…/api/rate-limits/` (confirm).
   - Any other 429 is per registrant or per resource (the registration cap, concurrent requests on one resource): that student gets 503 and the breaker stays closed.
   - A GET whose retry fails, or 5 timeouts or 5xx within 60 s, opens it for 30 s.
   - While it is open, joins get 503 with no Zoom call. Then it is half-open: one join probes Zoom, and its success closes the breaker while its failure opens it again.
8. **`ZoomSdkSigner` (A7).** HS256 with the Meeting SDK Client Secret. The payload holds `appKey` (the SDK Client ID), `mn`, `role: 0` (never 1), `iat` = now − 30 s, `exp` = `tokenExp` = now + 1800 + 120 s, and `video_webrtc_mode: 1` (WebRTC video). So `exp − iat` is 1950 s, above Zoom's 1800 s minimum (`…/meeting-sdk/auth/`).
9. **Failures (A11, L2).** Every failure in items 5 to 8, a catalogue, store or JWKS failure, or a missing configuration gives 503 with the fixture's text, never Zoom's. The one exception is a `denied` registrant, which stays 403. A terminal four-argument Express error handler answers the 503 fixture body and logs only the error's class name. Adapter errors carry fixed text and a status code, never Zoom bodies or URLs. `x-powered-by` is off. A missing variable is logged by name only, and `/health` stays 200.

- **Environment.** Server-side only: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (name to align, A9), `ZOOM_SDK_CLIENT_ID`, `ZOOM_SDK_CLIENT_SECRET`, `ZOOM_S2S_ACCOUNT_ID`, `ZOOM_S2S_CLIENT_ID`, `ZOOM_S2S_CLIENT_SECRET`, `ZOOM_REGISTRANT_ID_KEY` and `ZOOM_REGISTRANT_EMAIL_DOMAIN`. The README's env list names them, with no values.
- **Logs.** The request log line stays `method originalUrl status ms`, and the path holds only the class id. Tokens, the signature, `tk`, the passcode, e-mails, pseudonymous e-mails, display names, registrant ids, Zoom bodies and URLs, and secrets are never logged.
- **S2S token.** It is fetched again for each join (T3); the global rate bounds the burst at class start.
- **Dependencies.** `jose` is the only new runtime dependency (DD-003). The server uses no Zoom package. The Supabase tables are read through PostgREST with plain `fetch`, unless the backend owner's Supabase client lands first.
- **Consistency review (A15).** The `AGENTS.md` review updates `software-architecture.instructions.md` lines 25, 30 and 37 on `main` (26, 31 and 38 on `feat/local-supabase-seed`): they say no feature layer, client or Supabase integration exists yet.

**Premises for the backend owner** (none blocks the spec):

- Confirm that `origin/feat/server-logging-dev-watch` is abandoned: its own-JWT, scrypt and username design is superseded by Supabase Auth (A4). Align names and layout with whatever survives of it.
- The two tables (catalogue and registrant store), their migrations under `supabase/` and the service-role key (A9).
- `app_metadata.display_name` as the Q4 field, set by the team through the Supabase dashboard or admin API; no screen in this MVP.
- The local Supabase signs with an asymmetric ES256 key (`signing_keys_path` in `supabase/config.toml`). That is a later change to be-local-seed's configuration, listed here as a prerequisite and not made here (A12).
- **JWKS rotation (L8).** A new signing key is published in the JWKS before tokens use it (Supabase's standby key), so an unknown `kid` costs at most one refetch per 30 s cooldown and never rejects a valid token for longer.
- The hosting premises below.

## Frontend

### The room (A1, A2, A5, A16)

- **Package.** `room/` in this repository has its own `package.json` and lockfile, with exact pins: `react` and `react-dom` 18.3.1, `redux` 4.2.1, `react-redux` 8.1.3, `redux-thunk` 2.4.2, `lodash` (exact, at or above 4.18.1) and `@zoom/meetingsdk` 6.10.5. It has its own Vite build, Vitest, ESLint and TypeScript configuration, and no Tailwind, `auth-js` or OGLAB API client. The lockfile owner the briefing names creates its lock. The app's `package.json` never gains the SDK.
- **Origin (L4, L8).** In development the room's Vite server runs on `127.0.0.1:5174` and the app's on `127.0.0.1:5173`, both with `strictPort: true`, so neither origin drifts. In production the room's origin is a hosting choice (Q7). The app reads it as `VITE_LIVE_ROOM_ORIGIN` and the room reads the app's as `VITE_APP_ORIGIN`, under Public origins below.
- **Same site in development (CR-M4).** The two dev origins differ only by port, so they are two origins but one site: storage (`localStorage`, `sessionStorage`, IndexedDB, Cache Storage) stays apart, but cookies, which ignore the port, are shared, and the browser may run both in one process. Development therefore proves the handshake and the storage split, not the site isolation production relies on; the dev room stays on `127.0.0.1:5174` all the same, and the hosting premises below (a separate registrable domain preferred) give production its isolation. Online spike item 11 and criterion 19 check the room's IndexedDB, Cache Storage and cookies too.
- **Frame (L7).** `<iframe src="<room origin>/" sandbox="allow-scripts allow-same-origin" allow="camera; microphone; display-capture; autoplay; fullscreen" title="Sala da aula ao vivo" referrerpolicy="no-referrer">`, per Zoom's blog post on the Meeting SDK in an iFrame. The sandbox never gets an `allow-top-navigation` token; any other token the spike shows Zoom needs is added here. Nothing goes in its URL.
- **Handshake (L5, M2, M4).**
  - The app attaches its `message` listener before it sets the frame's `src`; the room attaches its own before it posts `ready`.
  - Every post names the exact peer origin as `targetOrigin`, never `*`. The app accepts a message only when `event.origin` is the room's origin and `event.source` is the frame's `contentWindow`; the room, only when `event.origin` is the app's origin and `event.source` is `window.parent`.
  - Messages are typed: `{ type: 'ready' }`, `{ type: 'join', view, join }` with `join` checked against the contract's shape, `{ type: 'leave' }` and `{ type: 'status', value }`. Unknown types and malformed messages are ignored. The room reads `join` as the app's validator reads the body, under the contract's «Readings chosen» 6 (CR-M6): exactly the keys `type`, `view` and `join`, `join` exactly the six contract keys, each a string that is not empty or whitespace only. An extra key makes the message malformed instead of being dropped.
  - The room posts `ready`. The app then posts `join` once and drops its reference to the payload; with no `ready` within 15 s it drops the payload unsent, which is state 9. The room accepts only the first `join`.
  - `status` values carry no data: `connecting`, `waiting`, `connected`, `reconnecting`, `closed`, `load-failed`, `join-failed` or `expired`. No `waiting` or `connected` within 60 s of the `join` counts as `load-failed` (M4). A `ready` after the `join` means the room document reloaded: it counts as `closed`, and nothing is sent again.
  - Client View's `leaveUrl` is `<room origin>/left.html`, which clears the SDK's keys and posts `closed`.
- **Isolation.** The room never receives the Supabase token or any OGLAB data beyond the join payload, and the app never loads Zoom's code.
- **Views (Q2, A22).** At the click, the app picks `client` when `matchMedia('(hover: none) and (pointer: coarse)')` matches, which covers phones and tablets (iPadOS included), and `component` otherwise. `component` imports `@zoom/meetingsdk/embedded` with the chat docked on the right through `customize` (confirm); `client` imports `@zoom/meetingsdk` (Client View, full screen in the room document). Both are dynamic imports.
- **Narrow frames (A11Y-H2, UX-M6).** Below 48rem of frame width (`max-width: 47.99rem`) the room document stacks Component View's chat anchor under the video, at full width, with the video at 16:9 and at most 60% of the height. Component View sizes its video once, at `init` (`customize.video.viewSizes`), so after a resize settles (150 ms) the room measures `#zoom-root` again and, when it differs from the size Zoom last got (starting from the one given to `init`, A11Y-R N6), hands it to Zoom through `updateVideoOptions({ viewSizes })`, the 6.10.5 typings' own API for it (`embedded.d.ts`); it stops on leave. Online spike item 3 confirms the result in a browser.
- **SDK options (A7, A20).** `patchJsMedia: false` keeps Zoom's assets at the pinned version, and `leaveOnPageUnload: true` leaves on tab close and on frame removal. Client View also gets `disablePreview: true` (A11Y-H3) and `enableWaitingRoomPreview: false` (A11Y-R N1): the person joins muted with video off (Q1), so Zoom's audio and video preview has nothing to offer, before the join or in the waiting room, and would stand between the click and the class; online spike item 14 confirms that nothing waits for the person before `waiting` or `connected`. Component View has no preview option. Zoom's error 3705 (signature expired) becomes the `expired` status, 3099 (registration required) `join-failed` (`…/meeting-sdk/web/error-codes/`). Client View's `helper.html`: confirm.
- **Language (A11Y-H5).** Both views ask Zoom for `pt-PT`. The room document's `lang` follows the language Zoom actually loaded: `pt-PT`, or `en` when Client View's `i18n.load` fails, when Zoom stops waiting for the file (`i18n.onLoad` reports `timeout` after 3 s, and a file that arrives later changes nothing; A11Y-R N5), or when Component View's meeting info reports another language, so a screen reader reads Zoom's UI in its own language. Component View stays as it is until online spike item 15 confirms it.
- **Room documents (UX-H1).** `index.html` and `left.html` declare `<meta name="color-scheme" content="dark">` and paint `html` and `body` in `#101510`, the app's `plant-black` mirrored without Tailwind (a test fails if the two differ), so the frame never flashes white. They carry the app's reduced-motion rule, which reaches Zoom's UI since it renders in that document.
- **CSP (A2, M2, CR-L9).** The room's `index.html` and `left.html` start from Zoom's documented policy (`…/meeting-sdk/web/browser-support/#content-security-policy-header`) plus `frame-ancestors <app origin>`, confined to the room, and close `object-src 'none'` and `form-action 'none'`, since the room embeds no plugin and submits no form. The spike tests whether `'wasm-unsafe-eval'` can replace `'unsafe-eval'` (on the room's dev server, `ROOM_CSP_EVAL=wasm` switches it). The app's CSP adds only `frame-src <room origin>` and `frame-ancestors 'none'`, with no Zoom origin. In development both are set through each package's Vite `server.headers`, plus the room's HMR socket; in production they are hosting premises. COOP and COEP are not needed with WebRTC (`…/meeting-sdk/web/sharedarraybuffer/`).
- **Storage (A12, M3).** The 6.10.5 bundle keeps 20 `WEB_CLIENT_*` keys in `localStorage` and `sessionStorage`, among them `WEB_CLIENT_TK`, which holds `tk` in plain text and is reused on a later join, and also `WEB-CLIENT…` keys with a hyphen, such as `WEB-CLIENT_MTK` and `WEB-CLIENT-MEETING-TOKENS`. That storage stays on the room's origin. The room removes every key of either spelling (`/^WEB[-_]CLIENT[-_]/`) from both storages before `init`, after leaving and on `pagehide`. Checks decode the SDK's base64 values before looking for secrets.

### Public origins (T7)

- **Names.** The app's guard (`config/publicEnv.ts`) allows exactly the Supabase pair and `VITE_LIVE_ROOM_ORIGIN`; the room's guard (`room/config/roomEnv.ts`) allows only `VITE_APP_ORIGIN`. Each fails on every other `VITE_` name, the other package's included (Decisions).
- **Origin rule (T7-M1)**, for both names. The value is an `http(s)` URL with `new URL(v).origin === v`, so it has no path, trailing slash, query, hash or credentials. In a build it is `https` on a host that is not loopback. In serve (the dev server and Vitest, as for `VITE_SUPABASE_URL`) its host is loopback, `127.0.0.1` or `[::1]` (not `localhost`), with a port allowed. An empty value counts as absent, and no message prints the value. `checkProjectUrl` (`config/publicEnv.ts:169`) cannot be reused as is: it accepts a path, a query and a trailing slash, any host in serve, and names `VITE_SUPABASE_URL` in its messages.
- **Readers (T7-M2).** `readLiveRoomOrigin(env, appOrigin)` lives in `authConfig.ts`, which stays the only reader of `import.meta.env.VITE_*` (login criterion 19), and is tested like `readAuthConfig`. It returns `null` when the value is absent in a build, invalid, or equal to `appOrigin` (`window.location.origin`, which would undo A1); in DEV and Vitest an absent value falls back to `http://127.0.0.1:5174`. With `null` the app sends no join, renders no frame and shows state 9. A build without the value passes, as with the Supabase pair. The room's mirror, `readAppOrigin(env, roomOrigin)` in `src/roomConfig.ts`, falls back to `http://127.0.0.1:5173` in DEV; with `null` the room posts nothing and accepts no message. The readers repeat the rule without importing the guards, which pull in `vite` and `node:fs`.
- **Room guard (T7-M3).** The room's `vite.config.ts` runs the same checks as the app's (`envPrefix`, names, origin rule) with its own allowlist, and the same `findSecrets` scan over every text file it writes to `room/dist/`, one test per case (criterion 18).
- **CSP values (T7-L2).** The app's dev `frame-src` and the room's `frame-ancestors` are built only from the value the guard has validated, or the loopback default, so no `;` can inject a directive.
- **Docs at implementation (T7-L1).** `config/publicEnv.ts:7` and `:32` and the test title at `config/publicEnv.test.ts:126` name two variables today. `.env.example` and the README's env list gain `VITE_LIVE_ROOM_ORIGIN` with an empty value, and `room/.env.example` holds `VITE_APP_ORIGIN` empty. The amendment of the login decision («exactly two») goes into `docs/decisions.md` as a new dated entry at batch close, never as a rewrite. `auth-login.md` is deleted at its own batch close, so no edit to it is planned.

### App files

- `src/features/live/`: `LiveClassPage.tsx` and `liveContract.ts`, each with its test. `useJoinLiveClass.ts` is a mutation that is never retried, because a retry registers again, with `networkMode: 'always'` (A19) and `gcTime: 0`.
- `src/features/live/`, the meeting client: `meetingClient.ts` is the `MeetingClient` port (`join`, `leave`, `onStatus`, `dispose`). `roomMeetingClient.ts` owns the frame and the handshake, and is the only module that uses the room's origin, which it receives injected. `fakeMeetingClient.ts` serves tests and dev.
- `src/features/auth/authConfig.ts` and its test: `readLiveRoomOrigin(env, appOrigin)` (L4, T7-M2). `src/app/App.tsx` calls it once with `window.location.origin`, beside `readAuthConfig`, and provides the result to the live route.
- `src/lib/http.ts`: `postJson(path, parse, signal, timeoutMs)`, with the Bearer, 401 and origin rules of `getJson` (A24).
- `src/app/routes.tsx`: the lazy route `academia/aula-ao-vivo/:id`. `src/components/PageHeader.tsx`: an optional back link.
- `LiveClassCard.tsx` (`liveClassViews`, today «Em breve»): «Ver aula ao vivo» (`live`, owner, 2026-11-28, replacing «Entrar na live») and «Ver detalhes» (`scheduled`) become `ButtonLink`s to the page, each described by its card's title (A11Y-M3).
- The page's parts: `LiveRoomPanel.tsx` and `livePanel.ts` (the panel and its texts per state), `LiveRoomBand.tsx` (the Client View band), `inertOutside.ts` (the page's `inert` while Client View is open) and `useLiveRoom.ts` (one session per click). The kit gains `ButtonLink`, `panelClasses` and the `Panel`'s `as="section"`, `headingRef` and `headingId` (design system).
- `src/mocks/liveHandlers.ts`: `?liveJoin=default|forbidden|not-found|not-live|rate-limited|unavailable`, answering each fixture's `headers` too, plus `?meeting=default|waiting|load-fail|join-fail|expired|closed` for the fake client.
- **Dev wiring (A12).** In the real-backend dev mode (`fe-dev-supabase`), `vite.config.ts` proxies `/academy` to the backend's port (3000 by default), and `src/mocks/browser.ts` lets `/academy/*` bypass MSW. `fe-dev-supabase` also edits `browser.ts`, so this lands after it.
- `vite.config.ts`: the dev server on `127.0.0.1:5173` with `strictPort` and the app's CSP headers.
- `config/publicEnv.ts` and its test: allow `VITE_LIVE_ROOM_ORIGIN` under the origin rule, export the origin check and `findSecrets` for the room's guard, and update the texts of T7-L1. Also `.env.example`. Its build guard also fails on a chunk that bundles or imports a module of `room/` or `@zoom/` (CR-M2). `config/duplicates.test.ts` compares the copies the room keeps of the origin and secret checks and of the origin reader, so neither drifts (CR-L6).
- `eslint.config.js`: ignores `room/**` (H2). The root Vitest `include` and `tsconfig` already leave `room/` out.
- Root `package.json` (H2): `build:room` runs the room's build, whose guard scans `room/dist/`; `check` also runs `npm --prefix room ci --ignore-scripts` (the SDK's postinstall only prints a notice, CR-L8), the room's lint, typecheck and tests, and `build:room`, so criterion 10's scan always runs. Also `README.md` (running both dev servers, and the env list) and `docs/design-system.md` (the room panel).

### Room files (`room/`)

`package.json` (`dev`, `build`, `lint`, `typecheck` and `test`), `package-lock.json`, `.env.example`, `tsconfig.json`, `eslint.config.js`, `vite.config.ts` (the server on `127.0.0.1:5174` with `strictPort`, the headers and the guard), `config/roomEnv.ts` (the guard, with the origin check and `findSecrets` imported from the app's `config/publicEnv.ts`, which imports `vite` from the root: if the room's typecheck cannot resolve it, both move to a dependency-free module), `index.html`, `left.html` with `src/left.ts`, `src/roomConfig.ts` (the only reader of `VITE_APP_ORIGIN`), `src/handshake.ts` (origin, source and type checks, one `join`), `src/sdkStorage.ts` (clears the `WEB_CLIENT_*` and `WEB-CLIENT…` keys), and `src/zoomRoom.ts`, the only importer of the SDK. Each source file has a Vitest test with the SDK mocked. The room shows no OGLAB text of its own; the app renders every state.

### Page

From the top: the back link «← Voltar à Academia OG» (LIVE-08); the h1, a `PageTitle` with the class title; and the subtitle «Aula ao vivo · 12 nov · 19h00». A class never seen on this page, while it loads or when its id is unknown (state 3), has the h1 «Aula ao vivo» (and the document title «Aula ao vivo · OGLAB»), and its subtitle line stays an empty slot one line tall (`min-h-7`) until the date is known, so the title is never repeated and nothing below moves (UX-R N3). The last class seen stays in the title and subtitle while the page lives, even when a later read no longer lists it (UX-M1); the page is keyed by the class id, so another class starts afresh (CR-L5). Below them, as in mockup 04, the panel «Sala da aula» (h2) holds the static badge, with «Chat da aula» (h2) on the right; both are sections of the same structure (UX-L4). Once the room is accepted, the chat panel goes and «Sala da aula» shrinks to one row (the h2, the badge and the status) above the room (UX-H2). On a computer the room's frame spans the three columns under that row, its height bound to the viewport, and the room lays out Zoom's video and docked chat. In a 1366 × 768 viewport (the browser's content area, not the screen) the compact row, not the frame, starts where mockup 04's stage starts, and the frame, whose top is at about 372 px in `xl` and about 424 px in `lg`, ends on screen (UX-R N1; T9 measures smaller viewports); on a phone or tablet the room covers the viewport under the band (below). A `role="status"` region exists from the first render; with no visible text it is screen-reader only. Nothing spins or autoplays. The states, with their pt-BR text:

1. **Loading.** «Carregando aula…».
2. **List error.** An alert `Panel` and «Tentar novamente», as in the section states.
3. **Id not in the list** (unknown, or ended, since v1 lists no ended classes). «Esta aula não está disponível agora.» and the back link.
4. **`scheduled`.** The badge «Agendada», «Esta aula começa em 16 nov · 18h00.» and a secondary «Verificar de novo» that refetches. While it reads, the same status region says «Verificando…», then the class's text again; a failed read says «Não foi possível verificar a aula agora. Tente de novo em instantes.» and keeps the button (UX-M4, A11Y-L3). Both come only from the read the button starts, and «Verificando…» ends when it settles; a background read, such as on window focus, changes neither (A11Y-R N4). Nothing polls and nothing joins on its own.
5. **`live`, not joined.** The badge «Ao vivo», the primary «Entrar na aula» and the note «A aula abre nesta página, com microfone e câmera desligados.» The status region says «A aula está ao vivo.» to screen readers only (A11Y-H4).
6. **Sent.** The button reads «Entrando…» and stays focusable. A second activation sends nothing.
7. **Refused.**
   - 403: «Você não tem acesso a esta aula. Fale com a equipe OGLAB.» (ESTADO-05). The text names no channel yet: which one (an e-mail, a form) is an open follow-up (UX-L5).
   - 404: state 3.
   - 409: the list is refetched, giving state 4 or 3. If it still says `live` (A9): «A sala da aula ainda não abriu. Tente de novo em instantes.» with «Tentar novamente».
   - 429, only for this account's own limits: «Muitas tentativas de entrar na aula. Aguarde um minuto e tente de novo.»
   - 503 (the global cap included, M6), a network failure, a timeout or an off-contract body: «Não foi possível entrar na aula agora. Tente de novo em instantes.» with «Tentar novamente».
   - 401 ends the session (login spec, criterion 15).
8. **Accepted.** «Conectando à sala da aula…» while the room loads and joins. Nothing claims the student is in the class before the room reports `connected`.
9. **Room failure** (no valid room origin, no `ready` in 15 s, no `waiting` or `connected` in 60 s, `load-failed`, CSP or browser). «Não foi possível abrir a sala da aula neste navegador.» and «Tentar novamente».
10. **Join refused.** `join-failed`: «A sala da aula recusou a entrada. Tente de novo.» with «Tentar novamente» in the alert. `expired` reads like a closed room (UX-M3): «O acesso à sala expirou. Entre de novo.» alone in the alert, and the panel's own primary «Entrar de novo», the same action as state 13's, which sends a new join and keeps focus as it turns into «Entrando…» (UX-R N4).
11. **Waiting (L6).** On `waiting`, Zoom's waiting room shows in the frame and the status region says «Você está na sala de espera. O instrutor vai liberar sua entrada.»
12. **In class.** On `connected`, Zoom's interface fills the room (confirm in both views) and the status region says «Você está na aula.» (CR-L1). `reconnecting` shows «Reconectando…».
13. **Closed.** The frame is removed and the list refetched. While the class is still `live`: «Você saiu da sala da aula.» and «Entrar de novo». Otherwise: «A aula foi encerrada.» The back link stays.

**Client View band (owner, 2026-11-28; A11Y-H1).** On a phone or tablet, while the room is open, a thin band in `oglab-green` sits above Client View, which keeps the rest of the screen. It holds the room's short status in its own `role="status"` and the button «Sair da sala». Its exact texts: «Conectando…» (state 8), «Você está na sala de espera.» (11), «Você está na aula.» (12) and «Reconectando…». The band and the frame form one layer; everything else on the page is `inert` while it is open, so neither focus nor a screen reader reaches what lies under it. «Sair da sala» sends `leave`, removes the frame and gives state 13; it asks no confirmation (UX-L7, observed in criterion 19). When the room ends, by any route, the page's `inert` is released before focus moves to the h2.

### Rules

- **LIVE-06.** Before joining, the chat panel says «O chat da aula abre junto com a sala.» and never shows a fake chat or input. Inside the meeting, the chat follows Zoom's settings, with chat auto-save off until decision 18 (A18).
- **Leaving.** The back link, Back, «Sair» and the band's «Sair da sala» send `leave` and remove the frame, once. `leaveOnPageUnload` covers closing the tab.
- **Leave is best-effort (CR-M3).** The app removes the frame right after it posts `leave`, and the room's document goes with it, so Zoom may never run the room's own `leaveMeeting`. The mechanism that ends the session is the frame's removal: the SDK's `leaveOnPageUnload` and the room's `pagehide` cleanup run as its document unloads. Online spike items 4 and 11 verify both.
- **Focus** follows the design system («Live class page»): the h1 on arrival; the frame once it is accepted, only when focus is still on the panel's button, its h2 or nowhere, and always in Client View (A11Y-L1); `role="alert"` for errors; «Tentar novamente», which goes with its alert, moves focus to the panel's h2 first, while «Entrar de novo» (states 10 `expired` and 13) is the panel's own button and keeps focus as it turns into «Entrando…» (UX-R N4). Focus also goes to the h2 whenever it would drop to `<body>`: when the frame goes, and when the panel's button goes away, as after a 403, 404, 409, 503, a network failure, a body outside the contract, no room origin, «Verificar de novo» finding state 3 or «Entrar de novo» going because the class ended (CR-M1, A11Y-M1). While the frame matches `:focus-visible`, that is after focus entered it from the keyboard and not from a pointer click, its host shows the kit's ring (`has-[iframe:focus-visible]`, UX-R N2): outside its edge on a computer, inside the screen's edge in Client View (A11Y-M2). T9 measures whether each browser matches it; where one does not, the documented fallback is `focus-within`, on a computer only.
- **Secrets.** The mutation function hands the response straight to `client.join` and returns nothing. The signature, the passcode, `tk` and `userEmail` never reach React state, a cache, a URL (the frame's included), the app's storage or a log.
- **Zoom's UI language.** The SDK offers `pt-PT`, not pt-BR (`…/component-view/multi-language/`). The owner accepted pt-PT for validation (2026-11-28); pt-BR overrides through `updateLanguageTranslation` come before production, as a production gate.
- **Bundle.** The app bundle holds no Zoom code. In the offline spike's 6.10.5 build, Component View (`createClient` plus `init`: the SDK chunk plus React 18) is about 3.54 MB raw, 1.03 MB gzip; Client View is 2.18 MB raw (0.64 MB gzip) at once and 15.36 MB raw (4.23 MB gzip) with its lazy chunks. Zoom's assets load from Zoom's servers; `assetPath` self-hosting is a follow-up.
- **Component View limits.** Desktop only; polls are partial, and there is no Q&A, full screen or PiP (`…/web/component-view/supported/`). Phones and tablets use Client View (Q2).
- **Hand raise (A17).** It must stay available with reactions off (setup step 7); the online spike verifies it.
- **Public config (M9).** The app's public names are the Supabase pair and `VITE_LIVE_ROOM_ORIGIN`, the room's only `VITE_APP_ORIGIN` (Decisions, T7); none is a secret. The SDK Client ID reaches the browser only inside the signature.

## Spike, before the code that relies on it

**Offline, no Zoom credentials** (gates the room's code). Run on 2026-11-28 in a scratch package with the spec's pins, Vite 8.4.0 and `@vitejs/plugin-react` 6.3.0. No headless browser was available, so items 2 to 5 and 7 still need a browser (T9).

1. `room/` installs from its lock with no ERESOLVE and no `--legacy-peer-deps`, and lints, typechecks and builds. **Passed in part:** the install gave 36 packages and 0 vulnerabilities with no flags (the SDK's postinstall only prints a notice), `npm ci` from the lock works, `node_modules` takes about 211 to 246 MB, and `vite build` passes. Lint and typecheck wait for the real configuration.
2. The app on 5173 frames the room on 5174 with its `sandbox` and `allow` attributes, over `http://127.0.0.1` (confirm it counts as secure there); a taken port fails instead of moving.
3. The handshake: `ready`, then one `join` accepted; a message from another origin or another window is ignored; nothing reaches the frame's URL.
4. The minimal CSP lets the SDK chunk load and `init` run with no CSP error in the console. Statically, the Component View chunk has no `eval(` or `new Function(`, which suggests `'wasm-unsafe-eval'` may suffice there; rolldown warns of direct eval in two lazy Client View chunks (`lottie.mjs`, `InviteDialog.mjs`), which matters for Client View's CSP.
5. The SDK's storage lands on the room's origin only, the app's origin holds no SDK key, and the room's cleanup removes every `WEB_CLIENT_*` key.
6. `build:room` runs the room guard's scan over `room/dist/`. A manual scan of the spike's `room/dist` found 0 JWT-shaped strings and 0 `sb_secret_`.
7. Client View's `av-config.mjs` bundles its own React 18.3.1 core beside the peer: neither view raises «Invalid hook call».

**Online** (gates the backend's Zoom adapters). It needs the OGLAB Zoom account with the Meeting SDK app, the S2S OAuth app and one test meeting set up as below.

1. A join with `tk` reaches the waiting room, in Component View and in Client View; without `tk`, Zoom answers 3099.
2. `tk` comes from the `join_url` query; the join with `userEmail` = the pseudonymous e-mail is accepted; the POST with `auto_approve: true` returns an approved registrant with `join_url`.
3. The chat docks on the right through `customize`; in a frame narrower than 48rem it opens under the video at full width, and after a resize `updateVideoOptions` gives the video the new size.
4. `leaveOnPageUnload` leaves on tab close and on frame removal, which is how a leave from the app ends the session (`leave` is best-effort, CR-M3), and Client View's leave loads `left.html`, which posts `closed`.
5. With a tampered `userName`, Zoom shows the registrant's name, or not (A13; Q4's premise).
6. The session outlives the signature's `exp`.
7. Hand raise works with reactions off, and the host's request to unmute reaches the student inside the frame.
8. `'wasm-unsafe-eval'` alone is enough, or `'unsafe-eval'` stays, in each view (offline item 4).
9. Whether Client View needs `helper.html`.
10. A second tab with the same `tk` is refused or displaces the first.
11. After leaving, by «Sair», the back link, «Sair da sala» and closing the tab, the room's origin holds no `WEB_CLIENT_TK` and no other SDK key of either spelling (M3), and its IndexedDB, Cache Storage and cookies hold no signature, passcode or `tk` (CR-M4); in development, where app and room share a site, the cookies the app's origin sees are checked too.
12. Which `sandbox` tokens Zoom's flows need, and whether a shared whiteboard needs `frame-src` for `zoom.us/wb/embed` in the room's CSP (L7). The console shows no block from `object-src 'none'` or `form-action 'none'` (CR-L9).
13. Zoom's automatic captions in Portuguese (owner, 2026-11-28): whether they reach Component View (the `caption-message` event, and Zoom's own caption display) and Client View (`isSupportCC`, true by default), and how precise they are on a real class.
14. With `disablePreview: true` and `enableWaitingRoomPreview: false`, Client View goes from the join straight to the waiting room or the class: no preview, permission prompt or other screen waits for the person before `waiting` or `connected` (A11Y-H3, A11Y-R N1). Component View likewise. The case where the host has not started the meeting yet is timed too, with a screen reader on: what Zoom shows and reads, and how long until `waiting`.
15. Under the room's CSP, the room document's `lang` matches the language Zoom shows, in each view: `pt-PT`, or `en` when the language file fails (A11Y-H5) and when it is slowed past Zoom's 3 s timeout (Client View's `onLoad('timeout')`, A11Y-R N5), including what Zoom shows if the file arrives after the timeout.

## Zoom account setup (team steps, no code)

1. **Account.** Pro or higher, with each instructor a licensed user. Registration needs a licensed host (`…/isv/workflows/join-meeting-reg/`).
2. **Owner of the apps (A23).** A stable admin creates and owns both apps, so they survive a person leaving.
3. **Meeting SDK app** in this account (today a General app with the Meeting SDK feature; confirm). Keep its Client ID and Client Secret. Same-account meetings need only the JWT, with no Marketplace review and no OBF (`…/meeting-sdk/auth/`).
4. **Server-to-Server OAuth app** in the same account (Account ID, Client ID, Client Secret). Scopes: `meeting:read:meeting:admin`, `meeting:read:registrant:admin`, `meeting:write:registrant:admin` and `meeting:read:list_registrants:admin`, the last for the ambiguous-POST recovery (meetings OpenAPI). No registrant-status scope. Then activate the app.
5. **Secrets.** The team writes the values only into the backend's local env file, and later into the host's secret store, never into chat, the board, a repository or e-mail. The backend owner names who rotates them and when.
6. **Each class meeting (A8)**, under the instructor's user: one scheduled, non-recurring meeting per class, and a meeting number never reused. Registration required with manual approval, the waiting room on, join before host off, meeting authentication off, a passcode, registrant confirmation and notification e-mails off, joining from several devices off, automatic recording off, and participants muted with video off on entry. The backend checks these settings on every join (backend item 5).
7. **Participant features** (decision 13 is open; principle 2). Turn off renaming, participants unmuting themselves (Q1), participant screen share (host only), reactions (hand raise stays, A17), the join and leave sound, private chat, chat auto-save (A18), participant whiteboard and annotation, local and cloud recording, the feedback survey and the reminder e-mails. Turn on automatic captions (Zoom's "Automated captions") with Portuguese as the meeting's spoken language (owner, 2026-11-28); their reach into the SDK views and their precision are online spike item 13. Confirm each setting, and lock it at account level where Zoom allows.
8. **Pseudonymous domain (A14).** A domain or subdomain OGLAB controls, whose mail no student reads.
9. **After class** (optional follow-up). Cancel the class's registrants.
10. **Minimum versions.** Zoom sets a minimum SDK version every quarter (`…/meeting-sdk/minimum-version/`), so the room's pin is reviewed each quarter.

## Hosting premises (production)

- **Room domain (M1, Q7 at hosting time).** A separate registrable domain is preferred, so the room is another site to the browser. If it is a subdomain of OGLAB's domain instead:
  - the room's origin never enters the API's CORS;
  - the future refresh cookie uses the `__Host-` prefix;
  - the cookie endpoints check `Origin` and `Sec-Fetch-Site`.
- **Headers (M2, T7-L2).** The app's document sends its CSP with `frame-src <room origin>` and `frame-ancestors 'none'`. The room's `index.html` and `left.html` send the room's CSP with `frame-ancestors <app origin>`. Both come from the validated origins.
- **API.** Under the app's origin at `/academy`.
- **Build environment (M8, T7).** The Supabase pair and `VITE_LIVE_ROOM_ORIGIN` go only into the app's build step and env file, `VITE_APP_ORIGIN` only into the room's, and none is exported at job level.

## Acceptance criteria

Criteria 1 to 18 run without Zoom (L1). The app and the room use Vitest, React Testing Library, MSW and `fakeMeetingClient`. The backend uses Jest with injected doubles and clock, a local JWKS from a generated key pair, and an injected `fetch` that stands in for Zoom and Supabase.

1. **Contract.** The six fixtures exist, each with its `headers`. The validator accepts `join.default.json` and a 12-digit `meetingNumber`, and rejects each missing field, each wrong type and a non-digit `meetingNumber`.
2. **Token checks.** Each of these gets 401 with no other call: no token; an expired one; a wrong `iss` or `aud`; another `alg`, including `none` and HS256 with the public key; an unknown `kid`; a tampered signature; `role: anon`; `is_anonymous: true`; no `sub`. A `user_metadata` that claims a role or a name changes nothing. A JWKS timeout gives 503. A `SUPABASE_URL` with a trailing slash gives 503 and logs its name; `http://127.0.0.1:54321` passes in development.
3. **Class and account checks.** With no Zoom call: an unknown class gets 404, a class that is not live gets 409, and an account with no display name gets 403. The list route's `startsAt` carries the class zone's offset and matches the academy v1 fixture's `-03:00` (M10).
4. **Limits and breaker (H1, M6, M7).** Each case is its own test:
   - a second join in flight for one `sub`, and a spent per-minute cap, each get 429 with `Retry-After`;
   - over 10 joins per second or 20 in flight, joins queue and are served within the deadline; a full queue or a wait over 5 s gets 503;
   - an account-level Zoom 429 opens the breaker for its `Retry-After`, given in seconds or as an HTTP date and capped at 60 s, or for 30 s without one; the next join gets 503 with no Zoom call;
   - a per-registrant or per-resource 429 gives that student 503 and leaves the breaker closed;
   - a GET is retried once, and a failed retry opens the breaker; 5 failures within 60 s open it; a POST is never retried;
   - after the open period one probe join closes the breaker on success and reopens it on failure;
   - a call that throws or times out releases its slot and queue place.
5. **Meeting settings.** Each mismatch in backend item 5 gets 503 and logs only the setting's name.
6. **Registration (H1, L8).** Each case is its own test:
   - a first join writes the pending row before the POST, posts the pseudonymous e-mail, the display name and `auto_approve: true`, and completes the row;
   - a later join reads the registrant by id, with no POST and no PUT; `denied` gets 403; a 404 registers again; a fourth POST in one UTC day is never sent and gets 503;
   - a 201 without `join_url` leads to a read by id;
   - after a POST timeout or 5xx, the join posts no more and recovers the id from the listing, over every page at `page_size=300`; with no match it gets 503 and the row stays pending, and the next join lists before it posts;
   - `tk` comes from `join_url`, which is absent from the body, and `userEmail` is the pseudonymous e-mail;
   - a Zoom 4xx, 5xx or timeout gives 503 with no Zoom text, and a stalled JWKS, PostgREST or Zoom call keeps the whole join under the 15 s deadline;
   - every answer has `Cache-Control: no-store` (A21).
7. **Signature.** Decoded with the test secret, the header is HS256 and the payload is exactly `appKey`, `mn`, `role: 0`, `iat` = now − 30, `exp` = `tokenExp` = now + 1920 and `video_webrtc_mode: 1`.
8. **Logs and configuration.** A console spy over every path finds none of the never-logged items. With the configuration missing, the join gives 503 and logs names without values, and `/health` gives 200. An unexpected exception gets the 503 fixture body and logs only its class name. No answer carries `x-powered-by`.
9. **Backend gate.** Coverage is 100%, `npm run pipeline` passes, the bodies and headers match `contracts/live/v1/`, DD-003 is recorded, and the consistency review is done.
10. **Route and bundle (H2).** The route is behind `RequireSession`. `npm run check` runs `build` and `build:room`; after them no app chunk contains `@zoom/meetingsdk`, and the scan passes over `dist/` and `room/dist/`. Before the click there is no join request and no frame.
11. **Join.** Only «Entrar na aula», by mouse or keyboard, joins. A double activation sends one request.
12. **States.** States 1 to 13 and the Client View band show their exact text, «A aula está ao vivo.», «Verificando…» and «Você está na aula.» included. The badge is static, nothing spins, and the status region exists from the first render. The order is «Entrando…» (sent), then «Conectando…» (accepted), then the waiting text on `waiting`, then the class only on `connected`. With fake timers, no `waiting` or `connected` within 60 s of the `join` gives state 9 (M4). Each case where the panel's button goes away leaves focus on the h2 (`toHaveFocus`), and in Client View the page outside the band and the frame is `inert` until the room ends, released before the h2 takes focus.
13. **Handshake (L5, L7, M2).** The app attaches its listener before it sets `src`, ignores messages from another origin or window and of unknown type, and posts `join` once. Every post on both sides uses the exact peer origin, never `*`. No `ready` within 15 s drops the payload unsent and gives state 9; a `ready` after the `join` counts as `closed` and sends nothing. The room ignores a `join` from another origin or source, a malformed one and a second one, and `left.html` posts `closed`. The frame's `src` has no query or fragment, and the frame has its title, an `allow` with camera, microphone, display-capture, autoplay and fullscreen, and a `sandbox` with no `allow-top-navigation` token.
14. **Join data (M3).** The room's SDK double gets `password` (or `passWord`) = `passcode`, `tk` = `registrantToken` and `userEmail` unchanged, and the room removes every `WEB_CLIENT_*` key from both storages before `init` and after leaving. After a join, the signature, passcode and `tk` are absent from the query and mutation caches, the router's locations, the frame's `src`, the app origin's storage, `document.cookie` and `console.*`; after leaving, the room origin's storage holds none of them either (base64 decoded).
15. **View choice.** With `matchMedia` mocked, a coarse pointer without hover picks `client`, anything else `component`.
16. **Leaving.** The back link, Back and «Sair» each send `leave` and remove the frame once, and focus moves to the new h1. «Sair da sala» does the same and leaves focus on the h2 «Sala da aula», in state 13.
17. **Accessibility.** WCAG 2.2 AA for our parts: keyboard order, visible focus, 320 px reflow, and no state by colour alone. Zoom's interface is checked in criterion 19.
18. **Public config (T7, L4, M9).** Each case is its own test, in `publicEnv.test.ts` for `VITE_LIVE_ROOM_ORIGIN` and in the room guard's test for `VITE_APP_ORIGIN`; the app's other rows pass unchanged:
   - an `https` origin on a non-loopback host passes in a build, and `http://127.0.0.1:5174` and `http://[::1]:5174` pass in serve;
   - `http` in a build fails;
   - a non-loopback host in serve fails, over `http` or `https`;
   - a loopback host in a build fails;
   - a path, a trailing slash, a query or a hash fails;
   - credentials fail;
   - another scheme fails;
   - an empty value counts as absent, and the build passes;
   - no failure message holds the value;
   - the plugin hook accepts the name when it is set through `vi.stubEnv`;
   - the room guard fails on every other `VITE_` name, the app's three included, and its scan fails on a JWT-shaped string and on `sb_secret_` in a written file (T7-M3);
   - `readLiveRoomOrigin` and `readAppOrigin` return `null` for an absent value in a build, an invalid one and one equal to the page's own origin, and with `null` the app sends no join, renders no frame and shows state 9;
   - both Vite configs set `strictPort`.
19. **Manual end-to-end, once.** It uses a test meeting of the OGLAB account, the real backend and the local Supabase with its ES256 key, through the dev proxy. A test student with a display name signs in, opens the class and clicks. They wait in the waiting room and are admitted. On a computer they see video and chat side by side; on a phone, Client View full screen. Renaming, sharing and reacting are blocked, and hand raise works. Leaving and rejoining reuses the registrant. It repeats online spike checks 1, 4, 5, 10, 11 and 13 to 15. A registration made on Zoom's page stays pending, and no Zoom e-mail carries a join link. The app's origin never holds `tk` or the signature, and the room's origin holds neither after leaving (M3), in its storages, IndexedDB, Cache Storage or cookies (CR-M4). Zoom's participant report lists the opaque id. It notes whether test students leave the room by accident through «Sair da sala», which asks no confirmation (UX-L7). Each result is recorded in the PR, with the browser and screen reader measurements below (A11Y), which the browser checks of T9 run first wherever no Zoom meeting is needed (`?meeting=` plays the room's statuses):
    1. Keyboard only, at 1366 × 768 in Chrome and Firefox: the Tab order on the page (back link, «Entrar na aula»), focus inside the frame after the click, and Tab through Zoom's controls and back out to the page.
    2. The focus ring on every stop of ours, and on the room's host while focus is inside it: outside its edge on a computer, inside the screen's edge in Client View.
    3. NVDA with Firefox and with Chrome on Windows: the status region announces «Entrando…» (the join sent with Enter), «Conectando à sala da aula…», the waiting text and «Você está na aula.», in that order and once each; state 5 reads «A aula está ao vivo.».
    4. Every way out of the room or of the panel's button (a final status, «Sair da sala», a refusal, state 3) leaves focus on «Sala da aula», which the screen reader reads; focus never lands on `<body>`.
    5. VoiceOver on iOS Safari and TalkBack on Android Chrome, in Client View: swiping reaches only the band and Zoom's UI, the band's status is announced as it changes, and «Sair da sala» works with a double tap.
    6. Zoom's UI is read in its own language (pt-PT, or English after a fallback), as the room document's `lang` says.
    7. Reflow at 320 CSS px and zoom at 200% and 400% on a computer: our page reflows with no horizontal scroll, the room keeps a usable height, and the band keeps its status and button on screen.
    8. At 1366 × 768, in the browser's real viewport there, the room starts where mockup 04's stage starts and its bottom edge stays on screen; in a frame narrower than 48rem the chat sits under the video.
    9. With `prefers-reduced-motion: reduce`, nothing of ours moves; anything of Zoom's that still moves is noted.
    10. Windows contrast themes (forced colours): the panels, the band, the buttons and the focus ring stay visible.
    11. Text spacing (WCAG 1.4.12) on our parts, and the frame's title «Sala da aula ao vivo» announced on entering the frame.
20. **UI and UX audit (A25).** After implementation, a ui-ux-specialist audits the page in its states at 320 px, tablet and desktop width. Each finding is fixed or recorded before the PR.

## Security notes and limits

- **Meeting number and passcode** reach the room (Zoom's model), so any signed-in student can read them. The controls are manual approval at the meeting, so registrations on Zoom's page stay pending, and the waiting room.
- **`tk`.** A registrant's join URL "can be used once concurrently" (`…/isv/workflows/join-meeting-reg/`), so a shared `tk` cannot seat two people at once. The SDK keeps it in the room origin's `sessionStorage` during the session, and the room clears it on leaving and before each `init` (M3).
- **Signature.** Role 0, one meeting, about 32 min. Whoever holds it with the passcode and `tk` joins as that student, so it is never logged or stored.
- **Display name.** Safe only if Zoom imposes the registrant's name (Q4 decision, A13).
- **Isolation.** Zoom's code runs only on the room's origin: it cannot read the app's memory, storage or token, and the app's CSP names no Zoom origin. The room's exposure is one class's join payload. Zoom-hosted assets remain a supply-chain dependency, held at the pinned version by `patchJsMedia: false`.
- **No revocation mid-class** (decision 5).
- **LGPD (A14).** Zoom gets the display name and an opaque e-mail, plus what the student does in the room: video, voice, chat and network data. Zoom's participant report shows the opaque ids; matching them to students needs the registrant store. Legal counsel judges this, not us (Q6).
- **Production** waits for the login spec's release gate, Q6, Q7, setup steps 5 to 8, the hosting premises, the plan that Q5 sets and Zoom's UI in pt-BR (the owner accepted pt-PT for validation only, 2026-11-28).

## Out of scope

- **Content and recording.** Materials (§2, decision 12) and recording (AOV-06, decision 14).
- **Attendance on the platform.** Zoom's participant report is to be confirmed, not built. It needs Pro and `report:read:list_meeting_participants:admin` (confirm).
- **Interaction.** Our own chat, polls and Q&A, and reminders (decision 13).
- **Access.** Removing a student who loses permission mid-class (decision 5), and roles.
- **Other screens.** The Eventos calendar, an admin screen for classes and display names.
- **Follow-ups.** Cancelling registrants after class, `assetPath` self-hosting, pt-BR string overrides (a production gate, not optional), and the contact channel the 403 text should name (UX-L5).

## Open questions

For the owner, through the Tech Lead. Q5 and Q6 stay open and deferred; Q7 is asked at hosting time, not now.

- **Q5.** `!Dinheiro` «oglab: Quantos alunos, no máximo, entram numa mesma aula ao vivo?» (pergunta de fato; os limites dos planos estão a confirmar no site do Zoom)
  - **Até 100.** Por quê: o plano Pro cobre. Contra: o 101º aluno fica de fora.
  - **De 101 a 300.** Por quê: o plano Business cobre. Contra: a licença é mais cara e tem mínimo de licenças.
  - **Mais de 300.** Por quê: o complemento Large Meetings cobre. Contra: custo mensal a mais por licença de host.
- **Q6.** `!Dados` «oglab: O jurídico já aprovou que o Zoom receba o nome de exibição de cada aluno e o que ele faz na aula (vídeo, voz e chat)? O e-mail do aluno não vai ao Zoom; vai um código no lugar.» (pergunta de fato)
  - **Sim, aprovou.** Por quê: libera a produção. Contra: o parecer e o aviso aos alunos precisam ficar registrados.
  - **Ainda não; vou levar ao jurídico.** Por quê: a decisão é do jurídico. Contra: até a resposta, o MVP é construído e testado só com contas de teste.
- **Q7 (at hosting time, M1).** `!Segurança` «oglab: Em produção, a sala da aula ao vivo fica num domínio próprio ou num subdomínio do domínio do OGLAB?»
  - **Domínio próprio (Recomendado).** Por quê: o navegador trata a sala como outro site, e nenhum cookie do OGLAB chega a ela. Contra: mais um domínio para registrar, renovar e configurar.
  - **Subdomínio do OGLAB.** Por quê: nenhum domínio novo. Contra: a hospedagem passa a depender das três premissas de subdomínio (CORS, cookie `__Host-` e checagem de origem).

Technical, for the Tech Lead and the backend owner:

- **T3.** Whether to reuse the S2S token until `expires_in`, a cache decision under `AGENTS.md`.
- **Closed.** T1 (Gate 0), T2 (catalogue), T4 (now the spike), T6 (pseudonymous e-mail) and T7 (the owner's decision of 2026-11-28, Decisions).
- **T5.** Criterion 19 and the dev wiring depend on `fe-dev-supabase` and the ES256 key in be-local-seed.
- **T8 (H2).** `room/` has its own `node_modules`, so the worktree script and the CI need `npm --prefix room ci` and the room's own dependency volume; the root `check` already runs the room's install, lint, typecheck, tests and build.
- **Login spec (T7, L4, T7-L1).** Its criterion 19 holds, since `authConfig.ts` stays the only reader. Its «exactly two» decision is amended by a new dated entry in `docs/decisions.md` at batch close, not by editing `auth-login.md`, which is deleted at its batch close.
- **T9 (open).** How to run the browser checks (offline spike items 2 to 5 and 7, and criterion 19's browser and screen reader measurements 1 to 4 and 6 to 11 with `?meeting=`) without a local browser: this machine has no headless browser. The Tech Lead decides the method.
