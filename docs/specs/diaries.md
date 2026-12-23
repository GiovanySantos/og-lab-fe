# Grow diaries (v1)

- Date: 2026-12-09, amended 2026-12-11 and 2026-12-23. Status: built in the app against the mocks: the members' part (list, diary, feed, pin, settings, reports sent; `src/features/diarios/`, route `/diarios`), the public pages (`src/features/diarios/public/`, `/public/diaries`), «Gestão» › Denúncias (`src/features/gestao/reports/`, `/gestao/denuncias`) and Início's «Diário fixado». og-lab-be does not implement the contract yet.
- Layout: the prototypes approved by the owner on 2026-12-11 ([«Diários» prototype](https://claude.ai/artifact/5M6ZXthV6sZCbEtWvuuzJV), list B and messages C; [part 2 prototype](https://claude.ai/artifact/Q4aHVxYT81mxgQdXoRyzCA): the public pages, «Denúncias», the pinned tile) win over the canvas boards below for the layout; the canvas keeps the states and structure ([decisions.md](../decisions.md), 2026-12-11).
- Sources: the owner's decisions of 2026-12-09 ([decisions.md](../decisions.md)), the final screens plan approved by the owner on 2026-12-09 ([canvas «OG Lab — Telas: plano final de implementação»](https://claude.ai/artifact/Cjp4NPHV7xp6LK3pbGQVyN), boards `V2Lista*`, `V2Diario*`, `V2NovoDiario*`, `V2NovaEntradaCelular`, `V2Publica*` and `V2Denuncias`), which wins over the earlier [«OG Lab — Diários»](https://claude.ai/artifact/4jTfpqeJfq3pHims2C72BM) canvas wherever the two differ.
- Contract: [`contracts/diaries/v1/`](../../contracts/diaries/v1/README.md). The nickname lives in the profile ([profile.md](profile.md), [`contracts/profile/v1/`](../../contracts/profile/v1/README.md)).
- Look: the mosaic ([design-system.md](../design-system.md#mosaic)). This spec states behaviour; the canvas holds the layout of every screen and state.

## What a diary is

- A diary belongs to one member, its owner, and has a name and one or more strains («genéticas»). A diary has no description or other free text; everything else is in its feed.
- **Text only.** No photos or videos in v1: they come once og-lab-be has storage that strips every metadata before storing ([AGENTS.md](../../AGENTS.md), privacy). Amended 2026-12-23: superseded for photos, since a message may carry one image ([`contracts/diaries/v1/`](../../contracts/diaries/v1/README.md), readings chosen 19; [decision](../decisions/2026-12-23-diary-images.md)); videos stay out.
- **A continuous feed in the style of Discord.** One text box at the bottom; every member who may open the diary can write in it, the owner included. The newest messages show first at the bottom, and older ones load as the reader scrolls up. There are no "entries" separate from comments: every message is a message.
- **No notifications** of any kind in v1.
- The Discord forums of «Diário de Cultivo» (parts 1 to 3) are where the habit comes from; their history is not imported ([decisions.md](../decisions.md), 2026-12-09).

## Screens

| Screen | Canvas board | Notes |
|---|---|---|
| List | `V2Lista`, `V2ListaCelular` | Search, the filters «Todos» and «Meus diários», «Novo diário». Each item: title, `@apelido`, strains, «Só membros» (also for a public diary while public diaries are closed, 2026-12-22), last activity. |
| Diary | `V2Diario`, `V2DiarioCelular`, `V2NovaEntradaCelular` | One tile holding only the feed and the text box; the gear opens the settings modal (owner only). |
| New diary | `V2NovoDiario`, `V2NovoDiarioCelular` | Modal. |
| Settings | `V2DiarioConfig` | Modal, owner only. |
| Public diaries | `V2Publica`, `V2PublicaCelular`; part 2 prototype | The members' page minus everything else: the public list and the diary side by side from `md`, separate screens on a phone; «Diário público, somente leitura.» in place of the text box; no menu, no avatar, no «Entrar», no link out (owner, 2026-12-11; see "Public diaries"). |
| Reports | `V2Denuncias`; part 2 prototype | «Gestão» › Denúncias, admins only: the reported messages beside the message chosen; separate screens on a phone. |
| States | `V2ListaVazia`, `V2ListaBusca`, `V2ListaCarregando`, `V2ListaErro`, `V2DiarioVazio` | Empty, no search result, loading, error, a diary with no messages. |

## Creating a diary

- «Novo diário» shows only to whom `GET /access/me` allows `create-space` on `diarios` (see "Access"). It asks for the name, one or more strains and, until public diaries closed on 2026-12-22, the checkbox «Público por link». Every field can be changed later in the settings.
- Unchecked means **members only**: any signed-in member who may view Diários reads it. Checked means **public**: also readable without signing in, by its link and in the public list (see "Public diaries").
- **The form does not ask for an `@apelido`.** Every member already has one before creating a diary: it is asked on Início at the first sign-in ([home.md](home.md#first-sign-in-the-nickname)) and edited in the profile ([profile.md](profile.md)).

## The nickname (`@apelido`)

- One per account, **required for every member**, unique, chosen by the member on Início at the first sign-in and changeable later in the profile ([profile.md](profile.md)).
- 3 to 20 characters from `a-z`, `0-9`, `_` and `.`, starting with a letter or digit; stored and compared in lower case, so `@Aninha` and `@aninha` are the same. Reserved names are refused as taken (see "Reserved nicknames").
- It is the only identity a diary ever shows: authors of diaries and messages, reporters in «Denúncias» and everything public appear by `@apelido`, never by name or e-mail.
- Changing it changes it everywhere at once, past messages included; the old one becomes free for others.

### Reserved nicknames

Decided by the owner: a nickname may not suggest a staff role or official authority, in any gender form. Community names such as `breeder` or `mestre` stay allowed.

- **How it is compared**: the candidate is lower-cased, stripped of accents and stripped of `.`, `_` and `-`, then compared with the list. So `Mod.Erador`, `mod_eradora` and `suporte` are all refused.
- **Exact words**: `admin`, `adm`, `administrador`, `administradora`, `administradore`, `mod`, `moderador`, `moderadora`, `moderadore`, `moderacao`, `suporte`, `sistema`, `gestao`, `gestor`, `gestora`, `gestore`, `equipe`, `staff`, `oficial`, `oglab`, `root`, `dono`, `dona`, `done`, `fundador`, `fundadora`, `fundadore`, `coordenador`, `coordenadora`, `coordenadore`, `diretor`, `diretora`, `diretore`, `ceo`, `presidente`, `coop`, `curadoria`, `seguranca`, `contato`, `ajuda`, `bot`.
- **Prefixes**: anything that starts with `oglab`, `admin` or `suporte` (`oglab_oficial`, `admin2`, `suporte.ana`).
- **Easy to extend**: og-lab-be keeps the words and prefixes in one place (one list, no logic spread across routes), and adding an entry needs no contract change: a reserved nickname answers the same `nickname-taken` as a taken one. Nicknames already in use when an entry is added are not changed.

## Messages

- 1 to 4000 characters, plain text, line breaks kept; no Markdown, no links turned into anchors, no mentions in v1.
- **The author edits** their own message; an edited message shows «(editada)». **The author deletes** their own message: it is removed for good, with no placeholder left in the feed.
- **The diary's owner deletes anyone's message** in their diary, and **deletes the whole diary**, messages included, after a confirmation (`ConfirmDialog`, a `danger` action). **An admin may also delete a whole diary**, with the same confirmation, from the diary itself; the deletion is recorded in og-lab-be's audit log.
- Message actions are icon buttons with a tooltip and an accessible name: a flag to report («Denunciar»), a bin to delete («Apagar»), a pencil to edit («Editar»). Each shows only to whoever may use it; a member never sees «Denunciar» on their own message.
- **The open feed keeps itself up to date** (2026-12-12, [decisions.md](../decisions.md)): while the page is visible, what others post, edit or delete shows within seconds, without a reload, on the members' and the public page alike. A reader scrolled up keeps their place, with «Novas mensagens» to jump to the end, and a screen reader hears «1 nova mensagem.» / «N novas mensagens.». Contract: `GET .../changes` (readings chosen 15).
- Sending requires the `participate` action on Diários. A visitor on the public page only reads: «Diário público, somente leitura.» stands in place of the text box, with no «Entrar» (owner, 2026-12-11).

## Search and the list

- One search field matches the nickname, the title and the strains, case- and accent-insensitive, as the member types (debounced).
- «Todos» lists every diary the member may read; «Meus diários», the member's own. There is no «Fixados» filter: a member pins at most one diary.
- Ordered by last activity (the newest message, else the creation), newest first, loaded in pages as the list scrolls.

## Pinning

- **A member pins at most one diary**, their own or someone else's, with the pin button on the diary or in the list. Pins are personal and private.
- Pinning another diary replaces the current one, with a short notice («Diário fixado no seu início. "[anterior]" deixou de estar fixado.»). Unpinning leaves none.
- The pinned diary is the «Diário fixado» tile of the member's Início ([home.md](home.md)).

## The settings modal

Opened by the gear on the diary, owner only. It holds only: the name, the strains (add and remove chips; at least one), «Público por link» with the public link and «Copiar link» when public (hidden while public diaries are closed, 2026-12-22; a save keeps the diary's visibility), «Apagar diário» (red, with confirmation), «Cancelar» and «Salvar». No description, start date, message count or pin toggle. A save sends the whole set and refuses a stale write (another tab changed it since).

## Public diaries

**Closed since 2026-12-22** until the data protection impact assessment is done ([decisions.md](../decisions.md), 2026-12-22): every address under `/public/diaries` shows «Os diários públicos estão fechados» with no link and no request, the not-found page has no link, the diary form has no «Público por link» and no public link, and every diary shows «Só membros». They come back later by link only, with no list and no search. The rest of this section describes the pages as they stay in the code.

This changes the 2026-12-06 decision that a public diary is reachable only by its link ([decisions.md](../decisions.md), 2026-12-09).

- A public diary is readable without signing in at `/public/diaries/:id`, and listed with the other public diaries at `/public/diaries`. Visitors only read.
- **The page** (owner, 2026-12-11): the members' Diários page with everything else taken away. No side menu, no menu bar, no avatar or account menu, no «Entrar», and no link anywhere except between the public list and a public diary; «OG LAB» in the banner is plain text. From `md` the list (five columns) and the diary (seven) side by side, `/public/diaries` opening the list's first diary; on a phone separate screens, with «‹ Diários públicos» to go back. A row shows `@apelido · dd/mm/aaaa` (last activity), the title and the strains; the diary its title, «por @apelido · dd/mm/aaaa», the strains and the feed (day dividers dd/mm/aaaa, HH:MM on each bubble), with «Diário público, somente leitura.» in place of the text box. No report, pin, edit or delete action. The search filters the list as on the members' page.
- **Not found**: a private, unknown or malformed diary shows the same «Diário não encontrado.», so a private diary cannot be told from one that never existed. Any other address under `/public` is the not-found page, whose only link goes to the public list.
- **Apart from the members' app**: an address under `/public` loads its own app (`src/main.tsx`, `PublicApp`), in its own chunk, with no session client, no `AuthProvider` and no shell; it calls only the public `GET` routes, with no token and no cookie (`credentials: 'omit'`), and never `/access/me`, `/profile` or a member route. Every text from the API is rendered as text: no HTML, no link made from a URL.
- **Kept on record, not adopted**: the same page with an «Entrar» button in the banner and in place of the text box. The owner wants no navigation out of the public page ([decisions.md](../decisions.md), 2026-12-11).
- **The public page and the public API show only the `@apelido`**: no name, no e-mail, no account id, no flags about the reader.
- **Still no indexing.** The public routes keep `robots.txt`, the robots meta and `X-Robots-Tag`, and og-lab-be sends the header on every public response and refuses known crawler user agents ([decisions.md](../decisions.md), 2026-12-06).
- **A per-IP rate limit** on every public route, set in og-lab-be's configuration.
- Turning a diary private takes it off the public routes at once; a private or unknown diary answers the same `404` on the public API.
- **Designed for a later allow-list of keyed sites.** The owner wants, later, a list of sites and APIs authorised to read public diaries, each with its own key and limit, as a showcase. v1 builds none of it, but the public API is shaped for it: read-only `GET` routes, a public shape that carries nothing a key holder should not see, opaque cursors, and a version in the path, so a key can later add a per-key limit tier without changing a response. Until then no CORS header is sent, so no other site's browser code can read it.

## Reports and moderation

- **A report has no reason.** «Denunciar» asks for a confirmation and sends; reporting the same message twice counts once. The reporter sees «Denúncia enviada».
- **«Gestão» › «Denúncias»** (admins only, `/gestao/denuncias`) holds the reports of Diários and, from 2026-12-14, of Discussões (`contracts/diaries/v1/`, readings chosen 16) and, from 2026-12-18, of Parceiros' spaces (readings chosen 17; [partners.md](partners.md), «Reports»): on the left, the reported messages, the most recently reported first, each with its text cut at two lines, `@apelido · diário · dd/mm/aaaa HH:MM` (sent; for a discussion, `fórum › título` in place of the diary) and its number of reports; on the right, the selected message's bubble with «Diário» (or «Discussão», and «Mensagem: Abertura da discussão» for an opening message), «Autor», «Enviada em», «Primeira denúncia», «Denúncias» and «Denunciada por» (`@apelidos`), and its actions. A reported partner space is a row of its own (its newest report's text, then `nome · Parceiro · seção · dd/mm/aaaa HH:MM`) and «Parceiro denunciado» on the right, with what each member wrote and «Ignorar» and «Pausar espaço» alone, as [partners.md](partners.md) describes. With none: «Nenhuma denúncia aberta.». On a phone, the list and the message are separate screens. A toast confirms each action:
  - **Ignorar**: closes its reports; the message stays.
  - **Excluir mensagem**: after a confirmation, deletes the message for good and closes its reports. For a discussion reply it is «Remover mensagem», the moderation's removal with the reason «Removida em «Denúncias».»; for an opening message, «Remover discussão», which removes the whole discussion.
  - **Suspender `@apelido`**: a dialog with 7 days, 30 days or «Sem prazo», a required «Motivo» that is recorded, and «Excluir a mensagem também»; it closes the reports, and the message stays unless that box is checked (one request: `suspend` takes `deleteMessage`). An author who is an admin gets no such button, only a short note (the report entry says `isAdmin`). It uses the account standing that already exists ([`contracts/access/v1/`](../../contracts/access/v1/README.md)): 7 and 30 days set `suspended` until then, «Sem prazo» sets `banned` (confirmed by the owner). A suspended or banned account cannot sign in and its sessions end. An admin cannot suspend themselves or another admin.
- A report shows the message's current text; an author's edit does not clear its reports, and an author's or owner's delete closes them.
- Every resolution is recorded in og-lab-be's audit log with the admin and the action.

## Access

- Diários is the access catalogue's area `diarios` ([`contracts/access/v1/`](../../contracts/access/v1/README.md)). **Its rules open it to the basic plan**: `view`, `participate` and `create-space` for `novato` on `basic`, so every member has it, and an admin can change them in «Gestão» › «Acesso». `moderate` has no rule, so only admins moderate reports; a diary's owner moderates their own diary by ownership, not by rule.
- `/public/diaries` is a `public` page; it needs no rule.
- Every route decides again on the server; the app's menu only reflects `GET /access/me`.

## Text the user sees

All in Brazilian Portuguese, as on the canvas. Empty list: «Nenhum diário ainda.» with «Novo diário»; no search result: «Nenhum diário encontrado para "[busca]".»; empty diary: «Ainda não há mensagens.»; errors follow the section states of the design system ("Section states"). The exact strings are the frontend session's, drawn from the canvas.

## Out of v1

Photos and videos, notifications, mentions, reactions, a diary description, the keyed allow-list, a «Gestão» screen for diaries, and importing Discord history.

## Settled with the owner (2026-12-09)

No free-text «sobre»; admins may delete a whole diary; one pinned diary per member; «Sem prazo» is `banned`; the reserved nickname list above.
