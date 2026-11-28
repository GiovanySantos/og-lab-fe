# Live class with embedded Zoom (MVP)

- Date: 2026-11-28. Delivery branch `feat/academia-og`; work branch `fe/live-zoom`, from 0b6bb08 (login integrated). Backend: a local `og-lab-be` branch from `feat/local-supabase-seed`, which has `supabase/` (A9). Nothing is pushed without the repository owner's agreement.
- Sources: requirements v0.9 (`requisitos-academia-og-v0.9.md`), namely §3 item 4, AOV-04a to AOV-06, LIVE-01 to LIVE-08, ACESSO-01, ACESSO-05 and ACESSO-07, criterion 10, and open decisions 5, 12 to 14 and 16 to 19. Also the [decision log](../decisions.md), the [design system](../design-system.md) and the [login spec](auth-login.md) with its release gate.
- Review: the independent review of 2026-11-28 (0 Blocker, 4 High, 12 Medium, 9 Low) is applied here; its ids (A1 to A25) mark what it changed. The code gets its own independent review, since it covers auth, a third-party integration and secrets.
- Zoom facts come from the official docs and the meetings OpenAPI, read 2026-11-28 and cited by path under `developers.zoom.us/docs/`, and from a static reading of the 6.10.5 bundle (never run). **(confirm)** marks a fact still unverified; the spike checks it before the code that relies on it.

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
- **2026-11-28, Tech Lead, after the review.**
  - **Gate 0: the room (A1, A5).** Route (a), overriding the SDK's peers to React 19, is dropped: the 6.10.5 bundle uses React 18 internals (`__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED`), `findDOMNode` (removed in React 19) and the old `react.element` symbol. Route (c), waiting for Zoom, is dropped. Route (b) is the design: a room document on its own origin, built as its own package (Frontend, The room). `--legacy-peer-deps` stays rejected.
  - **Catalogue (A9, T2 adopted).** The backend is the single status source for the list and the join, over a Supabase table read only with the service role.
  - **Pseudonymous registration (A14, T6 adopted).** Zoom gets the display name and an opaque e-mail, never the student's e-mail.
  - **Registrants (A6).** The backend registers with `auto_approve: true` on meetings whose `approval_type` is 1 (manual), so registrations made on Zoom's own page stay pending.
  - **In-memory state, an explicit decision under og-lab-be `AGENTS.md`'s caching rule (A3).** The join limiter and the Zoom circuit breaker keep counters and timestamps in process memory: never Zoom data or tokens, lost on restart, and correct for one process. More instances multiply the caps; a shared store is a later decision.
  - **JWKS cache, the same kind of decision (A10).** The verifier keeps `jose`'s in-memory key set (`createRemoteJWKSet`) with explicit options: a 3 s fetch timeout, a 30 s cooldown and a 10 min maximum age.
  - **`jose` version (A10).** The implementation picks `jose` 6 with an ESM Jest configuration, or an exact 5.x pin on today's CommonJS Jest. Either way it is recorded as DD-003 in `docs/dependency-decisions.md` (DD-002 is taken on `feat/local-supabase-seed`).
- **Spec defaults (open to the reviewer).** The page reads the class from `GET /academy/live-classes`, which the backend now serves. Zoom's chat sits in the right column on a computer. The app's join request times out after 20 s, above the backend's 15 s deadline. The SDK pin is exact.

## Contract (`contracts/live/v1/`, committed before either side's code)

The academy v1 conventions apply (decision log, 2026-11-26): one fixture per response and scenario holding `endpoint`, `status` and `body`, camelCase fields, and fictitious data. Error bodies are `{ "error": string }` and are never shown to the person. The request is `POST /academy/live-classes/{id}/join`, with `Authorization: Bearer <Supabase access token>` and no body. Every answer carries `Cache-Control: no-store`.

| Fixture | Status | Body |
|---|---|---|
| `join.default.json` | 200 | `{ "join": { meetingNumber, passcode, signature, userName, registrantToken } }`. All are non-empty strings. `meetingNumber` holds digits only, 9 or more: Zoom ids are int64 and can pass 10 digits, so it is never parsed to a number (A21). `signature` is an invalid JWT-shaped fake whose payload names a fictitious Client ID (A21). |
| `join.forbidden.json` | 403 | The token is valid, but the account cannot join: it has no display name (Q4), or its Zoom registrant is `denied`. |
| `join.not-found.json` | 404 | Unknown class id. |
| `join.not-live.json` | 409 | The class is not `live`. |
| `join.rate-limited.json` | 429 | A join is in flight for this account, its per-minute cap is spent, or the global cap is reached. It carries `Retry-After` (A3). |
| `join.unavailable.json` | 503 | Zoom, the JWKS, the catalogue, the configuration, a meeting setting, an open breaker or an unexpected error. |

