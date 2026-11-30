# Authentication layer: session, staff panel, roles and protections (batch `oglab-auth`)

- Date: 2026-11-30. Frontend branch `fe/auth-layer` from `feat/academia-og` 0876de5 (worktree `fe-auth-layer`). Backend branch `feat/auth-layer` from og-lab-be `feat/live-zoom` 21ada96 (worktree `be-auth-layer`, created by the Tech Lead).
- Sources: requirements v0.9 (`requisitos-academia-og-v0.9.md`) §3 item 9, §4, ACESSO-01 to ACESSO-09, criterion 12 and §10 questions 1 to 6; [decision log](../decisions.md); the login spec (`git show 5615f43:docs/specs/auth-login.md`, Follow-ups) and [local Supabase login](local-supabase-login.md); og-lab-be `AGENTS.md`, its architecture instructions and dependency ledger; the live class spec on `fe/live-zoom` 71d9ffd (`docs/specs/live-class-zoom.md`).
- Review: this batch is security-sensitive. An independent code reviewer reads this spec before any code is written, and its findings are applied here first.
- Supabase facts read on supabase.com on 2026-11-30 (Tech Lead research) are marked [S]. Facts read from the pinned CLI binary's strings, without running it, are marked [CLI]. Anything not yet run is a premise under "Prove first".

## Goal

A session that survives a reload, a staff panel to manage accounts, roles that decide who may see and join each live class, and the protections that go with them. The app talks only to og-lab-be on its own origin: the be holds the Supabase secret key, the refresh token travels only in an httpOnly cookie, and every authenticated request re-reads the account's status and roles from the database.

## Scope

In:

- Session BFF in the be: create (sign-in), refresh, logout and the forced password change, under `/session`; «Manter conectado».
- The single auth point (`authenticate`) returning the account status, the session's state and the roles, read on every request.
- Staff panel, admin only: accounts (list, search, create, rename, deactivate, reactivate, reset password), «Cargos», and «Acesso às aulas ao vivo».
- RBAC «Cargos + regra por live»: tables, anti-escalation rules, the live-class filter on the list and the join, the audit log.
- First-admin script; be API security headers; CSRF and rate limits; a versioned CSP for the app and the room, applied in `vite preview`.
- Contracts `session/v1` and `admin/v1`; the fe drops `@supabase/auth-js` and every Supabase value.

Out:

- Deleting accounts, self-service sign-up, self-service password reset or change outside the forced change, e-mail change, MFA, magic link.
- Courses access (no be route yet; later the rule applies per whole course), collections, inheritance, levels, deny rules, «view versus access» (ACESSO-04), free-form permissions, delegated staff roles.
- An audit viewer screen (the log is written now and read through the Supabase dashboard), retention jobs, inactivity timeout, single session per user.
- HSTS and TLS, how headers are served in production, CORS (only needed if origins ever differ), `trust proxy`, the room's domain (Q7 of the live spec): all deferred to hosting.

## Decisions

**2026-11-30, owner (final).**

