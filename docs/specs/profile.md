# Profile (v1)

- Date: 2026-12-09. Status: built in the app against the mocks (`src/features/perfil/`, at `/perfil`); og-lab-be implements `contracts/profile/v1/` in parallel.
- Sources: the owner's decisions of 2026-12-09 ([decisions.md](../decisions.md)) and the final screens plan ([canvas](https://claude.ai/artifact/Cjp4NPHV7xp6LK3pbGQVyN), boards `V2Perfil`, `V2PerfilErro`, `V2PerfilCelular`).
- Contract: [`contracts/profile/v1/`](../../contracts/profile/v1/README.md).

## Where it opens

A round avatar with the member's initials sits at the top right of every signed-in page (44 px, `aria-label="Perfil"`), and opens the profile at `/perfil`; on the profile page it is marked current. The profile is a `signed-in` page: every signed-in account opens it.

## What it holds

Four tiles: the three of the canvas and «Foto» (owner, 2026-12-22):

1. **Nome e apelido**, with one «Salvar».
   - **Nome**, labelled «só membros veem»: the display name that members and «Gestão» see today. 1 to 64 characters (UTF-16 code units, Zoom's limit, as in admin v1; owner, 2026-12-10). An account without a name reads `""` from `GET /profile` and is asked for it in the first sign-in's dialog ([home.md](home.md#first-sign-in-the-nickname)). The member edits it here, and admins keep «Renomear» in «Gestão» (owner, 2026-12-10).
   - **`@apelido`**: the same unique nickname as in Diários ([diaries.md](diaries.md#the-nickname-apelido)), with a visible warning right under it: «Seu @apelido é público. Ele aparece para todos os membros, nos seus diários, nas discussões e nas aulas ao vivo. Não use seu nome real nem dados que identifiquem você.» **Every member must have one**: a member who has none is asked for it on Início at the first sign-in, in a required dialog with the same public warning, which offers no other way on, not even «Sair» ([home.md](home.md#first-sign-in-the-nickname)). It can be changed here but never cleared. Diaries never ask for it.
2. **Pronome**: «Ela», «Ele» or «Elu», with its own «Salvar». It drives the Início greeting: «Seja bem-vinda», «Seja bem-vindo» or «Seja bem-vinde» ([home.md](home.md)). With none chosen, the greeting uses «bem-vinde». The tile previews the greeting with the member's first name.
3. **Foto**: the member's photo in a 112 px circle, or their initials while there is none, with «Escolher foto» or «Trocar foto» and «Remover». The photo shows in the account menu and in every round avatar of a person inside the app (diaries, Discussões, Comunidade, the creators' rooms, «Canais» and «Denúncias»; profile v1, reading 15), to signed-in members only, never on the public diaries. The app reduces the chosen image to 512 px and at most 1 MiB before sending it, and og-lab-be strips all its metadata before keeping it ([decisions.md](../decisions.md), «The profile photo»; profile v1, reading 13).
4. **Senha**: «Senha atual», «Nova senha» with the rule as a live checklist, «Repita a nova senha», «Trocar senha» and the link «Esqueci minha senha». This moves the voluntary password change here from its own page; the forced change at `/trocar-senha` stays where it is.

## The password rule (whole app)

Replaces the 15-character rule of 2026-11-30 ([decisions.md](../decisions.md), 2026-12-09).

- **At least 8 characters** (Unicode code points, after NFKC), **with an uppercase letter, a lowercase letter, a number and a special character** (owner, 2026-12-10). Exactly, after NFKC: an uppercase letter is `\p{Lu}`, a lowercase letter `\p{Ll}`, a number any `\p{N}`, and a special character any code point that is not a letter, a number or a space, that is, one that matches `[^\p{L}\p{N}\p{White_Space}]`. A space counts toward the length but is not a special character.
- **At most 72 UTF-8 bytes** after NFKC, unchanged (bcrypt's limit), with today's message for a password that is too long.
- The refusals that exist today stay: the blocklist of common and leaked passwords, the e-mail and its local part, the display name, «oglab» and «og lab». Pasting stays allowed.
- **It holds everywhere a person chooses a password**: the profile, the forced change (`/trocar-senha`), and setting a password from an invite or recovery link (`/definir-senha`). The app checks it as the person types (`src/features/auth/passwordRule.ts`), and og-lab-be checks it again on every route that takes a new password; the app's check is a convenience, the server's is the rule.
- Existing passwords keep working; the rule applies to the next password a person sets.
- The response shapes do not change: a refused password is still `contracts/session/v1/password.weak.json` on the session routes. The implementing pull requests update the rule's text in `contracts/session/v1/README.md` in both repositories together.
- **Supabase Auth's own password policy** (minimum length and required characters in the dashboard) is a separate step, done only with the owner's OK, and after og-lab-be enforces the rule.

## Changing the password from the profile

- Needs the current password; a wrong one answers a generic «Senha atual incorreta.» and counts toward the sign-in rate limit.
- On success, every other session of the account ends and this one stays; the form clears and shows «Senha trocada.».
- Errors (`V2PerfilErro`) show in the tile, next to the field they concern, with focus moved there.
- **A server refusal that names no field** (`invalid-input.json`, which the contract keeps as it is): the app checks every field before sending, so when og-lab-be still refuses, the tile shows one general message, «Não foi possível salvar. Confira os campos.» (owner, 2026-12-10).

## Leaving the activity metrics

Added 2026-12-22 (owner: carry out the LGPD plan; LGPD art. 18, § 2). Contract: `GET` and `PUT /profile/privacy`, reading 12.

- In the «Senha» tile, above «Baixar meus dados», a checkbox «Contar minha atividade nas métricas do OG Lab», with the hint «Os dias em que você abre o app e o que você vê entram nos números da comunidade, sem o seu nome. Desmarque para sair: o que já foi contado é apagado.». Checked until the person says no.
- It loads on its own (`GET /profile/privacy`); until then the row shows its label and hint with a bar for the box, and if the load fails, «Não foi possível carregar esta opção agora. Tente de novo em instantes.» with no box.
- A change saves at once (`PUT /profile/privacy`); the box shows the new state while saving, and a second change meanwhile is ignored. Then, in a line whose room is always kept: «Pronto. Sua atividade não é mais contada, e o que já tinha sido contado foi apagado.» or «Pronto. Sua atividade volta a ser contada a partir de agora.»; a failure puts the box back and uses the profile's general messages.
- Nothing else changes for the person: access, XP and level never depend on these numbers.

## Downloading one's own data

Added 2026-12-22 (owner: carry out the LGPD plan; LGPD art. 18, II and V). Contract: `GET /profile/export`, reading 11.

- In the «Senha» tile, between the activity metrics and «Excluir minha conta»: «Quer uma cópia de tudo o que o OG Lab guarda sobre você, suas fotos incluídas? Baixe em um arquivo .zip.» and the button «Baixar meus dados».
- The button asks og-lab-be for the export, then reads each of the account's own images it lists that is attached, or pending before it expires (`GET /media/images/{id}`, media v1 reading 9, one at a time; one that answers 404 meanwhile is left out, any other failure fails the export), and saves one `oglab-meus-dados-AAAA-MM-DD.zip` (the local day) with the export pretty-printed as `dados.json` and each image as `imagens/<id>.<jpg|png|webp>`, files stored as they came (`src/lib/zip.ts`, no dependency), through a temporary link that is released at once; nothing of it stays in the page or in the query cache. While it is being prepared the button reads «Preparando…» and a second press does nothing.
- Below, in a line whose room is always kept: «Pronto. O arquivo com os seus dados e as suas fotos foi baixado.», or after 5 exports in an hour «Você já baixou seus dados várias vezes na última hora. Tente de novo mais tarde.», or for any other failure «Não foi possível preparar os seus dados agora. Tente de novo em instantes.».
- The file holds the account's own data and everything it wrote, never another person's (reading 11). The photos come as files too, since 2026-12-22.

## Deleting the account

Added 2026-12-22 (owner: «tem que deixar fácil a opção de apagar a própria conta e todos os dados»; LGPD art. 18, VI). Contract: `POST /profile/erasure`, reading 10.

- Under the password form, in the «Senha» tile: «Quer sair do OG Lab de vez? Você pode apagar sua conta e tudo o que escreveu.» and the button «Excluir minha conta».
- The button opens «Excluir minha conta»: what goes (diaries, messages, discussions, rooms, photos, nickname and history), that it happens in 7 days and cannot be undone after, that every device signs out now, and that signing in again before then cancels it. One field, «Sua senha», and «Excluir conta» / «Cancelar».
- A missing password says «Digite sua senha.» before any request; a wrong one «Senha incorreta.» next to the field, and it counts toward the sign-in limits. An admin account reads «Uma conta de admin não pode ser excluída. Peça a outra pessoa admin para tirar o seu cargo antes.». Other failures use the profile's general messages.
- Once asked, the dialog becomes «Pedido de exclusão recebido», with the date in São Paulo time and the way back, and its one button, «Sair», signs out. The server has already ended every session, so nothing else of the account opens.
- A banned account is erased the same way 7 days after the ban, unless an admin revisits it (og-lab-be).

## Not in v1

E-mail change, 2FA (approved for admins, a separate piece of work).

## Settled with the owner

- 2026-12-10: «Nome» stays editable by the member here, and «Gestão» keeps «Renomear» ([decisions.md](../decisions.md)).