- **401.** A 401 reuses `contracts/auth/v1/unauthorized.json`.
- **No e-mail.** The SDK gets no e-mail. If the online spike shows Zoom needs one with `tk`, the pseudonymous e-mail joins the contract by a contract change.
- **Mapping.** The app passes the body to the room unchanged (Frontend, The room). The room maps `registrantToken` to `tk` and `passcode` to `password` in Component View or `passWord` in Client View, and nothing else. Zoom's `join_url` never enters the contract.
- **Validation and drift.** An off-contract body becomes the app's error state. The backend keeps a byte-identical copy of the folder, which the Tech Lead checks with `cmp` at integration. The backend's route test compares keys, types, statuses and headers with the fixtures.
- **Fixture imports.** Only tests and mocks import the fixtures, because the login spec's build scan (criterion 18) fails on JWT-shaped strings. No room source imports them either.

## Backend (`og-lab-be`)

The backend follows its `AGENTS.md` and `.github/instructions/`: routes, domain, repositories and clients, each port declared by its consumer, explicit injection wired in `src/index.ts`, 100% coverage, the dependency ledger, and `npm run pipeline` green before handover. `AGENTS.md` says to push by default, but here the repository owner's rule wins (decision log, 2026-11-26).

1. **Who calls (A4, A10).** Supabase Auth is the backend's authentication (owner, 2026-11-28, after his talk with the backend owner). The `AccessTokenVerifier` port has a `SupabaseJwtVerifier` adapter on `jose`, implementing items 3 and 4 of the login spec's release gate. It verifies against `<SUPABASE_URL>/auth/v1/.well-known/jwks.json` with `algorithms: ['ES256']`, and checks `iss = <SUPABASE_URL>/auth/v1`, `aud = authenticated` and `exp`. A `role` other than `authenticated` or an `is_anonymous` other than `false` gets 401 before any other call. Authorization uses `sub` only. The display name comes from `app_metadata.display_name`, which only the service role writes (Q4; the name is a premise). `email` and `user_metadata` are never read.
   - Error mapping: a JWKS timeout or fetch failure gives 503; claim, `alg`, `kid` and signature errors give 401.
   - `SUPABASE_URL` is validated at boot: an origin with no path and no trailing slash, `https` except `http://127.0.0.1` in development. Otherwise the server still boots and the join gives 503.
2. **Limits (A3).** After the token check and before any other call: one join in flight per `sub`, at most 5 per minute per `sub`, and at most 20 in flight overall. Over any of them the answer is 429 with `Retry-After` in seconds.
3. **Use case `joinLiveClass(classId, student)`.** `LiveClassCatalog.findById` gives 404 when the class is absent and 409 when it is not `live`. A missing or blank display name gives 403. Then `MeetingGate.check` returns the passcode, `MeetingRegistrar.ensureRegistered` returns the registrant token, and `JoinSigner.sign` returns the signature.
4. **`SupabaseLiveClassCatalog` (A9, A23).** It reads a table holding id, title, start, planned end and meeting number, with the service role only. Status comes from the clock: `scheduled` before the start, `live` until the planned end, ended after it and not listed. The same adapter, behind the same verifier, serves `GET /academy/live-classes` under the academy v1 contract, unchanged. The meeting number comes only from this table, never from the client.
5. **`ZoomMeetingGate` (A8).** On every join it reads `GET /meetings/{id}`. It takes the passcode from `password`, so OGLAB stores none. It checks `type` 2 (scheduled, not recurring), `settings.approval_type` 1, `waiting_room` true, `meeting_authentication` false and `registrants_confirmation_email` false. Any mismatch fails closed with 503 and logs only the setting's name.
6. **`ZoomRegistrar` (A6, A14).**
   - A registrant store, a Supabase table keyed by (class id, `sub`) and used with the service role only, keeps the `registrant_id`.
   - First join: `POST /meetings/{id}/registrants` with the pseudonymous `email`, `first_name` = the display name and `auto_approve: true`. It stores the returned `registrant_id`.
   - Later joins: `GET /meetings/{id}/registrants/{registrantId}`. `approved` continues, `denied` gives 403, and any other status gives 503, logging the status only.
   - `tk` is read from the `join_url` query (confirm). There is no `PUT …/registrants/status`, so neither its 10-per-day cap nor its scope applies. The store keeps clear of the cap of 3 registrations per day per registrant and meeting (`…/api/rate-limits/`).
   - E-mail comparisons are case-insensitive. If a listing remains (recovery when the store has no id but Zoom has the e-mail), it follows `next_page_token` to the end.
   - The pseudonymous e-mail is 32 hex characters of HMAC-SHA256 of `sub` under `ZOOM_REGISTRANT_ID_KEY`, at `ZOOM_REGISTRANT_EMAIL_DOMAIN`, a domain OGLAB controls. Zoom's ISV guide uses this secondary-id format (`…/isv/workflows/join-meeting-reg/`).
