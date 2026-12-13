# Recorded courses (v1)

- Date: 2026-12-12. Status: screens approved by the owner on the clickable prototype (2026-12-12); in development, local only.
- Sources: the owner's request and answers of 2026-12-12, requirements v0.9 (CUR-01 to CUR-07, AULA-01 to AULA-07, ACESSO-01 to ACESSO-07) and mockups `02-detalhe-curso.png` and `03-aula-gravada.png`, redrawn in the mosaic look ([design-system.md](../design-system.md), «Mosaic»).
- Reviewed before the code on 2026-12-12 (security and contract): no Blocker, 5 High and 6 Medium, all answered in this text.
- Live classes stay as they are ([live-class-zoom.md](live-class-zoom.md)); this page only places their list on the Academia OG.

## What a course is

A title, a short description, an optional cover photo and an ordered list of lessons. A lesson is a title and one video kept in Google Drive. A course is a **draft** until an admin publishes it; members see published courses only. A published course has at least one lesson.

## Settled with the owner (2026-12-12)

1. **Each lesson is registered by hand with its own Drive link.** This replaces the catalogue read from Drive folders ([decisions.md](../decisions.md), 2026-11-26, «Academy data contract v1»).
2. **Only admins manage courses.** The role Mestre no longer creates content in the Academia OG (it did since 2026-12-08).
3. **The player is ours**, in the project's look.
4. **The video is read from Drive on every viewing, as a pilot.** The owner chose it over a copy in Cloudflare R2, knowing its two risks (see «Risks of the pilot»).
5. **A lesson is completed when 90 % of it was watched, or when the member presses «Concluir aula».**
6. **Lessons open in any order.** «Continuar» points to the next one.
7. The first months hold 10 to 50 hours of video.
8. **A course may have a cover photo**, behind the course's tile.

Videos stay for signed-in people only, with no "anyone with the link" file (2026-11-26, unchanged).

## Screens

### Academia OG (`/academia`)

Mosaic. From `md`: «Cursos» on the left, one row per course with its name, number of lessons and progress in words and bar; on the right, «Continue de onde parou» (only when there is something to continue) over «Aulas ao vivo». On a phone, «Continue de onde parou» comes first.

### Course (`/academia/cursos/:courseId`)

On the left the course: back link, name, description, «4 de 8 aulas · 50%», the bar and «Começar curso», «Continuar curso» or «Rever curso». On the right the lessons in order: number, title, length and state («Concluída», «Parou em 12:30», «Não iniciada»). A row is a link.

**Cover**: the photo fills the background of the left tile (`object-fit: cover`, centred). It is decorative (`alt=""`), since the name is beside it. A layer of `plant-black` at 76 % follows the block of text at the top and the one at the bottom, and fades out between them: the text keeps at least 4.5:1 and the progress bar 3:1 even over a white photo. Without a photo the tile stays `tile-green`. On a phone the tile with a cover is at least 440 px tall, so the photo is seen.

### Lesson (`/academia/cursos/:courseId/aulas/:lessonId`)

The player and, under it, the lesson's number and title, «Concluir aula» (or «Concluída», which undoes it), «Aula anterior» and «Próxima aula». Beside it, the course's lessons, the current one marked by its fill.

- **Player**: the browser's own `<video>` under our controls, with no library: a single MP4 file asks for nothing a library adds. Play and pause, back and forward 10 seconds, position and length, the seek bar, volume, speed (0.75 to 2×) and full screen. Space or K, arrows, M and F on the keyboard, only while the player holds focus.
- **Resuming**: the lesson opens where the member stopped, paused. Nothing plays or downloads by itself, and the next lesson never starts alone: the end of a video only shows «Próxima aula».
- **90 %** counts the seconds actually played, at any speed. Jumping ahead does not count.
- **Unavailable video** (AULA-07): the player keeps its size and says «O vídeo desta aula está indisponível agora. Tente de novo mais tarde.», with «Tentar novamente».

### Management (`/gestao/cursos`)

For admins. «Gestão» gains the tile «Cursos» (how many published, how many drafts, «Gerenciar cursos»). The screen has the courses on the left and the chosen one on the right: name and description, «Publicar curso» or «Voltar para rascunho», «Editar curso», «Excluir curso», and its lessons, each with «Subir», «Descer», «Editar» and «Excluir».

