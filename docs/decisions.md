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
