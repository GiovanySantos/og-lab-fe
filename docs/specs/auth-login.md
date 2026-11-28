# Login and session (slice 2)

- Date: 2026-11-28. Delivery branch `feat/academia-og`; work branch `fe/auth-login`, from 0ee699b (slice 1, validated).
- Sources: product requirements v0.9 (`requisitos-academia-og-v0.9.md`): ACESSO-01, ACESSO-05 and ACESSO-07 (§6.7), ESTADO-03 and ESTADO-05 (§6.4), EXP-01 to EXP-06 (§7); [decision log](../decisions.md); [design system](../design-system.md).
- Review: because this is authentication, an independent code reviewer read this spec before any code was written. Its findings of 2026-11-28 (0 Blocker, 1 High, 7 Medium, 6 Low) are applied below; the ids in brackets (A1, M1 to M7, B1 to B6) mark where.
- Code review: three independent reviews of the code (code and security, UI/UX, accessibility, 2026-11-28) led to the changes in criteria 1, 5 to 9, 11, 12, 17, 18 and 20, in the release gate and in the files below.

## Goal

The app becomes private. A person signs in with e-mail and password at `/entrar` through Supabase Auth, and every other route requires a session. The session lives only in memory. The access token goes as a Bearer header on backend API calls. A session that ends or is rejected sends the person back to `/entrar` and, after signing in, back to the page they were on.

## Scope

- The `/entrar` page, the `RequireSession` route guard and `safeRedirect`.
- The session state, an `AuthProvider`, and the `AuthClient` adapter over `@supabase/auth-js`.
- Bearer token on backend API calls, and what happens on a 401.
- `SessionUser` (e-mail and «Sair») in the top bar, replacing `ProfilePlaceholder`.
- MSW mocks of the Supabase Auth (GoTrue) endpoints, the `contracts/auth/v1/` fixtures and the dev scenarios.
- A build check of `VITE_` names and values, and of the built files.
- A `TextField` kit component.

## Out of scope

- Sign-up, password reset and any "forgot password" flow.
- Profiles, roles and RBAC (barred, see Decisions). Also a display name or profile page.
- Magic link, OTP, social login and MFA.
- A session that survives a reload, cross-tab session sharing and "remember me".
- Backend JWT verification, CORS and the Supabase project settings, which belong to the backend owner (see Release gate).
- CSP and security headers, which belong to hosting.
- The mobile layout.

## Decisions

- **2026-11-26, owner.** Login only. The frontend has no profiles and no RBAC: RBAC by area was barred (principle 1) because there is one area and the backend has no roles yet. There is no sign-up. `/entrar` is the only public route, and every other route is private.
- **2026-11-26, owner.** The session is kept in memory for now. An httpOnly refresh cookie comes later because it needs a server (see Follow-ups). A page reload therefore means signing in again, which is an accepted cost.
- **2026-11-26, divergence judge, kept by the owner.** These conditions hold as acceptance criteria:
  - the token is never in browser storage, and a test proves it;
  - the route guard only serves the UI, and the API is what enforces access;
  - nothing goes to production before the backend owner's changes (see Release gate).
- **2026-11-28, owner.** The provider is Supabase Auth. The app uses `@supabase/supabase-js` behind the `AuthClient` adapter (principle 3, do not reinvent the wheel). The auth options are `persistSession: false`, `autoRefreshToken: true`, `detectSessionInUrl: false` and an in-memory storage, so nothing lands in `localStorage`, `sessionStorage` or a cookie. The Tech Lead entry below narrows the package.
- **2026-11-28, Tech Lead (technical, after the review; the provider decision above stands).** The adapter uses `@supabase/auth-js` alone, pinned to an exact version, instead of `@supabase/supabase-js`. It is the same Supabase Auth provider and the same `GoTrueClient`, built as `new GoTrueClient({ url: <VITE_SUPABASE_URL>/auth/v1, headers: { apikey: <publishable key> }, … })`. It drops the Realtime client (which keeps state in `sessionStorage` by default), PostgREST, Storage and Functions, about 33 KB gzip that this slice never uses. The owner's options carry over unchanged.
- **2026-11-28, Tech Lead (after the review, M2 and M6).** One `GoTrueClient` per session: it is created on sign-in, with a storage key of its own, and disposed on «Sair» and when the session ends. A session generation number, not a boolean flag, decides which instance's events still count. See "Auth client".
- **2026-11-28, owner.** Exactly two `VITE_` variables are allowed: `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Both are public by design. A check fails the build on any other `VITE_` name.
  - For these two names only, this supersedes «no `VITE_` variable» in the 2026-11-26 entry "Academy data contract v1" of `docs/decisions.md`. A Google key or a Drive variable is still barred.
  - The Tech Lead writes the `decisions.md` entry at the batch close.
- **2026-11-28, owner.** Session loss, whether from a reload or a failed refresh, goes back to `/entrar` with the notice «Sua sessão expirou…». After signing in, the person returns to the same page through `safeRedirect`, which accepts internal paths only.
- **2026-11-28, owner.** The login screen's help text is «Esqueceu a senha ou não tem acesso? Fale com a equipe OGLAB.», with no link. There is no password reset in this slice.
- **2026-11-28, owner.** Layout: a centred panel with the logo, and no top bar.

Spec defaults (react-specialist, kept after the review). Each one is argued in Design:

- «Sair» signs out this device only (`scope: 'local'`).
- The top bar shows the signed-in e-mail.
- The e-mail field uses `autocomplete="username"`.
- Failures are classified by status first, then by code.
- A 401 counts only for the current token.
- Development and tests always use the mock configuration; reaching the real project from development is a follow-up.

## Acceptance criteria

Routes and redirect

1. `/entrar` is the only public route. Without a session, any other address (`/`, `/academia` or an unknown path) renders nothing private and goes, with `replace`, to `/entrar?voltar=<path>`. Here `<path>` is the original pathname, search and hash, URL-encoded. When the address is `/`, the `voltar` parameter is left out. While the session is being restored, the guard shows the login page's layout (`AuthLayout`) with only the logo and the text «Verificando acesso…» (no spinner, no h1).
2. **[M1]** `safeRedirect(voltar)` returns an internal path, and `/academia` for anything else, a missing value included. `voltar` is internal when:
   - it is at most 2048 characters long;
   - it contains no backslash and no control or whitespace character;
   - resolved against the app's origin, it keeps that origin, and the resolved pathname starts with exactly one `/`;
   - it equals its own canonical form, the resolved URL's `pathname + search + hash`, so dot segments and an empty `?` or `#` are rejected instead of resolved;
   - it is not the login page: the pathname, percent-decoded, lower-cased and without trailing slashes, is not `/entrar`. The router matches `/Entrar`, `/entrar/` and `/%65ntrar` as the login route, so these count as the login page. A pathname that cannot be decoded is rejected.

   The return value is that canonical form. These are rejected, for example: `https://evil.example`, `//evil.example`, `/\evil.example`, `/.//evil.example`, `/a/..//evil.example`, `/%2e%2e//evil.example`, `javascript:alert(1)`, ` /academia`, `/entrar?voltar=/academia`, `/Entrar`, `/entrar/` and `/%65ntrar`. `voltar` is only ever a navigation target, never rendered as text.
