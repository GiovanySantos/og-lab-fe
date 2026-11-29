# Decision log

The dated decisions of the OGLAB frontend (`og-lab-fe`), oldest first. Each entry says when it was decided and who decided it. Entries are not rewritten: a later entry that changes an earlier one says which one it replaces.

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

## 2026-11-26: Slice 1 validated

Decided by: owner (validation).

- Validation round `oglab-2026-11-26` approved the entrance screen: the course and live-class cards, and their error and empty states.

## 2026-11-28: Slice 2 is login and session

Decided by: owner.

- The academy's base starts with login and session. The app becomes private: a person signs in with e-mail and password at `/entrar`, the only public route, and every other route requires a session.
- From the owner's choices of 2026-11-26: login only, with no sign-up, no profiles and no roles. Access by area was barred: there is one area, and the backend has no roles yet.
- Kept by the owner from the divergence judge of 2026-11-26: the route guard only serves the UI and the API enforces access, and nothing goes to production before the backend owner's changes.

Open:

- The release gate: no deploy before the backend owner confirms the project settings and backend checks listed under "Release gate" in the login spec, kept in git history (`git show 5615f43:docs/specs/auth-login.md`). This log records the go-ahead.

## 2026-11-28: Supabase Auth

Decided by: owner.

- Sign-in and the session use Supabase Auth, the outcome of the owner's talk with the repository owner.
- The app reaches it through the `AuthClient` adapter (`src/features/auth/authClient.ts`) with `persistSession: false`, `autoRefreshToken: true`, `detectSessionInUrl: false` and an in-memory storage.

## 2026-11-28: Two public VITE_ variables

Decided by: owner.

- Exactly two `VITE_` variables are allowed, `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, both public by design. `config/publicEnv.ts` fails the build, the dev server and the tests on any other `VITE_` name (README, "Environment variables").
- This amends the 2026-11-26 entry "Academy data contract v1" for these two names only. Its "No Google key, Drive call or `VITE_` variable goes in the SPA" still holds for every other name: a Google key or a Drive variable is still barred.

## 2026-11-28: A lost session returns to the same page

Decided by: owner.

- A lost session, from a reload or a failed refresh, goes back to `/entrar` with the notice «Sua sessão expirou. Entre de novo para continuar.».
- After signing in, the person returns to the page they were on. `safeRedirect` (`src/features/auth/safeRedirect.ts`) accepts internal paths only.

## 2026-11-28: Login page text and layout

Decided by: owner.

- The help text is «Esqueceu a senha ou não tem acesso? Fale com a equipe OGLAB.», plain, with no link. There is no password reset.
- The page is a centred panel with the logo, and no top bar (design system, "Login page").

## 2026-11-28: @supabase/auth-js alone, at an exact version

Decided by: Tech Lead (technical; the owner's provider stands).

- The adapter uses `@supabase/auth-js` alone, pinned to exactly `2.119.2`, instead of `@supabase/supabase-js`. It is the same Supabase Auth and the same `GoTrueClient`, without Realtime (which keeps state in `sessionStorage` by default), PostgREST, Storage and Functions: about 33 KB gzip this slice never uses.
- The session design relies on that version's source, as read for the login spec ("Library facts relied on", in git history: `git show 5615f43:docs/specs/auth-login.md`). An upgrade re-reads those facts first.

## 2026-11-28: One GoTrueClient per session

Decided by: Tech Lead (technical).

- Each sign-in creates its own `GoTrueClient`, with a storage key of its own (`oglab-auth-<n>`), and disposes it on «Sair» and when the session ends. An old session's pending sign-out can then never remove or revoke a newer session.
- A session generation number, not a boolean flag, decides which instance's events and results still count. Sign-in, sign-out and the end of a session each bump it before any `await`.

## 2026-11-28: The session lives only in memory

Decided by: Tech Lead (technical), on the owner's 2026-11-26 choice of an in-memory session.

- The access and refresh tokens live only in each session's `GoTrueClient` memory. They are never in `localStorage`, `sessionStorage`, IndexedDB, a cookie, the URL, `history.state`, React state, the query cache or a log, and the tests prove it, with a negative control.
- A reload therefore means signing in again. That cost is accepted until an httpOnly refresh cookie, which needs a server (owner, 2026-11-26).

## 2026-11-28: skipLibCheck in the app's TypeScript project

Decided by: Tech Lead (technical).

- `tsconfig.app.json` sets `skipLibCheck: true`: the declarations of `@supabase/auth-js` 2.119.2 (`lib/webauthn.dom.d.ts`) clash with the WebAuthn types of TypeScript 6's DOM library.
- The app's own code is still checked against those types, and `tsconfig.node.json` keeps `skipLibCheck: false`.

## 2026-11-28: The top bar's Tab order below xl

Decided by: Tech Lead.

- Below `xl` the navigation is drawn on the row under the logo and «Sair» but stays before the session slot in the DOM, so Tab goes Academia OG, then «Sair», while the eye meets «Sair» first.
- Accepted and documented (design system, "SessionUser"): the bar has only these two stops, and neither one's meaning depends on the order.

## 2026-11-29: Slice 2 validated

Decided by: owner (validation).

- Validation round `oglab-2026-11-28`, closed on 2026-11-29, approved login and session: signing in and returning to the academy, «Sair» and the expired session after a reload, and the sign-in error messages.
