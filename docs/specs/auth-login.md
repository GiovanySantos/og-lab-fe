# Login and session (slice 2)

- Date: 2026-11-28. Delivery branch `feat/academia-og`; work branch `fe/auth-login`, from 0ee699b (slice 1, validated).
- Sources: product requirements v0.9 (`requisitos-academia-og-v0.9.md`): ACESSO-01, ACESSO-05 and ACESSO-07 (§6.7), ESTADO-03 and ESTADO-05 (§6.4), EXP-01 to EXP-06 (§7); [decision log](../decisions.md); [design system](../design-system.md).
- Review: because this is authentication, an independent code reviewer reads this spec before any code is written.

## Goal

The app becomes private. A person signs in with e-mail and password at `/entrar` through Supabase Auth, and every other route requires a session. The session lives only in memory. The access token goes as a Bearer header on backend API calls. A session that ends or is rejected sends the person back to `/entrar` and, after signing in, back to the page they were on.

## Scope

- The `/entrar` page, the `RequireSession` route guard and `safeRedirect`.
- The session state, an `AuthProvider`, and the `AuthClient` adapter over `@supabase/supabase-js`.
- Bearer token on backend API calls, and what happens on a 401.
- `SessionUser` (e-mail and «Sair») in the top bar, replacing `ProfilePlaceholder`.
- MSW mocks of the Supabase Auth (GoTrue) endpoints, the `contracts/auth/v1/` fixtures and the dev scenarios.
- A build check of `VITE_` names and values.
- A `TextField` kit component.

## Out of scope

- Sign-up, password reset and any "forgot password" flow.
- Profiles, roles and RBAC (barred, see Decisions). Also a display name or profile page.
- Magic link, OTP, social login and MFA.
- A session that survives a reload, cross-tab session sharing and "remember me".
- Backend JWT verification, CORS and the Supabase project settings, which belong to the backend owner.
- CSP and security headers, which belong to hosting.
- The mobile layout.

## Decisions

- **2026-11-26, owner.** Login only. The frontend has no profiles and no RBAC: RBAC by area was barred (principle 1) because there is one area and the backend has no roles yet. There is no sign-up. `/entrar` is the only public route, and every other route is private.
- **2026-11-26, owner.** The session is kept in memory for now. An httpOnly refresh cookie comes later because it needs a server (see Follow-ups). A page reload therefore means signing in again, which is an accepted cost.
- **2026-11-26, divergence judge, kept by the owner.** These conditions hold as acceptance criteria:
  - the token is never in browser storage, and a test proves it;
  - the route guard only serves the UI, and the API is what enforces access;
  - nothing goes to production before the backend owner's changes (see Release gate).