7. **`ZoomApiClient` (A3, A24).** It uses Server-to-Server OAuth and plain `fetch`, a 4 s timeout per call, and one `AbortSignal` deadline under 15 s for the whole join. Only GETs are retried, once, on a timeout or 5xx inside the deadline; a POST never is. A Zoom 429 or 5xx opens a circuit breaker for `Retry-After` seconds, or 30 s without it; while it is open, joins get 503 with no Zoom call.
8. **`ZoomSdkSigner` (A7).** HS256 with the Meeting SDK Client Secret. The payload holds `appKey` (the SDK Client ID), `mn`, `role: 0` (never 1), `iat` = now − 30 s, `exp` = `tokenExp` = now + 1800 + 120 s, and `video_webrtc_mode: 1` (WebRTC video). So `exp − iat` is 1950 s, above Zoom's 1800 s minimum (`…/meeting-sdk/auth/`).
9. **Failures (A11).** Every failure in items 5 to 8, a catalogue or JWKS failure, or a missing configuration gives 503 with the fixture's text, never Zoom's. A terminal four-argument Express error handler answers the 503 fixture body and logs only the error's class name. Adapter errors carry fixed text and a status code, never Zoom bodies or URLs. `x-powered-by` is off. A missing variable is logged by name only, and `/health` stays 200.

- **Environment.** Server-side only: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (name to align, A9), `ZOOM_SDK_CLIENT_ID`, `ZOOM_SDK_CLIENT_SECRET`, `ZOOM_S2S_ACCOUNT_ID`, `ZOOM_S2S_CLIENT_ID`, `ZOOM_S2S_CLIENT_SECRET`, `ZOOM_REGISTRANT_ID_KEY` and `ZOOM_REGISTRANT_EMAIL_DOMAIN`. The README's env list names them, with no values.
- **Logs.** The request log line stays `method originalUrl status ms`, and the path holds only the class id. Tokens, the signature, `tk`, the passcode, e-mails, pseudonymous e-mails, display names, registrant ids, Zoom bodies and URLs, and secrets are never logged.
- **S2S token.** It is fetched again for each join (T3); the global cap bounds the burst at class start.
- **Dependencies.** `jose` is the only new runtime dependency (DD-003). The server uses no Zoom package. The Supabase tables are read through PostgREST with plain `fetch`, unless the backend owner's Supabase client lands first.
- **Consistency review (A15).** The `AGENTS.md` review updates `software-architecture.instructions.md` lines 25, 30 and 37 on `main` (26, 31 and 38 on `feat/local-supabase-seed`): they say no feature layer, client or Supabase integration exists yet.

**Premises for the backend owner** (none blocks the spec):

- Confirm that `origin/feat/server-logging-dev-watch` is abandoned: its own-JWT, scrypt and username design is superseded by Supabase Auth (A4). Align names and layout with whatever survives of it.
- The two tables (catalogue and registrant store), their migrations under `supabase/` and the service-role key (A9).
- `app_metadata.display_name` as the Q4 field, set by the team through the Supabase dashboard or admin API; no screen in this MVP.
- The local Supabase signs with an asymmetric ES256 key (`signing_keys_path` in `supabase/config.toml`). That is a later change to be-local-seed's configuration, listed here as a prerequisite and not made here (A12).
- Hosting: the API under the app's origin at `/academy`, and a dedicated subdomain for the room (Frontend, The room).

## Frontend

### The room (A1, A2, A5, A16)