3. A successful sign-in goes to `safeRedirect(voltar)` with `replace`, so Back does not return to `/entrar`. A signed-in person who opens `/entrar` goes to the same place.
4. After «Sair», Back to a private page shows nothing of the old session: the guard sends the person to `/entrar` and the query cache is empty.

Login page

5. Layout (owner, 2026-11-28):
   - no top bar;
   - one `main` element holding a centred `Panel` with:
     - the logo (`BrandMark`);
     - the h1 «Entrar»;
     - the form;
     - the help text «Esqueceu a senha ou não tem acesso? Fale com a equipe OGLAB.» as plain `green-gray` text, with no link.

   The `main`, the panel and the logo are `AuthLayout`, shared with the guard. The document title is «Entrar · OGLAB». On arrival, focus moves to the h1, a `PageTitle` (`tabIndex={-1}`), described by the notice when there is one (criterion 10). While the session is restored, «Verificando acesso…» stands where the form goes, in a block that keeps the form's height.
6. The form uses `method="post"` and `noValidate`. Its fields:
   - «E-mail»: `type="email"`, `name="email"`, `autoComplete="username"`, `autoCapitalize="none"`, `spellCheck={false}`;
   - «Senha»: `type="password"`, `name="password"`, `autoComplete="current-password"`.

   Both fields are `required`, so assistive technology says they are needed; `noValidate` keeps the browser's own messages out. Each field has a visible label tied to it. Paste works in both fields: there is no paste handler and no `maxLength` on the password. The submit button is the primary `Button` «Entrar», with `type="submit"`. The e-mail is trimmed. The password is sent exactly as typed.
7. Local validation runs on submit, before any request:
   - an empty e-mail shows «Informe seu e-mail.»;
   - an e-mail that does not have text on both sides of one `@` shows «Informe o e-mail no formato nome@exemplo.com.»;
   - an empty password shows «Informe sua senha.».

   Each message is tied to its field through `aria-describedby`, and the field gets `aria-invalid="true"` and an `alert-red` border. Focus moves to the first invalid field, and no request is sent. When that field already has focus (Enter in an empty field), moving focus would announce nothing, so the message also goes into a screen-reader-only `role="alert"` region present from the first render, emptied before each check so a repeated error is read again.