1. **Supabase Auth on the Free plan stays.** No Supabase session limits (time-box, inactivity and single session are Pro only). Release gate, not this batch: our own backup (scheduled `pg_dump`) or Pro before real data; custom SMTP; the stack and hosting question (a move to Laravel and MySQL?) goes to the repository owner before launch.
2. **A session that does not drop, through a BFF.** Three be routes on the app's origin: create, refresh, logout. The refresh token lives only in an httpOnly, Secure, SameSite=Strict cookie restricted to the session path; the access token stays in fe memory. `restore()` goes through refresh and shows «Verificando acesso…». «Manter conectado», optional: unchecked gives a browser-session cookie; checked gives 7 days, and the 7-day absolute limit is also enforced by the server, which refuses and revokes a refresh past it. «Sair» revokes on the server and clears the cookie. Origin check and rate limits on these routes. Dev wiring: same origin through the Vite proxy.
3. **Staff user panel, no delete.** List and search, paginated, status shown as text. Create an account already confirmed, with the e-mail and the display name in `app_metadata` (Zoom's `first_name` limit, be commit e7475e2). Rename (shown after the next token refresh, up to 1 h). Deactivate and reactivate through our own flag, read on every request, plus a GoTrue ban and session revocation; nobody deactivates themself or the last active admin. Reset password. Passwords are server-generated temporary passwords shown once, with a forced change at the next sign-in; a minimum length applies. `/admin/*` exists only in the be; every request checks the token, an active account and the admin role; the fe only hides links (decision log, 2026-11-28, «the API enforces access»).
4. **RBAC, cut «Cargos + regra por live».** Tables `roles`, `user_roles`, `live_class_roles`, `access_audit_log`; the system role «admin» cannot be deleted or renamed; first admin only by a versioned script; anti-escalation: only an admin assigns admin, nobody grants what they do not hold, the last active admin cannot lose the role, and roles are read from the tables on every request, never from a token claim. A live with no roles is open to every active account; a live with roles only to holders of any of them (union). A restricted live the person cannot access is absent from the list and its direct link answers 404. Screens «Cargos», each person's roles, «Acesso às aulas ao vivo». Every write by these screens writes one audit row.
5. **Protections now:** be API headers, CSRF and rate limits on the session routes, a versioned CSP applied in `vite preview` with a test. Deferred to hosting: HSTS and TLS, how headers are served, CORS, the room's domain.

**Amendment.** Decision 4 amends the 2026-11-28 entry «Slice 2 is login and session» (decision log, line 110), «login only, with no sign-up, no profiles and no roles»: roles now exist, in the cut above. Sign-up stays closed; there are still no profiles.

**Not official guidance.** Supabase's stance is that an httpOnly cookie «is not necessary», and `@supabase/ssr` sets `httpOnly: false` [S]. This BFF is outside that guidance on purpose (owner, item 2): the be, not a Supabase SDK, owns the refresh flow, the cookie and the rotation edge cases below.

**Spec defaults (react-specialist), argued where they appear:** no Supabase value or SDK in the fe; `account_status` fails closed; our own session registry; writes only through `SECURITY DEFINER` functions; the be headers as a few lines instead of helmet; a 15-character minimum; the hold rule applied literally; one uniform sign-in failure; «Sair» waits for the server; the staff area at `/gestao`.

## Prove first (before the code that relies on it)

The be agent writes each check as a curl step; the shell agent runs them on the local stack under the owner's oglab exception, printing statuses and the `code`, `id` and `email` fields only, never a token. A failure stops the batch and goes back to the Tech Lead.

- **P1.** `POST /auth/v1/admin/users` with `email_confirm: true`, a password and `app_metadata.display_name` creates a user while `[auth] enable_signup = false`, and that user signs in with the password grant. The research could not confirm it; GoTrue's README says that with signup off «the only way… is through invites».
- **P2.** `PUT /auth/v1/admin/users/{id}` with `ban_duration: "876000h"` makes the password grant and the refresh grant fail; record each status and `code`. `"none"` lifts it.
- **P3.** `PUT /auth/v1/admin/users/{id}` with `app_metadata: { display_name }` keeps `provider` and `providers`; the next refreshed access token carries the new name.
- **P4.** Access tokens carry a `session_id` claim, and a refresh keeps it.
- **P5.** `Sb-Forwarded-For` on the local stack. [CLI] 2.122.1 knows `security_sb_forwarded_for_enabled` only in its Management API schema and sets no GoTrue variable for it, so the local GoTrue is expected to ignore the header and count every request against the be's address. The check: 31 failed password grants with distinct `Sb-Forwarded-For` values give 429 on the 31st (`sign_in_sign_ups = 30` per 5 min). Either outcome is recorded; the hosted project is a release-gate item.
- **P6.** The `sb_secret_…` key in `apikey` alone is accepted by the local gateway for `/auth/v1/admin/users`, `/auth/v1/token` and PostgREST.
- **P7.** `PUT /auth/v1/user` with the user's Bearer sets a new password, answers 422 `same_password` and `weak_password` where they apply, and the old refresh token's session keeps working.

## Security model

- **Trust boundaries.** The browser holds the access token in memory only (≤ 1 h, `jwt_expiry = 3600`). The refresh token is set and read only by the be, in a cookie JavaScript cannot read. The secret key, the service role and GoTrue's admin API live only in the be. Authorization uses the verified `sub` and `session_id` and the database; never `email`, `user_metadata`, or a role claim.
- **Per request, no cache.** Every authenticated route runs `authenticate`: JWT (ES256, issuer, audience, `exp`, `sub`, `session_id`), then one database read of the account status, the session registry row and the roles. A deactivation, a role change, a «Sair» or a password reset applies on the next request. A live class already open in Zoom continues until its end (ACESSO-06 stays open).

| Threat | Mitigation | Residual |
|---|---|---|
| T1 XSS reads the token | CSP (E4), no `dangerouslySetInnerHTML`, refresh token httpOnly, access token ≤ 1 h | Script in the page can still call `/session/refresh` while it runs; httpOnly stops exfiltrating the long-lived token, not session riding |
| T2 CSRF and login CSRF | SameSite=Strict, exact `Origin`, `Sec-Fetch-Site`, JSON content type, no CORS headers | None known |
| T3 Password guessing | be limits per IP and per IP plus e-mail, GoTrue per-IP limits, uniform failure, 15-character minimum for new passwords | No per-account lockout, on purpose (it would let anyone lock a known e-mail out) |
| T4 All students share the be's IP at GoTrue | `Sb-Forwarded-For` with the secret key, IP Address Forwarding on the hosted project | Until the gate passes, every student shares one address's limits (hosted `/token`: 150 per 5 min per IP, burst 30 [S]) |
| T5 Refresh-token theft or replay | Cookie attributes, rotation with a 10 s reuse interval [S] and reuse detection, 7-day absolute limit, registry check | A refresh whose answer is lost and retried after 10 s trips reuse detection and signs the person out |
| T6 Stale roles or flag in the JWT | Read per request; claims never authorize | The display name lags up to 1 h, by decision |
| T7 Privilege escalation | Admin role per request; hold rule; only admin grants admin; last-admin and self rules re-checked in the database under one lock | An admin can still reset a password and read the temporary one: admins are trusted |
| T8 Revealing restricted lives | Filtered list; the join answers the unknown-id 404, byte for byte | None known |
| T9 Account enumeration | One 401 body for unknown e-mail, wrong password, banned, inactive, unconfigured and expired temporary password | None known |
| T10 Temporary password exposure | Generated server-side, shown once, `no-store`, never logged or audited, expires in 7 days, change enforced by the server | The delivery channel is OG LAB's (open) |
| T11 Key leak to the bundle | The fe needs no Supabase value; the build scan also fails on `sb_publishable_` | None known |
| T12 Audit tampering | `service_role` has only insert and select; triggers refuse update, delete and truncate | The database owner can still drop the triggers |
| T13 «Sair» leaves a live cookie | «Sair» waits for the server; the registry row ends even when GoTrue is down | None known |
| T14 Deactivated user keeps a token | Flag read per request; ban at GoTrue; registry rows ended, so reactivation revives no old session | None known |
| T15 Personal data in logs | Request logs drop the query string on `/admin` and `/session`; no bodies, tokens or passwords | None known |
| T16 Direct GoTrue calls with a stolen access token | GoTrue's own `minimum_password_length` and «secure email change» on the hosted project (gate) | Same exposure as T1 |
| T17 Several be instances | In-memory limits are per process | Hosting decides; a shared store is a later decision |

## Session (be, `/session`)

Cookie `__Secure-oglab-rt`: `HttpOnly; Secure; SameSite=Strict; Path=/session`, no `Domain`. Without «Manter conectado» it has no `Max-Age` (browser session). With it, `Max-Age` is the seconds left until `started_at + 7 days`, recomputed at each rotation, so a refresh never extends the window. Only when `NODE_ENV` is exactly `development`, where the server already listens on 127.0.0.1 alone, the cookie is `oglab-rt-dev` without `Secure`, because browsers differ on Secure cookies over `http://127.0.0.1`. Clearing sends the same name and path with `Max-Age=0`. Every 7-day limit applies to both kinds of session on the server, since a browser-session cookie can outlive the browser through session restore.

- **Create, `POST /session`** `{ email, password, remember }`. Checks (E2), limits (E3), then GoTrue's password grant with the secret key and `Sb-Forwarded-For: <req.ip>`, through `timedCall`. The new access token is verified like any request's; the account must have an `account_status` row, be active, and its temporary password (if any) must not have expired, otherwise the be revokes that GoTrue session and answers the uniform 401. Then `session_open` writes the registry row (`session_id`, user, `remember`, `started_at`, `ends_at = started_at + 7 days`), the cookie is set and the body returns the session. A cookie the browser already had is revoked first, best effort.
- **Refresh, `POST /session/refresh`** `{}`. No cookie, or GoTrue answers 4xx: clear the cookie, 401. GoTrue 200: verify the new access token, read the access context; a registry row missing, ended or past `ends_at`, or an inactive account, makes the be revoke it (logout with the new token, `scope=local`), end the row with its reason, clear the cookie and answer 401. Otherwise rotate the cookie and return the session. GoTrue 429 gives 429, and 5xx, a timeout or a network failure gives 503; both keep the cookie.
- **Logout, `POST /session/logout`** `{}`, with the Bearer when the fe has one. A valid Bearer ends its registry row at once. With a cookie, the be also refreshes it, revokes that GoTrue session and ends its row. It clears the cookie and answers 204 when at least one of the two ended a session or there was nothing to end; 503 when neither could run (GoTrue down and no valid Bearer), keeping the cookie, so «Sair» never reports a false success.
- **Forced change, `POST /session/password`** `{ newPassword }`, Bearer required, only while `must_change_password` is true (else 409). Rule: at least 15 Unicode code points and at most 72 UTF-8 bytes (bcrypt's limit; 64 ASCII characters fit, as ASVS asks), no composition rules. A password outside the rule gets 422 before any GoTrue call; then GoTrue `PUT /user` with the person's token, where 422 `same_password` or `weak_password` also give 422. Success clears the flag and the expiry through `account_password_changed` and answers 204.
- **Body.** `{ "session": { "accessToken", "expiresIn", "user": { "id", "email", "displayName", "isAdmin", "mustChangePassword" } } }`. `expiresIn` is GoTrue's, in seconds, so the fe never needs the server's clock. `displayName` is `null` when absent. The refresh token never appears in a body, a log or any header but `Set-Cookie`.

## Single auth point and the rule

- `SupabaseJwtVerifier` also requires a non-empty `session_id` and returns it. `authenticate` (students.ts:24-41) becomes: verify, then `AccessContextReader.read(userId, sessionId)` (one call to `access_context`), returning `null` unless the row exists, the account is active and the session is open, and otherwise `{ id, displayName, sessionId, roleIds, isAdmin, mustChangePassword }`. The verifier's JWKS cache (DD-003) is the only cache on this path.
- An open session means a registry row with no `ended_at` and `ends_at` still ahead. `/academy/*` answers 401 while `mustChangePassword` is true, as for any refused token; only the session routes accept such a token. `/admin/*` answers 401 the same way and 403 when `isAdmin` is false.
- **Rule** (`canAccessLiveClass(classRoleIds, userRoleIds)`, domain, pure): true when the class has no roles, or when the sets intersect. No inheritance: the admin role grants no live access by itself.
- `LiveClass` gains `roleIds`, read by the catalogue in the same PostgREST call (embedded `live_class_roles`). `listLiveClasses` drops the classes the person cannot access (academy-routes.ts:60). `requestJoin` answers `not-found` for them (academy-routes.ts:97), the same outcome as an unknown id, so the 404 body and headers are identical (ACESSO-05, ACESSO-07).

## Data model and migrations (be agent writes them; nobody applies them in this spec)

Every table: RLS on with no policy, `revoke all` from `anon` and `authenticated`, as in `live_class_registrants`. `service_role` gets `select` only, except the audit log (`select, insert`). Every write goes through a `SECURITY DEFINER` function owned by `postgres`, `set search_path = ''`, with `execute` revoked from `public`, `anon` and `authenticated` and granted to `service_role` only (`operator_grant_admin` to nobody but its owner), so no write can skip its checks or its audit row. Every admin write function takes `pg_advisory_xact_lock` on one constant first, so the last-admin and hold checks see a stable state.

- `supabase/migrations/20261130120000_create_account_status.sql`: `account_status` (`user_id` PK → `auth.users` cascade, `is_active`, `must_change_password`, `temporary_password_expires_at`, `updated_at`); backfills one active row per existing user.
- `…120100_create_app_sessions.sql`: `app_sessions` (`session_id` uuid PK, `user_id` → `auth.users` cascade, `remember`, `started_at`, `ends_at`, `ended_at`, `end_reason` in `logout`, `expired`, `deactivated`, `password_reset`, `replaced`).
- `…120200_create_roles.sql`: `roles` (`id` uuid, `name` trimmed 1 to 40 characters with no control character, unique on `lower(name)`, `is_system`, timestamps), seeding `admin` with `is_system = true`; a trigger refuses renaming or deleting a system row or changing `is_system`; `user_roles` (`user_id` → `auth.users` cascade, `role_id` → `roles` cascade, `granted_at`, `granted_by`; PK both).
- `…120300_create_live_class_roles.sql`: `live_class_roles` (`live_class_id` → `live_classes` cascade, `role_id` → `roles` cascade; PK both).
- `…120400_create_access_audit_log.sql`: `access_audit_log` (`id` identity, `occurred_at`, `actor_id` uuid null for the script, `action`, `target_user_id`, `role_id`, `live_class_id`, `details` jsonb), no foreign keys so rows outlive what they name; triggers raise on `update`, `delete` and `truncate`. `details` holds names and ids, never a password or an e-mail.
- `…120500_create_access_functions.sql`: `access_context`; `session_open`, `session_end`, `account_password_changed`; `admin_list_accounts` (reads `auth.users` for e-mail, name and creation date; search over e-mail and name with `%` and `_` escaped; 25 per page; total), `admin_list_roles` (with account and live counts), `admin_list_live_classes`; `admin_register_account`, `admin_record_rename`, `admin_set_active`, `admin_prepare_password_reset`, `admin_set_account_roles`, `admin_create_role`, `admin_rename_role`, `admin_delete_role`, `admin_set_live_class_roles`; `operator_grant_admin(email)`, executable by `postgres` only.
- `supabase/scripts/grant-first-admin.sql`: the versioned, idempotent one-line call with its instructions, run in the SQL editor or psql on an existing account, never through the UI. It activates the account, grants `admin` once and writes an audit row with a null actor.
- `supabase/seed.sql`: also inserts `default@example.com`'s `account_status` row (fresh volumes run the seed after the migrations).
- `supabase/config.toml`: `minimum_password_length = 15`, applied at the next restart the owner allows.
- `supabase/tests/*.test.sql`: pgTAP, run with `supabase test db` on the local stack by the shell agent (owner exception, like B3 and B4 of the local login spec). Not part of `npm run pipeline`.

## Contracts

New in og-lab-fe first; the be keeps byte-identical copies (`cmp` at integration), as with `live/v1`. Fixtures hold `endpoint`, `status`, `headers` and `body`. Every response pins `Cache-Control: no-store`; `Set-Cookie` and `Retry-After` are compared by form, as the README of each folder states. Error bodies stay `{ "error": string }` and are never shown.

`contracts/session/v1/`: `create.default.json` (200, browser-session cookie), `create.remember.json` (200, `Max-Age`), `create.must-change-password.json` (200), `create.invalid-input.json` (400), `create.invalid-credentials.json` (401), `refresh.default.json` (200, rotated cookie), `refresh.no-session.json` (401, cookie cleared), `logout.default.json` (204, cookie cleared), `password.default.json` (204), `password.weak.json` (422), `password.not-required.json` (409), and shared `forbidden.json` (403), `rate-limited.json` (429), `unavailable.json` (503). A 401 on the password route reuses `auth/v1/unauthorized.json`.

`contracts/admin/v1/`, all Bearer:

| Route | Success | Specific errors |
|---|---|---|
| `GET /admin/accounts?search=&page=` | `accounts.default.json`, `accounts.empty.json`: `{ accounts: [{ id, email, displayName, status: "active" \| "inactive", mustChangePassword, roleIds, createdAt }], page, pageSize: 25, total }`; `inactive` also covers an account with no `account_status` row | |
| `POST /admin/accounts` `{ email, displayName, roleIds }` | `account-create.default.json` (201, `{ account, temporaryPassword }`) | `email-taken.json` (409) |
| `PATCH /admin/accounts/{id}` `{ displayName }` | `account.default.json` (200, `{ account }`) | |
| `POST /admin/accounts/{id}/deactivate`, `/reactivate` | `account.default.json` | deactivate only: `self.json`, `last-admin.json` (409) |
| `POST /admin/accounts/{id}/password-reset` | `password-reset.default.json` (`{ temporaryPassword }`) | `self.json` |
| `PUT /admin/accounts/{id}/roles` `{ roleIds }` | `account.default.json` | `role-not-held.json` (403), `last-admin.json` |
| `GET /admin/roles` | `roles.default.json`: `{ roles: [{ id, name, isSystem, heldByMe, accountCount, liveClassCount }] }` | |
| `POST /admin/roles`, `PATCH /admin/roles/{id}` `{ name }` | `role.default.json` (201 or 200) | `name-taken.json` (409), `system-role.json` (409) |
| `DELETE /admin/roles/{id}` | 204 | `system-role.json`, `role-not-held.json`, `role-guards-live.json` (409) |
| `GET /admin/live-classes` | `live-classes.default.json`: the not-ended classes with `id, title, startsAt, status, roleIds` | |
| `PUT /admin/live-classes/{id}/roles` `{ roleIds }` | `live-class.default.json` | `role-not-held.json` |

Shared: `invalid-input.json` (400), `forbidden.json` (403, non-admin or a refused origin), `not-found.json` (404), `rate-limited.json` (429), `unavailable.json` (503); 401 reuses `auth/v1/unauthorized.json`. Names follow the account rules: `displayName` trimmed, 1 to 64 UTF-16 code units (Zoom's `first_name`), no control character; `email` trimmed, lower-cased, at most 254, one `@`.

Existing contracts that change:

- `contracts/auth/v1/`: the GoTrue fixtures (`login.*`, `refresh.*`, `logout.*`) are deleted, since nothing calls GoTrue from the browser; `unauthorized.json` stays.
- `contracts/academy/v1/`: shapes unchanged; the list is now filtered per account (documented in the decision log entry).
- `contracts/live/v1/README.md` (after the merge with `fe/live-zoom`): the 404 row adds «or a class this account cannot access», and the 401 row adds an inactive account, an ended session and a pending password change. The be copy follows.

## Backend files (og-lab-be)

- Routes: `src/routes/session-routes.ts`, `src/routes/admin-routes.ts`, `express.json({ limit: '8kb', strict: true })` mounted only on them; `src/routes/security-headers.ts`; `src/routes/request-guards.ts` (origin, content type, limits); `contract-bodies.ts` gains the new bodies; `academy-routes.ts` unchanged except the outcomes above.
- Domain: `src/domain/sessions.ts` (create, refresh, logout, password rule, 7-day rule), `src/domain/accounts.ts` (account rules, temporary passwords), `src/domain/access.ts` (`canAccessLiveClass`, hold rule, last-admin and self pre-checks for clear errors; the database re-checks them), `students.ts`, `live-classes.ts`, `join-request.ts`, `join-live-class.ts`.
- Repositories and clients: `supabase-auth-gateway.ts` (password, refresh, logout, user update, admin create, update, ban, with `Sb-Forwarded-For`), `supabase-access-store.ts` (the functions above), the verifier and catalogue changes, `src/clients/in-memory-rate-limiter.ts`.
- `src/config.ts`: `APP_ORIGIN` (https, or `http://127.0.0.1:<port>` in development); the session and admin routes need it and an `sb_secret_…` key, else they answer 503 and the name is logged. `src/composition.ts` wires everything; `src/app.ts` logs `path` without the query on `/admin` and `/session`.
- Temporary passwords: 16 characters from the 57 letters and digits left after removing the look-alikes `0 O 1 l I`, drawn with `crypto.randomInt`, about 93 bits; expiry 7 days.
- **Order of the GoTrue and database steps** (they share no transaction). Create and rename call GoTrue first, then their function: an account GoTrue created but the function did not register has no access (fail closed), is listed as «Inativa», and «Reativar» registers it. Deactivate and reset run their function first, so the invariants are checked before GoTrue changes anything. A GoTrue failure after the function gives 503, and repeating the action is safe, because a function writes its audit row only on a real change. A function that fails after GoTrue succeeded is retried once; then the be answers 503 and logs the action and the target id, never a name or e-mail (residual: a rename without its audit row).
- `package.json`: `cookie` becomes a direct dependency at the version Express 5 already resolves, to parse the Cookie header; DD-004 records it with every ledger field (helmet and `cookie-parser` as rejected alternatives).
- Docs: README (routes, `APP_ORIGIN`, the first-admin script, `supabase test db`), the architecture instructions (the BFF, the new in-memory limiter as an explicit decision, the per-request access read, the definer functions, pgTAP), `docs/ci-cd.md` if its checks change. `AGENTS.md`'s consistency review runs; its push step does not.

## Frontend

**Session client.** `src/features/auth/authClient.ts` becomes `createSessionClient()` over the session routes, with the same `SessionLink` (`getAccessToken`, `reportUnauthorized`). The access token and its expiry live in a closure. Refresh is scheduled at `max(expiresIn − 60, 30)` seconds and runs on demand inside that margin; every refresh, `restore()` included, is single-flight, so StrictMode and parallel calls send one request. `restore()` maps 200 to `signedIn`, 401 to `signedOut` (`expired` after a reload, `initial` otherwise, as today), and 403, 429, 5xx, a timeout or a network failure to a new `restoreFailed` state. `reportUnauthorized(token)` for the current token runs one refresh: success keeps the person signed in and refetches; failure gives `signedOut('expired')`. `signIn({ email, password, remember })` keeps today's failure kinds and messages (400 `invalidInput`, 401 `invalidCredentials`, 429 `rateLimited`, anything else `unavailable`). `signOut()` returns whether the server confirmed. `changePassword(newPassword)` is new. `SignedInUser` gains `displayName`, `isAdmin` and `mustChangePassword`. Each request keeps the 10 s timeout. `authContract.ts` becomes the runtime validator of the session v1 bodies. `@supabase/auth-js`, the GoTrue error classifier, `devAuthCheck.ts`, `mocks/goTrueUserCheck.ts`, `mocks/authHandlers.ts` and `mocks/mockSessions.ts` go; `src/mocks/sessionHandlers.ts` and `adminHandlers.ts` serve the new contracts with a fake cookie jar held in the mock (never `document.cookie`).

**Screens** (pt-BR; every new page has a `PageTitle` h1 and follows the design system):

- `/entrar`: a «Manter conectado» checkbox after «Senha», unchecked, with the hint «Por até 7 dias neste navegador. Não marque em computador compartilhado.» tied by `aria-describedby`. `restoreFailed` shows «Não foi possível verificar seu acesso agora.» and «Tentar novamente» in `AuthLayout`.
- `/trocar-senha`, in `AuthLayout`: h1 «Trocar senha», «Sua senha atual é temporária. Crie uma senha sua para continuar.», «Nova senha» and «Repita a nova senha» (`autoComplete="new-password"`, hint «Pelo menos 15 caracteres. Uma frase com algumas palavras funciona bem.»), «Salvar senha», and «Sair». Local errors: «A senha precisa ter pelo menos 15 caracteres.», «Essa senha é longa demais.», «As senhas não são iguais.»; 422 gives «Escolha outra senha: esta não pode ser usada.». While `mustChangePassword`, the guard sends every private route here (keeping `voltar`); success goes to `safeRedirect(voltar)`.
- «Sair» shows «Saindo…»; when the server does not confirm, the session stays and an alert says «Não foi possível sair agora. Verifique a conexão e tente de novo.».
- **Staff area `/gestao`** (never a path under `/admin`, `/session` or `/academy`, which go to the be): a «Gestão» link in the top bar's session slot, before «Sair», only when `isAdmin`. `RequireAdmin` renders the not-found page for anyone else, with no request. A secondary navigation (`aria-current`) leads to:
  - `/gestao/pessoas`: search («Buscar», at least 2 characters, `?busca=`) and a table (Nome, E-mail, Situação, Cargos) with status as text («Ativa», «Inativa», plus «Troca de senha pendente»), «Página X de Y» with «Anterior» and «Próxima» (`?pagina=`), absent at the ends. «Nova pessoa» (Nome, E-mail, cargos). Per row: «Editar nome», «Cargos», «Desativar» or «Reativar», «Redefinir senha». The rename note says «O novo nome aparece para a pessoa em até 1 hora.».
  - The temporary password, after create or reset, in a panel: «Esta senha aparece só agora. Entregue à pessoa pelo canal combinado; no primeiro acesso ela cria uma senha própria. Vale por 7 dias.», «Copiar senha» (status «Senha copiada.»). It lives only in that component's state, never in the query cache, the mutation's variables or data after it closes, the URL or a log.
  - `/gestao/cargos`: name, people and live counts; «Novo cargo», «Renomear», «Excluir»; `admin` shows «Cargo do sistema» and no actions. Delete confirms «Excluir o cargo X? N pessoas perdem este cargo e M aulas ao vivo deixam de exigi-lo.»; when a live would be left with no role, deletion is refused and the dialog names those classes.
  - `/gestao/aulas-ao-vivo`, «Acesso às aulas ao vivo»: per class a `fieldset` (legend: title and date) of role checkboxes and «Salvar». The current rule is always written out: «Aberta a todas as contas ativas.» or «Só para: A, B.». Leaving no role checked asks for confirmation: «Sem cargos marcados, a aula fica aberta a todas as contas ativas.».
  - Hold rule in the UI: a role the admin does not hold is a disabled checkbox described by «Sua conta não tem este cargo.» and keeps its value. Self and last-admin refusals: «Você não pode desativar a sua própria conta.», «Esta é a última conta ativa com o cargo admin.».
  - Confirmations use a new kit `ConfirmDialog` on the native `<dialog>` with `showModal()`, focus returning to the invoker; checkboxes use a new kit `CheckboxField` (login, account roles, lives). Both go in the design system. A 403 from `/admin` shows «Sua conta não tem acesso à gestão.».
- `src/lib/http.ts`: one `requestJson(method, path, { body?, parse, signal })` for GET, POST, PUT, PATCH and DELETE with the Bearer, keeping the same-origin premise (`http.ts:32-33`).
- Config: `config/publicEnv.ts` drops the Supabase pair (the allowlist is empty on 0876de5, `VITE_LIVE_ROOM_ORIGIN` only after the merge) and its scan also fails on `sb_publishable_`; `authConfig.ts` loses the Supabase reading; `.env.example`, README and `src/env.d.ts` follow. `tsconfig.app.json` tries `skipLibCheck: false` again, since auth-js was its reason.

## Protections

- **E1. be headers, a few lines, no helmet.** Every response: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`, `Cross-Origin-Resource-Policy: same-origin`; `Cache-Control: no-store` on `/academy`, `/session` and `/admin`. Five fixed headers do not justify a dependency, its audit surface and an HSTS default that belongs to hosting. No dependency changes, so no ledger entry; the architecture instructions record it.
- **E2. CSRF.** Every `POST`, `PUT`, `PATCH` and `DELETE` on `/session` and `/admin` needs `Origin` exactly equal to `APP_ORIGIN`, `Content-Type: application/json`, and `Sec-Fetch-Site` absent or `same-origin`; otherwise 403 `forbidden.json` before any other work. No route sends `Access-Control-Allow-*`.
- **E3. Rate limits** (in memory, per process, 429 with `Retry-After`): sign-in 20 per 5 min per IP and 5 failures per 15 min per IP and e-mail; refresh 120 per 5 min per IP; logout 30 per 5 min per IP; password change 5 per 15 min per account; admin writes 60 per min and reads 120 per min per account. The client IP is `req.ip` with `trust proxy` off until hosting sets it.
- **E4. CSP, versioned in the repo.** `config/securityHeaders.ts` builds the app's headers: `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-src <room origin>; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'`, plus `nosniff`, `X-Frame-Options: DENY` and `Referrer-Policy: strict-origin-when-cross-origin`. `vite.config.ts` sends them as `preview.headers`; the dev server keeps the live spec's two directives, since React Refresh needs an inline script. Fonts are never inlined (`build.assetsInlineLimit` refuses font files). The room keeps `room/config/roomCsp.ts` and sends it in its own `preview.headers`. Hosting copies these values later. No `Permissions-Policy` yet: it must delegate camera and microphone to the room (follow-up).

## Dev wiring

- be: `NODE_ENV=development npm run watch` on `127.0.0.1:3000`, its `.env` gaining `APP_ORIGIN=http://127.0.0.1:5173` and the local `sb_secret_…` key; the local stack and the migrations as allowed by the owner's exception.
- fe: `npm run dev` stays on MSW: session v1, admin v1 and academy v1, with `?session=default|expired|remember|must-change|restore-failed` and `?admin=default|error|forbidden`. `npm run dev:be` (`vite --mode be`, read through `import.meta.env.MODE`, no `VITE_` name) starts MSW with only the courses handler (no be route yet), which checks the Bearer by calling `GET /academy/live-classes` through `bypass()` and fails closed. In both modes the Vite proxy (dev and preview) forwards `/session`, `/academy` and `/admin` to `http://127.0.0.1:3000` with `changeOrigin: false` and `xfwd: false`, so the browser sees one origin and the be sees `Origin: http://127.0.0.1:5173`. `.env.development.local` is no longer used.
- The room's dev server stays on `127.0.0.1:5174`. Cookies ignore ports, but `Path=/session` and `HttpOnly` keep the room from reading or receiving it on its own paths.

## Acceptance criteria

Prove first: P1 to P7 recorded before the code that relies on them.

Session (be, Jest with GoTrue and PostgREST stand-ins on 127.0.0.1 and a manual clock)

1. Create, refresh, logout and password answer exactly their `session/v1` fixtures, statuses, pinned headers and bodies.
2. The cookie has `HttpOnly`, `SameSite=Strict`, `Path=/session`, no `Domain`; with `NODE_ENV` unset, `production`, `test` or any value but exactly `development`, it always has `Secure` and the `__Secure-` prefix. No `Max-Age` without «Manter conectado»; with it, `Max-Age` equals the seconds left to `started_at + 7 days`, also after a rotation 3 days later.
3. **7-day limit.** A session created at T and refreshed at T + 7 days + 1 s, remembered or not, gets 401: the stand-in sees the refresh and then a logout with the new token, the row ends with `expired`, and the cookie is cleared. At T + 7 days − 1 s it gets 200.
4. Unknown e-mail, wrong password, banned, inactive, no `account_status` row and an expired temporary password all get the same 401 body; for the last three the GoTrue session just created is revoked.
5. Refresh: a GoTrue 4xx clears the cookie (401); 429 and 503 keep it. A deactivated account's refresh gets 401 and revokes. The refresh token is never in a body or a log line.
6. Logout with a valid Bearer and GoTrue down ends the row and answers 204; with no valid Bearer and GoTrue down it answers 503 and keeps the cookie.
7. Every password grant and refresh carries `Sb-Forwarded-For: <req.ip>` and the secret key; no GoTrue call follows a redirect.
8. `POST /session/password`: 14 code points or 73 bytes give 422 with no GoTrue call; 409 when no change is pending; success clears the flag, and `/academy/live-classes` then answers 200 where it answered 401 before.

Session (fe, Vitest with MSW)

9. **Negative control, storage.** Through sign-in, a scheduled refresh, a reload restore and «Sair», `localStorage` and `sessionStorage` stay empty, `document.cookie` is `''`, neither `Storage.prototype.setItem` nor the `document.cookie` setter is called, and no token is in the router's locations, the query or mutation caches or any `console` call. A test client that writes the token to `sessionStorage` makes the same check fail.
10. A reload of a private page with a live cookie shows «Verificando acesso…» (its status region present before the request) and returns to that page; with 401 it lands on `/entrar?voltar=…` with the expired notice; with a 503 it shows `restoreFailed`, and «Tentar novamente» retries.
11. Two parallel 401s for the current token run one refresh; StrictMode's double restore sends one request.
12. «Manter conectado» sends `remember: true` only when checked; the label, the hint and the keyboard order E-mail, Senha, Manter conectado, Entrar.
13. «Sair» with the logout failing keeps the session and shows the alert; with 204 it lands on `/entrar` with «Você saiu da sua conta.» and an empty cache.
14. `mustChangePassword` sends every private path to `/trocar-senha`; each local error and the 422 message; success reaches `voltar`.

Accounts panel

15. **Non-admin 403.** A table-driven be test calls every `/admin` route with a valid token of an active non-admin and gets 403 `forbidden.json`, and no store write happens; without a token 401; with a pending password change 401.
16. A wrong or missing `Origin`, a non-JSON content type or `Sec-Fetch-Site: cross-site` gets 403 on every session and admin write, before authentication.
17. Create calls GoTrue with `email_confirm: true` and `app_metadata.display_name`, then `admin_register_account`; a duplicate gives 409; a 65-unit name gives 400 before any GoTrue call. The temporary password matches the alphabet and length, and appears in no log, audit row or later response.
18. Deactivate runs the database change before the ban; self gives 409 `self.json`, the last active admin gives 409 `last-admin.json`; afterwards the target's next academy request gets 401 and the target's refresh gets 401. Reactivate lifts the ban; the old session stays dead.
19. Reset ends the target's sessions, sets the flag and the 7-day expiry, then sets the password at GoTrue; self gives 409.
20. fe: the list shows status as text, searches and pages through the URL, and a direct visit to `/gestao/pessoas` by a non-admin renders the not-found page and sends no `/admin` request. The temporary password is gone from the DOM, the query client and the mutation cache once its panel closes.

RBAC and audit

21. **Last admin.** Removing `admin` from, or deactivating, the last active admin fails in the domain and again in the database: a pgTAP test calls the function directly while it is the last admin, and two concurrent removals of the last two admins leave one.
22. **Hold rule.** Adding or removing a role the actor does not hold, on a person or on a live, gives 403 `role-not-held.json`; only an active admin can grant or remove `admin` (pgTAP, calling the function with a non-admin actor). A role's creator receives it in the same transaction.
23. `admin` cannot be renamed or deleted (409, and the trigger refuses it in pgTAP); names are unique regardless of case; deleting a role that is the only role of a live gives 409 `role-guards-live.json`.
24. **Rule.** `canAccessLiveClass` truth table: no roles, one shared role, two roles with one held, none held, admin alone on a restricted class.
25. **Direct links (ACESSO-05, ACESSO-07).** A restricted class is absent from the list for a non-holder and present for a holder; its join answers a body and headers identical to an unknown id's for a non-holder, and holders join. After the merge with `fe/live-zoom`, opening the live page's URL of such a class shows the same state as an unknown id.
26. A role granted or removed changes the very next list request, with no new token.
27. **Audit.** Each admin write produces exactly one audit row with its action and target, and a refused write produces none. As `service_role`, `update` and `delete` on `access_audit_log` fail with a privilege error and `truncate` fails; as `postgres`, `update` and `delete` fail through the triggers (pgTAP). `service_role` cannot insert into `roles`, `user_roles`, `live_class_roles`, `account_status` or `app_sessions` directly. A Jest test pins each migration's grant and revoke lines.
28. `grant-first-admin.sql` run twice on the same account leaves one `user_roles` row and two audit rows; on an unknown e-mail it raises.

Protections and build

29. Every be response carries E1's headers (`/health`, a 404 and the terminal 503 included), and no response carries `Access-Control-Allow-Origin`. Rate-limit thresholds give 429 with a positive whole `Retry-After`. `/admin` and `/session` log lines hold no query string.
30. `npm run test:dist`, run by `check` after the build, audits `dist/` and `room/dist/`: no inline script, inline style, event-handler attribute or `javascript:` URL in the HTML; every script and stylesheet same-origin; no `data:` font; no `eval(` or `new Function(` in app chunks; no `sb_secret_`, `sb_publishable_` or JWT-shaped string. A config test proves `preview.headers` equals `securityHeaders(…)` for the app and `roomCsp(…)` for the room.
31. In the validation round, on `npm run preview` with the be behind the proxy, the browser console shows no Content Security Policy message through sign-in, the academy, the live room, the three «Gestão» screens and «Sair».
32. The project checks are green on the files touched: `npm run pipeline` in og-lab-be without its push step, `npm run check` in og-lab-fe; hygiene limits respected; WCAG 2.2 AA of the decision log for the new screens (labels, `fieldset` and legend, focus to each h1, dialogs' focus, reflow at 320 px, state never by colour alone).

## Release gate (open; nothing goes to production before it)

The login spec's gate stands, plus: own backup (scheduled `pg_dump`) or Pro before real data; custom SMTP before any flow sends mail (this batch sends none); the stack and hosting question to the repository owner; IP Address Forwarding and the `sb_secret_…` key on the hosted project, checked like P5; `minimum_password_length = 15`, refresh rotation on with a 10 s reuse interval, `jwt_expiry = 3600`, signup off, secure email change on; the first admin granted; `APP_ORIGIN`, `trust proxy`, HSTS and TLS, the headers of E1 and E4 served by hosting, CORS only if origins differ, Q7.

## Dependencies

On the repository owner (Giovany), through the Tech Lead:

- G1. He accepts `account_status`, `app_sessions`, `roles`, `user_roles`, `live_class_roles`, `access_audit_log` and the functions beside the `public.users` table of his `feat/server-logging-dev-watch` branch. Ours reference `auth.users`; his table keeps its own password hash and `/auth/login`, a second identity store that only the stack question can settle. Our routes avoid his paths (`/auth/*`, `/users/*`).
- G2. `createUser` with signup closed on the hosted project (P1 proves it locally only).
- G3. IP Address Forwarding and a secret key on the hosted project.
- G4. Who runs `grant-first-admin.sql`, and against which project and account.

On OG LAB, through the owner: §10 questions 1 to 6; whether «níveis» (§3 item 9) means ordered levels or the loose roles of this cut; ACESSO-04 (view versus access: this cut hides what cannot be accessed) and ACESSO-06 (an open live continues); the channel for handing over temporary passwords; retention of `access_audit_log` and `app_sessions` under the LGPD, and who answers for them.

## Branches and integration

- fe: `fe/auth-layer` from 0876de5. `fe/live-zoom` 71d9ffd branched from 5615f43 and is not integrated; its merge conflicts with this batch in `authConfig.ts`, `browser.ts`, `docs/decisions.md`, `docs/design-system.md` and `README.md`, and also in `http.ts`, `vite.config.ts`, `config/publicEnv.ts` and its test, `main.tsx`, `devHandlers.ts`, `academyHandlers.ts`, `LoginForm.tsx`, `LoginPage.test.tsx`, `renderRoute.tsx`, `routes.tsx`, `App.tsx`, `package.json` and the lockfile. The CSP of the room, the live page's direct-link test and the `live/v1` README change need that merge (see Q1).
- be: `feat/auth-layer` from `feat/live-zoom` 21ada96. Contract copies are byte-identical (`cmp`).
- Order: this spec and its review; contracts committed in the fe; P1 to P7; then the be and the fe in parallel against the fixtures; `dev:be` end to end; the validation round.
- `docs/decisions.md` is written by the Tech Lead at the batch close, never by the implementers.

## Decision log entries for the batch close (dated 2026-11-30 unless noted)

1. «Supabase Auth on the Free plan; release gate items» (owner, item 1).
2. «A session that survives a reload, through the be» (owner, item 2): supersedes «The session lives only in memory» as to the refresh token, and amends «A lost session returns to the same page» (a reload now restores).
3. «No Supabase SDK or value in the app» (Tech Lead, following item 2): supersedes «@supabase/auth-js alone, at an exact version», «One GoTrueClient per session», the auth options of «Supabase Auth», and the Supabase pair of «Two public VITE_ variables»; the dev source of the local login spec gives way to `dev:be`.
4. «Staff panel, temporary passwords, 15-character minimum» (owner, item 3): amends «Login page text and layout» («There is no password reset»: the team resets now; the help text stays).
5. «Roles and the live-class rule» (owner, item 4): amends line 110 of «Slice 2 is login and session».
6. «Protections and the versioned CSP» (owner, item 5).
7. The answers to the open questions below, when they come.

## Open questions (for the Tech Lead)

- **Q1. Integration order.** Options: (a) integrate `fe/live-zoom` into `feat/academia-og` and merge that into `fe/auth-layer` before the fe implementation starts (Recommended: one resolution, done before the code moves, and the room CSP and direct-link test become possible); (b) implement on 0876de5 and resolve the conflicts at the batch close.
- **Q2. Minimum password length.** (a) 15 (Recommended: NIST SP 800-63B rev. 4 for single-factor passwords, ASVS 5.0's recommendation); (b) 12, easier for non-technical people, below that guidance.
- **Q3. Hold rule for admins.** (a) Literal: an admin touches only roles they hold, and creating a role grants it to its creator (Recommended: the judge's condition as written; the cost is that staff then see those classes); (b) an admin counts as holding every role, so the rule bites only when non-admin managers exist.
- **Q4. Proof that the build runs under the CSP.** (a) The static audit of criterion 30 plus the console check of criterion 31 (Recommended: a CSP miss breaks a feature closed rather than opening a hole, and the round catches it); (b) Playwright with a headless browser in `check`, a new devDependency and a browser download.
- **Q5. Accounts without an `account_status` row.** (a) No access until the panel activates them (Recommended: fail closed; the backfill and the seed cover existing accounts); (b) a trigger on `auth.users` activates every new account, so accounts made in the dashboard work at once.
- **Q6. Sign-in of a deactivated account.** (a) The same «E-mail ou senha incorretos.» (Recommended: no enumeration, and the help text already says to talk to the team); (b) after a correct password, «Sua conta está desativada. Fale com a equipe OGLAB.».
- **Q7. The staff area's name.** (a) «Gestão» at `/gestao` (Recommended: plain pt-BR, and it never collides with the be's `/admin`); (b) «Equipe» at `/equipe`. A question of taste, for the owner's validation round.
