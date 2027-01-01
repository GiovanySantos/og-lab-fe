# OG Lab frontend

This repository is the frontend of OG Lab, the private community platform: a React app and, in `room/`, the separate package that runs the live class with the Zoom Meeting SDK. This file is the entry point for coding agents from any provider; read it before any change.

## How a change reaches dev and main

Read [docs/workflow.md](docs/workflow.md) before you branch, commit, push or open a pull request. In short:

```
your branch  --pull request-->  dev  --«Deploy main» job-->  main
```

- Branch from `origin/dev`. Open every pull request against `dev`, never `main`.
- Run `npm run check` and see it pass before every push and before opening or updating a pull request.
- Push only your own branch. Never push to `dev` or `main`, never approve or merge a pull request, and run «Deploy main» only when explicitly asked.
- Fill in the [pull request template](.github/PULL_REQUEST_TEMPLATE.md) in English, AI usage included.

## Where things are

- [README.md](README.md), in Brazilian Portuguese: running the app, the mock scenarios, the scripts and the CI jobs.
- [docs/decisions/](docs/decisions/README.md) and [docs/decisions.md](docs/decisions.md): the dated product and engineering decisions, the ones since 2026-12-22 one file each in the folder and the earlier ones in the file, which takes no new entries. Read the entries that touch your change; when your change sets or reverses a decision, add a new file as that folder's README says, without rewriting earlier entries.
- [docs/design-system.md](docs/design-system.md): tokens, type, components, states, focus, motion and accessibility rules.
- `contracts/`: the API contracts this repository owns and og-lab-be copies byte for byte (see [docs/workflow.md](docs/workflow.md#9-changes-that-span-og-lab-fe-and-og-lab-be)).
- `src/features/<area>/`: one folder per product area; `src/app/` holds the routes and the shell, `src/lib/` the shared helpers, `src/mocks/` the MSW handlers used by `npm run dev` and the tests.

## Rules that hold for every change

- Text the user sees is in Brazilian Portuguese. Code, tests, comments, commit messages, pull requests and the documents under `docs/` are in English; the README stays in Portuguese, and so do `CONTRIBUTING.md` and `CODE_OF_CONDUCT.md` (the official pt-BR translation of the Contributor Covenant 2.1), at the owner's request (2026-12-09).
- Keep strict TypeScript and ESLint with no warnings. Do not add `any`, type assertions to silence errors, or lint suppressions to get a green run.
- Change the tests with the code. Do not lower the coverage floors of `vite.config.ts` and `room/vite.config.ts`, and do not skip or delete a test to pass.
- Nothing of OG Lab may be indexed or read by crawlers, AI crawlers included. Keep `robots.txt`, the `X-Robots-Tag` header and the robots meta in the app and in the room; `npm run test:dist` fails a build that loses them.
- The app holds no Supabase value and talks only to og-lab-be, on its own origin. Never add a secret or a key to the code, to a `VITE_` variable or to a workflow.
- Privacy comes first: every photo or video a person sends must be stripped of all its metadata by og-lab-be before it is stored, keeping only the media; the app never relies on the browser for this. Do not add analytics, trackers or third-party scripts; the one exception, approved by the owner, is Cloudflare Turnstile on «Esqueci minha senha» only ([docs/decisions.md](docs/decisions.md), 2026-12-09).
- Desktop matters as much as mobile; follow the design system's breakpoints and accessibility target.
- Every form field says whether it is required or optional (`need` on `TextField`, `TextAreaField` and the selects; see [docs/design-system.md](docs/design-system.md), «TextField»), and the mark matches the form's own check. og-lab-be never refuses an optional field left out, `null` or empty; keep the two in step (owner, 2027-01-01).
- Before adding a dependency, check it is needed, maintained and free of advisories; CI's dependency review refuses one with a moderate or worse advisory.
