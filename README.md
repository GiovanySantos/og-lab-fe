# og-lab-fe
OG Lab social media project

## Requirements

- Node.js 24 (see `.nvmrc`); Node.js 22.22.2 or later also works.
- npm.

## Getting started

```sh
npm install
npm run dev
```

Open the address Vite prints (usually `http://localhost:5173`); `/` redirects to `/academia`.

No server exists yet. In development, [MSW](https://mswjs.io) serves the academy v1 contract from `contracts/academy/v1/`. Each endpoint takes a scenario from the address, `default`, `empty` or `error`, for example `http://localhost:5173/academia?courses=empty&liveClasses=error`. Production builds do not include the mocks, so outside development the sections show their error state until a server exists.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server with mocks |
| `npm run build` | Type-check and production build into `dist/` |
| `npm run preview` | Serve the production build |
| `npm run typecheck` | TypeScript checks |
| `npm run lint` | ESLint with no warnings allowed |
| `npm test` | Vitest, once |
| `npm run test:watch` | Vitest in watch mode |
| `npm run check` | Lint, type-check, tests and build |

## Documentation

- [Academia OG entrance screen spec](docs/specs/academia-entrada.md): scope, acceptance criteria and the academy v1 contract.
