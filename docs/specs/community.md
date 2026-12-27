# Comunidade (v1)

- Date: 2026-12-23. Status: contract written ([`contracts/community/v1/`](../../contracts/community/v1/README.md)), with its validator (`src/features/comunidade/api/communityContract.ts`) and the MSW mocks (`src/mocks/communityHandlers.ts`); the screens under `src/features/comunidade/`, the pinned tabs in Início's «Feeds fixados» and the community messages in «Gestão» › «Denúncias» are built against the mocks (plan phases 1, 4 and 5 on the app's side). og-lab-be serves `/community` in its own phases 2 and 3; the release to production is plan phase 6, with the owner's OK. Decision: [2026-12-23-community.md](../decisions/2026-12-23-community.md).
- Sources: the «Plano da Comunidade» approved by the owner on 2026-12-23 (project files, `comunidade/plano-comunidade.html`) and its screens, **version C, «Cards pequenos»** (`comunidade/telas/09-versao-c-cards-*.png`, `10-versao-c-aba-390x844.png`), with the behaviours of screens 03 to 07 (their list layout is the older version A). The screens hold the layout; this spec states behaviour.
- Look: the mosaic ([design-system.md](../design-system.md#mosaic)); the tab cards are described there under «Tab cards».

## What Comunidade is

Comunidade keeps the Discord server's text channels: everyday talk in **tabs**. A tab is one continuous feed with no title per message, created by the team alone, never finished. The rule that tells it from the other areas holds (discussions spec, «What a discussion is»): if someone will look for the conversation later, it is a discussion; a grow is a diary; the rest is Comunidade.

- The feed is the engine of Diários and Discussões: text of 1 to 4000 characters, line breaks kept, no Markdown, links or mentions; the newest at the bottom, older pages loading as the reader scrolls up, refreshed within seconds while the page is visible (`GET .../changes`), with «Novas mensagens» when something arrives below what the reader is reading.
- A message may carry **one photo** of media v1 (`use=message`); with a photo its text is an optional caption. **No videos**: they exist only in the masters' classes (owner, 2026-12-23).
- Reactions, quotes, mentions, notifications, search inside the feeds and renaming tabs from a screen are out of v1; since 2026-12-27 admins create, archive and delete tabs (see «Managing the tabs»).

## The tabs

Seeded by og-lab-be's migrations (contract, readings chosen 2), three groups and twelve tabs, approved by the owner on 2026-12-23; since 2026-12-27 admins add, archive and delete tabs from the app (readings chosen 12 and 13):

| Group | Tab | Page | Discord channels it gathers |
|---|---|---|---|
| Comunidade OG | Apresente-se | `comunidade.apresente-se` | apresente-se |
| | Mural de recados | `comunidade.mural` | mural-de-recados |
| | Ideias e sugestões | `comunidade.ideias` | ideias-e-sugestões |
| | Pra live | `comunidade.pra-live` | dúvidas-para-live, sugestões-de-temas-para-lives |
| | Encontros e eventos | `comunidade.encontros` | encontro-verdália, encontro-pé-vermelho, weexpo-2026, agradecimento-a-turma-do-evento-cgbr-oglab |
| | Profissionais do HC | `comunidade.profissionais` | profissionais-do-hc |
| Boteco do OG | Boteco | `comunidade.boteco` | boteco-oglab, fórum-matagal (a text channel despite its name) |
| | Memes | `comunidade.memes` | memes |
| | Jukebox | `comunidade.jukebox` | jukebox |
| | Filmes e séries | `comunidade.filmes-e-series` | filmes-e-séries |
| | Games | `comunidade.games` | the Games category's bate-papo-geral, cs-game, civilization and old-world, and the voice channel «cs team og» as text |
| Grupo da T.I. | Grupo da T.I. | `comunidade.ti` | the T.I. bate-papo-geral and the voice channel «mesa de projeto» as text; its «desenvolvedores» forum belongs to the discussions engine |

The other channels: `mestre-og` and `padrinho-og` are rankings today and stay out until XP is decided; voice channels wait for a costed voice infrastructure, «mesa de boteco» staying in «Canais» (decisions, 2026-12-09); `camisetas-oglab` and `promoções-e-produtos` are covered by Parceiros; the YouTube and Telegram link channels become ordinary notices on Início's board when needed.

## Who may do what

| Action | What it opens | Seeded rule |
|---|---|---|
| `view` | the tab in the list, its feed, pinning it | `novato` on `basic` |
| `participate` | writing (`canPost`), reporting | `novato` on `basic` |
| `moderate` | «Remover com motivo» on any message | the Moderador function |

- Each tab is a page `comunidade.<tab>` of the access catalogue, so a page rule or an override closes or opens one tab alone; a tab without `view` is **hidden**, and its address answers «not found».
- **The author** edits and deletes their own messages; a delete is final, with no placeholder. **Moderators** remove with a reason and never touch accounts; suspensions stay with admins in «Denúncias». **Admins** pass everything.
- Every route decides again on the server; the app only reflects each body's flags (`canPost`, `canEdit`, `canDelete`, `canReport`, `canRemove`).

## Screens (version C)

- **From `md`**, the layout of Diários, as tall as the window with no page scroll: the tabs' tile (five columns, `deep-green`) and the open tab (seven, `dark`). `/comunidade` opens the first tab beside the list; each tab is `/comunidade/<tab>`.
- **The tabs' tile**: «Comunidade», «Buscar abas» (filters by name as the reader types, accents and case ignored, with no request; «Nenhuma aba com esse nome.» and «Limpar busca» when nothing matches), then each group under a small upper-case heading and its tabs as **small cards, two per row on every width**: the name without «#», whose hyphens never break (U+2011), the last message in at most two lines («@apelido: texto», «@apelido: 📷 Foto» for a photo alone, «Mensagem removida pela moderação», «Ainda sem mensagens»), and in the card's corner the gold pin of a pinned tab and the gold dot of news (not on the open tab). The open tab's card has the lighter fill only, never a coloured ring.
- **The open tab**: its name (no «#») and «Fixar no início» (pressed when pinned; «Aba fixada no seu início.», «Aba desafixada do seu início.», and the error toast «Você já tem 10 feeds fixados no Início. Desafixe um antes.»), its description, the feed and the text box «Escreva em <aba>» with «Anexar foto» inside it and «Enviar». Without `participate` the box gives way to «Sua conta pode ler esta aba, mas ainda não escrever nela.».
- **Below `md`**: the list is a screen of its own (`/comunidade`), and a tab another, with «‹ Comunidade» above its name, the feed filling the window down to the menu bar and the box reading «Escreva».
- **Messages**, as Discussões: the avatar and the bubble in the author's tone with «@apelido» and the time (HH:MM, São Paulo), a divider for each day (dd/mm/aaaa), «(editada)» after an edit, and on hover or focus the actions the reader may use: «Editar» and «Apagar» (author), «Denunciar» (others with `participate`), «Remover com motivo» (`moderate`, a «Motivo» of 1 to 500 characters). A removed message keeps its place as «Mensagem removida pela moderação.», with no photo.
- **Photos, as WhatsApp shows them** (owner, 2026-12-23, every tab): the photo is the message, with no bubble, header or footer, only the app's rounded corners; the time sits over its lower right corner and the avatar beside it says who sent it; a caption comes in its own bubble under it; a tap opens it whole in the viewer of Diários and Discussões, fitted to the window with nothing around the photo but its name, its day and time and «Fechar» (Escape closes it too). The shared `src/features/media/` components draw both, so the three areas never drift apart.
- **States**: loading, error with «Tentar novamente» (the list, the tab and the feed each), an empty tab («Ainda não há mensagens nesta aba.», with «Puxe o assunto: a primeira mensagem é sua.» to who may write), no tab open to the reader («Nenhuma aba aberta para a sua conta.»), a tab not found, closed, archived or deleted («Essa aba não está mais disponível.», «A equipe pode ter tirado a aba da Comunidade, ou ela não está aberta para a sua conta. As outras abas continuam na lista.», with «Voltar para a lista»), and the composer's refusals in pt-BR: nickname required, photo unusable, rate-limited, unavailable.

Opening a tab marks it read (`POST .../read`), and so does every message read as it arrives, so its gold dot goes in the list and in «Feeds fixados».

## Managing the tabs

Approved by the owner on 2026-12-27 (canvas «Comunidade: criar e apagar abas»; [docs/decisions/2026-12-27-community-tab-management.md](../decisions/2026-12-27-community-tab-management.md); contract, readings chosen 12 to 14). Only admins see it, and only once `GET /admin/community/tabs` answers: a session that must still confirm its second factor, or an API before these routes, shows the members' Comunidade alone.

- **«Nova aba»**, beside «Comunidade» in the tabs' tile, opens a dialog: «Nome» (up to 40 characters; its hint shows the address the name makes, «O endereço da aba vem do nome: plantas-raras.»), «Descrição (opcional)» (up to 300, one line), «Grupo» (the groups, then «Novo grupo…», which adds «Nome do grupo novo», up to 60) and the note that the tab enters last in its group, open to whoever already sees Comunidade, «Gestão» › «Acesso» closing it to someone. «Criar aba»; a name with no letter, a name taken («Já existe uma aba com esse nome. Escolha outro.») and a group taken («Já existe um grupo com esse nome. Escolha outro.») show on their fields. Once created, the toast «Aba <nome> criada.» and the new tab opens.
- **The tab's «⋯»** («Gerenciar aba», beside «Fixar no início») opens a menu over the feed: «Arquivar aba» (or «Desarquivar») and «Apagar de vez», with «Só admins veem estas opções.».
- **«Arquivar a aba <nome>?»** says the tab leaves Comunidade and the members' «Feeds fixados», stays visible to admins alone with no new messages, and «Nada é apagado.»; «Arquivar aba», then «Aba <nome> arquivada.». An archived tab sits last in the list, under «Arquivadas · só admins veem», its card marked «Arquivada»; open, a banner replaces the text box: «Aba arquivada. Só admins veem, e ninguém escreve aqui.» with «Desarquivar» («Aba <nome> desarquivada.»).
- **«Apagar de vez a aba <nome>?»** counts the messages and photos that go and says that everything about the tab (reads, pins, reports, access rules) is erased with no trace, not even in the audit, and «Para só tirar a aba do ar, use «Arquivar».» and «Isso não pode ser desfeito.». The tab's name, typed in «Digite <nome> para confirmar», confirms «Apagar de vez»; then «Aba <nome> apagada de vez.» and the list.
- On a phone the same, each dialog the window's width.

## Início and «Denúncias»

- **«Feeds fixados»** lists the pinned discussions, then the pinned tabs, each the most recently pinned first, as «Comunidade · <aba> · <grupo>» with the gold dot when the tab has news; a reader has at most 10 pinned feeds of every kind (contract, readings chosen 5). See [home.md](home.md).
- **«Gestão» › «Denúncias»** shows a reported community message as «@apelido · Comunidade › <aba>», with its photo while it has an open report. «Ignorar» closes its reports («A mensagem continua na aba.»); «Remover mensagem», and a suspension with «Remover a mensagem também», remove it as the moderation does: it stays in its tab as «Mensagem removida pela moderação.» and its photo is deleted (`contracts/diaries/v1/`, readings chosen 20).

## Limits

Per account, set in og-lab-be's configuration: the limits of Diários and Discussões, shared with them (messages, reports, reads), and media v1's 30 photos an hour.

## Out of v1

Quoting, reactions, mentions with notifications, search inside the feeds, more than one photo per message, videos, importing the Discord history, renaming tabs or moving them between groups, voice channels, and the tab's own «⋯» moderation menu of screen 06 (pausing photos in one tab), which has no route in community v1.