- **2026-11-28, owner.** The provider is Supabase Auth. The app uses `@supabase/supabase-js` behind the `AuthClient` adapter (principle 3, do not reinvent the wheel). The auth options are `persistSession: false`, `autoRefreshToken: true`, `detectSessionInUrl: false` and an in-memory storage, so nothing lands in `localStorage`, `sessionStorage` or a cookie.
- **2026-11-28, owner.** Exactly two `VITE_` variables are allowed: `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Both are public by design. A check fails the build on any other `VITE_` name.
  - For these two names only, this supersedes «no `VITE_` variable» in the 2026-11-26 entry "Academy data contract v1" of `docs/decisions.md`. A Google key or a Drive variable is still barred.
  - The Tech Lead writes the `decisions.md` entry at the batch close.
- **2026-11-28, owner.** Session loss, whether from a reload or a failed refresh, goes back to `/entrar` with the notice «Sua sessão expirou…». After signing in, the person returns to the same page through `safeRedirect`, which accepts internal paths only.
- **2026-11-28, owner.** The login screen's help text is «Esqueceu a senha ou não tem acesso? Fale com a equipe OGLAB.», with no link. There is no password reset in this slice.
- **2026-11-28, owner.** Layout: a centred panel with the logo, and no top bar.

Spec defaults (react-specialist, open to the reviewer). Each one is argued in Design:

- «Sair» signs out this device only (`scope: 'local'`).
- The top bar shows the signed-in e-mail.
- The e-mail field uses `autocomplete="username"`.
- Failures are classified by status first, then by code.
- A 401 counts only for the current token.

## Acceptance criteria

Routes and redirect

1. `/entrar` is the only public route. Without a session, any other address (`/`, `/academia` or an unknown path) renders nothing private and goes, with `replace`, to `/entrar?voltar=<path>`. Here `<path>` is the original pathname, search and hash, URL-encoded. When the address is `/`, the `voltar` parameter is left out. While the session is being restored, the guard shows only the text «Verificando acesso…» (no spinner).
2. `safeRedirect(voltar)` returns `voltar` only when it is an internal path. Anything else gives `/academia`, and so does a missing value. An internal path:
   - is at most 2048 characters long;
   - starts with exactly one `/`;
   - contains no backslash and no control or whitespace character;
   - still has the app's origin when resolved against it;
   - has a path other than `/entrar`.

   These are rejected, for example: `https://evil.example`, `//evil.example`, `/\evil.example`, `javascript:alert(1)`, ` /academia` and `/entrar?voltar=/academia`. `voltar` is only ever a navigation target, never rendered as text.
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

   The document title is «Entrar · OGLAB». On mount, focus moves to the h1 (`tabIndex={-1}`).
6. The form uses `method="post"` and `noValidate`. Its fields:
   - «E-mail»: `type="email"`, `name="email"`, `autoComplete="username"`, `autoCapitalize="none"`, `spellCheck={false}`;
   - «Senha»: `type="password"`, `name="password"`, `autoComplete="current-password"`.

   Each field has a visible label tied to it. Paste works in both fields: there is no paste handler and no `maxLength` on the password. The submit button is the primary `Button` «Entrar», with `type="submit"`. The e-mail is trimmed. The password is sent exactly as typed.
7. Local validation runs on submit, before any request:
   - an empty e-mail shows «Informe seu e-mail.»;
   - an e-mail that does not have text on both sides of one `@` shows «Informe um e-mail válido.»;
   - an empty password shows «Informe sua senha.».

   Each message is tied to its field through `aria-describedby`, and the field gets `aria-invalid="true"`. Focus moves to the first invalid field, and no request is sent.
8. While the request is pending, the button reads «Entrando…» and stays focusable. Submitting again sends no second request.
9. A failure shows one message in an `alert` `Panel` at the top of the form, with `role="alert"`, chosen by kind:
   - `invalidCredentials`: «E-mail ou senha incorretos.»;
   - `invalidInput`: «Confira o e-mail e a senha digitados.»;
   - `rateLimited`: «Muitas tentativas de entrar. Aguarde alguns minutos e tente de novo.»;
   - `unavailable`: «Não foi possível entrar agora. Tente de novo em instantes.» This covers a 5xx, a network failure, a timeout, an unexpected answer and a missing configuration.

   The server's text never appears, and the fields keep their values.
10. Notices, shown as text right after the h1:
    - reason `expired`: «Sua sessão expirou. Entre de novo para continuar.»;
    - reason `loggedOut`: «Você saiu da sua conta.»;
    - reason `initial`: no notice.

Session

11. **Storage.** The flow is a sign-in, then a token refresh, then a sign-out. After each step, `localStorage.length` and `sessionStorage.length` are 0 and `document.cookie` is `''`. Across the whole flow, neither `Storage.prototype.setItem` nor the `document.cookie` setter is ever called. The token is not kept in React state, in the query cache, in the URL or in any log.
12. **Client options.** supabase-js is created with `persistSession: false`, `autoRefreshToken: true`, `detectSessionInUrl: false` and `debug: false`. It gets in-memory storage for both auth and Realtime, and a `fetch` that times out after `requestTimeoutMs` (10 s). These options are exported as one constant and tested.
13. **Reload (owner, 2026-11-28).** A reload of a private page lands on `/entrar?voltar=<that page>` with the expired notice. After signing in, the person is back on that page. A reload of `/entrar` itself shows no notice.
14. **Bearer.**
    - Every backend API request carries `Authorization: Bearer <current access token>`.
    - The password-grant request carries no user access token. Its `Authorization` is the `Bearer <publishable key>` that supabase-js adds.
    - The token is attached only to requests whose resolved origin is the API origin. For now that is the app's own origin, and any other origin throws before the request is sent.
    - Without a session, no backend request is sent.