- **Course dialog**: «Nome do curso», «Descrição curta» and «Foto de capa (opcional)», with a preview, «Escolher foto» or «Trocar foto», and «Remover foto». JPEG, PNG or WebP, up to 5 MB; the refusals say which of the two failed.
- **Lesson dialog**: «Título da aula», «Link do Google Drive» and «Verificar link», which shows the file's name and length. It always says with which address to share the file in Drive, as «Leitor», with «Copiar». A lesson is saved only with a link that was checked. What a check refuses:
  - the link is not a Drive file's;
  - the file is not shared with OG Lab;
  - the file is not an MP4 with H.264 and AAC, which every browser plays, or Drive does not know its length yet («Tente de novo em alguns minutos»);
  - the file is open to anyone who has the link: the message asks to change it to «Restrito». Drive may hide this from a «Leitor», so the dialog also asks for «Restrito» in words;
  - Google did not answer.
- Reordering uses buttons, not dragging, so it works by keyboard and touch.
- Deleting a course or a lesson asks first and says that members' progress in it is lost. The last lesson of a published course is not deleted: the course goes back to draft first.

## Who may do what

- **Members**: every member route authenticates, refuses a pending password change and asks `access_decide(user, 'academia', 'view')`, as Diários does; a refusal is `forbidden.json`. A draft, deleted or unknown course or lesson is the same `not-found.json` on every member route, for admins too.
- **Management** uses the admin gate (`access_require_admin`), never the catalogue's `create-content`. A migration removes Mestre's `academia/create-content` rule, and `contracts/access/v1/` follows.

## Progress

- The app sends the position and the stretches played since its last report: every 15 seconds while playing, on pause, at the end and on leaving.
- The server clamps them to the lesson's stored length, merges them with the member's under a row lock, keeps at most 200 stretches, and accepts no more new seconds than twice the time since the last report plus 30 (2× is the fastest speed). It decides the 90 %.
- It keeps how a lesson was completed: `watched` or `manual`. A manual completion becomes `watched` when the 90 % comes later; the contrary never happens. The distinction lets a future reward count only what was watched, and is in no answer.
- Once `watched`, the stretches are deleted: only the milestone and the position stay (privacy, «milestones only»).
- Undoing a completion clears the stretches too, so the lesson starts over.
- A new link keeps everyone's progress, cut to the new length. A lesson added to a completed course lowers its percentage: it is no longer complete.
- Opening a lesson records one view of kind `lesson` in `content_views`.

## Serving the video

```
<video> ──▶ /academy/lessons/<id>/video ──▶ og-lab-be ──▶ Drive files.get?alt=media (one piece)
```

- **The browser never sees Drive**: no link, file id or Google address in any answer to a member.
- **Playback cookie.** A `<video>` cannot send the access token, so the app first asks `POST /academy/lessons/{id}/playback`, which runs every check and sets a cookie: `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/academy/lessons`, four hours, signed with its own key over the environment, the account, the session and the expiry. The address holds only the lesson's id, so a copied address opens nothing for anyone else. Only the video route accepts the cookie, and the video route accepts nothing else.
- **Every piece is checked**: the signature, the open session and active account (`access_context`), the pending password, the access decision and that the course is published. Closing the session stops the video at the next piece.
- **Every piece is short**: an answer is a 206 with at most 2 MiB (to be confirmed by the measurement below), whatever range the browser asked for. Only `Content-Type: video/mp4`, `Content-Length`, `Content-Range`, `Accept-Ranges` and our own security headers go out, never Drive's. The deadline covers the headers; a browser that leaves aborts the Drive request.
- **When a piece fails**, the player asks for playback once more and goes on from the same second; a second failure shows the unavailable message.
- **Only the file id is stored**, taken from the pasted link by a strict parser. The server calls a fixed Google host, follows no redirect and never fetches an address a person typed. Shared drives are supported; a shortcut is refused.
- **The Google credential** is a service account with the read-only Drive scope, its key a secret of og-lab-be alone. The token address is fixed in code, the key's own `token_uri` is ignored. The access token is kept in memory until it expires (recorded as a decision), never as a pending promise. It reads only what was shared with it.
- **Per environment.** The Drive key and the cookie key are variables of each environment, different in each. Without them the playback and check routes answer 503 and the management screen says that videos are not set up. **The pilot sets the beta ones only.**
- **The source is a port** (`LessonVideoSource`), with Drive as its first implementation: moving to R2 changes neither a screen nor the contract.
- Never logged: the cookie, the file id and the pasted link. A quota refusal by Google is a 503 with its own error class, so «Dados» counts it. A request the browser cut is recorded too.

### Risks of the pilot