- **Package.** `room/` in this repository has its own `package.json` and lockfile, with exact pins: `react` and `react-dom` 18.3.1, `redux` 4.2.1, `react-redux` 8.1.3, `redux-thunk` 2.4.2, `lodash` (exact, at or above 4.18.1) and `@zoom/meetingsdk` 6.10.5. It has its own Vite build and Vitest, and no Tailwind, `auth-js` or OGLAB API client. The lockfile owner the briefing names creates its lock. The app's `package.json` never gains the SDK.
- **Origin.** In development the room's Vite server runs on `127.0.0.1:5174`, beside the app on 5173. In production it needs a dedicated subdomain, a hosting premise. The app reads the room's origin from one new public build variable, `VITE_LIVE_ROOM_ORIGIN` (an origin, `https` in builds; T7); the room reads the app's origin from its own `VITE_APP_ORIGIN`.
- **Frame.** `<iframe src="<room origin>/" allow="camera; microphone; display-capture" title="Sala da aula ao vivo" referrerpolicy="no-referrer">`, per Zoom's blog post on the Meeting SDK in an iFrame. Nothing goes in its URL.
- **Handshake.** The room posts `ready` to `window.parent` with `targetOrigin` = the app's origin. The app accepts a message only when `event.origin` is the room's origin and `event.source` is the frame's `contentWindow`. It then posts `join` once, with `{ view, ...join }` and `targetOrigin` = the room's origin, and drops its reference to the payload. The room accepts `join` and `leave` only when `event.origin` is the app's origin and `event.source` is `window.parent`, and only the first `join`. The room answers with `status` messages carrying a value and no data: `connecting`, `waiting`, `connected`, `reconnecting`, `closed`, `load-failed`, `join-failed` or `expired`. No `ready` within 15 s is state 9.
- **Isolation.** The room never receives the Supabase token or any OGLAB data beyond the join payload, and the app never loads Zoom's code.
- **Views (Q2, A22).** At the click, the app picks `client` when `matchMedia('(hover: none) and (pointer: coarse)')` matches, which covers phones and tablets (iPadOS included), and `component` otherwise. `component` imports `@zoom/meetingsdk/embedded` with the chat docked on the right through `customize` (confirm); `client` imports `@zoom/meetingsdk` (Client View, full screen in the room document). Both are dynamic imports.
- **SDK options (A7, A20).** `patchJsMedia: false` keeps Zoom's assets at the pinned version, and `leaveOnPageUnload: true` leaves on tab close and on frame removal. Zoom's error 3705 (signature expired) becomes the `expired` status, 3099 (registration required) `join-failed` (`…/meeting-sdk/web/error-codes/`). Client View's `helper.html`: confirm.
- **CSP (A2).** The room's document starts from Zoom's documented policy (`…/meeting-sdk/web/browser-support/#content-security-policy-header`) plus `frame-ancestors <app origin>`, confined to the room. The spike tests whether `'wasm-unsafe-eval'` can replace `'unsafe-eval'`. The app's CSP adds only `frame-src <room origin>`, with no Zoom origin. In development both are set through each package's Vite `server.headers`, plus the room's HMR socket. COOP and COEP are not needed with WebRTC (`…/meeting-sdk/web/sharedarraybuffer/`).
- **Storage (A12).** The bundle uses `localStorage` and `sessionStorage`. That storage stays on the room's origin, and checks decode the SDK's base64 values before looking for secrets.

### App files

- `src/features/live/`: `LiveClassPage.tsx` and `liveContract.ts`, each with its test. `useJoinLiveClass.ts` is a mutation that is never retried, because a retry registers again, with `networkMode: 'always'` (A19) and `gcTime: 0`.
- `src/features/live/`, the meeting client: `meetingClient.ts` is the `MeetingClient` port (`join`, `leave`, `onStatus`, `dispose`). `roomMeetingClient.ts` owns the frame and the handshake, and is the only module that knows the room's origin. `fakeMeetingClient.ts` serves tests and dev.
- `src/lib/http.ts`: `postJson(path, parse, signal, timeoutMs)`, with the Bearer, 401 and origin rules of `getJson` (A24).
- `src/app/routes.tsx`: the lazy route `academia/aula-ao-vivo/:id`. `src/components/PageHeader.tsx`: an optional back link.
- `LiveClassCard.tsx` (`liveClassViews`, today «Em breve»): «Entrar na live» (`live`) and «Ver detalhes» (`scheduled`) become links to the page, keeping their validated labels.
- `src/mocks/liveHandlers.ts`: `?liveJoin=default|forbidden|not-found|not-live|rate-limited|unavailable`, plus `?meeting=default|load-fail|join-fail|expired|closed` for the fake client.
- **Dev wiring (A12).** In the real-backend dev mode (`fe-dev-supabase`), `vite.config.ts` proxies `/academy` to the backend's port (3000 by default), and `src/mocks/browser.ts` lets `/academy/*` bypass MSW. `fe-dev-supabase` also edits `browser.ts`, so this lands after it.
- `config/publicEnv.ts` and its test: allow `VITE_LIVE_ROOM_ORIGIN` (T7).
- Root `package.json`: a `build:room` script that builds `room/` and runs the login spec's built-file scan over `room/dist/` (A22). Also `README.md` (running both dev servers) and `docs/design-system.md` (the room panel).

