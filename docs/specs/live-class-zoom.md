# Live class with embedded Zoom (MVP)

- Date: 2026-11-28. Delivery branch `feat/academia-og`; work branch `fe/live-zoom`, from 0b6bb08 (login integrated). Backend: a local branch of `og-lab-be` from `main` 6ca0d61. Nothing is pushed without the repository owner's agreement.
- Sources: requirements v0.9 (`requisitos-academia-og-v0.9.md`), namely §3 item 4, AOV-04a to AOV-06, LIVE-01 to LIVE-08, ACESSO-01, ACESSO-05 and ACESSO-07, criterion 10, and open decisions 5, 12 to 14 and 16 to 19. Also the [decision log](../decisions.md), the [design system](../design-system.md) and the [login spec](auth-login.md) with its release gate.
- Review: this spec covers auth, a third-party integration and secrets, so an independent code reviewer reads it before any code.
- Zoom facts come from the official docs, read 2026-11-28 and cited by path under `developers.zoom.us/docs/`. **(confirm)** marks a fact not verified there; each one is checked before the code that relies on it (T4).

## Goal

A signed-in student clicks «Entrar na aula» and watches the live class inside OGLAB at `/academia/aula-ao-vivo/:id`, with Zoom's chat beside it. The backend verifies the student, registers them on the class's Zoom meeting and returns a short-lived join. The Zoom secrets never leave the backend. The owner marked four pains: not leaving the platform, only signed-in students, chat beside the class, and attendance tracked. In this MVP, attendance is only confirmed at Zoom, not built (see Out of scope).

## Decisions

- **2026-11-28, owner.** The live class happens inside the platform (§3 item 4, AOV-04a, LIVE-01, LIVE-08). Linking out to Zoom instead of embedding it is ruled out.
- **2026-11-28, owner.** This MVP opens the next batch.
- **2026-11-28, owner.** The host is a paid OGLAB Zoom account (Pro or higher) with the instructors as users of it. The Meeting SDK app is created in that same account.
- **2026-11-28, owner.** Access is by per-student registration plus a waiting room.
- **Spec defaults (open to the reviewer).** The page reads the class from `GET /academy/live-classes`. Zoom approval is manual, and the backend approves its own registrants. Zoom's chat sits in the right column. The join times out after 20 s. The SDK is pinned to an exact version.

## Contract (`contracts/live/v1/`, committed before either side's code)

The academy v1 conventions apply (decision log, 2026-11-26): one fixture per response and scenario holding `endpoint`, `status` and `body`, camelCase fields, and fictitious data. Error bodies are `{ "error": string }` and are never shown to the person. The request is `POST /academy/live-classes/{id}/join`, with `Authorization: Bearer <Supabase access token>` and no body. Every answer carries `Cache-Control: no-store`.

| Fixture | Status | Body |
|---|---|---|
| `join.default.json` | 200 | `{ "join": { meetingNumber, passcode, signature, userName, userEmail, registrantToken } }`. `meetingNumber` is a string of 9 to 11 digits (confirm). `signature` is a JWT-shaped fake. All fields are non-empty strings. |
| `join.forbidden.json` | 403 | The token is valid, but the account cannot join: it has no e-mail, or no name under Q4. |
| `join.not-found.json` | 404 | Unknown class id. |
| `join.not-live.json` | 409 | The class is not `live`. |
| `join.unavailable.json` | 503 | Zoom, the JWKS or the configuration failed. |

- **401.** A 401 reuses `contracts/auth/v1/unauthorized.json`.
- **Mapping.** At the SDK call the front maps `passcode` to `password` and `registrantToken` to `tk`, and nothing else. Zoom's `join_url` never enters the contract.
- **Validation and drift.** An off-contract body becomes the front's error state. The backend keeps a byte-identical copy of the folder, which the Tech Lead checks with `cmp` at integration. The backend's route test compares keys, types and statuses with the fixtures.
- **Fixture imports.** Only tests and mocks import the fixtures, because the login spec's build scan (criterion 18) fails on JWT-shaped strings.

## Backend (`og-lab-be`)