| Risk | What the member sees | What we do |
|---|---|---|
| Google blocks a file seen too often, for about a day; the limit is not published | The unavailable message | Count these refusals in «Dados»; repeated ones are the signal to move to R2 |
| Cloudflare may limit a site that serves video from outside its paid services | The whole site could suffer, production included: both environments share one account | Nothing is cached; **ask Cloudflare before turning the beta on**. Going to production with this source needs the owner's word again |
| The free plan allows 10 ms of CPU per request and 100 000 requests a day, shared by beta and production; a piece costs two requests | Video stops, and so may the rest | Measure with one real file first, locally and then on beta: CPU per piece, requests per lesson, in Chrome, Firefox and Safari |

## The cover

This is the first image OG Lab receives from a person ([decisions.md](../decisions.md), 2026-12-09: «photos come once storage strips metadata in og-lab-be»).

- **The browser prepares it**: it draws the photo upright at most 1200 × 1600 and encodes it again as a JPEG of at most 400 KB. This makes the upload small; it is not what protects the person.
- **The server cleans it**: it accepts only a JPEG, by its bytes, at most 400 KB and 1600 px a side by its header, rewrites the file keeping only the segments that draw the picture and drops every other one (EXIF with GPS, XMP, ICC, thumbnails, comments) and whatever follows the end of the image. A file it cannot read to the end is refused, never stored as it came.
- **It lives in the database**, in a table of its own, so it is replaced and deleted with its course in one transaction, with no second service to keep in step. It travels as Base64 inside JSON, under the same guards as every other write, and the app shows it from a `data:` address, which the Content-Security-Policy already allows.
- Members read it with their token, like any answer, and only for a published course.

## Data (og-lab-be, additive migrations)

`academy_courses` (title, description, status, timestamps), `academy_course_covers` (course, version, bytes), `academy_lessons` (course, position, title, Drive file id, file name, length in seconds) and `academy_lesson_progress` (account and lesson, position, stretches, completion and its kind, last report). Row level security on, every grant revoked, reads and writes only through `SECURITY DEFINER` functions; progress goes with its account, lesson or course (`on delete cascade`). Every management write adds an access audit entry with a new action. Course writes take the course's row lock, so publishing, deleting and reordering never cross.

## Contract

`contracts/academy/v1/`, amended in place ([README](../../contracts/academy/v1/README.md) has the bodies, limits and errors).

| Route | For |
|---|---|
| `GET /academy/courses` | The published courses with the member's progress, and what to continue |
| `GET /academy/courses/{id}` | The course, its lessons and the member's progress in each |
| `GET /academy/courses/{id}/cover` | The cover photo |
| `POST /academy/lessons/{id}/playback` | The playback cookie and the video's address |
| `GET /academy/lessons/{id}/video` | One piece of the video |
| `PUT /academy/lessons/{id}/progress` | Position and stretches played |
| `PUT /academy/lessons/{id}/completion` | «Concluir aula» and undoing it |
| `GET`, `POST /admin/courses`; `PATCH`, `DELETE /admin/courses/{id}` | Courses, the cover included |
| `GET /admin/courses/{id}/cover` | The cover of any course, drafts too |
| `PUT /admin/courses/{id}/status` | Publishing, and back to draft |
| `POST /admin/courses/{id}/lessons`; `PATCH`, `DELETE /admin/lessons/{id}`; `PUT /admin/courses/{id}/lesson-order` | Lessons and their order |
| `POST /admin/lesson-videos/check` | Checks a pasted Drive link |

## Out of v1

Exams, certificates, extra material, filters and search, comments, downloads, captions, and automatic quality by connection (Drive holds one file per lesson). Captions are the first to add: without them the lessons do not serve deaf members (WCAG 1.2.2).

## Open

