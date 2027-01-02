# Decision log

The dated decisions of the OGLAB frontend (`og-lab-fe`), oldest first. Each entry says when it was decided and who decided it. Entries are not rewritten: a later entry that changes an earlier one says which one it replaces, and the earlier one ends with a "Later:" line that points to it.

**Closed to new entries since 2026-12-22.** Each new decision is a file of its own in [decisions/](decisions/README.md), named by its date; this file keeps the entries up to that day, and only a "Later:" line may still be added to one of them.

- **Owner**: the person who directs this work and validates each slice.
- **Repository owner**: the owner of the `og-lab-fe` repository on GitHub.
- **Tech Lead**: the agent that coordinates the implementation. Its defaults stand until the owner changes them.

This log does not repeat the details kept elsewhere:

- Tokens, type, components, section states, focus, motion and forced colours: [design system](design-system.md).
- The academy v1 data shape: the fixtures in [`contracts/academy/v1/`](../contracts/academy/v1/) and the runtime validator in [`academyContract.ts`](../src/features/academia/api/academyContract.ts).
- Running the app, the mock scenarios and the scripts: [README](../README.md).

Requirement ids (CUR, AOV, NAV, EST, EXP, ESTADO) and section numbers (§8) refer to the product requirements v0.9 (`requisitos-academia-og-v0.9.md`); "decision N" is a numbered open decision of that document.

## 2026-11-26: Local branches on top of the repository owner's main

Decided by: owner.

- Frontend work happens in local branches on top of the `main` of the repository owner's `og-lab-fe`. The delivery branch is `feat/academia-og`.
- Nothing is pushed and no pull request is opened without the repository owner's agreement.

Later: replaced by «Changes go through dev, and only a job moves main» (2026-12-06).

## 2026-11-26: Stack

Decided by: Tech Lead (default).

- Vite, React, strict TypeScript, Tailwind CSS v4 with the requirements §8 tokens, TanStack Query, React Router, and Vitest with React Testing Library and MSW.
- With it: TypeScript uses the strictness flags of og-lab-be's `tsconfig.json`; ESLint uses `strictTypeChecked` with no warnings allowed; the package manager is npm, and npm scripts are cross-platform, Windows PowerShell included. Supported Node versions follow `engines` (see the README).

## 2026-11-26: Fonts

Decided by: owner.

- Space Grotesk for headings and Inter for body text, self-hosted, as swappable tokens (`font-heading` and `font-body`, see "Type" in the design system).
- Requirements decision 20 (typography) is still open. Because the fonts are tokens, a swap is one change.

## 2026-11-26: Academy data contract v1

Decided by: owner.

- Academy data uses the versioned JSON contract in `contracts/academy/v1/`: `GET /academy/courses` and `GET /academy/live-classes`. MSW serves it in development and tests until a server exists.
- The catalogue will later come from Google Drive folders, one folder per course, read by a server that keeps the Google key and maps the folders into this contract. No Google key, Drive call or `VITE_` variable goes in the SPA, and the contract has no Drive field.

Conventions, from the slice 1 spec (Tech Lead):

- One fixture per endpoint response, named `<endpoint>.<scenario>.json` and holding `endpoint`, `status` and `body`. Scenarios are `default`, `empty` and `error`. Fixture data is fictitious.
- Fields and enum values are camelCase, ids are opaque strings, and date-times are ISO 8601 with an offset.
- An error is a non-2xx status with the body `{ "error": string }`. The screen never shows that text.
- Lists arrive in display order, and the frontend keeps that order.
- Course progress (`status` and `percent`) is computed by the server. The completion rule is open (CUR-07), so the frontend never computes progress.
- Every response is validated at runtime. A body outside the contract is shown as the section's error state.

Open:

- Server and API base URL: paths are relative to the app's origin until a server exists, so outside development the sections show their error state.
- Ended live classes and their recordings (AOV-06, requirements decision 14) are not in v1.

Later: og-lab-be serves `GET /academy/live-classes` on the app's origin since the live class batch, filtered per account since the auth layer ("Roles and the live-class rule", 2026-11-30); the courses still have no server route. The "no `VITE_` variable" rule gave way for public names only ("Two public VITE_ variables", 2026-11-28; "No Supabase value in the app", 2026-11-30).

## 2026-11-26: Videos are login-only

Decided by: owner.

- Videos are shown only to people who are logged in. No public "anyone with the link" Drive embed.
- The video service is decided in the recorded-class slice.

## 2026-11-26: Live-class times keep the class's local offset

Decided by: owner.

- `startsAt` carries the class's local `±hh:mm` offset. UTC "Z", or no offset at all, is rejected, and the section shows its error state.
- Requirements decision 15 (how the time zone is shown) stays open.

Display, from the slice 1 spec (Tech Lead): the card shows the wall-clock time at that offset, whatever the browser's time zone, in Brazilian Portuguese ("12 nov · 19h00", in a `time` element), with no zone label and no year.

## 2026-11-26: Slice 1 is screen 01 only

Decided by: owner.

- Slice 1 built screen 01, the Academia OG entrance (mockup `01-academia-og.png`), at `/academia`; `/` redirects there. Course detail, recorded class and live class (mockups 02 to 04) were not built.
- Unbuilt destinations show disabled "Em breve: …" actions and never link to empty pages (NAV-02). The patterns are in the design system, "Unavailable, two patterns".
- Also left out of slice 1: login and access rules, the video player and any video URL, Google Drive access, chat, the Eventos calendar, the mobile layout, filters and search.

## 2026-11-26: Layout rules from the slice 1 spec

Decided by: Tech Lead.

- Desktop first, with centred content (§1, §3 item 5, EST-03). A dedicated mobile layout is a later stage; until then the content still reflows down to 320 CSS px.
- The top bar shows the logo with no separate "OG Lab" title. The logo is a text placeholder until its SVG arrives, and it is never cropped from a mockup PNG.
- Live-class cards show no progress (AOV-04b).

## 2026-11-26: Accessibility target

Decided by: Tech Lead.

- WCAG 2.2 AA, reflow at 320 CSS px included (WCAG 1.4.10, 400% zoom on a 1280 px window): no horizontal scrolling and nothing lost. At 200% zoom on a 1280 px window no information or action is lost or overlapped.
- Colours come only from the §8 tokens. System colours under forced colours are the only exception (see "Forced colours" in the design system).
- Carried over from the slice 1 spec: a state never rests on colour alone (EXP-03), so the current navigation item is marked by `aria-current="page"`, weight and an underline indicator; visible text is in Brazilian Portuguese.

Later: a data table may scroll sideways at 320 CSS px, inside a focusable region, which WCAG 1.4.10 allows ("«Gestão» after the reviews", 2026-11-30).

## 2026-11-26: Slice 1 validated

Decided by: owner (validation).

- The owner's validation of 2026-11-26 approved the entrance screen: the course and live-class cards, and their error and empty states.

## 2026-11-28: Slice 2 is login and session

Decided by: owner.

- The academy's base starts with login and session. The app becomes private: a person signs in with e-mail and password at `/entrar`, the only public route, and every other route requires a session.
- From the owner's choices of 2026-11-26: login only, with no sign-up, no profiles and no roles. Access by area was barred: there is one area, and the backend has no roles yet.
- Kept by the owner from the independent review of his choices of 2026-11-26: the route guard only serves the UI and the API enforces access, and nothing goes to production before the backend owner's changes.

Open:

- The release gate: no deploy before the backend owner confirms the project settings and backend checks listed under "Release gate" in the login spec, kept in git history (`git show 5615f43:docs/specs/auth-login.md`). This log records the go-ahead.

Later: roles exist since "Roles and the live-class rule" (2026-11-30), which amends "no roles"; sign-up stays closed and there are still no profiles. The release gate grows with the auth layer's ("Supabase Auth on the Free plan", 2026-11-30).

## 2026-11-28: Supabase Auth

Decided by: owner.

- Sign-in and the session use Supabase Auth, the outcome of the owner's talk with the repository owner.
- The app reaches it through the `AuthClient` adapter (`src/features/auth/authClient.ts`) with `persistSession: false`, `autoRefreshToken: true`, `detectSessionInUrl: false` and an in-memory storage.

Later: Supabase Auth stays ("Supabase Auth on the Free plan", 2026-11-30), but the app no longer reaches it: `createSessionClient` talks to og-lab-be's `/session` routes, and the adapter options above are gone ("No Supabase value in the app", 2026-11-30).

## 2026-11-28: Two public VITE_ variables

Decided by: owner.