15. **401.** A backend 401 to a request that carried the current access token ends the session:
    - the query cache is cleared;
    - the state becomes `signedOut('expired')`;
    - the person lands on `/entrar?voltar=<current page>` with the expired notice;
    - signing in returns them to that page.

    A 401 for a token that is no longer current changes nothing. That is the case when the request left before a refresh or before a new sign-in.
16. **Session ended by Supabase.** When a refresh is rejected after the access token really expired, the result is the same as in criterion 15. When a refresh fails for a retryable reason (no network, or a 5xx), the session is kept. A backend call at that moment fails into the section's error state with «Tentar novamente», not into a sign-out.
17. **Sair.** The top bar's right slot shows the signed-in e-mail, prefixed «Conectado como» for screen readers only, and a secondary `Button` «Sair». Activating «Sair»:
    1. clears the query cache;
    2. drops the local session before any request, so it works offline;
    3. sends a best-effort `POST /auth/v1/logout?scope=local`;
    4. lands on `/entrar`, with no `voltar`, showing «Você saiu da sua conta.».

Configuration

18. The build, the dev server and Vitest fail in any of these cases:
    - a `VITE_` name other than `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, from env files or from the process environment;
    - a key that does not start with `sb_publishable_`, secret keys and legacy JWT keys included;
    - a URL that is not http(s), carries credentials, or is not https outside development;
    - only one of the two variables set.

    With neither variable set, the build passes. In production the login then answers with the `unavailable` message and nothing crashes. In development and tests, a mock URL and key are used and MSW answers.
19. Only `src/features/auth/authConfig.ts` reads `import.meta.env.VITE_*`.

Accessibility and visuals

20. The WCAG 2.2 AA target of `docs/decisions.md` applies:
    - On `/entrar` the keyboard order is E-mail, Senha, Entrar. In the top bar it is Academia OG, Sair.
    - Focus is visible.
    - Field borders are `action-green`, 4.17:1 on `plant-black`.
    - An error is red text (`alert-red`, 5.96:1) together with `aria-invalid`, never colour alone.
    - The page reflows at 320 CSS px, and at 200% zoom nothing is lost. A long e-mail in the top bar wraps and is never truncated.
    - Only the §8 tokens are used. Nothing moves and there is no spinner.

Guard and API

21. The guard serves the UI only. The MSW academy handlers behave the way the backend must: a request with no Bearer gets 401 with `unauthorized.json`, so the tests prove the token is sent. The release gate under Security is checked by the Tech Lead before any deploy. It is not a test.

## Design

### Types

```ts
// src/lib/session.ts: the HTTP layer's only view of the session (lib never imports features)
export interface SessionLink {
  /** Current access token, refreshed when near expiry; null without a session.
   *  Throws NetworkError when a refresh is needed but cannot happen now. */
  getAccessToken(): Promise<string | null>;
  /** The API answered 401 to `rejectedToken`; ends the session only if it is still current. */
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
  signIn(credentials: { readonly email: string; readonly password: string }): Promise<SignInResult>;
  signOut(): Promise<void>;                       // never rejects; the local session is gone before any request
  onChange(listener: (change: AuthChange) => void): () => void;
  dispose(): Promise<void>;                       // stops the refresh ticker and the visibility listener (tests)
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
- `dispose`, so tests stop the client's background work.

The user type is `SignedInUser`. That name avoids two clashes: with the `SessionUser` component, and with the `AuthUser` type that supabase-js exports (an alias of its `User`).

### Files

| File | Change |
|---|---|
| `src/lib/session.ts` | New: `SessionLink` and `connectSession`. |
| `src/lib/http.ts` (+ test) | Bearer header; `NoSessionError` (no request without a token); `reportUnauthorized(token)` on a 401; API-origin check before attaching the token. |
| `src/features/auth/authClient.ts` (+ test) | The `AuthClient` types; `createSupabaseAuthClient(config)`; `createUnavailableAuthClient()` for a missing configuration; the exported `supabaseClientOptions`. |
| `src/features/auth/authConfig.ts` (+ test) | `readAuthConfig(env)` reads the two `VITE_` values. In dev and tests it falls back to `mockAuthConfig`: `https://supabase.mock.invalid` and `sb_publishable_mock`. |
| `src/features/auth/authContract.ts` (+ test) | `classifyAuthError(error)` turns a supabase-js error into an `AuthFailureKind`; `toSignedInUser(user)` returns `null` when `id` or `email` is not a non-empty string. |
| `src/features/auth/loginFailureMessage.ts` (+ test) | Maps each kind to its pt-BR text (criterion 9). |
| `src/features/auth/safeRedirect.ts` (+ test) | Criterion 2. |
| `src/features/auth/sessionState.ts` (+ test) | `SessionState`; `initialSignedOutReason()` gives `'expired'` when the navigation entry type is `reload` and the path is not `/entrar`, otherwise `'initial'`. It is safe when the Performance API is missing. |
| `src/features/auth/AuthProvider.tsx`, `sessionContext.ts`, `useSession.ts` | The state; `signIn`; `signOut`; the `sessionEnded` handling. They are split so react-refresh's `only-export-components` passes. |
| `src/features/auth/RequireSession.tsx` | The guard (criterion 1). |
| `src/features/auth/LoginPage.tsx` (+ test) | Criteria 5 to 10. |
| `src/components/TextField.tsx` (+ test) | Kit input; see Components. |
| `src/app/shell/SessionUser.tsx` | E-mail and «Sair». `ProfilePlaceholder.tsx` is deleted. |
| `src/app/shell/TopBar.tsx` (+ test) | Uses `SessionUser`. The test now expects five «Em breve» labels and one button. |
| `src/app/App.tsx`, `src/app/routes.tsx` (+ test) | Wiring and route tree, see Data flow. |
| `src/mocks/authHandlers.ts`, `src/mocks/academyHandlers.ts`, `src/mocks/browser.ts` | GoTrue mocks; Bearer check and 401 on the academy handlers; the `login` and `session` scenarios. |
| `src/test/renderRoute.tsx`, `src/test/server.ts`, `src/test/testAuthClient.ts` | The session option and a fake `AuthClient`. |
| `contracts/auth/v1/*.json` | Fixtures, see Contracts. |
| `config/publicEnv.ts` (+ test), `vite.config.ts`, `tsconfig.node.json` | `checkPublicEnv(env, mode)`, run by a Vite plugin on build, serve and test. `tsconfig.node.json` and the Vitest `include` must cover `config/`. |
| `src/env.d.ts`, `.env.example` | Types the two names; `.env.example` lists them with empty values (`.gitignore` already allows it). |
| `package.json`, `package-lock.json` | Adds `@supabase/supabase-js` `^2.119.2` (latest on npm, 2026-11-19). |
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

- `restoring`: renders the status text from criterion 1.
- `signedOut`: renders `<Navigate replace>`. The target is `/entrar` for the reason `loggedOut`, and `/entrar?voltar=…` otherwise.
- `signedIn`: renders its children.

`LoginPage` never navigates imperatively. Once the state is `signedIn` it renders `<Navigate to={safeRedirect(voltar)} replace />`, so a successful sign-in and an already signed-in visit share one path.

### Data flow

- **Boot.** These steps run in `App.tsx`, at module scope, next to `createQueryClient()`:
  1. `readAuthConfig(import.meta.env)` reads the configuration.
  2. The client is `createSupabaseAuthClient(config)`, or `createUnavailableAuthClient()` when there is no configuration. The latter logs once and never logs values.
  3. `connectSession(client)` runs.
  4. `startReason = initialSignedOutReason()` is computed.