8. While the request is pending, the button reads «Entrando…» and stays focusable. When the form was sent from a field rather than from the focused button, a screen-reader-only `role="status"` region, present from the first render, says «Entrando…» until the request ends. Submitting again sends no second request.
9. A failure shows one message in an `alert` `Panel` at the top of the form, with `role="alert"`, chosen by kind:
   - `invalidCredentials`: «E-mail ou senha incorretos.»;
   - `invalidInput`: «Confira o e-mail e a senha digitados.»;
   - `rateLimited`: «Muitas tentativas de entrar. Aguarde alguns minutos e tente de novo.»;
   - `unavailable`: «Não foi possível entrar agora. Tente de novo em instantes.» This covers a 5xx, a 401, 403 or 404, a network failure, a timeout, an unexpected answer and a missing configuration. The request is tried even while the browser reports offline (the mutation's `networkMode` is `'always'`), so the button never stays on «Entrando…».

   The server's text never appears, and the fields keep their values. **[B5]** The password is never kept in the query client: it is not the sign-in mutation's variables.
10. Notices, shown as text right after the h1:
    - reason `expired`: «Sua sessão expirou. Entre de novo para continuar.»;
    - reason `loggedOut`: «Você saiu da sua conta.»;
    - reason `initial`: no notice.

Session

11. **Storage.** The flow is a sign-in, then a token refresh, then a sign-out. After each step, `localStorage.length` and `sessionStorage.length` are 0 and `document.cookie` is `''`. Across the whole flow, neither `Storage.prototype.setItem` nor the `document.cookie` setter is ever called, and no `BroadcastChannel` is constructed. The token is not kept in React state, in the query or mutation cache, in the URL, in `history.state` or in any log. The tests run a memory router, which never writes `window.history` or `window.location`, so they check every location the router holds (pathname, search, hash and state) instead.
12. **[B1] Client options.** Each session's `GoTrueClient` (`@supabase/auth-js`, exact version) gets:
    - `url: <VITE_SUPABASE_URL>/auth/v1` and `headers: { apikey: <publishable key> }`;
    - a `storageKey` of its own, `oglab-auth-<n>`;
    - `persistSession: false`, `autoRefreshToken: true`, `detectSessionInUrl: false`, `debug: false` and `skipAutoInitialize: true`;
    - an in-memory `storage`;
    - a `fetch` that times out after `requestTimeoutMs` (10 s), reading the body inside that time.

    The fixed options are exported as one constant and tested.
13. **Reload (owner, 2026-11-28).** A reload of a private page lands on `/entrar?voltar=<that page>` with the expired notice. After signing in, the person is back on that page. A reload of `/entrar` itself shows no notice.
14. **Bearer.**
    - Every backend API request carries `Authorization: Bearer <current access token>`.
    - **[B2]** The password-grant request carries no `Authorization` header, so no user access token, and carries `apikey: <publishable key>`.
    - The token is attached only to requests whose resolved origin is the API origin. For now that is the app's own origin, and any other origin throws before the request is sent.
    - Without a session, no backend request is sent.
    - **[M3]** The request timeout (10 s) covers getting the token too: a refresh that hangs or backs off makes the call fail with `TimeoutError` after 10 s, as any other request.
15. **401.** A backend 401 to a request that carried the current access token ends the session:
    - the query cache is cleared;
    - the state becomes `signedOut('expired')`;
    - the person lands on `/entrar?voltar=<current page>` with the expired notice;
    - signing in returns them to that page.

    A 401 for a token that is no longer current changes nothing. That is the case when the request left before a refresh or before a new sign-in. **[M6]** Several 401s for the same token, in parallel, end the session exactly once.
16. **[M4] Session ended by Supabase.** When a refresh is rejected after the access token really expired, the result is the same as in criterion 15. That holds whether auth-js reports it with `SIGNED_OUT` or only by giving no session (a rejected proactive refresh is cached for 60 s, see library fact 3). A refresh that fails for a retryable reason (no network, or a 5xx) keeps the session:
    - while the access token is still valid, API calls go on with it;
    - once it has really expired, a backend call fails into the section's error state with «Tentar novamente», not into a sign-out.
17. **Sair.** The top bar's right slot shows the signed-in e-mail, prefixed «Conectado como» for screen readers only, and a `Button` «Sair» in the `bar` variant (design system). Activating «Sair»:
    1. clears the query cache;
    2. **[M2]** drops the session in the adapter synchronously, before any request, so no API call gets its token from then on and it works offline;
    3. sends a best-effort `POST /auth/v1/logout?scope=local` from the old session's own client, which may first refresh inside the 90 s margin (library fact 2);
    4. lands on `/entrar`, with no `voltar`, showing «Você saiu da sua conta.».

    A new sign-in right after «Sair» is never undone by the old session's pending sign-out.

Configuration

18. **[B3]** The build, the dev server and Vitest fail in any of these cases:
    - a `VITE_` name other than `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, from env files or from the process environment;
    - a Vite `envPrefix` other than `VITE_`;
    - a key that does not start with `sb_publishable_`, secret keys and legacy JWT keys included;
    - a URL that is not http(s), carries credentials, or is not https outside the dev server and Vitest;
    - only one of the two variables set.

    An empty value counts as not set. With neither variable set, the build passes. In production the login then answers with the `unavailable` message and nothing crashes. In development and tests, the mock URL and key are always used and MSW answers. The build also fails when a text file it writes contains `sb_secret_` or a JWT-shaped string: the bundle and `index.html` (scanned in a `generateBundle` hook with `order: 'post'`, after `vite:build-html`) and the files copied from `public/` (scanned in the output directory in `writeBundle`).
19. Only `src/features/auth/authConfig.ts` reads `import.meta.env.VITE_*`.

Accessibility and visuals

20. The WCAG 2.2 AA target of `docs/decisions.md` applies:
    - On `/entrar` the keyboard order is E-mail, Senha, Entrar. In the top bar it is Academia OG, Sair.
    - Focus is visible. After every navigation (a link, a redirect, signing in or out), focus moves to the new page's h1, a `PageTitle`, never to `<body>`.
    - Field borders are `action-green`, 4.17:1 on `plant-black`.
    - An error is red text (`alert-red`, 5.96:1) with a red border, together with `aria-invalid`, never colour alone.
    - The page reflows at 320 CSS px, and at 200% zoom nothing is lost. A long e-mail in the top bar wraps and is never truncated, and the session slot stays at the right end of its row.
    - Only the §8 tokens are used. Nothing moves and there is no spinner.

Guard and API

21. The guard serves the UI only. The MSW academy handlers behave the way the backend must: a request without a live access token issued by the auth mock gets 401 with `unauthorized.json`, so the tests prove the current token is sent. The release gate under Security is checked by the Tech Lead before any deploy. It is not a test.

## Design

### Types

```ts
// src/lib/session.ts: the HTTP layer's only view of the session (lib never imports features)
export interface SessionLink {
  /** Current access token, refreshed when near expiry. Null without a session, and null at once
   *  after a sign-out starts. Throws NetworkError when the token has really expired and a
   *  refresh cannot happen now. May take as long as the refresh backoff (library fact 2). */
  getAccessToken(): Promise<string | null>;
  /** The API answered 401 to `rejectedToken`. Synchronous and idempotent: it ends the session
   *  only when that token is still the current one. */
  reportUnauthorized(rejectedToken: string): void;
}
export function connectSession(link: SessionLink | null): void;

// src/features/auth/authClient.ts
export interface SignedInUser { readonly id: string; readonly email: string }
export type AuthFailureKind = 'invalidCredentials' | 'invalidInput' | 'rateLimited' | 'unavailable';
export interface AuthFailure { readonly kind: AuthFailureKind }
export type SignInResult =
  | { readonly ok: true; readonly user: SignedInUser }
  | { readonly ok: false; readonly failure: AuthFailure };
export interface AuthChange { readonly type: 'sessionEnded' }

export interface AuthClient extends SessionLink {
  restore(): Promise<SignedInUser | null>;         // memory only: always null at boot; the cookie follow-up fills it
  signIn(credentials: { readonly email: string; readonly password: string }): Promise<SignInResult>; // never rejects
  signOut(): Promise<void>;                       // never rejects; the session is dropped before any request
  onChange(listener: (change: AuthChange) => void): () => void;
  dispose(): Promise<void>;                       // disposes every GoTrueClient it created (tests, HMR)
}

// src/features/auth/sessionState.ts
export type SignedOutReason = 'initial' | 'expired' | 'loggedOut';
export type SessionState =
  | { readonly status: 'restoring' }
  | { readonly status: 'signedOut'; readonly reason: SignedOutReason }
  | { readonly status: 'signedIn'; readonly user: SignedInUser };
```

Compared with the analysed design, `AuthClient` adds two methods:

- `reportUnauthorized`, so a backend 401 and a Supabase sign-out reach the provider through one event (`sessionEnded`);
- `dispose`, so tests and hot reload stop the clients' background work.

The user type is `SignedInUser`. That name avoids two clashes: with the `SessionUser` component, and with the `User` type that auth-js exports.

### Files

| File | Change |
|---|---|
| `src/lib/session.ts` | New: `SessionLink` and `connectSession`. |
| `src/lib/http.ts` (+ test) | Bearer header; `NoSessionError` (no request without a token); `reportUnauthorized(token)` on a 401; API-origin check before attaching the token; the timeout covers the token (M3). |
| `src/features/auth/authClient.ts` (+ test) | The `AuthClient` types; `createSupabaseAuthClient(config)` with one `GoTrueClient` per session; `createUnavailableAuthClient()` for a missing configuration; the exported `authClientOptions`. |
| `src/features/auth/authConfig.ts` (+ test) | `readAuthConfig(env)` reads the two `VITE_` values, an empty value counting as absent. In dev and tests it always returns `mockAuthConfig`: `https://supabase.mock.invalid` and `sb_publishable_mock`. |
| `src/features/auth/authContract.ts` (+ test) | `classifyAuthError(error)` turns an auth-js error into an `AuthFailureKind`; `toSignedInUser(user)` returns `null` when `id` or `email` is not a non-empty string. |
| `src/features/auth/loginFailureMessage.ts` (+ test) | Maps each kind to its pt-BR text (criterion 9). |
| `src/features/auth/safeRedirect.ts` (+ test) | Criterion 2, and `isLoginPath(pathname)`, shared with `sessionState.ts`. |
| `src/features/auth/sessionState.ts` (+ test) | `SessionState`; `initialSignedOutReason()` gives `'expired'` when the navigation entry type is `reload` and the path is not the login page, otherwise `'initial'`. It is safe when the Performance API is missing. |
| `src/features/auth/AuthProvider.tsx`, `sessionContext.ts`, `useSession.ts` | The state; `signIn`; `signOut`; the `sessionEnded` handling. They are split so react-refresh's `only-export-components` passes. |
| `src/features/auth/RequireSession.tsx` | The guard (criterion 1). |
| `src/features/auth/AuthLayout.tsx` | `AuthLayout` (main, centred `Panel`, `BrandMark`) and `RestoringStatus`, shared by the login page and the guard. |
| `src/features/auth/LoginPage.tsx` (+ test), `src/features/auth/LoginForm.tsx` | Criteria 5 to 10: the page (redirect, layout, notice) and the form (fields, checks, the sign-in mutation, the alert and status regions). |
| `src/components/PageTitle.tsx`, `src/components/PageHeader.tsx` | The page h1, which takes focus on arrival and on every path change (criterion 20); `PageHeader` and the login page use it. |
| `src/components/BrandMark.tsx`, `src/components/Button.tsx` | The logo, moved from `src/app/shell/` because the login panel uses it too; the `bar` Button variant and a `ref`. |
| `src/features/auth/sessionFlow.test.tsx` | Criteria 11, 15 and 16 through the whole app. |
| `src/components/TextField.tsx` (+ test) | Kit input; see Components. |
| `src/app/shell/SessionUser.tsx` | E-mail and «Sair». `ProfilePlaceholder.tsx` is deleted. |
| `src/app/shell/TopBar.tsx` (+ test) | Uses `SessionUser`. The test now expects five «Em breve» labels and one button. |
| `src/app/App.tsx`, `src/app/routes.tsx` (+ test) | Wiring, route tree and the hot-reload disposal, see Data flow. |
| `src/mocks/authHandlers.ts` (+ test), `src/mocks/mockSessions.ts`, `src/mocks/academyHandlers.ts`, `src/mocks/browser.ts` | GoTrue mocks and the registry of live mock tokens; the academy handlers' token check; the `login` and `session` scenarios. |
| `src/test/renderRoute.tsx`, `src/test/server.ts`, `src/test/setup.ts`, `src/test/testAuthClient.ts` | The session option, a fake `AuthClient`, the real client for tests, and the per-test teardown. |
| `src/test/authMocks.ts` | Test helpers over the auth mock: recording requests, tracking sign-ins, failing refreshes and holding a request (`gate`). |
| `src/test/disposables.ts` | What a test created and the setup disposes after it, free of any auth-js import so a test can still `vi.mock` that package. |
| `contracts/auth/v1/*.json` | Fixtures, see Contracts. |
| `config/publicEnv.ts` (+ test), `vite.config.ts`, `tsconfig.node.json` | `checkPublicEnv(env, command)` and the built-file scan, run by a Vite plugin on build, serve and test; the test drives the plugin's hooks with a fake config, bundle and output directory. `tsconfig.node.json` and the Vitest `include` must cover `config/`. |
| `src/env.d.ts`, `.env.example` | Types the two names; `.env.example` lists them with empty values (`.gitignore` already allows it). |
| `package.json`, `package-lock.json` | Adds `@supabase/auth-js` at exactly `2.119.2` (latest on npm, 2026-11-19), no caret. |
| `README.md`, `docs/design-system.md` | Dev login and scenarios, the env names; `TextField`, the login layout and `SessionUser`. |

The Tech Lead writes `docs/decisions.md` at the batch close.

### Route tree

```ts
[
  { path: 'entrar', element: <LoginPage />, errorElement: <RouteErrorPage /> },
  {
    element: <RequireSession><AppShell /></RequireSession>,
    errorElement: <RouteErrorPage />,
    children: [/* unchanged: index → /academia, academia, * → NotFoundPage */],
  },
]
```

`RequireSession` handles each state as follows:

- `restoring`: renders `AuthLayout` with `RestoringStatus`, as criterion 1 says.
- `signedOut`: renders `<Navigate replace>`. The target is `/entrar` for the reason `loggedOut`, and `/entrar?voltar=…` otherwise.
- `signedIn`: renders its children.

`LoginPage` never navigates imperatively. Once the state is `signedIn` it renders `<Navigate to={safeRedirect(voltar)} replace />`, so a successful sign-in and an already signed-in visit share one path.

### Data flow

- **Boot.** These steps run in `App.tsx`, at module scope, next to `createQueryClient()`:
  1. `readAuthConfig(import.meta.env)` reads the configuration.
  2. The client is `createSupabaseAuthClient(config)`, or `createUnavailableAuthClient()` when there is no configuration. The latter logs once and never logs values. No `GoTrueClient` exists yet: the first one is created by the first sign-in.
  3. `connectSession(client)` runs.
  4. `startReason = initialSignedOutReason()` is computed.
  5. **[B6]** In development, `import.meta.hot.dispose` disconnects the session and calls `client.dispose()`, so a hot reload leaves no refresh ticker behind.

  The tree is `QueryClientProvider > AuthProvider client startReason > RouterProvider`. The session is connected outside React on purpose: child effects run before parent effects, so a link made in `AuthProvider`'s effect would let the first query run without a token. `AuthProvider` starts in `restoring` and calls `restore()`, which gives `null`, so the state becomes `signedOut(startReason)`. With StrictMode, a stale result is ignored.
- **Sign-in.** `LoginPage` runs a `useMutation` that calls the provider's `signIn`, which calls `client.signIn`, which creates the session's `GoTrueClient` and calls `signInWithPassword` (`POST {url}/auth/v1/token?grant_type=password`). On success:
  1. `queryClient.clear()` runs;
  2. the state becomes `signedIn(user)`;
  3. the redirect happens.

  On failure, the page shows `loginFailureMessage(kind)`. **[B5]** The credentials are not the mutation's variables: the submit handler puts them in a ref that `mutationFn` reads and clears at once, and the mutation's `gcTime` is 0.
- **API call [M3].** `getJson` starts its timer and wires the caller's signal first, then awaits `getAccessToken()` raced against that abort, so a slow token fails with `TimeoutError` (or the caller's cancellation) like a slow response.
  - `null` throws `NoSessionError` and sends nothing.
  - A token is sent with the request. A 401 calls `reportUnauthorized(token)` and throws `HttpError(401)`. `shouldRetry` already never retries a 4xx or a `NoSessionError`.
  - A `NetworkError` from `getAccessToken` is retried once, like any `NetworkError`, then shows the section's error state.