- Exactly two `VITE_` variables are allowed, `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, both public by design. `config/publicEnv.ts` fails the build, the dev server and the tests on any other `VITE_` name (README, "Environment variables").
- This amends the 2026-11-26 entry "Academy data contract v1" for these two names only. Its "No Google key, Drive call or `VITE_` variable goes in the SPA" still holds for every other name: a Google key or a Drive variable is still barred.

Later: three names with `VITE_LIVE_ROOM_ORIGIN` ("The live class happens inside the platform", 2026-11-28); then only `VITE_LIVE_ROOM_ORIGIN`, since the Supabase pair left ("No Supabase value in the app", 2026-11-30).

## 2026-11-28: A lost session returns to the same page

Decided by: owner.

- A lost session, from a reload or a failed refresh, goes back to `/entrar` with the notice «Sua sessão expirou. Entre de novo para continuar.».
- After signing in, the person returns to the page they were on. `safeRedirect` (`src/features/auth/safeRedirect.ts`) accepts internal paths only.

Later: a reload restores the session through og-lab-be, and only a session that cannot be restored goes to `/entrar` with the notice ("A session that survives a reload, through og-lab-be", 2026-11-30).

## 2026-11-28: Login page text and layout

Decided by: owner.

- The help text is «Esqueceu a senha ou não tem acesso? Fale com a equipe OGLAB.», plain, with no link. There is no password reset.
- The page is a centred panel with the logo, and no top bar (design system, "Login page").

Later: the team resets passwords in «Gestão» («Redefinir senha»), so "There is no password reset" no longer holds; the help text stays ("«Gestão», temporary passwords and the password rule", 2026-11-30).

## 2026-11-28: @supabase/auth-js alone, at an exact version

Decided by: Tech Lead (technical; the owner's provider stands).

- The adapter uses `@supabase/auth-js` alone, pinned to exactly `2.119.2`, instead of `@supabase/supabase-js`. It is the same Supabase Auth and the same `GoTrueClient`, without Realtime (which keeps state in `sessionStorage` by default), PostgREST, Storage and Functions: about 33 KB gzip this slice never uses.
- The session design relies on that version's source, as read for the login spec ("Library facts relied on", in git history: `git show 5615f43:docs/specs/auth-login.md`). An upgrade re-reads those facts first.

Later: superseded; the app has no Supabase package ("No Supabase value in the app", 2026-11-30).

## 2026-11-28: One GoTrueClient per session

Decided by: Tech Lead (technical).

- Each sign-in creates its own `GoTrueClient`, with a storage key of its own (`oglab-auth-<n>`), and disposes it on «Sair» and when the session ends. An old session's pending sign-out can then never remove or revoke a newer session.
- A session generation number, not a boolean flag, decides which instance's events and results still count. Sign-in, sign-out and the end of a session each bump it before any `await`.

Later: superseded; the app creates no `GoTrueClient` ("No Supabase value in the app", 2026-11-30).

## 2026-11-28: The session lives only in memory

Decided by: Tech Lead (technical), on the owner's 2026-11-26 choice of an in-memory session.

- The access and refresh tokens live only in each session's `GoTrueClient` memory. They are never in `localStorage`, `sessionStorage`, IndexedDB, a cookie, the URL, `history.state`, React state, the query cache or a log, and the tests prove it, with a negative control.
- A reload therefore means signing in again. That cost is accepted until an httpOnly refresh cookie, which needs a server (owner, 2026-11-26).

Later: superseded as to the refresh token, which lives in og-lab-be's httpOnly cookie, so a reload restores the session; the access token still lives only in the app's memory ("A session that survives a reload, through og-lab-be", 2026-11-30).

## 2026-11-28: skipLibCheck in the app's TypeScript project

Decided by: Tech Lead (technical).

- `tsconfig.app.json` sets `skipLibCheck: true`: the declarations of `@supabase/auth-js` 2.119.2 (`lib/webauthn.dom.d.ts`) clash with the WebAuthn types of TypeScript 6's DOM library.
- The app's own code is still checked against those types, and `tsconfig.node.json` keeps `skipLibCheck: false`.

Later: superseded; `tsconfig.app.json` sets `skipLibCheck: false` again since `@supabase/auth-js` left ("No Supabase value in the app", 2026-11-30).

## 2026-11-28: The top bar's Tab order below xl

Decided by: Tech Lead.

- Below `xl` the navigation is drawn on the row under the logo and «Sair» but stays before the session slot in the DOM, so Tab goes Academia OG, then «Sair», while the eye meets «Sair» first.
- Accepted and documented (design system, "SessionUser"): the bar has only these two stops, and neither one's meaning depends on the order.

Later: for an admin the bar has three stops, «Gestão» between the two ("«Gestão» after the reviews", 2026-11-30).

## 2026-11-28: A seeded account on the local Supabase

Decided by: owner.

- One account, `default@example.com`, exists only on og-lab-be's local Supabase, created by its seed. The scope was the seed plus the app signing in to it. The seed runs only on a database that carries the Supabase CLI's default local secret; og-lab-be's README holds the account and its warnings.
- The backend part started on a new og-lab-be branch from the repository owner's `main`.
- The implementation touched the local stack only under exceptions the owner granted: one start, one restart to apply a `config.toml` fix, and one preparation for the live class (the ES256 signing key, the live-class migrations and the display name). `db reset`, `supabase stop --no-backup` and deleting a volume stayed barred.

From the local login spec (Tech Lead):

- The Supabase CLI is pinned to exactly 2.122.1 (og-lab-be's DD-002).
- The app's local mode, which read the two `VITE_SUPABASE_*` values from `.env.development.local`, gave way to `npm run dev:be` on 2026-11-30 (see "No Supabase value in the app"). The spec stays in git history: `git show 0876de5:docs/specs/local-supabase-login.md`.

## 2026-11-28: The live class happens inside the platform

Decided by: owner.

- The live class happens inside OGLAB with Zoom's Meeting SDK embedded, never a link out to Zoom. It opened the next batch, the backend included: the owner kept "everything now, the backend included" after an independent review rated it worse, under three conditions: local only, no migration on the repository owner's Supabase project, and the Zoom keys only on the server.
- A paid OGLAB Zoom account hosts the classes, with the instructors as its users and the Meeting SDK app in that account. Kept on 2026-11-29 against each instructor using their own account.
- Access is a per-student registration plus Zoom's waiting room. A class is live from its scheduled start until the planned end the team registers.
- Students write in Zoom's chat, and the instructor grants voice to whoever raises a hand.
- On a phone or tablet, Zoom's Client View fills the screen under a thin OGLAB band with the room's status and «Sair da sala», and the rest of the page is inert.
- Zoom shows a display name the team registers, in a field only the server writes; an account without one does not join.
- A live class card's action reads «Ver aula ao vivo» and only opens the class's page; «Entrar na aula» on the page is the only join.
- Zoom's pt-PT is accepted until production, where pt-BR is a gate. Zoom's automatic captions in Portuguese are turned on in the account. The browser checks run with Playwright in Docker.
- Each package has its own public allowlist: the app allows `VITE_LIVE_ROOM_ORIGIN` beside the Supabase pair, three names, and the room's build allows only `VITE_APP_ORIGIN`. This amends "Two public VITE_ variables"; "No Supabase value in the app" (2026-11-30) later removed the pair.
- The details, the review ids and the open questions are in the [live class spec](specs/live-class-zoom.md), which stays open until the test on the OGLAB account.

## 2026-11-28: The live class's room and backend

Decided by: Tech Lead (technical, after the live spec's review).

- Zoom's code runs only in a room document on its own origin: `room/`, its own package on React 18 with the pinned Meeting SDK, framed by the app. The app never loads Zoom's code.
- og-lab-be is the single status source for the class list and the join, over a Supabase table that only its server key reads.
- Zoom gets the display name and a pseudonymous e-mail derived from the account id with an HMAC, never the person's e-mail.
- og-lab-be verifies access tokens with `jose` 6 (its DD-003).

## 2026-11-29: Slice 2 validated

Decided by: owner (validation).

- The owner's validation, started on 2026-11-28 and closed on 2026-11-29, approved login and session: signing in and returning to the academy, «Sair» and the expired session after a reload, and the sign-in error messages.

## 2026-11-29: The raised hand and the scroll to the room

Decided by: owner, after the test on a free Zoom account.

- The test stopped so the room's defects it showed were fixed first. It ran from a temporary test setup outside the repositories; a bypass mode in og-lab-be for it was judged unsafe and not built.
- The chat and voice decision stands, and the hand is one click away: Component View opens in speaker view, where Zoom keeps «Levantar a mão» on the toolbar, and the account turns "Non-verbal feedback" on and "Meeting reactions" (the emoji) off. Client View is unchanged.
- When the room opens on a computer, the page scrolls to it once, and the room takes the viewport's height (design system, "The one scroll to the room").

From the Tech Lead (technical):

- `refusalGraceMs` stays at 1 s, with its gap written in the live spec: Zoom reports the waiting room 1.5 s late. If the test on the OGLAB account shows a disconnection before the waiting room, it goes up to about 2 s.
- Client View's `init` counts as failed at once when its promise settles before any callback.

## 2026-11-30: Supabase Auth on the Free plan

Decided by: owner.

- Supabase Auth stays, on the Free plan, with no Supabase session limits (time-box, inactivity and single session are Pro only). The owner chose it over the recommended Laravel and MySQL; an independent review rated it equivalent under conditions that are now release-gate items: our own backup (a scheduled `pg_dump`) or Pro before real data, the minimum password length below, and the stack question taken to the repository owner before launch.
- Not adopted: the own login of the repository owner's `feat/server-logging-dev-watch` branch and Clerk, since Supabase Auth already covers sign-in (the owner's rule against rebuilding what a tool already does); MySQL alone, which an independent review rated unsafe.

Open:

- The release gate: the login spec's gate stands, plus the auth layer's data and stack items, its hosted Supabase settings and checks, and its hosting items, kept in git history under "Release gate" and "Dependencies" in `git show 4ecd1a5:docs/specs/auth-layer.md`. Nothing goes to production before it.

## 2026-11-30: A session that survives a reload, through og-lab-be

Decided by: owner.

- The app talks only to og-lab-be, on its own origin: `/session` signs in, refreshes, signs out and takes the forced password change. The refresh token lives only in an httpOnly, Secure, SameSite=Strict cookie restricted to `/session`, and the access token only in the app's memory. A reload restores the session through a refresh while «Verificando acesso…» shows.
- «Manter conectado» is optional: unchecked, the session lasts until the browser closes; checked, 7 days. The server enforces the 7 days too.
- «Sair» revokes the session on the server, and the app waits for it: when the server does not confirm, the person stays signed in and is told so.
- This supersedes "The session lives only in memory" as to the refresh token; the access token still never leaves memory. It amends "A lost session returns to the same page": a reload now restores the session, and only a session that cannot be restored goes to `/entrar` with the notice.

## 2026-11-30: No Supabase value in the app

Decided by: Tech Lead (technical, following the owner's session decision).

- The app holds no Supabase SDK, key or URL. `@supabase/auth-js` left, and `tsconfig.app.json` checks library declarations again (`skipLibCheck: false`). The public allowlist keeps only `VITE_LIVE_ROOM_ORIGIN`, and the build fails on `sb_secret_`, `sb_publishable_` or a JWT-shaped string in what it writes.
- This supersedes "@supabase/auth-js alone, at an exact version", "One GoTrueClient per session", "skipLibCheck in the app's TypeScript project", the adapter options of "Supabase Auth" and the Supabase pair of "Two public VITE_ variables".
- Development against the backend is `npm run dev:be`: the Vite proxy forwards `/session`, `/admin` and `/academy` to og-lab-be (README).

## 2026-11-30: «Gestão», temporary passwords and the password rule

Decided by: owner.

- A staff area, «Gestão» at `/gestao`, for OG LAB's team without a technical profile, admins only: list and search accounts, create an account already confirmed, rename, deactivate and reactivate, never delete, and reset a password. The name «Gestão» was the owner's choice.
- A password the team sets is a temporary one the server generates, shown once and valid 7 days, with a forced change at the next sign-in.
- Every password a person chooses has at least 15 characters (Unicode code points), is checked against a blocklist of common and leaked passwords, has no composition rule and may be pasted (NIST SP 800-63B-4). The owner first chose 12; an independent review rated it worse, and he moved to 15.
- This amends "Login page text and layout": "There is no password reset" no longer holds, since the team resets passwords now. The login page's help text stays.

From the Tech Lead (technical): an admin may reset the password of an inactive account, which stays inactive.

Later: account creation became an e-mailed invite and «Redefinir senha» an e-mailed recovery link; no temporary password passes through «Gestão», and an inactive account can no longer be reset («Invites and password recovery by e-mail», 2026-12-08).

## 2026-11-30: Roles and the live-class rule

Decided by: owner; the admins' trust by the Tech Lead.

- Roles («Cargos») are data, managed in «Gestão», plus one rule per live class. A person may hold several roles, and any one of them opens a class. A class with no role is open to every active account. A restricted class the person cannot access is absent from the list, and its direct link answers as an unknown id does (404).
- This amends "Slice 2 is login and session" ("no profiles and no roles"): roles now exist, in this cut. Sign-up stays closed, and there are still no profiles.
- The academy v1 shapes do not change, but `GET /academy/live-classes` is now filtered per account, and while a password change is pending every `/academy` and `/admin` route answers 403 with `contracts/auth/v1/password-change-required.json`.
- Tech Lead (technical): admins are fully trusted, and anti-escalation is between admin and non-admin. Only an admin manages roles and grants admin, the last active admin is protected, and roles are read from the database on every request, never from token claims. The first admin is granted only by og-lab-be's versioned script, `supabase/scripts/grant-first-admin.sql`.

Later: levels, plans and functions with access by area ("Roles, plans and access by area", 2026-12-08).

## 2026-11-30: Protections and the versioned CSP

Decided by: owner; the proof by the Tech Lead.

- Now: og-lab-be's security headers, CSRF checks (an exact `Origin`, a JSON body, `Sec-Fetch-Site`) and rate limits on the session and staff routes, and a CSP versioned in this repository (`config/securityHeaders.ts`, and `room/config/roomCsp.ts` for the room) that `vite preview` sends.
- Deferred to hosting: HSTS and TLS, how the headers are served, CORS (only if the origins ever differ) and the room's domain.
- Tech Lead (technical): the CSP is proven by a static audit of `dist/` and `room/dist/` (`npm run test:dist`, run by `check`), a test that the app's headers hold no `'unsafe-inline'`, `'unsafe-eval'` or `*`, and the browser console in the validation round. The room keeps the exceptions the Zoom SDK needs, listed in `roomCsp.ts`.

## 2026-11-30: Accounts fail closed, one sign-in failure, the live class merged first

Decided by: Tech Lead (technical).

- An account with no status row in og-lab-be has no access until «Gestão» activates it.
- An unknown e-mail, a wrong password and a deactivated account get the same sign-in failure.
- `fe/live-zoom` was merged into `fe/auth-layer` before the auth layer's frontend code.

## 2026-11-30: The local database for the auth batch

Decided by: owner (an explicit owner authorization).

- For this batch only, and on the local Supabase only, keeping the volume, the implementation could prove the auth premises with test accounts, apply the new migrations, run the pgTAP tests, set `minimum_password_length = 15` in `config.toml` with one restart, and grant admin to a local test account for the validation round with `grant-first-admin.sql`. The Tech Lead read that grant as covered by the authorization's words.
- A later owner authorization allowed replacing the old dev server with the new stack and creating one test live class for the round.
- `db reset`, `supabase stop --no-backup` and deleting a volume stayed barred.

## 2026-11-30: «Gestão» after the reviews

Decided by: Tech Lead.

- The admin's own row in «Pessoas» shows «Sua conta» in place of «Desativar» and «Redefinir senha», which the server refuses on one's own account.
- Texts: the failed-restore panel's way back to the form reads «Entrar com e-mail e senha»; a person's roles action reads «Editar cargos»; the password that is too long names the 72-character limit, with accented letters and emojis counting as more than one; the refused password adds «Evite senhas comuns, seu nome ou seu e-mail.».
- A data table («Contas», «Cargos cadastrados») may scroll sideways at 320 CSS px, inside a focusable region named by its caption (design system, "DataTable"). This is an exception to "Accessibility target"'s "no horizontal scrolling", which WCAG 1.4.10 allows for data tables.
- For an admin the top bar has three stops: Academia OG, «Gestão» and «Sair». This amends "The top bar's Tab order below xl"; its order and its reasoning stand.

Later: each person's actions move behind one «Gerenciar» ("One «Gerenciar» per person", 2026-12-01).

## 2026-12-01: The auth layer validated

Decided by: owner (validation).

- The validation round of 2026-12-01 approved all seven items: signing in with the seeded local account through og-lab-be, «Manter conectado», an admin's first access with the forced password change, creating a person with a temporary password, deactivating and reactivating, roles and access to live classes, and the keyboard in «Gestão»'s dialogs.
- Entering a live class was not part of the round: on `vite preview` the room does not open (a follow-up in the live class spec).

## 2026-12-01: Dangerous actions in red

Decided by: owner (the owner's choice, against the recommendation).

- The actions that end sessions or delete, «Desativar», «Redefinir senha» and deleting a role («Excluir»), are red where they start and on their dialog's confirm button, through a new kit variant, `danger`: `alert-red` outline and text. «Reativar», «Editar nome», «Editar cargos» and «Renomear» do not change.
- The recommendation was to keep them green, since requirements §8 keeps red for alerts and errors. The owner chose red so the dangerous action stands apart by colour. The label stays the signal: a state never rests on colour alone (EXP-03).
- Built after the round, on its own branch, with the design system.

## 2026-12-01: One «Gerenciar» per person

Decided by: owner (the owner's choice, against the recommendation).

- In «Gestão»'s people table each row has one «Gerenciar» button, which leads to «Editar nome», «Editar cargos», «Desativar» or «Reativar», and «Redefinir senha». The recommendation was to keep the four buttons on the row. «Cargos» keeps «Renomear» and «Excluir» on each row.
- This replaces the four actions on each row that the auth layer built. Built after the round, on its own branch, with the design system.

Later: a person's row opens the person's record in a dialog, and «Cargos» moves to the panel (««Gestão» becomes a panel, every action in a dialog», 2026-12-11).

## 2026-12-03: The red actions and «Gerenciar» validated

Decided by: owner (validation).

- The owner's validation of 2026-12-03 approved the red `danger` actions and the «Gerenciar» menu: with the mouse, moving from one row's menu to another's, and with the keyboard.
- The click in Safari on macOS (design system, "MenuButton", "Pointer") was checked by tests and analysis only, since no Mac was available.

## 2026-12-03: Writes are tried while the browser reports offline

Decided by: Tech Lead (technical, after the pull request review).

- `src/app/queryClient.ts` sets TanStack Query's `networkMode: 'always'` as the app's default for mutations, so every write is sent even when the browser reports offline, as the queries, the sign-in, the password change and the live-class join already were.
- Offline, a «Gestão» write fails at once into its error message (in its dialog, or in the form for a live class's access) instead of pausing with «Cancelar» and Escape blocked. Nothing is sent by itself when the connection returns.

## 2026-12-06: No indexing and no AI crawlers

Decided by: owner.

- Nothing of OGLAB may be found by a search engine or read by an AI crawler, the public pages planned for diaries included: a public diary will be reachable only by its link.
- Three layers say so, in the app and in the room alike: a `robots.txt` that disallows everything to every crawler and names the known AI crawlers one by one (`public/robots.txt`, the same file in `room/public/`), the `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet, noimageindex` header on `vite preview` and the dev server (`config/securityHeaders.ts`, `room/vite.config.ts`), and the same directive in every page's `<meta name="robots">`. The directive lives in `config/crawlers.ts`, with a copy in `room/config/crawlers.ts` that `config/duplicates.test.ts` holds identical, and `npm run test:dist` fails a build whose pages or `robots.txt` lose it.
- These layers only stop crawlers that listen. The ones that do not meet the sign-in: almost everything needs a session, which og-lab-be checks. og-lab-be's own work: the same header on every API and media response, refusing known crawler user agents, rate limits, and serving media by short-lived signed links. Hosting also sends the header on every response, as it copies the other headers.

## 2026-12-06: The main navigation follows the new area map

Decided by: owner.

- The main navigation lists, in order: Início, Academia OG, Discussões, Diários, Comunidade, Biblioteca, Parceiros (`src/app/shell/navigation.ts`). Only Academia OG is built; the others are `UnavailableLabel`s, "Em breve", as before.
- «Eventos» leaves the navigation: the only events are the classes, inside the Academia OG. «Curadoria» leaves it too: it becomes a restricted area, later, never in the main navigation.
- «Gestão» stays in the session slot, for admins only, and the Tab order below `xl` is unchanged.
- To keep the admin's bar on one row at `xl` (1280 CSS px) with seven items, the gap between navigation items goes from 32 px to 20 px (`gap-x-5`) and the bar's gap from 32 px to 24 px (`gap-x-6`). Below `xl` the navigation keeps wrapping on its own row; a bottom tab bar for phones is a later step.

## 2026-12-06: TypeScript stays on 6

Decided by: Tech Lead (technical).

- The app and the room stay on TypeScript 6.0 (`~6.0.3` and `6.0.3`). Dependabot's pull requests to 7.0.2 (#11 for the app, #7 for the room) failed every CI job at `npm ci`: `typescript-eslint` 8.74.0, the latest release, takes `typescript >=4.8.4 <6.1.0` as a peer, and so do its canary and release-candidate builds.
- Forcing the install showed the rest is ready: `tsc -b` passes in both packages with no `tsconfig` change, and the tests (804 in the app, 242 in the room) and the app's build pass. Lint does not run at all: `typescript-eslint` throws "typescript-eslint does not support TS 7.0" on load, since TypeScript 7 no longer ships the compiler API it is built on (the `typescript` package now exports only its new `unstable/*` API).
- `.github/dependabot.yml` ignores TypeScript's major updates in both npm ecosystems, with a comment pointing here. Minor and patch updates on 6 still come.
- To migrate: a `typescript-eslint` release whose peer range includes 7 (and that works on its new API). Then remove both `ignore` entries, bump TypeScript in the app and the room together, and run `npm run check`.

## 2026-12-06: Changes go through dev, and only a job moves main

Decided by: owner.

- Every change reaches `dev` through a pull request with a green «CI passed», merged by squash, with one approval. Giovany and Otavio may merge without the approval, never without the pull request or the CI: the approval is a ruleset of its own, which only they bypass, and the CI, the pull request and the other protections are another ruleset that nobody bypasses.
- No pull request and no commit goes to `main`. The only way in is `.github/workflows/deploy-main.yml`, run by hand from `dev` (GitHub lets only people with write access run it): it checks that `dev`'s last commit passed CI and fast-forwards `main` to it, so `main` is always a copy of `dev`.
- The job pushes with a deploy key, the one bypass actor of `main`'s ruleset, which otherwise restricts every update. The private key is the secret `MAIN_DEPLOY_KEY` of the `main` environment, whose deployments run only from `dev`.
- CI and CodeQL also run on pushes to `dev`, and Dependabot opens its pull requests against `dev`. og-lab-be follows the same flow.

## 2026-12-07: The change workflow is written for people and AI agents

Decided by: owner.

- [workflow.md](workflow.md) describes, step by step, how a change reaches `dev` and then `main`: branch from `dev`, run `npm run check`, open the pull request against `dev`, review and squash merge, then «Deploy main». og-lab-be keeps its own copy, with its local gate.
- [AGENTS.md](../AGENTS.md) is the entry point every coding agent reads first; `CLAUDE.md` only imports it, so the guidance lives in one place. `.github/PULL_REQUEST_TEMPLATE.md` is the same template og-lab-be uses.
- An AI agent pushes only its own branch, never approves or merges a pull request, and runs «Deploy main» only when explicitly asked.

## 2026-12-07: The v0 is published on Cloudflare, in production and beta

Decided by: owner.

- The first published build is a raw v0: the app shell with every menu area marked "Em breve", Início included, and a home page that greets with «Olá!» (`src/app/v0/`, `src/features/inicio/HomePage.tsx`). It has no sign-in, no authentication, no request to og-lab-be, no live-class room and no feature flags.
- The full app (sign-in, Academia OG, Gestão, the live class) stays in the repository with its tests, unrouted: `src/main.tsx` renders `V0App`, and the full `App` (`src/app/App.tsx`) comes back there when the first area ships. The home page takes an optional name, for the greeting once the session returns. `npm run dev` shows the v0 too, without the mock worker.
- The shell takes its menu areas and its session slot as props, so the v0 and the full app share it; the not-found and error pages take their way back as a prop («Ir para o início» in the v0, «Ir para a Academia OG» in the full app).
- Hosting is Cloudflare Workers static assets, assets-only, in two environments: production at https://oglab.app.br from `main`, beta at https://beta.oglab.app.br from `dev`. `.github/workflows/deploy-cloudflare.yml` runs on a push to either branch, waits for «CI passed» on that commit, builds in a job with no secret and deploys from another job that runs none of the app's code (infra.md, "Deploy workflow security"), so a merge into `dev` publishes beta and «Deploy main» publishes production. Setup and workflows: [infra.md](infra.md).
- The build writes the hosting headers to `dist/_headers` from `config/securityHeaders.ts`, the source of `vite preview`, and adds `Strict-Transport-Security: max-age=31536000`, without `includeSubDomains` or `preload`. A build with no `VITE_LIVE_ROOM_ORIGIN` sends `frame-src 'none'` instead of the room's dev server. `npm run test:dist` fails a build whose `_headers` loses the robots directive or the CSP.
- wrangler stays out of the app's install: `deploy/package.json` pins `wrangler` 4.169.1 exactly, with its own lockfile, audited by CI and updated by Dependabot. wrangler 4.169.1 pulls `ws` 8.22.2 or older, under GHSA-37g9-w4hg-h9qr (high), so `deploy/package.json` overrides `ws` to `^8.23.1`, after which `npm audit` reports nothing. Remove the override once a wrangler release depends on a fixed `ws` by itself.

Later: see docs/decisions/2026-12-27-wrangler-without-ws-override.md.

## 2026-12-08: Sign-in returns, through a Worker proxy to og-lab-be

Decided by: owner.

- The published app has sign-in again: `/entrar`, the forced password change at `/trocar-senha`, «Sair», and «Gestão» in the session slot for admins. Account creation by invitation is a later step. `src/main.tsx` renders the full `App` again, with the MSW mock worker in development (`npm run dev` and `npm run dev:be`), as before the v0.
- Every menu area stays "Em breve" (`comingSoonNavigationAreas`, the v0's menu renamed). The signed-in home page, at `/`, greets with «Olá, <nome>!», by the display name, or by the e-mail when there is none. Not-found and error pages lead to it («Ir para o início»), and a sign-in with no `voltar` lands there.
- The Academia OG and the live class are not routed (`routes`). Their code and tests stay: the tests render `academiaRoutes`, the same app with that area routed and in the menu, which is what the app becomes when the area ships. The v0-only pieces (`src/app/v0/`, `homeLink.ts`) are removed.
- og-lab-be becomes one Cloudflare Worker, `oglab-api`, with no public route, serving both environments and picking the Supabase project from the header `x-env-id`. The app's Worker gains a script (`worker/index.ts`) that runs only for `/session`, `/admin` and `/academy` (`assets.run_worker_first`) and forwards them through the service binding `API`. It replaces the browser's `x-env-id` with its `ENV_ID` variable (`prod` or `beta`), overwrites `X-Forwarded-For` with `CF-Connecting-IP`, keeps everything else intact, adds the hosting security and robots headers, and fails closed with a bare 502 (infra.md, "API proxy"). Static files and navigation still never invoke a script.
- The script is bundled in the build job and uploaded with `no_bundle`, so the deploy job still runs none of the app's dependencies. It is typed with a local interface for the bindings, not `@cloudflare/workers-types`: no new dependency.
- Ordering: a service binding to a missing service fails the deploy, so this change merges only after og-lab-be's first deploy created `oglab-api`.

This reverses the "no sign-in, no request to og-lab-be" part of "The v0 is published on Cloudflare, in production and beta" (2026-12-07); its hosting, headers and deploy workflow stand.

## 2026-12-08: Isolation headers, Trusted Types and a room `_headers`

Decided by: owner, who asked for these fixes after a security audit of 4274447.

- Every response of the app's origin, the built files, `vite preview`, the dev server and og-lab-be's answers through the Worker, adds `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin` and `Permissions-Policy: camera=(), microphone=(), geolocation=(), display-capture=(), payment=(), usb=()` (`config/baseHeaders.ts`). There is no `Cross-Origin-Embedder-Policy`: the room and Zoom's resources would all have to opt in.
- Once the live class is turned on, the app's Permissions-Policy must delegate the camera, the microphone and screen capture to the room: `camera=(self "<room origin>")`, `microphone=(self "<room origin>")`, `display-capture=(self "<room origin>")`, with the iframe's `allow` attribute. Until then, nothing is delegated.
- The built app's CSP enforces Trusted Types with no policy: `require-trusted-types-for 'script'; trusted-types 'none'`. A Playwright run in Chromium of the built app under `vite preview`, with og-lab-be's answers served from the contract fixtures, showed no violation through sign-in, the signed-in home, every «Gestão» page, client-side navigation and the not-found page, while a deliberate `insertAdjacentHTML` was blocked, so the enforcement is live. The dev server keeps only `appCsp`'s two directives, since React Refresh needs an inline script. A future dependency that writes to an HTML or script sink must come with a named policy, or not come at all.
- The room build writes `room/dist/_headers` (`room/config/roomHeaders.ts`): the room's CSP, framed only by the app origin, the same fixed headers without `X-Frame-Options`, a Permissions-Policy that keeps the camera, the microphone and screen capture for the room's own origin, the crawler directive and HSTS. `config/duplicates.test.ts` holds its fixed headers in step with the app's. `npm run test:dist` requires both files.
- The Worker sets `Cache-Control: no-store` on og-lab-be's answers that have none, and always on `/session`; it deletes `Forwarded`, `X-Real-IP`, `True-Client-IP` and `X-Client-IP` from forwarded requests; and should a static path ever reach it, it adds the headers of `dist/_headers` with the full app CSP (built with no room origin, so it frames nothing).
- The deploy gates count only «CI passed» check runs created by GitHub Actions (app 15368), and require every one of them to have completed with success.

## 2026-12-08: No admin acts on another admin; a pending password change closes the academy

Decided by: owner, who asked for these after a security audit of 4274447; the contract was settled with og-lab-be.

- `contracts/admin/v1/target-is-admin.json` (409, `This action cannot target another admin account.`) answers a deactivation, a password reset, or a role-set write that drops `admin`, when the target is another account that holds `admin`. Only the operator, with direct SQL, may do these to an admin. `self.json` still wins for the signed-in account. `target-is-admin.json` comes after `not-found.json` and `self.json`, before `last-admin.json`, and the screens treat it as winning over `stale.json`. `last-admin.json` now only happens when an admin drops their own `admin` role. Reactivating or renaming an admin, and adding roles to one, stay allowed.
- «Gestão» says, in the action's own words: «Não é possível desativar outra conta de admin.», «Não é possível redefinir a senha de outra conta de admin.», «Não é possível tirar o cargo admin de outra conta de admin.», and otherwise «Não é possível fazer isso com outra conta de admin.».
- `contracts/academy/v1/README.md` writes down what og-lab-be already does: every `/academy` route answers `contracts/auth/v1/password-change-required.json` (403) while a password change is pending, after the 401 checks. `GET /academy/courses` is still served only by the app's mocks.

## 2026-12-08: Roles, plans and access by area

Decided by: owner, in a planning session with the Tech Lead; the readings marked as technical are the Tech Lead's.

- **Two views of access, both required.** Every account has a **level** (community progression) and a **plan** (subscription). A rule asks for a minimum of each, and an account must reach both. A new subscriber on the top plan can still be a Novato and earn levels over time.
- **Levels**, exactly one per account, in order: Novato < Aluno < Grower < Crosser < Pólen Chucker < Breeder. Breeder is the top of progression. Any plan may reach any level from Novato to Breeder. Levels are reached by automatic progression, and only an admin sets one by hand.
- **Plans**, exactly one per account, in order: básico < médio < avançado. Until Mercado Pago exists only an admin changes a plan, and every account starts on básico. Feature flags stay environment variables and are not part of this model.
- **Functions**, cumulative and not ordered, given and taken only by admins at any time: Mestre (creates teaching content in the Academia OG; no longer part of progression), Moderador, COOP, and three kinds of partner that are not ranked against each other: «Parceiro OG Lab» (the brand's commercial partners), Empreendedor (members who promote their business without a partnership) and «Criador de conteúdo» (creators who promote their work without a partnership). Each partner function opens its own section of Parceiros. «Parceiro OG Lab» is a provisional name: functions are roles, renamed in «Cargos» at no cost.
- Discord's BOT, Loritta, Giveaway Boat and Server Booster do not come to the app, and no member data is imported for now.
- **Rules by area and page.** Each area has its own actions (view, participate, create content, create a space, moderate). A rule for one action names a minimum level, a minimum plan and the functions that also allow it, regardless of level and plan (technical). A page follows its area unless it has its own rule. A live class keeps its per-class roles on top. Per-account exceptions **allow** or **deny** an area or page, with a reason and an optional expiry; a deny wins. Admins pass everything. A new area or page starts closed to all but admins.
- **Every route checks access before anything is built.** On the server, one guard on every og-lab-be route reads the account's access from the database on each request, and a test fails CI if a route is missing from the catalogue. In the app, every route's loader checks before rendering, with the same coverage test. Public pages are marked public in the catalogue. The app's check is for the person's experience only: content comes only from the API, which has already decided.
- **Full control over accounts.** Besides active and inactive (unchanged), an admin can suspend an account until a date or ban it. A banned account stays in the database as banned. Both end every session at once and get the usual sign-in failure. Moderation removes posts in the areas where a rule gives it `moderate`. A removed post disappears for everyone but stays in the database with who removed it and why; deleting data for good is a separate request flow (LGPD), to discuss.
- **Only admins** change levels, plans, functions, exceptions, suspensions and bans. Moderators touch neither accounts nor roles. Every change goes to the append-only access audit log, with before and after.
- **Gamified progression, cheap by design.** An append-only `xp_events` table in Postgres is written in the same transaction as the action that earns the points, with no queue and no cron. Anti-farming in the style of Loritta: a minimum interval, a daily cap, likes only from distinct people, nothing from oneself. Crossing a threshold promotes in the same transaction, up to Breeder and never down. An admin panel sets each level's XP (and, once the actions exist, the points of each action). An admin can freeze an account's progression or adjust its XP.
- The contract is `contracts/access/v1/`, with its validator `src/features/access/accessContract.ts` and the mocks `src/mocks/accessHandlers.ts`. Staff contract v1 does not change: levels and plans are not roles, and the six functions are seeded as ordinary roles with fixed ids.

To discuss later: which actions earn XP and how many points, the anti-farming values, the Mercado Pago integration, deleting data at a person's request, and rules per item beyond live classes.

The work is split into pull requests, in this order: this contract (og-lab-fe); og-lab-be's migrations with their pgTAP tests; og-lab-be's single guard on every route, its route-coverage test and the admin routes; og-lab-be's progression tables and panel routes, whose XP events arrive with each content area; then in og-lab-fe the access check in every route's loader with its coverage test and the filtered menu, the «Acesso» page in «Gestão» (rules, «Simular acesso», history), level, functions, plan, exceptions, suspension and ban in each person's «Gerenciar», and the progression panel.

This amends "Roles and the live-class rule" (2026-11-30): roles become functions beside levels and plans, and a live class's own roles now apply on top of the Academia OG's rules.

## 2026-12-08: Invites and password recovery by e-mail

Decided by: owner, now that e-mail works (Supabase Auth sends through Resend as `nao-responda@oglab.app.br`); the readings marked as technical are the Tech Lead's.

- **Account creation is an invite.** In «Gestão», «Nova pessoa» takes the name, the e-mail and the roles, and the person receives an invite link and sets their own password. `POST /admin/accounts` answers `{ "account" }` with no `temporaryPassword`.
- **Self-service recovery.** The sign-in page gets «Esqueci minha senha», a form that takes an e-mail; the person receives a link to set a new password. «Redefinir senha» in «Gestão» locks the old password, ends the person's sessions and sends the same recovery e-mail: `POST /admin/accounts/{id}/password-reset` answers 202 with no body.
- **No temporary password passes through anyone's hands.** No response of any contract carries a password. Accounts that still have a pending temporary password, such as the first admin from `grant-first-admin.sql`, keep the forced change at `/trocar-senha`.
- **One page for both links**, `/definir-senha?token_hash=…&type=invite|recovery`. og-lab-be writes exactly this path in the Supabase e-mail templates (`contracts/session/v1/README.md`, «E-mail links»). The page strips the token from the address bar with `history.replaceState` as soon as it reads it, keeps it only in memory, and verifies it only when the person presses a button, through `POST /session/email-link`, never on a GET, so a link scanner that pre-fetches the URL cannot burn it. Hosting serves the page with `Cache-Control: no-store`, and with `Referrer-Policy: no-referrer` like every page, so the token never reaches a cache or a `Referer`.
- **Recovery reveals nothing.** `POST /session/password-recovery` always answers the same 202, with the same timing, whether or not the account exists, is limited per IP and per e-mail (counted either way), and keeps the E2 origin checks. Expired, used and invalid links all get one 401, `email-link.invalid.json`.
- **A verified link opens a pending change.** The answer is a browser-session sign-in whose `mustChangePassword` is true, so the existing guard keeps the person on the password form and every other route refuses the account until a password is set (technical). The password is set with `POST /session/password`, unchanged: at least 15 code points and the blocklist. A verified recovery link ends every other session of the account, and every successful `POST /session/password` ends every session but the one that set it.
- **Links last 1 hour, and an invite can be sent again** (settled with og-lab-be). Supabase Auth has one lifetime for every e-mail link, set to 1 hour. An account that has never set a password gets a new invite, not a recovery, from «Redefinir senha» and from «Esqueci minha senha», with the same answers (session v1, readings chosen 12).
- **An inactive account cannot be reset** (technical): `contracts/admin/v1/inactive.json` (409), because the link of the e-mail would not work for it. This replaces the Tech Lead's reading of «Gestão», temporary passwords and the password rule (2026-11-30) that an inactive account could be reset.
- **Staff contract v1 is amended in place, not bumped to v2** (technical). The repository's rule is byte-identical copies changed in both repositories together, merged close together and before the next «Deploy main» (workflow §9), and v1 was amended in place before («No admin acts on another admin», 2026-12-08). Nothing else reads `/admin`, so a v2 beside v1 would only keep a password-bearing answer alive. The session contract gains its two routes in v1 the same way; its earlier routes do not change.
- **Order of the work.** First this contract with its validators, mocks and the «Gestão» create and reset flows that must change with it (og-lab-fe); og-lab-be implements the routes and the e-mail templates from it, in parallel; then in og-lab-fe «Esqueci minha senha» and «Definir senha», for both invite and recovery.

Levels, plans and XP («Roles, plans and access by area», 2026-12-08) are paused: no access v1 screen is built until the owner says otherwise.

This amends «Gestão», temporary passwords and the password rule (2026-11-30) as to how an account gets its first password and how the team resets one, and «Sign-in returns, through a Worker proxy to og-lab-be» (2026-12-08), whose «Account creation by invitation is a later step» it carries out.

## 2026-12-09: Security review fixes, and a Turnstile captcha on «Esqueci minha senha»

Decided by: owner, who accepted every suggestion of the read-only security review of `main` (2026-12-09); the readings marked as technical are the Tech Lead's.

- **Turnstile is the one third-party script, on one page.** AGENTS.md forbids third-party scripts; the owner explicitly approved Cloudflare Turnstile on «Esqueci minha senha» (`/esqueci-senha`) and nowhere else, because anyone who knows a member's e-mail could otherwise spend that e-mail's recovery limit and the e-mail budget.
  - **What it loads, from where.** `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit` and the challenge frame from the same origin, only once the recovery page asks for them (explicit rendering, never at the app's start and never on another page), in managed mode, with the action `password-recovery`, the dark theme and the `pt-br` language.
  - **What it collects.** Turnstile runs its challenge in its own frame on Cloudflare's origin and reads signals of the browser and the connection (Cloudflare's Turnstile privacy addendum), not the page: it never sees the e-mail typed, sets no cookie on the app's origin and runs no ad or tracking. The page sends the single-use token it hands over with the request, og-lab-be checks it with `siteverify` and its secret key, and nothing else of Turnstile is stored by OG Lab.
  - **Why it is acceptable.** Cloudflare already serves the whole site, so no new party sees the visitor; the script runs only where a person asks for a recovery link; and it is held in place by the page's own CSP below. It is not analytics, and no other page may load it.
- **The contract** (`contracts/session/v1/`, owned here). `POST /session/password-recovery` takes exactly `{ "email", "captchaToken" }`, the token 1 to 2048 characters; a token Turnstile refuses (invalid, expired, used, another action or host) answers the new `password-recovery.captcha-failed.json` (400), one body whatever the e-mail, checked before the e-mail's limit and the account lookup, so a refused token never counts toward that limit (readings chosen 13). `siteverify` unreachable answers `unavailable.json`: the route fails closed. og-lab-be copies the folder byte for byte on its branch of the same name; the two pull requests ship together.
- **The recovery page's CSP** (technical). `dist/_headers` detaches the app's CSP on `/esqueci-senha` and `/esqueci-senha/*` and sends one that adds `https://challenges.cloudflare.com` to `script-src`, makes it the only `frame-src`, and replaces `trusted-types 'none'` with one policy, `oglab-turnstile`, which turns exactly Turnstile's script URL into a script URL and throws on anything else; `frame-ancestors 'none'`, the robots headers and everything else stay. Every link into and out of the page loads a new document (`reloadDocument`), so the looser policy never reaches another page and the page never runs under another's. A browser run of the built page with Cloudflare's test key showed the widget, the token and no CSP or Trusted Types violation. `npm run test:dist` fails a build that loses that block or widens it.
- **The site key at runtime** (technical). The key is public, but the repository holds no key: the app Worker serves `GET /app-config/captcha` (`{ "siteKey" }`, `no-store`) from its plain-text variable `TURNSTILE_SITE_KEY`, set on each environment's Worker in Cloudflare's dashboard, with the same key on both, since one widget covers both hosts and og-lab-be holds one secret key; `wrangler.jsonc` sets `keep_vars` so a deploy keeps it. Without a well-formed key the route answers 503 and the page says the check could not load. Cloudflare's documented test keys appear only in the tests and the MSW mocks.
- **`/definir-senha` under every spelling** (review L-3). Hosting now sends `Cache-Control: no-store` on `/definir-senha/*` too, so `/definir-senha/`, which renders the same page with the token, is never cached; the route is case-sensitive, so another case renders the not-found page and never reads a token. A redirect was not chosen: it would carry the token in a `Location` that caches may keep.
- **A missing hashed file is a 404** (review). `run_worker_first` adds `/assets/*`: the Worker answers a path the build does not have, which the assets binding fills with the SPA's index.html, with a bare 404 and `Cache-Control: no-store` instead of that page cached as immutable for a year, and asks the assets without conditional headers so a stale cache cannot be confirmed. Existing files keep their immutable caching.
- **HSTS with `includeSubDomains`** (review), without `preload`: every web host of `oglab.app.br` is https-only and the mail hosts (`send`, `rsend`) serve no web traffic. The room's `_headers` follows, as a test keeps the two equal. This amends «Sign-in returns, through a Worker proxy to og-lab-be» (2026-12-08) and «The v0 is published on Cloudflare» as to `includeSubDomains`; `preload` stays out, so the domain can still leave https.

This amends «Invites and password recovery by e-mail» (2026-12-08) as to the recovery request's body, and makes the one exception to AGENTS.md's «no third-party scripts».

## 2026-12-09: Public docs keep architecture and principles

Decided by: owner. og-lab-fe and og-lab-be are public open-source repositories, so their documentation keeps the architecture, the principles and what a contributor needs to run the project locally, including every secret and variable by name, never by value. The owner's runbooks (deploying by hand, the one-time setup in Cloudflare's dashboard and in GitHub, the API token's permission list, the first-deploy and sign-in checks, the optional `www` and Access steps, and the owner's Turnstile steps) and any operational numbers (rate-limit thresholds, quota figures, alert inventories) live outside the repository, with the owner. `docs/infra.md` and the README lose those parts, and `docs/infra.md` gains the list of secrets and variables by name; `CONTRIBUTING.md` and `CODE_OF_CONDUCT.md` (Contributor Covenant 2.1, official pt-BR translation, enforcement through the maintainer's GitHub account) are added. Earlier entries that point at a removed section keep their text. og-lab-be recorded the same decision in its own log.

## 2026-12-09: Política and Canais join the navigation; Discord categories mapped

Decided by: owner, as the community moves from its Discord server into the app; the layout reading is the Tech Lead's (technical).

- **«Política»** is a new main-navigation area. It receives the Discord categories «Políticas, Filosofias e Lutas» (with its forum «recortes-para-ataque-ao-fascismo»), «Hidra Popular Coletivo» and «Canais dos Membros OGLAB».
- **«Canais»** is a new main-navigation area: Discord-style conversation rooms of 4 to 10 people. It receives the voice channel «mesa de boteco». For now it is only the navigation item; no feature is designed yet.
- The Discord category **«Grupo da T.I.»** goes to «Comunidade», as a space for IT discussions.
- **The Discord message history is not imported**, for now, in line with "no member data is imported for now" («Roles, plans and access by area», 2026-12-08).
- The main navigation now lists, in order: Início, Academia OG, Discussões, Diários, Comunidade, Canais, Política, Biblioteca, Parceiros (`src/app/shell/navigation.ts`). Canais and Política are `UnavailableLabel`s, "Em breve", like every unbuilt area, and they are not in the access catalogue (`contracts/access/v1/`) yet: they enter it, in og-lab-fe and og-lab-be together, when they are built.
- **The bar takes one row from `2xl` (1536 CSS px), no longer from `xl`** (technical). At 1280 px the bar's content box is 1160 px wide, and the logo (79 px), the nine areas (806 px with their 20 px gaps) and the admin's session slot (356 px with `bruno.lima@example.com`), plus the bar's two 24 px gaps, need 1289 px. Even with every gap and the inset shrunk, about 112 px come back, not 129. Shrinking the navigation's type or truncating the e-mail is not allowed by the design system. So below `2xl` the navigation keeps its own centred row under the logo and the session slot, as it already did below `xl`; the Tab order (navigation before the session slot) and the 44 px target of every link are unchanged. Seen with Playwright as the mock admin: one row at 1536 px, two rows at 1280 and 1024 px, the navigation wrapping on its own rows at 375 and 320 px, with no horizontal scroll.

This amends «The main navigation follows the new area map» (2026-12-06) as to the list of areas and the width from which the admin's bar holds one row.

Later: see [docs/decisions/2026-12-27-politics-in-community.md](decisions/2026-12-27-politics-in-community.md) (Política leaves the menu and becomes one Comunidade tab; what this entry says of Política is deprecated).

## 2026-12-09: The navigation becomes a floating glass side menu

Decided by: owner, on the design canvas («Versão A — pílula flutuante», then the bar at the bottom for phones and the scroll on short windows, the same day); the contrast and interaction readings below are the Tech Lead's (technical).

- **The top-bar navigation is replaced by a floating menu of liquid glass** (`src/app/shell/SideMenu.tsx`), one list in two layouts switched at `md` (768 CSS px).
- **From `md`, a vertical pill** fixed to the viewport at the left edge (20 px), vertically centred, over the content. Collapsed, 66 px wide, icons only; expanded, 236 px, each icon followed by its name and, under an unbuilt area, «Em breve». It opens on a mouse hover and when focus enters it, closes when the mouse or focus leaves and on Escape, with focus kept where it was; on touch a tap on the pill toggles it and a tap outside closes it. The expanded pill overlays the content, which does not reflow. Taller than the window, it scrolls inside itself (at most 20 px from the window's top and bottom), with a thin, faint scrollbar.
- **Below `md`, an always visible bar at the bottom**, like a tab bar: 12 px from the left and right edges, 16 px from the bottom plus the safe area, each tab's icon above its 11 px name. «Em breve» is not drawn there but stays in each item's accessible name. It never expands. Its eleven items do not fit a phone, so it scrolls sideways, with a soft fade on each edge beyond which items lie and the current item scrolled into view.
- **Everything moves into it**, in order: Início, Academia OG, Discussões, Diários, Comunidade, Canais, Política, Biblioteca, Parceiros, a rule, then «Gestão» (admins only, as before) and «Sair», whose second line on the expanded pill is the signed-in e-mail. The icons are inline SVG in the repository (`MenuIcon`), drawn on the canvas; no dependency is added. Unbuilt areas stay plain "Em breve" text, never links or focus stops (NAV-02).
- **The top bar shrinks to the OG LAB logo**, with no green bar behind it. The shell keeps the menu off the content: from `md` a left padding puts the content 112 px from the window's edge; below `md` a bottom padding of 96 px plus the safe area keeps the bar off the last content.
- **The labels are always in the accessibility tree** (`sr-only` on the collapsed pill), so every item keeps its name in every state. Since the width hides nothing from assistive technology, no control carries `aria-expanded` (technical): a `nav` or a list cannot own that state, and a toggle button would add a focus stop the canvas does not have.
- **Contrast (technical)**: the canvas's fill, `oglab-green` at 50 %, keeps AA only over the page's dark margin, where the collapsed pill always lies (13.98:1 for `off-white`, 8.39:1 for `green-gray`). The expanded pill and the phone's bar lie over content, and at 50 % `green-gray` falls to 2.81:1 over a primary button. So their fill is 90 % (worst case, over `off-white`: 8.25:1 and 4.95:1), and the current item's gold tint is mixed into `oglab-green` opaque, so its gold name keeps 5.12:1 whatever lies under it. The canvas's gold (`#E6C36A`) is drawn with the `og-gold` token (`#E4C57B`), as the design system allows no other colour.
- **Scroll details (technical)**: the scroll never hands over to the page; items never shrink; the focus ring is drawn inside each item, so the scroll never clips it; the pill widens by its measured scrollbar width, so its items keep 44 px where scrollbars take room. Name and note fit the pill's 44 px rows, so expanding never changes the pill's height and an item never moves under the pointer that opened it.
- **Fallbacks**: without `backdrop-filter`, or under `prefers-reduced-transparency`, the fill is solid `oglab-green`; forced colours repaint the menu in system colours, drop the edge fades, and give the current item an outline in place of its ring. The pill's width transition (0.25 s) turns off under `prefers-reduced-motion`, through the global rule.

This amends «The main navigation follows the new area map» (2026-12-06) and «Política and Canais join the navigation; Discord categories mapped» (2026-12-09) as to where the navigation, «Gestão» and «Sair» live: the 2026-12-06 gaps of the bar and its plan of a later bottom tab bar for phones, and the 2026-12-09 rule that the bar holds one row from `2xl`, give way to this menu, since the navigation row is gone. The list and order of the areas are unchanged.

Later: see [docs/decisions/2026-12-27-politics-in-community.md](decisions/2026-12-27-politics-in-community.md) (Política leaves the menu and becomes one Comunidade tab; what this entry says of Política is deprecated).

Later: see [docs/decisions/2026-12-28-phone-layout.md](decisions/2026-12-28-phone-layout.md) (below `md` the bar that scrolled sideways becomes a tab bar on the bottom edge with four tabs and «Mais»).

## 2026-12-09: The final screens plan and the mosaic look

Decided by: owner.

- The canvas [«OG Lab — Telas: plano final de implementação»](https://claude.ai/artifact/Cjp4NPHV7xp6LK3pbGQVyN) is the single reference for the screens of Início, Diários, Denúncias and Perfil, on desktop, on phones and in their states (25 screens). Where it differs from the earlier «OG Lab — Diários» canvas, it wins.
- Those screens use the mosaic look: tiles with 32 px corners, 20 px padding and 10 px gaps, no drop shadow, filled in `#1F6B35`, `#2F5D46`, `#C9A24A` and `#16201A`; inner elements are pills with 22 px corners, 44 px tall. On desktop the content has the height of the side menu's pill and is centred like it, 531 px for members and 581 px for admins. No tile carries obvious information such as a section title, a counter or a tip. The rules are in [design-system.md](design-system.md#mosaic).

## 2026-12-09: Grow diaries v1

Decided by: owner. Specified in [specs/diaries.md](specs/diaries.md), contract `contracts/diaries/v1/` (not yet implemented by og-lab-be).

- **Text only** in the first version; photos come once storage strips metadata in og-lab-be.
- **A diary is one continuous feed in the style of Discord**: one text box, every member comments, older messages load on scroll. Its name, strains, visibility, public link and deletion live in a settings modal opened by the gear; a diary has no description or other free text.
- **New diary**: a name, one or more strains and the checkbox «Público por link», all editable later. Unchecked is visible to members only; checked is also readable without signing in. Visitors only read; commenting needs a member account.
- **A unique `@apelido`, required for every member**, asked on Início at the first sign-in for every member who has none, new or existing, in a required dialog with the public warning that cannot be skipped (nothing else in the app is usable until it is saved), and edited later in the profile; the new-diary form never asks for it. It is the only identity diaries show.
- **Search** by nickname, title and strain.
- **Messages**: the author edits (marked «(editada)») or deletes for good, with no placeholder; the diary's owner deletes others' messages and the whole diary, with a confirmation; an admin may also delete a whole diary, with the same confirmation. Actions are icons with tooltips: a flag to report, a bin to delete, a pencil to edit.
- **Reports have no reason.** «Gestão» › «Denúncias» lists the reported messages on the left and, on the right, the selected one with its text, diary, author, send time, first report and reporters, and the actions: ignore, delete the message, or suspend the author for 7 days, 30 days or with no limit, with a recorded reason, through the existing account standing («Sem prazo» is the `banned` standing).
- **One pinned diary per member**, their own or someone else's; pinning another replaces it, with a short notice. It is the Início's «Diário fixado» tile; the diaries list has no «Fixados» filter.
- **Reserved nicknames**: no `@apelido` that suggests a staff role or official authority, in any gender form (admin, moderador, suporte, gestor, equipe, oficial, dono, fundador, diretor and the others listed in [specs/diaries.md](specs/diaries.md#reserved-nicknames)), nor any that starts with `oglab`, `admin` or `suporte`, compared after lower-casing and removing accents, `.`, `_` and `-`. Community names such as breeder or mestre stay allowed. The list is kept in one place in og-lab-be and is easy to extend.
- **No notifications** for now.
- **Access**: Diários' rules in the access catalogue open it to the basic plan (`view`, `participate` and `create-space` for `novato` on `basic`), changeable in «Gestão».
- **Later, outside v1**: an allow-list of sites and APIs, each with a key and a limit, that may read public diaries as a showcase. The public API is designed with it in mind.

## 2026-12-09: Public diaries are listed and readable without a session

Decided by: owner.

- A public diary is readable without signing in by its link and is listed at `/public/diaries`, no longer reachable only by its link.
- The public page and the public API show only the `@apelido`, never a real name or an e-mail. They stay out of indexes (`robots.txt`, robots meta, `X-Robots-Tag`, crawler user agents refused) and have a per-IP rate limit.

This amends «No indexing and no AI crawlers» (2026-12-06) as to "a public diary will be reachable only by its link"; the no-indexing rules themselves are unchanged.

Later: closed until the impact assessment is done, then back by link only with no list («Public diaries are closed until the impact assessment is done (LGPD)», 2026-12-22).

## 2026-12-09: The profile, the pronoun greeting and a new password rule

Decided by: owner. Specified in [specs/profile.md](specs/profile.md) and [specs/home.md](specs/home.md), contract `contracts/profile/v1/` (not yet implemented by og-lab-be).

- **Profile**, opened from the initials avatar at the top right: the name (members only see it), the `@apelido` (public, with a visible warning saying so), the pronoun (ela, ele or elu) and the password change, which moves here from its own page.
- **The pronoun drives the Início greeting**: «Seja bem-vinda», «bem-vindo» or «bem-vinde». The pronoun field also joins sign-up later.
- **Início in mosaic**: the greeting, the pinned feeds of Discussões and Comunidade with a gold dot for news, the notice board that admins edit, whose notices last 24 hours, and the member's one pinned diary.
- **New password rule for the whole app**, delivered with the profile and enforced in the app and in og-lab-be: at least 8 characters with an uppercase letter, a lowercase letter, a number and a special character. The 72-byte limit and the existing refusals (blocklist, e-mail, name, «oglab») stay. Changing Supabase Auth's own password policy is a separate step that needs the owner's OK.

This amends ««Gestão», temporary passwords and the password rule» (2026-11-30) as to the 15-character minimum with no composition rule.

## 2026-12-10: No «Sair» inside the nickname dialog

Decided by: owner. Specified in [specs/home.md](specs/home.md#first-sign-in-the-nickname).

- The `@apelido` is required: the dialog that asks for it at the first sign-in offers no «Sair», and nothing in the app, the menu and «Sair» included, is usable until a nickname is saved.

This amends the 2026-12-09 specification of the dialog ([specs/home.md](specs/home.md)), which kept «Sair» reachable inside it; «Grow diaries v1» (2026-12-09) already said nothing else in the app is usable until the nickname is saved, and stands.

## 2026-12-10: Members edit their own «Nome»

Decided by: owner. Specified in [specs/profile.md](specs/profile.md).

- A member edits their display name («Nome») in the profile, as the profile specification of 2026-12-09 proposed, and admins keep «Renomear» in «Gestão». This closes the profile's open question.

## 2026-12-10: The notice board's contract

Decided by: owner. Specified in [specs/home.md](specs/home.md#notice-board), contract `contracts/home/v1/` (not yet implemented by og-lab-be).

- **A notice** has a title of 1 to 80 characters, a text of 1 to 500 characters, a publication date and an expiry. The text is plain text: `http` and `https` links become clickable when shown, found by the app on display; no HTML, markdown or image.
- **24 hours** from publication, computed by og-lab-be; editing does not restart them. Reading returns only the valid notices, newest first.
- **No limit** on simultaneous notices. Início's tile shows the 3 newest, each with its title, date and a two-line summary; clicking one opens it whole, and «Ver todos» lists every valid notice.
- **Only admins** create, edit and remove notices; members only read.

## 2026-12-10: Community rules on the greeting tile, accepted per version

Decided by: owner. Specified in [specs/home.md](specs/home.md#community-rules), contract `contracts/home/v1/` (not yet implemented by og-lab-be).

- The welcome and the rules brought from Discord do not go on the notice board, whose notices disappear in 24 hours. They become the community rules, opened from an alert-icon button («Regras da comunidade») in the top right corner of Início's greeting tile.
- Admins edit the text; every published change is a new version. og-lab-be records each member's acceptance per version.
- The button shows the alert while the member has not accepted the current version, and stays without it for rereading once accepted; a new version brings the alert back.
- By default accepting does not block the app. That default awaits the owner's confirmation (open question in [specs/home.md](specs/home.md#open-questions)).

This amends «The profile, the pronoun greeting and a new password rule» (2026-12-09) and the 2026-12-09 Início specification as to where Discord's welcome and rules land: on the community rules, no longer on the notice board.

## 2026-12-10: Início's first delivery shows empty tiles for areas that do not exist yet

Decided by: owner. Specified in [specs/home.md](specs/home.md#first-delivery).

- Início is built right after its contract, before Diários, Discussões and Comunidade. Until the Diários page exists, «Diário fixado» reads «Nenhum diário fixado.» with no «Ver diários» link; until Discussões and Comunidade have contracts, «Feeds fixados» reads «Nenhum feed fixado.».

## 2026-12-10: Accepting the community rules does not block the app

Decided by: owner. Specified in [specs/home.md](specs/home.md#community-rules), contract `contracts/home/v1/` (readings chosen 8, unchanged).

- A member who has not accepted the current version of the community rules keeps using the whole app; only the alert on the greeting tile's «Regras da comunidade» button reminds them. No route refuses such a member, and no required dialog asks for the acceptance.
- This closes the open question of [specs/home.md](specs/home.md#open-questions) and confirms the default of «Community rules on the greeting tile, accepted per version» (2026-12-10).

## 2026-12-10: Início and the profile built against the mocks

Decided by: Tech Lead (technical), within the specifications of [specs/home.md](specs/home.md) and [specs/profile.md](specs/profile.md).

- **The mosaic grid starts at `lg`** (1024 CSS px), not `md`: at `md` the content box, past the side menu, leaves the 5-column notice tile about 250 px wide. Below `lg` the tiles stack in the spec's order (greeting, pinned feeds, notices, pinned diary). Each row is at least the canvas's height (140/171/200 px for members, 150/191/220 px for admins) and grows rather than clipping, so large text and three long notices never overflow.
- **The mosaic's colours join the tokens** as `tile-green`, `tile-deep-green`, `tile-gold`, `tile-dark` and `tile-dark-edge` (the dark tile's border). The canvas's gold dot is drawn with `og-gold`, as the side menu does.
- **The nickname dialog stands over every signed-in page**, not only Início, so a deep link (`/gestao`, `/perfil`) cannot bypass it. It is the kit's `Dialog` without `onDismiss`, which makes it required.
- **Dates** of notices and rules are shown in Brasília time (`America/Sao_Paulo`), the community's.
- **The password rule of 2026-12-09 is enforced as the person types** in the profile, the forced change and «Definir senha» (`src/features/auth/passwordRule.ts`): «a number» is any Unicode number (`\p{N}`) and «a special character» anything that is neither a letter nor a number, a space included.
- `/profile` and `/home` join the backend prefixes of the dev proxy and the hosting Worker (`src/lib/apiPaths.ts`, `wrangler.jsonc`).

## 2026-12-10: The display name, an account without a name, and the password rule's exact characters

Decided by: owner. Specified in [specs/profile.md](specs/profile.md) and [specs/home.md](specs/home.md#first-sign-in-the-nickname); contracts `contracts/profile/v1/` and `contracts/session/v1/` updated.

- **«Nome» is 1 to 64 characters** (UTF-16 code units, Zoom's limit), the same as admin v1's account name, in the profile and wherever a member sets it. This replaces the 1 to 80 of the profile specification of 2026-12-09.
- **An account without a name** reads `displayName: ""` from `GET /profile` (`profile.unnamed.json`), never `null`. The first sign-in's required dialog then asks for «Nome» (required, 1 to 64) together with the `@apelido`; an account that has a name sees only the `@apelido`.
- **The password rule's characters, exactly**, after NFKC: an uppercase letter is `\p{Lu}`, a lowercase letter `\p{Ll}`, a number any `\p{N}`, and a special character any code point that is not a letter, a number or a space (`[^\p{L}\p{N}\p{White_Space}]`). A space is no longer a special character. `contracts/session/v1/README.md` now describes the rule, at least 8 code points and at most 72 UTF-8 bytes with the four kinds of character, so og-lab-be applies it identically on every route that takes a new password.

This amends «The profile, the pronoun greeting and a new password rule» (2026-12-09) and «Início and the profile built against the mocks» (2026-12-10) as to the length of «Nome» and what a special character is.

## 2026-12-10: A server refusal that names no field gets one general message

Decided by: owner. Specified in [specs/home.md](specs/home.md#notice-board) and [specs/profile.md](specs/profile.md).

- `invalid-input.json` of `contracts/home/v1/` and `contracts/profile/v1/` stays as it is, naming no field. The app checks every field before sending; when og-lab-be still refuses, the dialog or tile that sent the request shows «Não foi possível salvar. Confira os campos.».

## 2026-12-10: The community rules button is always on the greeting tile

Decided by: owner. Specified in [specs/home.md](specs/home.md#community-rules).

- The «Regras da comunidade» button shows on the greeting tile even while no version of the rules was ever published. It then has no alert, and its dialog says «As regras ainda não foram publicadas.»; admins still get «Escrever regras» there.
- The rules' limit of 10 000 characters may change later.
- Every change of the rules asks every member to accept again. Today the button's alert is the only reminder; once a notification system exists, a change will also send each member a notification asking to accept again.

This amends «Community rules on the greeting tile, accepted per version» (2026-12-10) as to members seeing no button while no version exists.

## 2026-12-10: The notice board will become admin-written notifications

Decided by: owner.

- Later, the notices of Início's board become notifications that admins write in a «Gestão» menu, built together with the notification system. Until then, admins keep creating, editing and deleting notices on the board's own tile ([specs/home.md](specs/home.md#notice-board)).

## 2026-12-10: Layout stability

Decided by: owner (the rule), Tech Lead (how). Specified in [design-system.md](design-system.md#layout-stability).

- Nothing changes size or jumps while a page is used. The owner saw «Pronome salvo.» appear inside the profile's pronoun tile on a wide desktop and make it taller, pushing the password tile beside it.
- **Messages have room from the start**: status lines, request alerts and field errors take reserved room, as tall as the longest message each can show, from the first render (`ReservedMessage`). Saving, failing or typing never changes a tile's or a dialog's height. This amends «Section states» only for the mosaic screens and dialogs; the older screens (Academia OG, «Gestão»'s pages) follow it when they are next reworked.
- **Placeholders have the content's height**: a mosaic tile that loads is drawn with its loaded layout and still placeholders; a body whose height depends on the reading (the notice board) keeps the room of its fullest state in every state, empty and failed included.
- **Dialogs scroll inside**: title and buttons pinned, only the body scrolls, for every `Dialog`, `ConfirmDialog` and `FormDialog` of the app. A dialog's refusal shows in a compact alert box instead of a padded `Panel`.
- **No horizontal scroll and no sideways shift**: `scrollbar-gutter: stable` on the page.
- **Tested widths**: 360, 768, 1024, 1440 and 1920 CSS px, and short windows (1366 × 768; 360 × 640 for dialogs), with component tests (`expectStableLayout`) that fail when a tile or dialog changes shape on a status or an error.

## 2026-12-10: «Início» in the side menu is a link

Decided by: owner.

- The home page exists (the mosaic Início), so the side menu's «Início» is a link to `/` in every variant of the menu, the published one included, current (`aria-current="page"`) only on the home page itself. Every other area without a page stays "Em breve".

This amends «The v0 is published on Cloudflare, in production and beta» (2026-12-07), whose menu had every area "Em breve", Início included.


## 2026-12-10: No page scroll from 768 px

Decided by: owner (the rule), Tech Lead (how). Specified in [design-system.md](design-system.md#layout-stability), «No page scroll from `md`».

- The owner refused «Perfil» scrolling on a desktop (about 1054 × 775): reserved room under the fields pushed «Pronome» below the fold.
- From 768 CSS px (tablet and desktop) the whole screen fits the current window at any common height, 1366 × 768 and 1024 × 768 included: the app's shell is `100dvh` and the page never scrolls. Sizes, spacing and proportions adapt to the room (grid rows that share the height, tighter spacing on short windows).
- Content that grows (the notice board, the rules' text, lists, later the diaries) scrolls inside its own card, never the page.
- Below 768 px (phones) the page scrolls as before, never sideways.
- «Layout stability» still holds: saving or an error never changes a card's size. Reserved rooms shrink to what messages need: `text-sm` messages, one message line per tile form, the new password's long errors in that line.
- This amends «Layout stability» (2026-12-10) as to `scrollbar-gutter: stable`, now kept only below 768 px, and the Mosaic's desktop height of 531 and 581 px (decisions, 2026-12-09), replaced by the window's own height.

## 2026-12-11: The side menu is level with the cards

Decided by: owner (the rule), Tech Lead (how). Specified in [design-system.md](design-system.md#sidemenu-srcappshellsidemenutsx).

- From 768 px the side menu's top is level with the top of the first row of cards and its bottom with the bottom of the last row, on every screen, at any window height. It is no longer centred in the window: it is taller, its icons spread over its height, «Sair» at its foot.
- Done by structure, not numbers: the shell is a grid (the menu's column and the content's column), and the banner a subgrid of it, so the menu sits in the content's row.

## 2026-12-11: Filled cards, fields and buttons, with no coloured borders

Decided by: owner. Specified in [design-system.md](design-system.md#colour-tokens).

- No card has a dark fill with a coloured border (the notice board and «Senha» had). Every card, panel and dialog is a filled token surface (`forest-green`, the tile greens, gold, `alert-surface` for errors) with no border of another colour; so are the elements inside cards (notice rows, chips, empty states).
- Outlined buttons turn tonal: the secondary is a filled 12 % `off-white` tint, the `danger` the filled `alert-surface`.
- Fields are filled (`off-white`, `plant-black` text) with no coloured border: at least 3:1 against every card (WCAG 1.4.11), focus shown by the `og-gold` ring, and an error shown by its message with an alert mark, never by colour alone.
- Tile rows follow their content instead of splitting the height equally; small cards stay compact and the room left goes to the card with a list or stays empty in its column. Empty states are centred with an icon and a line of guidance; each card's action sits at its foot on the right.

## 2026-12-11: Roboto, with OpenDyslexic as a reading option

Decided by: owner.

- Roboto replaces Space Grotesk and Inter across the app, text and headings, self-hosted (`@fontsource-variable/roboto`); the old font packages are removed. The text logo «OG LAB» is set in Roboto too (it was Space Grotesk), until its SVG arrives.
- The account menu (the avatar) offers OpenDyslexic (`@fontsource/opendyslexic`, OFL-1.1, self-hosted) as the reading font. It loads only when chosen.
- The choice is kept per device, in `localStorage`; there is no profile field for it, so **syncing it between devices is left for later**, when og-lab-be has a place for it.
- No font from Google Fonts or a CDN: the rule of no third-party script or resource stands.

## 2026-12-11: OpenDyslexic takes Roboto's room, and Perfil's cards reach the menu's foot

Decided by: owner (the rules), Tech Lead (how). Specified in [design-system.md](design-system.md) ("OpenDyslexic calibration" and "Distribution inside tiles").

- Switching to OpenDyslexic keeps text close to Roboto's room, with Roboto's line height and «No page scroll» unbroken. OpenDyslexic gets its own `@font-face` rules, scaled with `size-adjust` and Roboto's ascent and descent; its very wide space is left to Roboto. No extra letter or word spacing.
- **The scale is 80 %** (owner, 2026-12-11, chosen against 70, 87 and 94 % in a prototype with the real fonts), 76.6 % for the bold, the same ratio. A typical line runs about 22 % wider than in Roboto, the letters nearly as tall (x-height 85 %). The first calibration, 70 %, held lines within ~10 % but made the letters too small. Where the wider text needs more lines, a tile scrolls inside rather than the page (likeliest: «Nome e apelido» at 1024 × 768).
- The side menu's foot and the cards' foot meet on every screen, Perfil included. Of the two ways offered, the cards fill the height, not a menu as short as the content: the menu then keeps its height on every screen, and Início's rows and Gestão's lists, which already fill it, are unchanged. On Perfil the left column's two rows share what is left equally, «Senha» spans both, and each footer sits at its card's base. This amends the entry «Filled cards, fields and buttons» of 2026-12-11 as to «the room left … stays empty in its column». On a very tall window the stretched cards hold more empty room than the third that «Distribution inside tiles» aims for; the alignment rule wins there.

## 2026-12-11: The brand files live in the repository; the logo on screen is deferred

Decided by: owner. Specified in [design-system.md](design-system.md) ("Brand files").

- The four logo files the owner sent are kept in `src/assets/brand/`: colour, white and black one-colour (transparent), and colour on black, each as a 1024 px master, with the colour logo's 1x/2x/3x sizes for the menu, the phone's banner and the auth panel. Like every image the project keeps, they hold no metadata.
- **Deferred**: where the logo goes on screen and in which form were put off by the owner on 2026-12-11, for a later proposal (a first one, at the top of the side menu, read poorly at that size). The app keeps the text «OG LAB» (`BrandMark`); the brand files stay in the repository for that proposal.

## 2026-12-11: Diários side by side, messages in bubbles, the toothed gear

Decided by: owner (the layout, on the [«Diários» prototype](https://claude.ai/artifact/5M6ZXthV6sZCbEtWvuuzJV), options B for the list and C for the messages), Tech Lead (how). Specified in [specs/diaries.md](specs/diaries.md) and [design-system.md](design-system.md#diários).

- **Side by side from `md`.** `/diarios` and `/diarios/:id` show the list (five columns) and the open diary (seven) in two tiles as tall as the window, with no page scroll; the list's item of the open diary is marked. `/diarios` opens the list's first diary there. Below `md` the list and the diary are separate screens, and the diary has «Diários» to go back.
- **On a phone the diary takes the window's height** between the banner and the menu bar; the feed scrolls inside the tile and the text box stays in view under it.
- **Messages are bubbles** with the author's avatar, the reader's own in green, the newest at the bottom, older ones loading as the reader scrolls up. A divider names each day, **always as dd/mm/aaaa**: never «hoje», «ontem» or a weekday. A bubble shows only the time (HH:MM), and the list's last activity is dd/mm/aaaa too. Dates are São Paulo's.
- **A message's actions** («Editar», «Apagar», «Denunciar»), only those the reader may use, sit beside the bubble and show on hover and focus; on touch, a tap on the message shows them.
- **The gear is a toothed gear**, as on the prototype: it replaces the sun-like «settings» icon everywhere (the «Gestão» item of the side menu included).
- **The phone's menu bar** fades the edge that has more items while it scrolls, and opens with the current tab centred (amends «Scroll» under SideMenu in design-system.md).
- Short notices after an action («Diário criado.», «Denúncia enviada») are a toast at the window's foot, over the page, so nothing moves.
- Divergences left for later: Início's «Diário fixado» tile does not read `GET /diaries/pinned` yet; the public page and «Gestão› Denúncias» are the second part of Diários.

## 2026-12-11: Diários part 2: the public pages read-only with no way out, «Denúncias», the pinned tile, authors' colours, «@» from Roboto, the text box's line

Decided by: owner (the public page's version, the «@» and the text box's line; the layout, on the [part 2 prototype](https://claude.ai/artifact/Q4aHVxYT81mxgQdXoRyzCA)), Tech Lead (how). Specified in [specs/diaries.md](specs/diaries.md), [specs/home.md](specs/home.md) and [design-system.md](design-system.md#diários).

- **The public pages, adopted version: read-only, with no navigation out.** `/public/diaries` and `/public/diaries/:id` are the members' Diários page with everything else taken away: no side menu, no menu bar, no avatar, no account menu, no «Entrar», and no link anywhere except between the public list and a public diary. «OG LAB» in the banner is plain text. From 768 px the list (five columns) and the diary (seven) sit side by side; on a phone they are separate screens, with «‹ Diários públicos» to go back. In place of the text box: «Diário público, somente leitura.». A visitor sees only the `@apelido`, the title, the strains, the last activity (dd/mm/aaaa) and the feed (day dividers dd/mm/aaaa, HH:MM on each bubble), with no action on a diary or a message; the search filters the list as on the members' page. A private or unknown diary reads «Diário não encontrado.», the same for both, and any other address under `/public` is the not-found page, whose only link goes to the public list.
- **The alternative kept on record**: the same page with an «Entrar» button in the banner and in place of the text box («Para comentar, entre com sua conta de membro.», as the spec of 2026-12-09 had it). Not adopted, because the owner wants no navigation out of the public page.
- **The public pages load apart from the members' app.** `src/main.tsx` loads `PublicApp` (its own chunk, a query cache and the public routes only) for any address under `/public`, and the members' `App` for anything else. The public pages never mount the session client, `AuthProvider` or the shell, call only the public `GET` routes through their own client (`src/lib/publicHttp.ts`: no token, `credentials: 'omit'`, no redirect, no cache), and render every text as text. `npm run test:dist` fails a build whose public chunks import the members' code. `robots.txt`, the robots meta and `X-Robots-Tag` (the `/*` rule of `_headers` for the pages, the hosting Worker for `/diaries/public`) stay as they were.
- **«Gestão» › «Denúncias»** (admins only, `/gestao/denuncias`): the reported messages, newest report first, beside the message chosen with its diary, author, dates and reporters, and «Ignorar», «Excluir mensagem» (confirmation) and «Suspender @apelido» (7 dias, 30 dias, Sem prazo; a required «Motivo»; «Excluir a mensagem também»). An author who is an admin gets no suspension, only a note. Separate screens on a phone; a toast after each action.
- **Two additions to `contracts/diaries/v1/`** (not implemented by og-lab-be yet, so cheap to change): the report entry's `author` gains `isAdmin`, so the app offers no suspension og-lab-be would refuse; and `suspend` takes `deleteMessage`, since a suspension closes the reports and a separate `delete-message` would then answer `not-found.json`.
- **Início's «Diário fixado»** reads `GET /diaries/pinned` and, for its last message, the newest page of `GET /diaries/{id}/messages`; the whole tile links to the diary. With no pin: «Nenhum diário fixado.» and «Ver diários». This ends the first delivery's empty tile (2026-12-10).
- **«@» comes from Roboto in OpenDyslexic** (option A of the prototype): the faces' `unicode-range` also leaves out U+0040, as it does the space. OpenDyslexic's «@» is drawn small, and at 80 % it shrank below the letters of every `@apelido`. Option B (OpenDyslexic's own «@», scaled up) was not chosen.
- **Each author has a bubble colour** (owner, 2026-12-11, relayed after the prototype): a stable hash of the `@apelido` picks one of eight dark tones made from the tokens, the same in every diary and on every reload, the avatar in the same tone, each keeping the bubble's text at WCAG AA (measured in a test). The reader's own bubble loses its green tint and takes its tone like anyone's; part 1 needs no other mark, since only the reader's own messages offer «Editar». This amends «Diários side by side, messages in bubbles» (2026-12-11) as to «the reader's own in green».
- **The text box's line takes no room until it speaks.** The line under a diary's text box no longer reserves the height of its longest message (about three lines at 320 px in OpenDyslexic): it shows only for an error or the count near the limit, and the feed gives way to it inside the tile, which keeps its size. This amends «Layout stability» (2026-12-10) for that line only.

- **`create-space` on Diários** (added after the PR above merged, to match og-lab-be's migration 20261211120000): `contracts/access/v1/` lists the area's and the page's actions as `view`, `participate`, `create-space`, `moderate`, seeds `view`, `participate` and `create-space` for `novato` on `basic` with no `moderate` rule, and the app shows «Novo diário» only when `GET /access/me` allows `create-space` (its room kept, invisible, while that reading is under way; none when it fails).

This amends «Public diaries are listed and readable without a session» (2026-12-09) as to the visitor's «Entrar» on the public page.

## 2026-12-11: The hosting Worker keeps the public diaries API sessionless, cookieless, CORS-free and uncached

Decided by: owner (the public routes gain no cookie, CORS or cache), Tech Lead (how). Recorded in [infra.md](infra.md#api-proxy).

- og-lab-be now serves `contracts/diaries/v1/` (og-lab-be #30), and the Worker already forwards `/diaries` and `/diaries/*` (`run_worker_first`, `apiPathPattern`). The public routes, `/diaries/public` and below, are called by anyone, so the Worker no longer relies on og-lab-be alone for what the contract promises there.
- **On the way in** it deletes the browser's `Cookie` and `Authorization`: a public read never reaches og-lab-be tied to a session, even though the app already sends it with `credentials: 'omit'`.
- **On the way out** it deletes every `Set-Cookie` and every `Access-Control-*` header and always sets `Cache-Control: no-store`, whatever og-lab-be sent. The member diary routes keep their cookies, token and og-lab-be's `Cache-Control` as before.
- A later allow-list of keyed sites (contract rule 10) is a contract change that reverses the CORS part of this entry on purpose.

## 2026-12-11: `/access` is forwarded to og-lab-be

Decided by: owner (2026-12-11, after «Novo diário» did not show in beta), Tech Lead (how). Recorded in [infra.md](infra.md#api-proxy).

- «Novo diário» shows only when `GET /access/me` allows `create-space` on `diarios`, and hides when the read fails. `/access` was not a backend prefix here, so `/access/me` fell to the SPA's index.html and every read failed, admins' included.
- `/access` joins `apiPathPattern` (the dev proxy and the Worker's `isApiPath`) and `assets.run_worker_first` (`/access`, `/access/*`), as `contracts/access/v1/` reading 14 asks of the change that first calls it. og-lab-be serves `GET /access/me` from og-lab-be #32; the `/admin/access` routes come later and are forwarded by the same prefix.
- `/access` answers get the API proxy's headers and `Cache-Control: no-store` when og-lab-be sets none, like `/profile` and `/home`; no app route may start with `/access` (`/acesso` is not one).

## 2026-12-11: Selection by fill, not by a coloured border; «Diário fixado» in two columns

Decided by: owner (2026-12-11, testing Diários on Windows), Tech Lead (how). Recorded in [design-system.md](design-system.md#mosaic).

- **Selection is a subtle change of background**, never a coloured border, ring or inset shadow. Diários' open row loses its `og-gold` inset ring and keeps its lighter fill (`off-white` at 14 %). The rest of the app (the «Denúncias» rows, the side menu's current item, the account menu's ring on `/perfil`, the pressed `IconButton`, the menu bar's indicator) moves to the rule in a follow-up pull request; the focus ring is not a selection and stays.
- **Início's «Diário fixado» uses proposal A («Duas colunas»)** of the canvas: the diary on the left, the last message in a dark bubble on the right, cut at three lines, with the date and the time (`formatDiaryInstant`, «dd/mm/aaaa HH:MM», the format «Denúncias» already used; the comma drawn on the canvas is only illustration).
- **The diary's text box shows no scrollbar before it needs one.** Its height now adds its border to `scrollHeight`; the 2 px it lacked made Windows draw a scrollbar on the empty box.

## 2026-12-11: «Gestão» becomes a panel, every action in a dialog

Decided by: owner (proposal P1 «Painel com resumo» of the canvas, and «Só a lista, sem filtros»), Tech Lead (how). Recorded in [design-system.md](design-system.md#gestão).

- **`/gestao` is a panel in the mosaic look**, with no visible title (the h1 is for screen readers) and its tiles level with the menu's pill: «Pessoas» (seven columns: search, the list and the pages), and on the right «Denúncias» (gold while any report is open), «Cargos» (chips with how many hold each role) and «Aulas ao vivo». No page scroll from 768 CSS px; a tile that runs out of room scrolls inside.
- **Every action opens a dialog over the panel**: «Nova pessoa»; the person's record (720 px: name, roles, the live classes the person sees, and the account's actions); a role (rename, delete, «Novo cargo»; a deletion that would leave a class with no role is refused, with «Editar acesso das aulas»); the access of all live classes (640 px) with one «Salvar»; a reported message (600 px); and the suspension. A toast says each result.
- **No status filters or counts in «Pessoas»** (owner's choice): the list stays the order og-lab-be answers, so neither og-lab-be nor `contracts/admin/v1/` changes.
- **`/gestao/pessoas` and `/gestao/denuncias` stay** as full screens the panel leads to, with «← Gestão». `/gestao/cargos` and `/gestao/aulas-ao-vivo` lead back to the panel; the «Gestão» navigation bar is gone.
- **The temporary password section leaves the design system**: invites and resets go by e-mail since «Invites and password recovery by e-mail» (2026-12-08).
- Dates in «Gestão» use «dd/mm/aaaa HH:MM», as «Denúncias» and «Diário fixado».
- The open row of «Denúncias» loses its `og-gold` inset ring and keeps its lighter fill, as «Selection by fill, not by a coloured border» (2026-12-11) asks; the side menu, the account menu, the menu bar and `IconButton` stay for their own pull request.

This replaces «One «Gerenciar» per person» (2026-12-01): a person's row now opens the record, and roles are managed from the panel.

## 2026-12-11: OpenDyslexic is ready before the first render

Decided by: owner (the request: find the real cause of Perfil's shift when saving the pronoun), Tech Lead (the cause and the fix). Recorded in [design-system.md](design-system.md) ("Type" › "Reading font").

- **The cause.** The pronoun's «Salvar» changes no tile: measured at 1366 × 768 with OpenDyslexic, the tiles keep their size through the save. What moved them was the reading font. `main.tsx` started `applyReadingFont` without awaiting it, so the first render was laid out with Roboto's metrics and, a frame later, again with OpenDyslexic's once its stylesheet and faces arrived: «Nome e apelido» grew 10 px and «Pronome» lost 10 px. `test:layout` blamed the save whenever the swap landed between its two measures, which is why it came and went (og-lab-fe #38 and #43).
- **The fix.** `main.tsx` awaits the reading font before the first render, and `applyReadingFont` settles once OpenDyslexic's regular and bold faces have loaded, for at most 1.5 s. Roboto readers wait for nothing. This affects every page read in OpenDyslexic, not only Perfil.

## 2026-12-12: An open diary's feed refreshes itself by asking what changed

Decided by: owner (the request: messages must show up without a reload, on the free plans, and the choice of «Etapa 1: versão do feed + polling» over WebSocket for now), Tech Lead (the design). Recorded in [`contracts/diaries/v1/`](../contracts/diaries/v1/README.md) (readings chosen 15) and [docs/specs/diaries.md](specs/diaries.md) («Messages»).

- **What changes.** `GET /diaries/{id}/changes?since=` and `GET /diaries/public/{id}/changes?since=` answer what was posted, edited and deleted in a feed since a `feedVersion`, so the app never reads its pages again to stay current. The feed reads the version before its newest page, so a change between the two is seen twice rather than missed.
- **How often.** Only while the page is visible: every 5 s for 2 minutes after a change, then every 15, 30 and at most 60 s while nothing happens (`freshnessDelayMs`); at once when the page shows again; nothing while it is hidden. A failure waits a minute; a gone diary stops it. Each ask costs one og-lab-be request, so a reader costs about 180 to 720 requests an hour instead of a full refetch of every page; the free plans' daily quotas are the budget.
- **What the reader sees.** A message from someone else joins the feed and is announced politely («1 nova mensagem.»); a reader scrolled up keeps their place and gets «Novas mensagens» to jump to the end; the open diary is marked read as messages arrive, so its gold dot stays off.
- **Not now.** No WebSocket, Server-Sent Events or Supabase Realtime: the browser still talks only to og-lab-be, and every message it shows comes through a route that decides the reader's access again. A push channel through a Durable Object stays the next step if the polling's share of the quotas grows.

## 2026-12-12: «Dados», a staff screen of the app's data, starting with «Saúde»

Decided by: owner (the request, the plan approved on 2026-12-12 and «data with cache rather than live refresh»), Tech Lead (how). Recorded in [design-system.md](design-system.md#dados) and [`contracts/data/v1/`](../contracts/data/v1/README.md).

- **Where.** «Dados» joins the side menu's session group after «Gestão», for admins only, with an icon of two game dice. `/dados` leads to «Saúde» (`/dados/saude`); «Insights» (`/dados/insights`) waits for its routes, which come in the plan's next steps.
- **«Saúde»** reads four routes of `contracts/data/v1/` (og-lab-be serves them from Cloudflare's Analytics Engine and GraphQL APIs): the golden signals and traffic of one environment over one period, the routes, the probes' availability and today's share of the free plan. `/admin` is already forwarded to og-lab-be, so the dev proxy and the hosting Worker need no change.
- **No live refresh.** Each read costs two Worker requests of the free plan, so the app keeps each answer 60 seconds and reads again only when the screen opens, the environment or period changes, or «Atualizar» is pressed; never on a timer, on focus or on reconnecting. og-lab-be keeps no server cache, since a cache inside the Worker saves no Worker request.
- **Charts** are drawn in HTML, with no chart library: one series per chart, the numbers also in a screen-reader table, and errors on their own scale rather than on a second axis.

## 2026-12-12: «Dados», phase 2: «Erros» in «Saúde»

Decided by: owner (approved the plan's decision 1, «stack of our own code in logs»), Tech Lead (how). Recorded in [design-system.md](design-system.md#dados) and [`contracts/data/v1/`](../contracts/data/v1/README.md).

- «Saúde» gains **Erros** (`GET /admin/data/health/errors`): the period's 5xx answers grouped by failure class, the backend's own frames and route, and the newest ones with the request id that finds each in og-lab-be's Workers Logs and the version that answered. Never a message or a stack beyond those frames.
- The tile is gold while there is any 5xx in the period, like «Denúncias» with open reports.

## 2026-12-12: «Dados», phase 2b: the members' app reports its own errors

Decided by: owner (approved the plan's decision 2, «browser error capture»), Tech Lead (how). Recorded in [`contracts/telemetry/v1/`](../contracts/telemetry/v1/README.md), [design-system.md](design-system.md#dados) and `src/lib/clientErrors.ts`.

- **What is sent.** On an uncaught error or an unhandled rejection, the members' app (`main.tsx`, never the room or the public pages) posts `POST /telemetry/client-errors` with the error's class, at most five of the app bundle's own frames (`<origin>/assets/…`: function, file and line), the page as a route template (every segment that is not a plain word becomes `:id`) and whether it was a rejection. Never a message, a URL, a query string, a value a person typed or a frame of the browser, an extension or another origin. At most five reports per page load, each once; a failed send is dropped and never reported in turn.
- **Not a tracker.** The report goes to og-lab-be alone, on the app's own origin and with the session's token, like every request of the app; og-lab-be refuses it without an active member, writes it to its own Analytics Engine dataset and shows it in «Saúde» › «Erros» › «No navegador». No third-party script or service is added, so the rule against analytics and trackers stands unchanged.
- **Forwarding.** `/telemetry` joins `apiPathPattern`, so the dev proxy and the hosting Worker (`run_worker_first`) forward it like the other og-lab-be prefixes.

## 2026-12-12: «Dados», phase 3: «Insights»

Decided by: owner (approved the plan's decisions 4, «@apelido in rankings», and 5, «genéticas levadas» as the diaries' strains), Tech Lead (how). Recorded in [design-system.md](design-system.md#dados) and [`contracts/data/v1/`](../contracts/data/v1/README.md) («Insights»).

- **What it shows.** Five reads of og-lab-be (`/admin/data/insights/community`, `/journey`, `/diaries`, `/academy`, `/moderation`): the community and its sign-ins, the new accounts' journey, the diaries, messages, strains and when people write, who writes most and the most read diaries, the live classes' joins and moderation. All aggregates computed in the database; people appear by @apelido only, and a group of fewer than five accounts, or a journey of fewer than five new accounts, stays hidden.
- **The environment.** «Insights» reads the database of the environment the app runs in (beta in beta, production in production), so it has no «Ambiente» choice; «Saúde» keeps its own, since Cloudflare's metrics hold both.
- **A page that scrolls.** «Saúde» fits the window; «Insights» holds more numbers than a window fits at 1366 × 768, so its page scrolls and every tile takes its own height, rather than squeezing every tile into a scroll box.
- **Same freshness.** Each answer is kept 60 seconds and read again only on opening, a period change or «Atualizar», as «Saúde».
- The failure text «Os dados não responderam agora.» no longer names Cloudflare, since «Insights» reads the database.

## 2026-12-12: «Dados», phase 4: active members and retention

Decided by: owner (approved the plan's decision 3, «dias ativos»), Tech Lead (how). Recorded in [design-system.md](design-system.md#dados) and [`contracts/data/v1/`](../contracts/data/v1/README.md) («Insights»).

- **What it adds.** Two more reads of og-lab-be (`/admin/data/insights/activity`, `/retention`): «Membros ativos» (today, 7 and 30 days, «Frequência», members at risk, active members per day and the content seen by kind) and «Retenção por semana de entrada». The journey ends with «Voltou na 2ª semana», and «Aulas ao vivo» shows when people first come into a class against its start.
- **Where the signals come from.** og-lab-be marks an active day when the app reads `/access/me` (the date alone) and records a view when a diary is marked read or a live class is joined. The app sends nothing new: no event, tracker or beacon.
- **The numbers start with the deploy.** Neither signal is backfilled, so active members, retention and members at risk count from the backend's deploy on.

## 2026-12-14: Discussões, the forums of the Discord, as a shared discussions engine

Decided by: owner (approved the plan and screens version B on 2026-12-13; confirmed the twelve topics and the per-account limits on 2026-12-14), Tech Lead (how). Recorded in [specs/discussions.md](specs/discussions.md) and [`contracts/discussions/v1/`](../contracts/discussions/v1/README.md).

- **Discussion versus tab.** A discussion is a Discord forum post: a title, an author, an opening message, open or resolved, maybe locked, created by any member inside a fixed forum. A Comunidade tab stays a fixed, endless feed created by the staff.
- **Topics, not fifteen forums.** «Dúvidas» is one forum with the twelve «Dúvidas Gerais» channels as topics (1 to 3 per discussion); only what has access of its own is a separate forum: «Breeders, chunckers e crossers», from Crosser. Forums and topics are fixed, created by migrations.
- **Access by page.** Each forum is a catalogue page `discussoes.<forum>`; the area `discussoes` gains `create-space`, and its rules open view, reply and create to `novato` on `basic`, moderation to Moderador. A forum without access is hidden.
- **Moderation removes, never deletes**, with a reason and an audit row; suspensions stay with admins. Reports reach «Denúncias» with their source in a later phase.
- **One engine.** Política, Biblioteca, Curadoria and the Grupo da T.I. get their forums later on the same contract shape, each on a page of its own area.
- **Limits.** 5 new discussions an hour and 30 messages a minute per account, with Diários's.

Later: see [docs/decisions/2026-12-27-politics-in-community.md](decisions/2026-12-27-politics-in-community.md) (Política leaves the menu and becomes one Comunidade tab; what this entry says of Política is deprecated).

## 2026-12-14: Discussões, the screens against the mocks

Decided by: owner (screens version B, 2026-12-13), Tech Lead (how). Plan phase 4; recorded in [specs/discussions.md](specs/discussions.md).

- **Routes.** `/discussoes` (the topics' mosaic), `/discussoes/:forum` and `/discussoes/:forum/:topic` (a forum's or a topic's list) and `/discussoes/d/:id` (a discussion), each its own chunk. They are routed **only by the development server** (`import.meta.env.DEV`) until og-lab-be serves `/discussions` (phase 6): the published app answers the not-found page there, and the menu keeps «Discussões» as «Em breve».
- **Dates as in Diários.** The canvas writes «há 12 min»; the lists show the day of the last activity as dd/mm/aaaa, the app's rule for dates since 2026-12-11.
- **The answer.** The author marks a reply as the answer from the reply's own actions («Marcar como resposta»), which also resolves the discussion; «Marcar resolvida» in «Sobre» resolves it with no answer, and «Reabrir» opens it again.
- **Moderation in the app** (the «Moderação» block of the canvas) comes in phase 5, with og-lab-be's moderation routes.

## 2026-12-14: Discussões, phase 5: moderation in place and reports in «Denúncias»

Decided by: owner (plan and screens version B, 2026-12-13), Tech Lead (how). Plan phase 5; recorded in [specs/discussions.md](specs/discussions.md) and [specs/diaries.md](specs/diaries.md).

- **One queue.** Reports of discussion messages join the admins' queue of «Gestão» › «Denúncias» through a diaries v1 amendment, not a second queue: the report entry gained `source` (`diary` or `discussion`), the discussion and its forum, and `isOpening` ([`contracts/diaries/v1/`](../contracts/diaries/v1/README.md), readings chosen 16). The queue stays admin-only, as the plan says; a queue for moderators can come later if the volume asks for it.
- **The same actions, in the discussion's words.** On a discussion message «Excluir mensagem» becomes «Remover mensagem»: the moderation's removal, recorded with the reason «Removida em «Denúncias».» (or the suspension's own reason when «Remover a mensagem também» is checked), so the feed shows «Mensagem removida pela moderação.» as for any removal. A reported opening message offers «Remover discussão», which removes the whole discussion, since the opening message is removed only with it. The facts say «Discussão» with `forum › title` in place of «Diário».
- **«Moderação» on the discussion.** A holder of `moderate` sees a «Moderação» tile under «Sobre» («Só quem modera vê este bloco.») with «Destacar no fórum» / «Remover destaque», «Trancar discussão» / «Destrancar discussão», «Mover para outro fórum» (a dialog listing the other forums the moderator sees; the topics are cleared) and «Remover discussão» (a required «Motivo», 1 to 500 characters, the suspension's rule). Each save sends the `updatedAt` it read; a stale one reads the discussion again and says so. A reply's actions gain «Remover», with the same «Motivo»; the opening message has none.
- **One toast area for Discussões.** The area's routes share one toast provider, so «Discussão apagada.» and «Discussão removida.» survive the way back to the forum or topic.

## 2026-12-14: Discussões, phase 6: in the published app and in «Feeds fixados»

Decided by: owner (plan, 2026-12-13, phase 6), Tech Lead (how). og-lab-be serves `/discussions` (og-lab-be PRs #43 and #45); recorded in [specs/discussions.md](specs/discussions.md) and [specs/home.md](specs/home.md).

- **Routed and linked.** The `/discussoes` routes leave the development-only gate of phase 4 and are part of the published app; «Discussões» becomes a link in the menu, between «Academia OG» and «Diários». This entry replaces that part of «Discussões, the screens against the mocks».
- **«Feeds fixados» reads the pinned discussions** (`GET /discussions/pinned`), most recently pinned first, as pill links «Discussões · título · fórum» with the gold dot for news; Comunidade's pinned tabs join them with that area's contract. An account Discussões is closed to (`forbidden`) reads «Nenhum feed fixado.», as with nothing pinned; any other failure says so and offers «Tentar novamente».
- **Production waits for the owner.** The app reaches beta through `dev`; og-lab-be's migrations reach the beta and production databases, and «Deploy main» runs, only with the owner's OK (plan phase 7).

## 2026-12-14: Discussões, the API prefix on the app's origin

`/discussions` joins the paths that belong to og-lab-be on the app's own origin: `apiPathPattern` (the Vite dev proxy) and `assets.run_worker_first` (the hosting Worker) list it. Phase 6 published the area without it, so on beta every Discussões call got the app's `index.html` instead of the API, and the page showed «Não foi possível carregar as discussões.». The app route stays `/discussoes`, which the prefix does not match.

## 2026-12-14: Parceiros moves to the sixth place of the menu

Decided by: owner. The main navigation now lists, in order: Início, Academia OG, Discussões, Diários, Comunidade, Parceiros, Canais, Política, Biblioteca (`src/app/shell/navigation.ts`). Parceiros is still "Em breve" until its area is built; only its place changes.

Later: see [docs/decisions/2026-12-27-politics-in-community.md](decisions/2026-12-27-politics-in-community.md) (Política leaves the menu and becomes one Comunidade tab; what this entry says of Política is deprecated).

## 2026-12-17: Parceiros, a reviewed showcase of partners, coupons and products

Decided by: owner (chose direction C and approved the screens C1, P1, E2 and M1 and their phone versions between 2026-12-14 and 2026-12-17; set the showcase and review rules on 2026-12-14), Tech Lead (how). Recorded in [specs/partners.md](specs/partners.md) and [`contracts/partners/v1/`](../contracts/partners/v1/README.md).

- **Three fixed sections, each a catalogue page.** «Parceiros OG Lab» (`parceiros.oficiais`), «Empreendedores» (`parceiros.empreendedores`) and «Criadores de conteúdo» (`parceiros.criadores`). Every member views them; `create-space` on a section goes to its function (Parceiro OG Lab, Empreendedor, Criador de conteúdo), and `moderate` on `parceiros` to Moderador. One space per account and section.
- **A showcase, not a shop.** Products have a photo, a name and a description, with no price and no sale; the showcase is a carousel of every product. Coupons show their code and percentage and expire on their own.
- **Every change is reviewed.** The owner edits a draft in place and sends it; the moderation approves or refuses with a reason, and may pause a space with a reason. Members see only what was approved. Decisions and pauses write audit rows; suspending an owner stays with admins.
- **No photos until image storage exists.** `imageUrl` and `photoUrl` are `null` in v1 and the app shows a placeholder; the storage round adds them, with og-lab-be stripping every photo's metadata.
- **Reports** («Reportar um problema com o parceiro») are stored from v1 and join «Denúncias» in a later round.

## 2026-12-17: Parceiros, the members' screens against the mocks

Decided by: owner (the boards C1 and P1 and their phone versions), Tech Lead (how). Recorded in [specs/partners.md](specs/partners.md) and the design system's «Parceiros».

- **Routed by the development server only.** The members' pages (`/parceiros`, `/parceiros/secao/:section`, `/parceiros/busca`, `/parceiros/cupons`, `/parceiros/:id`) are built against the mocks and routed only when `import.meta.env.DEV`, as Discussões's were before og-lab-be served them; «Parceiros» stays «Em breve» in the menu, and `/partners` joins the dev proxy and the hosting Worker with the release.
- **A section's list, the search and the coupons are pages of their own**, which C1's «Ver todos ›» links and its search lead to; the boards draw only the entrance and the partner's page.
- **A report is one line.** The contract takes a report's text without line breaks, so the line breaks a member types in «O que aconteceu?» become spaces before the text is checked and sent, instead of an error about a character.

## 2026-12-17: Parceiros, «Meu espaço» and the moderation against the mocks

Decided by: owner (screens E2 and M1 and their phone versions), Tech Lead (how). Recorded in [specs/partners.md](specs/partners.md).

- **Routes, development only.** `/parceiros/meu-espaco/:id` (the editor), `/parceiros/novo-espaco` (the owner's spaces and «Criar meu espaço») and `/parceiros/moderacao/:id?` (the queue and the detail) are routed only by the development server (`import.meta.env.DEV`) until og-lab-be serves `/partners`, as Discussões's were; the menu keeps «Parceiros» as «Em breve». `MySpaceLinks` is the way in from the area's entrance: a link to each own space and «Criar meu espaço» when `canCreateIn` names a section, nothing otherwise.
- **Edited in place, sent whole.** The profile, the links and the tags (one line, separated by commas) are edited on the page; a coupon or a product opens a small dialog, and its change joins the draft. «Salvar» sends the whole draft; «Enviar para revisão» saves first when the screen holds changes. «Descartar» on a published space with no saved draft only drops the screen's changes; otherwise it asks, then `DELETE`s the draft, which deletes a space never published.
- **Reordering by buttons.** The board says «arraste para mudar a ordem»; the showcase reorders with «Mover … para antes» and «… para depois» on each product, which work by keyboard and by touch with no drag.
- **The moderation's detail** lists, item by item, the profile fields that changed (before and now), the links, the coupons and products added, changed (with what they were) or removed, then «Sem mudança» with what the sending keeps. A space never published shows its whole proposal. «Aprovar» acts at once; «Recusar com motivo» and «Pausar parceiro» ask for a reason of 1 to 500 characters with no line break; «Reativar parceiro» asks to confirm. Below `md` the queue and the detail are two screens, as in Diários.

## 2026-12-18: Parceiros, partner reports in «Gestão» › «Denúncias»

Decided by: Tech Lead (how), following the 2026-12-17 decision that partner reports join «Denúncias» in a later round, as Discussões's did. Recorded in [`contracts/diaries/v1/`](../contracts/diaries/v1/README.md) (readings chosen 17), [specs/partners.md](specs/partners.md) and [specs/diaries.md](specs/diaries.md).

- **One queue, a second kind of entry.** A reported partner space joins the admins' queue of «Gestão» › «Denúncias» as a partner report entry with `source: "partner"`: the space (`id`, published `name`, `section`, `paused`), its owner's nickname, and every open report with its reporter, text and time, oldest first. The message entries keep their eleven keys untouched, so a queue without partner entries is valid before and after the amendment; the app tells the kinds apart by `source`.
- **Two actions, `ignore` and `pause`.** A partner report names no message and no author, so `delete-message` and `suspend` do not apply to it (they answer `not-found.json`). `ignore` closes the space's reports; `pause` (`POST /admin/reports/{id}/pause` with a `reason`) is the moderation's pause, the same effect as `PUT /partners/reviews/{id}/pause`, writing `partner_paused` with the admin and the reason, and closes the reports. It takes no `expectedUpdatedAt`: a pause from the queue does not depend on what the admin read of the draft. Unpausing and refusing stay in «Parceiros» › «Moderação»; suspending an owner stays in «Pessoas».
- **The space already paused.** The entry says `paused`, and the app then offers «Ignorar» alone, with a note; og-lab-be keeps an existing pause and its reason if `pause` comes anyway.
- **The screens.** A partner row leads with its newest report's text and reads «nome · Parceiro · seção · data» (the newest report); the detail is «Parceiro denunciado», with «Origem» («Parceiro · seção»), «Parceiro» (the name, a link to the partner's page while Parceiros is routed), «Responsável», «Situação» («No ar» or «Pausado pela moderação»), «Primeira denúncia», «Denúncias», and «O que os membros relataram», each report with its `@apelido`, time and text. «Pausar espaço» asks for a «Motivo» of one paragraph (1 to 500 characters) that the owner sees. The panel's tile counts partner spaces with the messages.

## 2026-12-18: Parceiros in the published app

Decided by: Tech Lead (how), following the owner's Parceiros plan, whose last round publishes the area. og-lab-be serves `/partners` (og-lab-be PR #49); recorded in [specs/partners.md](specs/partners.md).

- **Routed and linked.** The `/parceiros` routes leave the development-only gate (`parceirosRouted`, removed) and are part of the published app; «Parceiros» becomes a link in the menu, in its sixth place between «Comunidade» and «Canais», like «Discussões» a plain link (og-lab-be decides `view` on every route, and the entrance says so when no section is open to the account). This entry replaces that part of «Parceiros, the members' screens against the mocks» and «Parceiros, «Meu espaço» and the moderation against the mocks». «Gestão» › «Denúncias» always links a reported partner's name to its page.
- **The API prefix on the app's origin.** `/partners` joins `apiPathPattern` (the Vite dev proxy) and `assets.run_worker_first` (the hosting Worker), in the same change, so the published area never reads the app's `index.html` in place of the API, as happened to Discussões (2026-12-14). No app route starts with `/partners`; the app's pages are `/parceiros`.
- **The ways in from the entrance.** Above the mosaic, `MySpaceLinks` («Meu espaço: nome», «Criar meu espaço») and, for a holder of `moderate` on `parceiros`, «Moderação», as tonal pills on the page; nothing for a member without them. The tiles stay loading until `GET /partners/mine` and `GET /access/me` settle, so the row never pushes the mosaic once it shows (see the design system's «Layout stability»).
- **Production waits for the owner.** The app reaches beta through `dev`; og-lab-be's migrations reach the beta and production databases, and «Deploy main» runs, only with the owner's OK.

## 2026-12-18: A partner space needs a nickname

Decided by: owner (what), Tech Lead (how); recorded in [contracts/partners/v1/](../contracts/partners/v1/README.md) (readings chosen 2) and [specs/partners.md](specs/partners.md).

- **The rule.** Only an account with an `@apelido` creates a space: `POST /partners/mine` from an account without one answers `nickname-required.json` (409), after the access check and before `space-exists.json`, the guard `POST /diaries` and `POST /discussions` already have. Every member is asked for a nickname on Início at the first sign-in and can never clear it, so the guard should rarely fire; it closes the case where the moderation and «Denúncias» named an owner `sem-apelido`.
- **The screen.** «Criar meu espaço» shows «Escolha seu @apelido no Início antes de criar um espaço.» in its form's alert, like its other refusals.

## 2026-12-18: A space per section, by function

Decided by: owner (what: «O criar espaço deve ficar disponível 1 em cada card, e quem tem o cargo de empreendedor, parceiro e/ou criador vai poder ver ou não o botão», after a space meant for «Criadores de conteúdo» went to «Parceiros OG Lab» from the one form with the sections as radio buttons), Tech Lead (how); canvas boards `ParceirosEntradaCriar`, `PerfilParceiro`, `PerfilEmpreendedor`, `PerfilCriador` and their `Celular` versions; recorded in [contracts/partners/v1/](../contracts/partners/v1/README.md) (readings chosen 11) and [specs/partners.md](specs/partners.md). This reverses «The ways in from the entrance» of «Parceiros in the published app» (2026-12-18) and the one «Criar meu espaço» form of 2026-12-17.

- **A button on each tile.** «Criar meu espaço de parceiro | empreendedor | criador» on the section's own tile, shown where `canCreateIn` names the section; «Meu espaço: nome» in its place where the reader keeps a space there. A person may hold the three functions and sees three buttons; nobody chooses a section from a list. `MySpaceLinks` is removed.
- **A form per section.** `/parceiros/novo-espaco/:section` opens the editor with no space yet, in the section's words (`sectionProfiles.ts`): the creators' form leaves out the city, the delivery and the coupons and calls its products «Em destaque»; the shops keep the «Vitrine». A preview shows the space as the members' list will, and «Para enviar» what a sending still needs, the last item by section (the community coupon, a way to be found, a channel).
- **The contract grows.** A product has an optional `url` (https, up to 300 characters), the creators' highlight link; a space has up to 6 links (4 before), so a creator lists every channel. og-lab-be changes in the same round.
- **A phone goes by parts.** The new space's form shows one part at a time, with «Voltar» and «Continuar»; the parts are only hidden, never unmounted.

Later: the creators' «Em destaque» and coupons are gone (2026-12-20, «Parceiros, the creators' rooms»).

Later: see [2027-01-01-partner-coupon-optional.md](decisions/2027-01-01-partner-coupon-optional.md) (the community coupon is no longer needed to send).

## 2026-12-20: Parceiros, the creators' rooms

Decided by: owner (what: «não quero que seja uma vitrine e sim um chat e sem cupons», then «Sala aberta: criador e membros» on 2026-12-18, and the screens `SalaCriador`, `SalaCriadorCelular`, `ParceirosC1Salas` and `PerfilCriadorSala` approved on the [final screens canvas](https://claude.ai/artifact/Cjp4NPHV7xp6LK3pbGQVyN)), Tech Lead (how); recorded in [contracts/creator-rooms/v1/](../contracts/creator-rooms/v1/README.md), [contracts/partners/v1/](../contracts/partners/v1/README.md) (readings chosen 12), [contracts/diaries/v1/](../contracts/diaries/v1/README.md) (readings chosen 18) and [specs/partners.md](specs/partners.md). This replaces, for «Criadores de conteúdo», the «Em destaque» and coupons of «A space per section, by function» (2026-12-18).

- **A room, not a showcase.** A creator's page is «Sala de nome»: a chat where the creator and every member who sees the section write, beside the creator's profile on gold. The creator's messages carry «Criador» and a gold ring. A creator's space has no coupons and no products: og-lab-be refuses them and emptied the existing ones; the creators' form drops «Em destaque» and goes in two parts on a phone. The shops keep the coupons, the «Vitrine» and a product's `url`.
- **Diários' engine.** The room reuses the feed of Diários: pages newest first, the changes route that keeps an open room up to date, the composer and its 4000 characters, edit and delete by the author. The creator deletes any message of their room; deletions are final. An account without a nickname reads but does not write.
- **Moderation after the fact.** Messages are not reviewed before they show. A reported message enters «Gestão» › «Denúncias» as a third kind of entry, `source: "room"`, «Sala de nome», with «Ignorar», «Excluir mensagem» and «Suspender»; a pause of the space closes the room for everyone and keeps its messages.
- **The entrance.** A creator's summary carries `lastMessage`, and the row shows it with its time in place of the headline.
- **The mocks.** `src/mocks/roomStore.ts` and `src/mocks/roomHandlers.ts` serve the room under Parceiros' scenarios (`partners`, `partnerWrites`), seeded from the contract's fixtures.

## 2026-12-21: A failed write shows a toast in the middle of the window

Decided by: owner (what: «sempre que um formulário der erro, precisamos dar um toast no centro da tela, tá difícil entender quando um salvamento dá errado»), Tech Lead (how); recorded in [design-system.md](design-system.md), «Error toast».

- **Every write, in one place.** The app's query cache (`createQueryClient`) shows the error toast whenever a mutation fails, so every form, dialog and action that writes gets it, today's and tomorrow's, with no code in each form. A failed read keeps its section's own error state. A write that is not a form's opts out with `meta: { errorToast: false }`: today only the live class join, whose page has its own states.
- **What it says.** «Não foi possível concluir.» and the kind of failure: no answer or a timeout, the server failing (5xx), the session gone, or a refusal, which points to the form («Veja o motivo no formulário.»), where the precise reason stays. The server's text is never shown.
- **Over everything, read once.** It is a manual popover, in the top layer above an open dialog, in the middle of the window, for 6 seconds, taking no pointer and moving nothing. It is `aria-hidden`: the form's own `alert` already reads the failure to a screen reader, with its reason.

## 2026-12-21: Every form error in the middle of the window

Decided by: owner (what: «coloque esse toast em TODAS as validações de form quando for clicar em salvar, não quero só o campo em vermelho, quero UM TOAST BEM NO MEIO DA TELA EM CIMA EXPLICANDO QUAL CAMPO FALTA. Nunca deixe uma mensagem de erro em validação de campo como essa ficar escondida, é uma falha grave de UX», after «Enviar para revisão» on a creator's space said only «Complete o que falta, na lista «Para enviar», e envie de novo.»), Tech Lead (how); recorded in [design-system.md](design-system.md), «Error toast». This extends «A failed write shows a toast in the middle of the window» (2026-12-21), whose toast only named the kind of failure.

- **Which field, in words.** A check that fails names every field that failed and says each one's message; a sending that misses items names them and where to fill each one; a refused write says the form's own message. The generic kind of failure is only the fallback for a write whose form says nothing more.
- **For every form, now and later.** The shared pieces carry it (`reportFirstInvalid`, `RequestAlert`, `FormFailure`, `useErrorToast`), so a new form built from them gets it with no code of its own. A new form that checks or fails outside them must call `showErrorToast` itself: no form error may show only beside its field.
- **Failures of actions are errors.** A refused pin, mark as solved or «Ignorar» shows the error toast, not the bottom notice, which stays for what went well.

## 2026-12-21: Images: private storage, stripped by og-lab-be, and their health in «Saúde»

Decided by: owner (what: «vamos começar a permitir salvar imagens no perfil e mandar imagens nos chats», the design approved with its recommendations, and «colocar o monitoramento do r2 na tela de saúde»), Tech Lead (how); recorded in [contracts/media/v1/](../contracts/media/v1/README.md), the `storage` route of [contracts/data/v1/](../contracts/data/v1/README.md) and [specs/media.md](specs/media.md).

- **Through og-lab-be only.** An image is sent to og-lab-be, which checks it, removes all of its metadata and stores it in the environment's private R2 bucket; it is read back only through og-lab-be, which decides on every request who may see it. No bucket has a public URL. The app reduces a photo before sending to save the member's data, never as the privacy measure (AGENTS.md).
- **The limits.** JPEG, PNG or WebP, not animated, at most 4096 pixels a side; 1 MiB for a profile photo, 5 MiB for an image in a message; 30 images an hour per account; one image per message in the first versions.
- **The browser keeps an image for a day.** `Cache-Control: private, max-age=86400` on the image alone, so scrolling a conversation does not spend the free plan's Worker requests again; an image deleted after someone saw it may stay on that person's screen for up to a day. Every other answer stays `no-store`.
- **Public diaries show no image** in their first version with images: the public page says the image is for members only.
- **«Saúde» watches the storage.** A `storage` route and an «Imagens» tile, whose layout is shown before it is built.

## 2026-12-22: «Excluir minha conta» in «Perfil» (LGPD)

Decided by: owner («tem que deixar fácil a opção de apagar a própria conta e todos os dados de fotos e etc»; «quando a pessoa exclui a própria conta ou é banida, após 7 dias a conta deve ser apagada se não for revisto o ban ou se não for logado novamente»).

- The «Senha» tile of «Perfil» ends with «Excluir minha conta», which asks for the password and calls `POST /profile/erasure` (`contracts/profile/v1/`, reading 10). The account and everything it wrote are erased 7 days later; every session ends at once and signing in again before then cancels it. See [specs/profile.md](specs/profile.md#deleting-the-account).
- The account's photos go with it: og-lab-be's hourly media removal deletes the images of an erased account.
- og-lab-be implements the route, the 7 days, the erasure of banned accounts and the daily retention purge in its own pull request ([og-lab-be #57](https://github.com/GiovanySantos/og-lab-be/pull/57)).

## 2026-12-22: Public diaries are closed until the impact assessment is done (LGPD)

Decided by: owner («ok» to closing public diaries until the data protection impact assessment is done, and bringing them back by link only, with no list and no search).

- Every address under `/public/diaries` shows «Os diários públicos estão fechados», with no link and no request. The not-found page under `/public` loses its link to the list. og-lab-be answers `404` on every public diary route ([og-lab-be #61](https://github.com/GiovanySantos/og-lab-be/pull/61)).
- «Público por link» and the public link with «Copiar link» are gone from «Novo diário» and «Configurações do diário»; a new diary is for members, and a save keeps the visibility a diary already has. Every diary shows «Só membros», since nobody outside the members can read one.
- The public pages stay in the code behind `publicRoutesFor(open)`, served with `open` false, for their return by link only. That return is a later decision, after the assessment.

This replaces «Public diaries are listed and readable without a session» (2026-12-09) while it lasts.

## 2026-12-22: «Baixar meus dados» in «Perfil» (LGPD)

Decided by: owner (asked to carry out the LGPD plan, 2026-12-21: «podemos abrir mão de features, mas não da lgpd»), Tech Lead (where and how).

- The «Senha» tile of «Perfil» gets «Baixar meus dados», above «Excluir minha conta», which downloads `GET /profile/export` (`contracts/profile/v1/`, reading 11) as a JSON file. JSON covers both the access right (art. 18, II) and portability (art. 18, V). See [specs/profile.md](specs/profile.md#downloading-ones-own-data).
- The app checks only the export's `format` and saves the object as it came, so og-lab-be can add keys without an app release.
- og-lab-be implements the route, its limit of 5 per hour per account and what goes in in its own pull request ([og-lab-be #62](https://github.com/GiovanySantos/og-lab-be/pull/62)). The photos' files are a later step.

## 2026-12-22: Leaving the activity metrics in «Perfil» (LGPD)

Decided by: owner (asked to carry out the LGPD plan, 2026-12-21), Tech Lead (where and how).

- «Dados» counts active days and views under legitimate interest, and the person can object (art. 18, § 2). The «Senha» tile of «Perfil» gets the checkbox «Contar minha atividade nas métricas do OG Lab», saved as soon as it changes through `PUT /profile/privacy` (`contracts/profile/v1/`, reading 12). See [specs/profile.md](specs/profile.md#leaving-the-activity-metrics).
- Saying no erases what was already counted; saying yes counts again from then on. og-lab-be implements it in its own pull request ([og-lab-be #63](https://github.com/GiovanySantos/og-lab-be/pull/63)).
- The export (reading 11) carries the choice under `preferences`.

## 2026-12-22: «Saúde» shows the images' storage

Decided by: owner (asked for R2 on «Saúde», 2026-12-21; approved the prototype on 2026-12-22).

- A seventh tile, **«Imagens»**, reads `GET /admin/data/health/storage` (data v1, served by og-lab-be since [og-lab-be #60](https://github.com/GiovanySantos/og-lab-be/pull/60)) for the chosen environment and period: the whole account's R2 this month against the free tier (stored bytes, writes, reads), the environment's bucket and its failed operations, the uploads by answer and the hourly removal's backlog.
- It sits in the mosaic's last row, between «Rotas» and «Plano gratuito hoje», so the page still never scrolls; «Rotas» narrows to five columns and its table scrolls sideways where it does not fit, as on a 1366 px screen.
- It turns gold at 80 % of an allowance, at any failed operation and while any image waits past its removal, the contract's warning rule (`storageNeedsAttention`).


## 2026-12-22: The profile photo

Decided by: owner (asked for images on the profile, 2026-12-21; approved the prototype on 2026-12-22).

- «Perfil» gets a fourth tile, **«Foto»**, beside «Pronome» in the left column's second row: a 112 px circle with the photo or the initials, «Escolher foto» or «Trocar foto», and «Remover» once there is a photo. It says who sees the photo and that og-lab-be erases the hidden data, such as place and device, before keeping it.
- The chosen file (JPEG, PNG, WebP or HEIC where the browser opens it) is drawn upright on a canvas at most 512 px on its long side and sent as WebP, or JPEG where the browser cannot write WebP, lowering the quality until it fits 1 MiB (media v1, reading 5). It is sent with `POST /media/images?use=avatar` and made the photo with `PUT /profile/photo` (profile v1, reading 13). Drawing it anew already leaves the metadata behind, but the app never relies on that: og-lab-be strips it.
- An image of media v1 is read with the session's token, so the app reads its bytes with `getBlob` (`src/lib/http.ts`) and shows them from an object URL, revoked when it changes. The built app's CSP adds `blob:` to `img-src` for that, and nothing else. The browser's cache keeps the bytes for a day (`private, max-age=86400`).
- The account menu shows the photo in place of the initials. The Worker forwards `/media` to og-lab-be with the other API paths.
- og-lab-be serves the routes from [og-lab-be #65](https://github.com/GiovanySantos/og-lab-be/pull/65).

## 2026-12-22: Zoom shows the nickname, not the name (LGPD)

Decided by: owner («ok» to sending Zoom the nickname in place of the name, 2026-12-21).

- og-lab-be gives Zoom `@apelido` as the registrant's name and answers it as `userName` in the join ([og-lab-be #64](https://github.com/GiovanySantos/og-lab-be/pull/64)); `contracts/live/v1/` follows (`join.default.json`, the 403 reading). The app and the room pass `userName` through unchanged, so neither changes.
- In the live class, other participants see `@apelido`, as everywhere else in the community. This amends the 2026-11-28 decision Q4 as to which name Zoom shows; an account without a nickname cannot join, as one without a name could not.

## 2026-12-22: The privacy notice, the terms and their acceptance with the 18+ declaration (LGPD)

Decided by: owner (asked to carry out the LGPD plan, 2026-12-21: the privacy notice, the terms with a versioned acceptance and the 18+ declaration; «Não vamos deixar nenhuma brecha que estamos incentivando ou validando o uso medicinal de cannabis nem incentivando o uso de drogas. Temos que garantir o acolhimento aos usuários sem comprometer a segurança jurídica», 2026-12-21; the controller is a company, «mas isso tem que ser adaptado ao open source», 2026-12-22), Tech Lead (how). Spec: [legal.md](specs/legal.md).

- `/privacidade` and `/termos` are public pages, signed in or out, linked from the sign-in and from «Perfil». Their texts are in `src/features/legal/legalTexts.ts`, each with a version that is its date; og-lab-be pins the same pair (contracts/profile/v1, reading 14).
- Every signed-in page shows «Antes de continuar» until the account accepts the versions in force, with two boxes, «Tenho 18 anos ou mais.» and «Li e aceito…»; it comes before the nickname dialog, and «Sair» is the way out. A new version asks every member again.
- No company data in the code: the hosting Worker serves the operator from its `LEGAL_*` variables (`/app-config/legal`), so another installation publishes its own; unset fields read «a informar».
- The acceptance dialog waits until `LEGAL_CONTROLLER_NAME` and `LEGAL_PRIVACY_EMAIL` are set: nobody is asked to accept texts that do not yet name who holds their data or where to write (owner, 2026-12-22). The pages stay public either way.
- The nickname warning no longer speaks of readers «pelo link sem entrar», since the public diaries are closed: it says the nickname shows to every member, in diaries, discussions and live classes.
- On health, the app asks nothing and validates nothing. The terms say OG Lab gives no health advice and does not indicate, validate or encourage any use; one reminder, the same for everyone, sits in the acceptance and in the diary form, never aimed at a person.

## 2026-12-22: Every pull request answers whether it touches personal data (LGPD)

Decided by: owner (asked to carry out the LGPD plan, 2026-12-21; privacy by design is in its phase 7), Tech Lead (how). Recorded in `.github/PULL_REQUEST_TEMPLATE.md`, the same template in og-lab-be and og-lab-fe.

- **The question.** The section «Personal data» asks whether the change collects, shows, keeps, shares or erases personal data. «No» is enough when it does not; otherwise the answer names the data, the purpose, the period and who receives it.
- **The rule.** A change that answers yes updates the privacy notice (`src/features/legal/legalTexts.ts`, with a new version date in both repositories) and the record of processing in the same change. No new external service receives personal data without that.
- `.gitignore` also ignores `.dev.vars`, wrangler's local secrets, as og-lab-be's does (security audit of 2026-12-11).
