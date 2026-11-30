# og-lab-fe
OG Lab social media project

## Requirements

- Node.js 24.15.0 or later (`.nvmrc` selects 24), or Node.js 22 from 22.22.2 on. This is the `engines` range of `package.json`: `^22.22.2 || >=24.15.0`.
- npm.

## Getting started

```sh
npm install
npm run dev
```

Open `http://127.0.0.1:5173`. The dev server listens only there, with `strictPort`: when port 5173 is taken it stops instead of moving, because the live class room trusts that exact origin (see [The live class room](#the-live-class-room)). Every page except `/entrar` needs a session, so the app first shows the login page; after signing in, `/` redirects to `/academia`.

No server exists yet. In development, [MSW](https://mswjs.io) serves the academy v1 contract from `contracts/academy/v1/`, the live v1 join from `contracts/live/v1/` and a mock of Supabase Auth from `contracts/auth/v1/`. Any e-mail and password sign in. The session lives only in memory, so a reload asks to sign in again ("Sua sessão expirou…") and then returns to the same page.

Each endpoint takes a scenario from the address when the app starts; after the redirect to `/entrar`, the `voltar` parameter keeps it. For example `http://127.0.0.1:5173/academia?courses=empty&liveClasses=error`:

| Parameter | Values | What it does |
|---|---|---|
| `courses`, `liveClasses` | `default`, `empty`, `error` | The academy sections |
| `login` | `default`, `invalid-credentials`, `invalid-input`, `rate-limited`, `unauthorized`, `not-found`, `error` | The answer to the sign-in |
| `session` | `default`, `expired` | `expired`: the academy API answers 401, so the first call after signing in ends the session |
| `liveJoin` | `default`, `forbidden`, `not-found`, `not-live`, `rate-limited`, `unavailable` | The answer to «Entrar na aula» on a live class page, one per fixture of `contracts/live/v1/`, headers included |
| `meeting` | `default`, `waiting`, `load-fail`, `join-fail`, `expired`, `closed` | Replaces the room with a fake that plays this scenario after the join, so the page's states show without the room or Zoom |

## The live class room

A live class page (`/academia/aula-ao-vivo/<id>`, from «Ver aula ao vivo» or «Ver detalhes» on a card) opens Zoom in a frame once the person clicks «Entrar na aula» there. Zoom's code runs only in the room, a separate package in `room/` with its own dependencies, served from its own origin. To try the page against the room, run its dev server beside the app's, in a second terminal:

```sh
npm --prefix room ci
npm --prefix room run dev
```

The room serves on `http://127.0.0.1:5174`, also with `strictPort`, and accepts messages only from `http://127.0.0.1:5173`, so open the app at that address, not at `localhost`. Without the room's server, «Entrar na aula» ends after 15 s in «Não foi possível abrir a sala da aula neste navegador.». With the mocked join the room gets the fixture's fictitious signature, which Zoom refuses; a real join needs og-lab-be, the local Supabase and a Zoom test meeting (spec `docs/specs/live-class-zoom.md`, criterion 19). To see the page's states without the room, add `meeting=` to the address (table above).

The two dev origins differ only by port, so they are one site to the browser: storage stays apart, but cookies are shared. Production isolation comes from the hosting premises in the spec, not from this setup.

For the browser spike only, `ROOM_CSP_EVAL=wasm npm --prefix room run dev` serves the room with `'wasm-unsafe-eval'` instead of `'unsafe-eval'` in its CSP, to test whether Zoom runs without `eval` (spec, offline spike item 4 and online item 8). It changes nothing else and never reaches a build. Never put a `VITE_` name in a command's environment this way: both guards read the process environment.

Production builds do not include the mocks, so outside development the sections show their error state until a server exists.

MSW logs the requests it mocks in the browser console. With the auth mock that includes the sign-in, so the typed password shows there, and the join's fictitious fixture; against the local Supabase (below) the worker logs nothing.

## Against the local Supabase

When og-lab-be's local Supabase is running (its README, «Local Supabase», has the steps and the seeded account), development can sign in for real:

1. Start the backend's stack, then run `npx supabase status` in the backend to read its API URL and its «Publishable» key.
2. Put those two values in `.env.development.local`, at the root of this repository, as `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Never put there the secret, anon or service_role keys `status` also prints; the dev server refuses them.
3. Restart `npm run dev`, open `/entrar` and sign in with the account in og-lab-be's README.

The values live only in that file. Vite reads it in development only, so `npm test` and `npm run build` never see it, and `.gitignore` keeps it out of git. Never put them in `.env`, in `.env.local` or in a command's environment: tests and builds read those too. The URL must be `http://` or `https://` on `127.0.0.1` or `localhost`, with a port at most; any other address stops the app with a message naming `VITE_SUPABASE_URL`, and one value without the other stops the dev server.

In this mode sign-in, refresh and «Sair» go to the local Supabase Auth. The courses still come from the fixtures, served only to a token the local Supabase still accepts. The live class list and the join are not mocked: the dev server passes `/academy` on to og-lab-be at `http://127.0.0.1:3000`, which checks the token itself, so start the backend first or the «Aulas ao vivo» section shows its error. The `login`, `liveClasses` and `liveJoin` parameters have no effect; `courses`, `session` and `meeting` still work. Removing the file and restarting `npm run dev` brings the mocks back.

## Environment variables

Production builds read exactly three variables, all public by design (see `.env.example`):

| Name | Value |
|---|---|
| `VITE_SUPABASE_URL` | The Supabase project URL, `https://<project>.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | A publishable key, `sb_publishable_…` |
| `VITE_LIVE_ROOM_ORIGIN` | The live class room's origin, such as `https://room.example`: https, a host that is not this machine, and nothing after the host and port |

Tests always use the mocks, whatever these say. Development does too, unless `.env.development.local` sets both Supabase values ([Against the local Supabase](#against-the-local-supabase)). A build without the Supabase pair passes, and its login answers "Não foi possível entrar agora". A build without `VITE_LIVE_ROOM_ORIGIN` passes too, and its live class page cannot open the room; development and tests use `http://127.0.0.1:5174` when it is empty. The room's origin is never the app's own. The room reads the app's origin from its own variable, `VITE_APP_ORIGIN` in `room/.env.example`; each name goes only into its own package's env file or build step, never exported at job level.

`config/publicEnv.ts` fails the build, the dev server and the tests on any other `VITE_` name (from `.env` files or the process environment), a Vite `envPrefix` other than `VITE_`, a key that is not publishable (secret and legacy JWT keys included), a URL that is not http(s), carries credentials or is not https in a build, or only one of the two Supabase variables set; an empty value counts as not set. It also fails on a `VITE_LIVE_ROOM_ORIGIN` that is not exactly an origin (a path, a trailing slash, a query, a hash or credentials), that is not https on a non-loopback host in a build, or that is not `127.0.0.1` or `[::1]` on the dev server and in tests. No message prints a value. The build also fails when a text file it writes to `dist/` contains `sb_secret_` or a JWT-shaped string: the bundle, `index.html` and the files copied from `public/`. Nothing else that is secret may go in a `VITE_` variable: it would reach every browser.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server on `http://127.0.0.1:5173`, with the mocks or against the local Supabase |
| `npm --prefix room run dev` | The live class room's development server on `http://127.0.0.1:5174` (after `npm --prefix room ci`) |
| `npm run build` | Type-check and production build into `dist/` |
| `npm run build:room` | The room's type-check and production build into `room/dist/`, with its own secret scan |
| `npm run preview` | Serve the production build in `dist/` (see below) |
| `npm run typecheck` | TypeScript checks |
| `npm run lint` | ESLint with no warnings allowed; `room/` has its own (`npm --prefix room run lint`) |
| `npm test` | Vitest, once |
| `npm run test:watch` | Vitest in watch mode |
| `npm run check` | Lint, type-check, tests and build of the app, then the room's install (`--ignore-scripts`: the SDK's postinstall only prints a notice), lint, type-check, tests and build |

`npm run preview` serves `dist/` on `http://127.0.0.1:4173`. Vite runs it as a `serve` command in `production` mode and takes the dev server's host, `strictPort`, headers and `/academy` proxy, so:

- the public-variable guard applies its development rules: a `VITE_LIVE_ROOM_ORIGIN` in `.env.production` must be loopback or preview refuses to start, and the CSP's `frame-src` names that value or the room's dev server;
- the build has no mocks, so signing in needs the Supabase pair in the build, and the academy sections show their error unless og-lab-be answers on port 3000;
- the live class page cannot open a room: a build without `VITE_LIVE_ROOM_ORIGIN` has none, and the room's dev server only trusts `http://127.0.0.1:5173`, never 4173. Preview shows the built bundle and the login screen, not the live class; the room package has no preview script.

## Dependencies

- `typescript` is pinned to patch releases (`~6.0.3`): TypeScript minor releases can change type checking, and `typescript-eslint` 8.74 supports TypeScript only below 6.1 (`>=4.8.4 <6.1.0`). Move both together once `typescript-eslint` accepts a newer TypeScript.
- `@supabase/auth-js` is pinned to an exact version (`2.119.2`): the session design relies on its source as read for the login spec ([decision log](docs/decisions.md#2026-11-28-supabaseauth-js-alone-at-an-exact-version); the facts are under "Library facts relied on" in `git show 5615f43:docs/specs/auth-login.md`). An upgrade re-reads those facts first.
- `tsconfig.app.json` sets `skipLibCheck: true`: the declarations of `@supabase/auth-js` 2.119.2 (`lib/webauthn.dom.d.ts`) clash with the WebAuthn types of TypeScript 6's DOM library. The app's own code is still checked against them. `tsconfig.node.json` keeps `skipLibCheck: false`.
- `room/tsconfig.app.json` sets `skipLibCheck: true` too: `@zoom/meetingsdk` 6.10.5's `index.d.ts` declares `startScreenShare`, `setActiveSpeaker` and `mirrorVideo` without a return type, which strict mode rejects (TS7010). The room's own code is still checked against those declarations, and `room/tsconfig.node.json` keeps it false. Re-check on every SDK upgrade.

## Documentation

- [Design system](docs/design-system.md): tokens, type, components, states and the accessibility rules they follow.
- [Decision log](docs/decisions.md): dated decisions with who made them, including the academy v1 contract conventions and what is still open.
- [Login and session decisions](docs/decisions.md#2026-11-28-slice-2-is-login-and-session): the entries of 2026-11-28 and 2026-11-29, with the release gate for the backend owner still open. The closed spec, with the session design and the library facts, stays in git history: `git show 5615f43:docs/specs/auth-login.md`.
- [Live class spec](docs/specs/live-class-zoom.md): the embedded Zoom class, the room, the handshake and the page's states.
- Contracts: the fixtures in `contracts/academy/v1/`, `contracts/auth/v1/` and `contracts/live/v1/`, one per endpoint response and scenario.