1. Which Google account owns the files and creates the service account.
2. Whether `view` on the Academia OG stays open to every member on the basic plan (today's rule, kept meanwhile) or a course may ask for a level or plan.
3. Cloudflare's answer about the pilot.

## Pipeline

| # | Stage | Repository | Skill | Result |
|---|---|---|---|---|
| 1 | Spec, prototype and their review | fe | `product-specialist`, `code-reviewer` | Done 2026-12-12 |
| 2 | Player | fe | `react-specialist` | Done 2026-12-12: 33 tests |
| 3 | Contract: fixtures, README, validators, mocks | fe | `oglab-contract-change` | Done 2026-12-12 |
| 4 | Member screens: Academia, course, lesson | fe | `react-specialist`, `oglab-ui` | Done 2026-12-12; routed and in the menu |
| 5 | Management screens | fe | `react-specialist`, `oglab-ui` | Done 2026-12-12: 109 test files, 1640 tests; `test:layout` still to run (needs Chrome) |
| 6 | Database | be, `be-academia-courses` | `oglab-db-migration` | Done 2026-12-12: `4392d2b`. `supabase test db` on the owner's stack: 540 of 544; the 4 failures are in two files this branch does not touch and match local rows of earlier work, still to confirm on a clean database (CI) |
| 7 | Services and routes, Drive client, cookie, cover | be | none | Done 2026-12-12: `f081cf0` to `8b57999`; 98 suites, 2556 tests, 100 % coverage |
| 8 | Local run of both sides; one real file | both | `run` | Done 2026-12-12 by HTTP, through the app's proxy, with a stand-in for Google serving the owner's own MP4s: create, cover, lessons by link, order, publish, play (the bytes equal the original), progress, completion, delete. In a local `workerd` a piece took about 11 ms of CPU; `4545bce` and `b6c777e` (blocks of 256 KiB) took it to about 5.5 ms. Both Worker dry runs pass. Not tried: Google's real answers, and the player in a browser |
| 9 | One review of both diffs, with the UI and accessibility audits; fixes; full gates | both | `code-reviewer`, `/code-review`, `ui-ux-specialist`, `accessibility-specialist` | Done 2026-12-12, over fe `626b31a..ce3af59` and be `ee79222..311d60f`; see «Review» below |
| 10 | The owner's validation on the local stack | | | |

### Review (2026-12-12)

`code-reviewer`: no Blocker, no High, 4 Medium, 12 Low. `/code-review`: 15 findings in og-lab-fe, 5 in og-lab-be. All fixed after their failing tests (13 in og-lab-be; 9 and 8 in og-lab-fe), and read by no reviewer afterwards, except for what is listed here.

- **Fixed in og-lab-be** (`41dbe42` to `bf4c34d`): a video that stalls or is cut midway ends and is recorded as 502; a reader who leaves is no failure; HEAD is 405; a cover's body is read only for an admitted admin; H.264 profiles no browser plays are refused; 90 pieces a minute and 2,400 an hour; a report waits for an edit or a removal of its lesson.
- **Fixed in og-lab-fe** (`b648076` to `682bd3a`): A1, A2, A3 and U1 below; sound and speed kept after «Tentar novamente»; the picture in full screen on a phone; the last report of a tab that closes; a late report that undid «Concluir aula»; a course saved without the photo still being prepared; the cover that never loaded; the second check of a link; the limit of 200 lessons; the course's text in a low window; a malformed address; «Continuar curso» at the lesson the Academia OG names; transparent photos.
- **Not fixed**: the order of some commits of stages 6 and 7, which brought test and code together. The 30 seconds of tolerance renew at each report, which only misleads the member's own progress.
- **Answered by the owner** (2026-12-12): the Academia OG, live class included, appears only in beta for now; in production it stays «Em breve» (`src/app/academiaRelease.ts`).
- **Gates**: og-lab-be `npm run pipeline`, 98 suites, 2569 tests, 100 % coverage; both Worker dry runs; `supabase test db`, 544 tests with the same 4 failures of stage 6. og-lab-fe `npm run check`: 1656 and 246 tests. The whole flow of stage 8 again by HTTP, all right. The check of the codec accepted the 216 real MP4s at hand. The race between a report and a removal was tried by hand with two connections; no pgTAP test covers it, since it needs committed rows.
- **Not run**: `test:layout` (no Chrome on this Linux), the Docker build, the `jq` filter of `deploy-cloudflare.yml`, Google's real answers, and any screen in a browser.

### Interface and accessibility audit (2026-12-12, by reading the code; no screen was seen rendered)

| # | Severity | Where | Finding | Fix |
|---|---|---|---|---|
| A1 | High, WCAG 4.1.3 AA | `LessonPlayer.tsx`, the end of the video | «Fim da aula» shows over the picture and is never announced | Say it in the player's `role="status"` |
| A2 | High, WCAG 4.1.2 A | `LessonPlayer.tsx`, «Tela cheia» | The button keeps its name in full screen, where it leaves it | «Sair da tela cheia» while in full screen |
| A3 | Medium, WCAG 2.4.3 A to confirm in a browser | `LessonPlayer.tsx`, `unavailable` | The controls turn `invisible`; one that had the focus loses it to the page | Move the focus to the player when it was inside |
| U1 | Medium | `TileBackLink`, `TileMessage`, in `features/academia` | Gestão uses them too: shared parts belong in `src/components/` | Move them |
| A4 | Known, WCAG 1.2.2 A | The lessons | No captions in v1, as «Out of v1» says | Owner's decision, first to add |

Pitfalls for the next stages: a Content-Security-Policy failure shows only in the built app, not in `npm run dev`; the course admin routes are mounted before `createAdminRouter`; new secrets also go in og-lab-be's `deploy-cloudflare.yml`; `/academy` has no write guard yet and its new writes need one.