### Room files (`room/`)

`package.json`, `package-lock.json`, `vite.config.ts` (headers and the scan), `index.html`, `src/handshake.ts` (origin and source checks, one `join`), and `src/zoomRoom.ts`, the only importer of the SDK. Each source file has a Vitest test with the SDK mocked. The room shows no OGLAB text of its own; the app renders every state.

### Page

From the top: the back link «← Voltar à Academia OG» (LIVE-08); the h1, a `PageTitle` with the class title; and the subtitle «Aula ao vivo · 12 nov · 19h00». Below them, as in mockup 04, the panel «Sala da aula» (h2) holds the static badge, with «Chat da aula» (h2) on the right. Once the room is accepted, on a computer the frame spans both columns and the room lays out Zoom's video and docked chat; on a phone or tablet it covers the viewport. A `role="status"` region exists from the first render. Nothing spins or autoplays. The states, with their pt-BR text:

1. **Loading.** «Carregando aula…».
2. **List error.** An alert `Panel` and «Tentar novamente», as in the section states.
3. **Id not in the list** (unknown, or ended, since v1 lists no ended classes). «Esta aula não está disponível agora.» and the back link.
4. **`scheduled`.** The badge «Agendada», «Esta aula começa em 16 nov · 18h00.» and a secondary «Verificar de novo» that refetches. Nothing polls and nothing joins on its own.
5. **`live`, not joined.** The badge «Ao vivo», the primary «Entrar na aula» and the note «A aula abre nesta página, com microfone e câmera desligados.»
6. **Sent.** The button reads «Entrando…» and stays focusable. A second activation sends nothing.
7. **Refused.**
   - 403: «Você não tem acesso a esta aula. Fale com a equipe OGLAB.» (ESTADO-05).
   - 404: state 3.
   - 409: the list is refetched, giving state 4 or 3. If it still says `live` (A9): «A sala da aula ainda não abriu. Tente de novo em instantes.» with «Tentar novamente».
   - 429: «Muitas tentativas de entrar na aula. Aguarde um minuto e tente de novo.»
   - 503, a network failure, a timeout or an off-contract body: «Não foi possível entrar na aula agora. Tente de novo em instantes.» with «Tentar novamente».
   - 401 ends the session (login spec, criterion 15).
8. **Accepted.** «Conectando à sala da aula…» while the room loads and joins. Nothing claims the student is in the class before the room reports `connected`.
9. **Room failure** (no `ready`, `load-failed`, CSP or browser). «Não foi possível abrir a sala da aula neste navegador.» and «Tentar novamente».
10. **Join refused.** `join-failed`: «A sala da aula recusou a entrada. Tente de novo.» `expired`: «O acesso à sala expirou. Entre de novo.» with «Entrar de novo», which sends a new join.
11. **In class.** Zoom's interface fills the room, and Zoom's waiting room shows until the instructor admits the student (confirm in both views). `reconnecting` shows «Reconectando…».
12. **Closed.** The frame is removed and the list refetched. While the class is still `live`: «Você saiu da sala da aula.» and «Entrar de novo». Otherwise: «A aula foi encerrada.» The back link stays.

### Rules