- **Session end.** The client emits `sessionEnded`, at most once per session, in three cases:
  - the current session's `GoTrueClient` emits `SIGNED_OUT` (a refresh rejected after the token really expired);
  - **[M4]** `getAccessToken()` gets no session from `getSession()` while the adapter has one (no error, or an error that is not retryable). The client then drops that instance;
  - `reportUnauthorized` gets the current token. The client then signs that instance out locally, best effort.

  When the state is `signedIn`, the provider sets `signedOut('expired')` and calls `queryClient.clear()`, which also cancels in-flight queries. In any other state the event is ignored.
- **Sair.** The provider:
  1. sets `signedOut('loggedOut')`;
  2. calls `queryClient.clear()`;
  3. calls `void client.signOut()`, which drops the session synchronously and then runs the old instance's `signOut({ scope: 'local' })`.
- **Reload.** Memory is empty and `restore()` gives `null`. Because `startReason` is `'expired'`, the expired notice shows and `voltar` keeps the page (criterion 13). No storage is involved.

### Auth client (`@supabase/auth-js`)

Each sign-in creates its own instance:

```ts
new GoTrueClient({
  url: `${config.url}/auth/v1`,
  headers: { apikey: config.publishableKey }, // replaces auth-js's default X-Client-Info header
  storageKey: `oglab-auth-${n}`,               // one per instance (library fact 5)
  storage: createMemoryStorage(),              // see library fact 1
  fetch: fetchWithTimeout(requestTimeoutMs),   // auth-js has no request timeout; covers the body
  ...authClientOptions, // persistSession: false, autoRefreshToken: true, detectSessionInUrl: false,
                        // debug: false (debug logs print sessions), skipAutoInitialize: true
});
```