The backend follows its `AGENTS.md` and `.github/instructions/`. The layers are routes, domain, repositories and clients, and each port is declared by its consumer. Dependencies are injected explicitly and wired in `src/index.ts`. Coverage stays at 100%, the dependency ledger is kept, and `npm run pipeline` passes before handover. `AGENTS.md` says to push by default, but here the repository owner's rule wins (decision log, 2026-11-26).

1. **Who calls.** The `AccessTokenVerifier` port has a `SupabaseJwtVerifier` adapter built on `jose`, implementing items 3 and 4 of the login spec's release gate. It verifies against the JWKS at `<SUPABASE_URL>/auth/v1/.well-known/jwks.json` with `algorithms` fixed to the project key's algorithm (ES256 for new keys; confirm in the project). It checks `iss = <SUPABASE_URL>/auth/v1`, `aud = authenticated` and `exp`. It rejects a `role` other than `authenticated` and an `is_anonymous` other than `false`, with 401, before any Zoom call. Authorization uses `sub` only; `email` is read only to register, and `user_metadata` is never read.
2. **Use case `joinLiveClass(classId, student)`.** `LiveClassCatalog.findById` gives 404 when the class is absent and 409 when it is not `live`. A student with no e-mail, or with no name from the Q4 source, gets 403. `MeetingRegistrar.ensureRegistered` then gives the registrant token, and `JoinSigner.sign` gives the signature.
3. **`ZoomRegistrar`.** It runs over a `ZoomApiClient`, which uses Server-to-Server OAuth and plain `fetch` with a timeout on each call. It reads the passcode from `GET /meetings/{id}` (field `password`, confirm), so OGLAB stores none. Next it looks for an approved registrant with this e-mail (`GET /meetings/{id}/registrants?status=approved`). Only when there is none, it adds one (`POST /meetings/{id}/registrants` with `email`, and `first_name` from Q4) and approves it (`PUT /meetings/{id}/registrants/status`). It takes `tk` from `join_url` (confirm). The lookup comes first for two reasons: repeated clicks, and Zoom's daily cap on registrations per e-mail (recalled; confirm on Zoom's rate-limit page).
4. **`ZoomSdkSigner`.** It signs HS256 with the Meeting SDK Client Secret. The payload holds `appKey` (the SDK Client ID), `mn`, `role: 0` (never 1), `iat` (now − 30 s), and `exp` = `tokenExp` = `iat + 1800`. That is the minimum Zoom accepts; the range runs from `iat + 1800` s to `iat + 48` h (`…/meeting-sdk/auth/`).
5. **Failures.** A Zoom error or timeout, a JWKS failure, or a missing configuration gives 503 with the fixture's text, never Zoom's. The outbound calls together stay under 15 s. A missing variable is logged by name only, and `/health` stays 200.

- **Environment.** The configuration lives in the server environment only: `SUPABASE_URL`, `ZOOM_SDK_CLIENT_ID`, `ZOOM_SDK_CLIENT_SECRET`, `ZOOM_S2S_ACCOUNT_ID`, `ZOOM_S2S_CLIENT_ID` and `ZOOM_S2S_CLIENT_SECRET`.
- **Logs.** The request log line stays `method originalUrl status ms`, and the path holds only the class id. Tokens, the signature, `tk`, the passcode, e-mails, Zoom bodies and secrets are never logged.
- **S2S token.** It is fetched again for each join, because reusing it is a cache decision that `AGENTS.md` reserves (T3).
- **Dependencies.** `jose` is the only new runtime dependency, and the server uses no Zoom package.

## Frontend

**Gate 0, before any frontend code (Tech Lead and lockfile owner).**

- **The conflict.** `npm view` (2026-11-28) shows `@zoom/meetingsdk` 6.10.5, the latest, with these peers: `react` and `react-dom` at exactly 18.3.1, `redux` 4.2.1, `react-redux` 8.1.3, `redux-thunk` 2.4.2 and `lodash` ^4.18.1. The app is on React 19.3, so the install should fail with ERESOLVE (confirm).
- **The spike.** A spike in scratch picks one of three routes. (a) Override the peers to React 19, if Component View runs there; Zoom does not support it. (b) A same-origin page with its own Vite entry that maps Zoom's `react` to an aliased 18.3.1, embedded by iframe; this also isolates Zoom's code from the auth memory. (c) Wait for Zoom to support React 19.
- **Recording the choice.** `--legacy-peer-deps` is rejected. The README's Dependencies list records the choice.