- **LIVE-06.** Before joining, the chat panel says «O chat da aula abre junto com a sala.» and never shows a fake chat or input. Inside the meeting, the chat follows Zoom's settings, with chat auto-save off until decision 18 (A18).
- **Leaving.** The back link, Back and «Sair» send `leave` and remove the frame, once. `leaveOnPageUnload` covers closing the tab.
- **Focus** follows the design system: the h1 on arrival, the frame once it is accepted, `role="alert"` for errors, and «Tentar novamente» moves focus to the panel's h2.
- **Secrets.** The mutation function hands the response straight to `client.join` and returns nothing. The signature, the passcode and `tk` never reach React state, a cache, a URL (the frame's included), storage or a log.
- **Zoom's UI language.** The SDK offers `pt-PT`, not pt-BR (`…/component-view/multi-language/`); pt-BR overrides through `updateLanguageTranslation` are a follow-up.
- **Bundle.** The app bundle holds no Zoom code. The room's Component View chunk is about 3.7 MB in 6.10.5, and its assets load from Zoom's servers; `assetPath` self-hosting is a follow-up.
- **Component View limits.** Desktop only; polls are partial, and there is no Q&A, full screen or PiP (`…/web/component-view/supported/`). Phones and tablets use Client View (Q2).
- **Hand raise (A17).** It must stay available with reactions off (setup step 7); the online spike verifies it.
- **Public config.** The only new `VITE_` name is `VITE_LIVE_ROOM_ORIGIN`, which is not a secret. The SDK Client ID reaches the browser only inside the signature.

## Spike, before the code that relies on it

**Offline, no Zoom credentials** (gates the room's code):

1. `room/` installs from its lock with no ERESOLVE and no `--legacy-peer-deps`, and builds.
2. The app on 5173 frames the room on 5174 with the `allow` attribute, over `http://127.0.0.1` (confirm it counts as secure there).
3. The handshake: `ready`, then one `join` accepted; a message from another origin or another window is ignored; nothing reaches the frame's URL.
4. The minimal CSP lets the SDK chunk load and `init` run with no CSP error in the console.
5. The SDK's storage lands on the room's origin only, and the app's origin holds no SDK key.
6. `build:room` runs the built-file scan over `room/dist/`.

**Online** (gates the backend's Zoom adapters). It needs the OGLAB Zoom account with the Meeting SDK app, the S2S OAuth app and one test meeting set up as below.

1. A join with `tk` reaches the waiting room, in Component View and in Client View; without `tk`, Zoom answers 3099.
2. `tk` comes from the `join_url` query, and the SDK needs no e-mail with it.
3. The chat docks on the right through `customize`.
4. `leaveOnPageUnload` leaves on tab close and on frame removal.
5. With a tampered `userName`, Zoom shows the registrant's name, or not (A13; Q4's premise).
6. The session outlives the signature's `exp`.
7. Hand raise works with reactions off, and the host's request to unmute reaches the student inside the frame.
8. `'wasm-unsafe-eval'` alone is enough, or `'unsafe-eval'` stays.
9. Whether Client View needs `helper.html`.
10. A second tab with the same `tk` is refused or displaces the first.

## Zoom account setup (team steps, no code)

1. **Account.** Pro or higher, with each instructor a licensed user. Registration needs a licensed host (`…/isv/workflows/join-meeting-reg/`).
2. **Owner of the apps (A23).** A stable admin creates and owns both apps, so they survive a person leaving.
3. **Meeting SDK app** in this account (today a General app with the Meeting SDK feature; confirm). Keep its Client ID and Client Secret. Same-account meetings need only the JWT, with no Marketplace review and no OBF (`…/meeting-sdk/auth/`).
4. **Server-to-Server OAuth app** in the same account (Account ID, Client ID, Client Secret). Scopes: `meeting:read:meeting:admin`, `meeting:read:registrant:admin` and `meeting:write:registrant:admin`, plus `meeting:read:list_registrants:admin` only if a listing remains (meetings OpenAPI). No registrant-status scope. Then activate the app.
5. **Secrets.** The team writes the values only into the backend's local env file, and later into the host's secret store, never into chat, the board, a repository or e-mail. The backend owner names who rotates them and when.
6. **Each class meeting (A8)**, under the instructor's user: one scheduled, non-recurring meeting per class, and a meeting number never reused. Registration required with manual approval, the waiting room on, join before host off, meeting authentication off, a passcode, registrant confirmation and notification e-mails off, and participants muted with video off on entry. The backend checks the type, the approval, the waiting room, meeting authentication and the confirmation e-mail on every join (backend item 5).
7. **Participant features** (decision 13 is open; principle 2). Turn off renaming, participants unmuting themselves (Q1), participant screen share (host only), reactions (hand raise stays, A17), the join and leave sound, private chat, chat auto-save (A18), participant whiteboard and annotation, local and cloud recording, the feedback survey and the reminder e-mails. Confirm each setting, and lock it at account level where Zoom allows.
8. **Pseudonymous domain (A14).** A domain or subdomain OGLAB controls, whose mail no student reads.
9. **After class** (optional follow-up). Cancel the class's registrants.
10. **Minimum versions.** Zoom sets a minimum SDK version every quarter (`…/meeting-sdk/minimum-version/`), so the room's pin is reviewed each quarter.

## Acceptance criteria

Criteria 1 to 19 run without Zoom. The app and the room use Vitest, React Testing Library, MSW and `fakeMeetingClient`. The backend uses Jest with injected doubles and clock, a local JWKS from a generated key pair, and an injected `fetch` that stands in for Zoom and Supabase.

1. **Contract.** The six fixtures exist. The validator accepts `join.default.json` and a 12-digit `meetingNumber`, and rejects each missing field, each wrong type and a non-digit `meetingNumber`.
2. **Token checks.** Each of these gets 401 with no other call: no token; an expired one; a wrong `iss` or `aud`; another `alg`, including `none` and HS256 with the public key; an unknown `kid`; a tampered signature; `role: anon`; `is_anonymous: true`; no `sub`. A `user_metadata` that claims a role or a name changes nothing. A JWKS timeout gives 503. A `SUPABASE_URL` with a trailing slash gives 503 and logs its name.
3. **Class and account checks.** With no Zoom call: an unknown class gets 404, a class that is not live gets 409, and an account with no display name gets 403.
4. **Limits.** A second join in flight for one `sub`, a spent per-minute cap and the global cap each get 429 with `Retry-After`. A Zoom 429 or 5xx opens the breaker: the next join gets 503 with no Zoom call until `Retry-After` passes. A GET is retried once; a POST never is.
5. **Meeting settings.** Each mismatch in backend item 5 gets 503 and logs only the setting's name.
6. **Registration.** A first join posts the pseudonymous e-mail, the display name and `auto_approve: true`, and stores the id. A later join reads the registrant by id, with no POST and no PUT. A `denied` registrant gets 403. `tk` comes from `join_url`, which is absent from the body. A Zoom 4xx, 5xx or timeout gives 503 with no Zoom text, and the whole join stays under the 15 s deadline. Every answer has `Cache-Control: no-store` (A21).
7. **Signature.** Decoded with the test secret, the header is HS256 and the payload is exactly `appKey`, `mn`, `role: 0`, `iat` = now − 30, `exp` = `tokenExp` = now + 1920 and `video_webrtc_mode: 1`.
8. **Logs and configuration.** A console spy over every path finds none of the never-logged items. With the configuration missing, the join gives 503 and logs names without values, and `/health` gives 200. An unexpected exception gets the 503 fixture body and logs only its class name. No answer carries `x-powered-by`.
9. **Backend gate.** Coverage is 100%, `npm run pipeline` passes, the bodies match `contracts/live/v1/`, DD-003 is recorded, and the consistency review is done.
10. **Route and bundle.** The route is behind `RequireSession`. After `npm run build` and `npm run build:room`, no app chunk contains `@zoom/meetingsdk`, and the scan passes over `dist/` and `room/dist/`. Before the click there is no join request and no frame.
11. **Join.** Only «Entrar na aula», by mouse or keyboard, joins. A double activation sends one request.
12. **States.** States 1 to 12 show their exact text. The badge is static, nothing spins, and the status region exists from the first render. The order is «Entrando…» (sent), then «Conectando…» (accepted), then the class only on `connected`.
13. **Handshake.** The app ignores messages from another origin or window and posts `join` once, with the room's exact `targetOrigin`. The room ignores a `join` from another origin or source and a second `join`. The frame's `src` has no query or fragment, and the frame has its `allow` attribute and title.
14. **Join data.** The room's SDK double gets `password` (or `passWord`) = `passcode` and `tk` = `registrantToken`. After a join, the signature, passcode and `tk` are absent from the query and mutation caches, the router's locations, the frame's `src`, both origins' storage (base64 decoded), `document.cookie` and `console.*`.
15. **View choice.** With `matchMedia` mocked, a coarse pointer without hover picks `client`, anything else `component`.
16. **Leaving.** The back link, Back and «Sair» each send `leave` and remove the frame once, and focus moves to the new h1.
17. **Accessibility.** WCAG 2.2 AA for our parts: keyboard order, visible focus, 320 px reflow, and no state by colour alone. Zoom's interface is checked in criterion 19.
18. **Public config.** `publicEnv.test.ts` gains rows for `VITE_LIVE_ROOM_ORIGIN` (an origin; `https` in a build) and otherwise passes unchanged.
19. **Manual end-to-end, once.** It uses a test meeting of the OGLAB account, the real backend and the local Supabase with its ES256 key, through the dev proxy. A test student with a display name signs in, opens the class and clicks. They wait in the waiting room and are admitted. On a computer they see video and chat side by side; on a phone, Client View full screen. Renaming, sharing and reacting are blocked, and hand raise works. Leaving and rejoining reuses the registrant. It repeats online spike checks 1, 4, 5 and 10. A registration made on Zoom's page stays pending, and no Zoom e-mail carries a join link. Neither origin's storage holds `tk` or the signature. Zoom's participant report lists the opaque id. Each result is recorded in the PR.
20. **UI and UX audit (A25).** After implementation, a ui-ux-specialist audits the page in its states at 320 px, tablet and desktop width. Each finding is fixed or recorded before the PR.

## Security notes and limits

- **Meeting number and passcode** reach the room (Zoom's model), so any signed-in student can read them. The controls are manual approval at the meeting, so registrations on Zoom's page stay pending, and the waiting room.
- **`tk`.** A registrant's join URL "can be used once concurrently" (`…/isv/workflows/join-meeting-reg/`), so a shared `tk` cannot seat two people at once.
- **Signature.** Role 0, one meeting, about 32 min. Whoever holds it with the passcode and `tk` joins as that student, so it is never logged or stored.
- **Display name.** Safe only if Zoom imposes the registrant's name (Q4 decision, A13).
- **Isolation.** Zoom's code runs only on the room's origin: it cannot read the app's memory, storage or token, and the app's CSP names no Zoom origin. The room's exposure is one class's join payload. Zoom-hosted assets remain a supply-chain dependency, held at the pinned version by `patchJsMedia: false`.
- **No revocation mid-class** (decision 5).
- **LGPD (A14).** Zoom gets the display name and an opaque e-mail, plus what the student does in the room: video, voice, chat and network data. Zoom's participant report shows the opaque ids; matching them to students needs the registrant store. Legal counsel judges this, not us (Q6).
- **Production** waits for the login spec's release gate, Q6, setup steps 5 to 8, the hosting premises and the plan that Q5 sets.

## Out of scope

- **Content and recording.** Materials (§2, decision 12) and recording (AOV-06, decision 14).
- **Attendance on the platform.** Zoom's participant report is to be confirmed, not built. It needs Pro and `report:read:list_meeting_participants:admin` (confirm).
- **Interaction.** Our own chat, polls and Q&A, and reminders (decision 13).
- **Access.** Removing a student who loses permission mid-class (decision 5), and roles.
- **Other screens.** The Eventos calendar, an admin screen for classes and display names.
- **Follow-ups.** Cancelling registrants after class, `assetPath` self-hosting and pt-BR string overrides.

## Open questions

For the owner, through the Tech Lead. Both stay open and deferred.

- **Q5.** `!Dinheiro` «oglab: Quantos alunos, no máximo, entram numa mesma aula ao vivo?» (pergunta de fato; os limites dos planos estão a confirmar no site do Zoom)
  - **Até 100.** Por quê: o plano Pro cobre. Contra: o 101º aluno fica de fora.
  - **De 101 a 300.** Por quê: o plano Business cobre. Contra: a licença é mais cara e tem mínimo de licenças.
  - **Mais de 300.** Por quê: o complemento Large Meetings cobre. Contra: custo mensal a mais por licença de host.
- **Q6.** `!Dados` «oglab: O jurídico já aprovou que o Zoom receba o nome de exibição de cada aluno e o que ele faz na aula (vídeo, voz e chat)? O e-mail do aluno não vai ao Zoom; vai um código no lugar.» (pergunta de fato)
  - **Sim, aprovou.** Por quê: libera a produção. Contra: o parecer e o aviso aos alunos precisam ficar registrados.
  - **Ainda não; vou levar ao jurídico.** Por quê: a decisão é do jurídico. Contra: até a resposta, o MVP é construído e testado só com contas de teste.

Technical, for the Tech Lead and the backend owner:

- **T3.** Whether to reuse the S2S token until `expires_in`, a cache decision under `AGENTS.md`.
- **Closed.** T1 (Gate 0), T2 (catalogue), T4 (now the spike) and T6 (pseudonymous e-mail), by the decisions above.
- **T5.** Criterion 19 and the dev wiring depend on `fe-dev-supabase` and the ES256 key in be-local-seed.
- **T7 (new).** The room's origin needs `VITE_LIVE_ROOM_ORIGIN`, which changes the login spec's criterion 18 allowlist in `config/publicEnv.ts`. The alternative is a fixed convention (a `sala.` subdomain, port 5174 in development), with no new name but hosting baked into code.
- **T8 (new).** `room/` has its own `node_modules`, so the worktree script and the CI need a second install and its own dependency volume.
