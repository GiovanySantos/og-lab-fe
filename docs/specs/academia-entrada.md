# Academia OG: entrance screen (slice 1)

- Date: 2026-11-26. Delivery branch `feat/academia-og`; work branch `fe/entrada-base`. Base: `origin/main` (3374bbe).
- Sources: product requirements v0.9 (`requisitos-academia-og-v0.9.md`: §1 to §3, §5 to §8) and mockup `01-academia-og.png` at the repository root.
- Owner decisions of 2026-11-26: slice 1 is screen 01 only, with no course detail or live class screen; Space Grotesk and Inter as swappable tokens; the cards read a versioned JSON contract until a server exists; the catalogue will later come from Google Drive folders (one folder = one course) read by a server that keeps the Google key; videos will be login-only.

## Goal

A runnable frontend base for the OGLAB app that shows the entrance screen of the Academia OG area (mockup 01): design tokens, fonts, the app shell with its top bar, and the `/academia` page with its course and live class cards. Desktop first with centred content (§1, §3 item 5, EST-03); the mobile layout is a later stage.

## Scope

- Screen 01 only, at route `/academia`; `/` redirects to `/academia`.
- Tooling, §8 colour tokens, font tokens, router, TanStack Query, top bar, page header, and two sections with cards, each with its own loading, empty and error states.
- Card data comes from the v1 contract below, served by MSW in development and tests. No player, no video URL and no Google Drive call in this slice.

## Stack

Vite, React, TypeScript with the strictness flags of og-lab-be's `tsconfig.json`, Tailwind CSS v4, React Router, TanStack Query, MSW, Vitest with React Testing Library, ESLint `strictTypeChecked`, npm. `.nvmrc` and `engines` target Node 24 like the backend; the project must also run on Node 22. npm scripts are cross-platform (Windows PowerShell included).

## Data contract (academy v1)

- Fixtures: `contracts/academy/v1/<endpoint>.<scenario>.json`, one file per endpoint response, each holding `endpoint`, `status` and `body`. Scenarios: `default`, `empty` and `error`. The fixture data is fictitious and mirrors mockup 01.
- Conventions: camelCase fields and values, opaque string ids, ISO 8601 datetimes with offset, errors as a non-2xx status with body `{ "error": string }`. No Google Drive field: the future server maps Drive folders into this shape. The SPA never holds a Google key, never calls Drive and has no `VITE_` variable for either.
- `GET /academy/courses` returns `{ "courses": Course[] }`, in display order.
  - `Course`: `id` (string), `title` (string, CUR-02), `lessonCount` (integer ≥ 0, CUR-02), `progress` (CUR-04, CUR-05).
  - `progress`: `status` (`notStarted`, `inProgress` or `completed`) and `percent` (integer 0 to 100), both computed by the server. The completion rule is open (CUR-07), so the frontend never computes progress.
- `GET /academy/live-classes` returns `{ "liveClasses": LiveClass[] }`, in display order.
  - `LiveClass`: `id` (string), `title` (string, AOV-02), `startsAt` (ISO 8601 with an explicit `±hh:mm` offset, AOV-02), `status` (`live` or `scheduled`, AOV-03). Ended classes are not in v1 (AOV-06 is open).
  - Offset rule (owner, 2026-11-26): the server sends each live class's local offset; UTC «Z» is rejected. A `startsAt` ending in `Z` or with no offset fails validation, so the section shows its error state. This rule does not close requirements decision 15: how the time zone is shown stays open.
- The frontend validates every response at runtime; a body outside this shape is shown as the section's error state.

## Acceptance criteria

