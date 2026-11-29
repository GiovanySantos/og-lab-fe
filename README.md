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

Open the address Vite prints (usually `http://localhost:5173`). Every page except `/entrar` needs a session, so the app first shows the login page; after signing in, `/` redirects to `/academia`.

No server exists yet. In development, [MSW](https://mswjs.io) serves the academy v1 contract from `contracts/academy/v1/` and a mock of Supabase Auth from `contracts/auth/v1/`. Any e-mail and password sign in. The session lives only in memory, so a reload asks to sign in again ("Sua sessão expirou…") and then returns to the same page.

Each endpoint takes a scenario from the address when the app starts; after the redirect to `/entrar`, the `voltar` parameter keeps it. For example `http://localhost:5173/academia?courses=empty&liveClasses=error`:

| Parameter | Values | What it does |
|---|---|---|
| `courses`, `liveClasses` | `default`, `empty`, `error` | The academy sections |
| `login` | `default`, `invalid-credentials`, `invalid-input`, `rate-limited`, `unauthorized`, `not-found`, `error` | The answer to the sign-in |
| `session` | `default`, `expired` | `expired`: the academy API answers 401, so the first call after signing in ends the session |

Production builds do not include the mocks, so outside development the sections show their error state until a server exists.

MSW logs the requests it mocks in the browser console. With the auth mock that includes the sign-in, so the typed password shows there; against the local Supabase (below) the worker logs nothing.

## Against the local Supabase

When og-lab-be's local Supabase is running (its README, «Local Supabase», has the steps and the seeded account), development can sign in for real:

1. Start the backend's stack, then run `npx supabase status` in the backend to read its API URL and its «Publishable» key.
2. Put those two values in `.env.development.local`, at the root of this repository, as `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Never put there the secret, anon or service_role keys `status` also prints; the dev server refuses them.
3. Restart `npm run dev`, open `/entrar` and sign in with the account in og-lab-be's README.

The values live only in that file. Vite reads it in development only, so `npm test` and `npm run build` never see it, and `.gitignore` keeps it out of git. Never put them in `.env`, in `.env.local` or in a command's environment: tests and builds read those too. The URL must be `http://` or `https://` on `127.0.0.1` or `localhost`, with a port at most; any other address stops the app with a message naming `VITE_SUPABASE_URL`, and one value without the other stops the dev server.

In this mode sign-in, refresh and «Sair» go to the local Supabase Auth. The academy data still comes from the fixtures, served only to a token the local Supabase still accepts. The `login` parameter has no effect; `courses`, `liveClasses` and `session` still work. Removing the file and restarting `npm run dev` brings the mocks back.

## Environment variables

Production builds read Supabase Auth from exactly two variables, both public by design (see `.env.example`):

| Name | Value |
|---|---|
| `VITE_SUPABASE_URL` | The project URL, `https://<project>.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | A publishable key, `sb_publishable_…` |

Tests always use the mocks, whatever these say. Development does too, unless `.env.development.local` sets both values ([Against the local Supabase](#against-the-local-supabase)). A build without either variable passes, and its login answers "Não foi possível entrar agora".

`config/publicEnv.ts` fails the build, the dev server and the tests on any other `VITE_` name (from `.env` files or the process environment), a Vite `envPrefix` other than `VITE_`, a key that is not publishable (secret and legacy JWT keys included), a URL that is not http(s), carries credentials or is not https in a build, or only one of the two variables set; an empty value counts as not set. The build also fails when a text file it writes to `dist/` contains `sb_secret_` or a JWT-shaped string: the bundle, `index.html` and the files copied from `public/`. Nothing else that is secret may go in a `VITE_` variable: it would reach every browser.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server with the mocks, or against the local Supabase |
| `npm run build` | Type-check and production build into `dist/` |
| `npm run preview` | Serve the production build |
| `npm run typecheck` | TypeScript checks |
| `npm run lint` | ESLint with no warnings allowed |
| `npm test` | Vitest, once |
| `npm run test:watch` | Vitest in watch mode |
| `npm run check` | Lint, type-check, tests and build |

## Dependencies

- `typescript` is pinned to patch releases (`~6.0.3`): TypeScript minor releases can change type checking, and `typescript-eslint` 8.74 supports TypeScript only below 6.1 (`>=4.8.4 <6.1.0`). Move both together once `typescript-eslint` accepts a newer TypeScript.
- `@supabase/auth-js` is pinned to an exact version (`2.119.2`): the session design relies on its source as read for the login spec ([decision log](docs/decisions.md#2026-11-28-supabaseauth-js-alone-at-an-exact-version); the facts are under "Library facts relied on" in `git show 5615f43:docs/specs/auth-login.md`). An upgrade re-reads those facts first.
- `tsconfig.app.json` sets `skipLibCheck: true`: the declarations of `@supabase/auth-js` 2.119.2 (`lib/webauthn.dom.d.ts`) clash with the WebAuthn types of TypeScript 6's DOM library. The app's own code is still checked against them. `tsconfig.node.json` keeps `skipLibCheck: false`.

## Documentation

- [Design system](docs/design-system.md): tokens, type, components, states and the accessibility rules they follow.
- [Decision log](docs/decisions.md): dated decisions with who made them, including the academy v1 contract conventions and what is still open.
- [Login and session decisions](docs/decisions.md#2026-11-28-slice-2-is-login-and-session): the entries of 2026-11-28 and 2026-11-29, with the release gate for the backend owner still open. The closed spec, with the session design and the library facts, stays in git history: `git show 5615f43:docs/specs/auth-login.md`.
- Contracts: the fixtures in `contracts/academy/v1/` and `contracts/auth/v1/`, one per endpoint response and scenario.