  The tree is `QueryClientProvider > AuthProvider client startReason > RouterProvider`. The session is connected outside React on purpose: child effects run before parent effects, so a link made in `AuthProvider`'s effect would let the first query run without a token. `AuthProvider` starts in `restoring` and calls `restore()`, which gives `null`, so the state becomes `signedOut(startReason)`. With StrictMode, a stale result is ignored.
- **Sign-in.** `LoginPage` runs a `useMutation` that calls the provider's `signIn`, which calls `client.signIn`, which calls `auth.signInWithPassword` (`POST {url}/auth/v1/token?grant_type=password`). On success:
  1. `queryClient.clear()` runs;
  2. the state becomes `signedIn(user)`;
  3. the redirect happens.

  On failure, the page shows `loginFailureMessage(kind)`.
- **API call.** `getJson` awaits `getAccessToken()`.
  - `null` throws `NoSessionError` and sends nothing.
  - A token is sent with the request. A 401 calls `reportUnauthorized(token)` and throws `HttpError(401)`. `shouldRetry` already never retries a 4xx or a `NoSessionError`.
- **Session end.** The client emits `sessionEnded` in two cases, and only once each time:
  - supabase-js emits `SIGNED_OUT` that the app's `signOut()` did not cause;
  - `reportUnauthorized` gets the current token. The client then signs out locally as well.

