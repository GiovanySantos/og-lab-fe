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

## Dependencies

- `typescript` is pinned to patch releases (`~6.0.3`): TypeScript minor releases can change type checking, and `typescript-eslint` 8.74 supports TypeScript only below 6.1 (`>=4.8.4 <6.1.0`). Move both together once `typescript-eslint` accepts a newer TypeScript.

## Documentation

- [Design system](docs/design-system.md): tokens, type, components, states and the accessibility rules they follow.
- [Decision log](docs/decisions.md): dated decisions with who made them, including the academy v1 contract conventions and what is still open.
- Academy v1 contract: the fixtures in `contracts/academy/v1/`, one per endpoint response and scenario.
