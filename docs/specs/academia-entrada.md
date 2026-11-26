# Academia OG: entrance screen (slice 1)

- Date: 2026-11-26. Delivery branch: `feat/academia-og`, on top of `origin/main` (3374bbe).
- Sources: product requirements v0.9 (`requisitos-academia-og-v0.9.md`: §1 to §3, §5 to §8) and mockup `01-academia-og.png` at the repository root.
- Owner decisions of 2026-11-26: first slice is screen 01 only; Space Grotesk and Inter as swappable tokens; the data source is pending, so this front has no data layer yet.

## Goal

A runnable frontend base for the OGLAB app that shows the entrance screen of the Academia OG area (mockup 01): design tokens, fonts, the app shell with its top bar and the `/academia` page. Desktop first with centred content (§1, §3 item 5, EST-03); the mobile layout is a later stage.

## Scope

- Screen 01 only, at route `/academia`; `/` redirects to `/academia`.
- This delivery (slice 1 base): tooling, §8 colour tokens, font tokens, router, TanStack Query provider (no queries), top bar, and the page skeleton: h1, subtitle and the two h2 sections, with no cards and no data.
- Cards and per-section states wait for the data source decision.

## Stack

Vite, React, TypeScript with the strictness flags of og-lab-be's `tsconfig.json`, Tailwind CSS v4, React Router, TanStack Query, Vitest with React Testing Library, ESLint `strictTypeChecked`, npm. `.nvmrc` and `engines` target Node 24 like the backend; the project must also run on Node 22. npm scripts are cross-platform (Windows PowerShell included). No mock server, fixture or data layer until the data source is decided.

## Design tokens

- Colours: exactly the 11 colours of the §8 table, one token each; Tailwind's default palette is removed, so no other colour can be used by a utility class.

  | §8 name | Value | Token |
  |---|---|---|
  | Preto vegetal | `#101510` | `plant-black` |
  | Verde OGLAB | `#173D2B` | `oglab-green` |
  | Verde floresta | `#223E30` | `forest-green` |
  | Verde ação | `#39865B` | `action-green` |
  | Verde botânico | `#6B9B73` | `botanical-green` |
  | Dourado OG | `#E4C57B` | `og-gold` |
  | Off-white | `#F5F4EF` | `off-white` |
  | Cinza esverdeado | `#B8C2B7` | `green-gray` |
  | Vermelho de alerta | `#E07171` | `alert-red` |
  | Verde de sucesso | `#69B578` | `success-green` |
  | Azul de informação | `#77AEDD` | `info-blue` |

- Fonts: Space Grotesk for headings and Inter for body text, self-hosted from npm packages, exposed as `--font-heading` and `--font-body`; swapping a family is one change (requirements decision 20 is open).
- Layout: one centred container shared by the top bar and the page content (§8, common visual pattern). Type sizes measured on the mockups (42 px title, 26 px section title) are tokens, not a responsive specification.

## Acceptance criteria

1. Top bar (§3 item 12, §8, NAV-01, NAV-02): one horizontal bar in Verde OGLAB; the logo on the left with no separate "OG Lab" title (a text placeholder until the SVG arrives); centre navigation where "Academia OG" is a link with `aria-current="page"`, marked also by weight and an underline indicator, not by colour alone; the profile on the right. Areas not built (Início, Curadoria, Biblioteca, Comunidade, Eventos and the profile) are plain text: never links, buttons or focus stops, no pointer or hover cue, and each carries the text "Em breve" so its availability does not rest on colour (EXP-03).
2. Page headings (EST-02, EST-02a, NAV-01): one h1 "Academia OG" followed by the subtitle of mockup 01, with the space of the back link reserved above it (§8); two sections in this order, each labelled by its h2: "Cursos gravados" and "Aulas ao vivo".
3. Course cards (CUR-01 to CUR-06) and live class cards (AOV-01 to AOV-05). Blocked: data source pending.
4. Loading, empty and error with retry for each section on its own (ESTADO-01 to ESTADO-03). Blocked: data source pending.
5. Accessibility (EXP-01 to EXP-06): every interactive element is reachable by keyboard with a visible focus indicator; a skip link leads to the main content; at 200% zoom on a 1280 px wide window no information or action is lost or overlapped (the bar wraps); colours come only from the §8 tokens; visible text is in Brazilian Portuguese.
6. No motion to grab attention: the "Ao vivo" badge never pulses, nothing autoplays, no celebration animation or sound; any future motion respects `prefers-reduced-motion`.

## Tests in this delivery

- Top bar: "Academia OG" is the only link and has `aria-current="page"`; the areas not built are present as text and are not links or buttons.
- Page: h1 "Academia OG"; h2 "Cursos gravados" then "Aulas ao vivo"; `/` redirects to `/academia`.

## Out of scope

Screens 02 to 04, authentication and access rules, the video player (Google Drive embed, a later slice), chat, the Eventos calendar, the mobile layout, filters and search.

## Open

- Data source for courses and live classes (blocks criteria 3 and 4).
- Logo SVG: a text placeholder stands in until it arrives; the logo is never cropped from the mockup PNG.
- Typography, requirements decision 20: fonts are tokens, so a swap is one change.