  When the state is `signedIn`, the provider sets `signedOut('expired')` and calls `queryClient.clear()`, which also cancels in-flight queries. In any other state the event is ignored.
- **Sair.** The provider:
  1. sets `signedOut('loggedOut')`;
  2. calls `queryClient.clear()`;
  3. calls `void client.signOut()`, which runs `auth.signOut({ scope: 'local' })`.
- **Reload.** Memory is empty and `restore()` gives `null`. Because `startReason` is `'expired'`, the expired notice shows and `voltar` keeps the page (criterion 13). No storage is involved.

### Supabase client

```ts
createClient(config.url, config.publishableKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    storage: createMemoryStorage(), // see library fact 1
    debug: false,                   // debug logs print sessions
  },
  realtime: { sessionStorage: createMemoryStorage() }, // see library fact 6
  global: { fetch: fetchWithTimeout(requestTimeoutMs) }, // supabase-js has no request timeout
});
```

- `getAccessToken()` calls `auth.getSession()`, which refreshes within 90 s of expiry.
  - When the session is `null` with no error, or the error is not retryable, it gives `null`.
  - When the error is retryable (`isAuthRetryableFetchError`), it throws `NetworkError`, which gives criterion 16's error state instead of a sign-out.
- The adapter's `onAuthStateChange` callback is synchronous and only forwards events. It never calls another auth method inside the callback, because supabase-js documents a deadlock hazard there.
- `signOut()`:
  1. sets a "signing out" flag;
  2. awaits `auth.signOut({ scope: 'local' })` and ignores its error, since the local session is already gone;
  3. clears the flag.

  While the flag is set, `SIGNED_OUT` is not reported as `sessionEnded`.
- **`classifyAuthError` (spec default).** The status decides first:
  - status 0, a 5xx, `AuthUnknownError`, or no session in a 200 → `unavailable`;
  - 429 → `rateLimited`;
  - 400 or 422 with the code `validation_failed` or `email_address_invalid` → `invalidInput`;
  - any other 4xx → `invalidCredentials`.