**Session slots and the generation number [M2, M6].** The adapter keeps a `latestGeneration` counter and at most one current slot `{ generation, auth, accessToken }`. A slot is live while its `generation` equals `latestGeneration`; sign-in, sign-out and session end each bump the counter, so a superseded instance's events and results stop counting the moment that happens, before any `await`.

- `signIn(credentials)`:
  1. bumps the counter, creates the instance, awaits `initialize()` (with `skipAutoInitialize` the visibility listener and ticker start there, before any session exists) and then subscribes the forwarder;
  2. calls `signInWithPassword`;
  3. on success, with `toSignedInUser` giving a user and the slot still live, the slot becomes current;
  4. otherwise the instance is retired. **[B4]** A 200 whose user fails `toSignedInUser` is signed out locally (revoking it) and gives `unavailable`. A superseded sign-in gives `unavailable` too.
  5. It never rejects: an unexpected throw gives `unavailable` and retires the instance.

  It does not wait for an earlier instance's pending sign-out: that instance can only touch its own memory and its own server session, so it cannot undo the new one (the race of M2 is closed by construction, not by a wait).
- **The forwarder** is the `onAuthStateChange` callback. It is synchronous, wrapped in `try`/`catch`, and never calls an auth method, because auth-js awaits callbacks and documents a deadlock hazard there (library fact 6). For a live slot it keeps `accessToken` up to date: `SIGNED_IN` and `TOKEN_REFRESHED` set it, `SIGNED_OUT` clears it. A `SIGNED_OUT` of the current slot is a session end. The adapter's own sign-out bumps the generation first, so its `SIGNED_OUT` is never reported.
- `getAccessToken()`:
  - no current slot: `null`, with no auth call;
  - otherwise `auth.getSession()`, which refreshes within 90 s of expiry. If the slot stopped being current meanwhile, `null`;
  - a session: its `access_token`, which is also written into the slot (defensive: the forwarder normally has it already, and `reportUnauthorized` compares with it);
  - a retryable error (`isAuthRetryableFetchError`): throws `NetworkError`, which gives criterion 16's error state. auth-js only reports it once the token has really expired; before that it hands back the still-valid stored session;
  - no session, with no error or a non-retryable one: a session end (M4), then `null`.
- `reportUnauthorized(token)`: when the current slot's `accessToken` equals `token`, it clears that field and ends the session, all before any `await`. A second call with the same token finds the field cleared and does nothing.
- **Session end**, once per slot: the slot stops being current, the counter is bumped, `sessionEnded` goes to each listener (each call in its own `try`/`catch`), and the instance is retired. After a `SIGNED_OUT` there is nothing left to revoke, so retiring only disposes it, outside the callback.
- `signOut()`: the current slot stops being current, the counter is bumped and the slot's `accessToken` is cleared, synchronously, so `getAccessToken()` gives `null` at once. Then the instance is retired with a revoke: `auth.signOut({ scope: 'local' })`, its result and errors ignored. No `sessionEnded` is emitted.
- **Retiring** an instance awaits `initialize()` (an instance must not be disposed while its initialization can still install the listener and ticker), disposes it, and, when asked to revoke, then calls `auth.signOut({ scope: 'local' })`. A disposed instance keeps no subscriber, ticker or visibility listener; its sign-out still works.
- `dispose()` bumps the counter, drops the current slot and disposes every instance the adapter created, without any request.
- **`classifyAuthError` [M5] (spec default).** Only an `AuthApiError` (an HTTP answer outside the retryable 5xx set) goes through the status table:
  - 429 → `rateLimited`;
  - 400 or 422 with the code `validation_failed` or `email_address_invalid` → `invalidInput`;
  - any other 400 → `invalidCredentials`;
  - 401, 403, 404, any other 4xx or 5xx → `unavailable`. A 401, 403 or 404 at sign-in is a configuration fault (a wrong key or URL), which must not blame the person.

  Every other error is `unavailable`: `AuthRetryableFetchError` (status 0, a timeout, a retryable 5xx), `AuthUnknownError`, `AuthInvalidTokenResponseError` (no session in a 200) and anything that is not an auth-js error. Because of this order, a gateway that hides the API-version header (library fact 4) can only blur the line between `invalidInput` and `invalidCredentials`. Both messages are safe.
- **`autoComplete="username"` (spec default).** The analysed design said `email`. `username` with `current-password` is the pair browsers and password managers use to save and fill a login, even when the identifier is an e-mail (web.dev sign-in form guidance).
- **«Sair» scope (spec default).** `local` signs out this browser tab only. `global`, auth-js's default, would sign the person out on every device, and if the request fails it keeps the local session.
- **Configuration in development (spec default).** `readAuthConfig` returns `mockAuthConfig` whenever `import.meta.env.DEV` is true, even with values set. The academy mock only accepts tokens the auth mock issued, so a real project from the dev server would end every session at the first API call. The build check still validates the values. Reaching the real project from development is a follow-up.

### Library facts relied on (`@supabase/auth-js` 2.119.2, read from the npm tarball, `src/GoTrueClient.ts` unless named)