**Files.**

- `src/features/live/`: `LiveClassPage.tsx` and `liveContract.ts`, each with its test. `useJoinLiveClass.ts` is a mutation that is never retried, because a retry registers again.
- `src/features/live/`, the meeting client: `meetingClient.ts` is the `MeetingClient` port (`join`, `leave`, `onStatus`, `dispose`). `zoomMeetingClient.ts` is the only importer of `@zoom/meetingsdk/embedded`, through a dynamic `import()`. `fakeMeetingClient.ts` serves tests and dev.
- `src/lib/http.ts`: `postJson`, with the Bearer, 401, origin and timeout rules of `getJson`.
- `src/app/routes.tsx`: the lazy route `academia/aula-ao-vivo/:id`.
- `src/components/PageHeader.tsx`: an optional back link.
- `LiveClassCard.tsx` (`liveClassViews`, today «Em breve»): «Entrar na live» (`live`) and «Ver detalhes» (`scheduled`) become links to the page, keeping their validated labels.
- `src/mocks/liveHandlers.ts`: `?liveJoin=default|forbidden|not-found|not-live|unavailable`, plus `?meeting=default|load-fail|join-fail|closed` for the fake client.
- `package.json`, after Gate 0, with an exact pin; `README.md`; `docs/design-system.md`.

**Page.** From the top: the back link «← Voltar à Academia OG» (LIVE-08); the h1, a `PageTitle` with the class title; and the subtitle «Aula ao vivo · 12 nov · 19h00». Below them, as in mockup 04, the panel «Sala da aula» (h2) holds the static badge, with «Chat da aula» (h2) on the right. A `role="status"` region exists from the first render. Nothing spins or autoplays. The states, with their pt-BR text:

