# Recorded courses (v1)

- Date: 2026-12-12. Status: draft, the screens await the owner's approval on the prototype; nothing is built.
- Sources: the owner's request and answers of 2026-12-12, requirements v0.9 (CUR-01 to CUR-07, AULA-01 to AULA-07, ACESSO-01 to ACESSO-07) and mockups `02-detalhe-curso.png` and `03-aula-gravada.png`, redrawn in the mosaic look ([design-system.md](../design-system.md), «Mosaic»).
- Live classes stay as they are ([live-class-zoom.md](live-class-zoom.md)); this page only places their list on the Academia OG.

## What a course is

A name, a short description and an ordered list of lessons. A lesson is a title and one video kept in Google Drive. A course is a **draft** until an admin publishes it; members see published courses only. A published course has at least one lesson.

## Settled with the owner (2026-12-12)

1. **Each lesson is registered by hand with its own Drive link.** This replaces the catalogue read from Drive folders ([decisions.md](../decisions.md), 2026-11-26, «Academy data contract v1»).
2. **Only admins manage courses.** The role Mestre no longer creates content in the Academia OG (it did since 2026-12-08).
3. **The player is ours**, in the project's look.
4. **The video is read from Drive on every viewing, as a pilot.** The owner chose it over a copy in Cloudflare R2, knowing its two risks (see «Risks of the pilot»).
5. **A lesson is completed when 90 % of it was watched, or when the member presses «Concluir aula».**
6. **Lessons open in any order.** «Continuar» points to the next one.
7. The first months hold 10 to 50 hours of video.

Videos stay for signed-in people only, with no "anyone with the link" file (2026-11-26, unchanged).

## Screens

### Academia OG (`/academia`)

Mosaic. From `md`: «Cursos» on the left, one row per course with its name, number of lessons and progress in words and bar; on the right, «Continue de onde parou» (the last lesson opened, only when there is one) over «Aulas ao vivo». On a phone, «Continue de onde parou» comes first.

### Course (`/academia/cursos/:courseId`)

On the left the course: back link, name, description, «4 de 8 aulas · 50%», the bar and «Começar curso», «Continuar curso» or «Rever curso». On the right the lessons in order: number, title, length and state («Concluída», «Parou em 12:30», «Não iniciada»). A row is a link.

**Cover** (owner, 2026-12-12): a course may have a photo, which fills the background of the left tile (`object-fit: cover`, centred). It is decorative (`alt=""`), since the name is beside it. A layer of `plant-black` at 76 % follows the block of text at the top and the one at the bottom, and fades out between them: the text keeps at least 4.5:1 and the progress bar 3:1 even over a white photo. Without a photo the tile stays `tile-green`. On a phone the tile with a cover is at least 440 px tall, so the photo is seen.

### Lesson (`/academia/cursos/:courseId/aulas/:lessonId`)

The player and, under it, the lesson's number and title, «Concluir aula» (or «Concluída», which undoes it), «Aula anterior» and «Próxima aula». Beside it, the course's lessons, the current one marked by its fill.