  Because of this order, a gateway that hides the API-version header (library fact 4) can only blur the line between `invalidInput` and `invalidCredentials`. Both messages are safe.
- **`autoComplete="username"` (spec default).** The analysed design said `email`. `username` with `current-password` is the pair browsers and password managers use to save and fill a login, even when the identifier is an e-mail (web.dev sign-in form guidance).
- **«Sair» scope (spec default).** `local` signs out this browser tab only. `global`, supabase-js's default, would sign the person out on every device, and if the request fails it keeps the local session.

### Library facts relied on (`@supabase/auth-js` 2.119.2, read from the npm tarball)

1. **Storage.** With `persistSession: false`, `GoTrueClient` always uses its own in-memory adapter and ignores `auth.storage` (`GoTrueClient.ts`, constructor, lines 517 to 535). The explicit memory storage keeps the intent if a later version honours the option; the test in criterion 11 is the guard that counts. With `persistSession: false` there is also no `BroadcastChannel` (line 537). There is no `navigator.locks` without a custom `lock`, and `userStorage` is never set.
2. **Sign-out.** `signOut({ scope: 'local' })` removes the local session and emits `SIGNED_OUT` before the network call, and returns the revoke error if there is one. The default `global` keeps the session when the server or network fails (lines 4039 to 4170).
3. **Refresh.** The auto-refresh ticks every 30 s while the tab is visible and refreshes 90 s before expiry (`lib/constants.ts`). A non-retryable refresh failure removes the session, and so emits `SIGNED_OUT`, only once the access token has really expired. A retryable failure (status 0 or a 5xx) keeps it (lines 5180 to 5210).
4. **Error codes.** The body's `code` is read only when the response's `X-Supabase-Api-Version` header (2024-01-01 or later) is readable. Otherwise supabase-js falls back to `error_code` (`lib/fetch.ts`, `handleError`).
5. **Defaults.** supabase-js defaults to `persistSession: true` and `detectSessionInUrl: true` (`lib/constants.ts`), so both overrides are required. Its auth requests carry the key as `apikey` and as `Authorization: Bearer` (`SupabaseClient.ts`, line 681).
6. **Realtime.** The bundled Realtime client keeps its long-poll fallback history in `window.sessionStorage` by default (`realtime-js`, `RealtimeClient.ts`, lines 128 and 830). This slice never opens a channel; the memory storage makes the rule hold anyway.

## Contracts and fixtures

`contracts/auth/v1/` follows the academy envelope: one file per response and scenario, holding `endpoint`, `status` and `body`. The data is fictitious, for example `ana.souza@example.com`. The GoTrue bodies use GoTrue's real shapes for API version 2024-01-01.

| Fixture | `endpoint` | `status` | `body` |
|---|---|---|---|
| `login.default.json` | `POST /auth/v1/token?grant_type=password` | 200 | `access_token` (a JWT-shaped fake with an invalid signature), `token_type: "bearer"`, `expires_in: 3600`, `expires_at`, `refresh_token`, and `user` with `id` (uuid), `aud` and `role` set to `"authenticated"`, `email`, `email_confirmed_at`, `app_metadata` (`provider: "email"`), `user_metadata: {}`, `created_at`, `updated_at`, `is_anonymous: false` |
| `login.invalid-credentials.json` | same | 400 | `{ "code": "invalid_credentials", "msg": "Invalid login credentials" }` |
| `login.invalid-input.json` | same | 400 | `{ "code": "validation_failed", "msg": "missing email or phone" }` |
| `login.rate-limited.json` | same | 429 | `{ "code": "over_request_rate_limit", "msg": "Request rate limit reached" }` |
| `login.error.json` | same | 500 | `{ "code": "unexpected_failure", "msg": "Unexpected failure, please check server logs for more information" }` |
| `refresh.default.json` | `POST /auth/v1/token?grant_type=refresh_token` | 200 | The session shape with new tokens |
| `refresh.rejected.json` | same | 400 | `{ "code": "refresh_token_not_found", "msg": "Invalid Refresh Token: Refresh Token Not Found" }` |
| `logout.default.json` | `POST /auth/v1/logout?scope=local` | 204 | `null` |
| `unauthorized.json` | `any backend API request` | 401 | `{ "error": "Missing or invalid access token." }` (academy error convention) |

Mock rules, in `src/mocks/authHandlers.ts`, at `<config url>/auth/v1/`:

- Every GoTrue response carries `X-Supabase-Api-Version: 2024-01-01`. In the browser that header is exposed with `Access-Control-Expose-Headers`.
- A session response gets `expires_at = now + expires_in` when it is sent, because a fixed timestamp would already be in the past.
- `token` is dispatched on the `grant_type` query parameter.
- `GET /auth/v1/user` is not mocked. This slice never calls `getUser`, so an unexpected call fails in tests as an unhandled request. This differs from the analysed design on purpose.
- The academy handlers answer with `unauthorized.json` when the request has no `Authorization: Bearer <non-empty>` header, and in the `session=expired` scenario.

Dev scenarios, read from the address at startup like the existing ones. The `voltar` parameter keeps them across the redirect.

- `?login=default|invalid-credentials|invalid-input|rate-limited|error` controls the password grant. With `default`, any e-mail and password sign in.
- `?session=default|expired`: with `expired`, the academy API answers 401, so the first call after signing in ends the session.

Production builds include no mocks, as today.

## Security

**Token handling**

- The access and refresh tokens live only inside supabase-js's in-memory adapter.
- They are never in `localStorage`, `sessionStorage`, IndexedDB, a cookie, React state, the query cache, the URL or a log (criterion 11).
- The access token is read on demand and sent only as an `Authorization` header to the API origin (criterion 14).
- `detectSessionInUrl: false` means no session is ever taken from a URL. A crafted link carrying `#access_token=` cannot sign the browser into someone else's account.
- `debug` stays false.
- What remains is XSS: script running in the page can read memory. The bundle uses no `dangerouslySetInnerHTML`, and the CSP is a follow-up.
- An access token stays valid until it expires, even after «Sair» (that is the nature of a JWT), so the backend owner should keep the JWT expiry short.

**Redirect.** `safeRedirect` (criterion 2) blocks open redirects through `voltar`. The value is never rendered, and an absent or rejected value falls back to `/academia`.

**Error messages and account enumeration**

- GoTrue answers `invalid_credentials` for an unknown e-mail and for a wrong password alike. The frontend shows one message for both, and for every other 4xx sign-in failure too (`email_not_confirmed`, `user_banned` and the like), so the screen never reveals whether an e-mail has an account.
- No sign-up and no password reset exist in this slice, which closes the other enumeration paths.
- The server's text is never shown, and the password and tokens are never logged.

**The guard is UI only.** `RequireSession` can be bypassed, and that is acceptable: the bundle holds no private data, and the API enforces access on every request.

**Keys.** The publishable key is public by design and is the only Supabase key that can reach the bundle (criterion 18 rejects secret and JWT keys). The protection comes from the project settings in the release gate.

**Release gate.** No deploy before the backend owner confirms all of these (judge condition, 2026-11-26):

- the Supabase project has sign-up off and rate limits on the token endpoint;
- the backend verifies Supabase JWTs: signature (JWKS or the project secret), `exp`, `aud = authenticated` and the issuer;
- CORS allows the app's origin and the `Authorization` header;
- the Data API is closed to the publishable key: RLS on every exposed table, or no exposed schema;
- refresh-token rotation is on, and the JWT expiry is short.

The `decisions.md` entry records the go-ahead.

## Tests to write

- `safeRedirect.test.ts`: a table of accepted and rejected inputs (criterion 2).
- `authContract.test.ts`:
  - every login fixture maps to its kind;
  - a 400 without a readable code maps to `invalidCredentials`;
  - status 0 and a 5xx map to `unavailable`;
  - `toSignedInUser` rejects a user without an e-mail.
- `loginFailureMessage.test.ts`: each kind has its text (criterion 9), and no text includes a server `msg`.
- `authClient.test.ts`, with the real supabase-js against MSW and `dispose()` after each test:
  - `supabaseClientOptions` (criterion 12);
  - the storage and cookie spies through sign-in, refresh and sign-out (criterion 11). For the refresh, sign in with `expires_in: 60`, inside the 90 s margin, so the next `getAccessToken()` uses the refresh grant;
  - the password grant's URL, the `apikey` header and `Authorization: Bearer <publishable key>` (criterion 14);
  - `refresh.rejected.json` with an expired token gives one `sessionEnded` and a `null` token;
  - a retryable refresh failure makes `getAccessToken` throw `NetworkError` with no `sessionEnded` (criterion 16);
  - `signOut()` with the logout endpoint failing (`HttpResponse.error()`) still leaves no session (criterion 17);
  - `reportUnauthorized` acts on the current token and ignores an older one (criterion 15).
- `http.test.ts`, which connects a fake link in `beforeEach`:
  - the Bearer header is sent;
  - without a token, `NoSessionError` is thrown and no request is made;
  - a 401 calls `reportUnauthorized(token)` and throws `HttpError`;
  - an absolute other-origin path throws before `fetch`.
- `queryClient.test.ts`: `NoSessionError` is not retried.
- `publicEnv.test.ts`: the table of criterion 18 (an extra name, a secret or JWT key, http in production, credentials in the URL, one variable alone, neither set).
- `authConfig.test.ts`: values present, absent in production, and the dev fallback.
- `sessionState.test.ts`: `initialSignedOutReason` for a reload on a private path, a reload of `/entrar`, a plain navigation, and a missing Performance API.
- `routes.test.tsx`:
  - criterion 1, including an unknown path and `?courses=empty` kept in `voltar`;
  - criterion 3;
  - criterion 4, Back after «Sair»;
  - criterion 13, with `startReason: 'expired'`.
- `LoginPage.test.tsx`, with the real client and MSW scenarios:
  - criteria 5 to 10, including a double submit that sends one request (counted in the handler);
  - focus on the h1 and then on the first invalid field;
  - no `banner` role.
- `sessionFlow.test.tsx`:
  - signed in on `/academia`, the academy answers 401, the person lands on the login page with the notice, the query cache is empty, and signing in returns to `/academia` (criterion 15);
  - the same through a Supabase `SIGNED_OUT` (criterion 16).
- `TopBar.test.tsx`: the e-mail and «Sair», five «Em breve» labels, the keyboard order «Academia OG» then «Sair», and «Sair» leading to `/entrar` with its notice (criterion 17).
- `TextField.test.tsx`: the label tie, `aria-invalid` and `aria-describedby` pointing to the error, and focus through `ref`.

`renderRoute(path, { session?: 'signedIn' | 'signedOut', authClient? })` defaults to `'signedIn'`:

- With the default, it uses `testAuthClient`, whose user and token come from `login.default.json`, and gives `AuthProvider` an `initialState`. Existing tests stay synchronous.
- A real client passed as `authClient` starts in `restoring`.
- It calls `connectSession` before `render`, and returns the router and the query client.

`server.ts` adds `authHandlers` with the default scenarios. msw 3 keeps no cookie store in Node, so the storage spies see only the app's own writes.

## Open decisions (owner)

None. The four questions of 2026-11-28 (the `VITE_` names, session loss, the help text and the layout) were answered with the recommended options and are under Decisions.

## Follow-ups

- **httpOnly refresh cookie (owner, 2026-11-26).** A server endpoint keeps the refresh token in an httpOnly, Secure, SameSite cookie. `restore()` then calls it, so a reload keeps the session and supabase-js no longer holds the refresh token. This needs a backend.
- Password reset, or an "ask the team" flow, once the backend owner defines how access is granted (requirements decision 1).
- A display name and the profile page; roles when ACESSO-02, ACESSO-03 and ACESSO-08 close.
- CSP and security headers at hosting.
- A dev switch to reach the real Supabase project instead of the mocks, for the backend owner's integration check. It cannot be a new `VITE_` name.
- Consider `@supabase/auth-js` alone. It is the same `GoTrueClient` without the Realtime, PostgREST, Storage and Functions clients that supabase-js bundles and this slice never uses. This would amend the 2026-11-28 decision, so it goes to the owner.
- `RouteErrorPage`'s full-page link to `/academia` drops the in-memory session. This is accepted with the reload cost and is revisited with the cookie.
- Cross-tab sign-out. Each tab has its own session today, so «Sair» in one tab does not end another.
