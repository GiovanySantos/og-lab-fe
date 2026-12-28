# Discussões (v1)

- Date: 2026-12-14. Status: contract written ([`contracts/discussions/v1/`](../../contracts/discussions/v1/README.md)), with its validator (`src/features/discussoes/api/discussionsContract.ts`) and the MSW mocks (`src/mocks/discussionsHandlers.ts`); the screens under `src/features/discussoes/`, the «Moderação» block and the reports in «Gestão» › «Denúncias» are built (plan phases 4 and 5), and og-lab-be serves `/discussions` and the combined report queue. From plan phase 6 the routes are in the published app, «Discussões» is a link in the menu and Início's «Feeds fixados» shows the pinned discussions (decisions, 2026-12-14). The release to production is plan phase 7, with the owner's OK.
- Sources: the [«Discussões» plan](https://claude.ai/artifact/SRZCg3ARAxgnB31yZgrnz1) approved by the owner on 2026-12-13, and version **B, «Mosaico de temas»**, of the [final screens canvas](https://claude.ai/artifact/Cjp4NPHV7xp6LK3pbGQVyN) (boards `DiscussoesB`, `DiscussoesBTema`, `DiscussoesBDiscussao`, `DiscussoesBNova` and their `Celular` boards), chosen on 2026-12-13, without the «‹ Dúvidas» button on the topic screen. The canvas holds the layout; this spec states behaviour.
- Look: the mosaic ([design-system.md](../design-system.md#mosaic)).

## What a discussion is

Discussões are the Discord server's forums: a post with a title, by a member, that someone will want to find a month later. Comunidade keeps the fixed text channels (everyday talk, created by the staff only); Diários keeps one feed per grow, with an owner. The rule that decides: if someone will look for the conversation later, it is a discussion.

- A discussion has a **title** (3 to 120 characters), an **author**, an **opening message**, and **replies** in a continuous feed, the same engine as Diários: text only, 1 to 4000 characters, line breaks kept, no Markdown, links or mentions; newest at the bottom, older ones loading upwards, refreshed within seconds while the page is visible.
- It lives in one **forum** and carries 1 to 3 of the forum's **topics** (none in a forum without topics).
- It is **open** or **resolved**, and may be **locked** by the moderation. The author marks it resolved and may point to the reply that solved it, shown as «Resposta».
- **No photos or videos**, notifications, mentions, reactions or quotes in v1. Amended 2026-12-23: superseded for photos, since a message, the opening one included, may carry one image ([`contracts/discussions/v1/`](../../contracts/discussions/v1/README.md), readings chosen 15; [decision](../decisions/2026-12-23-discussion-images.md)); videos and the rest stay out.

## Forums and topics

Fixed, created by og-lab-be's migrations (contract, readings chosen 2):

| Forum | Page | Topics | Who |
|---|---|---|---|
| «Dúvidas» | `discussoes.duvidas` | Orgânico, Genética, Mineral, Espaço de cultivo, Iluminação, Deficiências, Pragas, Dúvidas jurídicas, DIY ideias e projetos, Extração, Secagem e cura, Vaporizadores (the twelve «Dúvidas Gerais» channels of the Discord, confirmed by the owner on 2026-12-14) | every member |
| «Breeders, chunckers e crossers» | `discussoes.breeders` | none | from Crosser |

A forum the member may not view is **hidden** (plan decision 6), and its discussions answer «not found».

## Who may do what

| Action | What it opens | Seeded rule |
|---|---|---|
| `view` | the forum, its list and its discussions; pinning | `novato` on `basic` (breeders: `crosser`) |
| `participate` | replying, reporting | `novato` on `basic` (breeders: `crosser`) |
| `create-space` | «Nova discussão» | `novato` on `basic` (breeders: `crosser`) |
| `moderate` | lock, feature, move, remove with a reason | the Moderador function |

- **The author** edits the title, the topics and their own messages, marks it resolved and reopens it, and deletes it only while nobody else has written in it; after that only the moderation removes it.
- **Moderators** do not touch accounts (2026-12-08): suspensions stay with admins, in «Denúncias». **Admins** pass everything, as across the app.
- Every route decides again on the server; the app only reflects `GET /access/me` and each body's `can` flags.

## Screens (version B)

| Screen | Board | Notes |
|---|---|---|
| Discussões | `DiscussoesB`, `DiscussoesBCelular` | «Dúvidas» as a mosaic of its twelve topics (count and the gold dot of news), «Tem uma dúvida?» with the search and «Nova discussão», «Sem resposta» and «Movimentadas agora», and the breeders' forum tile for whom may see it. |
| Tema | `DiscussoesBTema`, `DiscussoesBTemaCelular` | One topic's list with the search and the filters «Todas», «Sem resposta», «Resolvidas», «Minhas», beside the list of topics. No «‹ Dúvidas» button (owner, 2026-12-13). |
| Discussão | `DiscussoesBDiscussao`, `DiscussoesBDiscussaoCelular` | The feed with the opening message first («Abertura»), the answer marked «Resposta», removed messages as «Mensagem removida pela moderação.»; beside it «Sobre» (forum, author, replies, topics, «Marcar resolvida») and, for whom moderates, «Moderação». Locked: «Discussão trancada pela moderação.» in place of the text box. |
| Nova discussão | `DiscussoesBNova` | Modal: forum, topics (1 to 3), title, message. |

Desktop from `md` with no page scroll, each list scrolling inside its tile; a phone has separate screens. States: empty forum («Ainda não há discussões. Comece a primeira.»), no search result, loading, error, discussion not found (the same for removed, unknown or hidden).

Início: «Feeds fixados» shows the member's pinned discussions, up to 10 pinned feeds in all.

## Moderation

- In place, on the discussion: lock and unlock, feature at the top of its forum, move to another forum (needs `moderate` on both; the topics are cleared), remove the discussion or a message, always with a reason.
- **The «Moderação» tile**, under «Sobre» and shown to a holder of `moderate` only, says «Só quem modera vê este bloco.» and holds «Destacar no fórum» (then «Remover destaque»), «Trancar discussão» (then «Destrancar discussão»), «Mover para outro fórum» and «Remover discussão». Moving opens a dialog with the other forums; removing asks for a «Motivo» (1 to 500 characters) and goes back to the forum or topic with «Discussão removida.». A reply's actions gain «Remover», with the same «Motivo»; it then shows «Mensagem removida pela moderação.».
- **A removal deletes nothing**: it hides the discussion from everyone, or shows the message as removed, and og-lab-be keeps who, when and why in the audit log. An author deleting their own message is still final, as in Diários.
- **Reports** of discussion messages join «Gestão» › «Denúncias», marked with their source (contract, readings chosen 12; [diaries.md](diaries.md), «Reports and moderation»). There, removing a reported reply is the moderation's removal, and removing a reported opening message removes the discussion.

## Limits

Per account, set in og-lab-be's configuration, confirmed by the owner on 2026-12-14: 5 new discussions an hour and 30 messages a minute, counted together with Diários's in the same limit family.

## Out of v1

Photos and videos, tags per forum, mentions, reactions, quoting a reply, notifications, searching every reply, XP for an accepted answer, importing Discord history, the forums of other areas (Biblioteca, Curadoria, Grupo da T.I.; Política is a Comunidade tab since `docs/decisions/2026-12-27-politics-in-community.md`) and the Comunidade tabs. The last two reuse this engine, each with its own plan.