1. **Loading.** «Carregando aula…».
2. **List error.** An alert `Panel` and «Tentar novamente», as in the section states.
3. **Id not in the list** (unknown, or ended, since v1 lists no ended classes). «Esta aula não está disponível agora.» and the back link.
4. **`scheduled`.** The badge «Agendada», «Esta aula começa em 16 nov · 18h00.» and a secondary «Verificar de novo» that refetches. Nothing polls and nothing joins on its own.
5. **`live`, not joined.** The badge «Ao vivo», the primary «Entrar na aula» and the note «A aula abre nesta página, com microfone e câmera desligados.» (setup step 6).
6. **Sent.** The button reads «Entrando…» and stays focusable. A second activation sends nothing.
7. **Refused.** A 403 shows «Você não tem acesso a esta aula. Fale com a equipe OGLAB.» (ESTADO-05). A 404 is state 3. A 409 refetches the list, which gives state 4 or 3. A 503, a network failure, a timeout or a body outside the contract shows «Não foi possível entrar na aula agora. Tente de novo em instantes.» with «Tentar novamente». A 401 ends the session (login spec, criterion 15).
8. **Accepted.** «Conectando à sala da aula…» while the SDK loads and joins. Nothing claims the student is in the class before the client reports the connection.
9. **SDK load failure** (chunk, Zoom's assets, CSP or browser). «Não foi possível abrir a sala da aula neste navegador.» and «Tentar novamente». On a phone or tablet, while Q2 is open: «Por enquanto, a aula ao vivo abre num computador.»
10. **SDK refuses the join.** «A sala da aula recusou a entrada. Tente de novo.»
11. **In class.** Zoom's own interface fills the class panel, and Zoom's waiting room shows until the instructor admits the student (confirm in Component View). Zoom's chat is docked in the right panel through the SDK's `customize` placement (confirm). Zoom's reconnecting event shows «Reconectando…».
12. **Closed.** The list is refetched. While the class is still `live`: «Você saiu da sala da aula.» and «Entrar de novo». Otherwise: «A aula foi encerrada.» The back link stays.

**Rules.**

- **LIVE-06.** Before joining, the chat panel says «O chat da aula abre junto com a sala.» and never shows a fake chat or input. Inside the meeting, the chat follows Zoom's settings.
- **Leaving.** The back link, Back and «Sair» leave the meeting and dispose the client, once. The SDK's leave-on-unload option (confirm the name) covers closing the tab.
- **Focus** follows the design system: the h1 on arrival, `role="alert"` for errors, and «Tentar novamente» moves focus to the panel's h2.
- **Secrets.** The mutation function passes the response straight to `client.join`, returns nothing, and has `gcTime: 0`. The signature, the passcode and `tk` never reach React state, a cache, the URL, storage or a log.
- **Zoom's UI language.** It may offer pt-PT and not pt-BR (confirm).
- **SDK storage.** The SDK may write its own storage keys (confirm). None may hold an OGLAB token or a join secret.
- **Bundle and CSP.** `component-view.umd.min.js` is 3.69 MB in 6.10.5, and its assets load from Zoom's servers by default; `assetPath` self-hosting is a follow-up. The hosting CSP (a login-spec follow-up) needs `'wasm-unsafe-eval'` and Zoom's origins. COOP/COEP are not needed with WebRTC (`…/meeting-sdk/web/sharedarraybuffer/`).
- **Component View limits.** Desktop only; no polls, Q&A, full screen or PiP. Zoom recommends Client View on mobile (`…/web/component-view/supported/`, `…/web/browser-support/`).
- **Public config.** No new `VITE_` name, and `config/publicEnv.ts` is unchanged. The SDK Client ID reaches the browser only inside the signature.

## Zoom account setup (team steps, no code)

1. **Account.** Pro or higher, with each instructor a licensed user. Registration needs a licensed host (`…/isv/workflows/join-meeting-reg/`).
2. **Meeting SDK app** in this account (today a General app with the Meeting SDK feature; confirm). Keep its Client ID and Client Secret. Same-account meetings need only the JWT, with no Marketplace review and no OBF (`…/meeting-sdk/auth/`, OBF transition post).
3. **Server-to-Server OAuth app** in the same account (Account ID, Client ID, Client Secret). Its scopes are `meeting:read:meeting:admin`, `meeting:read:list_registrants:admin`, `meeting:write:registrant:admin` and `meeting:update:registrant_status:admin`. These granular names are to confirm; the classic ones are `meeting:read:admin` and `meeting:write:admin`. Then activate the app.
4. **Secrets.** The five values go only to the backend host's secret store, set by the backend owner, and never to chat, the board, a repository or e-mail. The backend owner names who rotates them and when.
5. **Each class meeting**, under the instructor's user: registration required with manual approval, the waiting room on, join before host off, a passcode, and participants muted with video off on entry.
6. **Participant features** (decision 13 is open; principle 2). Turn off renaming, participant screen share (host only), reactions, the join and leave sound, private chat, participant whiteboard and annotation, local and cloud recording, the feedback survey, and the confirmation and reminder e-mails. Confirm each setting, and lock it at account level where Zoom allows.
7. **Minimum versions.** Zoom sets a minimum SDK version every quarter (`…/meeting-sdk/minimum-version/`), so the frontend's pin is reviewed each quarter.

## Acceptance criteria

These run without Zoom. The frontend uses Vitest, React Testing Library, MSW and `fakeMeetingClient`. The backend uses Jest with injected doubles, a local JWKS from a generated key pair, and an injected `fetch` that stands in for Zoom.

1. **Contract.** The fixtures exist. The validator accepts `join.default.json` and rejects each missing field, each wrong type and a non-digit `meetingNumber`.
2. **Token checks.** Each of these gets 401 with no Zoom call: no token; an expired one; a wrong `iss` or `aud`; another `alg`, including `none` and HS256 with the public key; an unknown `kid`; a tampered signature; `role: anon`; `is_anonymous: true`; no `sub`. A `user_metadata` that claims a role or another e-mail changes nothing.
3. **Class and account checks.** These get no Zoom call: an unknown class gets 404, a class that is not live gets 409, and an account with no e-mail or name gets 403.
4. **Registration.** An existing approved registrant is reused, with no add and no approve; otherwise one is added and approved. `tk` comes from `join_url`, which is absent from the body. A Zoom 4xx, 5xx or timeout gives 503 with no Zoom text. Every answer has `Cache-Control: no-store`.
5. **Signature.** Decoded with the test secret, the header is HS256 and the payload is exactly `appKey`, `mn`, `role: 0`, `iat`, `exp = iat + 1800` and `tokenExp`.
6. **Logs and configuration.** A console spy over every path finds no token, signature, `tk`, passcode, e-mail or secret. With the configuration missing, the join gives 503 and logs names without values, and `/health` gives 200.
7. **Backend gate.** Coverage is 100%, `npm run pipeline` passes, and the bodies match `contracts/live/v1/`.
8. **Route and bundle.** The route is behind `RequireSession`. The build manifest shows the `/academia` and `/entrar` chunks without `@zoom/meetingsdk`. Before the click there is no join request and no client.
9. **Join.** Only «Entrar na aula», by mouse or keyboard, joins. A double activation sends one request.
10. **States.** States 1 to 12 show their exact text. The badge is static, nothing spins, and the status region exists from the first render. The order is «Entrando…» (sent), then «Conectando…» (accepted), then the class only on the fake client's connected event.
11. **Join data.** The fake client gets `password = passcode` and `tk = registrantToken`. After a join, the signature, passcode and `tk` are absent from the query and mutation caches, the router's locations, `localStorage`, `sessionStorage`, `document.cookie` and `console.*`.
12. **Leaving.** The back link, Back and «Sair» each call `leave` and `dispose` once, and focus moves to the new h1.
13. **Accessibility.** WCAG 2.2 AA for our parts: keyboard order, visible focus, 320 px reflow, and no state by colour alone. Zoom's interface is checked in criterion 15.
14. **Public config.** `publicEnv.test.ts` passes unchanged, with no new `VITE_` name.
15. **Manual end-to-end, once.** It uses a test meeting of the OGLAB account, the real backend and Supabase, and needs the real-backend dev mode being specified on `fe-dev-supabase`. A test student signs in, opens the class and clicks. They wait in the waiting room and are admitted. They see video and chat side by side, and renaming, sharing and reacting are blocked. Leaving and rejoining reuses the registrant. A second tab's attempt to join is recorded. Storage holds no `tk` and no signature. Zoom's participant report lists the student. Each result is recorded in the PR.

## Security notes and limits

- **Meeting number and passcode** reach the browser (Zoom's model), so any signed-in student can read them. The controls are the backend's manual approval and the waiting room. With automatic approval, anyone with the number could probably self-register on Zoom's page (confirm).
- **`tk`.** A registrant's join URL "can be used once concurrently" (`…/isv/workflows/join-meeting-reg/`), so a shared `tk` cannot seat two people at once. Whether a second join displaces the first: confirm.
- **Signature.** Role 0, one meeting, about 30 min. Whoever holds it with the passcode and `tk` joins as that student, so it is never logged or stored.
- **Display name.** If the SDK shows the browser's `userName` rather than the registrant's name (confirm), a student could show any name even with renaming off. The waiting room is the backstop (Q4).
- **The SDK runs in our origin** with the page's privileges, auth-js memory included. The mitigations are the exact pin, the quarterly review and Gate 0 route (b). Zoom-hosted assets are a supply-chain dependency.
- **No revocation mid-class** (decision 5).
- **LGPD.** Registration sends the student's name and e-mail to Zoom. Legal counsel judges this, not us (Q6).
- **Production** waits for the login spec's release gate, Q6, and setup steps 4 to 6.

## Out of scope

- **Content and recording.** Materials (§2, decision 12) and recording (AOV-06, decision 14).
- **Attendance on the platform.** Zoom's participant report is to be confirmed, not built. It needs Pro and `report:read:list_meeting_participants:admin` (confirm).
- **Interaction.** Our own chat, polls and Q&A, and reminders (decision 13).
- **Access.** Removing a student who loses permission mid-class (decision 5), and roles.
- **Other screens and modes.** Client View and the mobile layout, the Eventos calendar, and an admin screen for classes.

## Open questions

For the owner, through the Tech Lead. None is decided here.

- **Q1.** «oglab: Na aula ao vivo, o que o aluno faz além de assistir?»
  - **Assiste e escreve no chat do Zoom; o professor libera a voz de quem levantar a mão (Recomendado)**. Por quê: atende à dor do chat ao lado da aula, e o professor controla quem fala. Contra: quem quer falar depende de o professor notar a mão (o recurso está a confirmar no Component View).
  - **Só assiste e escreve no chat.** Por quê: é o mais simples, sem microfone de aluno. Contra: ninguém fala com o professor de viva voz.
  - **Assiste, conversa no chat e liga microfone e câmera quando quiser.** Por quê: vira uma roda de conversa. Contra: mais ruído e mais moderação, e a câmera pesa na conexão.
- **Q2.** «oglab: No celular, como o aluno assiste à aula ao vivo?»
  - **Sala do Zoom em tela cheia dentro do OGLAB (Client View) (Recomendado)**. Por quê: é o modo que o Zoom recomenda no celular, e o aluno não sai da plataforma. Contra: o chat fica dentro da tela do Zoom, não ao lado; é um segundo modo para construir e testar.
  - **Por enquanto, só no computador; no celular a página avisa.** Por quê: nada a construir agora, e o projeto começa pelo desktop. Contra: quem só tem celular não assiste.
- **Q3.** «oglab: Quando a aula vira «Ao vivo» e o botão «Entrar na aula» libera?» (decisão 16)
  - **No horário marcado, até o fim previsto que a equipe cadastra (Recomendado)**. Por quê: é simples e o «Ao vivo» é honesto; a sala de espera segura o aluno até o professor admitir. Contra: se o professor atrasa, o aluno espera; depois do fim previsto, ninguém novo entra.
  - **Só quando o professor abre a reunião no Zoom.** Por quê: o «Ao vivo» é sempre verdade. Contra: o backend precisa consultar o Zoom ou receber avisos dele, com mais integração e mais falhas possíveis.
  - **15 minutos antes do horário.** Por quê: o aluno se acomoda com calma. Contra: o «Ao vivo» aparece antes de a aula começar (AOV-03), a menos que o contrato ganhe um estado novo.
- **Q4.** `!Segurança` «oglab: Que nome o aluno mostra na sala da aula?» O Zoom exige um nome, e a plataforma ainda não tem nome de exibição.
  - **O nome que a equipe cadastra na conta, num campo que só o servidor grava (Recomendado)**. Por quê: ninguém se passa pelo professor. Contra: a equipe preenche cada conta, e uma conta sem nome não entra.
  - **A parte do e-mail antes do @.** Por quê: não pede cadastro nenhum. Contra: aparecem nomes como «ana.souza82», e parte do e-mail fica à vista da turma.
  - **O nome que o aluno escolher.** Por quê: cada um se apresenta como quiser. Contra: qualquer um pode aparecer como «Professor» ou «Equipe OGLAB», e a moderação pesa.
- **Q5.** `!Dinheiro` «oglab: Quantos alunos, no máximo, entram numa mesma aula ao vivo?» (pergunta de fato; os limites dos planos estão a confirmar no site do Zoom)
  - **Até 100.** Por quê: o plano Pro cobre. Contra: o 101º aluno fica de fora.
  - **De 101 a 300.** Por quê: o plano Business cobre. Contra: a licença é mais cara e tem mínimo de licenças.
  - **Mais de 300.** Por quê: o complemento Large Meetings cobre. Contra: custo mensal a mais por licença de host.
- **Q6.** `!Dados` «oglab: O jurídico já aprovou enviar ao Zoom o nome e o e-mail de cada aluno na inscrição?» (pergunta de fato)
  - **Sim, aprovou.** Por quê: libera a produção. Contra: o parecer e o aviso aos alunos precisam ficar registrados.
  - **Ainda não; vou levar ao jurídico.** Por quê: a decisão é do jurídico. Contra: até a resposta, o MVP é construído e testado só com contas de teste.

Technical, for the Tech Lead and the backend owner:

- **T1.** Gate 0: the React 18 peers.
- **T2.** The catalogue source: id, title, start, planned end, meeting number and status. The recommendation is a Supabase table that only the service role reads, and `GET /academy/live-classes` moves to the backend on the same port.
- **T3.** Whether to reuse the S2S token until `expires_in`. This is a cache decision under `AGENTS.md`. Without reuse, a burst of joins at class start is also a burst of token requests.
- **T4.** The facts marked (confirm), checked in the spike and in criterion 15.
- **T5.** Criterion 15 depends on `fe-dev-supabase`.