1. **Storage.** With `persistSession: false`, `GoTrueClient` always uses its own in-memory adapter and ignores `storage` (constructor, lines 517 to 535). The explicit memory storage keeps the intent if a later version honours the option; the test in criterion 11 is the guard that counts. With `persistSession: true` and no `storage`, the constructor probes `localStorage` by writing a test key (`lib/helpers.ts`, `supportsLocalStorage`, lines 44 to 79) and opens a `BroadcastChannel` (lines 537 to 563); that is what the negative control of criterion 11 trips. There is no `navigator.locks` without a custom `lock`, and `userStorage` is never set.
2. **Sign-out [M2].** `signOut({ scope: 'local' })` first loads the session through `_useSession` and `__loadSession` (lines 2971 to 3116). Inside the 90 s margin that is a refresh, and `_refreshAccessToken` retries a retryable failure with a backoff of 200 ms doubling, while the next attempt still starts within 30 s of the first (lines 4833 to 4878). That is about 25 s offline, and about 30 s when each request hangs until the 10 s fetch timeout. Only then does `_signOut` remove the local session, emit `SIGNED_OUT` and send the revoke; with `local`, a retryable refresh failure still removes the local session (lines 4107 to 4180). The default `global` keeps the session when the server or network fails. On a single shared instance, a sign-in made during that window would be the session that the pending sign-out removes and revokes, which is why each session has its own instance.
3. **Refresh [M4].** The auto-refresh ticks every 30 s while the tab is visible and refreshes 90 s before expiry (`lib/constants.ts`). A non-retryable refresh failure removes the session, and so emits `SIGNED_OUT`, only once the access token has really expired (lines 5178 to 5224). Before that, the refresh was proactive: the session is kept, and the failure is cached for 60 s (`REFRESH_FAILURE_COOLDOWN_MS`) for the same refresh token. When the token then really expires inside the cooldown, `getSession()` gets the cached failure, removes nothing, emits nothing and answers `{ session: null, error }` (lines 3081 to 3110 and 5071 to 5078). A retryable failure (status 0 or a 5xx in the gateway set) keeps the session; `getSession()` hands back the stored session while its token is still valid, and `{ session: null, error }` once it is not.
4. **Error codes.** The body's `code` is read only when the response's `X-Supabase-Api-Version` header (2024-01-01 or later) is readable. Otherwise auth-js falls back to `error_code` (`lib/fetch.ts`, `handleError`). Statuses 500 to 504 and 520 to 530 give `AuthRetryableFetchError`; any other non-2xx with a JSON body gives `AuthApiError` with its status.
5. **Defaults and requests.** `GoTrueClient` defaults to `persistSession: true`, `detectSessionInUrl: true` and the storage key `supabase.auth.token` (`DEFAULT_OPTIONS`), so the overrides are required. A second instance on the same storage key in a browser warns on the console (lines 421 to 435), hence one key per instance. `headers` replaces the default headers; a request carries those headers, `X-Supabase-Api-Version` and, only when a user token is involved (logout, user calls), `Authorization: Bearer <token>`. The password grant therefore carries `apikey` and no `Authorization` (`lib/fetch.ts`, `_request`; lines 1236 to 1294). `signInWithPassword` does not wait for `initialize()`.
6. **Callbacks and lifecycle.** `_notifyAllSubscribers` awaits every callback and, when one throws, logs it with `console.error` and rethrows into the operation that emitted (lines 5234 to 5282). Calling `refreshSession` from a `TOKEN_REFRESHED` callback deadlocks (lines 4192 to 4200). `initialize()` installs the `visibilitychange` listener and starts the ticker in its `finally` (lines 671 to 750); a hidden-to-visible change runs `_recoverAndRefresh`, which emits `SIGNED_IN` again for a valid session (lines 5705 to 5748 and 4920 to 5048). `dispose()` stops the ticker, removes that listener and clears the subscribers; requests in flight go on (lines 5525 to 5561).

## Contracts and fixtures

`contracts/auth/v1/` follows the academy envelope: one file per response and scenario, holding `endpoint`, `status` and `body`. The data is fictitious, for example `ana.souza@example.com`. The GoTrue bodies use GoTrue's real shapes for API version 2024-01-01.