- **Player**: [Video.js 10](https://videojs.org/) (`@videojs/react`) with no skin of its own: our controls over its primitives. Play and pause, back and forward 10 seconds, position and length, the seek bar, volume, speed (0.75 to 2×) and full screen. Space or K, arrows, M and F on the keyboard, only while the player holds focus.
- **Resuming**: the lesson opens where the member stopped, paused. Nothing plays by itself, and the next lesson never starts alone: the end of a video only shows «Próxima aula».
- **90 %** counts the seconds actually played, at any speed. Jumping ahead does not count.
- **Unavailable video** (AULA-07): the player's room keeps its size and says «O vídeo desta aula está indisponível agora. Tente de novo mais tarde.», with «Tentar novamente».

### Management (`/gestao/cursos`)

For admins. «Gestão» gains the tile «Cursos» (how many published, how many drafts, «Gerenciar»). The screen has the courses on the left and the chosen one on the right: name and description, «Publicar» or «Voltar para rascunho», and its lessons, each with «Subir», «Descer», «Editar» and «Excluir».

- **Course dialog**: «Nome do curso», «Descrição curta» and «Foto de capa (opcional)», with a preview, «Escolher foto» or «Trocar foto», and «Remover foto». JPEG, PNG or WebP, up to 5 MB; the refusals say which of the two failed.
- **Lesson dialog**: «Título», «Link do Google Drive» and «Verificar link», which shows the file's name and length. A lesson is saved only with a link that was checked. The answers of a check:
  - the file is not shared with OG Lab: the message shows the service account's address, with «Copiar», and how to share with it as «Leitor»;
  - the file is not a video, or not an MP4 (H.264 and AAC), which every browser plays;
  - the file is shared with anyone who has the link: accepted with a warning, since it can be passed on outside OG Lab;
  - Google did not answer.
- Reordering uses buttons, not dragging, so it works by keyboard and touch.
- Deleting a course or a lesson asks first and says that members' progress in it is lost.
- Changing a lesson's link restarts nobody's progress.

## Serving the video

```
<video> ──▶ /academy/playback/<ticket> ──▶ og-lab-be ──▶ Drive files.get?alt=media (Range kept)
```

- **The browser never sees Drive**: no link, file id or Google address in any answer to a member.
- **Ticket.** A `<video>` cannot send the access token, so the app first asks `POST /academy/lessons/{id}/playback`, which runs every access check and answers a signed address that expires and names the account and the lesson. Each request for a piece of video checks the signature and that the session is still open.
- **Only the file id is stored**, taken from the pasted link by a strict parser. The server never fetches an address a person typed.
- **The Google credential** is a service account with read-only Drive scope, its key a secret of og-lab-be alone. It reads only what was shared with it.
- **The source is a port** (`LessonVideoSource`), with Drive as its first implementation: moving to R2 changes neither a screen nor the contract.
- Never logged: the ticket, the file id and the pasted link.

### Risks of the pilot

| Risk | What the member sees | What we do |
|---|---|---|
| Google blocks a file seen too often, for about a day; the limit is not published | The unavailable message | Count these refusals in «Dados»; repeated ones are the signal to move to R2 |
| Cloudflare may limit a site that serves video from outside its paid services | The whole site could suffer | Nothing is cached; ask Cloudflare before production. **Going to production with this source needs the owner's word again** |
| The free plan allows 10 ms of CPU per request and 100 000 requests a day, shared with the whole app | Video stops, and so may the rest | Measure with a real file on beta first: how much CPU a piece of video costs and how many requests a lesson makes |

## Storing the cover

This is the first image OG Lab receives from a person, so it sets the path that photos in the diaries will follow (2026-12-09: «photos come once storage strips metadata in og-lab-be»).

- og-lab-be checks the file by its content, not by its name or declared type, limits its size and its dimensions, and **stores only the image, with every piece of metadata removed** (EXIF, GPS, XMP, ICC, comments). The browser's work is never relied on for this. The rotation an EXIF tag held is applied or kept by other means, so a phone's photo does not turn on its side.
- A file that cannot be cleaned is refused, never stored as it came.
- Covers are served by og-lab-be on the app's own origin, to signed-in people only; the storage has no public address.
- Replacing or removing a cover, or deleting its course, deletes the stored file.
- To decide when the backend is designed: where files are kept (Supabase Storage or Cloudflare R2) and how the image is cleaned inside the Worker's 10 ms of CPU.

## Contract (to be written as fixtures before any code)

| Route | For |
|---|---|
| `GET /academy/courses` | The published courses with the member's progress (exists in v1; gains `continue`) |
| `GET /academy/courses/{id}` | The course, its lessons and the member's progress in each |
| `POST /academy/lessons/{id}/playback` | The signed address of the video and when it expires |
| `PUT /academy/lessons/{id}/progress` | Position and stretches watched; the server decides the 90 % |
| `PUT /academy/lessons/{id}/completion` | «Concluir aula» and undoing it |
| `GET`, `POST /admin/courses`; `GET`, `PATCH`, `DELETE /admin/courses/{id}` | Courses, publishing included |
| `PUT`, `DELETE /admin/courses/{id}/cover`; `GET /academy/courses/{id}/cover` | The cover photo |
| `POST /admin/courses/{id}/lessons`; `PATCH`, `DELETE /admin/lessons/{id}`; `PUT /admin/courses/{id}/lesson-order` | Lessons and their order |
| `POST /admin/lesson-videos/check` | Checks a pasted Drive link |

The server keeps how a lesson was completed (`watched` or `manual`), so that a future reward can count only what was watched.

## Out of v1

Exams, certificates, extra material, filters and search, comments, downloads, captions, and automatic quality by connection (Drive holds one file per lesson). Captions are the first to add: without them the lessons do not serve deaf members (WCAG 1.2.2).

## Open

1. Which Google account owns the files and creates the service account.
2. Whether `view` on the Academia OG stays open to every member on the basic plan (today's rule) or a course may ask for a level or plan.
3. What happens to the pilot if Cloudflare answers that it is not allowed.