1. Top bar (§3 item 12, §8, NAV-01, NAV-02): one horizontal bar in Verde OGLAB; the logo on the left with no separate "OG Lab" title (a text placeholder until the SVG arrives); centre navigation where "Academia OG" is a link with `aria-current="page"`, marked also by weight and an underline indicator, not by colour alone; the profile on the right. Areas not built (Início, Curadoria, Biblioteca, Comunidade, Eventos and the profile) are plain text: never links, buttons or focus stops, no pointer or hover cue, and each carries the text "Em breve" so its availability does not rest on colour (EXP-03).
2. Page headings (EST-02, EST-02a, NAV-01): one h1 "Academia OG" followed by the subtitle of mockup 01, with the space of the back link reserved above it (§8); two sections in this order, each labelled by its h2: "Cursos gravados" and "Aulas ao vivo".
3. Course cards (CUR-01 to CUR-06): title, lesson count ("8 aulas gravadas", "1 aula gravada"), progress status as text ("Não iniciado", "Em andamento", "Concluído"), percent as text and a progress bar exposed as `progressbar` with its value; the action label follows the status ("Começar curso", "Continuar curso", "Rever curso").
4. Live class cards (AOV-01 to AOV-05): title, date and time in Brazilian Portuguese at the offset sent by the server ("12 nov · 19h00", in a `time` element), status as text ("Ao vivo", "Agendada") and no progress (AOV-04b); the action label follows the status ("Entrar na live", "Ver detalhes").
5. Card actions are unavailable (NAV-02): each card's button is disabled, looks unavailable, and is followed by a text, in the person's words, saying what is coming ("Em breve: página do curso", "Em breve: transmissão da aula ao vivo", "Em breve: detalhes da aula ao vivo"). Nothing on a card looks clickable: the card has no hover effect, no pointer cursor, no link and no `role="button"`, and no card leads to an empty page.
6. Section states (ESTADO-01 to ESTADO-03), each section on its own: while loading, a text says the content is loading; with an empty list, a message says there is nothing to show, without simulated cards; on error, a message and a "Tentar novamente" button that fetches again. The server's error text is never shown.
7. Accessibility (EXP-01 to EXP-06): every interactive element is reachable by keyboard with a visible focus indicator; a skip link leads to the main content; at 200% zoom on a 1280 px wide window no information or action is lost or overlapped (the bar wraps, the cards reflow); content also reflows at 320 CSS px wide (WCAG 1.4.10, 400% zoom on a 1280 px window) with no horizontal scrolling and nothing lost; colours come only from the §8 tokens, except the system colours the browser applies in forced-colours mode, the only exception (see `docs/design-system.md`); visible text is in Brazilian Portuguese.
8. No motion to grab attention: the "Ao vivo" badge is static and never pulses, nothing autoplays, no celebration animation or sound; any future motion respects `prefers-reduced-motion`.

## Tests in this delivery

- Top bar: "Academia OG" is the only link and has `aria-current="page"`; the areas not built are present as text and are not links or buttons.
- Page: h1 "Academia OG"; h2 "Cursos gravados" then "Aulas ao vivo"; `/` redirects to `/academia`.
- Contract: every fixture passes the frontend's runtime validation; malformed bodies are rejected.
- Cards, default scenario: course and live class content per criteria 3 and 4; every card button is disabled with its "Em breve" text; no link or `role="button"` inside the sections; the "Ao vivo" badge has no animation.
- Empty and error scenarios per section, including "Tentar novamente" recovering the cards, and one section failing while the other shows its cards.
- Date formatting at the server's offset, independent of the machine's time zone.

## Out of scope

Screens 02 to 04 (course detail, recorded lesson, live class), login and access rules, the video player and any video URL, Google Drive access, chat, the Eventos calendar, the mobile layout, filters and search.

## Open

- Server and API base URL: the paths are relative to the app's origin until a server exists; outside development the sections show their error state.
- Time zone (requirements decision 15): times are shown at the local offset the server sends (UTC «Z» is rejected, owner 2026-11-26), with no zone label; the year is not shown. How to show or label the zone is still open.
- Ended live classes and recordings (AOV-06, decision 14): not in contract v1.
- Logo SVG: a text placeholder stands in until it arrives; the logo is never cropped from the mockup PNG.
- Typography, requirements decision 20: fonts are tokens, so a swap is one change.