| Fixture | `endpoint` | `status` | `body` |
|---|---|---|---|
| `login.default.json` | `POST /auth/v1/token?grant_type=password` | 200 | `access_token` (a JWT-shaped fake with an invalid signature), `token_type: "bearer"`, `expires_in: 3600`, `expires_at`, `refresh_token`, and `user` with `id` (uuid), `aud` and `role` set to `"authenticated"`, `email`, `email_confirmed_at`, `app_metadata` (`provider: "email"`), `user_metadata: {}`, `created_at`, `updated_at`, `is_anonymous: false` |
| `login.invalid-credentials.json` | same | 400 | `{ "code": "invalid_credentials", "msg": "Invalid login credentials" }` |
| `login.invalid-input.json` | same | 400 | `{ "code": "validation_failed", "msg": "missing email or phone" }` |
| `login.rate-limited.json` | same | 429 | `{ "code": "over_request_rate_limit", "msg": "Request rate limit reached" }` |
| `login.unauthorized.json` | same | 401 | `{ "message": "Invalid API key" }` (the gateway's answer to a wrong key) |
| `login.not-found.json` | same | 404 | `{ "message": "no Route matched with those values" }` (the gateway's answer to a wrong URL) |
| `login.error.json` | same | 500 | `{ "code": "unexpected_failure", "msg": "Unexpected failure, please check server logs for more information" }` |
| `refresh.default.json` | `POST /auth/v1/token?grant_type=refresh_token` | 200 | The session shape with new tokens |
| `refresh.rejected.json` | same | 400 | `{ "code": "refresh_token_not_found", "msg": "Invalid Refresh Token: Refresh Token Not Found" }` |
| `logout.default.json` | `POST /auth/v1/logout?scope=local` | 204 | `null` |
| `unauthorized.json` | `any backend API request` | 401 | `{ "error": "Missing or invalid access token." }` (academy error convention) |

Mock rules, in `src/mocks/authHandlers.ts`, at `<config url>/auth/v1/`:

- Every GoTrue response carries `X-Supabase-Api-Version: 2024-01-01`. In the browser that header is exposed with `Access-Control-Expose-Headers`.
- Like the gateway, every GoTrue handler (token and logout) answers `login.unauthorized.json` and changes nothing when the request lacks `apikey: <publishable key>`.
- **[M7c]** `src/mocks/mockSessions.ts` keeps the live mock sessions. A password grant issues a new access and refresh token, unique and JWT-shaped, in place of the fixture's. A refresh grant accepts only a live refresh token: it revokes the old pair and issues a new one; any other refresh token gets `refresh.rejected.json`. A logout revokes the session of its Bearer token. The registry is reset after each test.
- A session response gets `expires_at = now + expires_in` when it is sent, because a fixed timestamp would already be in the past. Tests may set `expires_in` (for example 60, inside the refresh margin).
- `token` is dispatched on the `grant_type` query parameter.
- **[M7d]** The GoTrue handlers use no `delay()`, so tests can run them under fake timers. A test that needs a pending request holds it with its own handler.
- `GET /auth/v1/user` is not mocked. This slice never calls `getUser`. **[M7e]** msw's `onUnhandledFrame: 'error'` only logs and fails the request, it does not fail the test, so `src/test/setup.ts` records `request:unhandled` events from `server.events` and fails the test in `afterEach` when there is one.
- The academy handlers answer with `unauthorized.json` unless the request has `Authorization: Bearer <a live access token issued by the auth mock>`. The publishable key, a rotated token and a revoked token all get 401, and so does every request in the `session=expired` scenario.

Dev scenarios, read from the address at startup like the existing ones. The `voltar` parameter keeps them across the redirect.

- `?login=default|invalid-credentials|invalid-input|rate-limited|unauthorized|not-found|error` controls the password grant. With `default`, any e-mail and password sign in.
- `?session=default|expired`: with `expired`, the academy API answers 401, so the first call after signing in ends the session.

Production builds include no mocks, as today.

## Security

**Token handling**

- The access and refresh tokens live only inside each session's `GoTrueClient` in-memory adapter.
- They are never in `localStorage`, `sessionStorage`, IndexedDB, a cookie, React state, the query cache, the URL, `history.state` or a log (criterion 11). No Realtime client exists, so nothing keeps a long-poll history in `sessionStorage`.
- The access token is read on demand and sent only as an `Authorization` header to the API origin (criterion 14).
- `detectSessionInUrl: false` means no session is ever taken from a URL. A crafted link carrying `#access_token=` cannot sign the browser into someone else's account.
- `debug` stays false.
- What remains is XSS: script running in the page can read memory. The bundle uses no `dangerouslySetInnerHTML`, and the CSP is a follow-up.
- An access token stays valid until it expires, even after «Sair» (that is the nature of a JWT), so the backend owner should keep the JWT expiry short.
- Each reload leaves the previous session alive on the server until its refresh token expires, since nothing could revoke it. The backend owner's follow-ups below reap it.

**Redirect.** `safeRedirect` (criterion 2) blocks open redirects through `voltar`. The value is never rendered, and an absent or rejected value falls back to `/academia`.

**Error messages and account enumeration**

- GoTrue answers `invalid_credentials` for an unknown e-mail and for a wrong password alike. The frontend shows one message for every 400 sign-in failure (`invalid_credentials`, `email_not_confirmed` and the like), so the screen never reveals whether an e-mail has an account.
- **[M5]** A 401, 403, 404 or other 4xx shows the `unavailable` message instead: those answer a wrong key, URL or project setting, and the person can do nothing about them. Neither message names the account.
- No sign-up and no password reset exist in this slice, which closes the other enumeration paths.
- The server's text is never shown, and the password and tokens are never logged.

**The guard is UI only.** `RequireSession` can be bypassed, and that is acceptable: the bundle holds no private data, and the API enforces access on every request.

**Keys [A1].** The publishable key is public by design and is the only Supabase key that can reach the bundle (criterion 18 rejects secret and JWT keys, and the build scan rejects any `sb_secret_` or JWT-shaped string in the emitted files). Anyone can call the project's APIs with it, both as `anon` and, after signing in, as `authenticated` with the JWT this slice issues. The protection comes from the project settings in the release gate, for both roles.

**Release gate [A1].** No deploy before the backend owner confirms all of these (judge condition, 2026-11-26):

1. **Data exposure, for `anon` and `authenticated`.**
   - RLS is verified for both roles on every table and view in an exposed schema, or the schema is not exposed.
   - No `SECURITY DEFINER` function in an exposed schema is callable by either role.
   - Private Storage buckets have policies.
   - Realtime authorization is on, or Realtime is off.
   - Edge Functions are reviewed for both roles.
   - The Security Advisor is clean.
2. **Auth surface.** Sign-up is off, anonymous sign-in is off, and every provider other than e-mail with password is off. The token endpoint has rate limits. "Secure email change" is on, or changing the e-mail is blocked.
3. **Backend JWT checks.** Premise: the project signs its JWTs with asymmetric signing keys; with the legacy HS256 shared secret there is no JWKS to verify against. The backend verifies Supabase JWTs by JWKS with a fixed `alg`, checks `exp`, `aud = authenticated` and the issuer, and rejects `is_anonymous: true` and any `role` other than `authenticated`.
4. **Who may enter.** The Supabase project is dedicated to OGLAB, or the backend checks that the person is enrolled. The backend authorizes by `sub` (or by `app_metadata`, which only the server writes), never by `email` or `user_metadata`, which the person can change.
5. **Transport and sessions.** CORS allows the app's origin and the `Authorization` header. Refresh-token rotation is on, and the JWT expiry is short.

The `decisions.md` entry records the go-ahead.

## Tests to write

- `safeRedirect.test.ts`: a table of accepted and rejected inputs (criterion 2), with every example of the criterion: `/.//evil.example`, `/a/..//evil.example`, `/%2e%2e//evil.example`, `/Entrar`, `/entrar/`, `/%65ntrar`, an undecodable `%`, and accepted paths with search and hash returned unchanged.
- `authContract.test.ts`:
  - each status and code of the classification table maps to its kind, a 401, 403 and 404 to `unavailable` (M5);
  - a 400 without a readable code maps to `invalidCredentials`;
  - status 0, a 5xx, `AuthUnknownError`, `AuthInvalidTokenResponseError` and a non-auth error map to `unavailable`;
  - `toSignedInUser` rejects a user without an e-mail.
- `loginFailureMessage.test.ts`: each kind has its text (criterion 9), and no text includes a server `msg`.
- `authClient.test.ts`, with the real auth-js against MSW, `dispose()` in `afterEach`, and fake timers (`Date` and `setTimeout`) wherever a refresh backs off:
  - `authClientOptions` and the instance options (criterion 12), a storage key per instance;
  - every login fixture through `signIn` maps to its kind, the 401 and 404 fixtures included (M5);
  - the storage, cookie and `BroadcastChannel` spies through sign-in, refresh and sign-out (criterion 11). For the refresh, sign in with `expires_in: 60`, inside the 90 s margin, so the next `getAccessToken()` uses the refresh grant;
  - **[M7a]** a negative control: a bare `GoTrueClient` with `persistSession: true` trips the same spies;
  - **[B2]** the password grant's URL, `apikey: <publishable key>` present and no `Authorization` header (criterion 14);
  - `refresh.rejected.json` with an expired token gives one `sessionEnded` and a `null` token;
  - **[M4]** a rejected proactive refresh, then the token really expiring inside the cooldown, gives one `sessionEnded` and a `null` token although auth-js emits no `SIGNED_OUT`;
  - a retryable refresh failure keeps the still-valid token, and once the token has expired makes `getAccessToken` throw `NetworkError`, with no `sessionEnded` either way (criterion 16);
  - `signOut()` with the logout endpoint failing (`HttpResponse.error()`) still leaves no session (criterion 17);
  - **[M2]** «Sair» inside the margin with a refresh held and then failing, then a new sign-in: the new session survives the old sign-out, its token is still accepted, and no `sessionEnded` is emitted;
  - **[M2]** «Sair» offline inside the margin: `getAccessToken()` gives `null` at once and no `sessionEnded` is emitted;
  - `reportUnauthorized` acts on the current token and ignores an older one (criterion 15); **[M6]** two parallel 401s through `getJson` give exactly one `sessionEnded`;
  - **[B4]** a 200 whose user has no e-mail sends the logout and gives `unavailable`; a 200 that is not JSON gives `unavailable`; `signIn` never rejects;
  - with no auth event reaching the forwarder, a 401 for the refreshed token still ends the session;
  - `fetchWithTimeout` times out a response whose body never ends, and hands back the status, headers and body it read (a 204 without a body).
- `authHandlers.test.ts`: the password grant, the refresh grant and the logout without the publishable key get the gateway's 401 and change no session; a logout with the key revokes its session.
- `http.test.ts`, which connects a fake link in `beforeEach`:
  - the Bearer header is sent;
  - without a token, `NoSessionError` is thrown and no request is made;
  - a 401 calls `reportUnauthorized(token)` and throws `HttpError`;
  - an absolute other-origin path throws before `fetch`;
  - **[M3]** a token that never comes (a hanging refresh) fails with `TimeoutError` after the timeout, and the caller's cancellation while waiting for it passes on unchanged.
- `queryClient.test.ts`: `NoSessionError` is not retried.
- `publicEnv.test.ts`: the table of criterion 18 (an extra name, a secret or JWT key, http in a build, credentials in the URL, one variable alone, an empty value as absent, neither set) **[B3]**, a non-default `envPrefix`, and the built-file scan finding `sb_secret_` and a JWT-shaped string; the plugin's hooks with a fake config, bundle and output directory: an extra `VITE_` name and another `envPrefix` throw, an `index.html` asset with a JWT calls `this.error`, and so does a secret in a file copied from `public/`.
- `authConfig.test.ts`: values present, absent or empty in production, and the mock configuration in development even with values set.
- `sessionState.test.ts`: `initialSignedOutReason` for a reload on a private path, a reload of `/entrar` and of `/Entrar/`, a plain navigation, and a missing Performance API.
- `routes.test.tsx`:
  - criterion 1, including an unknown path and `?courses=empty` kept in `voltar`;
  - criterion 3;
  - criterion 4, Back after «Sair»;
  - criterion 13, with `startReason: 'expired'`;
  - the guard's and the login page's «Verificando acesso…» in `AuthLayout`;
  - focus on the new page's h1 after signing in and after the not-found page's link.
- `LoginPage.test.tsx`, with the real client and MSW scenarios:
  - criteria 5 to 10, including a double submit that sends one request (counted in a handler that holds the request);
  - focus on the h1, read with its notice, and then on the first invalid field;
  - the field-error alert region when the invalid field already has focus, a repeated error included, and the «Entrando…» status region when the form is sent from a field;
  - an offline browser (`onlineManager.setOnline(false)`) still gets the unavailable message;
  - no `banner` role;
  - **[B5]** after a failed sign-in, exactly one mutation is in the query client, and it does not hold the password.
- `sessionFlow.test.tsx`, with the real client:
  - **[M7b]** the whole flow, sign-in, `/academia`, a refresh and «Sair», under the storage spies of criterion 11, plus: no `console.*` call (`trace`, `dir` and `table` included), no `BroadcastChannel` constructed, no `document.cookie` setter call (spied on `Document.prototype`), and no token in any location the router held or in the query and mutation caches;
  - signed in on `/academia`, the academy answers 401, the person lands on the login page with the notice and focus on its h1, the query cache is empty, and signing in returns to `/academia` (criterion 15);
  - the same through a Supabase `SIGNED_OUT` (criterion 16), under fake timers;
  - the 401 and `SIGNED_OUT` flows under the same spies;
  - negative controls: a navigation carrying the token in its search, hash or state, and a token in the query or mutation cache, fail the check.
- `TopBar.test.tsx`: the e-mail and «Sair», five «Em breve» labels, the keyboard order «Academia OG» then «Sair», and «Sair» leading to `/entrar` with its notice and focus on its h1 (criterion 17).
- `TextField.test.tsx`: the label tie, `aria-invalid`, `aria-describedby` pointing to the error and the red border, and focus through `ref`.
- `RouteErrorPage.test.tsx`: focus on the error page's h1.

`renderRoute(path, { session?: 'signedIn' | 'signedOut', authClient?, startReason? })` defaults to `'signedIn'`:

- With the default, it uses `testAuthClient`, whose user comes from `login.default.json` and whose token is issued by the mock registry, and gives `AuthProvider` an `initialState`. Existing tests stay synchronous.
- A real client passed as `authClient` starts in `restoring`.
- It calls `connectSession` before `render`, and returns the router, the query client and the auth client.

**[M7c, M7d, M7e, B6]** `server.ts` adds `authHandlers` with the default scenarios. `setup.ts`, after each test: unmounts, resets the handlers, calls `connectSession(null)`, disposes the real clients the test created, resets the mock session registry, and fails the test on any unhandled request. msw 3 keeps no cookie store in Node, so the storage spies see only the app's own writes.

## Open decisions (owner)

None. The four questions of 2026-11-28 (the `VITE_` names, session loss, the help text and the layout) were answered with the recommended options and are under Decisions.

## Follow-ups

- **httpOnly refresh cookie (owner, 2026-11-26).** A server endpoint keeps the refresh token in an httpOnly, Secure, SameSite cookie. `restore()` then calls it, so a reload keeps the session and auth-js no longer holds the refresh token. This needs a backend.
- **Backend owner [A1].** Accounts are created already confirmed, with a password set by the team. There is no invite link, because `detectSessionInUrl` is off; an unconfirmed account would answer `email_not_confirmed`, which the screen shows as wrong credentials.
- **Backend owner [A1].** A session time-box or inactivity timeout, so the orphan session each reload leaves on the server is reaped.
- Password reset, or an "ask the team" flow, once the backend owner defines how access is granted (requirements decision 1).
- A display name and the profile page; roles when ACESSO-02, ACESSO-03 and ACESSO-08 close.
- CSP and security headers at hosting.
- A dev switch to reach the real Supabase project instead of the mocks, for the backend owner's integration check. It cannot be a new `VITE_` name.
- `RouteErrorPage`'s full-page link to `/academia` drops the in-memory session. This is accepted with the reload cost and is revisited with the cookie.
- Cross-tab sign-out. Each tab has its own session today, so «Sair» in one tab does not end another.
- From the 2026-11-28 code reviews, left for later:
  - a «Verificando acesso…» status region mounted before the restore starts, once the httpOnly cookie makes restoring take a request (today it resolves at once);
  - «Mostrar senha», a new control that goes through the product gate first;
  - the failure's alert `Panel` nested inside the login `Panel` at narrow widths (two borders and two paddings), a layout follow-up.
