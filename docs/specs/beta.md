# The closed beta's bug reports

Owner, 2026-12-28 («Relato de bugs do beta fechado»; decision [2026-12-28-beta-reports.md](../decisions/2026-12-28-beta-reports.md)). Contract: `contracts/beta/v1/`, the same bytes in og-lab-be. Code: `src/features/beta/`.

## What the tester sees

- **The strip «Beta fechado»** above every page of the members' app, the sign-in included, never on the public pages (`/public/…`). From `md`, 40 px: «O OG Lab está em teste com um grupo convidado. Algo pode falhar, e cada relato ajuda a corrigir. Relatar problema». Not on a phone, where the «BETA» button of the app's top bar takes its place (owner, 2026-12-28, [phone layout](../decisions/2026-12-28-phone-layout.md)). It never closes. Its height is `--beta-h` (`src/styles/index.css`), which every page that fills the window takes off its own.
- **The tab «Relatar problema»** on the window's right edge, gold, over every page and every state. From `md` it reads «Relatar problema» down the edge. On a phone it shows only where the app keeps no place for the «BETA» button (the sign-in, an error page, while a modal dialog is open), as its icon alone, 32 × 44 px; elsewhere the gold «BETA» button in the top bar and in each open conversation's bar (`data-beta-slot`, `BetaPill.tsx`) opens the report. A red count says how many reports wait in the outbox. A modal `<dialog>` makes the rest of the page inert, so while the app shows one the tab moves inside it.
- **The dialog «Relatar um problema»**: how to write a useful report (what you tried, what happened, what you expected, an example, and that the page, the device and the last steps already go along); «O que aconteceu» (Algo quebrou, Fiquei confuso, Tenho uma ideia); «Descreva» (required, up to 4000 characters); one image, chosen or pasted, for a signed-in member only; «Você conseguiu continuar?»; and «Vai junto automaticamente», which «Ver tudo o que vai junto» opens in full: the page, every device fact, what the server adds about the account and every step.
- After sending: «Relato enviado» with its reference (`R-0042`). When the server does not answer: «Guardamos seu relato», kept in the outbox and sent on its own later, with «Copiar relato». When it can be neither sent nor kept: «Não foi possível enviar», with «Copiar relato».

The mobile entry is in `BetaPill.tsx`, `BetaBanner.tsx` and `ReportTab.tsx`; the app's bars only keep an empty `data-beta-slot`, which the beta's own root fills.

## Independence from the app

The reporter has its own React root (`#beta`, after `#root`) and draws the strip into `#beta-banner`, before it, with no router, query client or session context of the app. It sends with the browser's `fetch`, not the app's HTTP layer, and reads the session's token only through `currentSessionLink()`, bounded to 3 s: any failure there sends the report with no account, which og-lab-be accepts (no image then). An image goes first through media v1 (`use=message`); if its upload fails the report goes without it and says so. If og-lab-be refuses the image (422), the report goes again without it.

## The journal («caixa-preta»)

`startJournal` runs in `main.tsx` before the app, and keeps the newest 80 steps of the last day in `sessionStorage`, so a reload after a freeze keeps the steps before it:

| Step | Text |
|---|---|
| `page` | The route template (`/diarios/:id`), checked every 500 ms (React Router fires no event) |
| `tap` | The accessible name of a button, link, tab, menu item, option or summary; never a field |
| `request` | `METHOD /template → STATUS em N ms (x-request-id)` or `→ sem resposta (ErrorName)`; another origin by its host; never `/beta/`, nor a request the app aborts (`AbortError`) or a reload cancels (from `beforeunload`, for a second if the page stays) |
| `error` | An uncaught error's or rejection's class and message |
| `notice` | The text of a `role="alert"` and the title of an open dialog, once each |
| `network`, `visibility` | Going off-line and back; leaving the app and coming back |

Every step's text has its e-mail addresses replaced by «[e-mail]» (a member's row in «Gestão» names one; found in R-0002). It never keeps a typed value, a request or response body, a query string, a cookie, a header but `x-request-id`, a token or a password.

## Outbox

A report og-lab-be could not take (no answer, 429, 5xx) is kept in `localStorage` (`oglab.beta.outbox`, the newest 10) and sent again at the next start, when the browser goes back on-line, and every minute while one waits. Each keeps its `clientId`, so a send that arrived with its answer lost stores nothing twice. A report refused for good (400, 403) is dropped.

## Switching it off

The hosting Worker answers `GET /app-config/beta` with `{ "closedBeta": boolean }` from its `CLOSED_BETA` variable: on unless it reads `off` ([infra.md](../infra.md)). Until that answer arrives, or when it cannot be read, the strip and the tab show.

## Triage in «Gestão» › «Bugs»

The admins read the reports in «Gestão» › «Bugs» (`src/features/gestao/bugs/`, `contracts/beta/v1/` «Triage», [docs/decisions/2026-12-28-bug-triage.md](../decisions/2026-12-28-bug-triage.md)) and link each one to a problem, the cause, or dismiss it. It is never a conversation: nothing there writes to the tester. The panel's «Bugs» tile and the counter beside «Gestão» in the menu (`useUntriagedBugCount()`) are the only notice the team gets of a new report.

## Development

`?beta=off` hides both; `?betaReports=down` answers 503, so a report goes to the outbox; `?betaTriage=empty|error|forbidden` sets «Bugs» (README, mock scenarios).
