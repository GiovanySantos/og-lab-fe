# Parceiros (v1)

- Date: 2026-12-17; the creators' rooms 2026-12-20. Status: contract written ([`contracts/partners/v1/`](../../contracts/partners/v1/README.md)), with its validator (`src/features/parceiros/api/partnersContract.ts`) and the MSW mocks (`src/mocks/partnersHandlers.ts`). The members' screens (C1, P1, a section's list, the search and the coupons), the owner's «Meu espaço» and «Criar meu espaço», and the moderation's queue and detail are built (`src/features/parceiros/`), and og-lab-be serves `/partners` (og-lab-be PR #49). The reports reach «Gestão» › «Denúncias» (decisions, 2026-12-18). From 2026-12-18 the routes are in the published app, «Parceiros» is a link in the menu, and the entrance leads to «Meu espaço», «Criar meu espaço» and «Moderação» for whom they apply (decisions, 2026-12-18, «Parceiros in the published app»). The release to production waits for the owner's OK.
- Sources: the «Parceiros» plan (direction C) and the screens the owner approved one at a time on the [final screens canvas](https://claude.ai/artifact/Cjp4NPHV7xp6LK3pbGQVyN) between 2026-12-14 and 2026-12-17: **C1** (the entrance), **P1** (a partner's page, with the showcase), **E2** (editing in place) and **M1** (the moderation's queue and detail), each with its `Celular` board. The canvas holds the layout; this spec states behaviour.

## What a partner space is

A space is a partner's page inside OG Lab: who they are, how to reach them, the coupons they give members, and a **showcase** of products. It is not a shop: products have a photo, a name and a description, **no price and no sale** (owner, 2026-12-14). Nothing is bought through the app; the links take the member to the partner.

- **Profile**: name (2 to 60 characters), headline (2 to 80), description (1 to 600, line breaks kept), location and delivery (up to 60 each, optional), up to 5 tags, and an image.
- **Links**: up to 4, each a label and an `https://` address, opened in a new tab.
- **Coupons**: up to 10, each a whole percentage from 1 to 100, a code (3 to 20 capital letters and digits), what it covers, and an optional last day. An expired coupon leaves the members' pages on its own and stays in the owner's draft until removed.
- **Showcase**: up to 30 products, in the owner's order, shown as a carousel with every product and no «Ver todos» (owner, 2026-12-14).
- **Photos**: there is no image storage yet, so the image and every product photo are a placeholder and the contract sends `null`. When storage exists, the contract gains the URLs, and og-lab-be strips every photo of all its metadata before storing it, as every photo in OG Lab.

## Sections

Fixed, created by og-lab-be's migrations with the catalogue pages:

| Section | Page | Who keeps a space | Weight on the entrance (C1) |
|---|---|---|---|
| «Parceiros OG Lab» | `parceiros.oficiais` | the «Parceiro OG Lab» function | two cards, a little larger |
| «Empreendedores» | `parceiros.empreendedores` | the «Empreendedor» function | a list |
| «Criadores de conteúdo» | `parceiros.criadores` | the «Criador de conteúdo» function | larger, beside «Cupons» |

An account keeps at most one space per section. The functions are given by admins in «Gestão», as every function.

## Access

| Action | Target | What it opens | Seeded rule |
|---|---|---|---|
| `view` | `parceiros` (and so each section page) | the entrance, the lists, a partner's page, «Reportar um problema com o parceiro» | `novato` on `basic` |
| `create-space` | `parceiros.<section>` | keeping a space in that section | the section's function |
| `moderate` | `parceiros` | the review queue, approving, refusing, pausing | the Moderador function |

Every route decides again on the server; the app only reflects `GET /access/me` and each body's `can` flags. Admins pass everything.

## Review

Every change goes through the moderation before members see it (owner, 2026-12-14):

1. The owner edits a **draft** in place (E2). Saving keeps the draft; the published page stays as it was.
2. «Enviar para revisão» sends the draft: it waits in the moderation's queue. Saving again while it waits takes it back out of the queue.
3. The moderation (M1) sees the queue, oldest first, with what each sending changes (new space, profile, links, coupons and products added, changed or removed) and the published and proposed versions side by side. It **approves** (the draft is published) or **refuses with a reason** (the owner sees the reason; the published page stays).
4. «Descartar» drops the draft back to the published page; a space never published is deleted.

The moderation may also **pause** a space with a reason, hiding it from members until it is unpaused; the owner sees the pause and its reason, never who decided. Each decision and pause writes an audit row. Suspending an owner stays with admins.

## Screens

| Screen | Board | Notes |
|---|---|---|
| Parceiros | `ParceirosC1`, `ParceirosC1Celular` | «Parceiros OG Lab» with two cards, «Criadores de conteúdo» and «Cupons» (the best coupons with their code and percentage) larger, «Empreendedores» as a list; a search. |
| Parceiro | `ParceiroP1`, `ParceiroP1Celular` | The profile card, the coupons, the showcase carousel with every product, the links; «Reportar um problema com o parceiro» as a small button in the card's bottom-right corner. |
| Meu espaço | `ParceiroE2`, `ParceiroE2Celular` | The partner's own page, edited in place, with the review state and «Enviar para revisão». |
| Criar meu espaço | `ParceirosEntradaCriar`, `ParceirosEntradaCriarCelular`, `PerfilParceiro`, `PerfilEmpreendedor`, `PerfilCriador`, `PerfilCriadorCelular` | One form per section, with its own words, a preview «Como os membros vão ver» and the list «Para enviar»; reached from the section's tile (2026-12-18). |
| Moderação | `ModeracaoM1`, `ModeracaoM1Celular` | The queue with the filters «Para revisar», «Pausados» and «Todos» with their counts, and the detail with what changed and what did not, «Aprovar», «Recusar com motivo» and «Pausar parceiro». |

The members' pages, all under `/parceiros` (`parceirosPaths`):

| Path | Page |
|---|---|
| `/parceiros` | The entrance (C1); the search on the gold tile opens `/parceiros/busca?q=`. |
| `/parceiros/secao/:section` | A section's partners by name, with its own search; the next page loads as the end comes into view. |
| `/parceiros/busca?q=` | The search across every section the reader views. |
| `/parceiros/cupons` | Every unexpired coupon, the highest first, with «Todas» or one section. |
| `/parceiros/:id` | A partner's page (P1). `meu-espaco/:id`, `novo-espaco/:section` and `moderacao` are the owner's and the moderation's pages; the router ranks those static segments above `:id`. |

Each section's tile offers its own way in (owner, 2026-12-18, «A space per section, by function»): «Meu espaço: nome» where the reader keeps a space in that section, «Criar meu espaço de parceiro | empreendedor | criador» where `canCreateIn` names it (`GET /partners/mine`), nothing otherwise. A reader who holds the three functions sees one on each tile; the functions are «Parceiro OG Lab», «Empreendedor» and «Criador de conteúdo», given by an admin. «Moderação» sits above the mosaic for a holder of `moderate` on `parceiros` (`GET /access/me`). The mosaic's tiles stay loading until those two readings settle, so nothing pushes the mosaic once it shows.

«Criar meu espaço» is `/parceiros/novo-espaco/:section`: the editor of «Meu espaço» with no space yet, in the section's own words (`sectionProfiles.ts`). The creators' form asks «Nome no Parceiros», «Sobre o que você fala», «Temas» and «Onde você publica» (YouTube, Instagram, TikTok, Podcast, Site), and has no city, delivery, coupons or products (from 2026-12-20 a creator's space is a room, see «The creators' rooms»); the shops' forms ask «Nome da marca», «O que a marca oferece» or «O que você vende», and keep the city, the delivery, the coupons («Cupom da comunidade» for Parceiros OG Lab) and the «Vitrine». Tags have suggestion chips, links have a button per usual name plus «Outro link», up to 6. «Para enviar» lists what a sending needs: the name, the headline, the description and, by section, a link (Empreendedores) or a channel (Criadores); the coupon is optional in every section (2027-01-01); «Enviar para revisão» with something missing says so and points to the list. «Salvar rascunho» creates the space and opens its editor; «Enviar para revisão» creates and sends it. On a phone the new space's form goes one part at a time («Parte 1 de 4» for the shops, «Parte 1 de 2» for the creators, «Voltar», «Continuar»), the preview and the actions on the last part. A reader who already keeps a space in the section is taken to it; one whose account cannot create there reads «Sua conta ainda não pode criar um espaço de …» and which function it takes; `/parceiros/novo-espaco` alone goes back to the entrance.

Creating a space needs an `@apelido` (owner, 2026-12-18): an account without one gets «Escolha seu @apelido no Início antes de criar um espaço.» on «Criar meu espaço» when it saves or sends (`nickname-required.json`).

A coupon's code is copied with «Copiar» and a toast says so. The links open in a new tab with `rel="noopener noreferrer"`. The partner's page offers «Editar meu espaço» when `can.edit` and «Ver na moderação» when `can.moderate`. «Reportar um problema com o parceiro» opens a dialog with «O que aconteceu?», 1 to 500 characters on one line: the line breaks a member types become spaces before the text is checked and sent.

## The creators' rooms

From 2026-12-20 a space of «Criadores de conteúdo» is a chat room, not a showcase (owner, 2026-12-18, «Sala aberta: criador e membros»; [`contracts/creator-rooms/v1/`](../../contracts/creator-rooms/v1/README.md); canvas `SalaCriador`, `SalaCriadorCelular`, `ParceirosC1Salas`, `PerfilCriadorSala`):

- **The page.** `/parceiros/:id` of a creator is «Sala de nome»: the feed and the text box on the left (eight columns), the creator's profile on gold on the right (four columns: image, section, name, headline, description, themes, links, «Editar meu espaço», «Ver na moderação», «Reportar um problema com o parceiro»). On a phone the profile comes first and the room fills the screen under it. No coupons and no showcase.
- **The feed.** Diários' engine: messages in bubbles under a divider per day, the newest at the bottom, 50 a page from og-lab-be (20 in the mocks), older ones loading as the reader reaches the top, kept up to date within seconds while visible (`GET .../messages/changes`). The creator's messages carry «Criador» and a gold ring. An empty room reads «A sala ainda está quieta.».
- **Who writes.** The creator and every member who sees «Criadores de conteúdo»; an account without an `@apelido` reads but cannot write («Escolha seu @apelido no Início.»). Enter sends, Shift+Enter breaks the line, 1 to 4000 characters, the count shown near the limit.
- **Actions.** The author edits («(editada)» after) and deletes; the creator deletes any message of their room; anyone else reports («Denunciar esta mensagem?», no reason). A deletion is final, with no placeholder.
- **Moderation after the fact.** Messages show at once; a reported message joins «Gestão» › «Denúncias» as «Sala de nome», with «Ignorar», «Excluir mensagem» (for good) and «Suspender». A paused space closes its room for everyone, its owner included; the messages come back with the space.
- **The entrance.** A creator's row in the lists shows its room's newest message and its time («Última mensagem em …») in place of the headline (`lastMessage` of the summary).

## Reports

«Reportar um problema com o parceiro» sends a short text (a coupon that does not work, a broken link). One open report per member and space; once an admin resolves it, the member may report the space again.

From 2026-12-18 the reports are in «Gestão» › «Denúncias» (admins only), beside the messages of Diários and Discussões ([`contracts/diaries/v1/`](../../contracts/diaries/v1/README.md), readings chosen 17; [diaries.md](diaries.md), «Reports and moderation»):

- **One entry per space** with open reports, among the messages by its newest report. Its row leads with that report's text and reads «Tabacaria Ponto · Parceiro · Empreendedores · dd/mm/aaaa HH:MM».
- **«Parceiro denunciado»** shows «Origem» («Parceiro · seção»), «Parceiro» (the name, a link to the partner's page), «Responsável» (`@apelido`), «Situação» («No ar» or «Pausado pela moderação»), «Primeira denúncia», «Denúncias», and «O que os membros relataram»: each report's `@apelido`, time and text, oldest first.
- **Ignorar** closes the space's reports and leaves it as it is («Denúncias ignoradas. O espaço continua no ar.»).
- **Pausar espaço** asks for a «Motivo» (1 to 500 characters, one paragraph) and is the moderation's pause: members stop seeing the space, the owner sees the reason and never who paused it, `partner_paused` is recorded with the admin, and the reports close («Espaço «nome» pausado. As denúncias foram fechadas.»). A space already paused offers «Ignorar» alone, with a note. Unpausing stays in «Moderação».
- A partner report names no message and no author: there is no delete and no suspension from it. Suspending an owner is done in «Gestão» › «Pessoas».

## Out of v1

Image storage and real photos, prices and sales, reviews or ratings by members, coupon redemption tracking, a partner's analytics, notifications, and creating a section from a screen.
